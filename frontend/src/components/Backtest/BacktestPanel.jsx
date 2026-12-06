import { useState } from 'react';
import useBacktest from './useBacktest.js';
import './BacktestPanel.css';

const fr = (value, digits = 2) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
const signed = (value, digits = 2) => `${value > 0 ? '+' : ''}${fr(value, digits)}`;

const SOURCES = [
  { id: 'historique', label: 'Historique réel (XAU/USD, AAPL, WTI/USD)' },
  { id: 'scenario', label: 'Scénario Panic Tuesday (Game Room)' },
];
const STRATEGIES = [
  { id: 'buy_hold', label: 'Achat-conservation', hint: 'Poids égaux à l’ouverture, aucune transaction ensuite.' },
  { id: 'target_allocation', label: 'Allocation cible', hint: 'Poids égaux + réserve de cash, rééquilibrage périodique.' },
];

/** Courbe de valeur du portefeuille simulé (SVG, sans dépendance). */
function EquityChart({ points, initial }) {
  const width = 600;
  const height = 160;
  const values = points.map((p) => p.value);
  const min = Math.min(...values, initial);
  const max = Math.max(...values, initial);
  const span = max - min || 1;
  const x = (i) => (points.length > 1 ? (i / (points.length - 1)) * width : 0);
  const y = (v) => height - ((v - min) / span) * (height - 8) - 4;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  return (
    <svg className="bt-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Valeur du portefeuille simulé de ${fr(points[0].value, 0)} à ${fr(points.at(-1).value, 0)} USD`} preserveAspectRatio="none">
      <line x1="0" x2={width} y1={y(initial)} y2={y(initial)} className="bt-chart__base" />
      <path d={path} className="bt-chart__line" fill="none" />
    </svg>
  );
}

function Metric({ id, label, value, hint, tone }) {
  return (
    <div className={`bt-metric${tone ? ` bt-metric--${tone}` : ''}`} data-testid={`bt-${id}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Result({ data }) {
  const m = data.metrics;
  const stepWord = data.period.stepUnit === 'jour' ? 'jours' : 'minutes';
  return (
    <div className="bt-result">
      <p className="bt-meta">
        {data.strategyLabel} · {data.period.steps} {stepWord} ({data.period.from} → {data.period.to}) · {data.dataSource}
      </p>
      <div className="bt-metrics">
        <Metric id="initial" label="Valeur initiale" value={`${fr(m.initialValue, 0)} USD`} />
        <Metric id="final" label="Valeur finale" value={`${fr(m.finalValue, 0)} USD`} />
        <Metric id="return" label="Rendement" value={`${signed(m.returnPercent)} %`} tone={m.returnPercent >= 0 ? 'up' : 'down'} />
        <Metric
          id="volatility"
          label="Volatilité"
          value={`${fr(m.volatilityPercent)} %`}
          hint={m.volatilityAnnualized ? 'annualisée' : 'par minute de simulation'}
        />
        <Metric id="drawdown" label="Drawdown max" value={`${fr(m.maxDrawdownPercent)} %`} tone={m.maxDrawdownPercent < 0 ? 'down' : undefined} hint="pire baisse depuis un sommet" />
        <Metric id="sharpe" label="Sharpe" value={m.sharpe === null ? 'Non calculable' : fr(m.sharpe)} hint="rendement / volatilité, sans taux sans risque" />
        <Metric id="transactions" label="Transactions" value={fr(m.transactions, 0)} />
        <Metric id="exposure" label="Exposition moyenne" value={`${fr(m.exposureAveragePercent, 1)} %`} hint={`finale ${fr(m.exposureFinalPercent, 1)} %`} />
      </div>
      <EquityChart points={data.equityCurve} initial={m.initialValue} />
      {data.trades.length > 0 && (
        <details className="bt-trades">
          <summary>Transactions simulées ({data.trades.length}{data.metrics.transactions > data.trades.length ? ` premières sur ${data.metrics.transactions}` : ''})</summary>
          <table>
            <thead>
              <tr><th>Pas</th><th>Actif</th><th>Sens</th><th>Quantité</th><th>Prix</th><th>Montant (USD)</th></tr>
            </thead>
            <tbody>
              {data.trades.map((t, i) => (
                <tr key={`${t.step}-${t.symbol}-${i}`}>
                  <td>{t.step}</td><td>{t.symbol}</td><td>{t.side === 'buy' ? 'Achat' : 'Vente'}</td>
                  <td>{fr(t.quantity, 4)}</td><td>{fr(t.price, 2)}</td><td>{fr(t.amount, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      <ul className="bt-assumptions">
        {data.assumptions.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <p className="bt-disclaimer" role="note">{data.disclaimer}</p>
    </div>
  );
}

/** Onglet « Backtest » : rejoue une stratégie simple sur le passé, sans jamais passer d'ordre. */
export default function BacktestPanel() {
  const [source, setSource] = useState('historique');
  const [strategy, setStrategy] = useState('buy_hold');
  const [reserve, setReserve] = useState(10);
  const [rebalance, setRebalance] = useState(source === 'scenario' ? 10 : 20);
  const { data, loading, error, run } = useBacktest();

  const changeSource = (next) => {
    setSource(next);
    setRebalance(next === 'scenario' ? 10 : 20);
  };

  const submit = (event) => {
    event.preventDefault();
    const params = { source, strategy };
    if (strategy === 'target_allocation') {
      params.reserve = reserve;
      params.rebalance = rebalance;
    }
    run(params);
  };

  const current = STRATEGIES.find((s) => s.id === strategy);
  return (
    <section className="bt" aria-labelledby="bt-title">
      <header className="bt__head">
        <div>
          <span className="bt__eyebrow">Backtest scénario</span>
          <h3 id="bt-title">Rejouer une stratégie simple sur le passé</h3>
        </div>
        <p className="bt__warning" role="note">Simulation pédagogique, pas une prévision. Aucun ordre n’est envoyé et ton portefeuille n’est pas modifié.</p>
      </header>

      <form className="bt__form" onSubmit={submit}>
        <label>
          Données
          <select value={source} onChange={(e) => changeSource(e.target.value)}>
            {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label>
          Stratégie
          <select value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            {STRATEGIES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        {strategy === 'target_allocation' && (
          <>
            <label>
              Réserve de cash (%)
              <input type="number" min="0" max="90" step="1" value={reserve} onChange={(e) => setReserve(Number(e.target.value))} />
            </label>
            <label>
              Rééquilibrage tous les
              <input type="number" min="1" max="130" step="1" value={rebalance} onChange={(e) => setRebalance(Number(e.target.value))} />
              <span className="bt__unit">{source === 'scenario' ? 'minutes' : 'jours'}</span>
            </label>
          </>
        )}
        <button type="submit" className="bt__run" disabled={loading}>{loading ? 'Calcul…' : 'Lancer le backtest'}</button>
      </form>
      <p className="bt__hint">{current.hint} À chaque pas, la stratégie ne voit que les prix déjà connus ; aucun paramètre n’est optimisé.</p>

      {error && <div className="bt__error" role="alert">{error}</div>}
      {data && data.available === false && <div className="bt__empty" role="status">{data.reason}</div>}
      {data && data.available && <Result data={data} />}
      {!data && !error && !loading && <p className="bt__empty">Choisis une stratégie puis lance le backtest pour voir rendement, volatilité, drawdown et Sharpe.</p>}
    </section>
  );
}
