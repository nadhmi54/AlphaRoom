import { useEffect, useState } from 'react';
import {
  getStressTestingAggregates,
  getStressTestingResults,
} from './api/stressTestingApi.js';
import {
  LEVEL_ANCHORS,
  PROFILE_CATALOGUE,
  findProfile,
  hasAggregateGuardViolation,
  inspectAggregates,
  inspectResults,
  partitionAggregates,
  provenanceLabel,
} from './profiles.js';
import {
  BoolChip,
  Empty,
  ErrorBanner,
  Loading,
  StatusChip,
  Value,
} from './shared.jsx';

const PAGE_LIMIT = 200;

function GuardrailBanners({ aggregateInspection, resultInspection, includeAliases }) {
  const banners = [];

  if (hasAggregateGuardViolation(aggregateInspection)) {
    banners.push(
      <div key="agg-guard" className="ar-st__notice ar-st__notice--warn">
        <strong>Agrégat bloqué par le garde-fou.</strong>{' '}
        {aggregateInspection.sumRows.length} agrégat(s) par somme,{' '}
        {aggregateInspection.additiveRows.length} agrégat(s) additif(s) et{' '}
        {aggregateInspection.unsupportedRows.length} méthode(s) non autorisée(s) ont été
        masqués. Aucune somme n’est affichée.
      </div>,
    );
  }

  if (resultInspection.additiveRows.length > 0) {
    banners.push(
      <div key="res-guard" className="ar-st__notice ar-st__notice--warn">
        <strong>Position additive bloquée.</strong>{' '}
        {resultInspection.additiveRows.length} ligne(s) marquée(s) additive(s) ont été masquées.
      </div>,
    );
  }

  if (!includeAliases && resultInspection.aliasRows.length > 0) {
    banners.push(
      <div key="alias" className="ar-st__notice">
        <strong>Alias F-16 exclus.</strong>{' '}
        {resultInspection.aliasRows.length} alias F-16 de F-13 {resultInspection.aliasRows.length > 1 ? 'sont' : 'est'}{' '}
        masqué{resultInspection.aliasRows.length > 1 ? 's' : ''} par défaut. Un alias ne doit jamais être
        additionné à sa ligne source.
      </div>,
    );
  }

  if (resultInspection.severityWarnings.length > 0) {
    banners.push(
      <div key="severity" className="ar-st__notice ar-st__notice--warn">
        <strong>Inversion de sévérité.</strong>{' '}
        {resultInspection.severityWarnings.length} ligne(s) portent{' '}
        <code className="ar-st__code">severity_warning</code> : la valeur sévère est inférieure à la
        valeur centrale. Cette variante ne doit pas être présentée comme uniformément plus sévère.
      </div>,
    );
  }

  return banners.length > 0 ? <>{banners}</> : null;
}

function AggregateTable({ partition }) {
  return (
    <div className="ar-st__agg-group">
      <h4 className="ar-st__subtitle">
        Unité {partition.unit || '—'} · Devise {partition.currency || '—'}
      </h4>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Indicateur</th>
              <th>Méthode</th>
              <th>Valeur</th>
              <th>Type</th>
              <th>Couverture</th>
              <th>Banques</th>
              <th>Additif</th>
              <th>Avertissements</th>
              <th>Traçabilité</th>
            </tr>
          </thead>
          <tbody>
            {partition.rows.map((row, index) => (
              <tr key={`${row.indicator}-${row.aggregationMethod}-${index}`}>
                <td>
                  <span className="ar-st__mono">{row.indicator}</span>
                  <span className="ar-st__sub">{row.bankCategory || '—'}</span>
                </td>
                <td>
                  <span className="ar-st__status is-calculated">{row.aggregationMethod}</span>
                </td>
                <td><Value value={row.value} /></td>
                <td>{row.valueType || '—'}</td>
                <td>
                  <span className="ar-st__sub">
                    {row.nCalculated ?? '—'} calculé(s) · {row.nPartial ?? '—'} partiel(s)
                  </span>
                  <span className="ar-st__sub">
                    {row.nUnavailable ?? '—'} indisponible(s) · {row.nNotApplicable ?? '—'} N/A
                  </span>
                </td>
                <td>
                  <span className="ar-st__num">{row.bankCount ?? '—'}</span>
                  <span className="ar-st__sub ar-st__hash" title={row.bankIdsHash}>
                    {row.bankIdsHash || '—'}
                  </span>
                </td>
                <td><BoolChip value={row.isAdditive} yes="Oui" no="Non" /></td>
                <td className="ar-st__detail">{row.warnings || '—'}</td>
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
    </div>
  );
}

function PositionsTable({ rows }) {
  return (
    <div className="ar-st__tablewrap">
      <table className="ar-st__table">
        <thead>
          <tr>
            <th>Entité</th>
            <th>Scénario</th>
            <th>Période</th>
            <th>Indicateur</th>
            <th>Base</th>
            <th>Stressé</th>
            <th>Δ absolu</th>
            <th>Δ relatif</th>
            <th>Unité / devise</th>
            <th>Statut</th>
            <th>Provenance</th>
            <th>Formule</th>
            <th>Traçabilité</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.resultId}>
              <td>
                <strong>{row.entityName || row.bankId || row.entityId}</strong>
                <span className="ar-st__sub ar-st__mono">
                  {row.bankId || row.entityId} · {row.entityLevel || '—'}
                </span>
                <span className="ar-st__sub">
                  {row.bankCategory || '—'} · {row.countryIso2 || '—'}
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
                {row.scenarioId === 'OBSERVED_HISTORY' ? (
                  <span className="ar-st__status is-not-applicable">Observé</span>
                ) : row.isEbaDeclared ? (
                  <span className="ar-st__status is-partial">Contenu EBA déclaré</span>
                ) : (
                  <span className="ar-st__status is-calculated">Calcul AlphaRoom</span>
                )}
                {row.isAdditive === false && <span className="ar-st__sub">non additif</span>}
                {row.severityWarning && (
                  <span className="ar-st__status is-unavailable">severe &lt; central</span>
                )}
                {row.duplicateOf && (
                  <span className="ar-st__status is-not-applicable">
                    Duplique {row.duplicateOf}
                  </span>
                )}
                {row.isAlias && <span className="ar-st__sub">alias F-16</span>}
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
  );
}

function ScenarioPanel({ scenario, includeAliases }) {
  const [period, setPeriod] = useState(scenario.defaultPeriod);
  const [indicator, setIndicator] = useState(scenario.defaultIndicator);
  const [aggregates, setAggregates] = useState([]);
  const [results, setResults] = useState([]);
  const [aggregateError, setAggregateError] = useState(null);
  const [resultsError, setResultsError] = useState(null);
  const [aggregateLoading, setAggregateLoading] = useState(true);
  const [resultsLoading, setResultsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  // Les profils `fixed` ne contiennent qu'une catégorie : on la transmet pour
  // éviter tout mélange. Les profils macro exposent à la fois des chocs pays
  // (`macro`) et des expositions bancaires descriptives (`conventional`) :
  // aucun filtre de catégorie ne doit y être appliqué.
  const bankCategory =
    scenario.bankCategoryMode === 'fixed' ? scenario.fixedBankCategory : undefined;

  useEffect(() => {
    let active = true;
    setAggregateLoading(true);
    setAggregateError(null);
    getStressTestingAggregates({
      scenarioId: scenario.scenarioId,
      period,
      indicator,
      bankCategory,
      page: 1,
      limit: PAGE_LIMIT,
    })
      .then((payload) => {
        if (active) setAggregates(payload?.items ?? []);
      })
      .catch((error) => {
        if (active) setAggregateError(error);
      })
      .finally(() => {
        if (active) setAggregateLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scenario.scenarioId, period, indicator, bankCategory, reloadKey]);

  useEffect(() => {
    let active = true;
    setResultsLoading(true);
    setResultsError(null);
    getStressTestingResults({
      scenarioId: scenario.scenarioId,
      period,
      indicator,
      bankCategory,
      includeAliases: includeAliases || undefined,
      page: 1,
      limit: PAGE_LIMIT,
    })
      .then((payload) => {
        if (active) setResults(payload?.items ?? []);
      })
      .catch((error) => {
        if (active) setResultsError(error);
      })
      .finally(() => {
        if (active) setResultsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scenario.scenarioId, period, indicator, bankCategory, includeAliases, reloadKey]);

  const aggregateInspection = inspectAggregates(aggregates);
  const aggregatePartitions = partitionAggregates(aggregateInspection.allowed);
  const resultInspection = inspectResults(results, { includeAliases });

  function retry() {
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="ar-st__scenario-panel">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">{scenario.scenarioId}</p>
          <h3 className="ar-st__panel-title">{scenario.label}</h3>
          <p className="ar-st__sub">
            Composante : {scenario.componentLabel} · Variante : {scenario.variantLabel} ·{' '}
            {provenanceLabel(scenario.provenance)}
          </p>
        </div>
        <span className="ar-st__badge">{scenario.scope === 'macro' ? 'Macro' : 'Banque'}</span>
      </div>

      {scenario.notes.map((note) => (
        <p key={note} className="ar-st__hint">
          {note}
        </p>
      ))}

      <div className="ar-st__filters">
        <label className="ar-st__field">
          <span className="ar-st__field-label">Période</span>
          <select
            className="ar-ps__input"
            aria-label={`Période ${scenario.label}`}
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            {scenario.periods.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="ar-st__field">
          <span className="ar-st__field-label">Indicateur</span>
          <select
            className="ar-ps__input"
            aria-label={`Indicateur ${scenario.label}`}
            value={indicator}
            onChange={(event) => setIndicator(event.target.value)}
          >
            {scenario.indicators.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <div className="ar-st__filter-actions">
          <button type="button" className="ar-ps__btn ar-ps__btn--ghost" onClick={retry}>
            Recharger ce scénario
          </button>
        </div>
      </div>

      <GuardrailBanners
        aggregateInspection={aggregateInspection}
        resultInspection={resultInspection}
        includeAliases={includeAliases}
      />

      <div>
        <h3 className="ar-st__panel-title">Agrégats précalculés (median / p90)</h3>
        <p className="ar-st__hint">
          Aucun agrégat par somme n’est créé ni affiché. Les partitions d’unité ou de devise
          différentes restent séparées et ne sont jamais additionnées.
        </p>

        {aggregateLoading && <Loading label="Chargement des agrégats…" />}
        {aggregateError && (
          <ErrorBanner
            error={aggregateError}
            onRetry={retry}
            label="Impossible de charger les agrégats de ce scénario."
          />
        )}

        {!aggregateLoading && !aggregateError && aggregatePartitions.length === 0 && (
          <Empty>
            Aucun agrégat précalculé pour ce scénario, cet indicateur et cette période. Le fichier
            summary ne contient que median / p90 ; aucune somme n’est fabriquée.
          </Empty>
        )}

        {!aggregateLoading &&
          !aggregateError &&
          aggregatePartitions.map((partition) => (
            <AggregateTable
              key={`${partition.unit}-${partition.currency}`}
              partition={partition}
            />
          ))}
      </div>

      <div>
        <h3 className="ar-st__panel-title">Positions individuelles</h3>
        <p className="ar-st__hint">
          Chaque ligne est servie telle quelle, avec sa devise, son unité, son statut et son
          empreinte. Les valeurs absentes restent « — » et ne sont jamais remplacées par 0.
        </p>

        {resultsLoading && <Loading label="Chargement des positions…" />}
        {resultsError && (
          <ErrorBanner
            error={resultsError}
            onRetry={retry}
            label="Impossible de charger les positions de ce scénario."
          />
        )}

        {!resultsLoading &&
          !resultsError &&
          (resultInspection.allowed.length === 0 ? (
            <Empty>Aucune position ne correspond à cette sélection.</Empty>
          ) : (
            <PositionsTable rows={resultInspection.allowed} />
          ))}
      </div>
    </div>
  );
}

function LevelAnchors({ activeProfileId, onSelect }) {
  return (
    <div
      className="ar-st__levels"
      aria-label="Ancrages de référence Low / Medium / Severe — non calibrés"
    >
      {LEVEL_ANCHORS.map((anchor) => (
        <div key={anchor.id} className="ar-st__level">
          <span className={`ar-st__status is-${anchor.id}`}>{anchor.label}</span>
          <strong>{anchor.headline}</strong>
          <p>{anchor.body}</p>
          <div className="ar-st__level-actions">
            {anchor.profileIds.map((profileId) => {
              const profile = findProfile(profileId);
              return (
                <button
                  key={profileId}
                  type="button"
                  className={`ar-ps__btn ${
                    activeProfileId === profileId ? 'ar-ps__btn--primary' : 'ar-ps__btn--ghost'
                  }`}
                  onClick={() => onSelect(profileId)}
                >
                  {profile.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ProfilesSection() {
  const [profileId, setProfileId] = useState('P_BASE');
  const [includeAliases, setIncludeAliases] = useState(false);
  const profile = findProfile(profileId);

  return (
    <section className="ar-st__section" aria-labelledby="st-profiles-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 2</p>
          <h2 id="st-profiles-title">Profils de scénarios</h2>
        </div>
        <span className="ar-st__badge">Explorateur en lecture seule</span>
      </div>

      <div className="ar-st__notice">
        <strong>Sélectionner, pas simuler.</strong> Cet explorateur ne calcule aucune valeur
        financière : il sélectionne des lignes M10/M11 validées et affiche leur statut, leur
        unité, leur devise et leur empreinte. Aucune interpolation, mise à l’échelle, somme,
        conversion de devise ou substitution de valeur absente par 0.
      </div>

      <div className="ar-st__notice">
        <strong>Low / Medium / Severe sont secondaires.</strong> Ces libellés ne sont que des
        repères de lecture : ils ne sont ni calibrés ni directement comparables. Le libellé
        principal de chaque profil décrit le scénario Phase 9 réellement affiché.
      </div>

      <LevelAnchors activeProfileId={profile.id} onSelect={setProfileId} />

      <div className="ar-st__profiles" aria-label="Profils de scénarios disponibles">
        {PROFILE_CATALOGUE.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === profile.id}
            className={`ar-st__profile ${item.id === profile.id ? 'is-active' : ''}`}
            onClick={() => setProfileId(item.id)}
          >
            <span className="ar-st__profile-level">{item.levelLabel}</span>
            <strong>{item.label}</strong>
            <span className="ar-st__sub">{item.short}</span>
          </button>
        ))}
      </div>

      <div className="ar-ps__card">
        <div className="ar-st__section-head">
          <div>
            <h3 className="ar-st__panel-title">{profile.label}</h3>
            <p className="ar-st__sub">{profile.description}</p>
          </div>
          <span className="ar-st__status is-partial">{profile.impactLabel}</span>
        </div>

        <div className="ar-st__meta">
          {profile.duplicateOf && (
            <span className="ar-st__status is-unavailable">
              Composante bancaire = {profile.duplicateOf} (non affichée) — jamais additionnée
            </span>
          )}
          {!profile.hasBankImpact && (
            <span className="ar-st__status is-unavailable">
              Aucun impact bancaire transmis
            </span>
          )}
          <span className="ar-st__status is-not-applicable">
            {profile.scenarios.length} scénario{profile.scenarios.length > 1 ? 's' : ''} séparé
            {profile.scenarios.length > 1 ? 's' : ''}
          </span>
        </div>

        <ul className="ar-st__checks">
          {profile.disclaimers.map((disclaimer) => (
            <li key={disclaimer}>
              <span>{disclaimer}</span>
            </li>
          ))}
        </ul>

        <label className="ar-st__check">
          <input
            type="checkbox"
            checked={includeAliases}
            onChange={(event) => setIncludeAliases(event.target.checked)}
          />
          Inclure les alias F-16 (exclus par défaut — jamais additionnés)
        </label>

        <p className="ar-st__hint">
          Politique d’agrégation : aucune somme, aucune agrégation multi-devises, aucune
          interpolation, aucune mise à l’échelle, aucune substitution d’une valeur absente par 0.
          Toutes les lignes restent non additives.
        </p>
      </div>

      {profile.scenarios.map((scenario) => (
        <ScenarioPanel
          key={`${scenario.scenarioId}-${scenario.variantLabel}`}
          scenario={scenario}
          includeAliases={includeAliases}
        />
      ))}
    </section>
  );
}
