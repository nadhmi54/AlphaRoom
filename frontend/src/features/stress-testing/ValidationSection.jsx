import { useEffect, useState } from 'react';
import {
  getStressTestingMetadata,
  getStressTestingValidation,
} from './api/stressTestingApi.js';
import {
  BoolChip,
  CountList,
  Empty,
  ErrorBanner,
  Loading,
  Stat,
  StatGrid,
  StatusChip,
  formatDate,
} from './shared.jsx';

const EMPTY_VALIDATION_FILTERS = {
  kind: '',
  result: '',
  formulaId: '',
  scope: '',
};

function ChecksTable({ title, checks }) {
  if (!Array.isArray(checks) || checks.length === 0) return null;
  return (
    <div className="ar-ps__card">
      <h2>{title}</h2>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Check</th>
              <th>Formule</th>
              <th>Portée</th>
              <th>Résultat</th>
              <th>Lignes</th>
              <th>Échecs</th>
              <th>Erreur max. observée</th>
              <th>Tolérance</th>
              <th>Détail</th>
            </tr>
          </thead>
          <tbody>
            {checks.map((check) => (
              <tr key={`${check.kind}-${check.checkId}`}>
                <td className="ar-st__mono">{check.checkId}</td>
                <td className="ar-st__mono">{check.formulaId || '—'}</td>
                <td>{check.scope || '—'}</td>
                <td><StatusChip status={check.result} /></td>
                <td>{check.nRows ?? '—'}</td>
                <td>{check.nFail ?? '—'}</td>
                <td className="ar-st__mono">{check.observedMaxAbsError ?? '—'}</td>
                <td className="ar-st__mono">{check.tolerance || '—'}</td>
                <td className="ar-st__detail">{check.detail || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ValidationPanel() {
  const [filters, setFilters] = useState(EMPTY_VALIDATION_FILTERS);
  const [applied, setApplied] = useState(EMPTY_VALIDATION_FILTERS);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingValidation({
      kind: applied.kind,
      result: applied.result,
      formulaId: applied.formulaId.trim().toUpperCase(),
      scope: applied.scope.trim(),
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
  }, [applied, reloadKey]);

  function submit(event) {
    event.preventDefault();
    setApplied(filters);
  }

  function reset() {
    setFilters(EMPTY_VALIDATION_FILTERS);
    setApplied(EMPTY_VALIDATION_FILTERS);
  }

  const allChecksEmpty =
    data &&
    (data.m10?.checks?.length ?? 0) === 0 &&
    (data.m11?.checks?.length ?? 0) === 0 &&
    (data.f53?.verdicts?.length ?? 0) === 0;

  return (
    <div className="ar-st__panel">
      <div className="ar-st__notice">
        <strong>F-53 reste un verdict de validation.</strong> Aucune ligne F-53 n’est acceptée
        comme résultat ou comme ligne de calcul. Les contrôles M10, M11 et F-53 sont affichés
        séparément, avec leurs compteurs d’origine.
      </div>

      <form className="ar-st__filters" onSubmit={submit}>
        <select
          className="ar-ps__input"
          aria-label="Filtrer par type de contrôle"
          value={filters.kind}
          onChange={(event) => setFilters({ ...filters, kind: event.target.value })}
        >
          <option value="">Tous les types</option>
          <option value="ALL">ALL</option>
          <option value="M10">M10</option>
          <option value="M11">M11</option>
          <option value="F53">F53</option>
        </select>
        <select
          className="ar-ps__input"
          aria-label="Filtrer par résultat de contrôle"
          value={filters.result}
          onChange={(event) => setFilters({ ...filters, result: event.target.value })}
        >
          <option value="">Tous les résultats</option>
          <option value="PASS">PASS</option>
          <option value="FAIL">FAIL</option>
          <option value="WARN">WARN</option>
          <option value="SKIPPED">SKIPPED</option>
        </select>
        <input
          className="ar-ps__input"
          aria-label="Filtrer par formule de contrôle"
          placeholder="Formule (ex. F-53 ou M11)"
          value={filters.formulaId}
          onChange={(event) => setFilters({ ...filters, formulaId: event.target.value })}
        />
        <input
          className="ar-ps__input"
          aria-label="Filtrer par portée"
          placeholder="Portée"
          value={filters.scope}
          onChange={(event) => setFilters({ ...filters, scope: event.target.value })}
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
          <div
            className={`ar-st__notice ${
              data.publication?.allowed ? 'ar-st__notice--ok' : 'ar-st__notice--warn'
            }`}
          >
            <strong>
              Publication {data.publication?.allowed ? 'autorisée' : 'non autorisée'}.
            </strong>{' '}
            {data.publication?.reason || 'Aucune raison fournie.'}
          </div>

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Manifeste M10</h2>
              <dl className="ar-st__dl ar-st__dl--compact">
                <div><dt>Statut</dt><dd>{data.manifests?.m10?.status || '—'}</dd></div>
                <div><dt>Run</dt><dd className="ar-st__mono">{data.manifests?.m10?.runId || '—'}</dd></div>
                <div><dt>Version moteur</dt><dd>{data.manifests?.m10?.engineVersion || '—'}</dd></div>
                <div><dt>Généré le</dt><dd>{formatDate(data.manifests?.m10?.generatedAt)}</dd></div>
                <div><dt>Positions</dt><dd>{data.manifests?.m10?.positionCount ?? '—'}</dd></div>
                <div><dt>Agrégats</dt><dd>{data.manifests?.m10?.summaryCount ?? '—'}</dd></div>
                <div><dt>Journal de calcul</dt><dd>{data.manifests?.m10?.calculationLogCount ?? '—'}</dd></div>
                <div><dt>Contrôles</dt><dd>{data.manifests?.m10?.validationCheckCount ?? '—'}</dd></div>
                <div><dt>Échecs</dt><dd>{data.manifests?.m10?.validationFailCount ?? '—'}</dd></div>
                <div><dt>Erreurs de validation</dt><dd>{data.manifests?.m10?.nValidationError ?? '—'}</dd></div>
              </dl>
            </div>

            <div className="ar-ps__card">
              <h2>Manifeste M11</h2>
              <dl className="ar-st__dl ar-st__dl--compact">
                <div><dt>Statut</dt><dd>{data.manifests?.m11?.status || '—'}</dd></div>
                <div><dt>Run</dt><dd className="ar-st__mono">{data.manifests?.m11?.runId || '—'}</dd></div>
                <div><dt>Généré le</dt><dd>{formatDate(data.manifests?.m11?.generatedAt)}</dd></div>
                <div>
                  <dt>Stage 3 complet</dt>
                  <dd><BoolChip value={data.manifests?.m11?.stage3Complete} /></dd>
                </div>
                <div><dt>Code de sortie</dt><dd>{data.manifests?.m11?.exitCode ?? '—'}</dd></div>
                <div><dt>Contrôles</dt><dd>{data.manifests?.m11?.validationCheckCount ?? '—'}</dd></div>
                <div><dt>Échecs</dt><dd>{data.manifests?.m11?.validationFailCount ?? '—'}</dd></div>
                <div><dt>Verdicts F-53</dt><dd>{data.manifests?.m11?.f53CheckCount ?? '—'}</dd></div>
                <div><dt>Erreurs de validation</dt><dd>{data.manifests?.m11?.nValidationError ?? '—'}</dd></div>
              </dl>
              <h3 className="ar-st__subtitle">Compteurs M11</h3>
              <CountList counts={data.manifests?.m11?.validationCounts} />
            </div>
          </div>

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Contrôles M10</h2>
              <CountList counts={data.m10?.counts} />
              <h2 className="ar-st__spaced">Contrôles M11</h2>
              <CountList counts={data.m11?.counts} />
            </div>
            <div className="ar-ps__card">
              <h2>Garde-fou F-53</h2>
              <StatGrid>
                <Stat label="Lignes F-53 dans les résultats" value={data.safeguards?.f53ResultRows} hint="doit rester 0" />
                <Stat
                  label="Validation uniquement"
                  value={data.safeguards?.f53IsValidationOnly ? 'Oui' : 'Non'}
                  hint="aucun résultat F-53"
                />
                <Stat label="Verdicts F-53" value={data.f53?.count} />
              </StatGrid>
            </div>
          </div>

          {allChecksEmpty && <Empty>Aucun contrôle ne correspond à ces filtres.</Empty>}

          <ChecksTable title="Détail des contrôles M10" checks={data.m10?.checks} />
          <ChecksTable title="Détail des contrôles M11" checks={data.m11?.checks} />
          <ChecksTable title="Verdicts F-53" checks={data.f53?.verdicts} />
        </>
      )}
    </div>
  );
}

function MetadataPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingMetadata()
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
  }, [reloadKey]);

  return (
    <div className="ar-st__panel">
      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          <div className="ar-ps__card">
            <h2>Traçabilité du dataset</h2>
            <dl className="ar-st__dl">
              <div><dt>Source</dt><dd className="ar-st__mono">{data.dataset?.source || '—'}</dd></div>
              <div><dt>Module</dt><dd>{data.dataset?.module || '—'}</dd></div>
              <div>
                <dt>Versions moteur</dt>
                <dd>
                  M10 : {data.dataset?.engineVersions?.m10 || '—'}
                  <br />
                  M11 : {data.dataset?.engineVersions?.m11 || '—'}
                </dd>
              </div>
              <div>
                <dt>Runs amont</dt>
                <dd>
                  M10 : <span className="ar-st__mono">{data.dataset?.runIds?.m10 || '—'}</span>
                  <br />
                  M11 : <span className="ar-st__mono">{data.dataset?.runIds?.m11 || '—'}</span>
                </dd>
              </div>
              <div><dt>Généré le</dt><dd>{formatDate(data.dataset?.generatedAt)}</dd></div>
              <div><dt>Opérateur</dt><dd>{data.dataset?.operator || '—'}</dd></div>
              <div>
                <dt>Stage 3 complet</dt>
                <dd><BoolChip value={data.dataset?.stage3Complete} /></dd>
              </div>
              <div><dt>Code de sortie</dt><dd>{data.dataset?.exitCode ?? '—'}</dd></div>
              <div><dt>Erreurs de validation</dt><dd>{data.dataset?.nValidationError ?? '—'}</dd></div>
            </dl>
            <h3 className="ar-st__subtitle">Runs amont détaillés</h3>
            <CountList counts={data.dataset?.upstreamRunIds} />
            <h3 className="ar-st__subtitle">Codes d’avertissement</h3>
            <CountList counts={data.dataset?.warningCodeCounts} />
          </div>

          <div className="ar-ps__card">
            <h2>Fichiers chargés et empreintes SHA-256</h2>
            <p className="ar-st__hint">
              Seuls les noms logiques sont exposés ; aucun chemin absolu de l’hôte n’est affiché.
            </p>
            <div className="ar-st__tablewrap">
              <table className="ar-st__table">
                <thead>
                  <tr>
                    <th>Fichier logique</th>
                    <th>Octets</th>
                    <th>SHA-256</th>
                    <th>Vérifiable</th>
                    <th>Vérifié</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.files || []).map((file) => (
                    <tr key={file.logicalName}>
                      <td className="ar-st__mono">{file.logicalName}</td>
                      <td>{file.bytes ?? '—'}</td>
                      <td className="ar-st__mono ar-st__hash" title={file.sha256}>
                        {file.sha256 || '—'}
                      </td>
                      <td><BoolChip value={file.verifiable} /></td>
                      <td><BoolChip value={file.verified} /></td>
                    </tr>
                  ))}
                  {(data.files || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="ar-st__empty">Aucun fichier chargé.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Compteurs et cache</h2>
              <StatGrid>
                <Stat label="Résultats" value={data.counts?.results} />
                <Stat label="Agrégats" value={data.counts?.aggregates} />
                <Stat label="Journal de calcul" value={data.counts?.calculationLog} />
                <Stat label="Contrôles M10" value={data.counts?.m10Checks} />
                <Stat label="Contrôles M11" value={data.counts?.m11Checks} />
                <Stat label="Verdicts F-53" value={data.counts?.f53Verdicts} />
                <Stat label="Banques" value={data.counts?.banks} />
                <Stat label="Scénarios" value={data.counts?.scenarios} />
              </StatGrid>
              <h3 className="ar-st__subtitle">Cache</h3>
              <dl className="ar-st__dl ar-st__dl--compact">
                <div><dt>Chargé le</dt><dd>{formatDate(data.cache?.loadedAt)}</dd></div>
                <div>
                  <dt>Vérification activée</dt>
                  <dd><BoolChip value={data.cache?.verificationEnabled} /></dd>
                </div>
                <div>
                  <dt>Hashes vérifiés</dt>
                  <dd><BoolChip value={data.cache?.hashesVerified} /></dd>
                </div>
                <div>
                  <dt>Répertoire configuré</dt>
                  <dd><BoolChip value={data.config?.dataDirectoryConfigured} /></dd>
                </div>
              </dl>
            </div>

            <div className="ar-ps__card">
              <h2>Garde-fous</h2>
              <ul className="ar-st__checks">
                <li>
                  <span>Résultats additifs</span>
                  <BoolChip value={data.safeguards?.additiveResults} yes="Autorisés" no="Refusés" />
                </li>
                <li>
                  <span>Sommes exclues</span>
                  <BoolChip value={data.safeguards?.sumsExcluded} />
                </li>
                <li>
                  <span>Agrégation multi-devises</span>
                  <BoolChip value={data.safeguards?.crossCurrencyAggregation} yes="Autorisée" no="Refusée" />
                </li>
                <li>
                  <span>F-53 utilisé comme résultat</span>
                  <BoolChip value={data.safeguards?.f53AsResult} yes="Oui" no="Non" />
                </li>
                <li>
                  <span>Double comptage des alias</span>
                  <BoolChip value={data.safeguards?.aliasDoubleCountingExcluded} yes="Exclu" no="Non exclu" />
                </li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ValidationSection() {
  return (
    <section className="ar-st__section" aria-labelledby="st-validation-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 6</p>
          <h2 id="st-validation-title">Validation &amp; traçabilité</h2>
        </div>
      </div>

      <ValidationPanel />
      <MetadataPanel />
    </section>
  );
}
