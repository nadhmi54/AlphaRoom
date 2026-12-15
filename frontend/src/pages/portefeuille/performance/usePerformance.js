import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../../services/apiClient.js";
import { getPerformanceSession } from "../../../services/performanceService.js";

const SESSION_REFRESH_MS = 5_000;

/**
 * Charge exclusivement les indicateurs et les relevés de la séance intraday.
 * La séance est actualisée périodiquement afin de faire apparaître les nouveaux
 * trades et les échantillons capturés pendant qu'une position reste ouverte.
 */
export default function usePerformance(portfolioId) {
  const [session, setSession] = useState(null);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!portfolioId) {
      setSession(null);
      setSessionUnavailable(false);
      setError("");
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    try {
      const nextSession = await getPerformanceSession(portfolioId);
      if (id !== requestId.current) return;
      setSession(nextSession);
      setSessionUnavailable(false);
      setError("");
    } catch (requestError) {
      if (id !== requestId.current) return;
      setSession(null);
      if (requestError instanceof ApiError && requestError.status === 401) {
        setError("Connectez-vous pour consulter les indicateurs de la séance.");
        setSessionUnavailable(false);
      } else {
        setError("");
        setSessionUnavailable(true);
      }
    } finally {
      if (id === requestId.current && !silent) setLoading(false);
    }
  }, [portfolioId]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load({ silent: true }), SESSION_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => () => {
    requestId.current += 1;
  }, []);

  return { session, sessionUnavailable, loading, error, reload: load };
}
