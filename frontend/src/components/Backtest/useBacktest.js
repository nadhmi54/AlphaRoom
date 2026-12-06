import { useCallback, useRef, useState } from 'react';
import { getMarketBacktest } from '../../services/marketService.js';

/** Lance un backtest à la demande (jamais automatiquement : c'est un calcul, pas un flux). */
export default function useBacktest() {
  const [state, setState] = useState({ data: null, loading: false, error: '' });
  const latest = useRef(0);

  const run = useCallback((params) => {
    const id = (latest.current += 1);
    setState((current) => ({ ...current, loading: true, error: '' }));
    return getMarketBacktest(params)
      .then((data) => id === latest.current && setState({ data, loading: false, error: '' }))
      .catch((error) => id === latest.current && setState({ data: null, loading: false, error: error?.message || 'Backtest indisponible.' }));
  }, []);

  return { ...state, run };
}
