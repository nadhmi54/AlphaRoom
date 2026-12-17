import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LOG_HEADERS,
  RESULT_HEADERS,
  SUMMARY_HEADERS,
  createStressTestingFixture,
  readRows,
  rewriteM10File,
  toCsv,
  updateM10Manifest,
  updateM11Manifest,
  type StressTestingFixture,
} from '../../test/fixtures/stress-testing-fixture.js';
import { resolveAllowedFile } from './stress-testing-config.js';
import { StressTestingRepository } from './stress-testing.repository.js';

function repository(dir: string, verifyHashes = true): StressTestingRepository {
  const values: Record<string, string | undefined> = {
    STRESS_TESTING_DATA_DIR: dir,
    STRESS_TESTING_VERIFY_HASHES: verifyHashes ? 'true' : 'false',
  };
  return new StressTestingRepository({
    get: (key: string) => values[key],
  } as unknown as ConfigService);
}

async function expectServiceError(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
    throw new Error('Une exception de service était attendue.');
  } catch (error) {
    if (error instanceof Error && error.message === 'Une exception de service était attendue.') {
      throw error;
    }
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const exception = error as ServiceUnavailableException;
    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toMatchObject({ code });
  }
}

const fixtures: StressTestingFixture[] = [];

async function fixture(): Promise<StressTestingFixture> {
  const created = await createStressTestingFixture();
  fixtures.push(created);
  return created;
}

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((item) => item.cleanup()));
});

describe('StressTestingRepository', () => {
  it('charge les fichiers, vérifie les hashes et conserve les garde-fous', async () => {
    const f = await fixture();
    const dataset = await repository(f.dir).getDataset();

    expect(dataset.results).toHaveLength(9);
    expect(dataset.aggregates).toHaveLength(2);
    expect(dataset.calculationLog).toHaveLength(9);
    expect(dataset.m10Checks).toHaveLength(2);
    expect(dataset.m11Checks).toHaveLength(2);
    expect(dataset.f53Verdicts).toHaveLength(1);
    expect(dataset.resultsById.size).toBe(9);
    expect(dataset.calculationLogById.size).toBe(9);

    expect(dataset.verificationEnabled).toBe(true);
    expect(dataset.hashesVerified).toBe(true);
    expect(dataset.files).toHaveLength(7);
    expect(dataset.overview.integrity.filesVerified).toBe(6);
    expect(dataset.files.every((file) => !file.verified || file.verifiable)).toBe(true);

    expect(dataset.results.every((result) => result.isAdditive === false)).toBe(true);
    expect(dataset.aggregates.every((aggregate) => aggregate.isAdditive === false)).toBe(true);
    expect(dataset.aggregates.every((aggregate) => ['median', 'p90'].includes(aggregate.aggregationMethod))).toBe(true);
    expect(dataset.aggregates.every((aggregate) => !/[/,;+]/.test(aggregate.currency))).toBe(true);

    expect(dataset.overview.counts).toMatchObject({
      results: 9,
      aggregates: 2,
      banks: 2,
      conventionalBanks: 1,
      islamicBanks: 1,
      macroCountries: 1,
      scenarios: 3,
      periods: 2,
      indicators: 3,
      formulas: 4,
    });
    expect(dataset.overview.coverage).toMatchObject({
      bankRows: 8,
      countryRows: 1,
      aliasRows: 1,
      unavailableRows: 1,
      notApplicableRows: 1,
      f53Rows: 0,
    });
    expect(dataset.overview.aggregates).toMatchObject({
      count: 2,
      groups: 1,
      islamicAggregates: 0,
      sumCount: 0,
    });
    expect(dataset.overview.validation).toMatchObject({
      m10Checks: 2,
      m11Checks: 2,
      f53Verdicts: 1,
      m10Counts: { PASS: 2 },
      m11Counts: { PASS: 3 },
      f53Counts: { PASS: 1 },
    });
    expect(dataset.overview.integrity).toMatchObject({
      hashesVerified: true,
      verificationEnabled: true,
      filesVerified: 6,
    });
    expect(dataset.overview.safeguards).toEqual({
      additiveResults: false,
      sumsExcluded: true,
      crossCurrencyAggregation: false,
      f53AsResult: false,
      aliasDoubleCountingExcluded: true,
    });

    expect(dataset.validation.publication.allowed).toBe(true);
    expect(dataset.validation.m10.checks).toHaveLength(2);
    expect(dataset.validation.m11.checks).toHaveLength(2);
    expect(dataset.validation.f53.count).toBe(1);
    expect(dataset.validation.safeguards).toEqual({
      f53ResultRows: 0,
      f53IsValidationOnly: true,
    });

    const bankOne = dataset.banks.find((bank) => bank.bankId === 'B1');
    const bankTwo = dataset.banks.find((bank) => bank.bankId === 'B2');
    expect(bankOne).toMatchObject({ resultCount: 5, aliasCount: 1, isIslamic: false });
    expect(bankTwo).toMatchObject({ resultCount: 3, aliasCount: 0, isIslamic: true });
    expect(dataset.scenarios.find((scenario) => scenario.scenarioId === 'BASE_2024')).toMatchObject({
      hasAggregates: true,
      aggregateCount: 2,
    });

    expect(dataset.results.some((result) => result.formulaId === 'F-53')).toBe(false);
    expect(dataset.calculationLog.some((entry) => entry.formulaId === 'F-53')).toBe(false);
    expect(dataset.f53Verdicts[0].formulaId).toBe('F-53');

    expect(dataset.metadata.config.dataDirectoryConfigured).toBe(true);
    expect(JSON.stringify(dataset.metadata)).not.toContain(f.dir);
    expect(dataset.metadata.files.map((file) => file.logicalName)).toEqual([
      'm10/run_manifest.json',
      'm10/bank_stress_results.csv',
      'm10/scenario_impact_summary.csv',
      'm10/calculation_log.csv',
      'm10/m10_validation.csv',
      'm11/run_manifest.json',
      'm11/validation_report.csv',
    ]);
  });

  it('met le dataset en cache (une seule lecture pour plusieurs appels)', async () => {
    const f = await fixture();
    const repo = repository(f.dir);
    const [first, second] = await Promise.all([repo.getDataset(), repo.getDataset()]);
    expect(second).toBe(first);
    expect(await repo.getDataset()).toBe(first);
  });

  it('refuse un répertoire de données absent', async () => {
    const f = await fixture();
    await expectServiceError(
      repository(join(f.dir, 'absent')).getDataset(),
      'STRESS_TESTING_DATA_UNAVAILABLE',
    );
  });

  it('refuse un fichier attendu manquant', async () => {
    const f = await fixture();
    await rm(join(f.dir, 'm10', 'bank_stress_results.csv'));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_DATA_UNAVAILABLE');
  });

  it('refuse un CSV aux en-têtes inattendus', async () => {
    const f = await fixture();
    await rewriteM10File(f.dir, 'bank_stress_results.csv', 'mauvais,entete\n1,2\n');
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_DATA_CORRUPTED');
  });

  it('refuse une valeur numérique invalide sans la remplacer par zéro', async () => {
    const f = await fixture();
    const { rows } = await readRows(f.dir, 'm10/bank_stress_results.csv');
    rows[0].baseline_value = 'abc';
    await rewriteM10File(f.dir, 'bank_stress_results.csv', toCsv(RESULT_HEADERS, rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_DATA_CORRUPTED');
  });

  it('refuse un JSON de manifeste corrompu', async () => {
    const f = await fixture();
    await writeFile(join(f.dir, 'm10', 'run_manifest.json'), '{', 'utf8');
    await expectServiceError(
      repository(f.dir, false).getDataset(),
      'STRESS_TESTING_DATA_CORRUPTED',
    );
  });

  it('refuse un hash divergent et charge les données si la vérification est désactivée', async () => {
    const f = await fixture();
    const { rows } = await readRows(f.dir, 'm10/bank_stress_results.csv');
    rows[0].warnings = 'DIVERGENT';
    await writeFile(
      join(f.dir, 'm10', 'bank_stress_results.csv'),
      toCsv(RESULT_HEADERS, rows),
      'utf8',
    );

    await expectServiceError(repository(f.dir, true).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');

    const unchecked = await repository(f.dir, false).getDataset();
    expect(unchecked.verificationEnabled).toBe(false);
    expect(unchecked.hashesVerified).toBe(false);
    expect(unchecked.files.every((file) => file.verified === false)).toBe(true);
  });

  it('refuse un manifeste M10 dont le hash ne correspond pas au manifeste M11', async () => {
    const f = await fixture();
    await updateM11Manifest(f.dir, (manifest) => {
      manifest.input_hashes['m10/run_manifest.json'] = 'DEADBEEF';
    });
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('refuse une ligne additive (is_additive doit rester false)', async () => {
    const f = await fixture();
    const { rows } = await readRows(f.dir, 'm10/bank_stress_results.csv');
    rows[0].is_additive = 'True';
    await rewriteM10File(f.dir, 'bank_stress_results.csv', toCsv(RESULT_HEADERS, rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('refuse un agrégat calculé par somme', async () => {
    const f = await fixture();
    const { rows } = await readRows(f.dir, 'm10/scenario_impact_summary.csv');
    for (const row of rows) row.aggregation_method = 'sum';
    await updateM10Manifest(f.dir, (manifest) => {
      manifest.summary_method_counts = { sum: 2 };
      manifest.n_summary_sum = 2;
      manifest.n_summary_median = 0;
      manifest.n_summary_p90 = 0;
    });
    await updateM11Manifest(f.dir, (manifest) => {
      manifest.summary_method_counts = { sum: 2 };
    });
    await rewriteM10File(f.dir, 'scenario_impact_summary.csv', toCsv(SUMMARY_HEADERS, rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('refuse une ligne F-53 dans les résultats (F-53 reste un verdict)', async () => {
    const f = await fixture();
    const results = await readRows(f.dir, 'm10/bank_stress_results.csv');
    const log = await readRows(f.dir, 'm10/calculation_log.csv');
    const target = results.rows[4];
    target.formula_id = 'F-53';
    const logRow = log.rows.find((row) => row.result_id === target.result_id);
    expect(logRow).toBeDefined();
    logRow!.formula_id = 'F-53';

    await rewriteM10File(f.dir, 'bank_stress_results.csv', toCsv(RESULT_HEADERS, results.rows));
    await rewriteM10File(f.dir, 'calculation_log.csv', toCsv(LOG_HEADERS, log.rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('refuse un alias F-16 divergent de sa ligne F-13', async () => {
    const f = await fixture();
    const { rows } = await readRows(f.dir, 'm10/bank_stress_results.csv');
    const alias = rows.find((row) => row.formula_id === 'F-16');
    expect(alias).toBeDefined();
    alias!.baseline_value = '0.99';
    await rewriteM10File(f.dir, 'bank_stress_results.csv', toCsv(RESULT_HEADERS, rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('refuse une devise ambiguë (aucun mélange de devises)', async () => {
    const f = await fixture();
    const results = await readRows(f.dir, 'm10/bank_stress_results.csv');
    const log = await readRows(f.dir, 'm10/calculation_log.csv');
    results.rows[0].currency = 'EUR/USD';
    log.rows[0].currency = 'EUR/USD';
    await rewriteM10File(f.dir, 'bank_stress_results.csv', toCsv(RESULT_HEADERS, results.rows));
    await rewriteM10File(f.dir, 'calculation_log.csv', toCsv(LOG_HEADERS, log.rows));
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('interdit la traversée de chemin et les fichiers hors liste blanche', async () => {
    const f = await fixture();
    expect(() => resolveAllowedFile(f.dir, '../secret.csv')).toThrow();
    expect(() => resolveAllowedFile(f.dir, 'm10/../../secret.csv')).toThrow();
    expect(() => resolveAllowedFile(f.dir, '/etc/passwd')).toThrow();
    expect(() => resolveAllowedFile(f.dir, 'm10/inconnu.csv')).toThrow();

    const resolved = resolveAllowedFile(f.dir, 'm10/bank_stress_results.csv');
    expect(resolved.startsWith(resolve(f.dir))).toBe(true);
    expect(resolved.endsWith('bank_stress_results.csv')).toBe(true);

    const outside = join(f.dir, '..', 'secret.csv');
    await writeFile(outside, 'secret', 'utf8');
    await rm(outside, { force: true });
  });

  it('ne divulgue jamais le chemin absolu dans les métadonnées', async () => {
    const f = await fixture();
    const dataset = await repository(f.dir).getDataset();
    const serialized = JSON.stringify(dataset.metadata);
    expect(serialized).not.toContain(f.dir);
    expect(serialized).not.toContain('stress_testing_data_preparation');
    expect(serialized).toContain('m10/bank_stress_results.csv');
  });

  it('refuse un fichier de validation M11 sans verdict F-53 cohérent', async () => {
    const f = await fixture();
    await updateM11Manifest(f.dir, (manifest) => {
      manifest.f53_check_count = 2;
    });
    await expectServiceError(repository(f.dir).getDataset(), 'STRESS_TESTING_INTEGRITY_FAILED');
  });

  it('conserve les colonnes brutes et les valeurs nulles sans substitution', async () => {
    const f = await fixture();
    const dataset = await repository(f.dir).getDataset();
    const unavailable = dataset.results.find((result) => result.calculationStatus === 'UNAVAILABLE');
    expect(unavailable).toBeDefined();
    expect(unavailable!.baselineValue).toBeNull();
    expect(unavailable!.stressedValue).toBeNull();
    expect(unavailable!.absoluteChange).toBeNull();
    expect(unavailable!.relativeChange).toBeNull();

    const raw = await readFile(join(f.dir, 'm10', 'bank_stress_results.csv'), 'utf8');
    expect(raw).toContain('UNAVAILABLE');
  });
});
