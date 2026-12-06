import { round } from '../contract/equity.js';
import { annualVolatility, maxDrawdown, riskAdjusted } from './indicators.js';

/**
 * Backtest SCÉNARISÉ : on rejoue une stratégie simple (achat-conservation ou allocation cible) sur une
 * série de prix passés ou sur un scénario de la salle, puis on mesure rendement, volatilité,
 * drawdown, Sharpe, nombre de transactions et exposition.
 *
 * Garanties :
 *  - AUCUNE fuite du futur : à l'instant t, la stratégie ne reçoit QUE les prix de 0 à t
 *    (`history[i].length === t + 1`) ; elle ne peut pas lire plus loin, par construction.
 *  - AUCUNE optimisation de paramètres : poids égaux, réserve de cash et fréquence de rééquilibrage fixés
 *    à l'avance (jamais ajustés après coup sur les résultats).
 *  - Déterministe et sans LLM : mêmes prix, mêmes sorties. Les métriques réutilisent `indicators.ts`.
 *
 * Hypothèses (rappelées à l'utilisateur) : décision et exécution au cours de clôture du pas t, quantités
 * fractionnaires, aucun frais ni glissement, aucune vente à découvert.
 * Ce n'est PAS une prévision : un résultat passé ne dit rien du futur.
 */

export const STRATEGIES = ['buy_hold', 'target_allocation'] as const;
export type StrategyId = (typeof STRATEGIES)[number];

export const STRATEGY_LABELS: Record<StrategyId, string> = {
  buy_hold: 'Achat-conservation (poids égaux, aucune transaction ensuite)',
  target_allocation: 'Allocation cible (poids égaux, réserve de cash, rééquilibrage périodique)',
};

export const BACKTEST_DISCLAIMER = 'Simulation pédagogique, pas une prévision : un résultat passé ne garantit rien pour la suite.';

export interface PriceSeries {
  symbol: string;
  closes: number[];
}

/** Vue de l'historique visible à l'instant t : history[i] = prix de l'actif i de 0 à t INCLUS, pas un de plus. */
export type History = number[][];

/** Poids cibles (en fraction, somme ≤ 1) ou null pour ne rien faire à cet instant. */
export type StrategyFn = (history: History, t: number) => number[] | null;

export interface StrategyParams {
  /** Part de cash gardée en réserve par l'allocation cible (fraction, 0 à 0,9). */
  reserve: number;
  /** Nombre de pas entre deux rééquilibrages (allocation cible). */
  rebalanceEvery: number;
}

export const DEFAULT_RESERVE = 0.1;

/** Construit la stratégie. Elle n'utilise que `history` (le passé) et `t`, jamais autre chose. */
export function makeStrategy(id: StrategyId, params: StrategyParams): StrategyFn {
  return (history, t) => {
    const n = history.length;
    if (id === 'buy_hold') return t === 0 ? Array.from({ length: n }, () => 1 / n) : null;
    const due = t === 0 || (params.rebalanceEvery > 0 && t % params.rebalanceEvery === 0);
    return due ? Array.from({ length: n }, () => (1 - params.reserve) / n) : null;
  };
}

export interface EquityPoint {
  step: number;
  value: number;
  /** Part investie en actifs (hors cash), en % de la valeur totale. */
  exposurePercent: number;
}

export interface BacktestTrade {
  step: number;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  amount: number;
}

export interface BacktestMetrics {
  initialValue: number;
  finalValue: number;
  returnPercent: number;
  /** Volatilité des rendements d'un pas à l'autre, annualisée si `periodsPerYear` est donné. */
  volatilityPercent: number;
  volatilityAnnualized: boolean;
  /** Pire baisse depuis un sommet, en % NÉGATIF (convention de indicators.ts : −12 = −12 %). */
  maxDrawdownPercent: number;
  /** Rendement moyen / volatilité (sans taux sans risque), null si moins de 5 rendements ou volatilité nulle. */
  sharpe: number | null;
  transactions: number;
  exposureAveragePercent: number;
  exposureFinalPercent: number;
}

export interface BacktestRun {
  steps: number;
  equity: EquityPoint[];
  trades: BacktestTrade[];
  metrics: BacktestMetrics;
  /** Pour les tests : taille de l'historique reçu par la stratégie à chaque pas (doit valoir t + 1). */
  visibleLengths: number[];
}

export interface BacktestInput {
  series: PriceSeries[];
  initialCash: number;
  strategy: StrategyFn;
  /** Pas par an pour annualiser (252 jours de bourse, par exemple). null : pas d'annualisation. */
  periodsPerYear: number | null;
}

const MIN_TRADE_AMOUNT = 0.01;

export class BacktestInputError extends Error {}

/** Rejoue la stratégie pas à pas. Les séries doivent être alignées (même longueur, mêmes dates). */
export function runBacktest(input: BacktestInput): BacktestRun {
  const { series, initialCash } = input;
  if (series.length === 0) throw new BacktestInputError('Aucune série de prix.');
  const steps = series[0]!.closes.length;
  if (steps < 2) throw new BacktestInputError('Il faut au moins deux pas de temps.');
  if (series.some((s) => s.closes.length !== steps)) throw new BacktestInputError('Les séries doivent avoir la même longueur.');
  if (series.some((s) => s.closes.some((p) => !Number.isFinite(p) || p <= 0))) throw new BacktestInputError('Prix invalides.');
  if (!(initialCash > 0)) throw new BacktestInputError('Capital initial invalide.');

  const quantities = series.map(() => 0);
  let cash = initialCash;
  const equity: EquityPoint[] = [];
  const trades: BacktestTrade[] = [];
  const visibleLengths: number[] = [];

  for (let t = 0; t < steps; t += 1) {
    // La stratégie ne voit que le passé : tranches 0..t INCLUS, copiées pour qu'elle ne puisse rien modifier.
    const history: History = series.map((s) => s.closes.slice(0, t + 1));
    visibleLengths.push(history[0]!.length);
    const weights = input.strategy(history, t);

    const prices = series.map((s) => s.closes[t]!);
    if (weights) {
      const total = cash + quantities.reduce((sum, q, i) => sum + q * prices[i]!, 0);
      // Ventes d'abord, puis achats : le cash ne devient jamais négatif.
      const plan = series.map((s, i) => ({ i, symbol: s.symbol, delta: ((weights[i] ?? 0) * total) / prices[i]! - quantities[i]! }));
      for (const step of [...plan.filter((p) => p.delta < 0), ...plan.filter((p) => p.delta >= 0)]) {
        const amount = Math.abs(step.delta) * prices[step.i]!;
        if (amount < MIN_TRADE_AMOUNT) continue;
        const side = step.delta < 0 ? 'sell' : 'buy';
        const quantity = Math.min(Math.abs(step.delta), side === 'sell' ? quantities[step.i]! : Number.POSITIVE_INFINITY);
        // Jamais plus que le cash (arrondis) : on borne l'achat.
        const spend = side === 'buy' ? Math.min(quantity * prices[step.i]!, cash) : quantity * prices[step.i]!;
        const traded = spend / prices[step.i]!;
        if (spend < MIN_TRADE_AMOUNT) continue;
        quantities[step.i] = side === 'buy' ? quantities[step.i]! + traded : quantities[step.i]! - traded;
        cash += side === 'buy' ? -spend : spend;
        trades.push({ step: t, symbol: step.symbol, side, quantity: round(traded, 6), price: prices[step.i]!, amount: round(spend, 2) });
      }
    }

    const invested = quantities.reduce((sum, q, i) => sum + q * prices[i]!, 0);
    const value = cash + invested;
    equity.push({ step: t, value: round(value, 2), exposurePercent: value > 0 ? round((invested / value) * 100, 2) : 0 });
  }

  const values = equity.map((point) => point.value);
  const periods = input.periodsPerYear ?? 1;
  const finalValue = values[values.length - 1]!;
  const sharpe = riskAdjusted(values, periods);
  const metrics: BacktestMetrics = {
    initialValue: round(initialCash, 2),
    finalValue,
    returnPercent: round((finalValue / initialCash - 1) * 100, 2),
    volatilityPercent: round(annualVolatility(values, periods) * 100, 2),
    volatilityAnnualized: input.periodsPerYear !== null,
    maxDrawdownPercent: round(maxDrawdown(values) * 100, 2),
    sharpe: sharpe === null ? null : round(sharpe, 2),
    transactions: trades.length,
    exposureAveragePercent: round(equity.reduce((sum, point) => sum + point.exposurePercent, 0) / equity.length, 2),
    exposureFinalPercent: equity[equity.length - 1]!.exposurePercent,
  };
  return { steps, equity, trades, metrics, visibleLengths };
}

/** Aligne des séries datées sur leurs dates COMMUNES (la crypto cote le week-end, pas les actions). */
export function alignOnCommonDates(inputs: Array<{ symbol: string; dates: string[]; closes: number[] }>): { dates: string[]; series: PriceSeries[] } {
  if (inputs.length === 0) return { dates: [], series: [] };
  const maps = inputs.map((input) => new Map(input.dates.map((date, i) => [date, input.closes[i]!])));
  const dates = [...maps[0]!.keys()].filter((date) => maps.every((m) => m.has(date))).sort();
  return {
    dates,
    series: inputs.map((input, i) => ({ symbol: input.symbol, closes: dates.map((date) => maps[i]!.get(date)!) })),
  };
}
