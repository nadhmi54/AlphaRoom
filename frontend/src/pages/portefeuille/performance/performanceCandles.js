import { aggregateToCandles } from '../../../utils/candlestick.js';

/**
 * Intervalles proposés pour les bougies de la séance.
 *
 * Volontairement limités à 1 min / 5 min / 15 min / 1 h (l'échelle d'une
 * séance de trading) : on ne réutilise pas `INTERVALS` du module marché, qui
 * s'arrête à 15 min et dont les pas de quelques secondes n'ont pas de sens ici.
 */
export const PERFORMANCE_INTERVALS = [
  { key: '1m', label: '1 min', seconds: 60 },
  { key: '5m', label: '5 min', seconds: 300 },
  { key: '15m', label: '15 min', seconds: 900 },
  { key: '1h', label: '1 h', seconds: 3600 },
];

export const DEFAULT_INTERVAL = '5m';

/** Durée en secondes d'un intervalle ; retombe sur 5 min si la clé est inconnue. */
export function intervalSeconds(key) {
  const found = PERFORMANCE_INTERVALS.find((item) => item.key === key);
  return found ? found.seconds : 300;
}

/**
 * Regroupe les points de la séance `{ t, value }` en bougies OHLC
 * `{ time, open, high, low, close }` pour l'intervalle demandé.
 *
 * C'est de l'agrégation OHLC générique : chaque point de la séance est une
 * cotation de la **valeur du portefeuille**, donc ouverture = première valeur
 * de la fenêtre, clôture = dernière, plus haut / plus bas = extrêmes.
 */
export function buildCandles(samples = [], intervalKey = DEFAULT_INTERVAL) {
  const points = (samples ?? []).map((sample) => ({ t: sample.t, price: sample.value }));
  return aggregateToCandles(points, intervalSeconds(intervalKey));
}
