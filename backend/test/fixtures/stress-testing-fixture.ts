import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCsv } from '../../src/stress-testing/stress-testing-csv.js';

/**
 * Petit jeu de données Phase 9, complet au regard du contrat M10/M11, destiné
 * aux tests. Il contient deux banques (une conventionnelle, une islamique), un
 * pays macro, deux scénarios, deux périodes, un alias F-16 de F-13, des statuts
 * variés et un verdict F-53. Les manifestes portent les vrais SHA-256 des
 * fichiers, comme les sorties de production.
 */

export const RUN_ID_M10 = 'm10-fixture';
export const RUN_ID_M11 = 'm11-fixture';

export const RESULT_HEADERS = [
  'result_id',
  'run_id',
  'entity_level',
  'entity_id',
  'bank_id',
  'entity_name',
  'bank_category',
  'country_iso2',
  'scenario_id',
  'scenario_component',
  'scenario_variant',
  'period',
  'horizon',
  'indicator',
  'value_type',
  'baseline_value',
  'stressed_value',
  'absolute_change',
  'relative_change',
  'unit',
  'currency',
  'formula_id',
  'source_dataset',
  'source_fields',
  'baseline_anchor',
  'mixed_anchor',
  'anchor_detail',
  'calculation_status',
  'is_eba_declared',
  'is_additive',
  'duplicate_of',
  'severity_warning',
  'warnings',
  'limitations',
  'traceability_hash',
] as const;

export const SUMMARY_HEADERS = [
  'run_id',
  'scenario_id',
  'scenario_component',
  'scenario_variant',
  'period',
  'indicator',
  'value_type',
  'bank_category',
  'bank_count',
  'bank_ids_hash',
  'aggregation_method',
  'value',
  'unit',
  'currency',
  'n_calculated',
  'n_partial',
  'n_unavailable',
  'n_not_applicable',
  'n_validation_error',
  'is_additive',
  'warnings',
  'traceability_hash',
] as const;

export const LOG_HEADERS = [
  'result_id',
  'run_id',
  'module',
  'formula_id',
  'entity_level',
  'entity_id',
  'scenario_id',
  'period',
  'indicator',
  'value_type',
  'source_dataset',
  'source_fields',
  'baseline_value',
  'stressed_value',
  'absolute_change',
  'output_value',
  'unit',
  'currency',
  'calculation_status',
  'traceability_hash',
] as const;

export const VALIDATION_HEADERS = [
  'check_id',
  'formula_id',
  'scope',
  'result',
  'n_rows',
  'n_fail',
  'observed_max_abs_error',
  'tolerance',
  'detail',
] as const;

export interface StressTestingFixture {
  dir: string;
  cleanup: () => Promise<void>;
}

function hash(text: string): string {
  return createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex').toUpperCase();
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(
  headers: readonly string[],
  rows: Array<Record<string, string>>,
): string {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((header) => csvCell(row[header] ?? '')).join(','));
  }
  return `${lines.join('\n')}\n`;
}

const RESULT_DEFAULTS: Record<string, string> = {
  run_id: RUN_ID_M10,
  entity_level: 'bank',
  bank_id: '',
  entity_name: '',
  bank_category: 'conventional',
  country_iso2: 'BE',
  scenario_id: 'BASE_2024',
  scenario_component: 'observed',
  scenario_variant: 'none',
  period: '2024',
  horizon: '2024',
  indicator: 'cet1_ratio',
  value_type: 'level',
  baseline_value: '0.12',
  stressed_value: '0.12',
  absolute_change: '0',
  relative_change: '0',
  unit: 'pp',
  currency: 'EUR',
  formula_id: 'F-13',
  source_dataset: 'TRA_OTH',
  source_fields: 'field1|field2',
  baseline_anchor: 'reported',
  mixed_anchor: 'False',
  anchor_detail: '',
  calculation_status: 'CALCULATED',
  is_eba_declared: 'False',
  is_additive: 'False',
  duplicate_of: '',
  severity_warning: 'False',
  warnings: '',
  limitations: '',
  traceability_hash: '',
};

function resultRow(resultId: string, overrides: Record<string, string>): Record<string, string> {
  return {
    ...RESULT_DEFAULTS,
    result_id: resultId,
    traceability_hash: hash(resultId),
    ...overrides,
  };
}

function baseResults(): Array<Record<string, string>> {
  return [
    resultRow('F-13|B1|BASE_2024|2024|cet1_ratio', {
      entity_id: 'B1',
      bank_id: 'B1',
      entity_name: 'Bank One',
      formula_id: 'F-13',
    }),
    resultRow('F-16|B1|BASE_2024|2024|cet1_ratio', {
      entity_id: 'B1',
      bank_id: 'B1',
      entity_name: 'Bank One',
      formula_id: 'F-16',
      duplicate_of: 'F-13',
    }),
    resultRow('F-01|B1|S1_RECESSION|2025|cet1_ratio', {
      entity_id: 'B1',
      bank_id: 'B1',
      entity_name: 'Bank One',
      scenario_id: 'S1_RECESSION',
      period: '2025',
      horizon: '2025→2027',
      formula_id: 'F-01',
      baseline_value: '0.12',
      stressed_value: '0.09',
      absolute_change: '-0.03',
      relative_change: '-0.25',
      calculation_status: 'PARTIAL',
    }),
    resultRow('F-01|B2|BASE_2024|2024|cet1_ratio', {
      entity_id: 'B2',
      bank_id: 'B2',
      entity_name: 'Bank Two Islamic',
      bank_category: 'islamic',
      country_iso2: 'SA',
      currency: 'SAR',
      formula_id: 'F-01',
      baseline_value: '',
      stressed_value: '',
      absolute_change: '',
      relative_change: '',
      calculation_status: 'UNAVAILABLE',
    }),
    resultRow('F-50|DE|EBA_ADVERSE|2025|macro_exposure_gdp_real', {
      entity_level: 'country',
      entity_id: 'DE',
      bank_id: '',
      entity_name: 'Germany',
      bank_category: 'macro',
      country_iso2: 'DE',
      scenario_id: 'EBA_ADVERSE',
      scenario_component: 'eba_declared',
      period: '2025',
      horizon: '2025→2027',
      indicator: 'macro_exposure_gdp_real',
      value_type: 'shock',
      baseline_value: '0',
      stressed_value: '-0.02',
      absolute_change: '-0.02',
      relative_change: '',
      unit: 'decimal',
      currency: 'NA',
      formula_id: 'F-50',
      is_eba_declared: 'True',
    }),
    resultRow('F-01|B1|BASE_2024|2024|leverage_ratio', {
      entity_id: 'B1',
      bank_id: 'B1',
      entity_name: 'Bank One',
      indicator: 'leverage_ratio',
      unit: 'decimal',
      formula_id: 'F-01',
      baseline_value: '',
      stressed_value: '',
      absolute_change: '',
      relative_change: '',
      calculation_status: 'NOT_APPLICABLE',
    }),
    resultRow('F-01|B2|S1_RECESSION|2025|cet1_ratio', {
      entity_id: 'B2',
      bank_id: 'B2',
      entity_name: 'Bank Two Islamic',
      bank_category: 'islamic',
      country_iso2: 'SA',
      currency: 'SAR',
      scenario_id: 'S1_RECESSION',
      period: '2025',
      horizon: '2025→2027',
      formula_id: 'F-01',
      baseline_value: '0.1',
      stressed_value: '0.08',
      absolute_change: '-0.02',
      relative_change: '-0.2',
      calculation_status: 'PARTIAL',
    }),
    resultRow('F-13|B1|S1_RECESSION|2025|cet1_ratio', {
      entity_id: 'B1',
      bank_id: 'B1',
      entity_name: 'Bank One',
      scenario_id: 'S1_RECESSION',
      period: '2025',
      horizon: '2025→2027',
      formula_id: 'F-13',
      baseline_value: '0.12',
      stressed_value: '0.09',
      absolute_change: '-0.03',
      relative_change: '-0.25',
    }),
    resultRow('F-01|B2|BASE_2024|2024|leverage_ratio', {
      entity_id: 'B2',
      bank_id: 'B2',
      entity_name: 'Bank Two Islamic',
      bank_category: 'islamic',
      country_iso2: 'SA',
      currency: 'SAR',
      indicator: 'leverage_ratio',
      unit: 'decimal',
      formula_id: 'F-01',
      baseline_value: '0.05',
      stressed_value: '0.04',
      absolute_change: '-0.01',
      relative_change: '-0.2',
    }),
  ];
}

function baseAggregates(): Array<Record<string, string>> {
  const row = (method: string): Record<string, string> => ({
    run_id: RUN_ID_M10,
    scenario_id: 'BASE_2024',
    scenario_component: 'observed',
    scenario_variant: 'none',
    period: '2024',
    indicator: 'cet1_ratio',
    value_type: 'level',
    bank_category: 'conventional',
    bank_count: '1',
    bank_ids_hash: 'BANKHASH',
    aggregation_method: method,
    value: '0.12',
    unit: 'pp',
    currency: 'EUR',
    n_calculated: '1',
    n_partial: '0',
    n_unavailable: '0',
    n_not_applicable: '0',
    n_validation_error: '0',
    is_additive: 'False',
    warnings: '',
    traceability_hash: 'AGGTRACE',
  });
  return [row('median'), row('p90')];
}

function baseLog(results: Array<Record<string, string>>): Array<Record<string, string>> {
  return results.map((result) => ({
    result_id: result.result_id,
    run_id: result.run_id,
    module: 'm6',
    formula_id: result.formula_id,
    entity_level: result.entity_level,
    entity_id: result.entity_id,
    scenario_id: result.scenario_id,
    period: result.period,
    indicator: result.indicator,
    value_type: result.value_type,
    source_dataset: result.source_dataset,
    source_fields: result.source_fields,
    baseline_value: result.baseline_value,
    stressed_value: result.stressed_value,
    absolute_change: result.absolute_change,
    output_value: result.stressed_value || result.baseline_value,
    unit: result.unit,
    currency: result.currency,
    calculation_status: result.calculation_status,
    traceability_hash: result.traceability_hash,
  }));
}

function baseM10Validation(): Array<Record<string, string>> {
  return [
    {
      check_id: 'M10_CONTRACT',
      formula_id: 'M10',
      scope: 'contract',
      result: 'PASS',
      n_rows: '9',
      n_fail: '0',
      observed_max_abs_error: '',
      tolerance: 'contract',
      detail: '9 positions ; result_id unique.',
    },
    {
      check_id: 'M10_F53_ABSENT',
      formula_id: 'M10',
      scope: 'scope',
      result: 'PASS',
      n_rows: '9',
      n_fail: '0',
      observed_max_abs_error: '',
      tolerance: 'contract',
      detail: 'F-53 reste un contrôle de validation M3 ; aucune ligne de résultat.',
    },
  ];
}

function baseM11Validation(): Array<Record<string, string>> {
  return [
    {
      check_id: 'M11_FINAL',
      formula_id: 'M11',
      scope: 'final',
      result: 'PASS',
      n_rows: '9',
      n_fail: '0',
      observed_max_abs_error: '',
      tolerance: 'contract',
      detail: 'Gate final PASS.',
    },
    {
      check_id: 'F53_S6_CENTRAL_STAGE3_SHARE_TOTAL',
      formula_id: 'F-53',
      scope: 'S6 central vs T06 adverse',
      result: 'PASS',
      n_rows: '1',
      n_fail: '0',
      observed_max_abs_error: '1.3877787807814457e-17',
      tolerance: '1e-06',
      detail: 'stage3_share_total en unité canonique ; clés manquantes: 0.',
    },
    {
      check_id: 'M11_F53_VERDICTS',
      formula_id: 'M11',
      scope: 'scenario',
      result: 'PASS',
      n_rows: '1',
      n_fail: '0',
      observed_max_abs_error: '',
      tolerance: '1e-06',
      detail: '1 contrôle F-53 consommé depuis M3 ; 1/1 PASS.',
    },
  ];
}

const STATUS_COUNTS = {
  CALCULATED: 5,
  PARTIAL: 2,
  UNAVAILABLE: 1,
  NOT_APPLICABLE: 1,
};

const SUMMARY_METHOD_COUNTS = { median: 1, p90: 1 };

async function writeJson(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function readJson(path: string): Promise<Record<string, any>> {
  return JSON.parse(await readFile(path, 'utf8')) as Record<string, any>;
}

function m10ManifestText(outputs: Record<string, string>): string {
  return `${JSON.stringify(
    {
      module: 'M10',
      engine_version: '0.10.0',
      status: 'OK',
      run_id: RUN_ID_M10,
      generated_at: '2026-12-01T13:59:57+00:00',
      operator: 'AlphaRoom',
      position_count: 9,
      summary_count: 2,
      summary_group_count: 1,
      calculation_log_count: 9,
      status_counts: STATUS_COUNTS,
      summary_method_counts: SUMMARY_METHOD_COUNTS,
      summary_category_counts: { conventional: 2 },
      n_summary_sum: 0,
      n_summary_median: 1,
      n_summary_p90: 1,
      n_islamic_aggregates: 0,
      validation_check_count: 2,
      validation_fail_count: 0,
      n_validation_error: 0,
      module_counts: { m6: 9 },
      upstream_run_ids: { m2: 'm2-fixture' },
      input_hashes: {},
      outputs,
    },
    null,
    2,
  )}\n`;
}

function m11ManifestText(
  m10ManifestHash: string,
  validationHash: string,
): string {
  return `${JSON.stringify(
    {
      module: 'M11',
      engine_version: '0.11.0',
      status: 'OK',
      run_id: RUN_ID_M11,
      generated_at: '2026-12-01T15:51:15+00:00',
      operator: 'AlphaRoom',
      stage3_complete: true,
      exit_code: 0,
      validation_check_count: 3,
      validation_counts: { PASS: 3, FAIL: 0, WARN: 0, SKIPPED: 0 },
      validation_fail_count: 0,
      validation_skipped_count: 0,
      n_validation_error: 0,
      f53_check_count: 1,
      status_counts: STATUS_COUNTS,
      summary_method_counts: SUMMARY_METHOD_COUNTS,
      input_hashes: { 'm10/run_manifest.json': m10ManifestHash },
      spec_hashes: {},
      outputs: { 'validation_report.csv': validationHash },
      upstream_run_ids: { m2: 'm2-fixture' },
      warning_code_counts: {},
      blockers: [],
      warnings: [],
    },
    null,
    2,
  )}\n`;
}

async function writeBaseFixture(dir: string): Promise<void> {
  const results = baseResults();
  const aggregates = baseAggregates();
  const log = baseLog(results);
  const m10Validation = baseM10Validation();
  const m11Validation = baseM11Validation();

  const resultsText = toCsv(RESULT_HEADERS, results);
  const summaryText = toCsv(SUMMARY_HEADERS, aggregates);
  const logText = toCsv(LOG_HEADERS, log);
  const m10ValidationText = toCsv(VALIDATION_HEADERS, m10Validation);
  const m11ValidationText = toCsv(VALIDATION_HEADERS, m11Validation);

  await writeFile(join(dir, 'm10', 'bank_stress_results.csv'), resultsText, 'utf8');
  await writeFile(join(dir, 'm10', 'scenario_impact_summary.csv'), summaryText, 'utf8');
  await writeFile(join(dir, 'm10', 'calculation_log.csv'), logText, 'utf8');
  await writeFile(join(dir, 'm10', 'm10_validation.csv'), m10ValidationText, 'utf8');
  await writeFile(join(dir, 'm11', 'validation_report.csv'), m11ValidationText, 'utf8');

  const m10Text = m10ManifestText({
    'bank_stress_results.csv': hash(resultsText),
    'scenario_impact_summary.csv': hash(summaryText),
    'calculation_log.csv': hash(logText),
    'm10_validation.csv': hash(m10ValidationText),
  });
  await writeFile(join(dir, 'm10', 'run_manifest.json'), m10Text, 'utf8');

  const m11Text = m11ManifestText(hash(m10Text), hash(m11ValidationText));
  await writeFile(join(dir, 'm11', 'run_manifest.json'), m11Text, 'utf8');
}

export async function createStressTestingFixture(): Promise<StressTestingFixture> {
  const dir = await mkdtemp(join(tmpdir(), 'alpharoom-stress-testing-'));
  await mkdir(join(dir, 'm10'), { recursive: true });
  await mkdir(join(dir, 'm11'), { recursive: true });
  await writeBaseFixture(dir);
  return {
    dir,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

/** Réécrit un CSV M10 et met à jour les hashes des deux manifestes. */
export async function rewriteM10File(
  dir: string,
  filename: string,
  content: string,
): Promise<void> {
  await writeFile(join(dir, 'm10', filename), content, 'utf8');
  const manifestPath = join(dir, 'm10', 'run_manifest.json');
  const manifest = await readJson(manifestPath);
  manifest.outputs[filename] = hash(content);
  const m10Text = `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(manifestPath, m10Text, 'utf8');

  const m11Path = join(dir, 'm11', 'run_manifest.json');
  const m11 = await readJson(m11Path);
  m11.input_hashes['m10/run_manifest.json'] = hash(m10Text);
  await writeFile(m11Path, `${JSON.stringify(m11, null, 2)}\n`, 'utf8');
}

/** Modifie le manifeste M10 puis recale le hash attendu par M11. */
export async function updateM10Manifest(
  dir: string,
  mutate: (manifest: Record<string, any>) => void,
): Promise<void> {
  const manifestPath = join(dir, 'm10', 'run_manifest.json');
  const manifest = await readJson(manifestPath);
  mutate(manifest);
  const m10Text = `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(manifestPath, m10Text, 'utf8');

  const m11Path = join(dir, 'm11', 'run_manifest.json');
  const m11 = await readJson(m11Path);
  m11.input_hashes['m10/run_manifest.json'] = hash(m10Text);
  await writeFile(m11Path, `${JSON.stringify(m11, null, 2)}\n`, 'utf8');
}

/** Modifie le manifeste M11 (sans recaler de hash externe). */
export async function updateM11Manifest(
  dir: string,
  mutate: (manifest: Record<string, any>) => void,
): Promise<void> {
  const path = join(dir, 'm11', 'run_manifest.json');
  const manifest = await readJson(path);
  mutate(manifest);
  await writeJson(path, manifest);
}

export async function readRows(
  dir: string,
  relativePath: string,
): Promise<{ headers: string[]; rows: Array<Record<string, string>> }> {
  const text = await readFile(join(dir, relativePath), 'utf8');
  return parseCsv(text);
}
