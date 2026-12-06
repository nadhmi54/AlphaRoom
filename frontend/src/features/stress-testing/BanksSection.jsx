import { useEffect, useState } from 'react';
import { getStressTestingBanks } from './api/stressTestingApi.js';
import {
  CountList,
  Empty,
  ErrorBanner,
  Loading,
  Pager,
  TagList,
} from './shared.jsx';

const PAGE_SIZE = 20;

const EMPTY_FILTERS = {
  search: '',
  bankCategory: '',
  isIslamic: '',
  countryIso2: '',
};

function categoryLabel(category) {
  if (category === 'islamic') return 'Islamique';
  if (category === 'conventional') return 'Conventionnelle';
  if (category === 'macro') return 'Macro';
  return category || '—';
}

export default function BanksSection() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingBanks({
      page,
      limit: PAGE_SIZE,
      search: applied.search.trim(),
      bankCategory: applied.bankCategory,
      isIslamic: applied.isIslamic === '' ? undefined : applied.isIslamic === 'true',
      countryIso2: applied.countryIso2.trim().toUpperCase(),
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, applied, reloadKey]);

  function submit(event) {
    event.preventDefault();
    setPage(1);
    setApplied(filters);
  }

  function reset() {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  return (
    <section className="ar-st__section" aria-labelledby="st-banks-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 4</p>
          <h2 id="st-banks-title">Banques</h2>
        </div>
        {data && <span className="ar-st__badge">{data.total ?? 0} banque{(data.total ?? 0) > 1 ? 's' : ''}</span>}
      </div>

      <div className="ar-st__notice">
        Les banques sont listées individuellement, avec leur catégorie et leur couverture réelle.
        Les banques conventionnelles et islamiques restent clairement distinctes ; aucun total
        global ni agrégat islamique n’est calculé par l’interface.
      </div>

      <form className="ar-st__filters" onSubmit={submit}>
        <input
          className="ar-ps__input"
          type="search"
          aria-label="Rechercher une banque"
          placeholder="Rechercher (nom ou identifiant)"
          value={filters.search}
          onChange={(event) => setFilters({ ...filters, search: event.target.value })}
        />
        <select
          className="ar-ps__input"
          aria-label="Filtrer par catégorie de banque"
          value={filters.bankCategory}
          onChange={(event) => setFilters({ ...filters, bankCategory: event.target.value })}
        >
          <option value="">Toutes les catégories</option>
          <option value="conventional">Conventionnelles</option>
          <option value="islamic">Islamiques</option>
          <option value="macro">Macro</option>
        </select>
        <select
          className="ar-ps__input"
          aria-label="Filtrer par couverture islamique"
          value={filters.isIslamic}
          onChange={(event) => setFilters({ ...filters, isIslamic: event.target.value })}
        >
          <option value="">Islamique : indifférent</option>
          <option value="true">Islamique : oui</option>
          <option value="false">Islamique : non</option>
        </select>
        <input
          className="ar-ps__input"
          type="text"
          aria-label="Filtrer par pays (code ISO 2)"
          placeholder="Pays (ex. FR)"
          maxLength={2}
          value={filters.countryIso2}
          onChange={(event) => setFilters({ ...filters, countryIso2: event.target.value })}
        />
        <div className="ar-st__filter-actions">
          <button type="submit" className="ar-ps__btn ar-ps__btn--primary">
            Filtrer
          </button>
          <button type="button" className="ar-ps__btn ar-ps__btn--ghost" onClick={reset}>
            Réinitialiser
          </button>
        </div>
      </form>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          {data.items?.length === 0 ? (
            <Empty>Aucune banque ne correspond à ces filtres.</Empty>
          ) : (
            <div className="ar-st__tablewrap">
              <table className="ar-st__table">
                <thead>
                  <tr>
                    <th>Banque</th>
                    <th>Catégorie</th>
                    <th>Pays</th>
                    <th>Devises</th>
                    <th>Couverture</th>
                    <th>Périodes</th>
                    <th>Statuts</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.items || []).map((bank) => (
                    <tr key={`${bank.bankId}-${bank.countryIso2}`}>
                      <td>
                        <strong>{bank.bankName || bank.bankId}</strong>
                        <span className="ar-st__sub ar-st__mono">{bank.bankId}</span>
                      </td>
                      <td>
                        <span
                          className={`ar-st__status ${
                            bank.bankCategory === 'islamic' ? 'is-islamic' : 'is-conventional'
                          }`}
                        >
                          {categoryLabel(bank.bankCategory)}
                        </span>
                        {bank.isIslamic && (
                          <span className="ar-st__status is-islamic">Couverture islamique</span>
                        )}
                      </td>
                      <td className="ar-st__mono">{bank.countryIso2 || '—'}</td>
                      <td><TagList values={bank.currencies} /></td>
                      <td>
                        <span className="ar-st__sub">
                          {bank.resultCount ?? 0} résultat{(bank.resultCount ?? 0) > 1 ? 's' : ''} ·{' '}
                          {bank.scenarioCount ?? 0} scénario{(bank.scenarioCount ?? 0) > 1 ? 's' : ''} ·{' '}
                          {bank.indicatorCount ?? 0} indicateur{(bank.indicatorCount ?? 0) > 1 ? 's' : ''}
                        </span>
                        {bank.aliasCount > 0 && (
                          <span className="ar-st__sub">
                            {bank.aliasCount} alias F-16 exclu{bank.aliasCount > 1 ? 's' : ''} par défaut
                          </span>
                        )}
                      </td>
                      <td><TagList values={bank.periods} /></td>
                      <td><CountList counts={bank.statusCounts} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pager
            page={data.page ?? page}
            pageCount={data.pageCount}
            total={data.total}
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}
