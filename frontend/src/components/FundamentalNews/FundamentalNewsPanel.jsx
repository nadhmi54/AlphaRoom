import './FundamentalNewsPanel.css';

const SENTIMENT = {
  positive: { label: 'Sentiment positif', tone: 'up' },
  neutral: { label: 'Sentiment neutre', tone: 'flat' },
  negative: { label: 'Sentiment négatif', tone: 'down' },
};

const formatDate = (iso) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Panneau « Fondamental / News » : actualités RÉELLES fournies par une source externe configurée côté
 * serveur. Si la source n'est pas configurée ou ne répond pas, le panneau le dit : il n'affiche ni
 * fausse actualité, ni sentiment inventé. Sans lien avec les news scénarisées de la Game Room.
 */
export default function FundamentalNewsPanel({ data = null, loading = false, error = '', onRetry }) {
  const items = data?.items ?? [];
  return (
    <section className="fn m1-card" aria-label="Fondamental et actualités" aria-busy={loading}>
      <header className="fn__head">
        <div>
          <span className="fn__eyebrow">Fondamental / News</span>
          <h4>{data?.scopeLabel ?? 'Actualités'}</h4>
        </div>
        {data?.provider && data.status === 'ok' && <span className="fn__source">Source : {data.provider}</span>}
      </header>

      {loading && !data && <p className="fn__note">Chargement des actualités…</p>}

      {error && (
        <div className="fn__error" role="alert">
          <span>{error}</span>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Réessayer
            </button>
          )}
        </div>
      )}

      {data?.status === 'not_configured' && (
        <p className="fn__state" data-testid="news-not-configured">
          <strong>Source non configurée.</strong> {data.message}
        </p>
      )}

      {data?.status === 'unavailable' && (
        <div className="fn__state" data-testid="news-unavailable">
          <p>
            <strong>Source indisponible.</strong> {data.message}
          </p>
          {onRetry && (
            <button type="button" className="fn__retry" onClick={onRetry}>
              Réessayer
            </button>
          )}
        </div>
      )}

      {data?.status === 'ok' && items.length === 0 && (
        <p className="fn__note" data-testid="news-empty">
          Aucune actualité récente trouvée pour ce périmètre.
        </p>
      )}

      {data?.status === 'ok' && items.length > 0 && (
        <ul className="fn__list">
          {items.map((item) => {
            const sentiment = item.sentiment ? SENTIMENT[item.sentiment] : null;
            return (
              <li key={item.id} className="fn__item">
                <div className="fn__meta">
                  <time dateTime={item.publishedAt}>{formatDate(item.publishedAt)}</time>
                  <span>{item.source}</span>
                  {sentiment ? (
                    <span className={`fn__sentiment is-${sentiment.tone}`}>{sentiment.label}</span>
                  ) : (
                    <span className="fn__sentiment is-none">Sentiment non fourni</span>
                  )}
                </div>
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.title}
                </a>
                {item.summary && <p>{item.summary}</p>}
              </li>
            );
          })}
        </ul>
      )}

      <p className="fn__disclaimer">
        {data?.disclaimer ??
          'Actualités réelles à titre d’information pédagogique : ni prévisions ni conseils, et distinctes des news scénarisées de la Game Room.'}
      </p>
    </section>
  );
}
