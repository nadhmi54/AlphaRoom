// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StressTestingPage from './StressTestingPage.jsx';
import {
  getAiStressCalibration,
  getAiStressCatalog,
  getAiStressComparison,
  getAiStressGrid,
  getAiStressTraining,
  getAiStressXai,
} from './api/aiStressTestingApi.js';
import {
  getStressTestingAggregates,
  getStressTestingBanks,
  getStressTestingMetadata,
  getStressTestingOverview,
  getStressTestingResults,
  getStressTestingScenarios,
  getStressTestingValidation,
} from './api/stressTestingApi.js';

vi.mock('./api/stressTestingApi.js', () => ({
  getStressTestingOverview: vi.fn(),
  getStressTestingScenarios: vi.fn(),
  getStressTestingBanks: vi.fn(),
  getStressTestingResults: vi.fn(),
  getStressTestingAggregates: vi.fn(),
  getStressTestingValidation: vi.fn(),
  getStressTestingMetadata: vi.fn(),
}));

vi.mock('./api/aiStressTestingApi.js', () => ({
  getAiStressCatalog: vi.fn(),
  getAiStressComparison: vi.fn(),
  getAiStressCalibration: vi.fn(),
  getAiStressTraining: vi.fn(),
  getAiStressGrid: vi.fn(),
  getAiStressXai: vi.fn(),
}));

const OVERVIEW = {
  dataset: {
    source: 'phase9-m10-m11',
    runId: 'RUN-GLOBAL',
    runIds: { m10: 'RUN-M10', m11: 'RUN-M11' },
    engineVersion: '9.0.0',
    generatedAt: '2026-01-01T10:00:00Z',
    status: 'OK',
    stage3Complete: true,
    exitCode: 0,
    nValidationError: 0,
  },
  counts: {
    results: 13896,
    aggregates: 224,
    banks: 67,
    conventionalBanks: 64,
    islamicBanks: 3,
    macroCountries: 50,
    scenarios: 12,
    periods: 3,
    indicators: 9,
    formulas: 45,
  },
  statusCounts: { CALCULATED: 12000, PARTIAL: 100, UNAVAILABLE: 20, NOT_APPLICABLE: 5 },
  dimensions: {
    scenarios: ['SC1'],
    periods: ['2025'],
    indicators: ['cet1_ratio'],
    units: ['%'],
    currencies: ['EUR', 'USD'],
    valueTypes: ['level'],
    bankCategories: ['conventional', 'islamic'],
    entityLevels: ['bank'],
  },
  aggregates: {
    count: 224,
    groups: 20,
    methods: { median: 112, p90: 112 },
    categories: { conventional: 224, islamic: 0 },
    islamicAggregates: 0,
    sumCount: 0,
  },
  coverage: {
    bankRows: 13000,
    countryRows: 500,
    aliasRows: 192,
    unavailableRows: 20,
    notApplicableRows: 5,
    f53Rows: 12,
  },
  validation: {
    m11Checks: 31,
    f53Verdicts: 12,
    m10Checks: 19,
    m11Counts: { PASS: 31 },
    f53Counts: { PASS: 12 },
    m10Counts: { PASS: 19 },
  },
  integrity: { hashesVerified: true, verificationEnabled: true, filesVerified: 6 },
  safeguards: {
    additiveResults: false,
    sumsExcluded: true,
    crossCurrencyAggregation: false,
    f53AsResult: false,
    aliasDoubleCountingExcluded: true,
  },
  loadedAt: '2026-01-01T10:00:00Z',
};

const SCENARIOS = {
  total: 1,
  items: [
    {
      scenarioId: 'SC1',
      components: ['C1'],
      variants: ['V1'],
      periods: ['2025'],
      indicators: ['cet1_ratio'],
      formulaIds: ['F-13'],
      entityLevels: ['bank'],
      bankCount: 2,
      countryCount: 1,
      rowCount: 10,
      statusCounts: { CALCULATED: 10 },
      hasAggregates: true,
      aggregateCount: 4,
      aggregationMethods: ['median', 'p90'],
      allNonAdditive: true,
    },
  ],
};

const BANKS = {
  total: 2,
  page: 1,
  limit: 20,
  pageCount: 1,
  items: [
    {
      bankId: 'B1',
      bankName: 'Banque Un',
      bankCategory: 'conventional',
      countryIso2: 'FR',
      currencies: ['EUR'],
      resultCount: 10,
      aliasCount: 2,
      scenarioCount: 2,
      indicatorCount: 3,
      periods: ['2025'],
      statusCounts: { CALCULATED: 10 },
      isIslamic: false,
    },
    {
      bankId: 'B2',
      bankName: 'Banque Islamique',
      bankCategory: 'islamic',
      countryIso2: 'SA',
      currencies: ['SAR'],
      resultCount: 5,
      aliasCount: 0,
      scenarioCount: 2,
      indicatorCount: 2,
      periods: ['2025'],
      statusCounts: { CALCULATED: 5 },
      isIslamic: true,
    },
  ],
};

const RESULTS = {
  total: 1,
  page: 1,
  limit: 20,
  pageCount: 1,
  items: [
    {
      resultId: 'R1',
      bankId: 'B1',
      bankCategory: 'conventional',
      countryIso2: 'FR',
      entityLevel: 'bank',
      scenarioId: 'SC1',
      scenarioComponent: 'C1',
      scenarioVariant: 'V1',
      period: '2025',
      indicator: 'cet1_ratio',
      valueType: 'level',
      baselineValue: 10,
      stressedValue: 8,
      absoluteChange: -2,
      relativeChange: -0.2,
      unit: '%',
      currency: 'EUR',
      calculationStatus: 'PARTIAL',
      isAdditive: false,
      isAlias: true,
      duplicateOf: 'R0',
      formulaId: 'F-16',
      traceabilityHash: 'abcdef123456',
    },
  ],
};

const AGGREGATES = {
  total: 1,
  page: 1,
  limit: 20,
  pageCount: 1,
  items: [
    {
      scenarioId: 'SC1',
      scenarioComponent: 'C1',
      scenarioVariant: 'V1',
      period: '2025',
      indicator: 'cet1_ratio',
      valueType: 'level',
      bankCategory: 'conventional',
      aggregationMethod: 'median',
      value: 12.5,
      unit: '%',
      currency: 'EUR',
      nCalculated: 10,
      nPartial: 1,
      nUnavailable: 0,
      nNotApplicable: 0,
      bankCount: 10,
      bankIdsHash: 'bankhash',
      isAdditive: false,
      warnings: '',
      traceabilityHash: 'aggregatehash',
    },
  ],
};

const VALIDATION = {
  publication: { allowed: true, reason: 'Tous les contrôles bloquants sont passés.' },
  manifests: {
    m10: {
      module: 'M10',
      engineVersion: '9.0.0',
      status: 'OK',
      runId: 'RUN-M10',
      generatedAt: '2026-01-01T10:00:00Z',
      positionCount: 13896,
      summaryCount: 224,
      calculationLogCount: 13896,
      nValidationError: 0,
      validationCheckCount: 19,
      validationFailCount: 0,
    },
    m11: {
      module: 'M11',
      engineVersion: '9.1.0',
      status: 'OK',
      runId: 'RUN-M11',
      generatedAt: '2026-01-01T11:00:00Z',
      stage3Complete: true,
      exitCode: 0,
      nValidationError: 0,
      validationCheckCount: 31,
      validationCounts: { PASS: 31 },
      f53CheckCount: 12,
    },
  },
  m10: {
    checks: [
      {
        checkId: 'M10-1',
        formulaId: 'F-13',
        scope: 'bank',
        result: 'PASS',
        nRows: 10,
        nFail: 0,
        observedMaxAbsError: '0',
        tolerance: '0.0001',
        detail: 'ok',
        kind: 'M10',
      },
    ],
    counts: { PASS: 19 },
  },
  m11: {
    checks: [
      {
        checkId: 'M11-1',
        formulaId: 'M11',
        scope: 'global',
        result: 'PASS',
        nRows: 31,
        nFail: 0,
        observedMaxAbsError: '0',
        tolerance: '—',
        detail: 'ok',
        kind: 'M11',
      },
    ],
    counts: { PASS: 31 },
  },
  f53: {
    verdicts: [
      {
        checkId: 'F53-1',
        formulaId: 'F-53',
        scope: 'global',
        result: 'PASS',
        nRows: 1,
        nFail: 0,
        observedMaxAbsError: 'is_additive = false',
        tolerance: '—',
        detail: 'verdict',
        kind: 'F53',
      },
    ],
    count: 1,
  },
  traceability: {
    upstreamRunIds: { m9: 'RUN-M9' },
    warningCodeCounts: { W1: 2 },
    inputHashCount: 4,
    specHashCount: 3,
    outputHashCount: 6,
  },
  safeguards: { f53ResultRows: 0, f53IsValidationOnly: true },
};

const AI_CATALOG = {
  snapshot: {
    snapshotId: 'SNAPSHOT_2026-12-05',
    takenAtUtc: '2026-12-05T00:00:00+00:00',
    computedBy: 'phase_2b lab (Python, in-memory)',
    authorizedScopes: ['SCOPE_A', 'SCOPE_B', 'SCOPE_C'],
    backendNeverComputes: true,
  },
  features: [
    { name: 'gdp_growth', label: 'GDP growth', channel: 'macro', source: 'EBA macro scenarios', unit: '%' },
    { name: 'unemployment_rate', label: 'Unemployment', channel: 'macro', source: 'EBA macro scenarios', unit: '%' },
    { name: 'real_estate_growth', label: 'Real estate growth', channel: 'macro', source: 'rre_prices', unit: '%' },
    { name: 'long_term_rate', label: 'Long-term interest rate', channel: 'macro', source: 'starting_point_average', unit: '%' },
    { name: 'log_total_exposure', label: 'Log total exposure', channel: 'bank', source: 'F-01', unit: 'log(EUR m)' },
    { name: 'irb_share', label: 'IRB share', channel: 'bank', source: 'TRA scenario 11', unit: 'ratio [0, 1]' },
  ],
  stressLevels: [
    {
      level: 'low',
      label: 'Low',
      shocks: { gdpGrowth: -1.0, unemploymentRate: 1.0, realEstateGrowth: -1.5, longTermRate: 0.25 },
      shocksUnit: 'percentage points',
      rationale: 'Synthetic mild recession… not calibrated on real data.',
      calibration: 'PROPOSED',
    },
    {
      level: 'medium',
      label: 'Medium',
      shocks: { gdpGrowth: -3.0, unemploymentRate: 2.5, realEstateGrowth: -4.0, longTermRate: 0.75 },
      shocksUnit: 'percentage points',
      rationale: 'Synthetic moderate recession… not calibrated on real data.',
      calibration: 'PROPOSED',
    },
    {
      level: 'severe',
      label: 'Severe',
      shocks: { gdpGrowth: -6.0, unemploymentRate: 5.0, realEstateGrowth: -8.0, longTermRate: 1.5 },
      shocksUnit: 'percentage points',
      rationale: 'Synthetic severe crisis… not calibrated on real data.',
      calibration: 'PROPOSED',
    },
  ],
  bankCategories: [
    { category: 'conventional', status: 'default', note: 'Default generation' },
    { category: 'islamic', status: 'opt-in', note: 'Opt-in, coverage sparse' },
  ],
  targets: [
    { column: 'stage3_share_total', exposed: true, trainingData: 'real BASE_2024 + synthetic' },
    { column: 'npl_ratio', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
    { column: 'coverage_ratio', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
    { column: 'cet1_ratio', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
    { column: 'cost_of_risk', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
    { column: 'roa', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
    { column: 'roe', exposed: true, trainingData: 'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data' },
  ],
  models: [
    { family: 'mean', kind: 'baseline', trainedOnRealData: false },
    { family: 'median', kind: 'baseline', trainedOnRealData: false },
    { family: 'ridge', kind: 'linear', trainedOnRealData: true },
    { family: 'lasso', kind: 'linear', trainedOnRealData: true },
    { family: 'random_forest', kind: 'tree_ensemble', trainedOnRealData: true },
    { family: 'xgboost', kind: 'tree_ensemble', trainedOnRealData: true },
    { family: 'gradient_boosting', kind: 'tree_ensemble', trainedOnRealData: true },
  ],
  governance: {
    p2bU14_1: 'PENDING',
    p2bU12: 'PENDING',
    p2bU08: 'PENDING',
    p2bC52_54_55: 'PENDING',
    realDataValidated: false,
  },
};

const AI_COMPARISON = {
  status: 'DESIGN_COMPARISON',
  realDataValidated: false,
  synthetic: { label: 'synthetic_m2', n: 576, mean: 0.060488, std: 0.030687, min: 0.017655, p25: 0.037922, p50: 0.053608, p75: 0.074757, max: 0.225061 },
  real: { label: 'real_f02', n: 448, mean: 0.034479, std: 0.021821, min: 0, p25: 0.018967, p50: 0.030622, p75: 0.045859, max: 0.113841 },
  deltas: { mean: 0.026009, std: 0.008866, min: 0.017655, p25: 0.018955, p50: 0.022986, p75: 0.028898, max: 0.11122 },
  perPeriod: [
    { period: 2024, syntheticMean: 0.054316, syntheticN: 144, realMean: 0.015383, realN: 64, deltaMean: 0.038933 },
    { period: 2025, syntheticMean: 0.054096, syntheticN: 144, realMean: 0.025713, realN: 128, deltaMean: 0.028383 },
    { period: 2026, syntheticMean: 0.062724, syntheticN: 144, realMean: 0.03792, realN: 128, deltaMean: 0.024804 },
    { period: 2027, syntheticMean: 0.070818, syntheticN: 144, realMean: 0.049354, realN: 128, deltaMean: 0.021465 },
  ],
  provenance: {
    realSource: 'phase_9 M2 F-02 positions.csv',
    comparisonOnly: true,
    coefficientsUntouched: true,
    retrained: false,
    noPersistence: true,
  },
};

const AI_CALIBRATION = {
  status: 'SCOPE_B_OLS_LOGIT',
  method: 'OLS on logit(stage3_share), real BASE_2024 observed only',
  coefficients: {
    alpha: -10.346054,
    beta_gdp: 0.050163,
    beta_unemployment: -0.013079,
    beta_real_estate: 0.037453,
    beta_long_term_rate: 0.315966,
    beta_log_exposure: 0.431826,
    beta_irb_share: -0.546438,
  },
  residualStd: 0.795124,
  rows: { total: 64, used: 62, excludedShareDomain: 2, excludedNonFinite: 0 },
  optIn: true,
  defaultConfigUntouched: true,
  sigmasNotReestimated: true,
};

const AI_TRAINING = {
  status: 'SCOPE_C_REAL_TRAINING',
  target: 'stage3_share_total',
  data: 'real BASE_2024, 64 banks x 17 countries',
  split: { strategy: 'bank_holdout', trainBanks: 32, testBanks: 32, seed: 20261205 },
  baselines: ['mean', 'median'],
  reconciliation: 'MATCH',
  entries: [
    { entry: 'mean', kind: 'baseline', rows: 32, mae: 0.006726, rmse: 0.008404, r2: -0.042367 },
    { entry: 'median', kind: 'baseline', rows: 32, mae: 0.006641, rmse: 0.00826, r2: -0.007001 },
    { entry: 'ridge', kind: 'model', rows: 32, mae: 0.007592, rmse: 0.010056, r2: -0.492546 },
    { entry: 'lasso', kind: 'model', rows: 32, mae: 0.00542, rmse: 0.006383, r2: 0.398593 },
    { entry: 'random_forest', kind: 'model', rows: 32, mae: 0.00481, rmse: 0.006013, r2: 0.466341 },
    { entry: 'xgboost', kind: 'model', rows: 32, mae: 0.005235, rmse: 0.006781, r2: 0.321248 },
    { entry: 'gradient_boosting', kind: 'model', rows: 32, mae: 0.005355, rmse: 0.006715, r2: 0.334457 },
  ],
  guardrails: { noTuning: true, noSelection: true, noRanking: true, noPersistence: true },
};

const ALL4_FEATURES = ['gdp_growth', 'unemployment_rate', 'real_estate_growth', 'long_term_rate'];

function gridEntries(ridgeMean) {
  return [
    { entry: 'mean', kind: 'baseline', aggregatedMean: 0.0341, aggregatedMedian: 0.0341 },
    { entry: 'median', kind: 'baseline', aggregatedMean: 0.0288, aggregatedMedian: 0.0288 },
    { entry: 'ridge', kind: 'linear', aggregatedMean: ridgeMean, aggregatedMedian: 0.0399 },
    { entry: 'lasso', kind: 'linear', aggregatedMean: 0.0377, aggregatedMedian: 0.0361 },
    { entry: 'random_forest', kind: 'tree_ensemble', aggregatedMean: 0.0388, aggregatedMedian: 0.0362 },
    { entry: 'xgboost', kind: 'tree_ensemble', aggregatedMean: 0.0359, aggregatedMedian: 0.0338 },
    { entry: 'gradient_boosting', kind: 'tree_ensemble', aggregatedMean: 0.0366, aggregatedMedian: 0.0342 },
  ];
}

function gridBankEntries(ridge) {
  return [
    { entry: 'mean', kind: 'baseline', value: 0.0341 },
    { entry: 'median', kind: 'baseline', value: 0.0288 },
    { entry: 'ridge', kind: 'linear', value: ridge },
    { entry: 'lasso', kind: 'linear', value: 0.0377 },
    { entry: 'random_forest', kind: 'tree_ensemble', value: 0.0388 },
    { entry: 'xgboost', kind: 'tree_ensemble', value: 0.0359 },
    { entry: 'gradient_boosting', kind: 'tree_ensemble', value: 0.0366 },
  ];
}

function gridBanks(ridgeLow) {
  return [
    { bankId: 'LEI-001', countryId: 'TN', targets: bankTargets(ridgeLow) },
    { bankId: 'LEI-002', countryId: 'FR', targets: bankTargets(ridgeLow + 0.0071) },
    { bankId: 'LEI-003', countryId: 'DE', targets: bankTargets(ridgeLow + 0.0144) },
  ];
}

const GRID_TARGET_NAMES = [
  'stage3_share_total',
  'npl_ratio',
  'coverage_ratio',
  'cet1_ratio',
  'cost_of_risk',
  'roa',
  'roe',
];

const TARGET_OFFSETS = {
  stage3_share_total: 0,
  npl_ratio: 0.1,
  coverage_ratio: 0.2,
  cet1_ratio: 0.3,
  cost_of_risk: 0.4,
  roa: 0.5,
  roe: 0.6,
};

function scenarioTargets(ridgeMean) {
  return GRID_TARGET_NAMES.map((target) => ({
    target,
    entries: gridEntries(ridgeMean + TARGET_OFFSETS[target]),
  }));
}

function bankTargets(ridge) {
  return GRID_TARGET_NAMES.map((target) => ({
    target,
    entries: gridBankEntries(ridge + TARGET_OFFSETS[target]),
  }));
}

const MODEL_ENTRY_NAMES = ['ridge', 'lasso', 'random_forest', 'xgboost', 'gradient_boosting'];

function modelAggregateEntries(aggregate) {
  return MODEL_ENTRY_NAMES.map((entry, index) => ({
    entry,
    kind: entry === 'ridge' || entry === 'lasso' ? 'linear' : 'tree_ensemble',
    aggregatedMean: aggregate + 0.1 + index * 0.001,
    aggregatedMedian: aggregate + 0.11 + index * 0.001,
  }));
}

function modelValueEntries(modelBase) {
  return MODEL_ENTRY_NAMES.map((entry, index) => ({
    entry,
    kind: entry === 'ridge' || entry === 'lasso' ? 'linear' : 'tree_ensemble',
    value: modelBase + index * 0.001,
  }));
}

// Banque islamique réelle : NPL = pic S6, baselines réelles sinon, 5 familles
// = prédictions finies des modèles poolés (11 banques × 2015–2025).
function islamicBankTargets({ nplPeak, stage3Mean, otherMean, modelBase }) {
  return GRID_TARGET_NAMES.map((target) => {
    if (target === 'npl_ratio') {
      return {
        target,
        entries: [
          { entry: 'mean', kind: 'baseline', value: nplPeak },
          { entry: 'median', kind: 'baseline', value: nplPeak },
          ...modelValueEntries(modelBase),
        ],
      };
    }
    const meanValue = target === 'stage3_share_total' ? stage3Mean : otherMean;
    return {
      target,
      entries: [
        { entry: 'mean', kind: 'baseline', value: meanValue },
        { entry: 'median', kind: 'baseline', value: meanValue },
        ...modelValueEntries(modelBase),
      ],
    };
  });
}

const ISLAMIC_BANK_FIXTURES = [
  { bankId: 'ALRAJHI', countryId: 'SA', nplPeak: 0.95, stage3Mean: 1.02, otherMean: 2.3399 },
  { bankId: 'DIB', countryId: 'AE', nplPeak: 6.52, stage3Mean: null, otherMean: 2.1409 },
  { bankId: 'KFH', countryId: 'KW', nplPeak: 2.58, stage3Mean: null, otherMean: 1.4044 },
  { bankId: 'ALINMA', countryId: 'SA', nplPeak: 2.49, stage3Mean: 0.7, otherMean: 2.1 },
  { bankId: 'ALBILAD', countryId: 'SA', nplPeak: 1.47, stage3Mean: 1.5, otherMean: 1.8 },
  { bankId: 'ADIB', countryId: 'AE', nplPeak: 8.9, stage3Mean: 2.3, otherMean: 1.6 },
  { bankId: 'SIB', countryId: 'AE', nplPeak: 7.06, stage3Mean: 1.4, otherMean: 1.5 },
  { bankId: 'BOUBYAN', countryId: 'KW', nplPeak: 1.1, stage3Mean: 1.1, otherMean: 1.3 },
  { bankId: 'QIB', countryId: 'QA', nplPeak: 1.86, stage3Mean: 1.9, otherMean: 2.2 },
  { bankId: 'MASRAF', countryId: 'QA', nplPeak: 5.99, stage3Mean: 3.1, otherMean: 1.9 },
  { bankId: 'ALBARAKA', countryId: 'BH', nplPeak: 6.13, stage3Mean: 2.6, otherMean: 0.9 },
];

function realIslamicBanks() {
  return ISLAMIC_BANK_FIXTURES.map(
    ({ bankId, countryId, nplPeak, stage3Mean, otherMean }, index) => ({
      bankId,
      countryId,
      targets: islamicBankTargets({
        nplPeak,
        stage3Mean,
        otherMean,
        modelBase: 1 + index * 0.1,
      }),
    }),
  );
}

function islamicScenarioTargets() {
  return GRID_TARGET_NAMES.map((target) => {
    const aggregate =
      target === 'stage3_share_total' ? 1.6 : target === 'npl_ratio' ? 3.55 : 1.8;
    return {
      target,
      entries: [
        { entry: 'mean', kind: 'baseline', aggregatedMean: aggregate, aggregatedMedian: aggregate },
        { entry: 'median', kind: 'baseline', aggregatedMean: aggregate, aggregatedMedian: aggregate },
        ...modelAggregateEntries(aggregate),
      ],
    };
  });
}

function xaiIslamicBanks() {
  return ISLAMIC_BANK_FIXTURES.map((bank) => {
    const s6 = {
      baseline:
        bank.bankId === 'ALRAJHI' ? 0.75 : bank.bankId === 'DIB' ? 2.65 : bank.bankId === 'KFH' ? 1.51 : bank.nplPeak,
      baselineYear: 2025,
      stressed: bank.nplPeak,
      peakYear: bank.bankId === 'ALRAJHI' ? 2018 : bank.bankId === 'DIB' ? 2021 : 2020,
    };
    return {
      bankId: bank.bankId,
      countryId: bank.countryId,
      targets: GRID_TARGET_NAMES.map((target) => {
        if (target === 'npl_ratio') {
          return {
            target,
            mean: 2.1,
            median: 2.0,
            yearMin: 2015,
            yearMax: 2025,
            n: 11,
            s6,
          };
        }
        if (target === 'stage3_share_total') {
          return bank.stage3Mean === null
            ? { target, mean: null, median: null, yearMin: null, yearMax: null, n: 0, s6: null }
            : {
                target,
                mean: bank.stage3Mean,
                median: bank.stage3Mean,
                yearMin: 2020,
                yearMax: 2025,
                n: 6,
                s6: null,
              };
        }
        return { target, mean: 1.5, median: 1.4, yearMin: 2015, yearMax: 2025, n: 11, s6: null };
      }),
    };
  });
}

const AI_GRID = {
  status: 'SCOPE_E_STRESS_GRID',
  gridStamp: '2026-12-06T00:00:00+00:00',
  snapshot: {
    snapshotId: 'SNAPSHOT_2026-12-05',
    takenAtUtc: '2026-12-05T00:00:00+00:00',
    computedBy: 'phase_2b lab (Python, in-memory)',
    authorizedScopes: ['SCOPE_A', 'SCOPE_B', 'SCOPE_C', 'SCOPE_E'],
    backendNeverComputes: true,
  },
  targetNames: GRID_TARGET_NAMES,
  aggregation: 'mean and median across banks of the category, per target and per entry',
  scenarioCount: 46,
  subsetCount: 15,
  bankCategories: ['conventional', 'islamic'],
  entryNames: ['mean', 'median', 'ridge', 'lasso', 'random_forest', 'xgboost', 'gradient_boosting'],
  entryKinds: {
    mean: 'baseline',
    median: 'baseline',
    ridge: 'linear',
    lasso: 'linear',
    random_forest: 'tree_ensemble',
    xgboost: 'tree_ensemble',
    gradient_boosting: 'tree_ensemble',
  },
  conventionalBanks: 64,
  islamicBanks: 11,
  baselinesConstantAcrossShocks: true,
  scenarios: [
    {
      bankCategory: 'conventional',
      level: 'low',
      shockedFeatures: ALL4_FEATURES,
      targets: scenarioTargets(0.0411),
      banks: gridBanks(0.0406),
    },
    {
      bankCategory: 'conventional',
      level: 'medium',
      shockedFeatures: ALL4_FEATURES,
      targets: scenarioTargets(0.0522),
      banks: gridBanks(0.0533),
    },
    {
      bankCategory: 'islamic',
      level: 's6',
      shockedFeatures: [],
      targets: islamicScenarioTargets(),
      banks: realIslamicBanks(),
    },
  ],
  governance: {
    p2bU14_1: 'PENDING',
    p2bU12: 'PENDING',
    p2bU08: 'PENDING',
    p2bC52_54_55: 'PENDING',
    realDataValidated: false,
  },
  provenance: {
    mechanism: 'frozen lab grid: backend serves it verbatim, frontend filters client-side',
    targets: GRID_TARGET_NAMES,
    syntheticTargets:
      '6 targets trained on the synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (M8-B PROPOSED), never calibrated on real data',
    shockTable: {
      low: { gdpGrowth: -1.0, unemploymentRate: 1.0, realEstateGrowth: -1.5, longTermRate: 0.25 },
      medium: { gdpGrowth: -3.0, unemploymentRate: 2.5, realEstateGrowth: -4.0, longTermRate: 0.75 },
      severe: { gdpGrowth: -6.0, unemploymentRate: 5.0, realEstateGrowth: -8.0, longTermRate: 1.5 },
      s6: { gdpGrowth: 0, unemploymentRate: 0, realEstateGrowth: 0, longTermRate: 0 },
    },
    s6Npl: {
      ALRAJHI: { baseline: 0.75, stressed: 0.95 },
      DIB: { baseline: 2.65, stressed: 6.52 },
      KFH: { baseline: 1.51, stressed: 2.58 },
      ALINMA: { baseline: 0.92, stressed: 2.49 },
      ALBILAD: { baseline: 0.98, stressed: 1.47 },
      ADIB: { baseline: 2.8, stressed: 8.9 },
      SIB: { baseline: 5.9, stressed: 7.06 },
      BOUBYAN: { baseline: 1.1, stressed: 1.1 },
      QIB: { baseline: 1.65, stressed: 1.86 },
      MASRAF: { baseline: 5.11, stressed: 5.99 },
      ALBARAKA: { baseline: 4.01, stressed: 6.13 },
    },
    models: 'stage3 on conventional real data + 6 targets on the synthetic mixed panel + 5 islamic families trained on the pooled real panel (11 banks x 2015-2025)',
    islamicPanel: 'the 11 real islamic banks 2015-2025 (ALRAJHI SA, DIB AE, KFH KW + ALINMA/ALBILAD/ADIB/SIB/BOUBYAN/QIB/MASRAF/ALBARAKA)',
    perBank: {
      conventional: '64 real banks (LEI + ISO2 country), 7 targets x 7 entries per bank',
      islamic:
        '11 real islamic banks (ALRAJHI, DIB, KFH, ALINMA, ALBILAD, ADIB, SIB, BOUBYAN, QIB, MASRAF, ALBARAKA + ISO2 country), 7 targets x 7 entries per bank (null where no data) + 1 aggregated option',
    },
    noTuning: true,
    noSelection: true,
    noRanking: true,
    noPersistence: true,
  },
};

const AI_XAI = {
  status: 'SCOPE_F_XAI_FROZEN',
  stamp: '2026-12-06T00:00:00+00:00',
  level: 'global_and_local',
  snapshot: {
    snapshotId: 'SNAPSHOT_2026-12-05',
    computedBy: 'phase_2b lab (Python, in-memory)',
    authorizedScopes: ['SCOPE_A', 'SCOPE_B', 'SCOPE_C', 'SCOPE_E', 'SCOPE_F'],
    backendNeverComputes: true,
  },
  modelFeatures: [
    'gdp_growth',
    'unemployment_rate',
    'real_estate_growth',
    'long_term_rate',
    'log_total_exposure',
    'irb_share',
  ],
  conventional: [
    {
      target: 'stage3_share_total',
      trainedOn:
        'real BASE_2024 (64 banks, 17 countries, 1 period), bank_holdout 32/32, seed 20261205',
      baselines: {
        mean: {
          value: 0.014535392684729767,
          rule: 'Constant = mean of stage3_share_total over the 32 real training banks (BASE_2024, bank_holdout seed 20261205)',
        },
        median: {
          value: 0.0155409436445296,
          rule: 'Constant = median of stage3_share_total over the 32 real training banks (BASE_2024, bank_holdout seed 20261205)',
        },
      },
      families: {
        ridge: {
          kind: 'linear',
          method:
            'L2-penalized linear coefficients (alpha=1.0, raw scale); importance = |coefficient| x training-feature std',
          intercept: -0.014927631037351202,
          features: [
            { feature: 'gdp_growth', coefficient: 0.0012, importance: 0.0034, direction: 'positive' },
            {
              feature: 'unemployment_rate',
              coefficient: -0.000034681119697305245,
              importance: 0.00010375174015098574,
              direction: 'negative',
            },
            {
              feature: 'real_estate_growth',
              coefficient: 0.0006639275392760942,
              importance: 0.003031062216297323,
              direction: 'positive',
            },
            {
              feature: 'long_term_rate',
              coefficient: 0.003542903309363901,
              importance: 0.0016778394480803135,
              direction: 'positive',
            },
            {
              feature: 'log_total_exposure',
              coefficient: 0.0015261899438726442,
              importance: 0.001957910333523747,
              direction: 'positive',
            },
            { feature: 'irb_share', coefficient: 0, importance: 0, direction: 'zero' },
          ],
        },
        lasso: {
          kind: 'linear',
          method:
            'L1-penalized linear coefficients (alpha=0.001, max_iter=10000, raw scale); importance = |coefficient| x training-feature std',
          intercept: -0.014927631037351202,
          features: [
            { feature: 'gdp_growth', coefficient: 0, importance: 0, direction: 'zero' },
            {
              feature: 'unemployment_rate',
              coefficient: -0.000034681119697305245,
              importance: 0.00010375174015098574,
              direction: 'negative',
            },
            {
              feature: 'real_estate_growth',
              coefficient: 0.0006639275392760942,
              importance: 0.003031062216297323,
              direction: 'positive',
            },
            {
              feature: 'long_term_rate',
              coefficient: 0.003542903309363901,
              importance: 0.0016778394480803135,
              direction: 'positive',
            },
            {
              feature: 'log_total_exposure',
              coefficient: 0.0015261899438726442,
              importance: 0.001957910333523747,
              direction: 'positive',
            },
            { feature: 'irb_share', coefficient: 0, importance: 0, direction: 'zero' },
          ],
        },
        random_forest: {
          kind: 'tree_ensemble',
          method: 'Gini feature importances (100 trees, seed 12345)',
          intercept: null,
          features: [
            { feature: 'gdp_growth', coefficient: null, importance: 0.019898818311624454, direction: null },
            {
              feature: 'unemployment_rate',
              coefficient: null,
              importance: 0.058198280610395725,
              direction: null,
            },
            {
              feature: 'real_estate_growth',
              coefficient: null,
              importance: 0.1664317106840005,
              direction: null,
            },
            {
              feature: 'long_term_rate',
              coefficient: null,
              importance: 0.3491469571934153,
              direction: null,
            },
            {
              feature: 'log_total_exposure',
              coefficient: null,
              importance: 0.311760863060953,
              direction: null,
            },
            { feature: 'irb_share', coefficient: null, importance: 0.09456337013961108, direction: null },
          ],
        },
        xgboost: {
          kind: 'tree_ensemble',
          method: 'Gain feature importances (100 trees, max_depth=3, seed 12345)',
          intercept: null,
          features: [
            { feature: 'gdp_growth', coefficient: null, importance: 0.0523, direction: null },
            { feature: 'unemployment_rate', coefficient: null, importance: 0.0871, direction: null },
            { feature: 'real_estate_growth', coefficient: null, importance: 0.1412, direction: null },
            { feature: 'long_term_rate', coefficient: null, importance: 0.2654, direction: null },
            { feature: 'log_total_exposure', coefficient: null, importance: 0.3982, direction: null },
            { feature: 'irb_share', coefficient: null, importance: 0.0558, direction: null },
          ],
        },
        gradient_boosting: {
          kind: 'tree_ensemble',
          method: 'Gini feature importances (100 trees, max_depth=3, seed 12345)',
          intercept: null,
          features: [
            { feature: 'gdp_growth', coefficient: null, importance: 0.008847019832585238, direction: null },
            {
              feature: 'unemployment_rate',
              coefficient: null,
              importance: 0.06623079182917992,
              direction: null,
            },
            {
              feature: 'real_estate_growth',
              coefficient: null,
              importance: 0.2282422764059708,
              direction: null,
            },
            {
              feature: 'long_term_rate',
              coefficient: null,
              importance: 0.245797182519755,
              direction: null,
            },
            {
              feature: 'log_total_exposure',
              coefficient: null,
              importance: 0.4065353157756387,
              direction: null,
            },
            { feature: 'irb_share', coefficient: null, importance: 0.04434741363687028, direction: null },
          ],
        },
      },
    },
  ],
  islamic: {
    modelsNote:
      'The 5 model families are trained on the pooled real islamic panel ISLAMIC-REAL-2015-2025 (11 banks x 2015-2025, bank_holdout 8/3, min_train_rows=5, seed 20261206, authorized 2026-12-06). This XAI section presents, per target and family, the same global explanations as the conventional banks (family method, coefficients/importances over the model features), SHAP + LIME local explanations for each of the 11 real islamic banks (latest complete feature year used by the grid: 2025, AE banks 2024), plus the real 2015-2025 mean/median statistics per bank and the NPL S6 historical peak rule (BANK-14).',
    banks: xaiIslamicBanks(),
    targets: GRID_TARGET_NAMES.map((target) => ({
      target,
      trainedOn:
        'real pooled islamic panel ISLAMIC-REAL-2015-2025 (11 banks x 2015-2025, bank_holdout 8/3, seed 20261206); local instances = latest complete feature year per bank (2025; AE banks 2024)',
      families: {},
    })),
  },
  governance: {
    p2bU14_1: 'PENDING',
    p2bU12: 'PENDING',
    p2bU08: 'PENDING',
    p2bC52_54_55: 'PENDING',
    realDataValidated: false,
  },
  provenance: {
    mechanism:
      'Global and local frozen XAI computed at the lab from the same deterministic training runs as the stress grid: ridge/lasso raw coefficients + |coefficient| x std importance, tree families Gini/gain feature importances, baselines = training-bank constants; SHAP (LinearExplainer/TreeExplainer) global mean(|SHAP|) and local values for every one of the 64 real conventional banks and 11 real islamic banks; LIME (LimeTabularExplainer, deterministic seed) local explanations for the same banks; islamic = pooled real 2015-2025 models with real mean/median rules and NPL S6 peak year (seed 20261206, bank_holdout 8/3, min_train_rows=5). No computation at request time.',
    computedAtLab: 'phase_2b scope_f.py, in memory, 2026-12-06',
    modelsIdenticalToGrid: true,
    hasShap: true,
    hasLime: true,
    hasLocalExplanations: true,
    conventionalLocalBanks: 64,
    islamicLocalBanks: 11,
    shapVersion: '0.54.1',
    limeVersion: '0.2.0.1',
    shapSeed: 20261206,
    limeSeed: 20261206,
    limeNumSamples: 500,
    noLiveInference: true,
    noTuning: true,
    noSelection: true,
    noRanking: true,
    noPersistence: true,
    frozen: true,
  },
};

const POST_HOC_FEATURES = [
  'gdp_growth',
  'unemployment_rate',
  'real_estate_growth',
  'long_term_rate',
  'log_total_exposure',
  'irb_share',
];

for (const target of GRID_TARGET_NAMES.slice(1)) {
  AI_XAI.conventional.push({
    target,
    trainedOn:
      'synthetic mixed panel SYN-RUN-SCOPE-E-MULTITARGET (24 banks x 2 periods, M8-B PROPOSED targets, bank_holdout 18/6, seed 20261205) — never calibrated on real data',
    baselines: {
      mean: {
        value: 0.02,
        rule: `Constant = mean of ${target} over the 18 synthetic training banks (SYN-RUN-SCOPE-E-MULTITARGET, bank_holdout 18/6, seed 20261205)`,
      },
      median: {
        value: 0.019,
        rule: `Constant = median of ${target} over the 18 synthetic training banks (SYN-RUN-SCOPE-E-MULTITARGET, bank_holdout 18/6, seed 20261205)`,
      },
    },
    families: Object.fromEntries(
      MODEL_ENTRY_NAMES.map((familyName) => {
        const linear = familyName === 'ridge' || familyName === 'lasso';
        return [
          familyName,
          {
            kind: linear ? 'linear' : 'tree_ensemble',
            method: linear
              ? 'L2-penalized linear coefficients (alpha=1.0, raw scale); importance = |coefficient| x training-feature std'
              : `Gini feature importances (100 trees, seed 20261205)`,
            intercept: linear ? -0.01 : null,
            features: POST_HOC_FEATURES.map((feature, index) => ({
              feature,
              coefficient: linear ? 0.0001 * (index + 1) : null,
              importance: linear ? 0.0002 * (index + 1) : 1 / 6,
              direction: linear ? 'positive' : null,
            })),
          },
        ];
      }),
    ),
  });
}

const CONVENTIONAL_XAI_BANKS = Array.from(
  { length: 64 },
  (_, index) => `LEI-${String(index + 1).padStart(3, '0')}`,
);
const ISLAMIC_XAI_BANK_IDS = ISLAMIC_BANK_FIXTURES.map((bank) => bank.bankId).sort();

const xaiPeriodForBank = (bankId) =>
  ['ADIB', 'DIB', 'SIB'].includes(bankId) ? '2024' : '2025';

function localFeatures(index) {
  return POST_HOC_FEATURES.map((feature) => ({ feature, value: index }));
}

function localShap(instanceId, bankId, period, sign) {
  return {
    instanceId,
    bankId,
    period,
    features: localFeatures(1),
    prediction: 0.0254,
    baseValue: 0.0145,
    contributions: POST_HOC_FEATURES.map((feature, index) => ({
      feature,
      value: sign * (index + 1) * 0.001,
    })),
  };
}

function localLime(instanceId, bankId, period, sign) {
  return {
    instanceId,
    bankId,
    period,
    features: localFeatures(1),
    prediction: 0.0254,
    intercept: 0.0145,
    localPrediction: 0.0254,
    r2: 0.91,
    contributions: POST_HOC_FEATURES.map((feature, index) => ({
      feature,
      value: sign * (index + 1) * 0.001,
    })),
  };
}

for (const target of AI_XAI.conventional) {
  for (const family of Object.values(target.families)) {
    family.shap = {
      method: 'SHAP TreeExplainer; global = mean(|SHAP|) over the complete training rows',
      baseValue: 0.0145,
      globalImportance: POST_HOC_FEATURES.map((feature, index) => ({
        feature,
        importance: (index + 1) * 0.001,
      })),
      localExplanations: CONVENTIONAL_XAI_BANKS.map((bankId, index) =>
        localShap(`${bankId}:2024`, bankId, '2024', index % 2 === 0 ? 1 : -1),
      ),
    };
    family.lime = {
      method:
        'LIME LimeTabularExplainer (regression, discretize_continuous=False, random_state=20261206, num_samples=500, num_features=6)',
      localExplanations: CONVENTIONAL_XAI_BANKS.map((bankId, index) =>
        localLime(`${bankId}:2024`, bankId, '2024', index % 2 === 0 ? 1 : -1),
      ),
    };
  }
}

for (const target of AI_XAI.islamic.targets) {
  for (const familyName of MODEL_ENTRY_NAMES) {
    const linear = familyName === 'ridge' || familyName === 'lasso';
    const features = POST_HOC_FEATURES.map((feature, index) => ({
      feature,
      coefficient: linear ? 0.001 * (index + 1) : null,
      importance: linear ? 0.002 * (index + 1) : 1 / 6,
      direction: linear ? 'positive' : null,
    }));
    target.families[familyName] = {
      kind: linear ? 'linear' : 'tree_ensemble',
      method: linear
        ? 'L2-penalized linear coefficients (alpha=1.0, raw scale); importance = |coefficient| x training-feature std'
        : `Gini feature importances (100 trees, seed 20261206)`,
      intercept: linear ? -0.01 : null,
      features,
      shap: {
        method:
          'SHAP TreeExplainer; global = mean(|SHAP|) over the complete training rows',
        baseValue: 0.0145,
        globalImportance: POST_HOC_FEATURES.map((feature, index) => ({
          feature,
          importance: (index + 1) * 0.001,
        })),
        localExplanations: ISLAMIC_XAI_BANK_IDS.map((bankId, index) => {
          const period = xaiPeriodForBank(bankId);
          return localShap(
            `${bankId}:${period}`,
            bankId,
            period,
            index % 2 === 0 ? 1 : -1,
          );
        }),
      },
      lime: {
        method:
          'LIME LimeTabularExplainer (regression, discretize_continuous=False, random_state=20261206, num_samples=500, num_features=6)',
        localExplanations: ISLAMIC_XAI_BANK_IDS.map((bankId, index) => {
          const period = xaiPeriodForBank(bankId);
          return localLime(
            `${bankId}:${period}`,
            bankId,
            period,
            index % 2 === 0 ? 1 : -1,
          );
        }),
      },
    };
  }
}

const METADATA = {
  dataset: {
    source: 'phase9-m10-m11',
    module: 'stress-testing',
    engineVersions: { m10: '9.0.0', m11: '9.1.0' },
    runIds: { m10: 'RUN-M10', m11: 'RUN-M11' },
    generatedAt: '2026-01-01T10:00:00Z',
    operator: 'op',
    stage3Complete: true,
    exitCode: 0,
    nValidationError: 0,
    upstreamRunIds: { m9: 'RUN-M9' },
    warningCodeCounts: { W1: 2 },
  },
  files: [
    {
      logicalName: 'm10/bank_stress_results.csv',
      bytes: 123,
      sha256: 'abc123',
      verifiable: true,
      verified: true,
    },
  ],
  counts: {
    results: 13896,
    aggregates: 224,
    calculationLog: 13896,
    m10Checks: 19,
    m11Checks: 31,
    f53Verdicts: 12,
    banks: 67,
    scenarios: 12,
  },
  cache: {
    loadedAt: '2026-01-01T10:00:00Z',
    verificationEnabled: true,
    hashesVerified: true,
  },
  config: { dataDirectoryConfigured: true },
  safeguards: OVERVIEW.safeguards,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <StressTestingPage />
    </MemoryRouter>,
  );
}

function clickTab(name) {
  fireEvent.click(screen.getByRole('tab', { name }));
}

beforeEach(() => {
  vi.clearAllMocks();
  getStressTestingOverview.mockResolvedValue(OVERVIEW);
  getStressTestingScenarios.mockResolvedValue(SCENARIOS);
  getStressTestingBanks.mockResolvedValue(BANKS);
  getStressTestingResults.mockResolvedValue(RESULTS);
  getStressTestingAggregates.mockResolvedValue(AGGREGATES);
  getStressTestingValidation.mockResolvedValue(VALIDATION);
  getStressTestingMetadata.mockResolvedValue(METADATA);
  getAiStressCatalog.mockResolvedValue(AI_CATALOG);
  getAiStressComparison.mockResolvedValue(AI_COMPARISON);
  getAiStressCalibration.mockResolvedValue(AI_CALIBRATION);
  getAiStressTraining.mockResolvedValue(AI_TRAINING);
  getAiStressGrid.mockResolvedValue(AI_GRID);
  getAiStressXai.mockResolvedValue(AI_XAI);
});

describe('StressTestingPage', () => {
  it('expose exactement huit sections et charge la vue d’ensemble', async () => {
    renderPage();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(8);
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Vue d’ensemble',
      'Profils',
      'Scénarios',
      'Banques',
      'Résultats',
      'Validation & traçabilité',
      'Labo IA · Stage 3',
      'Simulateur de scénarios',
    ]);

    expect(await screen.findByText('13896')).toBeInTheDocument();
    expect(screen.getByText('Résultats non additifs (is_additive = false).')).toBeInTheDocument();
    expect(screen.getByText('Banques islamiques')).toBeInTheDocument();
    expect(screen.getByText('Sommes exclues')).toBeInTheDocument();
    expect(getStressTestingOverview).toHaveBeenCalledTimes(1);
  }, 15000);

  it('affiche un état de chargement puis une erreur 503 avec son code métier', async () => {
    getStressTestingOverview.mockRejectedValueOnce({
      status: 503,
      message: 'Le contrôle d’intégrité des données Stress Testing a échoué.',
      code: 'STRESS_TESTING_INTEGRITY_FAILED',
    });

    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Chargement');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('STRESS_TESTING_INTEGRITY_FAILED');
    expect(alert).toHaveTextContent('contrôle d’intégrité SHA-256');

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('13896')).toBeInTheDocument();
  }, 15000);

  it('charge chaque section et ses endpoints dédiés', async () => {
    renderPage();
    await screen.findByText('13896');

    clickTab('Profils');
    expect(await screen.findByText('Explorateur en lecture seule')).toBeInTheDocument();
    expect(getStressTestingAggregates).toHaveBeenCalledWith(
      expect.objectContaining({ scenarioId: 'EBA_BASELINE', indicator: 'cet1_ratio' }),
    );
    expect(await screen.findByText('12.5')).toBeInTheDocument();

    clickTab('Scénarios');
    expect(await screen.findByText('SC1')).toBeInTheDocument();
    expect(getStressTestingScenarios).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Non additif')).toBeInTheDocument();

    clickTab('Banques');
    expect(await screen.findByText('Banque Islamique')).toBeInTheDocument();
    expect(getStressTestingBanks).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20 }),
    );
    expect(screen.getByText('Couverture islamique')).toBeInTheDocument();
    expect(screen.getByText('Conventionnelle')).toBeInTheDocument();
    expect(screen.getByText(/alias F-16 exclu/)).toBeInTheDocument();

    clickTab('Résultats');
    expect(await screen.findByText('R1')).toBeInTheDocument();
    expect(getStressTestingResults).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20 }),
    );
    expect(screen.getByText('Alias F-16')).toBeInTheDocument();
    expect(screen.getByText('non additif')).toBeInTheDocument();
    expect(screen.getByTitle('PARTIAL')).toHaveTextContent('Partiel');

    clickTab('Agrégats autorisés');
    expect(await screen.findByText('12.5')).toBeInTheDocument();
    // Un appel vient de l'explorateur de profils, un autre de l'onglet Agrégats.
    expect(getStressTestingAggregates).toHaveBeenCalledTimes(2);
    expect(screen.getByText('median')).toBeInTheDocument();

    clickTab('Validation & traçabilité');
    expect(await screen.findByText('Publication autorisée.')).toBeInTheDocument();
    expect(getStressTestingValidation).toHaveBeenCalledTimes(1);
    expect(getStressTestingMetadata).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('m10/bank_stress_results.csv')).toBeInTheDocument();
    expect(screen.getAllByText('Verdicts F-53').length).toBeGreaterThan(0);
    expect(screen.getByText('Validation uniquement')).toBeInTheDocument();
  }, 15000);

  it('affiche un état vide quand la liste des banques est vide', async () => {
    getStressTestingBanks.mockResolvedValue({ total: 0, page: 1, limit: 20, pageCount: 0, items: [] });
    renderPage();
    await screen.findByText('13896');

    clickTab('Banques');
    expect(await screen.findByText('Aucune banque ne correspond à ces filtres.')).toBeInTheDocument();
  }, 15000);

  it('transmet les filtres et le retour aux alias au backend', async () => {
    renderPage();
    await screen.findByText('13896');

    clickTab('Résultats');
    await screen.findByText('R1');
    fireEvent.change(screen.getByLabelText('Filtrer par scénario'), {
      target: { value: 'sc1' },
    });
    fireEvent.change(screen.getByLabelText('Filtrer par statut de calcul'), {
      target: { value: 'UNAVAILABLE' },
    });
    fireEvent.click(screen.getByLabelText(/Inclure les alias F-16/));
    fireEvent.click(screen.getByRole('button', { name: 'Filtrer' }));

    await waitFor(() =>
      expect(getStressTestingResults).toHaveBeenLastCalledWith(
        expect.objectContaining({
          scenarioId: 'SC1',
          status: 'UNAVAILABLE',
          includeAliases: true,
          page: 1,
        }),
      ),
    );
  }, 15000);

  it('charge la section Labo IA (snapshot figé) sans exécuter de modèle', async () => {
    renderPage();
    await screen.findByText('13896');

    clickTab('Labo IA · Stage 3');

    expect(await screen.findByText('SNAPSHOT_2026-12-05')).toBeInTheDocument();
    expect(screen.getByText('Snapshot figé du labo, jamais un calcul serveur.')).toBeInTheDocument();

    // Catalogue : 6 variables, chocs numériques documentés, 3 niveaux.
    expect(screen.getByText('gdp_growth')).toBeInTheDocument();
    expect(screen.getByText('irb_share')).toBeInTheDocument();
    expect(screen.getByText('-6 pp')).toBeInTheDocument();
    expect(screen.getAllByText('stage3_share_total').length).toBeGreaterThan(0);
    expect(screen.getAllByText('random_forest').length).toBeGreaterThan(0);

    // Scope A : deltas signés, par période.
    expect(screen.getByText('0.026009')).toBeInTheDocument();
    expect(screen.getByText('0.038933')).toBeInTheDocument();

    // Scope B : coefficients exacts.
    expect(screen.getByText('alpha')).toBeInTheDocument();
    expect(screen.getByText('-10.346054')).toBeInTheDocument();

    // Scope C : métriques et réconciliation.
    expect(screen.getByText('0.00481')).toBeInTheDocument();
    expect(screen.getByText('MATCH')).toBeInTheDocument();

    // Gouvernance : flags PENDING, jamais validé sur réel.
    expect(screen.getAllByText('PENDING').length).toBeGreaterThan(0);
    expect(screen.getByText('Validé sur données réelles')).toBeInTheDocument();

    // Scope F : explications XAI globales et locales figées + règles islamiques réelles.
    expect(
      screen.getByText('Explication du modèle (XAI figé — global + local SHAP/LIME)'),
    ).toBeInTheDocument();
    expect(screen.getByText('SCOPE_F_XAI_FROZEN')).toBeInTheDocument();
    expect(screen.getByText(/gdp_growth \(\+0\.0034\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/log_total_exposure \(\+0\.0020\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/32 real training banks/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('SHAP & LIME — explications locales figées').length)
      .toBeGreaterThan(0);
    expect(screen.getByLabelText('Instance locale stage3_share_total')).toHaveValue(
      'LEI-001:2024',
    );
    expect(
      screen.getByText(
        'Modèles islamiques — explications globales et locales SHAP/LIME (11 banques réelles)',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Instance locale islamique stage3_share_total')).toHaveValue(
      'ADIB:2024',
    );
    expect(screen.getAllByText(/gdp_growth \(\+0\.0010\)/).length).toBeGreaterThan(0);
    expect(screen.getByText('SHAP figé')).toBeInTheDocument();
    expect(screen.getByText('LIME figé')).toBeInTheDocument();
    expect(screen.getByText(/S6 : 0\.7500 \(2025\) → 0\.9500 \(pic 2018\)/)).toBeInTheDocument();
    expect(screen.getByText(/pooled real islamic panel/)).toBeInTheDocument();

    // Colonne « Lecture (chiffres figés) » : une phrase par famille avec le
    // coefficient signé (linéaires) ou l'importance (arbres), chiffres figés.
    expect(screen.getAllByText('Lecture (chiffres figés)').length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        /coefficient de gdp_growth = \+0\.0012 — quand GDP growth monte, stage3_share_total monte aussi\./,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/coefficient de real_estate_growth = \+0\.0007/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/feature la plus influente = long_term_rate \(importance 0\.3491\)/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/pas de coefficient signé : les arbres donnent un poids, pas un sens\./)
        .length,
    ).toBeGreaterThanOrEqual(3);

    expect(getAiStressCatalog).toHaveBeenCalledTimes(1);
    expect(getAiStressComparison).toHaveBeenCalledTimes(1);
    expect(getAiStressCalibration).toHaveBeenCalledTimes(1);
    expect(getAiStressTraining).toHaveBeenCalledTimes(1);
    expect(getAiStressXai).toHaveBeenCalledTimes(1);
  }, 15000);

  it('choisit X, niveau et banque, puis prédit Stage 3 via le bouton Prédire', async () => {
    renderPage();
    await screen.findByText('13896');

    clickTab('Simulateur de scénarios');

    expect(await screen.findByText('SCOPE_E_STRESS_GRID')).toBeInTheDocument();
    expect(screen.getByText('Grille figée du labo, jamais un calcul dans l’interface.')).toBeInTheDocument();
    expect(screen.getByText('46')).toBeInTheDocument();

    // Choix par défaut : les 4 X cochées, Low, aucune banque → Prédire désactivé.
    expect(screen.getByLabelText(/GDP growth/)).toBeChecked();
    expect(screen.getByLabelText(/Chômage/)).toBeChecked();
    expect(screen.getByLabelText(/Immobilier/)).toBeChecked();
    expect(screen.getByLabelText(/Taux long terme/)).toBeChecked();
    expect(screen.getByLabelText('Low')).toBeChecked();
    expect(screen.getByRole('group', { name: /64 banques réelles BASE_2024/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /11 banques réelles \(2015–2025\)/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'LEI-001 · TN' })).toBeInTheDocument();
    const bankSelect = screen.getByLabelText('Banque');
    expect(bankSelect.value).toBe('');
    expect(screen.getByRole('button', { name: 'Prédire' })).toBeDisabled();
    expect(screen.getByText('Choisissez une banque à l’étape 3 pour prédire.')).toBeInTheDocument();

    // Étape 3 : choisir une banque exacte (LEI + pays) → bouton activé, rien affiché.
    fireEvent.change(bankSelect, { target: { value: 'LEI-003' } });
    expect(screen.getByRole('button', { name: 'Prédire' })).toBeEnabled();
    expect(screen.queryByText(/Prédiction Y —/)).not.toBeInTheDocument();

    // Le bouton Prédire filtre la grille figée côté client (aucun calcul).
    fireEvent.click(screen.getByRole('button', { name: 'Prédire' }));
    expect(screen.getByText(/Prédiction Y — Low · LEI-003 \(DE\)/)).toBeInTheDocument();
    // Matrice 7 entrées × 7 cibles de la banque (cellule ridge stage3 de LEI-003 en Low).
    expect(screen.getByText(/0\.055000/)).toBeInTheDocument();
    expect(screen.getAllByText('npl_ratio').length).toBeGreaterThan(0);
    expect(screen.getAllByText('roe').length).toBeGreaterThan(0);
    // Plus de bloc « Agrégats de la catégorie » (retiré) : seule la matrice
    // de la banque reste affichée.
    expect(screen.queryByText(/Agrégats de la catégorie/)).not.toBeInTheDocument();
    expect(screen.queryByText(/0\.041100 \/ 0\.039900/)).not.toBeInTheDocument();

    // Bloc « Pourquoi ce résultat ? » : XAI global figé sous les matrices.
    expect(screen.getByText('Pourquoi ce résultat ? (XAI global figé)')).toBeInTheDocument();
    expect(screen.getByText(/X choquées au niveau choisi/)).toBeInTheDocument();
    expect(screen.getByText(/gdp_growth \(\+0\.0034\)/)).toBeInTheDocument();
    expect(screen.getByText(/Les 6 autres cibles \(M8-B PROPOSED\)/)).toBeInTheDocument();
    // Explications locales SHAP/LIME figées de la banque sélectionnée (64 banques).
    expect(screen.getByText(/SHAP & LIME locaux — LEI-003 \(2024\)/)).toBeInTheDocument();
    const localTargetSelect = screen.getByLabelText('Cible expliquée localement');
    expect(localTargetSelect).toHaveValue('stage3_share_total');
    expect(screen.getAllByText(/gdp_growth \(\+0\.0010\)/).length).toBeGreaterThan(0);
    fireEvent.change(localTargetSelect, { target: { value: 'npl_ratio' } });
    expect(localTargetSelect).toHaveValue('npl_ratio');
    // Colonne « Lecture (chiffres figés) » : phrase par famille, coefficient
    // signé pour les linéaires, importance pour les ensembles d'arbres.
    expect(screen.getByText('Lecture (chiffres figés)')).toBeInTheDocument();
    expect(
      screen.getByText(/coefficient de gdp_growth = \+0\.0012 — quand GDP growth monte/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/feature la plus influente = log_total_exposure \(importance 0\.3982\)/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/pas de coefficient signé : les arbres donnent un poids, pas un sens\./)
        .length,
    ).toBe(3);

    // Changer l'intensité invalide la prédiction ; il faut re-cliquer Prédire.
    fireEvent.click(screen.getByLabelText('Medium'));
    expect(screen.queryByText(/0\.055000/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Prédire' }));
    expect(screen.getByText(/0\.067700/)).toBeInTheDocument();

    // Conventionnel : décocher une variable → plus de scénario, la prédiction disparaît.
    fireEvent.click(screen.getByLabelText(/GDP growth/));
    expect(screen.queryByText(/0\.067700/)).not.toBeInTheDocument();

    // Aucune variable cochée → avertissement explicite (conventionnel).
    fireEvent.click(screen.getByLabelText(/Chômage/));
    fireEvent.click(screen.getByLabelText(/Immobilier/));
    fireEvent.click(screen.getByLabelText(/Taux long terme/));
    expect(screen.getByText(/Cochez au moins une variable macro/)).toBeInTheDocument();

    // Islamique : scénario S6 unique — les cases macro ne s'appliquent plus,
    // Prédire reste possible sans aucune variable cochée ; l'option agrégée
    // a été retirée du menu.
    fireEvent.change(bankSelect, { target: { value: 'ALRAJHI' } });
    expect(screen.queryByText(/Cochez au moins une variable macro/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prédire' })).toBeEnabled();
    expect(screen.queryByRole('option', { name: /Agrégée/ })).not.toBeInTheDocument();
    expect(screen.getByText('Stress appliqué — S6 (pic historique NPL)')).toBeInTheDocument();
    expect(screen.getByText(/0\.75 pp → 0\.95 pp \(pic\)/)).toBeInTheDocument();
    expect(screen.getByText(/Données réelles 2015–2025/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Prédire' }));
    expect(
      screen.getByText(/Prédiction Y — S6 \(pic historique\) · ALRAJHI \(SA\)/),
    ).toBeInTheDocument();
    // NPL pic S6 d'ALRAJHI dans la matrice de la banque ; plus de bloc agrégé.
    expect(screen.getAllByText(/0\.950000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Agrégats de la catégorie/)).not.toBeInTheDocument();
    // Explications locales SHAP/LIME figées de la banque islamique sélectionnée.
    expect(screen.getByText(/SHAP & LIME locaux — ALRAJHI \(2025\)/)).toBeInTheDocument();
    expect(screen.getByLabelText('Cible expliquée localement')).toHaveValue(
      'stage3_share_total',
    );

    expect(getAiStressGrid).toHaveBeenCalledTimes(1);
    expect(getAiStressCatalog).toHaveBeenCalledTimes(1);
  }, 15000);

  it('propose les 11 banques islamiques réelles et prédit leur matrice 7×7 (S6, valeurs des modèles poolés)', async () => {
    renderPage();
    await screen.findByText('13896');

    clickTab('Simulateur de scénarios');
    await screen.findByText('SCOPE_E_STRESS_GRID');

    const bankSelect = screen.getByLabelText('Banque');
    for (const bank of ISLAMIC_BANK_FIXTURES) {
      expect(
        screen.getByRole('option', { name: `${bank.bankId} · ${bank.countryId}` }),
      ).toBeInTheDocument();
    }
    expect(screen.queryByRole('option', { name: /Agrégée/ })).not.toBeInTheDocument();

    fireEvent.change(bankSelect, { target: { value: 'DIB' } });
    expect(screen.getByText(/2\.65 pp → 6\.52 pp \(pic\)/)).toBeInTheDocument();
    // Seule la banque choisie est affichée dans le bloc S6 (comme les chocs
    // des banques européennes : la sélection actuelle uniquement).
    expect(screen.queryByText(/0\.75 pp → 0\.95 pp \(pic\)/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Prédire' }));

    expect(
      screen.getByText(/Prédiction Y — S6 \(pic historique\) · DIB \(AE\)/),
    ).toBeInTheDocument();
    // NPL pic S6 de DIB dans la matrice de la banque.
    expect(screen.getAllByText(/6\.520000/).length).toBeGreaterThan(0);
    // Baselines stage3 absentes pour DIB → n/d ; les 5 familles affichent des
    // valeurs finies (modèles poolés) : 1.100000 (ridge) visible dans la matrice.
    expect(screen.getAllByText('n/d').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1\.100000/).length).toBeGreaterThan(0);
    // Plus de bloc « Agrégats de la catégorie ».
    expect(screen.queryByText(/Agrégats de la catégorie/)).not.toBeInTheDocument();
    expect(screen.getByText(/Données réelles 2015–2025/)).toBeInTheDocument();

    // Bloc « Pourquoi ce résultat ? » islamique : règles réelles + pic S6 avec années.
    expect(
      screen.getByText('Pourquoi ce résultat ? (règles islamiques réelles 2015–2025)'),
    ).toBeInTheDocument();
    expect(screen.getByText(/pooled real islamic panel/)).toBeInTheDocument();
    expect(screen.getByText(/2\.650000 \(2025\) → 6\.520000 \(pic 2021\)/)).toBeInTheDocument();
    expect(screen.getByText('n/d (aucune donnée)')).toBeInTheDocument();
    // Explications locales SHAP/LIME figées de DIB (11 banques islamiques).
    expect(screen.getByText(/SHAP & LIME locaux — DIB \(2024\)/)).toBeInTheDocument();
    const dibLocalTarget = screen.getByLabelText('Cible expliquée localement');
    expect(dibLocalTarget).toHaveValue('stage3_share_total');
    fireEvent.change(dibLocalTarget, { target: { value: 'npl_ratio' } });
    expect(dibLocalTarget).toHaveValue('npl_ratio');
    expect(screen.getByText(/SHAP & LIME locaux — DIB \(2024\)/)).toBeInTheDocument();

    expect(getAiStressXai).toHaveBeenCalledTimes(1);
  }, 15000);
});
