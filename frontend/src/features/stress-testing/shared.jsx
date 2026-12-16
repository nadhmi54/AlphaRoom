import { Link } from 'react-router-dom';

// Petits composants partagés par les cinq sections Stress Testing.
// Aucun de ces helpers ne calcule de valeur financière : ils se contentent
// d'afficher ce que renvoie le backend (null reste affiché comme absent).

const STATUS_LABELS = {
  CALCULATED: 'Calculé',
  PARTIAL: 'Partiel',
  NOT_APPLICABLE: 'Non applicable',
  UNAVAILABLE: 'Indisponible',
  VALIDATION_ERROR: 'Erreur de validation',
  PASS: 'PASS',
  FAIL: 'FAIL',
  WARN: 'WARN',
  SKIPPED: 'SKIPPED',
};

const ERROR_HINTS = {
  STRESS_TESTING_DATA_UNAVAILABLE:
    'Le répertoire ou un fichier Phase 9 attendu est absent sur le serveur.',
  STRESS_TESTING_DATA_CORRUPTED:
    'Un fichier Phase 9 est illisible, incohérent ou possède un en-tête invalide.',
  STRESS_TESTING_INTEGRITY_FAILED:
    'Le contrôle d’intégrité SHA-256 ou un garde-fou du dataset a échoué.',
};

export function Loading({ label = 'Chargement…' }) {
  return (
    <p className="ar-st__loading" role="status">
      {label}
    </p>
  );
}

export function ErrorBanner({ error, onRetry, label = 'Impossible de charger les données.' }) {
  if (!error) return null;
  const hint = error.code ? ERROR_HINTS[error.code] : null;
  return (
    <div className="ar-st__error" role="alert">
      <div>
        <strong>{label}</strong>
        <p>{error.message || 'Erreur inconnue.'}</p>
        {hint && <p className="ar-st__hint">{hint}</p>}
        {error.code && <code className="ar-st__code">{error.code}</code>}
      </div>
      {onRetry && (
        <button type="button" className="ar-ps__btn" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="ar-st__empty">{children}</p>;
}

export function Pager({ page, pageCount, total, onPage }) {
  const pages = Math.max(1, pageCount || 1);
  return (
    <div className="ar-st__pager">
      <button
        type="button"
        className="ar-ps__btn"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        ← Précédent
      </button>
      <span>
        Page {page} / {pages} · {total ?? 0} ligne{(total ?? 0) > 1 ? 's' : ''}
      </span>
      <button
        type="button"
        className="ar-ps__btn"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Suivant →
      </button>
    </div>
  );
}

export function StatusChip({ status }) {
  if (!status) return <span className="ar-st__null">—</span>;
  const tone = String(status).toLowerCase().replace(/_/g, '-');
  return (
    <span className={`ar-st__status is-${tone}`} title={status}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function BoolChip({ value, yes = 'Oui', no = 'Non' }) {
  return (
    <span className={`ar-st__bool ${value ? 'is-yes' : 'is-no'}`}>
      {value ? yes : no}
    </span>
  );
}

export function Value({ value }) {
  if (value === null || value === undefined) {
    return (
      <span className="ar-st__null" title="Valeur absente dans le fichier source — jamais remplacée par 0">
        —
      </span>
    );
  }
  return <span className="ar-st__num">{String(value)}</span>;
}

export function Stat({ label, value, hint }) {
  return (
    <div className="ar-st__stat">
      <span className="ar-st__stat-label">{label}</span>
      <strong className="ar-st__stat-value">{value === null || value === undefined ? '—' : String(value)}</strong>
      {hint && <span className="ar-st__stat-hint">{hint}</span>}
    </div>
  );
}

export function StatGrid({ children }) {
  return <div className="ar-st__stats">{children}</div>;
}

export function CountList({ counts }) {
  const entries = Object.entries(counts || {});
  if (entries.length === 0) return <span className="ar-st__null">—</span>;
  return (
    <ul className="ar-st__counts">
      {entries.map(([key, value]) => (
        <li key={key}>
          <span>{key}</span>
          <strong>{String(value)}</strong>
        </li>
      ))}
    </ul>
  );
}

export function TagList({ values, empty = '—' }) {
  if (!Array.isArray(values) || values.length === 0) return <span className="ar-st__null">{empty}</span>;
  return (
    <span className="ar-st__tags">
      {values.map((value) => (
        <span key={value} className="ar-st__tag">
          {value}
        </span>
      ))}
    </span>
  );
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function BackHome() {
  return (
    <Link to="/" className="ar-ps__btn ar-ps__btn--ghost">
      Retour à l’accueil
    </Link>
  );
}
