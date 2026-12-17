/**
 * Types du module AI Stress Testing — consultation lecture seule.
 *
 * Le module ne calcule rien : il sert un snapshot figé des résultats déjà
 * produits en mémoire par le labo Phase 2B (scopes A, B, C du 2026-12-05 et
 * grille de stress du scope E calculée le 2026-12-06 — 7 cibles × 7 entrées,
 * agrégats par catégorie + prédictions par banque pour les 64 banques
 * réelles conventionnelles et les 11 banques islamiques réelles).
 */

export interface SnapshotMeta {
  snapshotId: string;
  takenAtUtc: string;
  computedBy: string;
  authorizedScopes: string[];
  readonly backendNeverComputes: true;
}

export interface GovernanceFlags {
  p2bU14_1: 'PENDING';
  p2bU12: 'PENDING';
  p2bU08: 'PENDING';
  p2bC52_54_55: 'PENDING';
  realDataValidated: false;
}

export interface FeatureSpec {
  name: string;
  label: string;
  channel: 'macro' | 'bank';
  source: string;
  unit: string;
}

export interface StressLevelShocks {
  gdpGrowth: number;
  unemploymentRate: number;
  realEstateGrowth: number;
  longTermRate: number;
}

export interface StressLevelSpec {
  level: 'low' | 'medium' | 'severe';
  label: string;
  shocks: StressLevelShocks;
  shocksUnit: 'percentage points';
  rationale: string;
  calibration: 'PROPOSED';
}

export interface BankCategorySpec {
  category: 'conventional' | 'islamic';
  status: 'default' | 'opt-in';
  note: string;
}

export interface TargetSpec {
  column: string;
  exposed: boolean;
  trainingData: string;
}

export interface ModelFamilySpec {
  family: string;
  kind: 'baseline' | 'linear' | 'tree_ensemble';
  trainedOnRealData: boolean;
}

export interface CatalogResponse {
  snapshot: SnapshotMeta;
  features: FeatureSpec[];
  stressLevels: StressLevelSpec[];
  bankCategories: BankCategorySpec[];
  targets: TargetSpec[];
  models: ModelFamilySpec[];
  governance: GovernanceFlags;
}

export interface DistributionStats {
  label: string;
  n: number;
  mean: number;
  std: number;
  min: number;
  p25: number;
  p50: number;
  p75: number;
  max: number;
}

export interface PeriodComparisonRow {
  period: number;
  syntheticMean: number;
  syntheticN: number;
  realMean: number;
  realN: number;
  deltaMean: number;
}

export interface ScopeAComparison {
  status: 'DESIGN_COMPARISON';
  realDataValidated: false;
  synthetic: DistributionStats;
  real: DistributionStats;
  deltas: Record<keyof Omit<DistributionStats, 'label' | 'n'>, number>;
  perPeriod: PeriodComparisonRow[];
  provenance: {
    realSource: string;
    comparisonOnly: true;
    coefficientsUntouched: true;
    retrained: false;
    noPersistence: true;
  };
}

export interface ScopeBCalibration {
  status: 'SCOPE_B_OLS_LOGIT';
  method: string;
  coefficients: Record<string, number>;
  residualStd: number;
  rows: {
    total: number;
    used: number;
    excludedShareDomain: number;
    excludedNonFinite: number;
  };
  optIn: true;
  defaultConfigUntouched: true;
  sigmasNotReestimated: true;
}

export interface ModelMetricRow {
  entry: string;
  kind: 'baseline' | 'model';
  rows: number;
  mae: number;
  rmse: number;
  r2: number;
}

export interface ScopeCTraining {
  status: 'SCOPE_C_REAL_TRAINING';
  target: string;
  data: string;
  split: {
    strategy: 'bank_holdout';
    trainBanks: number;
    testBanks: number;
    seed: number;
  };
  baselines: ['mean', 'median'];
  reconciliation: 'MATCH';
  entries: ModelMetricRow[];
  guardrails: {
    noTuning: true;
    noSelection: true;
    noRanking: true;
    noPersistence: true;
  };
}

export interface StressGridEntry {
  entry: string;
  kind: 'baseline' | 'linear' | 'tree_ensemble';
  aggregatedMean: number | null;
  aggregatedMedian: number | null;
}

export interface StressGridTargetPrediction {
  target: string;
  entries: StressGridEntry[];
}

export interface StressGridBankEntry {
  entry: string;
  kind: 'baseline' | 'linear' | 'tree_ensemble';
  value: number | null;
}

export interface StressGridBankTarget {
  target: string;
  entries: StressGridBankEntry[];
}

export interface StressGridBankPrediction {
  bankId: string;
  countryId: string;
  targets: StressGridBankTarget[];
}

export interface StressGridScenario {
  bankCategory: 'conventional' | 'islamic';
  level: 'low' | 'medium' | 'severe' | 's6';
  shockedFeatures: string[];
  targets: StressGridTargetPrediction[];
  banks: StressGridBankPrediction[];
}

export interface StressGridResponse {
  status: 'SCOPE_E_STRESS_GRID';
  gridStamp: string;
  snapshot: SnapshotMeta;
  targetNames: string[];
  aggregation: 'mean and median across banks of the category, per target and per entry';
  scenarioCount: number;
  subsetCount: number;
  bankCategories: ['conventional', 'islamic'];
  entryNames: string[];
  entryKinds: Record<string, string>;
  conventionalBanks: number;
  islamicBanks: number;
  baselinesConstantAcrossShocks: true;
  scenarios: StressGridScenario[];
  governance: GovernanceFlags;
  provenance: {
    mechanism: string;
    targets: string[];
    syntheticTargets: string;
    shockTable: Record<'low' | 'medium' | 'severe' | 's6', StressLevelShocks>;
    s6Npl: Record<string, { baseline: number; stressed: number }>;
    models: string;
    islamicPanel: string;
    perBank: {
      conventional: string;
      islamic: string;
    };
    noTuning: true;
    noSelection: true;
    noRanking: true;
    noPersistence: true;
  };
}

/**
 * Scope F — explications XAI globales et locales figées (niveau 1 + SHAP/LIME)
 * + règles islamiques.
 *
 * Calculées au labo à partir des mêmes entraînements déterministes que la
 * grille (scope E), puis figées dans le snapshot. Les valeurs SHAP/LIME sont
 * précalculées pour les 64 banques conventionnelles réelles et les 11 banques
 * islamiques réelles ; aucune inférence live : le backend ne calcule rien.
 */
export interface XaiFeatureExplanation {
  feature: string;
  coefficient: number | null;
  importance: number;
  direction: 'positive' | 'negative' | 'zero' | null;
}

export interface XaiFeatureValue {
  feature: string;
  value: number;
}

export interface XaiFeatureImportance {
  feature: string;
  importance: number;
}

export interface XaiContribution {
  feature: string;
  value: number;
}

export interface XaiShapLocalExplanation {
  instanceId: string;
  bankId: string;
  period: string;
  features: XaiFeatureValue[];
  prediction: number;
  baseValue: number;
  contributions: XaiContribution[];
}

export interface XaiLimeLocalExplanation {
  instanceId: string;
  bankId: string;
  period: string;
  features: XaiFeatureValue[];
  prediction: number;
  intercept: number;
  localPrediction: number;
  r2: number;
  contributions: XaiContribution[];
}

export interface XaiShapExplanation {
  method: string;
  baseValue: number;
  globalImportance: XaiFeatureImportance[];
  localExplanations: XaiShapLocalExplanation[];
}

export interface XaiLimeExplanation {
  method: string;
  localExplanations: XaiLimeLocalExplanation[];
}

export interface XaiFamilyExplanation {
  kind: 'linear' | 'tree_ensemble';
  method: string;
  intercept: number | null;
  features: XaiFeatureExplanation[];
  shap: XaiShapExplanation;
  lime: XaiLimeExplanation;
}

export interface XaiBaselineExplanation {
  value: number;
  rule: string;
}

export interface XaiConventionalTarget {
  target: string;
  trainedOn: string;
  baselines: {
    mean: XaiBaselineExplanation;
    median: XaiBaselineExplanation;
  };
  families: Record<string, XaiFamilyExplanation>;
}

export interface XaiIslamicTargetRule {
  target: string;
  mean: number | null;
  median: number | null;
  yearMin: number | null;
  yearMax: number | null;
  n: number;
  s6: {
    baseline: number;
    baselineYear: number;
    stressed: number;
    peakYear: number;
  } | null;
}

export interface XaiIslamicBankRule {
  bankId: string;
  countryId: string;
  targets: XaiIslamicTargetRule[];
}

export interface XaiIslamicModelTarget {
  target: string;
  trainedOn: string;
  families: Record<string, XaiFamilyExplanation>;
}

export interface XaiResponse {
  status: 'SCOPE_F_XAI_FROZEN';
  stamp: string;
  level: 'global_and_local';
  snapshot: SnapshotMeta;
  modelFeatures: string[];
  conventional: XaiConventionalTarget[];
  islamic: {
    modelsNote: string;
    banks: XaiIslamicBankRule[];
    targets: XaiIslamicModelTarget[];
  };
  governance: GovernanceFlags;
  provenance: {
    mechanism: string;
    computedAtLab: string;
    modelsIdenticalToGrid: true;
    hasShap: true;
    hasLime: true;
    hasLocalExplanations: true;
    conventionalLocalBanks: number;
    islamicLocalBanks: number;
    shapVersion: string;
    limeVersion: string;
    shapSeed: number;
    limeSeed: number;
    limeNumSamples: number;
    noLiveInference: true;
    noTuning: true;
    noSelection: true;
    noRanking: true;
    noPersistence: true;
    frozen: true;
  };
}
