import './TechnicalAnalysisPanel.css';

const fr = (value, digits = 2) =>
  Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: digits });

// Décimales d'affichage selon l'ordre de grandeur du prix (la valeur vient déjà arrondie du serveur).
const digitsFor = (value) => (value >= 100 ? 2 : value >= 10 ? 3 : value >= 1 ? 4 : 5);

const RSI_READING = {
  overbought: { label: 'Zone de surachat (≥ 70)', tone: 'warn' },
  oversold: { label: 'Zone de survente (≤ 30)', tone: 'warn' },
  neutral: { label: 'Zone neutre (30 – 70)', tone: 'calm' },
};

const TILES = [
  { key: 'rsi14', label: 'RSI (14)', hint: 'Force relative des hausses face aux baisses, de 0 à 100.' },
  { key: 'sma20', label: 'SMA 20', hint: 'Moyenne simple des 20 dernières clôtures.' },
  { key: 'sma50', label: 'SMA 50', hint: 'Moyenne simple des 50 dernières clôtures.' },
  { key: 'atr14', label: 'ATR (14)', hint: 'Amplitude moyenne d’une bougie : sert à placer un stop.' },
  { key: 'support20', label: 'Support (20)', hint: 'Plus bas des 20 dernières bougies.' },
  { key: 'resistance20', label: 'Résistance (20)', hint: 'Plus haut des 20 dernières bougies.' },
];

function formatValue(key, item) {
  if (key === 'rsi14') return fr(item.value, 1);
  return fr(item.value, digitsFor(item.value));
}

function Tile({ tileKey, label, hint, item }) {
  const missing = !item || item.status !== 'ok' || item.value === null;
  return (
    <div className={`ta-tile${missing ? ' is-missing' : ''}`} data-testid={`ta-${tileKey}`}>
      <span className="ta-tile__label">{label}</span>
      {missing ? (
        <>
          <strong className="ta-tile__value">Données insuffisantes</strong>
          <small className="ta-tile__hint">
            {item ? `${item.available} bougie${item.available > 1 ? 's' : ''} sur ${item.required} nécessaires.` : 'Non calculé.'}
          </small>
        </>
      ) : (
        <>
          <strong className="ta-tile__value">
            {formatValue(tileKey, item)}
            <small> {tileKey === 'rsi14' ? '/ 100' : item.unit}</small>
          </strong>
          <small className="ta-tile__hint">{hint}</small>
        </>
      )}
    </div>
  );
}

function RsiGauge({ value }) {
  const position = Math.min(100, Math.max(0, value));
  return (
    <div className="ta-gauge" role="img" aria-label={`RSI ${fr(value, 1)} sur 100`}>
      <span className="ta-gauge__zone ta-gauge__zone--low" />
      <span className="ta-gauge__zone ta-gauge__zone--high" />
      <span className="ta-gauge__cursor" style={{ left: `${position}%` }} />
    </div>
  );
}

function metaLine(data) {
  if (data.interval === 'minute') {
    return `Bougies d’une minute de simulation · jusqu’à la minute ${data.asOfMinute} sur ${data.durationMinutes} · prix en ${data.priceUnit}`;
  }
  const generated = data.generatedAt
    ? new Date(data.generatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
    : null;
  return [
    'Bougies journalières',
    data.asOf ? `dernière bougie du ${new Date(data.asOf).toLocaleDateString('fr-FR')}` : null,
    data.source ? `source ${data.source}` : null,
    generated ? `calculé le ${generated}` : null,
    data.priceUnit ? `prix en ${data.priceUnit}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Panneau « Analyse technique » : affichage seul. Les valeurs (RSI, SMA, ATR, supports et
 * résistances) sont calculées par le serveur avec les formules de `indicators.ts` ; ce composant ne
 * recalcule rien. Quand la donnée manque, il l'écrit (« Données insuffisantes »), il n'invente rien.
 *
 * Props : `data` (réponse du serveur), `loading`, `error`, `onRetry`, `title`,
 * et pour le marché `ranges` / `range` / `onRangeChange`.
 */
export default function TechnicalAnalysisPanel({
  data = null,
  loading = false,
  error = '',
  onRetry,
  title = 'Analyse technique',
  symbolLabel,
  ranges,
  range,
  onRangeChange,
  idle = false,
}) {
  const ready = data && data.available !== false;
  const rsiItem = ready ? data.indicators?.rsi14 : null;
  const reading = ready && data.rsiReading ? RSI_READING[data.rsiReading] : null;

  return (
    <section className="ta m1-card" aria-label="Analyse technique" aria-busy={loading}>
      <header className="ta__head">
        <div>
          <span className="ta__eyebrow">{title}</span>
          <h4>{symbolLabel ?? data?.symbol ?? 'Aucun actif sélectionné'}</h4>
        </div>
        {ranges && (
          <div className="ta__ranges" role="group" aria-label="Fenêtre d’analyse">
            {ranges.map((item) => (
              <button
                key={item.id}
                type="button"
                className={range === item.id ? 'is-active' : ''}
                aria-pressed={range === item.id}
                onClick={() => onRangeChange?.(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {idle && <p className="ta__note">Choisis un actif pour afficher son analyse technique.</p>}

      {!idle && loading && !data && <p className="ta__note">Calcul des indicateurs…</p>}

      {!idle && error && (
        <div className="ta__error" role="alert">
          <span>{error}</span>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Réessayer
            </button>
          )}
        </div>
      )}

      {!idle && !error && data && data.available === false && (
        <p className="ta__note" data-testid="ta-unavailable">
          {data.reason || 'Analyse indisponible pour le moment.'}
        </p>
      )}

      {ready && (
        <>
          <p className="ta__meta">{metaLine(data)}</p>
          {data.proxy && <p className="ta__note">Cours obtenu via un substitut : ce n’est pas le cours officiel de l’actif.</p>}
          {rsiItem?.status === 'ok' && (
            <div className="ta__rsi">
              <RsiGauge value={rsiItem.value} />
              {reading && <span className={`ta__reading ta__reading--${reading.tone}`}>{reading.label}</span>}
            </div>
          )}
          <div className="ta__grid">
            {TILES.map((tile) => (
              <Tile key={tile.key} tileKey={tile.key} label={tile.label} hint={tile.hint} item={data.indicators?.[tile.key]} />
            ))}
          </div>
          {data.note && <p className="ta__note">{data.note}</p>}
          <p className="ta__disclaimer">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
