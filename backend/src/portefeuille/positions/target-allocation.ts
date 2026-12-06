import { findMarketAsset } from '../trading/market-assets.js';
import {
  CONCENTRATION_THRESHOLD_PERCENT,
  computeAllocation,
  round,
  roundMoney,
  type Holding,
} from './portfolio-math.js';

/**
 * Allocation CIBLE par poche thématique (Matières premières / Tech / Pétrole), écart avec
 * l'allocation actuelle, plafond de concentration par actif, et suggestions de rééquilibrage.
 *
 * Calculs purs (aucune dépendance Nest/TypeORM), déterministes, sans LLM. Les poids ACTUELS viennent
 * de `computeAllocation` (même base que le donut : % de la valeur totale, cash inclus).
 *
 * Ce que ce module N'EST PAS : une optimisation financière. La cible par défaut est une règle simple
 * et explicite (équipondération entre les poches, après une réserve de cash, puis plafond par actif) ;
 * ce n'est pas un jeu de poids « optimaux ». Les suggestions ne sont jamais exécutées automatiquement :
 * l'étudiant décide et passe lui-même les ordres.
 */

export const POCKETS = ['commodities', 'tech', 'oil'] as const;
export type Pocket = (typeof POCKETS)[number];

export const POCKET_LABELS: Record<Pocket, string> = {
  commodities: 'Matières premières (hors pétrole)',
  tech: 'Actions technologiques',
  oil: 'Pétrole',
};

/**
 * « Pétrole » est une SOUS-POCHE des matières premières. Chaque actif appartient à UNE seule poche :
 * WTI et Brent vont en « Pétrole », les autres matières premières en « Matières premières (hors pétrole) ».
 * Aucun actif n'est donc compté deux fois.
 */
export const OIL_SYMBOLS: readonly string[] = ['WTI/USD', 'BRENT/USD'];
export const TECH_SYMBOLS: readonly string[] = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA'];

/** Actifs proposés pour ouvrir ou renforcer une poche (ordre = priorité de suggestion). */
export const POCKET_CANDIDATES: Record<Pocket, readonly string[]> = {
  commodities: ['XAU/USD', 'XAG/USD', 'COPPER/USD', 'NATGAS/USD'],
  tech: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA'],
  oil: ['WTI/USD', 'BRENT/USD'],
};

/** Réserve de cash par défaut (en % de la valeur totale). Choix pédagogique, paramétrable. */
export const DEFAULT_RESERVE_PERCENT = 10;
/** Écart toléré (en points de %) avant de parler de poche sur- ou sous-pondérée. */
export const TOLERANCE_POINTS = 2;
/** Montant minimal d'une suggestion (en $) : en dessous, l'écart est du bruit. */
export const MIN_SUGGESTION_AMOUNT = 1;

export const TARGET_DISCLAIMER =
  'Cible pédagogique, pas un portefeuille « optimal » : une règle simple (équipondération des poches après une réserve de cash, plafond par actif). Les suggestions ne sont jamais exécutées automatiquement et ne constituent pas un conseil en investissement.';

export type TargetWeights = Record<Pocket, number>;

export interface TargetConfig {
  /** Plafond de poids par actif (en % de la valeur totale). */
  capPercent: number;
  /** Cash visé (en % de la valeur totale). */
  reservePercent: number;
  /** Poids cible de chaque poche (en % de la valeur totale). */
  targets: TargetWeights;
  /** Vrai quand les poids ont été fournis explicitement (sinon équipondération). */
  custom: boolean;
}

export class TargetConfigError extends Error {}

export interface TargetConfigInput {
  cap?: number;
  reserve?: number;
  commodities?: number;
  tech?: number;
  oil?: number;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * Règle par défaut : réserve de cash de 10 %, puis les 90 % restants partagés à parts égales entre
 * les trois poches (30 % chacune), plafond de 30 % par actif.
 */
export function defaultTargetConfig(): TargetConfig {
  return buildEqualWeights(DEFAULT_RESERVE_PERCENT, CONCENTRATION_THRESHOLD_PERCENT, false);
}

function buildEqualWeights(reservePercent: number, capPercent: number, custom: boolean): TargetConfig {
  const each = round((100 - reservePercent) / POCKETS.length, 2);
  return { capPercent, reservePercent, targets: { commodities: each, tech: each, oil: each }, custom };
}

/** Valide les paramètres de l'utilisateur et complète par la règle par défaut. */
export function resolveTargetConfig(input: TargetConfigInput = {}): TargetConfig {
  const capPercent = input.cap ?? CONCENTRATION_THRESHOLD_PERCENT;
  const reservePercent = input.reserve ?? DEFAULT_RESERVE_PERCENT;
  if (!isNumber(capPercent) || capPercent <= 0 || capPercent > 100) {
    throw new TargetConfigError('Le plafond par actif doit être compris entre 0 (exclu) et 100 %.');
  }
  if (!isNumber(reservePercent) || reservePercent < 0 || reservePercent >= 100) {
    throw new TargetConfigError('La réserve de cash doit être comprise entre 0 et 100 % (exclu).');
  }

  const provided = POCKETS.filter((pocket) => input[pocket] !== undefined);
  if (provided.length === 0) return buildEqualWeights(reservePercent, capPercent, input.cap !== undefined || input.reserve !== undefined);
  if (provided.length !== POCKETS.length) {
    throw new TargetConfigError('Indique les trois poids cibles (matières premières, tech, pétrole) ou aucun.');
  }
  const targets = {} as TargetWeights;
  for (const pocket of POCKETS) {
    const value = input[pocket];
    if (!isNumber(value) || value < 0 || value > 100) {
      throw new TargetConfigError('Chaque poids cible doit être compris entre 0 et 100 %.');
    }
    targets[pocket] = round(value, 2);
  }
  const total = POCKETS.reduce((sum, pocket) => sum + targets[pocket], 0);
  if (total + reservePercent > 100 + 1e-9) {
    throw new TargetConfigError(`Les poids cibles (${round(total, 2)} %) et la réserve de cash (${reservePercent} %) dépassent 100 %.`);
  }
  return { capPercent, reservePercent, targets, custom: true };
}

/** Poche d'un actif, ou null s'il n'appartient à aucune des trois poches (crypto, devises, autres actions…). */
export function pocketOf(symbol: string): Pocket | null {
  const asset = findMarketAsset(symbol);
  const key = asset?.symbol ?? symbol;
  if (OIL_SYMBOLS.includes(key)) return 'oil';
  if (asset?.category === 'commodity') return 'commodities';
  if (TECH_SYMBOLS.includes(key)) return 'tech';
  return null;
}

export type PocketStatus = 'on_target' | 'overweight' | 'underweight';

export interface PocketAsset {
  symbol: string;
  value: number;
  weightPercent: number;
}

export interface PocketRow {
  pocket: Pocket;
  label: string;
  targetPercent: number;
  currentPercent: number;
  /** Actuel − cible, en points de % (positif = sur-pondéré). */
  gapPercent: number;
  currentValue: number;
  targetValue: number;
  /** Cible − actuel, en $ (positif = à acheter, négatif = à alléger). */
  deltaValue: number;
  status: PocketStatus;
  assets: PocketAsset[];
}

export interface AssetCapRow {
  symbol: string;
  pocket: Pocket | null;
  value: number;
  weightPercent: number;
  capPercent: number;
  overCap: boolean;
  /** Montant à alléger pour revenir au plafond (0 si le plafond est respecté). */
  excessValue: number;
}

export interface SuggestionLeg {
  symbol: string;
  amount: number;
  /** Quantité indicative (montant ÷ prix de référence), null si aucun prix n'est connu. */
  quantity: number | null;
  /** Prix de référence utilisé pour la quantité. */
  price: number | null;
  /** Vrai si l'actif n'est pas encore détenu (ouverture de ligne). */
  newPosition: boolean;
}

export interface Suggestion {
  action: 'sell' | 'buy';
  reason: 'asset_cap' | 'pocket_overweight' | 'pocket_underweight';
  pocket: Pocket | null;
  /** Montant total de la suggestion (en $). */
  amount: number;
  legs: SuggestionLeg[];
  /** Part du montant qui ne peut pas être placée sans dépasser le plafond par actif. */
  unallocated: number;
  text: string;
}

export type TargetStatus = 'empty' | 'balanced' | 'rebalance' | 'concentrated';

export interface TargetAllocationResult {
  totalValue: number;
  cashValue: number;
  cashPercent: number;
  reservePercent: number;
  /** Actuel − cible pour le cash, en points de %. */
  cashGapPercent: number;
  capPercent: number;
  tolerancePoints: number;
  customTargets: boolean;
  pockets: PocketRow[];
  /** Positions hors des trois poches (crypto, devises…) : suivies mais sans cible. */
  outsidePockets: { value: number; percent: number; symbols: string[] };
  assets: AssetCapRow[];
  concentratedSymbols: string[];
  suggestions: Suggestion[];
  /** Cash disponible pour acheter : cash actuel + ventes suggérées. */
  availableCash: number;
  /** Achats suggérés en trop par rapport au cash disponible (0 si tout est finançable). */
  fundingShortfall: number;
  status: TargetStatus;
  /** Phrase pédagogique prête à afficher. */
  summary: string;
  assumptions: string[];
  disclaimer: string;
}

const usd = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} $`;
const pct = (value: number) => `${round(value, 1).toLocaleString('fr-FR')} %`;

export interface ComputeOptions {
  /** Prix de référence des actifs qu'on ne détient pas encore (pour chiffrer une quantité). */
  referencePrices?: ReadonlyMap<string, number>;
}

/** Calcule la répartition cible vs actuelle et les suggestions de rééquilibrage. */
export function computeTargetAllocation(
  cash: number,
  holdings: Holding[],
  config: TargetConfig = defaultTargetConfig(),
  options: ComputeOptions = {},
): TargetAllocationResult {
  const base = computeAllocation(cash, holdings, config.capPercent);
  const total = base.totalValue;
  const weightOf = (value: number) => (total > 0 ? round((value / total) * 100, 2) : 0);
  const priceOf = (symbol: string): number | null => {
    const held = holdings.find((holding) => holding.symbol === symbol && holding.price > 0);
    const reference = held?.price ?? options.referencePrices?.get(symbol);
    return reference !== undefined && reference > 0 ? reference : null;
  };

  const assetSlices = base.slices.filter((slice) => slice.kind === 'asset');
  const valueBySymbol = new Map(assetSlices.map((slice) => [slice.key, slice.value]));

  // ----- poches --------------------------------------------------------------
  const pockets: PocketRow[] = POCKETS.map((pocket) => {
    const assets = assetSlices
      .filter((slice) => pocketOf(slice.key) === pocket)
      .map((slice) => ({ symbol: slice.key, value: slice.value, weightPercent: slice.weightPercent }));
    const currentValue = roundMoney(assets.reduce((sum, asset) => sum + asset.value, 0));
    const currentPercent = weightOf(currentValue);
    const targetPercent = config.targets[pocket];
    const targetValue = roundMoney((targetPercent / 100) * total);
    const gapPercent = round(currentPercent - targetPercent, 2);
    const status: PocketStatus =
      gapPercent > TOLERANCE_POINTS ? 'overweight' : gapPercent < -TOLERANCE_POINTS ? 'underweight' : 'on_target';
    return {
      pocket,
      label: POCKET_LABELS[pocket],
      targetPercent,
      currentPercent,
      gapPercent,
      currentValue,
      targetValue,
      deltaValue: roundMoney(targetValue - currentValue),
      status,
      assets,
    };
  });

  const outside = assetSlices.filter((slice) => pocketOf(slice.key) === null);
  const outsideValue = roundMoney(outside.reduce((sum, slice) => sum + slice.value, 0));

  // ----- plafond par actif -----------------------------------------------------
  const assets: AssetCapRow[] = assetSlices.map((slice) => {
    const overCap = slice.weightPercent > config.capPercent;
    return {
      symbol: slice.key,
      pocket: pocketOf(slice.key),
      value: slice.value,
      weightPercent: slice.weightPercent,
      capPercent: config.capPercent,
      overCap,
      excessValue: overCap ? roundMoney(slice.value - (config.capPercent / 100) * total) : 0,
    };
  });
  const concentratedSymbols = assets.filter((asset) => asset.overCap).map((asset) => asset.symbol);

  // ----- suggestions : on commence par les ventes ------------------------------
  const suggestions: Suggestion[] = [];
  /** Valeur d'un actif après les ventes déjà suggérées (évite d'alléger deux fois le même actif). */
  const remaining = new Map(valueBySymbol);
  const leg = (symbol: string, amount: number, newPosition: boolean): SuggestionLeg => {
    const price = priceOf(symbol);
    return { symbol, amount: roundMoney(amount), quantity: price === null ? null : round(amount / price, 6), price: price === null ? null : round(price, 6), newPosition };
  };

  for (const asset of assets.filter((item) => item.overCap && item.excessValue >= MIN_SUGGESTION_AMOUNT)) {
    suggestions.push({
      action: 'sell',
      reason: 'asset_cap',
      pocket: asset.pocket,
      amount: asset.excessValue,
      legs: [leg(asset.symbol, asset.excessValue, false)],
      unallocated: 0,
      text: `${asset.symbol} pèse ${pct(asset.weightPercent)} du portefeuille, au-dessus du plafond de ${pct(config.capPercent)} : alléger d'environ ${usd(asset.excessValue)} pour revenir au plafond.`,
    });
    remaining.set(asset.symbol, (remaining.get(asset.symbol) ?? 0) - asset.excessValue);
  }

  // Poches sur-pondérées : alléger au prorata, sur ce qu'il reste après les ventes de plafond.
  for (const row of pockets.filter((item) => item.status === 'overweight')) {
    const pocketRemaining = row.assets.reduce((sum, asset) => sum + (remaining.get(asset.symbol) ?? 0), 0);
    const amount = roundMoney(Math.min(pocketRemaining - row.targetValue, pocketRemaining));
    if (amount < MIN_SUGGESTION_AMOUNT) continue;
    const legs = row.assets
      .map((asset) => ({ symbol: asset.symbol, share: remaining.get(asset.symbol) ?? 0 }))
      .filter((item) => item.share > 0)
      .map((item) => leg(item.symbol, (item.share / pocketRemaining) * amount, false));
    suggestions.push({
      action: 'sell',
      reason: 'pocket_overweight',
      pocket: row.pocket,
      amount,
      legs,
      unallocated: 0,
      text: `${row.label} représente ${pct(row.currentPercent)} du portefeuille pour une cible de ${pct(row.targetPercent)} : alléger d'environ ${usd(amount)}, réparti au prorata de tes lignes.`,
    });
    for (const item of legs) remaining.set(item.symbol, (remaining.get(item.symbol) ?? 0) - item.amount);
  }
  const sellTotal = roundMoney(suggestions.filter((s) => s.action === 'sell').reduce((sum, s) => sum + s.amount, 0));

  // Poches sous-pondérées : renforcer les lignes qui ont de la place sous le plafond, puis ouvrir des lignes.
  const capValue = (config.capPercent / 100) * total;
  for (const row of pockets.filter((item) => item.status === 'underweight')) {
    const pocketRemaining = row.assets.reduce((sum, asset) => sum + (remaining.get(asset.symbol) ?? 0), 0);
    let toBuy = roundMoney(row.targetValue - pocketRemaining);
    if (toBuy < MIN_SUGGESTION_AMOUNT) continue;
    const held = row.assets.map((asset) => asset.symbol);
    const candidates = [...held, ...POCKET_CANDIDATES[row.pocket].filter((symbol) => !held.includes(symbol))];
    const legs: SuggestionLeg[] = [];
    let placed = 0;
    for (const symbol of candidates) {
      if (toBuy - placed < MIN_SUGGESTION_AMOUNT) break;
      if (priceOf(symbol) === null && !held.includes(symbol)) continue;
      const headroom = Math.max(0, capValue - (remaining.get(symbol) ?? 0));
      const amount = Math.min(toBuy - placed, headroom);
      if (amount < MIN_SUGGESTION_AMOUNT) continue;
      legs.push(leg(symbol, amount, !held.includes(symbol)));
      placed += amount;
    }
    const amount = roundMoney(toBuy);
    const unallocated = roundMoney(Math.max(0, toBuy - placed));
    const names = legs.map((item) => item.symbol).join(', ');
    suggestions.push({
      action: 'buy',
      reason: 'pocket_underweight',
      pocket: row.pocket,
      amount,
      legs,
      unallocated,
      text:
        `${row.label} ne représente que ${pct(row.currentPercent)} du portefeuille pour une cible de ${pct(row.targetPercent)} : ` +
        `renforcer d'environ ${usd(amount)}` +
        (names ? ` (par exemple ${names}, en restant sous le plafond de ${pct(config.capPercent)} par actif)` : '') +
        (unallocated >= MIN_SUGGESTION_AMOUNT ? `. ${usd(unallocated)} ne peuvent pas être placés sans dépasser le plafond : répartis-les sur d'autres actifs.` : '.'),
    });
  }
  const buyTotal = roundMoney(suggestions.filter((s) => s.action === 'buy').reduce((sum, s) => sum + s.amount, 0));
  const availableCash = roundMoney(base.cashValue + sellTotal);
  const fundingShortfall = roundMoney(Math.max(0, buyTotal - availableCash));

  // ----- statut et phrase pédagogique ------------------------------------------
  const cashPercent = weightOf(base.cashValue);
  const cashGapPercent = round(cashPercent - config.reservePercent, 2);
  const hasGap = pockets.some((row) => row.status !== 'on_target');
  const status: TargetStatus =
    base.investedValue === 0 ? 'empty' : concentratedSymbols.length > 0 ? 'concentrated' : hasGap ? 'rebalance' : 'balanced';

  let summary: string;
  if (status === 'empty') {
    summary = `Aucune position : le portefeuille est entièrement en cash. La cible de départ est ${pct(config.reservePercent)} de cash puis ${POCKETS.map((p) => `${pct(config.targets[p])} en ${POCKET_LABELS[p].toLowerCase()}`).join(', ')}. Diversifier réduit le risque : une mauvaise nouvelle sur un seul actif ne coule pas tout le portefeuille.`;
  } else if (status === 'concentrated') {
    summary = `${concentratedSymbols.join(', ')} dépasse${concentratedSymbols.length > 1 ? 'nt' : ''} le plafond de ${pct(config.capPercent)} par actif : si cet actif chute, tout le portefeuille en souffre. Alléger et répartir sur d'autres poches réduit ce risque de concentration.`;
  } else if (status === 'rebalance') {
    const worst = [...pockets].sort((a, b) => Math.abs(b.gapPercent) - Math.abs(a.gapPercent))[0]!;
    summary = `Ton portefeuille s'écarte de la cible, surtout sur « ${worst.label} » (${pct(worst.currentPercent)} pour ${pct(worst.targetPercent)} visés). Rééquilibrer ramène la diversification voulue ; c'est à toi de décider si, quand et comment.`;
  } else {
    summary = `Tes poches sont proches de la cible (écart inférieur à ${TOLERANCE_POINTS} points) et aucun actif ne dépasse ${pct(config.capPercent)} : la diversification voulue est respectée.`;
  }

  const assumptions = [
    `Poids exprimés en % de la valeur totale du portefeuille, cash inclus (même base que le graphique de répartition).`,
    config.custom
      ? `Poids cibles personnalisés : ${POCKETS.map((p) => `${POCKET_LABELS[p]} ${pct(config.targets[p])}`).join(', ')} ; réserve de cash ${pct(config.reservePercent)} ; plafond ${pct(config.capPercent)} par actif.`
      : `Règle par défaut : réserve de cash ${pct(config.reservePercent)}, puis équipondération des trois poches (${pct(config.targets.commodities)} chacune), plafond ${pct(config.capPercent)} par actif.`,
    `Le pétrole (WTI, Brent) est une sous-poche des matières premières : chaque actif n'est compté que dans une seule poche.`,
    `Les actifs hors poches (crypto, devises, autres actions) sont affichés mais n'ont pas de cible.`,
    `Écart toléré avant de parler de poche sur- ou sous-pondérée : ${TOLERANCE_POINTS} points.`,
  ];

  return {
    totalValue: total,
    cashValue: base.cashValue,
    cashPercent,
    reservePercent: config.reservePercent,
    cashGapPercent,
    capPercent: config.capPercent,
    tolerancePoints: TOLERANCE_POINTS,
    customTargets: config.custom,
    pockets,
    outsidePockets: { value: outsideValue, percent: weightOf(outsideValue), symbols: outside.map((slice) => slice.key) },
    assets,
    concentratedSymbols,
    suggestions,
    availableCash,
    fundingShortfall,
    status,
    summary,
    assumptions,
    disclaimer: TARGET_DISCLAIMER,
  };
}
