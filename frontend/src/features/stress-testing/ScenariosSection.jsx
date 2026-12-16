import { useEffect, useState } from 'react';
import { getStressTestingScenarios } from './api/stressTestingApi.js';
import {
  BoolChip,
  CountList,
  Empty,
  ErrorBanner,
  Loading,
  TagList,
} from './shared.jsx';

export default function ScenariosSection() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getStressTestingScenarios()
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
    <section className="ar-st__section" aria-labelledby="st-scenarios-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 3</p>
          <h2 id="st-scenarios-title">Scénarios</h2>
        </div>
        {data && <span className="ar-st__badge">{data.total ?? 0} scénario{(data.total ?? 0) > 1 ? 's' : ''}</span>}
      </div>

      <div className="ar-st__notice">
        Chaque scénario est présenté avec ses composantes, variantes, périodes et indicateurs
        d’origine. La couverture d’agrégats est signalée séparément : aucun agrégat n’est créé
        pour un scénario qui n’en possède pas.
      </div>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {data && !loading && !error && (
        <>
          {data.items?.length === 0 ? (
            <Empty>Aucun scénario n’est exposé par le dataset.</Empty>
          ) : (
            <div className="ar-st__tablewrap">
              <table className="ar-st__table">
                <thead>
                  <tr>
                    <th>Scénario</th>
                    <th>Composantes</th>
                    <th>Variantes</th>
                    <th>Périodes</th>
                    <th>Indicateurs</th>
                    <th>Couverture</th>
                    <th>Statuts</th>
                    <th>Agrégats</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.items || []).map((scenario) => (
                    <tr key={scenario.scenarioId}>
                      <td>
                        <strong className="ar-st__mono">{scenario.scenarioId}</strong>
                        <span className="ar-st__sub">
                          {scenario.bankCount ?? 0} banque{(scenario.bankCount ?? 0) > 1 ? 's' : ''} ·{' '}
                          {scenario.countryCount ?? 0} pays · {scenario.rowCount ?? 0} ligne
                          {(scenario.rowCount ?? 0) > 1 ? 's' : ''}
                        </span>
                        <span className="ar-st__sub">
                          Formules : <TagList values={scenario.formulaIds} />
                        </span>
                      </td>
                      <td><TagList values={scenario.components} /></td>
                      <td><TagList values={scenario.variants} /></td>
                      <td><TagList values={scenario.periods} /></td>
                      <td>
                        <TagList values={scenario.indicators} />
                        <span className="ar-st__sub">
                          Niveaux : <TagList values={scenario.entityLevels} />
                        </span>
                      </td>
                      <td>
                        <CountList counts={scenario.statusCounts} />
                      </td>
                      <td>
                        {scenario.allNonAdditive ? (
                          <span className="ar-st__status is-not-applicable">Non additif</span>
                        ) : (
                          <span className="ar-st__null">—</span>
                        )}
                      </td>
                      <td>
                        <BoolChip
                          value={scenario.hasAggregates}
                          yes={`${scenario.aggregateCount ?? 0} agrégat(s)`}
                          no="Aucun"
                        />
                        <span className="ar-st__sub">
                          <TagList values={scenario.aggregationMethods} empty="—" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
