import "./TargetAllocationView.css";

const number = (value, digits = 2) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(value ?? 0);
const percent = (value, digits = 1) => `${number(value, digits)} %`;
const money = (value) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value ?? 0);
const signedPoints = (value) => `${(value ?? 0) > 0 ? "+" : ""}${number(value, 1)} pt`;
const signedMoney = (value) => `${(value ?? 0) > 0 ? "+" : ""}${money(value)}`;

const STATUS_LABEL = {
  on_target: { text: "Sur la cible", tone: "ok" },
  overweight: { text: "Sur-pondérée", tone: "warn" },
  underweight: { text: "Sous-pondérée", tone: "info" },
};

const POCKET_LABEL = {
  commodities: "Matières premières (hors pétrole)",
  tech: "Actions technologiques",
  oil: "Pétrole",
};

function GapCell({ gap, tolerance }) {
  const tone = Math.abs(gap) <= tolerance ? "ok" : gap > 0 ? "warn" : "info";
  return <td className={`ta-gap is-${tone}`}>{signedPoints(gap)}</td>;
}

function SuggestionCard({ suggestion }) {
  const verb = suggestion.action === "sell" ? "Alléger" : "Renforcer";
  return (
    <li className={`tav-suggestion is-${suggestion.action}`}>
      <div className="tav-suggestion__head">
        <span className="tav-tag">{verb}</span>
        <strong>{money(suggestion.amount)}</strong>
      </div>
      <p>{suggestion.text}</p>
      {suggestion.legs.length > 0 && (
        <div className="tav-table-wrap">
          <table className="tav-legs">
            <thead>
              <tr>
                <th>Actif</th>
                <th>Montant</th>
                <th>Quantité indicative</th>
                <th>Prix de référence</th>
              </tr>
            </thead>
            <tbody>
              {suggestion.legs.map((leg) => (
                <tr key={leg.symbol}>
                  <td>
                    {leg.symbol}
                    {leg.newPosition && <em> · nouvelle ligne</em>}
                  </td>
                  <td>{money(leg.amount)}</td>
                  <td>{leg.quantity === null ? "—" : number(leg.quantity, 4)}</td>
                  <td>{leg.price === null ? "—" : money(leg.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}

/**
 * « Cible vs actuel » : poids actuels par actif, poids cibles par poche (matières premières, tech,
 * pétrole), écarts, plafond de concentration et suggestions de rééquilibrage. Affichage seul : tout est
 * calculé par le serveur et aucune suggestion n'est exécutée. Ce n'est pas un portefeuille « optimal ».
 */
export default function TargetAllocationView({ target, error = "", loading = false, onOpenRisk }) {
  if (!target) {
    return (
      <section className="tav" aria-label="Cible contre actuel">
        <h4 className="tav-title">Cible vs actuel</h4>
        {error ? (
          <p className="tav-error" role="alert">{error}</p>
        ) : (
          <p className="tav-note">{loading ? "Calcul de la cible…" : "Allocation cible indisponible pour le moment."}</p>
        )}
      </section>
    );
  }

  const overCap = target.assets.filter((asset) => asset.overCap);
  const sells = target.suggestions.filter((item) => item.action === "sell");
  const buys = target.suggestions.filter((item) => item.action === "buy");

  return (
    <section className="tav" aria-label="Cible contre actuel">
      <div className="tav-head">
        <h4 className="tav-title">Cible vs actuel</h4>
        <span className="tav-tag tav-tag--soft">Cible pédagogique · non optimale</span>
      </div>

      <p className={`tav-summary is-${target.status}`} role={target.status === "concentrated" ? "alert" : "status"}>
        {target.summary}
      </p>

      <div className="tav-table-wrap">
        <table className="tav-table">
          <caption className="tav-sr">Poids cible et actuel par poche</caption>
          <thead>
            <tr>
              <th>Poche</th>
              <th>Cible</th>
              <th>Actuel</th>
              <th>Écart</th>
              <th>À acheter / alléger</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {target.pockets.map((row) => {
              const status = STATUS_LABEL[row.status];
              return (
                <tr key={row.pocket} data-testid={`target-row-${row.pocket}`}>
                  <th scope="row">
                    {row.label}
                    {row.pocket === "oil" && <small>sous-poche des matières premières</small>}
                  </th>
                  <td>{percent(row.targetPercent)}</td>
                  <td>{percent(row.currentPercent)}</td>
                  <GapCell gap={row.gapPercent} tolerance={target.tolerancePoints} />
                  <td>{signedMoney(row.deltaValue)}</td>
                  <td><span className={`tav-badge is-${status.tone}`}>{status.text}</span></td>
                </tr>
              );
            })}
            <tr data-testid="target-row-cash">
              <th scope="row">Cash (réserve)</th>
              <td>{percent(target.reservePercent)}</td>
              <td>{percent(target.cashPercent)}</td>
              <GapCell gap={target.cashGapPercent} tolerance={target.tolerancePoints} />
              <td>—</td>
              <td />
            </tr>
            {target.outsidePockets.value > 0 && (
              <tr data-testid="target-row-outside">
                <th scope="row">
                  Hors poches
                  <small>{target.outsidePockets.symbols.join(", ")}</small>
                </th>
                <td>—</td>
                <td>{percent(target.outsidePockets.percent)}</td>
                <td>—</td>
                <td>—</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="tav-assets">
        <h5>Poids par actif · plafond {percent(target.capPercent, 0)}</h5>
        {target.assets.length === 0 ? (
          <p className="tav-note">Aucun actif détenu.</p>
        ) : (
          <ul>
            {target.assets.map((asset) => (
              <li key={asset.symbol} className={asset.overCap ? "is-alert" : ""} data-testid={`asset-cap-${asset.symbol}`}>
                <span>
                  {asset.symbol}
                  <small>{asset.pocket ? POCKET_LABEL[asset.pocket] : "Hors poches"}</small>
                </span>
                <strong>{percent(asset.weightPercent)}</strong>
                {asset.overCap && <em>Au-dessus du plafond : alléger d’environ {money(asset.excessValue)}</em>}
              </li>
            ))}
          </ul>
        )}
        {overCap.length > 0 && <p className="tav-note">Un actif trop lourd expose tout le portefeuille à sa seule baisse.</p>}
      </div>

      <div className="tav-suggestions">
        <h5>Suggestions de rééquilibrage</h5>
        <p className="tav-note">Aucun ordre n’est passé : tu décides, et c’est toi qui passes les ordres si tu le souhaites.</p>
        {target.suggestions.length === 0 ? (
          <p className="tav-note" data-testid="no-suggestion">
            Aucune suggestion : rien à rééquilibrer pour l’instant.
          </p>
        ) : (
          <ul>
            {[...sells, ...buys].map((suggestion, index) => (
              <SuggestionCard key={`${suggestion.action}-${suggestion.reason}-${suggestion.pocket ?? "asset"}-${index}`} suggestion={suggestion} />
            ))}
          </ul>
        )}
        {target.fundingShortfall > 0 && (
          <p className="tav-warn" role="status">
            Les achats suggérés dépassent de {money(target.fundingShortfall)} le cash disponible (cash actuel + ventes suggérées) :
            étale-les dans le temps ou revois la cible.
          </p>
        )}
      </div>

      <div className="tav-risk">
        <p>
          <strong>Minimiser le risque</strong>, ici, c’est diversifier (plusieurs poches), plafonner chaque actif à{" "}
          {percent(target.capPercent, 0)} et suivre la volatilité, le drawdown, la VaR et le ratio de Sharpe du portefeuille.
          Ce n’est pas une optimisation parfaite et ça ne garantit aucun gain.
        </p>
        {onOpenRisk && (
          <button type="button" onClick={onOpenRisk}>
            Voir les métriques de risque
          </button>
        )}
      </div>

      <details className="tav-details">
        <summary>Hypothèses et limites</summary>
        <ul>
          {target.assumptions.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p>{target.disclaimer}</p>
      </details>
    </section>
  );
}
