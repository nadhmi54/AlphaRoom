import type { SessionData } from '../contract/session-data.js';
import { INDICATOR_DISCLAIMER, buildIndicatorPanel, type IndicatorPanel } from './indicator-panel.js';
import type { Candle } from './indicators.js';

/**
 * Analyse technique d'une salle de simulation. Les indicateurs sont calculés sur les prix déjà
 * joués (`session.prices`, une valeur par minute de simulation, jamais au-delà de la minute
 * actuelle) : aucune donnée du futur du scénario ne peut entrer dans le calcul.
 * Les formules sont celles de `indicators.ts`.
 *
 * Le prix de chaque minute fait office de clôture ET de plus haut / plus bas : l'ATR vaut alors
 * l'écart moyen de clôture à clôture, et supports / résistances sont les extrêmes des clôtures.
 */

export interface RoomIndicators {
  available: true;
  symbol: string;
  symbols: string[];
  interval: 'minute';
  /** Dernière minute de simulation utilisée. */
  asOfMinute: number;
  durationMinutes: number;
  priceUnit: string;
  candles: number;
  indicators: IndicatorPanel['indicators'];
  rsiReading: IndicatorPanel['rsiReading'];
  note: string;
  disclaimer: string;
}

export interface RoomIndicatorsUnavailable {
  available: false;
  symbol: string | null;
  symbols: string[];
  reason: string;
}

export const ROOM_INDICATORS_NOTE =
  'Calculé sur les prix de la séance déjà joués (une valeur par minute). Rien de ce qui reste à venir dans le scénario n’est utilisé.';

/** Bougies « minute » : une valeur par minute, la plus ancienne d'abord, jamais au-delà de `upToMinute`. */
export function roomCandles(session: SessionData, symbol: string, upToMinute?: number): Candle[] {
  const limit = upToMinute ?? Number.POSITIVE_INFINITY;
  const byMinute = new Map<number, number>();
  for (const point of session.prices) {
    if (point.symbol === symbol && point.minute <= limit && Number.isFinite(point.price) && point.price > 0) {
      byMinute.set(point.minute, point.price);
    }
  }
  return [...byMinute.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([minute, price]) => ({ t: `min ${minute}`, open: price, high: price, low: price, close: price }));
}

export function roomIndicators(session: SessionData, requestedSymbol?: string): RoomIndicators | RoomIndicatorsUnavailable {
  const symbols = session.symbols;
  const symbol = requestedSymbol && symbols.includes(requestedSymbol) ? requestedSymbol : symbols[0];
  if (!symbol) return { available: false, symbol: null, symbols, reason: 'Aucun actif dans cette salle.' };
  if (requestedSymbol && !symbols.includes(requestedSymbol)) {
    return { available: false, symbol: requestedSymbol, symbols, reason: `L’actif ${requestedSymbol} ne fait pas partie de cette salle.` };
  }
  const candles = roomCandles(session, symbol);
  if (candles.length === 0) {
    return { available: false, symbol, symbols, reason: 'Aucun prix joué pour le moment : la séance vient de démarrer.' };
  }
  const panel = buildIndicatorPanel(candles, { priceUnit: '$US' });
  const lastMinute = Number(candles.at(-1)!.t.replace('min ', ''));
  return {
    available: true,
    symbol,
    symbols,
    interval: 'minute',
    asOfMinute: lastMinute,
    durationMinutes: session.durationMinutes,
    priceUnit: '$US',
    candles: panel.candles,
    indicators: panel.indicators,
    rsiReading: panel.rsiReading,
    note: ROOM_INDICATORS_NOTE,
    disclaimer: INDICATOR_DISCLAIMER,
  };
}
