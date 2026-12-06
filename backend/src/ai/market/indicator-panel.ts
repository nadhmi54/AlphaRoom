import { findMarketAsset, roundAssetPrice } from '../../portefeuille/trading/market-assets.js';
import { atr, levels, rsi, sma, type Candle } from './indicators.js';

/**
 * Panneau « Analyse technique » : RSI(14), SMA 20 / 50, ATR(14), supports et résistances
 * sur 20 bougies. AUCUNE formule n'est écrite ici : tout vient de `indicators.ts`
 * (la même source que le Market Analyst et le Coach). Ce fichier ne fait que
 *   1. vérifier qu'il y a assez de bougies (sinon « données insuffisantes », jamais de valeur inventée) ;
 *   2. arrondir et ajouter l'unité.
 *
 * Fonctions pures, déterministes, sans réseau : mêmes bougies, mêmes sorties.
 */

export const RSI_PERIOD = 14;
export const SMA_SHORT_PERIOD = 20;
export const SMA_LONG_PERIOD = 50;
export const ATR_PERIOD = 14;
export const LEVELS_PERIOD = 20;

/** Fenêtres demandables à l'endpoint : nombre de bougies journalières retenues (≈ 1, 3 et 6 mois). */
export const INDICATOR_RANGES = { '1m': 30, '3m': 90, '6m': 130 } as const;
export type IndicatorRange = keyof typeof INDICATOR_RANGES;
export const DEFAULT_INDICATOR_RANGE: IndicatorRange = '6m';

export const INDICATOR_DISCLAIMER =
  'Indicateurs calculés sur des données passées : ce sont des repères de lecture, pas des prévisions ni des conseils d’achat ou de vente.';

export type IndicatorStatus = 'ok' | 'insufficient';

export interface IndicatorValue {
  /** `insufficient` : pas assez de bougies, `value` vaut alors null (jamais une valeur de remplacement). */
  status: IndicatorStatus;
  value: number | null;
  /** Unité de la valeur : « /100 » pour le RSI, l'unité de prix pour les autres. */
  unit: string;
  /** Nombre minimal de bougies nécessaires. */
  required: number;
  /** Nombre de bougies disponibles. */
  available: number;
  /** Message prêt à afficher quand la donnée manque. */
  message?: string;
}

export interface IndicatorSet {
  rsi14: IndicatorValue;
  sma20: IndicatorValue;
  sma50: IndicatorValue;
  atr14: IndicatorValue;
  support20: IndicatorValue;
  resistance20: IndicatorValue;
}

export type RsiReading = 'overbought' | 'oversold' | 'neutral' | null;

export interface IndicatorPanel {
  /** Nombre de bougies réellement utilisées. */
  candles: number;
  indicators: IndicatorSet;
  /** Lecture du RSI avec les seuils 70 / 30 ; null si le RSI n'est pas calculable. */
  rsiReading: RsiReading;
}

/** Libellé d'unité de prix d'un actif de la plateforme : « USD par once troy (oz) ». */
export function priceUnitFor(symbol: string): string {
  const asset = findMarketAsset(symbol);
  return asset ? `${asset.currency} par ${asset.unit}` : 'USD';
}

function missing(unit: string, required: number, available: number): IndicatorValue {
  return {
    status: 'insufficient',
    value: null,
    unit,
    required,
    available,
    message: `Données insuffisantes : ${required} bougies nécessaires, ${available} disponible${available > 1 ? 's' : ''}.`,
  };
}

function present(value: number, unit: string, required: number, available: number): IndicatorValue {
  return { status: 'ok', value, unit, required, available };
}

export interface BuildOptions {
  /** Arrondi des valeurs de prix (par défaut 4 décimales). */
  roundPrice?: (value: number) => number;
  /** Unité affichée pour les valeurs de prix. */
  priceUnit?: string;
}

const defaultRound = (value: number) => Math.round(value * 10_000) / 10_000;

/** Calcule le panneau pour une série de bougies (la plus ancienne en premier). */
export function buildIndicatorPanel(candles: Candle[], options: BuildOptions = {}): IndicatorPanel {
  const roundPrice = options.roundPrice ?? defaultRound;
  const priceUnit = options.priceUnit ?? 'USD';
  const n = candles.length;
  const closes = candles.map((c) => c.close);

  const rsiValue = n >= RSI_PERIOD + 1 ? rsi(closes, RSI_PERIOD) : null;
  const sma20 = n >= SMA_SHORT_PERIOD ? sma(closes, SMA_SHORT_PERIOD) : null;
  const sma50 = n >= SMA_LONG_PERIOD ? sma(closes, SMA_LONG_PERIOD) : null;
  const atrValue = n >= ATR_PERIOD + 1 ? atr(candles, ATR_PERIOD) : null;
  const range = n >= LEVELS_PERIOD ? levels(candles, LEVELS_PERIOD) : null;

  const indicators: IndicatorSet = {
    rsi14:
      rsiValue === null
        ? missing('/100', RSI_PERIOD + 1, n)
        : present(Math.round(rsiValue * 10) / 10, '/100', RSI_PERIOD + 1, n),
    sma20: sma20 === null ? missing(priceUnit, SMA_SHORT_PERIOD, n) : present(roundPrice(sma20), priceUnit, SMA_SHORT_PERIOD, n),
    sma50: sma50 === null ? missing(priceUnit, SMA_LONG_PERIOD, n) : present(roundPrice(sma50), priceUnit, SMA_LONG_PERIOD, n),
    atr14: atrValue === null ? missing(priceUnit, ATR_PERIOD + 1, n) : present(roundPrice(atrValue), priceUnit, ATR_PERIOD + 1, n),
    support20: range === null ? missing(priceUnit, LEVELS_PERIOD, n) : present(roundPrice(range.support), priceUnit, LEVELS_PERIOD, n),
    resistance20: range === null ? missing(priceUnit, LEVELS_PERIOD, n) : present(roundPrice(range.resistance), priceUnit, LEVELS_PERIOD, n),
  };

  let rsiReading: RsiReading = null;
  if (rsiValue !== null) rsiReading = rsiValue >= 70 ? 'overbought' : rsiValue <= 30 ? 'oversold' : 'neutral';
  return { candles: n, indicators, rsiReading };
}

export interface MarketIndicatorsResponse {
  available: true;
  symbol: string;
  name: string;
  range: IndicatorRange;
  /** Granularité des bougies : jour pour le marché, minute pour la salle. */
  interval: 'day' | 'minute';
  /** Dernière bougie utilisée (jour ISO pour le marché). */
  asOf: string;
  generatedAt: string;
  source: string;
  /** Vrai si le cours vient d'un substitut (pas le cours officiel de l'actif). */
  proxy: boolean;
  priceUnit: string;
  candles: number;
  indicators: IndicatorSet;
  rsiReading: RsiReading;
  disclaimer: string;
}

export interface MarketIndicatorsUnavailable {
  available: false;
  symbol: string;
  reason: string;
  generatedAt: string;
}

/** Réponse de `GET /market/indicators` à partir d'un historique réel déjà chargé. */
export function marketIndicatorsFor(args: {
  symbol: string;
  range: IndicatorRange;
  candles: Candle[];
  source: string;
  proxy: boolean;
  now?: Date;
}): MarketIndicatorsResponse {
  const { symbol, range } = args;
  const kept = args.candles.slice(-INDICATOR_RANGES[range]);
  const panel = buildIndicatorPanel(kept, { roundPrice: (v) => roundAssetPrice(symbol, v), priceUnit: priceUnitFor(symbol) });
  return {
    available: true,
    symbol,
    name: findMarketAsset(symbol)?.name ?? symbol,
    range,
    interval: 'day',
    asOf: kept.at(-1)?.t ?? '',
    generatedAt: (args.now ?? new Date()).toISOString(),
    source: args.source,
    proxy: args.proxy,
    priceUnit: priceUnitFor(symbol),
    candles: panel.candles,
    indicators: panel.indicators,
    rsiReading: panel.rsiReading,
    disclaimer: INDICATOR_DISCLAIMER,
  };
}
