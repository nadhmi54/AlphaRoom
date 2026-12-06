import { useCallback, useEffect, useState } from 'react';
import { getMarketNews } from '../../services/marketService.js';

/** Actualités de l'actif choisi (ou de l'ensemble des marchés sans actif). Un appel par actif : le serveur met en cache. */
export default function useMarketNews(symbol) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: '' }));
    getMarketNews(symbol)
      .then((data) => !cancelled && setState({ data, loading: false, error: '' }))
      .catch((error) => !cancelled && setState({ data: null, loading: false, error: error?.message || 'Actualités indisponibles.' }));
    return () => {
      cancelled = true;
    };
  }, [symbol, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { ...state, reload };
}
