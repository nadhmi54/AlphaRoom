import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseCsv } from './stress-testing-csv.js';
import {
  ALLOWED_FILES,
  type AllowedFileKey,
  STRESS_TESTING_DATA_DIR_ENV,
  STRESS_TESTING_VERIFY_HASHES_ENV,
  defaultDataDirCandidates,
  parseVerifyHashes,
  resolveAllowedFile,
} from './stress-testing-config.js';
import { dataCorrupted, dataUnavailable, integrityFailed } from './stress-testing.errors.js';
import type {
  BankSummary,
  CalculationLogEntry,
  LoadedFileInfo,
  M10ManifestView,
  M11ManifestView,
  ScenarioSummary,
  StressAggregate,
  StressResult,
  StressTestingDataset,
  StressTestingMetadata,
  StressTestingOverview,
  StressTestingValidation,
  ValidationCheck,
} from './types/stress-testing.types.js';

type JsonObject = Record<string, unknown>;

interface RawFile {
  key: AllowedFileKey;
  relativePath: string;
  buffer: Buffer;
  bytes: number;
  sha256: string;
}

const MAX_FILE_BYTES = 64 * 1024 * 1024;

const RESULT_HEADERS = [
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

const SUMMARY_HEADERS = [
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

const LOG_HEADERS = [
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

const VALIDATION_HEADERS = [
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

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const INTEGER_PATTERN = /^[+-]?\d+$/;

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex').toUpperCase();
}

function decodeUtf8(buffer: Buffer, file: string): string {
  const text = buffer.toString('utf8');
  if (text.includes('\uFFFD')) throw dataCorrupted(file, 'Encodage UTF-8 invalide.');
  return text;
}

function jsonObject(value: unknown, file: string, field: string): JsonObject {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw dataCorrupted(file, `${field} doit être un objet JSON.`);
  }
  return value as JsonObject;
}

function parseJsonObject(buffer: Buffer, file: string): JsonObject {
  const text = decodeUtf8(buffer, file).replace(/^\uFEFF/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw dataCorrupted(file, 'JSON invalide.');
  }
  return jsonObject(parsed, file, 'racine');
}

function requiredString(source: JsonObject, key: string, file: string): string {
  const value = source[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw dataCorrupted(file, `Champ texte manquant ou vide : ${key}.`);
  }
  return value;
}

function requiredNumber(source: JsonObject, key: string, file: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw dataCorrupted(file, `Champ numérique manquant ou invalide : ${key}.`);
  }
  return value;
}

function requiredBoolean(source: JsonObject, key: string, file: string): boolean {
  const value = source[key];
  if (typeof value !== 'boolean') {
    throw dataCorrupted(file, `Champ booléen manquant ou invalide : ${key}.`);
  }
  return value;
}

function stringMap(source: JsonObject, key: string, file: string): Record<string, string> {
  const value = source[key];
  const object = jsonObject(value, file, key);
  const out: Record<string, string> = {};
  for (const [entryKey, entryValue] of Object.entries(object)) {
    if (typeof entryValue !== 'string') {
      throw dataCorrupted(file, `${key}.${entryKey} doit être une chaîne.`);
    }
    out[entryKey] = entryValue;
  }
  return out;
}

function numberMap(source: JsonObject, key: string, file: string): Record<string, number> {
  const value = source[key];
  const object = jsonObject(value, file, key);
  const out: Record<string, number> = {};
  for (const [entryKey, entryValue] of Object.entries(object)) {
    if (typeof entryValue !== 'number' || !Number.isFinite(entryValue)) {
      throw dataCorrupted(file, `${key}.${entryKey} doit être un nombre.`);
    }
    out[entryKey] = entryValue;
  }
  return out;
}

function assertHeaders(actual: readonly string[], expected: readonly string[], file: string): void {
  const exact =
    actual.length === expected.length && expected.every((header, index) => actual[index] === header);
  if (!exact) {
    throw dataCorrupted(file, `En-têtes inattendus (${actual.length} colonne(s)).`);
  }
}

function cell(row: Record<string, string>, key: string, file: string): string {
  const value = row[key];
  if (typeof value !== 'string') {
    throw dataCorrupted(file, `Colonne manquante : ${key}.`);
  }
  return value;
}

function requiredCell(row: Record<string, string>, key: string, file: string): string {
  const value = cell(row, key, file);
  if (value.length === 0) throw dataCorrupted(file, `Valeur vide interdite : ${key}.`);
  return value;
}

function nullableStringCell(row: Record<string, string>, key: string, file: string): string | null {
  const value = cell(row, key, file);
  return value === '' ? null : value;
}

function integerCell(row: Record<string, string>, key: string, file: string): number {
  const raw = requiredCell(row, key, file).trim();
  if (!INTEGER_PATTERN.test(raw)) throw dataCorrupted(file, `Entier invalide : ${key}.`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) throw dataCorrupted(file, `Entier hors limites : ${key}.`);
  return value;
}

function nullableNumberCell(row: Record<string, string>, key: string, file: string): number | null {
  const raw = cell(row, key, file).trim();
  if (raw === '') return null;
  if (!NUMBER_PATTERN.test(raw)) throw dataCorrupted(file, `Nombre invalide : ${key}.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw dataCorrupted(file, `Nombre non fini : ${key}.`);
  return value;
}

function booleanCell(row: Record<string, string>, key: string, file: string): boolean {
  const raw = requiredCell(row, key, file).trim().toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw dataCorrupted(file, `Booléen invalide : ${key}.`);
}

function parseResult(row: Record<string, string>, index: number): StressResult {
  const file = `${ALLOWED_FILES.m10Results} ligne ${index + 2}`;
  const duplicateOf = nullableStringCell(row, 'duplicate_of', file);
  return {
    resultId: requiredCell(row, 'result_id', file),
    runId: requiredCell(row, 'run_id', file),
    entityLevel: requiredCell(row, 'entity_level', file),
    entityId: requiredCell(row, 'entity_id', file),
    bankId: cell(row, 'bank_id', file),
    entityName: requiredCell(row, 'entity_name', file),
    bankCategory: requiredCell(row, 'bank_category', file),
    countryIso2: cell(row, 'country_iso2', file),
    scenarioId: requiredCell(row, 'scenario_id', file),
    scenarioComponent: requiredCell(row, 'scenario_component', file),
    scenarioVariant: requiredCell(row, 'scenario_variant', file),
    period: requiredCell(row, 'period', file),
    horizon: requiredCell(row, 'horizon', file),
    indicator: requiredCell(row, 'indicator', file),
    valueType: requiredCell(row, 'value_type', file),
    baselineValue: nullableNumberCell(row, 'baseline_value', file),
    stressedValue: nullableNumberCell(row, 'stressed_value', file),
    absoluteChange: nullableNumberCell(row, 'absolute_change', file),
    relativeChange: nullableNumberCell(row, 'relative_change', file),
    unit: requiredCell(row, 'unit', file),
    currency: requiredCell(row, 'currency', file),
    formulaId: requiredCell(row, 'formula_id', file),
    sourceDataset: cell(row, 'source_dataset', file),
    sourceFields: cell(row, 'source_fields', file),
    baselineAnchor: cell(row, 'baseline_anchor', file),
    mixedAnchor: cell(row, 'mixed_anchor', file),
    anchorDetail: cell(row, 'anchor_detail', file),
    calculationStatus: requiredCell(row, 'calculation_status', file),
    isEbaDeclared: booleanCell(row, 'is_eba_declared', file),
    isAdditive: booleanCell(row, 'is_additive', file),
    duplicateOf,
    severityWarning: booleanCell(row, 'severity_warning', file),
    warnings: cell(row, 'warnings', file),
    limitations: cell(row, 'limitations', file),
    traceabilityHash: requiredCell(row, 'traceability_hash', file),
    isAlias: duplicateOf !== null,
  };
}

function parseAggregate(row: Record<string, string>, index: number): StressAggregate {
  const file = `${ALLOWED_FILES.m10Summary} ligne ${index + 2}`;
  return {
    runId: requiredCell(row, 'run_id', file),
    scenarioId: requiredCell(row, 'scenario_id', file),
    scenarioComponent: requiredCell(row, 'scenario_component', file),
    scenarioVariant: requiredCell(row, 'scenario_variant', file),
    period: requiredCell(row, 'period', file),
    indicator: requiredCell(row, 'indicator', file),
    valueType: requiredCell(row, 'value_type', file),
    bankCategory: requiredCell(row, 'bank_category', file),
    bankCount: integerCell(row, 'bank_count', file),
    bankIdsHash: requiredCell(row, 'bank_ids_hash', file),
    aggregationMethod: requiredCell(row, 'aggregation_method', file),
    value: nullableNumberCell(row, 'value', file),
    unit: requiredCell(row, 'unit', file),
    currency: requiredCell(row, 'currency', file),
    nCalculated: integerCell(row, 'n_calculated', file),
    nPartial: integerCell(row, 'n_partial', file),
    nUnavailable: integerCell(row, 'n_unavailable', file),
    nNotApplicable: integerCell(row, 'n_not_applicable', file),
    nValidationError: integerCell(row, 'n_validation_error', file),
    isAdditive: booleanCell(row, 'is_additive', file),
    warnings: cell(row, 'warnings', file),
    traceabilityHash: requiredCell(row, 'traceability_hash', file),
  };
}

function parseLog(row: Record<string, string>, index: number): CalculationLogEntry {
  const file = `${ALLOWED_FILES.m10Log} ligne ${index + 2}`;
  return {
    resultId: requiredCell(row, 'result_id', file),
    runId: requiredCell(row, 'run_id', file),
    module: requiredCell(row, 'module', file),
    formulaId: requiredCell(row, 'formula_id', file),
    entityLevel: requiredCell(row, 'entity_level', file),
    entityId: requiredCell(row, 'entity_id', file),
    scenarioId: requiredCell(row, 'scenario_id', file),
    period: requiredCell(row, 'period', file),
    indicator: requiredCell(row, 'indicator', file),
    valueType: requiredCell(row, 'value_type', file),
    sourceDataset: cell(row, 'source_dataset', file),
    sourceFields: cell(row, 'source_fields', file),
    baselineValue: nullableNumberCell(row, 'baseline_value', file),
    stressedValue: nullableNumberCell(row, 'stressed_value', file),
    absoluteChange: nullableNumberCell(row, 'absolute_change', file),
    outputValue: nullableNumberCell(row, 'output_value', file),
    unit: requiredCell(row, 'unit', file),
    currency: requiredCell(row, 'currency', file),
    calculationStatus: requiredCell(row, 'calculation_status', file),
    traceabilityHash: requiredCell(row, 'traceability_hash', file),
  };
}

function parseValidation(
  row: Record<string, string>,
  index: number,
  file: string,
  kind: ValidationCheck['kind'],
): ValidationCheck {
  const label = `${file} ligne ${index + 2}`;
  return {
    checkId: requiredCell(row, 'check_id', label),
    formulaId: requiredCell(row, 'formula_id', label),
    scope: requiredCell(row, 'scope', label),
    result: requiredCell(row, 'result', label),
    nRows: integerCell(row, 'n_rows', label),
    nFail: integerCell(row, 'n_fail', label),
    observedMaxAbsError: nullableStringCell(row, 'observed_max_abs_error', label),
    tolerance: requiredCell(row, 'tolerance', label),
    detail: requiredCell(row, 'detail', label),
    kind,
  };
}

function buildM10View(raw: JsonObject): M10ManifestView {
  const file = ALLOWED_FILES.m10Manifest;
  return {
    module: requiredString(raw, 'module', file),
    engineVersion: requiredString(raw, 'engine_version', file),
    status: requiredString(raw, 'status', file),
    runId: requiredString(raw, 'run_id', file),
    generatedAt: requiredString(raw, 'generated_at', file),
    operator: requiredString(raw, 'operator', file),
    positionCount: requiredNumber(raw, 'position_count', file),
    summaryCount: requiredNumber(raw, 'summary_count', file),
    summaryGroupCount: requiredNumber(raw, 'summary_group_count', file),
    calculationLogCount: requiredNumber(raw, 'calculation_log_count', file),
    statusCounts: numberMap(raw, 'status_counts', file),
    summaryMethodCounts: numberMap(raw, 'summary_method_counts', file),
    summaryCategoryCounts: numberMap(raw, 'summary_category_counts', file),
    nSummarySum: requiredNumber(raw, 'n_summary_sum', file),
    nSummaryMedian: requiredNumber(raw, 'n_summary_median', file),
    nSummaryP90: requiredNumber(raw, 'n_summary_p90', file),
    nIslamicAggregates: requiredNumber(raw, 'n_islamic_aggregates', file),
    validationCheckCount: requiredNumber(raw, 'validation_check_count', file),
    validationFailCount: requiredNumber(raw, 'validation_fail_count', file),
    nValidationError: requiredNumber(raw, 'n_validation_error', file),
    outputs: stringMap(raw, 'outputs', file),
    moduleCounts: numberMap(raw, 'module_counts', file),
    upstreamRunIds: stringMap(raw, 'upstream_run_ids', file),
  };
}

function buildM11View(raw: JsonObject): M11ManifestView {
  const file = ALLOWED_FILES.m11Manifest;
  return {
    module: requiredString(raw, 'module', file),
    engineVersion: requiredString(raw, 'engine_version', file),
    status: requiredString(raw, 'status', file),
    runId: requiredString(raw, 'run_id', file),
    generatedAt: requiredString(raw, 'generated_at', file),
    operator: requiredString(raw, 'operator', file),
    stage3Complete: requiredBoolean(raw, 'stage3_complete', file),
    exitCode: requiredNumber(raw, 'exit_code', file),
    validationCheckCount: requiredNumber(raw, 'validation_check_count', file),
    validationCounts: numberMap(raw, 'validation_counts', file),
    validationFailCount: requiredNumber(raw, 'validation_fail_count', file),
    validationSkippedCount: requiredNumber(raw, 'validation_skipped_count', file),
    nValidationError: requiredNumber(raw, 'n_validation_error', file),
    f53CheckCount: requiredNumber(raw, 'f53_check_count', file),
    statusCounts: numberMap(raw, 'status_counts', file),
    summaryMethodCounts: numberMap(raw, 'summary_method_counts', file),
    inputHashes: stringMap(raw, 'input_hashes', file),
    specHashes: stringMap(raw, 'spec_hashes', file),
    outputs: stringMap(raw, 'outputs', file),
    upstreamRunIds: stringMap(raw, 'upstream_run_ids', file),
    warningCodeCounts: numberMap(raw, 'warning_code_counts', file),
  };
}

function countBy<T>(items: readonly T[], key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const value = key(item);
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

function sortedRecord(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b, 'en')));
}

function uniqueSorted(values: Iterable<string>, compare?: (a: string, b: string) => number): string[] {
  return [...new Set(values)].sort(compare ?? ((a, b) => a.localeCompare(b, 'en')));
}

function periodCompare(a: string, b: string): number {
  return Number(a) - Number(b) || a.localeCompare(b, 'en');
}

function summaryGroupKey(aggregate: StressAggregate): string {
  return [
    aggregate.scenarioId,
    aggregate.scenarioComponent,
    aggregate.scenarioVariant,
    aggregate.period,
    aggregate.indicator,
    aggregate.valueType,
    aggregate.bankCategory,
    aggregate.currency,
    aggregate.unit,
  ].join('|');
}

function resultBusinessKey(result: StressResult): string {
  return [result.entityId, result.scenarioId, result.period, result.indicator].join('|');
}

function numericMap(source: Record<string, unknown>, label: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw integrityFailed(`${label} : valeur non numérique pour ${key}.`);
    }
    out[key] = value;
  }
  return out;
}

function assertCountMap(
  actual: Record<string, number>,
  expected: Record<string, number>,
  label: string,
): void {
  const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
  for (const key of keys) {
    if ((actual[key] ?? 0) !== (expected[key] ?? 0)) {
      throw integrityFailed(
        `${label} : écart pour ${key} (données ${actual[key] ?? 0}, manifeste ${expected[key] ?? 0}).`,
      );
    }
  }
}

function assertUniqueResultIds(results: readonly StressResult[]): void {
  const seen = new Set<string>();
  for (const result of results) {
    if (seen.has(result.resultId)) throw integrityFailed(`result_id dupliqué : ${result.resultId}.`);
    seen.add(result.resultId);
  }
}

function assertRunIdConsistency(
  results: readonly StressResult[],
  aggregates: readonly StressAggregate[],
  log: readonly CalculationLogEntry[],
  runId: string,
): void {
  for (const item of [...results, ...aggregates, ...log]) {
    if (item.runId !== runId) {
      throw integrityFailed(`run_id incohérent : ${item.runId} au lieu de ${runId}.`);
    }
  }
}

function assertNoF53ResultRows(results: readonly StressResult[], log: readonly CalculationLogEntry[]): void {
  const resultRows = results.filter((result) => result.formulaId === 'F-53').length;
  const logRows = log.filter((entry) => entry.formulaId === 'F-53').length;
  if (resultRows !== 0 || logRows !== 0) {
    throw integrityFailed(
      `F-53 doit rester un contrôle de validation (${resultRows} ligne(s) de résultat, ${logRows} ligne(s) de journal).`,
    );
  }
}

function assertAliases(results: readonly StressResult[]): void {
  const f13ByKey = new Map<string, StressResult>();
  for (const result of results) {
    if (result.formulaId === 'F-13') f13ByKey.set(resultBusinessKey(result), result);
  }

  for (const result of results) {
    if (result.formulaId === 'F-16' && result.duplicateOf !== 'F-13') {
      throw integrityFailed(`Alias F-16 sans duplicate_of = F-13 : ${result.resultId}.`);
    }
    if (result.duplicateOf !== null && result.formulaId !== 'F-16') {
      throw integrityFailed(`duplicate_of inattendu pour ${result.formulaId} : ${result.resultId}.`);
    }
    if (result.formulaId !== 'F-16') continue;

    const source = f13ByKey.get(resultBusinessKey(result));
    if (!source) {
      throw integrityFailed(`Alias F-16 sans ligne F-13 correspondante : ${result.resultId}.`);
    }
    const same =
      result.baselineValue === source.baselineValue &&
      result.stressedValue === source.stressedValue &&
      result.absoluteChange === source.absoluteChange &&
      result.relativeChange === source.relativeChange &&
      result.unit === source.unit &&
      result.currency === source.currency &&
      result.calculationStatus === source.calculationStatus;
    if (!same) {
      throw integrityFailed(`Alias F-16 divergent de sa ligne F-13 : ${result.resultId}.`);
    }
  }
}

function assertLogConsistency(
  results: readonly StressResult[],
  log: readonly CalculationLogEntry[],
): void {
  const byId = new Map(results.map((result) => [result.resultId, result]));
  const logIds = new Set<string>();

  for (const entry of log) {
    if (logIds.has(entry.resultId)) throw integrityFailed(`result_id dupliqué dans le journal : ${entry.resultId}.`);
    logIds.add(entry.resultId);
    const result = byId.get(entry.resultId);
    if (!result) throw integrityFailed(`Ligne de journal sans résultat : ${entry.resultId}.`);

    const same =
      entry.runId === result.runId &&
      entry.formulaId === result.formulaId &&
      entry.entityLevel === result.entityLevel &&
      entry.entityId === result.entityId &&
      entry.scenarioId === result.scenarioId &&
      entry.period === result.period &&
      entry.indicator === result.indicator &&
      entry.valueType === result.valueType &&
      entry.sourceDataset === result.sourceDataset &&
      entry.sourceFields === result.sourceFields &&
      entry.baselineValue === result.baselineValue &&
      entry.stressedValue === result.stressedValue &&
      entry.absoluteChange === result.absoluteChange &&
      entry.unit === result.unit &&
      entry.currency === result.currency &&
      entry.calculationStatus === result.calculationStatus &&
      entry.traceabilityHash === result.traceabilityHash;
    if (!same) throw integrityFailed(`Journal divergent pour ${entry.resultId}.`);
  }

  if (logIds.size !== byId.size) {
    throw integrityFailed(
      `Le journal ne couvre pas tous les résultats (${logIds.size} / ${byId.size}).`,
    );
  }
}

function assertCurrencyAndUnitSafeguards(
  results: readonly StressResult[],
  aggregates: readonly StressAggregate[],
): void {
  for (const item of [...results, ...aggregates]) {
    if (!item.currency || /[/,;+]/.test(item.currency)) {
      throw integrityFailed(`Devise ambiguë ou absente : ${item.currency || '(vide)'}.`);
    }
    if (!item.unit) throw integrityFailed('Unité absente.');
  }
}

function validateDataset(input: {
  results: StressResult[];
  aggregates: StressAggregate[];
  log: CalculationLogEntry[];
  m10Checks: ValidationCheck[];
  m11Checks: ValidationCheck[];
  f53Verdicts: ValidationCheck[];
  m10: M10ManifestView;
  m11: M11ManifestView;
}): void {
  const { results, aggregates, log, m10Checks, m11Checks, f53Verdicts, m10, m11 } = input;

  assertUniqueResultIds(results);
  if (results.length !== m10.positionCount) {
    throw integrityFailed(`position_count incohérent (${results.length} / ${m10.positionCount}).`);
  }
  if (aggregates.length !== m10.summaryCount) {
    throw integrityFailed(`summary_count incohérent (${aggregates.length} / ${m10.summaryCount}).`);
  }
  if (log.length !== m10.calculationLogCount) {
    throw integrityFailed(
      `calculation_log_count incohérent (${log.length} / ${m10.calculationLogCount}).`,
    );
  }
  if (m10Checks.length !== m10.validationCheckCount) {
    throw integrityFailed(
      `validation_check_count M10 incohérent (${m10Checks.length} / ${m10.validationCheckCount}).`,
    );
  }
  if (m11Checks.length + f53Verdicts.length !== m11.validationCheckCount) {
    throw integrityFailed(
      `validation_check_count M11 incohérent (${m11Checks.length + f53Verdicts.length} / ${m11.validationCheckCount}).`,
    );
  }
  if (f53Verdicts.length !== m11.f53CheckCount) {
    throw integrityFailed(`f53_check_count incohérent (${f53Verdicts.length} / ${m11.f53CheckCount}).`);
  }

  assertRunIdConsistency(results, aggregates, log, m10.runId);

  const statusCounts = sortedRecord(countBy(results, (result) => result.calculationStatus));
  assertCountMap(statusCounts, m10.statusCounts, 'status_counts M10');
  assertCountMap(statusCounts, m11.statusCounts, 'status_counts M11');

  const methodCounts = sortedRecord(countBy(aggregates, (aggregate) => aggregate.aggregationMethod));
  assertCountMap(methodCounts, m10.summaryMethodCounts, 'summary_method_counts M10');
  assertCountMap(methodCounts, m11.summaryMethodCounts, 'summary_method_counts M11');
  assertCountMap(
    sortedRecord(countBy(aggregates, (aggregate) => aggregate.bankCategory)),
    m10.summaryCategoryCounts,
    'summary_category_counts',
  );

  if (m10.nSummarySum !== 0 || (methodCounts.sum ?? 0) !== 0) {
    throw integrityFailed('Les agrégats par somme sont interdits (is_additive = false).');
  }
  if ((methodCounts.median ?? 0) !== m10.nSummaryMedian) {
    throw integrityFailed(`n_summary_median incohérent (${methodCounts.median ?? 0} / ${m10.nSummaryMedian}).`);
  }
  if ((methodCounts.p90 ?? 0) !== m10.nSummaryP90) {
    throw integrityFailed(`n_summary_p90 incohérent (${methodCounts.p90 ?? 0} / ${m10.nSummaryP90}).`);
  }
  if (aggregates.some((aggregate) => !['median', 'p90'].includes(aggregate.aggregationMethod))) {
    throw integrityFailed('Méthode d’agrégation non autorisée (median/p90 uniquement).');
  }

  const groupCount = new Set(aggregates.map(summaryGroupKey)).size;
  if (groupCount !== m10.summaryGroupCount) {
    throw integrityFailed(`summary_group_count incohérent (${groupCount} / ${m10.summaryGroupCount}).`);
  }
  const islamicAggregates = aggregates.filter((aggregate) => aggregate.bankCategory === 'islamic').length;
  if (islamicAggregates !== m10.nIslamicAggregates) {
    throw integrityFailed(
      `n_islamic_aggregates incohérent (${islamicAggregates} / ${m10.nIslamicAggregates}).`,
    );
  }

  if (results.some((result) => result.isAdditive) || aggregates.some((aggregate) => aggregate.isAdditive)) {
    throw integrityFailed('Une ligne additive a été trouvée alors que is_additive doit rester false.');
  }

  const validationErrorCount = results.filter(
    (result) => result.calculationStatus === 'VALIDATION_ERROR',
  ).length;
  if (validationErrorCount !== m10.nValidationError || validationErrorCount !== m11.nValidationError) {
    throw integrityFailed(
      `n_validation_error incohérent (${validationErrorCount} / ${m10.nValidationError} / ${m11.nValidationError}).`,
    );
  }

  const m10FailCount = m10Checks.filter((check) => check.result === 'FAIL').length;
  const m11FailCount = [...m11Checks, ...f53Verdicts].filter((check) => check.result === 'FAIL').length;
  if (m10FailCount !== m10.validationFailCount) {
    throw integrityFailed(
      `validation_fail_count M10 incohérent (${m10FailCount} / ${m10.validationFailCount}).`,
    );
  }
  if (m11FailCount !== m11.validationFailCount) {
    throw integrityFailed(
      `validation_fail_count M11 incohérent (${m11FailCount} / ${m11.validationFailCount}).`,
    );
  }
  const skipped = [...m11Checks, ...f53Verdicts].filter((check) => check.result === 'SKIPPED').length;
  if (skipped !== m11.validationSkippedCount) {
    throw integrityFailed(
      `validation_skipped_count incohérent (${skipped} / ${m11.validationSkippedCount}).`,
    );
  }
  assertCountMap(
    sortedRecord(countBy([...m11Checks, ...f53Verdicts], (check) => check.result)),
    m11.validationCounts,
    'validation_counts M11',
  );

  assertCountMap(
    sortedRecord(countBy(log, (entry) => entry.module)),
    numericMap(m10.moduleCounts, 'module_counts'),
    'module_counts',
  );

  assertNoF53ResultRows(results, log);
  assertAliases(results);
  assertLogConsistency(results, log);
  assertCurrencyAndUnitSafeguards(results, aggregates);
}

function buildBanks(results: readonly StressResult[]): BankSummary[] {
  interface Draft {
    bankId: string;
    bankName: string;
    bankCategory: string;
    countryIso2: string;
    currencies: Set<string>;
    resultCount: number;
    aliasCount: number;
    scenarios: Set<string>;
    indicators: Set<string>;
    periods: Set<string>;
    statusCounts: Record<string, number>;
    isIslamic: boolean;
  }

  const drafts = new Map<string, Draft>();
  for (const result of results) {
    if (result.entityLevel !== 'bank') continue;
    const key = result.bankId || result.entityId;
    let draft = drafts.get(key);
    if (!draft) {
      draft = {
        bankId: key,
        bankName: result.entityName,
        bankCategory: result.bankCategory,
        countryIso2: result.countryIso2,
        currencies: new Set(),
        resultCount: 0,
        aliasCount: 0,
        scenarios: new Set(),
        indicators: new Set(),
        periods: new Set(),
        statusCounts: {},
        isIslamic: result.bankCategory === 'islamic',
      };
      drafts.set(key, draft);
    }
    draft.resultCount += 1;
    if (result.isAlias) draft.aliasCount += 1;
    if (result.currency) draft.currencies.add(result.currency);
    draft.scenarios.add(result.scenarioId);
    draft.indicators.add(result.indicator);
    draft.periods.add(result.period);
    draft.statusCounts[result.calculationStatus] =
      (draft.statusCounts[result.calculationStatus] ?? 0) + 1;
  }

  return [...drafts.values()]
    .map((draft) => ({
      bankId: draft.bankId,
      bankName: draft.bankName,
      bankCategory: draft.bankCategory,
      countryIso2: draft.countryIso2,
      currencies: uniqueSorted(draft.currencies),
      resultCount: draft.resultCount,
      aliasCount: draft.aliasCount,
      scenarioCount: draft.scenarios.size,
      indicatorCount: draft.indicators.size,
      periods: uniqueSorted(draft.periods, periodCompare),
      statusCounts: sortedRecord(draft.statusCounts),
      isIslamic: draft.isIslamic,
    }))
    .sort((a, b) => a.bankName.localeCompare(b.bankName, 'en') || a.bankId.localeCompare(b.bankId, 'en'));
}

function buildScenarios(
  results: readonly StressResult[],
  aggregates: readonly StressAggregate[],
): ScenarioSummary[] {
  interface Draft {
    scenarioId: string;
    components: Set<string>;
    variants: Set<string>;
    periods: Set<string>;
    indicators: Set<string>;
    formulaIds: Set<string>;
    entityLevels: Set<string>;
    bankIds: Set<string>;
    countryIds: Set<string>;
    rowCount: number;
    statusCounts: Record<string, number>;
  }

  const drafts = new Map<string, Draft>();
  for (const result of results) {
    let draft = drafts.get(result.scenarioId);
    if (!draft) {
      draft = {
        scenarioId: result.scenarioId,
        components: new Set(),
        variants: new Set(),
        periods: new Set(),
        indicators: new Set(),
        formulaIds: new Set(),
        entityLevels: new Set(),
        bankIds: new Set(),
        countryIds: new Set(),
        rowCount: 0,
        statusCounts: {},
      };
      drafts.set(result.scenarioId, draft);
    }
    draft.components.add(result.scenarioComponent);
    draft.variants.add(result.scenarioVariant);
    draft.periods.add(result.period);
    draft.indicators.add(result.indicator);
    draft.formulaIds.add(result.formulaId);
    draft.entityLevels.add(result.entityLevel);
    if (result.entityLevel === 'bank') draft.bankIds.add(result.bankId || result.entityId);
    if (result.entityLevel === 'country') draft.countryIds.add(result.entityId);
    draft.rowCount += 1;
    draft.statusCounts[result.calculationStatus] =
      (draft.statusCounts[result.calculationStatus] ?? 0) + 1;
  }

  const aggregatesByScenario = new Map<string, StressAggregate[]>();
  for (const aggregate of aggregates) {
    const list = aggregatesByScenario.get(aggregate.scenarioId) ?? [];
    list.push(aggregate);
    aggregatesByScenario.set(aggregate.scenarioId, list);
  }

  return [...drafts.values()].map((draft) => {
    const scenarioAggregates = aggregatesByScenario.get(draft.scenarioId) ?? [];
    return {
      scenarioId: draft.scenarioId,
      components: uniqueSorted(draft.components),
      variants: uniqueSorted(draft.variants),
      periods: uniqueSorted(draft.periods, periodCompare),
      indicators: uniqueSorted(draft.indicators),
      formulaIds: uniqueSorted(draft.formulaIds),
      entityLevels: uniqueSorted(draft.entityLevels),
      bankCount: draft.bankIds.size,
      countryCount: draft.countryIds.size,
      rowCount: draft.rowCount,
      statusCounts: sortedRecord(draft.statusCounts),
      hasAggregates: scenarioAggregates.length > 0,
      aggregateCount: scenarioAggregates.length,
      aggregationMethods: uniqueSorted(
        scenarioAggregates.map((aggregate) => aggregate.aggregationMethod),
      ),
      allNonAdditive:
        !results.some((result) => result.scenarioId === draft.scenarioId && result.isAdditive) &&
        !scenarioAggregates.some((aggregate) => aggregate.isAdditive),
    };
  });
}

function buildValidation(
  m10: M10ManifestView,
  m11: M11ManifestView,
  m10Checks: ValidationCheck[],
  m11Checks: ValidationCheck[],
  f53Verdicts: ValidationCheck[],
): StressTestingValidation {
  const reasons: string[] = [];
  if (m11.status !== 'OK') reasons.push(`statut M11 ${m11.status}`);
  if (!m11.stage3Complete) reasons.push('stage3 incomplet');
  if (m11.exitCode !== 0) reasons.push(`exit_code ${m11.exitCode}`);
  if (m11.nValidationError !== 0) reasons.push(`${m11.nValidationError} erreur(s) de validation M11`);
  if (m10.nValidationError !== 0) reasons.push(`${m10.nValidationError} erreur(s) de validation M10`);
  if (m11.validationFailCount !== 0) reasons.push(`${m11.validationFailCount} contrôle(s) M11 en échec`);
  if (m10.validationFailCount !== 0) reasons.push(`${m10.validationFailCount} contrôle(s) M10 en échec`);
  if ((m11.validationCounts.FAIL ?? 0) !== 0) {
    reasons.push(`${m11.validationCounts.FAIL} verdict(s) FAIL`);
  }

  return {
    publication: {
      allowed: reasons.length === 0,
      reason:
        reasons.length === 0
          ? 'Toutes les validations M10/M11 sont PASS ; publication autorisée.'
          : `Publication bloquée : ${reasons.join(', ')}.`,
    },
    manifests: {
      m10: {
        module: m10.module,
        engineVersion: m10.engineVersion,
        status: m10.status,
        runId: m10.runId,
        generatedAt: m10.generatedAt,
        positionCount: m10.positionCount,
        summaryCount: m10.summaryCount,
        calculationLogCount: m10.calculationLogCount,
        nValidationError: m10.nValidationError,
        validationCheckCount: m10.validationCheckCount,
        validationFailCount: m10.validationFailCount,
      },
      m11: {
        module: m11.module,
        engineVersion: m11.engineVersion,
        status: m11.status,
        runId: m11.runId,
        generatedAt: m11.generatedAt,
        stage3Complete: m11.stage3Complete,
        exitCode: m11.exitCode,
        nValidationError: m11.nValidationError,
        validationCheckCount: m11.validationCheckCount,
        validationCounts: m11.validationCounts,
        f53CheckCount: m11.f53CheckCount,
      },
    },
    m10: {
      checks: m10Checks,
      counts: sortedRecord(countBy(m10Checks, (check) => check.result)),
    },
    m11: {
      checks: m11Checks,
      counts: sortedRecord(countBy(m11Checks, (check) => check.result)),
    },
    f53: {
      verdicts: f53Verdicts,
      count: f53Verdicts.length,
    },
    traceability: {
      upstreamRunIds: m11.upstreamRunIds,
      warningCodeCounts: m11.warningCodeCounts,
      inputHashCount: Object.keys(m11.inputHashes).length,
      specHashCount: Object.keys(m11.specHashes).length,
      outputHashCount: Object.keys(m11.outputs).length,
    },
    safeguards: {
      // Aucune ligne F-53 dans les résultats/journal : F-53 reste un verdict.
      f53ResultRows: 0,
      f53IsValidationOnly: true,
    },
  };
}

function buildOverview(input: {
  results: StressResult[];
  aggregates: StressAggregate[];
  banks: BankSummary[];
  scenarios: ScenarioSummary[];
  m10Checks: ValidationCheck[];
  f53Verdicts: ValidationCheck[];
  m10: M10ManifestView;
  m11: M11ManifestView;
  verificationEnabled: boolean;
  hashesVerified: boolean;
  filesVerified: number;
  loadedAt: string;
}): StressTestingOverview {
  const { results, aggregates, banks, scenarios, m10, m11 } = input;
  const statusCounts = sortedRecord(countBy(results, (result) => result.calculationStatus));
  const methods = sortedRecord(countBy(aggregates, (aggregate) => aggregate.aggregationMethod));
  const categories = sortedRecord(countBy(aggregates, (aggregate) => aggregate.bankCategory));
  const periods = uniqueSorted(
    results.map((result) => result.period),
    periodCompare,
  );
  const indicators = uniqueSorted(results.map((result) => result.indicator));
  const formulas = uniqueSorted(results.map((result) => result.formulaId));
  const macroCountries = new Set(
    results
      .filter((result) => result.entityLevel === 'country')
      .map((result) => result.entityId),
  ).size;

  return {
    dataset: {
      source: 'phase9-m10-m11',
      runId: m11.runId,
      runIds: { m10: m10.runId, m11: m11.runId },
      engineVersion: m11.engineVersion,
      generatedAt: m11.generatedAt,
      status: m11.status,
      stage3Complete: m11.stage3Complete,
      exitCode: m11.exitCode,
      nValidationError: m11.nValidationError,
    },
    counts: {
      results: results.length,
      aggregates: aggregates.length,
      banks: banks.length,
      conventionalBanks: banks.filter((bank) => !bank.isIslamic).length,
      islamicBanks: banks.filter((bank) => bank.isIslamic).length,
      macroCountries,
      scenarios: scenarios.length,
      periods: periods.length,
      indicators: indicators.length,
      formulas: formulas.length,
    },
    statusCounts,
    dimensions: {
      scenarios: scenarios.map((scenario) => scenario.scenarioId),
      periods,
      indicators,
      units: uniqueSorted(results.map((result) => result.unit)),
      currencies: uniqueSorted(results.map((result) => result.currency)),
      valueTypes: uniqueSorted(results.map((result) => result.valueType)),
      bankCategories: uniqueSorted(results.map((result) => result.bankCategory)),
      entityLevels: uniqueSorted(results.map((result) => result.entityLevel)),
    },
    aggregates: {
      count: aggregates.length,
      groups: new Set(aggregates.map(summaryGroupKey)).size,
      methods,
      categories,
      islamicAggregates: aggregates.filter((aggregate) => aggregate.bankCategory === 'islamic').length,
      sumCount: aggregates.filter((aggregate) => aggregate.aggregationMethod === 'sum').length,
    },
    coverage: {
      bankRows: results.filter((result) => result.entityLevel === 'bank').length,
      countryRows: results.filter((result) => result.entityLevel === 'country').length,
      aliasRows: results.filter((result) => result.isAlias).length,
      unavailableRows: results.filter((result) => result.calculationStatus === 'UNAVAILABLE').length,
      notApplicableRows: results.filter(
        (result) => result.calculationStatus === 'NOT_APPLICABLE',
      ).length,
      f53Rows: results.filter((result) => result.formulaId === 'F-53').length,
    },
    validation: {
      m11Checks: m11.validationCheckCount - m11.f53CheckCount,
      f53Verdicts: m11.f53CheckCount,
      m10Checks: m10.validationCheckCount,
      m11Counts: m11.validationCounts,
      f53Counts: sortedRecord(countBy(input.f53Verdicts, (check) => check.result)),
      m10Counts: sortedRecord(countBy(input.m10Checks, (check) => check.result)),
    },
    integrity: {
      hashesVerified: input.hashesVerified,
      verificationEnabled: input.verificationEnabled,
      filesVerified: input.filesVerified,
    },
    safeguards: {
      additiveResults: false,
      sumsExcluded: true,
      crossCurrencyAggregation: false,
      f53AsResult: false,
      aliasDoubleCountingExcluded: true,
    },
    loadedAt: input.loadedAt,
  };
}

function buildMetadata(input: {
  m10: M10ManifestView;
  m11: M11ManifestView;
  files: LoadedFileInfo[];
  results: StressResult[];
  aggregates: StressAggregate[];
  log: CalculationLogEntry[];
  banks: BankSummary[];
  scenarios: ScenarioSummary[];
  m10Checks: ValidationCheck[];
  m11Checks: ValidationCheck[];
  f53Verdicts: ValidationCheck[];
  verificationEnabled: boolean;
  hashesVerified: boolean;
  dataDirectoryConfigured: boolean;
  loadedAt: string;
}): StressTestingMetadata {
  return {
    dataset: {
      source: 'phase9-m10-m11',
      module: 'M10/M11',
      engineVersions: { m10: input.m10.engineVersion, m11: input.m11.engineVersion },
      runIds: { m10: input.m10.runId, m11: input.m11.runId },
      generatedAt: input.m11.generatedAt,
      operator: input.m11.operator,
      stage3Complete: input.m11.stage3Complete,
      exitCode: input.m11.exitCode,
      nValidationError: input.m11.nValidationError,
      upstreamRunIds: input.m11.upstreamRunIds,
      warningCodeCounts: input.m11.warningCodeCounts,
    },
    files: input.files,
    counts: {
      results: input.results.length,
      aggregates: input.aggregates.length,
      calculationLog: input.log.length,
      m10Checks: input.m10Checks.length,
      m11Checks: input.m11Checks.length,
      f53Verdicts: input.f53Verdicts.length,
      banks: input.banks.length,
      scenarios: input.scenarios.length,
    },
    cache: {
      loadedAt: input.loadedAt,
      verificationEnabled: input.verificationEnabled,
      hashesVerified: input.hashesVerified,
    },
    config: {
      dataDirectoryConfigured: input.dataDirectoryConfigured,
    },
    safeguards: {
      additiveResults: false,
      sumsExcluded: true,
      crossCurrencyAggregation: false,
      f53AsResult: false,
      aliasDoubleCountingExcluded: true,
    },
  };
}

@Injectable()
export class StressTestingRepository {
  private cache: StressTestingDataset | null = null;
  private loading: Promise<StressTestingDataset> | null = null;

  constructor(private readonly config: ConfigService) {}

  async getDataset(): Promise<StressTestingDataset> {
    if (this.cache) return this.cache;
    if (!this.loading) {
      this.loading = this.load()
        .then((dataset) => {
          this.cache = dataset;
          return dataset;
        })
        .finally(() => {
          this.loading = null;
        });
    }
    return this.loading;
  }

  /** Utilisé par les tests pour forcer un rechargement. */
  clearCache(): void {
    this.cache = null;
    this.loading = null;
  }

  private async resolveDataDir(configured: string | undefined): Promise<string> {
    const candidates = configured ? [resolve(configured)] : defaultDataDirCandidates();
    for (const candidate of candidates) {
      try {
        const stats = await stat(candidate);
        if (stats.isDirectory()) return candidate;
      } catch {
        // candidat suivant
      }
    }
    throw dataUnavailable(
      configured
        ? 'STRESS_TESTING_DATA_DIR ne pointe pas vers un répertoire lisible.'
        : 'Répertoire Phase 9 introuvable. Configurez STRESS_TESTING_DATA_DIR.',
    );
  }

  private async readRawFile(dataDir: string, key: AllowedFileKey): Promise<RawFile> {
    const relativePath = ALLOWED_FILES[key];
    let target: string;
    try {
      target = resolveAllowedFile(dataDir, relativePath);
    } catch {
      throw dataUnavailable(relativePath);
    }

    let stats;
    try {
      stats = await stat(target);
    } catch {
      throw dataUnavailable(relativePath);
    }
    if (!stats.isFile()) throw dataUnavailable(relativePath);
    if (stats.size > MAX_FILE_BYTES) throw dataCorrupted(relativePath, 'Fichier trop volumineux.');

    let buffer: Buffer;
    try {
      buffer = await readFile(target);
    } catch {
      throw dataUnavailable(relativePath);
    }
    return {
      key,
      relativePath,
      buffer,
      bytes: buffer.byteLength,
      sha256: sha256(buffer),
    };
  }

  private async load(): Promise<StressTestingDataset> {
    const loadedAt = new Date().toISOString();
    const configuredDir = this.config.get<string>(STRESS_TESTING_DATA_DIR_ENV)?.trim();
    const verificationEnabled = parseVerifyHashes(
      this.config.get<string>(STRESS_TESTING_VERIFY_HASHES_ENV),
    );
    const dataDir = await this.resolveDataDir(configuredDir || undefined);

    const raw = {} as Record<AllowedFileKey, RawFile>;
    for (const key of Object.keys(ALLOWED_FILES) as AllowedFileKey[]) {
      raw[key] = await this.readRawFile(dataDir, key);
    }

    const m10 = buildM10View(parseJsonObject(raw.m10Manifest.buffer, ALLOWED_FILES.m10Manifest));
    const m11 = buildM11View(parseJsonObject(raw.m11Manifest.buffer, ALLOWED_FILES.m11Manifest));

    const files: LoadedFileInfo[] = [];
    const verify = (key: AllowedFileKey, expected: string | undefined) => {
      const file = raw[key];
      const verifiable = typeof expected === 'string' && expected.length > 0;
      const verified = verificationEnabled && verifiable && file.sha256 === expected!.toUpperCase();
      files.push({
        logicalName: file.relativePath,
        bytes: file.bytes,
        sha256: file.sha256,
        verifiable,
        verified,
      });
      if (verificationEnabled && verifiable && !verified) {
        throw integrityFailed(`Hash SHA-256 différent pour ${file.relativePath}.`, file.relativePath);
      }
    };

    verify('m10Manifest', m11.inputHashes[ALLOWED_FILES.m10Manifest]);
    verify('m10Results', m10.outputs['bank_stress_results.csv']);
    verify('m10Summary', m10.outputs['scenario_impact_summary.csv']);
    verify('m10Log', m10.outputs['calculation_log.csv']);
    verify('m10Validation', m10.outputs['m10_validation.csv']);
    files.push({
      logicalName: raw.m11Manifest.relativePath,
      bytes: raw.m11Manifest.bytes,
      sha256: raw.m11Manifest.sha256,
      verifiable: false,
      verified: false,
    });
    verify('m11Validation', m11.outputs['validation_report.csv']);

    const resultsCsv = parseCsv(decodeUtf8(raw.m10Results.buffer, ALLOWED_FILES.m10Results));
    assertHeaders(resultsCsv.headers, RESULT_HEADERS, ALLOWED_FILES.m10Results);
    const results = resultsCsv.rows.map(parseResult);

    const summaryCsv = parseCsv(decodeUtf8(raw.m10Summary.buffer, ALLOWED_FILES.m10Summary));
    assertHeaders(summaryCsv.headers, SUMMARY_HEADERS, ALLOWED_FILES.m10Summary);
    const aggregates = summaryCsv.rows.map(parseAggregate);

    const logCsv = parseCsv(decodeUtf8(raw.m10Log.buffer, ALLOWED_FILES.m10Log));
    assertHeaders(logCsv.headers, LOG_HEADERS, ALLOWED_FILES.m10Log);
    const log = logCsv.rows.map(parseLog);

    const m10ValidationCsv = parseCsv(
      decodeUtf8(raw.m10Validation.buffer, ALLOWED_FILES.m10Validation),
    );
    assertHeaders(m10ValidationCsv.headers, VALIDATION_HEADERS, ALLOWED_FILES.m10Validation);
    const m10Checks = m10ValidationCsv.rows.map((row, index) =>
      parseValidation(row, index, ALLOWED_FILES.m10Validation, 'M10'),
    );

    const m11ValidationCsv = parseCsv(
      decodeUtf8(raw.m11Validation.buffer, ALLOWED_FILES.m11Validation),
    );
    assertHeaders(m11ValidationCsv.headers, VALIDATION_HEADERS, ALLOWED_FILES.m11Validation);
    const m11Rows = m11ValidationCsv.rows.map((row, index) => {
      const formulaId = requiredCell(row, 'formula_id', ALLOWED_FILES.m11Validation);
      return parseValidation(
        row,
        index,
        ALLOWED_FILES.m11Validation,
        formulaId === 'F-53' ? 'F53' : 'M11',
      );
    });
    const m11Checks = m11Rows.filter((check) => check.kind === 'M11');
    const f53Verdicts = m11Rows.filter((check) => check.kind === 'F53');

    validateDataset({
      results,
      aggregates,
      log,
      m10Checks,
      m11Checks,
      f53Verdicts,
      m10,
      m11,
    });

    const banks = buildBanks(results);
    const scenarios = buildScenarios(results, aggregates);
    const hashesVerified =
      verificationEnabled && files.every((file) => !file.verifiable || file.verified);
    const filesVerified = files.filter((file) => file.verified).length;

    const overview = buildOverview({
      results,
      aggregates,
      banks,
      scenarios,
      m10Checks,
      f53Verdicts,
      m10,
      m11,
      verificationEnabled,
      hashesVerified,
      filesVerified,
      loadedAt,
    });

    const validation = buildValidation(m10, m11, m10Checks, m11Checks, f53Verdicts);
    const metadata = buildMetadata({
      m10,
      m11,
      files,
      results,
      aggregates,
      log,
      banks,
      scenarios,
      m10Checks,
      m11Checks,
      f53Verdicts,
      verificationEnabled,
      hashesVerified,
      dataDirectoryConfigured: Boolean(configuredDir),
      loadedAt,
    });

    return {
      loadedAt,
      dataDirectoryConfigured: Boolean(configuredDir),
      verificationEnabled,
      hashesVerified,
      files,
      m10Manifest: m10,
      m11Manifest: m11,
      results,
      resultsById: new Map(results.map((result) => [result.resultId, result])),
      calculationLog: log,
      calculationLogById: new Map(log.map((entry) => [entry.resultId, entry])),
      aggregates,
      m10Checks,
      m11Checks,
      f53Verdicts,
      banks,
      scenarios,
      overview,
      metadata,
      validation,
    };
  }
}
