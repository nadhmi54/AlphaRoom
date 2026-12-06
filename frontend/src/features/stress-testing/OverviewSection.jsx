import { useEffect, useState } from 'react';
import { getStressTestingOverview } from './api/stressTestingApi.js';
import {
  BoolChip,
  CountList,
  ErrorBanner,
  Loading,
  Stat,
  StatGrid,
  TagList,
  formatDate,
} from './shared.jsx';

function DatasetCard({ overview }) {
  const dataset = overview.dataset || {};
  return (
    <div className="ar-ps__card">
      <h2>Dataset Phase 9 (M10/M11)</h2>
      <dl className="ar-st__dl">
        <div>
          <dt>Run ID global</dt>
          <dd className="ar-st__mono">{dataset.runId || '—'}</dd>
        </div>
        <div>
          <dt>Runs amont</dt>
          <dd>
            M10 : <span className="ar-st__mono">{dataset.runIds?.m10 || '—'}</span>
            <br />
            M11 : <span className="ar-st__mono">{dataset.runIds?.m11 || '—'}</span>
          </dd>
        </div>
        <div>
          <dt>Version moteur</dt>
          <dd>{dataset.engineVersion || '—'}</dd>
        </div>
        <div>
          <dt>Généré le</dt>
          <dd>{formatDate(dataset.generatedAt)}</dd>
        </div>
        <div>
          <dt>Statut</dt>
          <dd>{dataset.status || '—'}</dd>
        </div>
        <div>
          <dt>Stage 3 complet</dt>
          <dd>
            <BoolChip value={dataset.stage3Complete} />
          </dd>
        </div>
        <div>
          <dt>Code de sortie</dt>
          <dd>{dataset.exitCode ?? '—'}</dd>
        </div>
        <div>
          <dt>Erreurs de validation</dt>
          <dd>{dataset.nValidationError ?? '—'}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function OverviewSection() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingOverview()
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
    <section className="ar-st__section" aria-labelledby="st-overview-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 1</p>
          <h2 id="st-overview-title">Vue d’ensemble</h2>
        </div>
      </div>

      <div className="ar-st__notice ar-st__notice--warn">
        <strong>Résultats non additifs (is_additive = false).</strong> Les positions sont
        exposées individuellement, dans leur devise et leur unité d’origine. Aucune somme
        inter-banques, aucun total global et aucun mélange de devises ne sont affichés.
      </div>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          <DatasetCard overview={data} />

          <div className="ar-ps__card">
            <h2>Compteurs du manifeste</h2>
            <p className="ar-st__hint">
              Ces valeurs proviennent des manifestes M10/M11. Elles ne sont pas recalculées
              par l’interface.
            </p>
            <StatGrid>
              <Stat label="Résultats" value={data.counts?.results} hint="lignes M10" />
              <Stat label="Agrégats" value={data.counts?.aggregates} hint="median / p90" />
              <Stat label="Banques" value={data.counts?.banks} />
              <Stat label="Banques conventionnelles" value={data.counts?.conventionalBanks} />
              <Stat label="Banques islamiques" value={data.counts?.islamicBanks} hint="couverture sparse" />
              <Stat label="Pays macro" value={data.counts?.macroCountries} />
              <Stat label="Scénarios" value={data.counts?.scenarios} />
              <Stat label="Périodes" value={data.counts?.periods} />
              <Stat label="Indicateurs" value={data.counts?.indicators} />
              <Stat label="Formules" value={data.counts?.formulas} />
            </StatGrid>
          </div>

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Intégrité</h2>
              <dl className="ar-st__dl ar-st__dl--compact">
                <div>
                  <dt>Hashes vérifiés</dt>
                  <dd>
                    <BoolChip value={data.integrity?.hashesVerified} />
                  </dd>
                </div>
                <div>
                  <dt>Vérification activée</dt>
                  <dd>
                    <BoolChip value={data.integrity?.verificationEnabled} />
                  </dd>
                </div>
                <div>
                  <dt>Fichiers vérifiés</dt>
                  <dd>{data.integrity?.filesVerified ?? '—'}</dd>
                </div>
                <div>
                  <dt>Chargé le</dt>
                  <dd>{formatDate(data.loadedAt)}</dd>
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

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Répartition des statuts</h2>
              <CountList counts={data.statusCounts} />
            </div>

            <div className="ar-ps__card">
              <h2>Agrégats autorisés</h2>
              <StatGrid>
                <Stat label="Nombre" value={data.aggregates?.count} />
                <Stat label="Groupes" value={data.aggregates?.groups} />
                <Stat label="Agrégats islamiques" value={data.aggregates?.islamicAggregates} hint="aucun agrégat inventé" />
                <Stat label="Agrégats par somme" value={data.aggregates?.sumCount} hint="doit rester 0" />
              </StatGrid>
              <h3 className="ar-st__subtitle">Méthodes</h3>
              <CountList counts={data.aggregates?.methods} />
              <h3 className="ar-st__subtitle">Catégories</h3>
              <CountList counts={data.aggregates?.categories} />
            </div>
          </div>

          <div className="ar-ps__grid ar-st__two">
            <div className="ar-ps__card">
              <h2>Couverture</h2>
              <StatGrid>
                <Stat label="Lignes banques" value={data.coverage?.bankRows} />
                <Stat label="Lignes pays" value={data.coverage?.countryRows} />
                <Stat label="Alias F-16" value={data.coverage?.aliasRows} hint="exclus par défaut" />
                <Stat label="Indisponibles" value={data.coverage?.unavailableRows} />
                <Stat label="Non applicables" value={data.coverage?.notApplicableRows} />
                <Stat label="Lignes F-53" value={data.coverage?.f53Rows} hint="validation uniquement" />
              </StatGrid>
            </div>

            <div className="ar-ps__card">
              <h2>Validation</h2>
              <StatGrid>
                <Stat label="Contrôles M10" value={data.validation?.m10Checks} />
                <Stat label="Contrôles M11" value={data.validation?.m11Checks} />
                <Stat label="Verdicts F-53" value={data.validation?.f53Verdicts} />
              </StatGrid>
              <h3 className="ar-st__subtitle">M10</h3>
              <CountList counts={data.validation?.m10Counts} />
              <h3 className="ar-st__subtitle">M11</h3>
              <CountList counts={data.validation?.m11Counts} />
              <h3 className="ar-st__subtitle">F-53</h3>
              <CountList counts={data.validation?.f53Counts} />
            </div>
          </div>

          <div className="ar-ps__card">
            <h2>Dimensions disponibles</h2>
            <dl className="ar-st__dl">
              <div>
                <dt>Scénarios</dt>
                <dd><TagList values={data.dimensions?.scenarios} /></dd>
              </div>
              <div>
                <dt>Périodes</dt>
                <dd><TagList values={data.dimensions?.periods} /></dd>
              </div>
              <div>
                <dt>Indicateurs</dt>
                <dd><TagList values={data.dimensions?.indicators} /></dd>
              </div>
              <div>
                <dt>Devises</dt>
                <dd><TagList values={data.dimensions?.currencies} /></dd>
              </div>
              <div>
                <dt>Unités</dt>
                <dd><TagList values={data.dimensions?.units} /></dd>
              </div>
              <div>
                <dt>Types de valeur</dt>
                <dd><TagList values={data.dimensions?.valueTypes} /></dd>
              </div>
              <div>
                <dt>Catégories de banques</dt>
                <dd><TagList values={data.dimensions?.bankCategories} /></dd>
              </div>
              <div>
                <dt>Niveaux d’entité</dt>
                <dd><TagList values={data.dimensions?.entityLevels} /></dd>
              </div>
            </dl>
          </div>
        </>
      )}
    </section>
  );
}
