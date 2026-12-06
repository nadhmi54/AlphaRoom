// Catalogue d'affichage de l'explorateur de profils (Phase 9, lecture seule).
//
// Ce fichier ne contient AUCUNE valeur financière, aucun coefficient, aucune
// formule et aucune calibration. Il ne fait que décrire les scénarios validés
// M10/M11, les indicateurs réellement exposés et les garde-fous approuvés
// (décisions P0 1–4 et P1 5–9).
//
// Règle absolue : « sélectionner, pas simuler ». L'explorateur lit les lignes
// existantes via les sept routes GET ; il ne recalcule rien, n'interpole rien,
// ne met rien à l'échelle, n'additionne rien et ne convertit aucune devise.

export const ALLOWED_AGGREGATION_METHODS = Object.freeze(['median', 'p90']);

export const ADDITIVITY_POLICY = Object.freeze({
  additive: false,
  sumsAllowed: false,
  crossCurrencyAggregation: false,
  currencyConversion: false,
  interpolation: false,
  scaling: false,
  zeroSubstitution: false,
});

export const PROVENANCE_LABELS = Object.freeze({
  eba_declared: 'Contenu EBA déclaré',
  alpha_calculated: 'Calcul AlphaRoom sur contenu EBA',
  severe_variant: 'Variante p90 (hypothèse)',
  macro: 'Choc macro / exposition descriptive',
  observed: 'Observé',
});

const EBA_LEVEL_INDICATORS = Object.freeze([
  'cet1_ratio',
  'leverage_ratio',
  'cet1_baseline',
  'stage3_share',
  'stage2_share',
  'coverage_stage3',
  'provisions_stage3',
  'exposure_stage_1',
  'exposure_stage_2',
  'exposure_stage_3',
  'exposure_total',
  'cost_of_risk',
  'nii',
  'buffer_overall',
  'buffer_srep',
]);

const EBA_ADVERSE_INDICATORS = Object.freeze([
  // EBA_ADVERSE ne contient pas `cet1_baseline` : on ne propose que les
  // indicateurs réellement présents dans M10.
  ...EBA_LEVEL_INDICATORS.filter((indicator) => indicator !== 'cet1_baseline'),
  'cet1_adverse',
  'coverage_stage3_stress',
  'delta_cet1',
  'delta_cet1_ratio',
  'delta_coverage_stage3',
  'delta_impairment',
  'delta_nii',
  'delta_profit',
  'delta_provisions_stage3',
  'delta_stage3_share',
  'delta_trea',
]);

const S6_CENTRAL_CONVENTIONAL_INDICATORS = Object.freeze([
  'coverage_stage3_stress',
  'stage3_exposure_stress',
]);

const S6_SEVERE_INDICATORS = Object.freeze([
  'stage3_share_severe',
  'stage3_exposure_severe',
  'provisions_stage3_severe',
]);

const S6_ISLAMIC_INDICATORS = Object.freeze(['npl_stress', 'delta_npl', 'e_npl_stress']);

const MACRO_YEARS = Object.freeze(['2025', '2026', '2027']);

const MACRO_DISCLAIMERS = Object.freeze([
  'F-51 (transmission macro → banque) est UNAVAILABLE : aucun impact bancaire validé n’existe.',
  'Les indicateurs macro_exposure_* sont descriptifs (F-52, top-10 pays) et ne sont ni un P&L, ni un capital, ni une provision.',
  'S1–S5 sont des décompositions uni-canal de la même trajectoire EBA adverse ; elles ne sont jamais additives.',
]);

function macroScenario(id, label, indicators, defaultIndicator, note) {
  return {
    scenarioId: id,
    label,
    variantLabel: 'central',
    componentLabel: 'macro',
    scope: 'macro',
    bankCategoryMode: 'macro',
    periods: MACRO_YEARS,
    defaultPeriod: '2027',
    indicators,
    defaultIndicator,
    provenance: 'macro',
    notes: [note],
  };
}

/**
 * Catalogue statique. Chaque scénario est rendu dans un panneau séparé : deux
 * scénarios ne sont jamais fusionnés, additionnés ou comparés automatiquement.
 */
export const PROFILE_CATALOGUE = Object.freeze([
  {
    id: 'P_BASE',
    label: 'EBA Baseline — pas un stress',
    level: 'low',
    levelLabel: 'Low (ancrage)',
    short: 'Projection EBA de référence 2025–2027.',
    description:
      'Ancrage Low approuvé : cette projection est une référence, pas un stress. ' +
      'Elle ne doit jamais être présentée comme un « Low stress » calibré.',
    impactLabel: 'Projection déclarée EBA',
    hasBankImpact: true,
    duplicateOf: null,
    defaultBankCategory: 'conventional',
    disclaimers: [
      'Low = référence EBA, pas un scénario de stress.',
      'Les niveaux et ratios sont déclarés par l’EBA, pas modélisés par AlphaRoom.',
    ],
    scenarios: [
      {
        scenarioId: 'EBA_BASELINE',
        label: 'Projection EBA de référence',
        variantLabel: 'none',
        componentLabel: 'eba_declared',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'conventional',
        periods: MACRO_YEARS,
        defaultPeriod: '2027',
        indicators: EBA_LEVEL_INDICATORS,
        defaultIndicator: 'cet1_ratio',
        provenance: 'eba_declared',
        notes: [
          'Valeurs déclarées EBA (is_eba_declared = true), non recalculées par AlphaRoom.',
          'Aucune somme inter-banques ; seuls les agrégats median / p90 précalculés sont affichés.',
        ],
      },
    ],
  },
  {
    id: 'P_ADVERSE',
    label: 'EBA adverse / S6 central',
    level: 'medium',
    levelLabel: 'Medium (ancrage)',
    short: 'Trajectoire EBA adverse et conséquence S6 centrale.',
    description:
      'Ancrage Medium approuvé : EBA adverse et S6 central. Il n’existe pas de ' +
      'calibration Medium distincte ; ces scénarios ne sont pas une échelle calibrée.',
    impactLabel: 'Contenu EBA déclaré + arithmétique AlphaRoom sur S6',
    hasBankImpact: true,
    duplicateOf: null,
    defaultBankCategory: 'conventional',
    disclaimers: [
      'Aucune calibration Medium indépendante n’existe : Medium = EBA adverse / S6 central.',
      'Les deux indicateurs S6 centraux (coverage_stage3_stress, stage3_exposure_stress) recopient respectivement coverage_stage3_stress et exposure_stage_3 d’EBA adverse.',
      'Ne jamais additionner EBA adverse et S6 central : ce sont deux lectures du même contenu.',
    ],
    scenarios: [
      {
        scenarioId: 'EBA_ADVERSE',
        label: 'Trajectoire EBA adverse',
        variantLabel: 'none',
        componentLabel: 'eba_declared',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'conventional',
        periods: MACRO_YEARS,
        defaultPeriod: '2027',
        indicators: EBA_ADVERSE_INDICATORS,
        defaultIndicator: 'cet1_ratio',
        provenance: 'eba_declared',
        notes: [
          'Les niveaux, deltas et buffers sont déclarés par l’EBA ; ils ne sont pas un modèle AlphaRoom.',
          'Aucun CET1 propriétaire, RWA ou ratio de levier Phase 9 n’est affiché : F-28/F-29/F-31 sont exclus ou indisponibles.',
        ],
      },
      {
        scenarioId: 'S6_ASSET_QUALITY',
        label: 'S6 — qualité d’actifs centrale',
        variantLabel: 'central',
        componentLabel: 'bank',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'conventional',
        periods: MACRO_YEARS,
        defaultPeriod: '2027',
        indicators: S6_CENTRAL_CONVENTIONAL_INDICATORS,
        defaultIndicator: 'coverage_stage3_stress',
        provenance: 'alpha_calculated',
        notes: [
          'Arithmétique AlphaRoom sur contenu EBA (is_eba_declared = true).',
          'Aucune couverture sévère (F-23) et aucune transmission macro → banque (F-51).',
        ],
      },
    ],
  },
  {
    id: 'P_SEVERE_P90',
    label: 'S6 sévère — variante p90',
    level: 'severe',
    levelLabel: 'Severe (variante)',
    short: 'Variante d’hypothèse p90 sur la qualité d’actifs.',
    description:
      'Ancrage Severe n°1 approuvé : variante p90 de S6. Ce n’est pas un scénario complet. ' +
      'La couverture est maintenue constante et certaines banques-années ne sont pas plus sévères.',
    impactLabel: 'Variante d’hypothèse AlphaRoom',
    hasBankImpact: true,
    duplicateOf: null,
    defaultBankCategory: 'conventional',
    disclaimers: [
      'Variante p90 : S3_sev = S3_base + p90(ΔS3), avec un delta p90 constant par année pour toutes les banques.',
      'Aucune couverture sévère (F-23) ; F-22 est PARTIAL et utilise la couverture centrale.',
      '21 banques-années sur 192 ont severe < central : afficher le marqueur severity_warning.',
      'Ne jamais présenter cette variante comme uniformément plus sévère que S6 central.',
    ],
    scenarios: [
      {
        scenarioId: 'S6_ASSET_QUALITY',
        label: 'S6 — qualité d’actifs sévère (p90)',
        variantLabel: 'severe',
        componentLabel: 'bank',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'conventional',
        periods: MACRO_YEARS,
        defaultPeriod: '2027',
        indicators: S6_SEVERE_INDICATORS,
        defaultIndicator: 'stage3_share_severe',
        provenance: 'severe_variant',
        notes: [
          'Seul stage3_share_severe possède un agrégat précalculé ; les autres indicateurs sont disponibles en positions individuelles.',
          'Aucune ligne sévère ne doit être additionnée à S6 central.',
        ],
      },
    ],
  },
  {
    id: 'P_COMBINED',
    label: 'S7 combiné — macro + exposition descriptive',
    level: 'severe',
    levelLabel: 'Severe (combiné)',
    short: 'Trajectoire EBA adverse complète, composante macro.',
    description:
      'Ancrage Severe n°2 approuvé : S7. Dans les sorties M10, S7 ne contient que des lignes ' +
      'macro et d’exposition descriptive. Sa composante bancaire sous-jacente duplique S6 central.',
    impactLabel: 'Macro + exposition descriptive — aucun impact bancaire transmis',
    hasBankImpact: false,
    duplicateOf: 'S6_CENTRAL',
    defaultBankCategory: 'macro',
    disclaimers: [
      'Le composant bancaire de S7 duplique exactement S6 central : ne jamais additionner S6 + S7.',
      'S7 n’est pas « S1 + S2 + … + S6 » : c’est la trajectoire EBA adverse officielle.',
      'Aucune transmission macro → banque : F-51 est UNAVAILABLE.',
    ],
    scenarios: [
      macroScenario(
        'S7_COMBINED_SEVERE',
        'S7 — combiné sévère (macro)',
        [
          'gdp_real',
          'unemployment',
          'hicp',
          'long_term_rate',
          'rre_prices',
          'cre_prices',
          'macro_exposure_gdp_real',
          'macro_exposure_unemployment',
          'macro_exposure_hicp',
          'macro_exposure_long_term_rate',
          'macro_exposure_rre_prices',
          'macro_exposure_cre_prices',
        ],
        'gdp_real',
        'S7 est la trajectoire EBA adverse complète ; sa composante bancaire duplique S6 central et n’est pas additionnable.',
      ),
    ],
  },
  {
    id: 'P_S1',
    label: 'S1 — récession',
    level: 'macro',
    levelLabel: 'Macro',
    short: 'Canal GDP uniquement.',
    description:
      'Décomposition uni-canal de la trajectoire EBA adverse. Scénario macro uniquement : ' +
      'aucun impact bancaire n’est calculé.',
    impactLabel: 'Macro + exposition descriptive (F-52)',
    hasBankImpact: false,
    duplicateOf: null,
    defaultBankCategory: 'macro',
    disclaimers: MACRO_DISCLAIMERS,
    scenarios: [
      macroScenario(
        'S1_RECESSION',
        'S1 — choc GDP',
        ['gdp_real', 'macro_exposure_gdp_real'],
        'gdp_real',
        'Uni-canal GDP ; ne jamais additionner aux autres canaux S1–S5.',
      ),
    ],
  },
  {
    id: 'P_S2',
    label: 'S2 — chômage',
    level: 'macro',
    levelLabel: 'Macro',
    short: 'Canal chômage uniquement.',
    description:
      'Décomposition uni-canal de la trajectoire EBA adverse. Scénario macro uniquement : ' +
      'aucun impact bancaire n’est calculé.',
    impactLabel: 'Macro + exposition descriptive (F-52)',
    hasBankImpact: false,
    duplicateOf: null,
    defaultBankCategory: 'macro',
    disclaimers: MACRO_DISCLAIMERS,
    scenarios: [
      macroScenario(
        'S2_UNEMPLOYMENT',
        'S2 — choc chômage',
        ['unemployment', 'macro_exposure_unemployment'],
        'unemployment',
        'Uni-canal chômage ; ne jamais additionner aux autres canaux S1–S5.',
      ),
    ],
  },
  {
    id: 'P_S3',
    label: 'S3 — hausse des taux',
    level: 'macro',
    levelLabel: 'Macro',
    short: 'Canal taux long uniquement.',
    description:
      'Décomposition uni-canal de la trajectoire EBA adverse. Scénario macro uniquement : ' +
      'aucun impact bancaire n’est calculé.',
    impactLabel: 'Macro + exposition descriptive (F-52)',
    hasBankImpact: false,
    duplicateOf: null,
    defaultBankCategory: 'macro',
    disclaimers: MACRO_DISCLAIMERS,
    scenarios: [
      macroScenario(
        'S3_RATE_HIKE',
        'S3 — choc taux long',
        ['long_term_rate', 'macro_exposure_long_term_rate'],
        'long_term_rate',
        'Uni-canal taux long ; ne jamais additionner aux autres canaux S1–S5.',
      ),
    ],
  },
  {
    id: 'P_S4',
    label: 'S4 — inflation élevée',
    level: 'macro',
    levelLabel: 'Macro',
    short: 'Canal HICP uniquement.',
    description:
      'Décomposition uni-canal de la trajectoire EBA adverse. Scénario macro uniquement : ' +
      'aucun impact bancaire n’est calculé.',
    impactLabel: 'Macro + exposition descriptive (F-52)',
    hasBankImpact: false,
    duplicateOf: null,
    defaultBankCategory: 'macro',
    disclaimers: MACRO_DISCLAIMERS,
    scenarios: [
      macroScenario(
        'S4_HIGH_INFLATION',
        'S4 — choc inflation',
        ['hicp', 'macro_exposure_hicp'],
        'hicp',
        'Uni-canal inflation ; ne jamais additionner aux autres canaux S1–S5.',
      ),
    ],
  },
  {
    id: 'P_S5',
    label: 'S5 — choc immobilier',
    level: 'macro',
    levelLabel: 'Macro',
    short: 'Canaux RRE et CRE uniquement.',
    description:
      'Décomposition uni-canal de la trajectoire EBA adverse. Scénario macro uniquement : ' +
      'aucun impact bancaire n’est calculé.',
    impactLabel: 'Macro + exposition descriptive (F-52)',
    hasBankImpact: false,
    duplicateOf: null,
    defaultBankCategory: 'macro',
    disclaimers: MACRO_DISCLAIMERS,
    scenarios: [
      macroScenario(
        'S5_PROPERTY_CRASH',
        'S5 — choc immobilier',
        ['rre_prices', 'cre_prices', 'macro_exposure_rre_prices', 'macro_exposure_cre_prices'],
        'rre_prices',
        'Canaux RRE et CRE ; ne jamais additionner aux autres canaux S1–S5.',
      ),
    ],
  },
  {
    id: 'P_ISLAMIC',
    label: 'Couverture islamique',
    level: 'islamic',
    levelLabel: 'Islamique',
    short: 'NPL stressé et liquidité observée — 3 banques.',
    description:
      'Périmètre islamique sparse : Al Rajhi, DIB et KFH. Aucun agrégat islamique, aucune ' +
      'provision, couverture, capital ou rentabilité stressés ne sont disponibles.',
    impactLabel: 'Partiel — 3 banques',
    hasBankImpact: true,
    duplicateOf: null,
    defaultBankCategory: 'islamic',
    disclaimers: [
      'Couverture limitée à 3 banques ; KFH n’a ni LCR ni NSFR.',
      'Aucun agrégat islamique et aucune conversion AED / KWD / SAR.',
      'F-47, F-48 et F-49 sont UNAVAILABLE ; F-46 est EXCLUDED.',
    ],
    scenarios: [
      {
        scenarioId: 'S6_ASSET_QUALITY',
        label: 'S6 — NPL islamique stressé',
        variantLabel: 'central',
        componentLabel: 'bank',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'islamic',
        periods: ['2027'],
        defaultPeriod: '2027',
        indicators: S6_ISLAMIC_INDICATORS,
        defaultIndicator: 'npl_stress',
        provenance: 'alpha_calculated',
        notes: [
          'Calibration NPL 2027 limitée à DIB, KFH et ALRAJHI.',
          'Aucune provision, couverture ou capital islamique stressé n’est disponible.',
        ],
      },
      {
        scenarioId: 'OBSERVED_HISTORY',
        label: 'Liquidité islamique observée',
        variantLabel: 'none',
        componentLabel: 'observed',
        scope: 'bank',
        bankCategoryMode: 'fixed',
        fixedBankCategory: 'islamic',
        periods: ['2017', '2018', '2019', '2020', '2021', '2022', '2023', '2025'],
        defaultPeriod: '2025',
        indicators: ['lcr', 'nsfr'],
        defaultIndicator: 'lcr',
        provenance: 'observed',
        notes: [
          'Valeurs observées, jamais un choc stressé.',
          '8 observations LCR et 6 observations NSFR seulement, pour Al Rajhi et DIB (KFH absent).',
        ],
      },
    ],
  },
]);

export const LEVEL_ANCHORS = Object.freeze([
  {
    id: 'low',
    label: 'Low',
    headline: 'Référence EBA — pas un stress',
    body:
      'Aucun scénario de rang 1 / Low n’existe. Low est un ancrage de référence, ' +
      'jamais un stress calibré.',
    profileIds: Object.freeze(['P_BASE']),
  },
  {
    id: 'medium',
    label: 'Medium',
    headline: 'EBA adverse / S6 central',
    body:
      'Aucune calibration Medium distincte n’existe. Medium désigne la trajectoire ' +
      'EBA adverse et sa conséquence S6 centrale.',
    profileIds: Object.freeze(['P_ADVERSE']),
  },
  {
    id: 'severe',
    label: 'Severe',
    headline: 'Deux acceptions distinctes, jamais fusionnées',
    body:
      'Severe peut désigner la variante p90 de S6 ou S7 combiné. Ce sont deux lectures ' +
      'différentes : ne jamais les additionner ni les présenter comme une seule échelle.',
    profileIds: Object.freeze(['P_SEVERE_P90', 'P_COMBINED']),
  },
]);

export function findProfile(profileId) {
  return PROFILE_CATALOGUE.find((profile) => profile.id === profileId) ?? PROFILE_CATALOGUE[0];
}

export function provenanceLabel(provenance) {
  return PROVENANCE_LABELS[provenance] ?? provenance ?? '—';
}

/**
 * Garde-fou de composition : interdit de mélanger dans un même profil S6 et S7,
 * ou un canal macro S1–S5 et une conséquence bancaire S6.
 */
export function assertProfileComposition(profile) {
  const scenarioIds = profile.scenarios.map((scenario) => scenario.scenarioId);
  const hasS6 = scenarioIds.includes('S6_ASSET_QUALITY');
  const hasS7 = scenarioIds.includes('S7_COMBINED_SEVERE');
  if (hasS6 && hasS7) {
    throw new Error(`Profil ${profile.id} : S6 et S7 ne peuvent pas coexister.`);
  }
  const hasMacroChannel = scenarioIds.some((id) => /^S[1-5]_/.test(id));
  if (hasMacroChannel && hasS6) {
    throw new Error(`Profil ${profile.id} : un canal macro S1–S5 ne peut pas être mêlé à S6.`);
  }
  return true;
}

for (const profile of PROFILE_CATALOGUE) {
  assertProfileComposition(profile);
}

/**
 * Inspecte les agrégats reçus. Tout agrégat par somme, additif ou de méthode
 * non autorisée est bloqué et ne doit jamais être affiché.
 */
export function inspectAggregates(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const sumRows = safeRows.filter((row) => row.aggregationMethod === 'sum');
  const additiveRows = safeRows.filter((row) => row.isAdditive === true);
  const unsupportedRows = safeRows.filter(
    (row) =>
      !ALLOWED_AGGREGATION_METHODS.includes(row.aggregationMethod) &&
      row.aggregationMethod !== 'sum' &&
      row.isAdditive !== true,
  );
  const blocked = new Set([...sumRows, ...additiveRows, ...unsupportedRows]);
  return {
    sumRows,
    additiveRows,
    unsupportedRows,
    allowed: safeRows.filter((row) => !blocked.has(row)),
  };
}

/**
 * Inspecte les positions reçues. Une position additive est bloquée ; les alias
 * F-16 sont exclus par défaut et jamais additionnés.
 */
export function inspectResults(rows, { includeAliases = false } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const additiveRows = safeRows.filter((row) => row.isAdditive === true);
  const aliasRows = safeRows.filter((row) => row.isAlias);
  const severityWarnings = safeRows.filter((row) => row.severityWarning);
  const blocked = new Set(additiveRows);
  if (!includeAliases) {
    for (const row of aliasRows) blocked.add(row);
  }
  return {
    additiveRows,
    aliasRows,
    severityWarnings,
    allowed: safeRows.filter((row) => !blocked.has(row)),
  };
}

/**
 * Sépare les agrégats par unité et devise. Deux partitions ne sont jamais
 * additionnées ; chacune est rendue dans son propre tableau.
 */
export function partitionAggregates(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const partitions = new Map();
  for (const row of safeRows) {
    const unit = row.unit ?? '';
    const currency = row.currency ?? '';
    const key = `${unit}\u0000${currency}`;
    if (!partitions.has(key)) {
      partitions.set(key, { unit, currency, rows: [] });
    }
    partitions.get(key).rows.push(row);
  }
  return [...partitions.values()].map((partition) => ({
    ...partition,
    rows: partition.rows
      .slice()
      .sort(
        (a, b) =>
          String(a.indicator).localeCompare(String(b.indicator), 'en') ||
          String(a.aggregationMethod).localeCompare(String(b.aggregationMethod), 'en'),
      ),
  }));
}

export function hasAggregateGuardViolation(inspection) {
  return (
    inspection.sumRows.length > 0 ||
    inspection.additiveRows.length > 0 ||
    inspection.unsupportedRows.length > 0
  );
}
