import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../services/apiClient.js';
import { getAiIndicators } from '../../services/gameRoomService.js';
import { getMarketIndicators } from '../../services/marketService.js';

export const INDICATOR_RANGE_OPTIONS = [
  { id: '1m', label: '1 mois' },
  { id: '3m', label: '3 mois' },
  { id: '6m', label: '6 mois' },
];

const describe = (error) => error?.message || 'Analyse technique indisponible.';

/**
 * Indicateurs d'un actif du marché (bougies journalières réelles). Un seul appel par actif et par
 * fenêtre : l'historique est journalier, inutile de l'interroger à la seconde.
 */
export function useMarketIndicators(symbol, range = '6m') {
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!symbol) {
      setState({ data: null, loading: false, error: '' });
      return undefined;
    }
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: '' }));
    getMarketIndicators(symbol, range)
      .then((data) => !cancelled && setState({ data, loading: false, error: '' }))
      .catch((error) => {
        if (cancelled) return;
        // Actif hors du registre de la plateforme : pas d'historique journalier, ce n'est pas une panne.
        if (error instanceof ApiError && error.status === 404) {
          setState({
            data: { available: false, symbol, reason: 'Pas d’historique journalier pour cet actif : l’analyse technique couvre les actifs suivis par la plateforme.' },
            loading: false,
            error: '',
          });
          return;
        }
        setState({ data: null, loading: false, error: describe(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, range, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { ...state, reload };
}

const POLL_MS = 10_000;

/** Indicateurs de la salle : interrogés seulement quand le panneau est ouvert, onglet visible. */
export function useRoomIndicators(roomId, symbol, enabled) {
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (!roomId || busy.current) return;
    busy.current = true;
    try {
      const data = await getAiIndicators(roomId, symbol);
      setState({ data, loading: false, error: '' });
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: describe(error) }));
    } finally {
      busy.current = false;
    }
  }, [roomId, symbol]);

  useEffect(() => {
    if (!enabled || !roomId) return undefined;
    setState((current) => ({ ...current, loading: true }));
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, roomId, load]);

  return { ...state, reload: load };
}
