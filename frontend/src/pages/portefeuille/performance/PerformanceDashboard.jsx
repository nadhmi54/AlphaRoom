import PerformanceCandles from "./PerformanceCandles.jsx";
import usePerformance from "./usePerformance.js";
import { buildInsights } from "./performanceInsights.js";
import "./PerformanceDashboard.css";

const money = (value) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value ?? 0);

const timeLabel = (timestamp) =>
  timestamp
    ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        .format(new Date(timestamp * 1000))
    : "";

/**
 * Indicateurs de performance et de risque du portefeuille (module M3).
 *
 * Les quatre indicateurs et la courbe utilisent exclusivement les relevés
 * intraday pris après les trades et pendant les positions ouvertes.
 */
export default function PerformanceDashboard({ portfolioId, initialCash }) {
  const { session, sessionUnavailable, loading, error, reload } =
    usePerformance(portfolioId);

  if (!portfolioId) {
    return (
      <section className="m1-card pf-panel">
        <p className="pf-state">
          Votre portefeuille n’est pas encore créé : passez un premier ordre pour activer le suivi
          des performances.
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="m1-card pf-panel">
        <div className="m1-message m1-message--error" role="alert">
          <span>{error}</span>
          <button type="button" className="m1-refresh" onClick={reload} disabled={loading}>
            {loading ? "Chargement…" : "Réessayer"}
          </button>
        </div>
      </section>
    );
  }

  const insights = buildInsights(session);
  const lastSample = session?.samples?.at(-1);

  return (
    <div className="pf" aria-busy={loading}>
      <section className="m1-card pf-panel" aria-label="Indicateurs intraday de performance">
        <div className="m1-card-heading">
          <div>
            <span className="ck-eyebrow">SÉANCE EN COURS</span>
            <h3>
              Indicateurs instantanés
              {session && (
                <span>
                  {session.observations} relevé{session.observations === 1 ? "" : "s"} aujourd’hui
                </span>
              )}
            </h3>
          </div>
          <button type="button" className="m1-refresh" onClick={reload} disabled={loading}>
            {loading ? "Actualisation…" : "Actualiser"}
          </button>
        </div>

        {loading && !session && <p className="pf-state">Chargement des relevés de la séance…</p>}

        {session && (
          <>
            <p className="pf-summary">
              <span>
                Dernière valeur observée{lastSample ? ` à ${timeLabel(lastSample.t)}` : ""} :{" "}
                <strong>{money(session.totalValue)}</strong>
              </span>
              <em>Calculs basés uniquement sur les relevés de cette séance</em>
            </p>

            <ul className="pf-kpis">
              {insights.map((insight) => (
                <li key={insight.key} className="pf-kpi" data-available={insight.available}>
                  <span className="pf-kpi-label">{insight.label}</span>
                  <strong
                    className={`pf-kpi-value ${
                      insight.key === "sharpeRatio" && insight.rawValue < 0 ? "is-down" : ""
                    }`}
                  >
                    {insight.available ? insight.display : "—"}
                  </strong>
                  <span className="pf-kpi-hint">
                    {insight.available ? insight.explanation : insight.pendingHint}
                  </span>
                  <details className="pf-kpi-formula">
                    <summary>Comment c’est calculé</summary>
                    <p>{insight.formula}</p>
                  </details>
                </li>
              ))}
            </ul>

            {insights.some((insight) => !insight.available) && (
              <p className="pf-notice">
                Les valeurs se recalculent à chaque nouveau relevé. Un trade déclenche un point ; si
                une position reste ouverte, un autre relevé est pris toutes les 15 secondes. Chaque
                indicateur apparaît dès que ses données minimales sont disponibles.
              </p>
            )}
          </>
        )}
      </section>

      {sessionUnavailable && (
        <p className="pf-notice" role="status">
          Les relevés intraday sont temporairement indisponibles. Vérifiez que la migration
          « performance_intraday_values » a été appliquée à Supabase. Aucun indicateur historique
          n’est utilisé en remplacement.
        </p>
      )}

      <PerformanceCandles samples={session?.samples ?? []} referenceValue={initialCash} />
    </div>
  );
}
