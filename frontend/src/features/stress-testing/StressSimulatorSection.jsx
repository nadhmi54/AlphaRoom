import { useEffect, useState } from 'react';
import { getAiStressCatalog, getAiStressGrid, getAiStressXai } from './api/aiStressTestingApi.js';
import { BoolChip, ErrorBanner, Loading } from './shared.jsx';

const MACRO_FEATURES = ['gdp_growth', 'unemployment_rate', 'real_estate_growth', 'long_term_rate'];

const FEATURE_LABELS = {
  gdp_growth: 'GDP growth',
  unemployment_rate: 'Chômage',
  real_estate_growth: 'Immobilier',
  long_term_rate: 'Taux long terme',
};

const LEVEL_LABELS = { low: 'Low', medium: 'Medium', severe: 'Severe', s6: 'S6 (pic historique)' };

function num(value, digits = 6) {
  if (value === null || value === undefined) return 'n/d';
  return Number(value).toFixed(digits);
}

function kindLabel(kind) {
  if (kind === 'baseline') return 'Baseline';
  if (kind === 'linear') return 'Linéaire';
  return 'Ensemble d’arbres';
}

function shockKey(feature) {
  const keys = {
    gdp_growth: 'gdpGrowth',
    unemployment_rate: 'unemploymentRate',
    real_estate_growth: 'realEstateGrowth',
    long_term_rate: 'longTermRate',
  };
  return keys[feature];
}

function findScenario(grid, selectedFeatures, level, bankCategory) {
  if (!grid || !Array.isArray(grid.scenarios)) return null;
  if (bankCategory === 'islamic') {
    // Scénario S6 unique : aucune banque islamique ne reçoit de choc macro.
    return (
      grid.scenarios.find((scenario) => scenario.bankCategory === 'islamic') || null
    );
  }
  const wanted = [...selectedFeatures].sort().join('|');
  return (
    grid.scenarios.find(
      (scenario) =>
        scenario.bankCategory === bankCategory &&
        scenario.level === level &&
        [...(scenario.shockedFeatures || [])].sort().join('|') === wanted,
    ) || null
  );
}

function banksOf(grid, category) {
  const scenario = grid?.scenarios?.find((s) => s.bankCategory === category);
  return [...(scenario?.banks || [])].sort(
    (a, b) => a.countryId.localeCompare(b.countryId) || a.bankId.localeCompare(b.bankId),
  );
}

function ShocksList({ selectedFeatures, grid, level }) {
  const selectedLevel = grid?.provenance?.shockTable?.[level] || {};
  return (
    <dl className="ar-st__dl ar-st__dl--compact">
      {selectedFeatures.map((feature) => (
        <div key={feature}>
          <dt>{FEATURE_LABELS[feature]}</dt>
          <dd className="ar-st__num">{num(selectedLevel[shockKey(feature)], 2)} pp</dd>
        </div>
      ))}
    </dl>
  );
}

function entryKindOf(grid, entry) {
  return grid?.entryKinds?.[entry] || '';
}

function bankEntryOf(bank, targetName, entryName) {
  const target = bank?.targets?.find((t) => t.target === targetName);
  return target?.entries?.find((e) => e.entry === entryName);
}

function BankMatrix({ grid, bank }) {
  const targetNames = grid.targetNames || [];
  const entryNames = grid.entryNames || [];
  return (
    <div className="ar-st__tablewrap">
      <table className="ar-st__table">
        <thead>
          <tr>
            <th>Entrée</th>
            <th>Type</th>
            {targetNames.map((target) => (
              <th key={target} className="ar-st__mono">{target}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entryNames.map((entry) => (
            <tr key={entry}>
              <td className="ar-st__mono">{entry}</td>
              <td>{kindLabel(entryKindOf(grid, entry))}</td>
              {targetNames.map((target) => (
                <td key={target} className="ar-st__num">
                  {num(bankEntryOf(bank, target, entry)?.value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const XAI_FAMILIES = ['ridge', 'lasso', 'random_forest', 'xgboost', 'gradient_boosting'];

function xaiDirection(direction) {
  if (direction === 'positive') return '+';
  if (direction === 'negative') return '−';
  if (direction === 'zero') return '0';
  return '';
}

function xaiTopFeatures(family) {
  return [...(family?.features || [])]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 3)
    .map(
      (feature) =>
        `${feature.feature} (${xaiDirection(feature.direction)}${Number(feature.importance).toFixed(4)})`,
    )
    .join(' · ');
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
  const top = [...(family?.features || [])].sort(
    (a, b) => b.importance - a.importance,
  )[0];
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
  return `${familyName} (ensemble d'arbres) : feature la plus influente = ${top.feature} (importance ${Number(top.importance).toFixed(4)}) — pas de coefficient signé : les arbres donnent un poids, pas un sens.`;
}

/**
 * Bloc « Pourquoi ce résultat ? » affiché sous les matrices après une
 * prédiction. Conventionnel : explications globales figées du scope F
 * (importances des features des 5 familles pour stage3_share_total + règles
 * baselines + une phrase de lecture par famille avec le coefficient signé et
 * son sens, chiffres repris tels quels du snapshot). Islamique : règles
 * réelles 2015–2025 par banque (moyenne / médiane, années, n) et pic NPL S6
 * avec son année historique. Aucun calcul : le bloc relit le snapshot XAI
 * figé.
 */
function WhyThisResult({ xai, isIslamic, bankChoice }) {
  if (!xai) return null;
  if (!isIslamic) {
    const stage3 = xai.conventional?.find((t) => t.target === 'stage3_share_total');
    return (
      <div className="ar-ps__card">
        <h2>Pourquoi ce résultat ? (XAI global figé)</h2>
        <p className="ar-st__hint">
          X choquées au niveau choisi → modèles entraînés (scope C) → Y affiché selon ce
          niveau : la cellule affichée est la prédiction précalculée de la grille figée du
          2026-12-06 pour ce scénario exact. Les importances ci-dessous expliquent pourquoi
          les modèles font bouger <span className="ar-st__mono">stage3_share_total</span>{' '}
          quand les variables X changent — mêmes entraînements déterministes que la grille,
          aucune explication calculée à la requête.
        </p>
        <div className="ar-st__tablewrap">
          <table className="ar-st__table">
            <thead>
              <tr>
                <th>Famille</th>
                <th>Features les plus influentes (importance)</th>
                <th>Lecture (chiffres figés)</th>
              </tr>
            </thead>
            <tbody>
              {XAI_FAMILIES.map((familyName) => {
                const family = stage3?.families?.[familyName];
                if (!family) return null;
                return (
                  <tr key={familyName}>
                    <td className="ar-st__mono">{familyName}</td>
                    <td>{xaiTopFeatures(family)}</td>
                    <td>{xaiFamilySentence(familyName, family, 'stage3_share_total')}</td>
                  </tr>
                );
              })}
              <tr>
                <td className="ar-st__mono">mean / median</td>
                <td>{stage3?.baselines?.mean?.rule}</td>
                <td>—</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="ar-st__hint">
          Les 6 autres cibles (M8-B PROPOSED) sont entraînées uniquement sur le panneau
          synthétique <span className="ar-st__mono">SYN-RUN-SCOPE-E-MULTITARGET</span> : leurs
          explications globales complètes sont dans le Labo IA, section « Explication du
          modèle (XAI figé) ».
        </p>
      </div>
    );
  }

  const banks = xai.islamic?.banks?.filter(
    (bank) => !bankChoice?.bankId || bank.bankId === bankChoice.bankId,
  );
  return (
    <div className="ar-ps__card">
      <h2>Pourquoi ce résultat ? (règles islamiques réelles 2015–2025)</h2>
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
            {banks?.map((bank) =>
              (bank.targets || []).map((target) => (
                <tr key={`${bank.bankId}-${target.target}`}>
                  <td className="ar-st__mono">{bank.bankId}</td>
                  <td className="ar-st__mono">{target.target}</td>
                  <td>
                    {target.n === 0 ? (
                      'n/d (aucune donnée)'
                    ) : (
                      <>
                        {num(target.mean)} / {num(target.median)}
                        {target.s6 && (
                          <>
                            {' '}
                            — S6 : {num(target.s6.baseline)} ({target.s6.baselineYear}) →{' '}
                            {num(target.s6.stressed)} (pic {target.s6.peakYear})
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
    </div>
  );
}

function selectorControls({
  grid,
  xai,
  selectedFeatures,
  level,
  bankChoice,
  prediction,
  onToggleFeature,
  onLevel,
  onBankChoice,
  onPredict,
}) {
  const bankCategory = bankChoice?.category || 'conventional';
  const isIslamic = bankCategory === 'islamic';
  const scenario = findScenario(grid, selectedFeatures, level, bankCategory);
  const conventional = banksOf(grid, 'conventional');
  const islamic = banksOf(grid, 'islamic');
  const predictDisabled =
    !bankChoice || (!isIslamic && selectedFeatures.length === 0);
  const levelLabel = LEVEL_LABELS[isIslamic ? scenario?.level : level];
  const predictionBank =
    prediction && prediction.bankId
      ? scenario?.banks?.find((b) => b.bankId === prediction.bankId)
      : null;

  return (
    <>
      <div className="ar-ps__card">
        <h2>Étape 1 — Variables X (quelles macro reçoivent le choc ?)</h2>
        <p className="ar-st__hint">
          Les 4 variables macro du labo. Le choc du niveau choisi est appliqué <strong>uniquement</strong>{' '}
          aux variables cochées ; les autres restent inchangées. Pour la catégorie islamique
          (scénario S6), ces cases ne s&apos;appliquent pas : aucune banque islamique ne reçoit
          de choc macro (TRACE-16).
        </p>
        <ul className="ar-st__checks">
          {MACRO_FEATURES.map((feature) => (
            <li key={feature}>
              <label>
                <input
                  type="checkbox"
                  checked={selectedFeatures.includes(feature)}
                  onChange={() => onToggleFeature(feature)}
                />
                <span className="ar-st__mono">{feature}</span>
                <span> — {FEATURE_LABELS[feature]}</span>
              </label>
            </li>
          ))}
        </ul>
        {selectedFeatures.length === 0 && !isIslamic && (
          <p className="ar-st__notice ar-st__notice--warn">
            Cochez au moins une variable macro pour consulter un scénario conventionnel.
          </p>
        )}
      </div>

      <div className="ar-ps__card">
        <h2>Étape 2 — Intensité du stress (chocs numériques documentés)</h2>
        <p className="ar-st__hint">
          Les 3 niveaux documentés M8-B s&apos;appliquent aux banques conventionnelles ;
          la catégorie islamique est un scénario S6 unique (pic historique NPL), sans
          niveau macro.
        </p>
        <ul className="ar-st__checks">
          {['low', 'medium', 'severe'].map((levelName) => (
            <li key={levelName}>
              <label>
                <input
                  type="radio"
                  name="stress-sim-level"
                  checked={level === levelName}
                  onChange={() => onLevel(levelName)}
                />
                <span>{LEVEL_LABELS[levelName]}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div className="ar-ps__card">
        <h2>Étape 3 — Banque</h2>
        <p className="ar-st__hint">
          Choisissez la banque exacte : 64 LEI réels conventionnels ou 11 banques
          islamiques réelles (ALRAJHI · SA, DIB · AE, KFH · KW, ALINMA · SA,
          ALBILAD · SA, ADIB · AE, SIB · AE, BOUBYAN · KW, QIB · QA, MASRAF · QA,
          ALBARAKA · BH — données 2015–2025).
        </p>
        <select
          aria-label="Banque"
          value={bankChoice ? bankChoice.bankId : ''}
          onChange={(event) => onBankChoice(event.target.value)}
        >
          <option value="">— Choisir une banque —</option>
          <optgroup label={`Conventionnelle — ${grid ? `${grid.conventionalBanks} banques réelles BASE_2024` : ''}`}>
            {conventional.map((bank) => (
              <option key={bank.bankId} value={bank.bankId}>
                {bank.bankId} · {bank.countryId}
              </option>
            ))}
          </optgroup>
          <optgroup label={`Islamique — ${grid ? `${grid.islamicBanks} banques réelles (2015–2025)` : ''}`}>
            {islamic.map((bank) => (
              <option key={bank.bankId} value={bank.bankId}>
                {bank.bankId} · {bank.countryId}
              </option>
            ))}
          </optgroup>
        </select>
        {bankChoice?.category === 'islamic' && (
          <p className="ar-st__hint">
            Données réelles 2015–2025 : baselines moyenne/médiane par banque et par
            cible là où elles existent ; NPL stressé au pic historique S6 (BANK-14) ;
            les 5 familles de modèles entraînées sur le panneau poolé réel
            (11 banques × 2015–2025) ; cibles sans données = n/d (baselines seulement).
            Aucune donnée inventée.
          </p>
        )}
      </div>

      <div className="ar-ps__card">
        <h2>Étape 4 — Prédiction Y (7 cibles)</h2>
        <p className="ar-st__hint">
          <span className="ar-st__mono">stage3_share_total</span> est entraînée sur le réel
          (scope C) ; les 6 autres cibles (M8-B PROPOSED) sont entraînées sur le panneau
          synthétique mixte <span className="ar-st__mono">SYN-RUN-SCOPE-E-MULTITARGET</span> —
          jamais calibrées sur le réel. Banques islamiques : baselines réelles 2015–2025 +
          NPL pic S6, 5 familles entraînées sur le panneau poolé réel (11 banques × 2015–2025).
          Le bouton <strong>Prédire</strong> ne déclenche aucun
          calcul : il filtre la grille figée du 2026-12-06 côté client, ni modèle exécuté dans
          l’interface, ni sur le serveur.
        </p>

        {isIslamic && scenario ? (
          <>
            <h3 className="ar-st__subtitle">Stress appliqué — S6 (pic historique NPL)</h3>
            <p className="ar-st__hint">
              Aucun choc macro européen ne s’applique aux banques islamiques (TRACE-16).
              NPL : baseline (dernier observé) → pic historique, pour la banque choisie.
            </p>
            {grid?.provenance?.s6Npl && bankChoice && (
              <dl className="ar-st__dl ar-st__dl--compact">
                {Object.entries(grid.provenance.s6Npl)
                  .filter(([bankId]) => bankId === bankChoice.bankId)
                  .map(([bankId, s6]) => (
                    <div key={bankId}>
                      <dt className="ar-st__mono">{bankId}</dt>
                      <dd className="ar-st__num">
                        {num(s6.baseline, 2)} pp → {num(s6.stressed, 2)} pp (pic)
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
          </>
        ) : (
          <>
            <h3 className="ar-st__subtitle">Chocs appliqués (sélection actuelle)</h3>
            <ShocksList selectedFeatures={selectedFeatures} grid={grid} level={level} />
          </>
        )}

        <button
          type="button"
          className="ar-ps__btn ar-ps__btn--primary"
          disabled={predictDisabled}
          onClick={onPredict}
        >
          Prédire
        </button>
        {!bankChoice && (
          <p className="ar-st__hint">Choisissez une banque à l’étape 3 pour prédire.</p>
        )}

        {prediction && scenario && (isIslamic || selectedFeatures.length > 0) && (
          <>
            {predictionBank && (
              <>
                <h3 className="ar-st__subtitle">
                  Prédiction Y — {levelLabel} · {predictionBank.bankId} (
                  {predictionBank.countryId})
                </h3>
                <p className="ar-st__hint">
                  Matrice 7 entrées × 7 cibles de la banque sélectionnée.
                  {isIslamic &&
                    ' Cellules n/d : cible sans donnée réelle pour cette banque (baselines 2015–2025 absentes) ; les 5 familles affichent les prédictions des modèles poolés (11 banques × 2015–2025).'}
                </p>
                <BankMatrix grid={grid} bank={predictionBank} />
              </>
            )}
            <p className="ar-st__hint">
              {isIslamic
                ? 'Scénario S6 figé : baselines réelles 2015–2025 par banque ; NPL = pic historique (BANK-14) ; les 5 familles viennent des modèles entraînés sur le panneau poolé réel (11 banques × 2015–2025, aucun choc macro — TRACE-16).'
                : 'Baselines constantes quel que soit le choc et la banque (moyenne/médiane de l’entraînement de chaque cible) ; stage3_share_total entraînée sur le réel conventionnel (scope C) ; les 6 autres cibles ne sont calibrées que sur synthétique.'}
            </p>
            <WhyThisResult xai={xai} isIslamic={isIslamic} bankChoice={bankChoice} />
          </>
        )}
      </div>
    </>
  );
}

/**
 * Section 8 — Simulateur de scénarios de stress (7 cibles Y). Le meneur de jeu
 * choisit les variables X qui reçoivent le choc, l'intensité et sa banque
 * exacte (64 LEI réels conventionnels, 11 banques islamiques réelles
 * ALRAJHI/DIB/KFH + ALINMA/ALBILAD/ADIB/SIB/BOUBYAN/QIB/MASRAF/ALBARAKA),
 * puis clique « Prédire » ; l'interface filtre la grille figée du labo côté
 * client et affiche la matrice 7 entrées × 7 cibles de la banque. La
 * catégorie islamique est un scénario S6 unique (pic historique NPL, aucun
 * choc macro — TRACE-16) avec baselines réelles 2015–2025 et prédictions
 * des 5 familles entraînées sur le panneau poolé réel (11 banques ×
 * 2015–2025) ; cellules n/d seulement quand la banque n'a pas de données
 * pour la cible. Après la prédiction, un bloc « Pourquoi ce résultat ? »
 * (XAI global figé du scope F) explique les importances des features ou
 * les règles islamiques. Aucun modèle n'est exécuté dans l'interface ni
 * sur le serveur.
 */
export default function StressSimulatorSection() {
  const [grid, setGrid] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [xai, setXai] = useState(null);
  const [selectedFeatures, setSelectedFeatures] = useState([...MACRO_FEATURES]);
  const [level, setLevel] = useState('low');
  const [bankChoice, setBankChoice] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getAiStressCatalog(), getAiStressGrid(), getAiStressXai()])
      .then(([catalogResult, gridResult, xaiResult]) => {
        if (!active) return;
        setCatalog(catalogResult);
        setGrid(gridResult);
        setXai(xaiResult);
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

  function resetPrediction() {
    setPrediction(null);
  }

  function toggleFeature(feature) {
    setSelectedFeatures((current) =>
      current.includes(feature)
        ? current.filter((item) => item !== feature)
        : [...current, feature].sort((a, b) => MACRO_FEATURES.indexOf(a) - MACRO_FEATURES.indexOf(b)),
    );
    resetPrediction();
  }

  function chooseLevel(nextLevel) {
    setLevel(nextLevel);
    resetPrediction();
  }

  function chooseBank(value) {
    if (!value) {
      setBankChoice(null);
    } else if (grid && banksOf(grid, 'islamic').some((bank) => bank.bankId === value)) {
      setBankChoice({ category: 'islamic', bankId: value });
    } else {
      setBankChoice({ category: 'conventional', bankId: value });
    }
    resetPrediction();
  }

  function predict() {
    if (!bankChoice) return;
    if (bankChoice.category !== 'islamic' && selectedFeatures.length === 0) return;
    setPrediction({ bankId: bankChoice.bankId, category: bankChoice.category });
  }

  return (
    <section className="ar-st__section" aria-labelledby="st-simulator-title">
      <div className="ar-st__section-head">
        <div>
          <p className="ui-eyebrow">Section 8</p>
          <h2 id="st-simulator-title">Simulateur de scénarios</h2>
        </div>
      </div>

      <div className="ar-st__notice ar-st__notice--warn">
        <strong>Grille figée du labo, jamais un calcul dans l’interface.</strong> Les prédictions
        des 7 cibles Y ont été produites en mémoire par le labo Phase 2B le 2026-12-06 (scope E),
        puis figées dans le snapshot servi par le backend. Le choix (X, intensité, banque) filtre
        la grille côté client : aucun modèle n’est exécuté, ni côté navigateur, ni côté serveur.
        La catégorie islamique = 11 banques réelles 2015–2025 (ALRAJHI, DIB, KFH + ALINMA,
        ALBILAD, ADIB, SIB, BOUBYAN, QIB, MASRAF, ALBARAKA) + scénario S6 (pic NPL historique,
        BANK-14) ; les 5 familles de modèles sont entraînées sur le panneau poolé réel
        (11 banques × 2015–2025), aucune donnée inventée.
      </div>

      {loading && <Loading />}
      {error && <ErrorBanner error={error} onRetry={() => setReloadKey((key) => key + 1)} />}

      {catalog && grid && !loading && !error && (
        <>
          <div className="ar-ps__card">
            <h2>Paramètres du simulateur</h2>
            <dl className="ar-st__dl ar-st__dl--compact">
              <div>
                <dt>Grille</dt>
                <dd className="ar-st__mono">{grid.status}</dd>
              </div>
              <div>
                <dt>Scénarios précalculés</dt>
                <dd>{num(grid.scenarioCount, 0)}</dd>
              </div>
              <div>
                <dt>Banques sélectionnables</dt>
                <dd>
                  {num(grid.conventionalBanks, 0)} réelles (LEI) + {num(grid.islamicBanks, 0)}{' '}
                  islamiques réelles
                </dd>
              </div>
              <div>
                <dt>Cibles Y</dt>
                <dd>
                  7 exposées — conventionnel : 1 réelle (stage3_share_total) + 6
                  synthétiques M8-B ; islamique : baselines réelles + pic S6 + 5 familles
                  entraînées sur le panneau poolé réel (n/d uniquement si aucune donnée réelle)
                </dd>
              </div>
              <div>
                <dt>Calculée par</dt>
                <dd>{grid.snapshot?.computedBy || '—'}</dd>
              </div>
              <div>
                <dt>Le backend calcule</dt>
                <dd>
                  <BoolChip
                    value={grid.snapshot?.backendNeverComputes === true}
                    yes="Jamais"
                    no="Oui"
                  />
                </dd>
              </div>
            </dl>
          </div>

          {selectorControls({
            grid,
            xai,
            selectedFeatures,
            level,
            bankChoice,
            prediction,
            onToggleFeature: toggleFeature,
            onLevel: chooseLevel,
            onBankChoice: chooseBank,
            onPredict: predict,
          })}
        </>
      )}
    </section>
  );
}
