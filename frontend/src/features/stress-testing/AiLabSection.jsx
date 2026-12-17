import { useEffect, useState } from 'react';
import {
  getAiStressCalibration,
  getAiStressCatalog,
  getAiStressComparison,
  getAiStressTraining,
  getAiStressXai,
} from './api/aiStressTestingApi.js';
import { BoolChip, ErrorBanner, Loading } from './shared.jsx';

function num(value) {
  return value === null || value === undefined ? '—' : String(value);
}

function SnapshotCard({ catalog }) {
  return (
    <div className="ar-ps__card">
      <h2>Snapshot labo</h2>
      <dl className="ar-st__dl ar-st__dl--compact">
        <div>
          <dt>Identifiant</dt>
          <dd className="ar-st__mono">{catalog.snapshot?.snapshotId || '—'}</dd>
        </div>
        <div>
          <dt>Calculé par</dt>
          <dd>{catalog.snapshot?.computedBy || '—'}</dd>
        </div>
        <div>
          <dt>Le backend calcule</dt>
          <dd>
            <BoolChip value={catalog.snapshot?.backendNeverComputes === true} yes="Jamais" no="Oui" />
          </dd>
        </div>
      </dl>
    </div>
  );
}

function CatalogCard({ catalog }) {
  return (
    <div className="ar-ps__card">
      <h2>Catalogue UX — variables, intensités, banques, modèles</h2>

      <h3 className="ar-st__subtitle">Étape 1 — Variables X (6)</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Variable</th>
              <th>Label</th>
              <th>Canal</th>
              <th>Source</th>
              <th>Unité</th>
            </tr>
          </thead>
          <tbody>
            {catalog.features.map((feature) => (
              <tr key={feature.name}>
                <td className="ar-st__mono">{feature.name}</td>
                <td>{feature.label}</td>
                <td>{feature.channel === 'macro' ? 'Macro' : 'Banque'}</td>
                <td>{feature.source}</td>
                <td>{feature.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="ar-st__subtitle">Étape 2 — Intensités (chocs numériques documentés, PROPOSED)</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Niveau</th>
              <th>GDP growth</th>
              <th>Chômage</th>
              <th>Immobilier</th>
              <th>Taux long terme</th>
              <th>Justification</th>
            </tr>
          </thead>
          <tbody>
            {catalog.stressLevels.map((level) => (
              <tr key={level.level}>
                <td className="ar-st__mono">{level.label}</td>
                <td className="ar-st__num">{num(level.shocks?.gdpGrowth)} pp</td>
                <td className="ar-st__num">{num(level.shocks?.unemploymentRate)} pp</td>
                <td className="ar-st__num">{num(level.shocks?.realEstateGrowth)} pp</td>
                <td className="ar-st__num">{num(level.shocks?.longTermRate)} pp</td>
                <td>{level.rationale}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="ar-st__subtitle">Étape 3 — Catégories de banques</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Catégorie</th>
              <th>Statut</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {catalog.bankCategories.map((category) => (
              <tr key={category.category}>
                <td>{category.category === 'conventional' ? 'Conventionnelle' : 'Islamique'}</td>
                <td>{category.status === 'default' ? 'Par défaut' : 'Opt-in'}</td>
                <td>{category.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="ar-st__subtitle">Étape 4 — Cibles exposées</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Cible</th>
              <th>Exposée</th>
              <th>Données d’entraînement</th>
            </tr>
          </thead>
          <tbody>
            {catalog.targets.map((target) => (
              <tr key={target.column}>
                <td className="ar-st__mono">{target.column}</td>
                <td>
                  <BoolChip value={target.exposed} yes="Oui" no="Non" />
                </td>
                <td>{target.trainingData}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="ar-st__subtitle">Modèles (5 familles + 2 baselines)</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Famille</th>
              <th>Type</th>
              <th>Entraîné sur données réelles</th>
            </tr>
          </thead>
          <tbody>
            {catalog.models.map((model) => (
              <tr key={model.family}>
                <td className="ar-st__mono">{model.family}</td>
                <td>
                  {model.kind === 'baseline'
                    ? 'Baseline'
                    : model.kind === 'linear'
                      ? 'Linéaire'
                      : 'Ensemble d’arbres'}
                </td>
                <td>
                  <BoolChip value={model.trainedOnRealData} yes="Oui (scope C)" no="Non" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ComparisonCard({ comparison }) {
  const statsRows = [
    ['n', comparison.synthetic?.n, comparison.real?.n],
    ['Moyenne', comparison.synthetic?.mean, comparison.real?.mean],
    ['Écart-type', comparison.synthetic?.std, comparison.real?.std],
    ['Min', comparison.synthetic?.min, comparison.real?.min],
    ['P25', comparison.synthetic?.p25, comparison.real?.p25],
    ['Médiane', comparison.synthetic?.p50, comparison.real?.p50],
    ['P75', comparison.synthetic?.p75, comparison.real?.p75],
    ['Max', comparison.synthetic?.max, comparison.real?.max],
  ];
  return (
    <div className="ar-ps__card">
      <h2>Scope A — comparaison distributionnelle (synthétique − réel)</h2>
      <p className="ar-st__hint">
        Statut <span className="ar-st__mono">{comparison.status}</span> ·{' '}
        <span className="ar-st__mono">real_data_validated = {String(comparison.realDataValidated)}</span>.
        Deltas signés synthétique − réel, rapportés sans correction.
      </p>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Statistique</th>
              <th>Synthétique M2</th>
              <th>Réel F-02</th>
              <th>Delta</th>
            </tr>
          </thead>
          <tbody>
            {statsRows.map(([label, synth, real]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="ar-st__num">{num(synth)}</td>
                <td className="ar-st__num">{num(real)}</td>
                <td className="ar-st__num">
                  {label === 'n' ? '—' : num(comparison.deltas?.[statsKey(label)])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="ar-st__subtitle">Par période</h3>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Période</th>
              <th>Moyenne synthétique</th>
              <th>n synthétique</th>
              <th>Moyenne réelle</th>
              <th>n réel</th>
              <th>Delta</th>
            </tr>
          </thead>
          <tbody>
            {comparison.perPeriod.map((row) => (
              <tr key={row.period}>
                <td className="ar-st__mono">{row.period}</td>
                <td className="ar-st__num">{num(row.syntheticMean)}</td>
                <td className="ar-st__num">{num(row.syntheticN)}</td>
                <td className="ar-st__num">{num(row.realMean)}</td>
                <td className="ar-st__num">{num(row.realN)}</td>
                <td className="ar-st__num">{num(row.deltaMean)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function statsKey(label) {
  const keys = {
    Moyenne: 'mean',
    'Écart-type': 'std',
    Min: 'min',
    P25: 'p25',
    Médiane: 'p50',
    P75: 'p75',
    Max: 'max',
  };
  return keys[label];
}

function CalibrationCard({ calibration }) {
  return (
    <div className="ar-ps__card">
      <h2>Scope B — calibration OLS-logit (opt-in, en mémoire)</h2>
      <p className="ar-st__hint">
        Méthode : <span className="ar-st__mono">{calibration.method}</span>. Les coefficients
        ne sont appliqués que par opt-in ; la configuration par défaut du générateur reste
        inchangée.
      </p>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Coefficient</th>
              <th>Valeur estimée</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(calibration.coefficients).map(([name, value]) => (
              <tr key={name}>
                <td className="ar-st__mono">{name}</td>
                <td className="ar-st__num">{num(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ar-st__dl ar-st__dl--compact">
        <div>
          <dt>Écart-type résiduel</dt>
          <dd className="ar-st__num">{num(calibration.residualStd)}</dd>
        </div>
        <div>
          <dt>Lignes BASE_2024</dt>
          <dd>{num(calibration.rows?.total)} (utilisées : {num(calibration.rows?.used)})</dd>
        </div>
        <div>
          <dt>Exclues du domaine logit</dt>
          <dd>{num(calibration.rows?.excludedShareDomain)} (jamais imputées)</dd>
        </div>
        <div>
          <dt>Exclues non finies</dt>
          <dd>{num(calibration.rows?.excludedNonFinite)}</dd>
        </div>
      </dl>
    </div>
  );
}

function TrainingCard({ training }) {
  return (
    <div className="ar-ps__card">
      <h2>Scope C — entraînement des 5 familles sur données réelles</h2>
      <p className="ar-st__hint">
        Cible <span className="ar-st__mono">{training.target}</span> ·{' '}
        {training.data} · découpage{' '}
        <span className="ar-st__mono">
          {training.split?.strategy} {training.split?.trainBanks}/{training.split?.testBanks}{' '}
          (seed {training.split?.seed})
        </span>{' '}
        · réconciliation M7-D <span className="ar-st__mono">{training.reconciliation}</span>.
        Aucun tuning, aucune sélection, aucun classement.
      </p>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Entrée</th>
              <th>Type</th>
              <th>Lignes</th>
              <th>MAE</th>
              <th>RMSE</th>
              <th>R²</th>
            </tr>
          </thead>
          <tbody>
            {training.entries.map((row) => (
              <tr key={row.entry}>
                <td className="ar-st__mono">{row.entry}</td>
                <td>{row.kind === 'baseline' ? 'Baseline' : 'Modèle'}</td>
                <td className="ar-st__num">{num(row.rows)}</td>
                <td className="ar-st__num">{num(row.mae)}</td>
                <td className="ar-st__num">{num(row.rmse)}</td>
                <td className="ar-st__num">{num(row.r2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GovernanceCard({ catalog }) {
  const flags = catalog.governance || {};
  return (
    <div className="ar-ps__card">
      <h2>Gouvernance</h2>
      <ul className="ar-st__checks">
        <li>
          <span>P2B-U-14.1 (persistance)</span>
          <span className="ar-st__mono">{flags.p2bU14_1}</span>
        </li>
        <li>
          <span>P2B-U-12 (provenance 2024)</span>
          <span className="ar-st__mono">{flags.p2bU12}</span>
        </li>
        <li>
          <span>P2B-U-08 (vocabulaire de statut)</span>
          <span className="ar-st__mono">{flags.p2bU08}</span>
        </li>
        <li>
          <span>P2B-C52/C54/C55 (identifiants / persistance)</span>
          <span className="ar-st__mono">{flags.p2bC52_54_55}</span>
        </li>
        <li>
          <span>Validé sur données réelles</span>
          <BoolChip value={flags.realDataValidated === true} yes="Oui" no="Non" />
        </li>
      </ul>
    </div>
  );
}

const XAI_FAMILIES = ['ridge', 'lasso', 'random_forest', 'xgboost', 'gradient_boosting'];

function xaiNum(value, digits = 4) {
  if (value === null || value === undefined) return 'n/d';
  return Number(value).toFixed(digits);
}

function xaiDirection(direction) {
  if (direction === 'positive') return '+';
  if (direction === 'negative') return '−';
  if (direction === 'zero') return '0';
  return '';
}

function topFeatures(features, count = 3) {
  return [...(features || [])]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, count);
}

const XAI_FEATURE_LABELS = {
  gdp_growth: 'GDP growth',
  unemployment_rate: 'Chômage',
  real_estate_growth: 'Immobilier',
  long_term_rate: 'Taux long terme',
  log_total_exposure: 'Exposition totale (log)',
  irb_share: 'Part IRB',
};

// Phrase de lecture par famille : chiffres repris tels quels du snapshot XAI
// figé (coefficient signé + sens pour les linéaires, importance pour les
// arbres) — aucun calcul à la requête.
function xaiFamilySentence(familyName, family, targetName) {
  const top = topFeatures(family?.features, 1)[0];
  if (!top) return 'n/d';
  const label = XAI_FEATURE_LABELS[top.feature] || top.feature;
  if (family?.kind === 'linear') {
    const value = Number(top.coefficient);
    const coef =
      top.direction === 'zero' || value === 0
        ? '0'
        : `${top.direction === 'negative' ? '−' : '+'}${value.toFixed(4)}`;
    const sense =
      top.direction === 'positive'
        ? `quand ${label} monte, ${targetName} monte aussi`
        : top.direction === 'negative'
          ? `quand ${label} monte, ${targetName} descend`
          : `${label} n'a aucun effet sur ${targetName}`;
    return `${familyName} (linéaire) : coefficient de ${top.feature} = ${coef} — ${sense}.`;
  }
  return `${familyName} (ensemble d'arbres) : feature la plus influente = ${top.feature} (importance ${xaiNum(top.importance)}) — pas de coefficient signé : les arbres donnent un poids, pas un sens.`;
}

function signedNum(value, digits = 4) {
  if (value === null || value === undefined) return 'n/d';
  const number = Number(value);
  return `${number >= 0 ? '+' : '−'}${Math.abs(number).toFixed(digits)}`;
}

function contributionList(contributions, count = 6) {
  return [...(contributions || [])]
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, count)
    .map((item) => `${item.feature} (${signedNum(item.value)})`)
    .join(' · ');
}

function PostHocXai({ target, instanceId, onSelectInstance, instanceLabelPrefix = '' }) {
  const families = XAI_FAMILIES.map((name) => [name, target.families?.[name]]).filter(
    ([, family]) => family,
  );
  const instances = families[0]?.[1]?.shap?.localExplanations || [];
  if (instances.length === 0) return null;
  const selectedId = instances.some((item) => item.instanceId === instanceId)
    ? instanceId
    : instances[0].instanceId;
  const selectedShap = families[0][1].shap.localExplanations.find(
    (item) => item.instanceId === selectedId,
  );
  const featureValues = (selectedShap?.features || [])
    .map((item) => `${item.feature}=${xaiNum(item.value)}`)
    .join(' · ');

  return (
    <div className="ar-st__posthoc">
      <h4 className="ar-st__subtitle">SHAP &amp; LIME — explications locales figées</h4>
      <p className="ar-st__hint">
        Les instances locales figées couvrent les 64 banques conventionnelles réelles (BASE_2024)
        et les 11 banques islamiques réelles (dernière année complète par banque), pour les 5
        familles SHAP et LIME. Les valeurs sont figées dans le snapshot, aucun calcul à la requête.
      </p>
      <label>
        Instance locale{' '}
        <select
          aria-label={`Instance locale ${instanceLabelPrefix}${target.target}`}
          value={selectedId}
          onChange={(event) => onSelectInstance(target.target, event.target.value)}
        >
          {instances.map((instance) => (
            <option key={instance.instanceId} value={instance.instanceId}>
              {instance.bankId} ({instance.period})
            </option>
          ))}
        </select>
      </label>
      <p className="ar-st__hint">
        Valeurs de l’instance : <span className="ar-st__mono">{featureValues || 'n/d'}</span>
      </p>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Famille</th>
              <th>SHAP global — mean |SHAP| (top 3)</th>
              <th>SHAP local — contributions signées</th>
              <th>LIME local — poids signés</th>
              <th>Prédiction / repères</th>
            </tr>
          </thead>
          <tbody>
            {families.map(([familyName, family]) => {
              const shapLocal = family.shap?.localExplanations?.find(
                (item) => item.instanceId === selectedId,
              );
              const limeLocal = family.lime?.localExplanations?.find(
                (item) => item.instanceId === selectedId,
              );
              return (
                <tr key={familyName}>
                  <td className="ar-st__mono">{familyName}</td>
                  <td>
                    {topFeatures(
                      (family.shap?.globalImportance || []).map((item) => ({
                        feature: item.feature,
                        importance: item.importance,
                      })),
                      3,
                    )
                      .map((item) => `${item.feature} (${xaiNum(item.importance)})`)
                      .join(' · ')}
                  </td>
                  <td>{contributionList(shapLocal?.contributions)}</td>
                  <td>{contributionList(limeLocal?.contributions)}</td>
                  <td className="ar-st__num">
                    prédiction {xaiNum(shapLocal?.prediction)} · base SHAP{' '}
                    {xaiNum(shapLocal?.baseValue)} · intercept LIME{' '}
                    {xaiNum(limeLocal?.intercept)} · R² LIME {xaiNum(limeLocal?.r2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function XaiCard({ xai }) {
  const conventional = xai.conventional || [];
  const islamicBanks = xai.islamic?.banks || [];
  const islamicTargets = xai.islamic?.targets || [];
  const [selectedInstances, setSelectedInstances] = useState({});
  const selectInstance = (targetName, instanceId) => {
    setSelectedInstances((current) => ({ ...current, [targetName]: instanceId }));
  };
  return (
    <div className="ar-ps__card">
      <h2>Explication du modèle (XAI figé — global + local SHAP/LIME)</h2>
      <p className="ar-st__hint">
        Statut <span className="ar-st__mono">{xai.status}</span> · calculé par le labo le{' '}
        2026-12-06 (scope F) · niveau <span className="ar-st__mono">{xai.level}</span>.
        Coefficients bruts ridge/lasso (échelle brute, importance = |coef| × écart-type des
        features d’entraînement), importances Gini/gain des ensembles d’arbres, SHAP
        (mean |SHAP| global + valeurs locales) et LIME (poids locaux), produits à partir des
        mêmes exécutions d’entraînement déterministes que la grille de stress. Les explications
        locales figées couvrent les 64 banques conventionnelles réelles et les 11 banques
        islamiques réelles. Aucun calcul à la requête :{' '}
        <span className="ar-st__mono">{xai.provenance?.computedAtLab || '—'}</span>.
      </p>

      <h3 className="ar-st__subtitle">Explications globales par cible (5 familles × top 3 features)</h3>
      {conventional.map((target) => (
        <div key={target.target}>
          <h4 className="ar-st__subtitle">
            <span className="ar-st__mono">{target.target}</span> — {target.trainedOn}
          </h4>
          <div className="ar-st__tablewrap">
            <table className="ar-st__table">
              <thead>
                <tr>
                  <th>Famille</th>
                  <th>Méthode</th>
                  <th>Features les plus influentes (importance)</th>
                  <th>Lecture (chiffres figés)</th>
                </tr>
              </thead>
              <tbody>
                {XAI_FAMILIES.map((familyName) => {
                  const family = target.families?.[familyName];
                  if (!family) return null;
                  return (
                    <tr key={familyName}>
                      <td className="ar-st__mono">{familyName}</td>
                      <td>{family.method}</td>
                      <td>
                        {topFeatures(family.features)
                          .map(
                            (feature) =>
                              `${feature.feature} (${xaiDirection(feature.direction)}${xaiNum(
                                feature.importance,
                              )})`,
                          )
                          .join(' · ')}
                      </td>
                      <td>{xaiFamilySentence(familyName, family, target.target)}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="ar-st__mono">mean</td>
                  <td>Baseline</td>
                  <td>{target.baselines?.mean?.rule}</td>
                  <td>—</td>
                </tr>
                <tr>
                  <td className="ar-st__mono">median</td>
                  <td>Baseline</td>
                  <td>{target.baselines?.median?.rule}</td>
                  <td>—</td>
                </tr>
              </tbody>
            </table>
          </div>
          <PostHocXai
            target={target}
            instanceId={selectedInstances[target.target]}
            onSelectInstance={selectInstance}
          />
        </div>
      ))}

      {islamicTargets.length > 0 && (
        <>
          <h3 className="ar-st__subtitle">
            Modèles islamiques — explications globales et locales SHAP/LIME (11 banques réelles)
          </h3>
          <p className="ar-st__hint">
            Les 5 familles sont entraînées sur le panneau poolé réel 2015–2025 ; SHAP et LIME
            locaux figés couvrent les 11 banques islamiques réelles (dernière année complète par
            banque). Les valeurs sont figées dans le snapshot, aucun calcul à la requête.
          </p>
          {islamicTargets.map((target) => (
            <div key={`islamic-${target.target}`}>
              <h4 className="ar-st__subtitle">
                <span className="ar-st__mono">{target.target}</span> — {target.trainedOn}
              </h4>
              <div className="ar-st__tablewrap">
                <table className="ar-st__table">
                  <thead>
                    <tr>
                      <th>Famille</th>
                      <th>Méthode</th>
                      <th>Features les plus influentes (importance)</th>
                      <th>Lecture (chiffres figés)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {XAI_FAMILIES.map((familyName) => {
                      const family = target.families?.[familyName];
                      if (!family) return null;
                      return (
                        <tr key={familyName}>
                          <td className="ar-st__mono">{familyName}</td>
                          <td>{family.method}</td>
                          <td>
                            {topFeatures(family.features)
                              .map(
                                (feature) =>
                                  `${feature.feature} (${xaiDirection(feature.direction)}${xaiNum(
                                    feature.importance,
                                  )})`,
                              )
                              .join(' · ')}
                          </td>
                          <td>{xaiFamilySentence(familyName, family, target.target)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PostHocXai
                target={target}
                instanceId={selectedInstances[`islamic:${target.target}`]}
                onSelectInstance={(targetName, instanceId) =>
                  selectInstance(`islamic:${targetName}`, instanceId)
                }
                instanceLabelPrefix="islamique "
              />
            </div>
          ))}
        </>
      )}

      <h3 className="ar-st__subtitle">Règles islamiques — baselines réelles 2015–2025 + pic NPL S6</h3>
      <p className="ar-st__hint">{xai.islamic?.modelsNote}</p>
      <div className="ar-st__tablewrap">
        <table className="ar-st__table">
          <thead>
            <tr>
              <th>Banque</th>
              <th>Cible</th>
              <th>Règle baseline (moyenne / médiane)</th>
              <th>Années</th>
              <th>n</th>
            </tr>
          </thead>
          <tbody>
            {islamicBanks.map((bank) =>
              (bank.targets || []).map((target) => (
                <tr key={`${bank.bankId}-${target.target}`}>
                  <td className="ar-st__mono">{bank.bankId}</td>
                  <td className="ar-st__mono">{target.target}</td>
                  <td>
                    {target.n === 0 ? (
                      'n/d (aucune donnée)'
                    ) : (
                      <>
                        {xaiNum(target.mean)} / {xaiNum(target.median)}
                        {target.s6 && (
                          <>
                            {' '}
                            — S6 : {xaiNum(target.s6.baseline)} ({target.s6.baselineYear}) →{' '}
                            {xaiNum(target.s6.stressed)} (pic {target.s6.peakYear})
                          </>
                        )}
                      </>
                    )}
                  </td>
                  <td className="ar-st__num">
                    {target.yearMin === null ? 'n/d' : `${target.yearMin}–${target.yearMax}`}
                  </td>
                  <td className="ar-st__num">{target.n}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>

      <dl className="ar-st__dl ar-st__dl--compact">
        <div>
          <dt>Gouvernance</dt>
          <dd className="ar-st__mono">
            {Object.values(xai.governance || {}).join(' · ')}
          </dd>
        </div>
        <div>
          <dt>Identique aux modèles de la grille</dt>
          <dd>
            <BoolChip value={xai.provenance?.modelsIdenticalToGrid === true} yes="Oui" no="Non" />
          </dd>
        </div>
        <div>
          <dt>SHAP figé</dt>
          <dd>
            <BoolChip value={xai.provenance?.hasShap === true} yes="Oui" no="Non" />
          </dd>
        </div>
        <div>
          <dt>LIME figé</dt>
          <dd>
            <BoolChip value={xai.provenance?.hasLime === true} yes="Oui" no="Non" />
          </dd>
        </div>
        <div>
          <dt>Explications locales figées</dt>
          <dd>
            <BoolChip
              value={xai.provenance?.hasLocalExplanations === true}
              yes="Oui"
              no="Non"
            />
          </dd>
        </div>
        <div>
          <dt>Expliqué à la requête</dt>
          <dd>
            <BoolChip value={xai.provenance?.noLiveInference !== true} yes="Oui" no="Non (figé)" />
          </dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * Section 7 — Labo IA (Stage 3). Consultation lecture seule du snapshot
 * Phase 2B : catalogue UX + résultats des scopes A, B, C et explications
 * XAI globales et locales (SHAP/LIME) figées du scope F. L'interface
 * n'exécute aucun modèle et ne recalcule aucune valeur.
 */
export default function AiLabSection() {
  const [catalog, setCatalog] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [calibration, setCalibration] = useState(null);
  const [training, setTraining] = useState(null);
  const [xai, setXai] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      getAiStressCatalog(),
      getAiStressComparison(),
      getAiStressCalibration(),
      getAiStressTraining(),
      getAiStressXai(),
    ])
      .then(
        ([catalogResult, comparisonResult, calibrationResult, trainingResult, xaiResult]) => {
          if (!active) return;
          setCatalog(catalogResult);
          setComparison(comparisonResult);
          setCalibration(calibrationResult);
          setTraining(trainingResult);
          setXai(xaiResult);
        },
      )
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
    <section className="ar-st__section" aria-labelledby="st-ai-lab-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 7</p>
          <h2 id="st-ai-lab-title">Labo IA · Stage 3</h2>
        </div>
      </div>

      <div className="ar-st__notice ar-st__notice--warn">
        <strong>Snapshot figé du labo, jamais un calcul serveur.</strong> Le backend ne
        ré-entraîne ni n’exécute aucun modèle : il sert les valeurs produites en mémoire par
        le labo Phase 2B le 2026-12-05. Aucune validation sur données réelles n’est
        revendiquée.
      </div>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {catalog && comparison && calibration && training && xai && !loading && !error && (
        <>
          <SnapshotCard catalog={catalog} />
          <CatalogCard catalog={catalog} />
          <ComparisonCard comparison={comparison} />
          <CalibrationCard calibration={calibration} />
          <TrainingCard training={training} />
          <XaiCard xai={xai} />
          <GovernanceCard catalog={catalog} />
        </>
      )}
    </section>
  );
}
