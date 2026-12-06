import { useEffect, useState } from 'react';
import { getMarketCandles } from '../../services/marketService.js';

/** "2026-10-08" → secondes epoch UTC (le format attendu par le graphique). */
const toSeconds = (day) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000);

/**
 * Bougies journalières réelles d'un actif (Binance / Yahoo via le serveur). `enabled` à faux : aucun appel.
 * Sans historique, `data.available` vaut false et `candles` reste vide : aucune bougie n'est inventée.
 */
export default function useDailyCandles(symbol, enabled, range = '6m') {
  const [state, setState] = useState({ candles: [], source: '', loading: false, error: '', unavailable: '' });

  useEffect(() => {
    if (!enabled || !symbol) return undefined;
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: '', unavailable: '' }));
    getMarketCandles(symbol, range)
      .then((data) => {
        if (cancelled) return;
        if (!data?.available) {
          setState({ candles: [], source: '', loading: false, error: '', unavailable: data?.reason || 'Historique indisponible.' });
          return;
        }
        const candles = (data.candles ?? [])
          .map((c) => ({ time: toSeconds(c.t), open: c.open, high: c.high, low: c.low, close: c.close }))
          .filter((c) => Number.isFinite(c.time));
        setState({ candles, source: data.source ?? '', loading: false, error: '', unavailable: '' });
      })
      .catch((error) => {
        if (cancelled) return;
        const unknown = error?.status === 404;
        setState({
          candles: [],
          source: '',
          loading: false,
          error: unknown ? '' : error?.message || 'Historique indisponible.',
          unavailable: unknown ? 'Route /market/candles introuvable ou actif sans historique (redémarre le backend s’il vient d’être mis à jour).' : '',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, enabled, range]);

  return state;
}
