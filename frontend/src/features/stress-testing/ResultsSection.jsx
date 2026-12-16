import { useEffect, useState } from 'react';
import {
  getStressTestingAggregates,
  getStressTestingResults,
} from './api/stressTestingApi.js';
import {
  BoolChip,
  Empty,
  ErrorBanner,
  Loading,
  Pager,
  StatusChip,
  Value,
} from './shared.jsx';

const PAGE_SIZE = 20;

const EMPTY_POSITION_FILTERS = {
  scenarioId: '',
  period: '',
  indicator: '',
  bankId: '',
  status: '',
  formulaId: '',
  includeAliases: false,
};

const EMPTY_AGGREGATE_FILTERS = {
  scenarioId: '',
  period: '',
  indicator: '',
  bankCategory: '',
  aggregationMethod: '',
  currency: '',
  valueType: '',
};

function FiltersForm({ children, onSubmit, onReset }) {
  return (
    <form className="ar-st__filters" onSubmit={onSubmit}>
      {children}
      <div className="ar-st__filter-actions">
        <button type="submit" className="ar-ps__btn ar-ps__btn--primary">
          Filtrer
        </button>
        <button type="button" className="ar-ps__btn ar-ps__btn--ghost" onClick={onReset}>
          Réinitialiser
        </button>
      </div>
    </form>
  );
}

function PositionsPanel() {
  const [filters, setFilters] = useState(EMPTY_POSITION_FILTERS);
  const [applied, setApplied] = useState(EMPTY_POSITION_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingResults({
      page,
      limit: PAGE_SIZE,
      scenarioId: applied.scenarioId.trim().toUpperCase(),
      period: applied.period.trim(),
      indicator: applied.indicator.trim().toLowerCase(),
      bankId: applied.bankId.trim(),
      status: applied.status,
      formulaId: applied.formulaId.trim().toUpperCase(),
      includeAliases: applied.includeAliases || undefined,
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
    setFilters(EMPTY_POSITION_FILTERS);
    setApplied(EMPTY_POSITION_FILTERS);
    setPage(1);
  }

  return (
    <div className="ar-st__panel">
      <div className="ar-st__notice ar-st__notice--warn">
        <strong>Positions individuelles, non additives.</strong> Chaque ligne est servie telle
        quelle, avec sa devise, son unité, sa valeur de base et sa valeur stressée. Les alias
        F-16 de F-13 sont exclus par défaut ; ne les additionnez jamais à leur ligne source.
      </div>

      <FiltersForm onSubmit={submit} onReset={reset}>
        <input
          className="ar-ps__input"
          aria-label="Filtrer par scénario"
          placeholder="Scénario (ex. SCENARIO_ID)"
          value={filters.scenarioId}
          onChange={(event) => setFilters({ ...filters, scenarioId: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer par période"
          placeholder="Période (AAAA)"
          maxLength={4}
          value={filters.period}
          onChange={(event) => setFilters({ ...filters, period: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer par indicateur"
          placeholder="Indicateur (ex. cet1_ratio)"
          value={filters.indicator}
          onChange={(event) => setFilters({ ...filters, indicator: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer par banque"
          placeholder="Identifiant de banque"
          value={filters.bankId}
          onChange={(event) => setFilters({ ...filters, bankId: event.target.value })}
        />
        <select
          className="ar-ps__input"
          aria-label="Filtrer par statut de calcul"
          value={filters.status}
          onChange={(event) => setFilters({ ...filters, status: event.target.value })}
        >
          <option value="">Tous les statuts</option>
          <option value="CALCULATED">Calculé</option>
          <option value="PARTIAL">Partiel</option>
          <option value="NOT_APPLICABLE">Non applicable</option>
          <option value="UNAVAILABLE">Indisponible</option>
          <option value="VALIDATION_ERROR">Erreur de validation</option>
        </select>
        <input
          className="ar-ps__input"
          aria-label="Filtrer par formule"
          placeholder="Formule (ex. F-13)"
          value={filters.formulaId}
          onChange={(event) => setFilters({ ...filters, formulaId: event.target.value })}
        />
        <label className="ar-st__check">
          <input
            type="checkbox"
            checked={filters.includeAliases}
            onChange={(event) => setFilters({ ...filters, includeAliases: event.target.checked })}
          />
          Inclure les alias F-16 (exclus par défaut)
        </label>
      </FiltersForm>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          {data.items?.length === 0 ? (
            <Empty>Aucune position ne correspond à ces filtres.</Empty>
          ) : (
            <div className="ar-st__tablewrap">
              <table className="ar-st__table">
                <thead>
                  <tr>
                    <th>Banque</th>
                    <th>Scénario</th>
                    <th>Période</th>
                    <th>Indicateur</th>
                    <th>Base</th>
                    <th>Stressé</th>
                    <th>Δ absolu</th>
                    <th>Δ relatif</th>
                    <th>Unité / devise</th>
                    <th>Statut</th>
                    <th>Alias</th>
                    <th>Formule</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.items || []).map((row) => (
                    <tr key={row.resultId}>
                      <td>
                        <strong>{row.bankId}</strong>
                        <span className="ar-st__sub ar-st__mono">{row.resultId}</span>
                        <span className="ar-st__sub">
                          {row.bankCategory || '—'} · {row.countryIso2 || '—'} · {row.entityLevel || '—'}
                        </span>
                      </td>
                      <td>
                        <span className="ar-st__mono">{row.scenarioId}</span>
                        <span className="ar-st__sub">
                          {row.scenarioComponent || '—'} / {row.scenarioVariant || '—'}
                        </span>
                      </td>
                      <td>{row.period || '—'}</td>
                      <td>
                        <span className="ar-st__mono">{row.indicator}</span>
                        <span className="ar-st__sub">{row.valueType || '—'}</span>
                      </td>
                      <td><Value value={row.baselineValue} /></td>
                      <td><Value value={row.stressedValue} /></td>
                      <td><Value value={row.absoluteChange} /></td>
                      <td><Value value={row.relativeChange} /></td>
                      <td>
                        <span className="ar-st__mono">{row.unit || '—'}</span>
                        <span className="ar-st__sub">{row.currency || '—'}</span>
                      </td>
                      <td><StatusChip status={row.calculationStatus} /></td>
                      <td>
                        {row.isAlias || row.duplicateOf ? (
                          <span className="ar-st__status is-partial" title={`Alias de ${row.duplicateOf || 'F-13'}`}>
                            Alias F-16
                          </span>
                        ) : (
                          <span className="ar-st__null">—</span>
                        )}
                        {row.isAdditive === false && (
                          <span className="ar-st__sub">non additif</span>
                        )}
                      </td>
                      <td>
                        <span className="ar-st__mono">{row.formulaId || '—'}</span>
                        <span className="ar-st__sub ar-st__hash" title={row.traceabilityHash}>
                          {row.traceabilityHash || '—'}
                        </span>
                      </td>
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
    </div>
  );
}

function AggregatesPanel() {
  const [filters, setFilters] = useState(EMPTY_AGGREGATE_FILTERS);
  const [applied, setApplied] = useState(EMPTY_AGGREGATE_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingAggregates({
      page,
      limit: PAGE_SIZE,
      scenarioId: applied.scenarioId.trim().toUpperCase(),
      period: applied.period.trim(),
      indicator: applied.indicator.trim().toLowerCase(),
      bankCategory: applied.bankCategory,
      aggregationMethod: applied.aggregationMethod,
      currency: applied.currency.trim().toUpperCase(),
      valueType: applied.valueType,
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
    setFilters(EMPTY_AGGREGATE_FILTERS);
    setApplied(EMPTY_AGGREGATE_FILTERS);
    setPage(1);
  }

  return (
    <div className="ar-st__panel">
      <div className="ar-st__notice">
        <strong>Agrégats autorisés uniquement (median / p90).</strong> Ces valeurs sont lues
        dans le fichier summary du backend. Aucun agrégat par somme, aucun mélange de devises
        et aucun agrégat islamique inventé ne sont affichés.
      </div>

      <FiltersForm onSubmit={submit} onReset={reset}>
        <input
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par scénario"
          placeholder="Scénario"
          value={filters.scenarioId}
          onChange={(event) => setFilters({ ...filters, scenarioId: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par période"
          placeholder="Période (AAAA)"
          maxLength={4}
          value={filters.period}
          onChange={(event) => setFilters({ ...filters, period: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par indicateur"
          placeholder="Indicateur"
          value={filters.indicator}
          onChange={(event) => setFilters({ ...filters, indicator: event.target.value })}
        />
        <select
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par catégorie"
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
          aria-label="Filtrer par méthode d’agrégation"
          value={filters.aggregationMethod}
          onChange={(event) => setFilters({ ...filters, aggregationMethod: event.target.value })}
        >
          <option value="">Toutes les méthodes</option>
          <option value="median">Median</option>
          <option value="p90">P90</option>
        </select>
        <input
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par devise"
          placeholder="Devise (ex. EUR)"
          maxLength={3}
          value={filters.currency}
          onChange={(event) => setFilters({ ...filters, currency: event.target.value })}
        />
        <select
          className="ar-ps__input"
          aria-label="Filtrer les agrégats par type de valeur"
          value={filters.valueType}
          onChange={(event) => setFilters({ ...filters, valueType: event.target.value })}
        >
          <option value="">Tous les types de valeur</option>
          <option value="level">Level</option>
          <option value="buffer">Buffer</option>
          <option value="delta">Delta</option>
          <option value="shock">Shock</option>
        </select>
      </FiltersForm>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          {data.items?.length === 0 ? (
            <Empty>Aucun agrégat ne correspond à ces filtres.</Empty>
          ) : (
            <div className="ar-st__tablewrap">
              <table className="ar-st__table">
                <thead>
                  <tr>
                    <th>Scénario</th>
                    <th>Période</th>
                    <th>Indicateur</th>
                    <th>Catégorie</th>
                    <th>Méthode</th>
                    <th>Valeur</th>
                    <th>Unité / devise</th>
                    <th>Couverture</th>
                    <th>Banques</th>
                    <th>Additif</th>
                    <th>Traçabilité</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.items || []).map((row, index) => (
                    <tr key={`${row.traceabilityHash || row.scenarioId}-${index}`}>
                      <td>
                        <span className="ar-st__mono">{row.scenarioId}</span>
                        <span className="ar-st__sub">
                          {row.scenarioComponent || '—'} / {row.scenarioVariant || '—'}
                        </span>
                      </td>
                      <td>{row.period || '—'}</td>
                      <td>
                        <span className="ar-st__mono">{row.indicator}</span>
                        <span className="ar-st__sub">{row.valueType || '—'}</span>
                      </td>
                      <td>{row.bankCategory || '—'}</td>
                      <td><span className="ar-st__status is-calculated">{row.aggregationMethod}</span></td>
                      <td><Value value={row.value} /></td>
                      <td>
                        <span className="ar-st__mono">{row.unit || '—'}</span>
                        <span className="ar-st__sub">{row.currency || '—'}</span>
                      </td>
                      <td>
                        <span className="ar-st__sub">
                          {row.nCalculated ?? 0} calculé(s) · {row.nPartial ?? 0} partiel(s)
                        </span>
                        <span className="ar-st__sub">
                          {row.nUnavailable ?? 0} indisponible(s) · {row.nNotApplicable ?? 0} N/A
                        </span>
                      </td>
                      <td>
                        <span className="ar-st__num">{row.bankCount ?? '—'}</span>
                        <span className="ar-st__sub ar-st__hash" title={row.bankIdsHash}>
                          {row.bankIdsHash || '—'}
                        </span>
                      </td>
                      <td>
                        <BoolChip value={row.isAdditive} yes="Oui" no="Non" />
                        {row.warnings && <span className="ar-st__sub">{row.warnings}</span>}
                      </td>
                      <td>
                        <span className="ar-st__sub ar-st__hash" title={row.traceabilityHash}>
                          {row.traceabilityHash || '—'}
                        </span>
                      </td>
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
    </div>
  );
}

export default function ResultsSection() {
  const [view, setView] = useState('positions');

  return (
    <section className="ar-st__section" aria-labelledby="st-results-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 5</p>
          <h2 id="st-results-title">Résultats</h2>
        </div>
      </div>

      <div className="ar-st__subtabs" role="tablist" aria-label="Vues des résultats">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'positions'}
          className={view === 'positions' ? 'is-active' : ''}
          onClick={() => setView('positions')}
        >
          Positions M10
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'aggregates'}
          className={view === 'aggregates' ? 'is-active' : ''}
          onClick={() => setView('aggregates')}
        >
          Agrégats autorisés
        </button>
      </div>

      {view === 'positions' ? <PositionsPanel /> : <AggregatesPanel />}
    </section>
  );
}
