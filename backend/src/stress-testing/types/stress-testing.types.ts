/**
 * Types de lecture seule du module Stress Testing.
 *
 * Les noms de champs exposés par l'API sont en camelCase (convention NestJS),
 * mais les fichiers M10/M11 restent la source de vérité : aucune valeur n'est
 * recalculée, additionnée ou convertie. Les valeurs numériques absentes sont
 * représentées par `null`, jamais par `0`.
 */

/** Une position du fichier long `bank_stress_results.csv`. */
export interface StressResult {
  resultId: string;
  runId: string;
  entityLevel: string;
  entityId: string;
  bankId: string;
  entityName: string;
  bankCategory: string;
  countryIso2: string;
  scenarioId: string;
  scenarioComponent: string;
  scenarioVariant: string;
  period: string;
  horizon: string;
  indicator: string;
  valueType: string;
  baselineValue: number | null;
  stressedValue: number | null;
  absoluteChange: number | null;
  relativeChange: number | null;
  unit: string;
  currency: string;
  formulaId: string;
  sourceDataset: string;
  sourceFields: string;
  baselineAnchor: string;
  mixedAnchor: string;
  anchorDetail: string;
  calculationStatus: string;
  isEbaDeclared: boolean;
  isAdditive: boolean;
  duplicateOf: string | null;
  severityWarning: boolean;
  warnings: string;
  limitations: string;
  traceabilityHash: string;
  /** Vrai si `duplicate_of` est renseigné (alias F-16 de F-13). */
  isAlias: boolean;
}

/** Un agrégat autorisé de `scenario_impact_summary.csv` (median ou p90). */
export interface StressAggregate {
  runId: string;
  scenarioId: string;
  scenarioComponent: string;
  scenarioVariant: string;
  period: string;
  indicator: string;
  valueType: string;
  bankCategory: string;
  bankCount: number;
  bankIdsHash: string;
  aggregationMethod: string;
  value: number | null;
  unit: string;
  currency: string;
  nCalculated: number;
  nPartial: number;
  nUnavailable: number;
  nNotApplicable: number;
  nValidationError: number;
  isAdditive: boolean;
  warnings: string;
  traceabilityHash: string;
}

/** Une ligne du journal de calcul `calculation_log.csv`. */
export interface CalculationLogEntry {
  resultId: string;
  runId: string;
  module: string;
  formulaId: string;
  entityLevel: string;
  entityId: string;
  scenarioId: string;
  period: string;
  indicator: string;
  valueType: string;
  sourceDataset: string;
  sourceFields: string;
  baselineValue: number | null;
  stressedValue: number | null;
  absoluteChange: number | null;
  outputValue: number | null;
  unit: string;
  currency: string;
  calculationStatus: string;
  traceabilityHash: string;
}

/** Un contrôle de validation (M10, M11 ou verdict F-53). */
export interface ValidationCheck {
  checkId: string;
  formulaId: string;
  scope: string;
  result: string;
  nRows: number;
  nFail: number;
  /**
   * Conservé tel quel : certaines lignes F-53 portent un texte
   * (`is_additive = false ; ...`) au lieu d'une erreur numérique.
   */
  observedMaxAbsError: string | null;
  tolerance: string;
  detail: string;
  kind: 'M10' | 'M11' | 'F53';
}

export interface LoadedFileInfo {
  /** Nom logique relatif au répertoire de données (jamais un chemin absolu). */
  logicalName: string;
  bytes: number;
  sha256: string;
  /** Vrai si un hash de référence existe dans un manifeste. */
  verifiable: boolean;
  /** Vrai si le hash a été recalculé et comparé avec succès. */
  verified: boolean;
}

export interface M10ManifestView {
  module: string;
  engineVersion: string;
  status: string;
  runId: string;
  generatedAt: string;
  operator: string;
  positionCount: number;
  summaryCount: number;
  summaryGroupCount: number;
  calculationLogCount: number;
  statusCounts: Record<string, number>;
  summaryMethodCounts: Record<string, number>;
  summaryCategoryCounts: Record<string, number>;
  nSummarySum: number;
  nSummaryMedian: number;
  nSummaryP90: number;
  nIslamicAggregates: number;
  validationCheckCount: number;
  validationFailCount: number;
  nValidationError: number;
  outputs: Record<string, string>;
  moduleCounts: Record<string, unknown>;
  upstreamRunIds: Record<string, unknown>;
}

export interface M11ManifestView {
  module: string;
  engineVersion: string;
  status: string;
  runId: string;
  generatedAt: string;
  operator: string;
  stage3Complete: boolean;
  exitCode: number;
  validationCheckCount: number;
  validationCounts: Record<string, number>;
  validationFailCount: number;
  validationSkippedCount: number;
  nValidationError: number;
  f53CheckCount: number;
  statusCounts: Record<string, number>;
  summaryMethodCounts: Record<string, number>;
  inputHashes: Record<string, string>;
  specHashes: Record<string, string>;
  outputs: Record<string, string>;
  upstreamRunIds: Record<string, unknown>;
  warningCodeCounts: Record<string, number>;
}

export interface BankSummary {
  bankId: string;
  bankName: string;
  bankCategory: string;
  countryIso2: string;
  currencies: string[];
  resultCount: number;
  aliasCount: number;
  scenarioCount: number;
  indicatorCount: number;
  periods: string[];
  statusCounts: Record<string, number>;
  isIslamic: boolean;
}

export interface ScenarioSummary {
  scenarioId: string;
  components: string[];
  variants: string[];
  periods: string[];
  indicators: string[];
  formulaIds: string[];
  entityLevels: string[];
  bankCount: number;
  countryCount: number;
  rowCount: number;
  statusCounts: Record<string, number>;
  hasAggregates: boolean;
  aggregateCount: number;
  aggregationMethods: string[];
  allNonAdditive: boolean;
}

export interface Paginated<T> {
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  items: T[];
}

export interface StressTestingSafeguards {
  additiveResults: false;
  sumsExcluded: true;
  crossCurrencyAggregation: false;
  f53AsResult: false;
  aliasDoubleCountingExcluded: true;
}

export interface StressTestingOverview {
  dataset: {
    source: 'phase9-m10-m11';
    runId: string;
    runIds: { m10: string; m11: string };
    engineVersion: string;
    generatedAt: string;
    status: string;
    stage3Complete: boolean;
    exitCode: number;
    nValidationError: number;
  };
  counts: {
    results: number;
    aggregates: number;
    banks: number;
    conventionalBanks: number;
    islamicBanks: number;
    macroCountries: number;
    scenarios: number;
    periods: number;
    indicators: number;
    formulas: number;
  };
  statusCounts: Record<string, number>;
  dimensions: {
    scenarios: string[];
    periods: string[];
    indicators: string[];
    units: string[];
    currencies: string[];
    valueTypes: string[];
    bankCategories: string[];
    entityLevels: string[];
  };
  aggregates: {
    count: number;
    groups: number;
    methods: Record<string, number>;
    categories: Record<string, number>;
    islamicAggregates: number;
    sumCount: number;
  };
  coverage: {
    bankRows: number;
    countryRows: number;
    aliasRows: number;
    unavailableRows: number;
    notApplicableRows: number;
    f53Rows: number;
  };
  validation: {
    m11Checks: number;
    f53Verdicts: number;
    m10Checks: number;
    m11Counts: Record<string, number>;
    f53Counts: Record<string, number>;
    m10Counts: Record<string, number>;
  };
  integrity: {
    hashesVerified: boolean;
    verificationEnabled: boolean;
    filesVerified: number;
  };
  safeguards: StressTestingSafeguards;
  loadedAt: string;
}

export interface StressTestingMetadata {
  dataset: {
    source: 'phase9-m10-m11';
    module: string;
    engineVersions: { m10: string; m11: string };
    runIds: { m10: string; m11: string };
    generatedAt: string;
    operator: string;
    stage3Complete: boolean;
    exitCode: number;
    nValidationError: number;
    upstreamRunIds: Record<string, unknown>;
    warningCodeCounts: Record<string, number>;
  };
  files: LoadedFileInfo[];
  counts: {
    results: number;
    aggregates: number;
    calculationLog: number;
    m10Checks: number;
    m11Checks: number;
    f53Verdicts: number;
    banks: number;
    scenarios: number;
  };
  cache: {
    loadedAt: string;
    verificationEnabled: boolean;
    hashesVerified: boolean;
  };
  config: {
    dataDirectoryConfigured: boolean;
  };
  safeguards: StressTestingSafeguards;
}

export interface StressTestingValidation {
  publication: {
    allowed: boolean;
    reason: string;
  };
  manifests: {
    m10: {
      module: string;
      engineVersion: string;
      status: string;
      runId: string;
      generatedAt: string;
      positionCount: number;
      summaryCount: number;
      calculationLogCount: number;
      nValidationError: number;
      validationCheckCount: number;
      validationFailCount: number;
    };
    m11: {
      module: string;
      engineVersion: string;
      status: string;
      runId: string;
      generatedAt: string;
      stage3Complete: boolean;
      exitCode: number;
      nValidationError: number;
      validationCheckCount: number;
      validationCounts: Record<string, number>;
      f53CheckCount: number;
    };
  };
  m10: {
    checks: ValidationCheck[];
    counts: Record<string, number>;
  };
  m11: {
    checks: ValidationCheck[];
    counts: Record<string, number>;
  };
  f53: {
    verdicts: ValidationCheck[];
    count: number;
  };
  traceability: {
    upstreamRunIds: Record<string, unknown>;
    warningCodeCounts: Record<string, number>;
    inputHashCount: number;
    specHashCount: number;
    outputHashCount: number;
  };
  safeguards: {
    f53ResultRows: number;
    f53IsValidationOnly: true;
  };
}

export interface ScenarioListResponse {
  total: number;
  items: ScenarioSummary[];
}

export interface StressTestingDataset {
  loadedAt: string;
  dataDirectoryConfigured: boolean;
  verificationEnabled: boolean;
  hashesVerified: boolean;
  files: LoadedFileInfo[];
  m10Manifest: M10ManifestView;
  m11Manifest: M11ManifestView;
  results: StressResult[];
  resultsById: Map<string, StressResult>;
  calculationLog: CalculationLogEntry[];
  calculationLogById: Map<string, CalculationLogEntry>;
  aggregates: StressAggregate[];
  m10Checks: ValidationCheck[];
  m11Checks: ValidationCheck[];
  f53Verdicts: ValidationCheck[];
  banks: BankSummary[];
  scenarios: ScenarioSummary[];
  overview: StressTestingOverview;
  metadata: StressTestingMetadata;
  validation: StressTestingValidation;
}
