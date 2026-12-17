import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createStressTestingFixture,
  type StressTestingFixture,
} from '../../test/fixtures/stress-testing-fixture.js';
import { StressTestingRepository } from './stress-testing.repository.js';
import { StressTestingService } from './stress-testing.service.js';

function repository(dir: string): StressTestingRepository {
  return new StressTestingRepository({
    get: (key: string) =>
      key === 'STRESS_TESTING_DATA_DIR'
        ? dir
        : key === 'STRESS_TESTING_VERIFY_HASHES'
          ? 'true'
          : undefined,
  } as unknown as ConfigService);
}

describe('StressTestingService', () => {
  let fixture: StressTestingFixture;
  let service: StressTestingService;

  beforeEach(async () => {
    fixture = await createStressTestingFixture();
    service = new StressTestingService(repository(fixture.dir));
  });

  afterEach(async () => {
    await fixture.cleanup();
  });

  it('exclut les alias F-16 par défaut et les expose sur demande', async () => {
    const withoutAliases = await service.listResults({});
    expect(withoutAliases.total).toBe(8);
    expect(withoutAliases.items.every((item) => item.isAlias === false)).toBe(true);

    const withAliases = await service.listResults({ includeAliases: true });
    expect(withAliases.total).toBe(9);
    expect(withAliases.items.filter((item) => item.isAlias)).toHaveLength(1);
  });

  it('filtre les résultats par scénario, banque, statut, devise et entité', async () => {
    const scenario = await service.listResults({ scenarioId: 'S1_RECESSION' });
    expect(scenario.total).toBe(3);
    expect(scenario.items.every((item) => item.scenarioId === 'S1_RECESSION')).toBe(true);

    const bank = await service.listResults({ bankId: 'B2' });
    expect(bank.total).toBe(3);
    expect(bank.items.every((item) => item.bankId === 'B2')).toBe(true);

    const partial = await service.listResults({ status: 'PARTIAL' });
    expect(partial.total).toBe(2);
    expect(partial.items.every((item) => item.calculationStatus === 'PARTIAL')).toBe(true);

    const sar = await service.listResults({ currency: 'sar' });
    expect(sar.total).toBe(3);
    expect(sar.items.every((item) => item.currency === 'SAR')).toBe(true);

    const country = await service.listResults({ entityLevel: 'country' });
    expect(country.total).toBe(1);
    expect(country.items[0].entityId).toBe('DE');

    const f13 = await service.listResults({ formulaId: 'F-13' });
    expect(f13.total).toBe(2);

    const searched = await service.listResults({ search: 'islamic' });
    expect(searched.total).toBe(3);
  });

  it('pagine les résultats sans inventer de page', async () => {
    const first = await service.listResults({ page: 1, limit: 3 });
    expect(first).toMatchObject({ total: 8, page: 1, limit: 3, pageCount: 3 });
    expect(first.items).toHaveLength(3);

    const last = await service.listResults({ page: 3, limit: 3 });
    expect(last.items).toHaveLength(2);

    const beyond = await service.listResults({ page: 99, limit: 3 });
    expect(beyond.items).toHaveLength(0);
    expect(beyond.pageCount).toBe(3);
  });

  it('filtre et pagine les agrégats autorisés', async () => {
    const all = await service.listAggregates({});
    expect(all.total).toBe(2);
    expect(all.items.map((item) => item.aggregationMethod).sort()).toEqual(['median', 'p90']);

    const median = await service.listAggregates({ aggregationMethod: 'median' });
    expect(median.total).toBe(1);
    expect(median.items[0]).toMatchObject({ value: 0.12, currency: 'EUR', unit: 'pp' });

    const usd = await service.listAggregates({ currency: 'usd' });
    expect(usd.total).toBe(0);
  });

  it('filtre les banques, y compris la couverture islamique sparse', async () => {
    const all = await service.listBanks({});
    expect(all.total).toBe(2);

    const islamic = await service.listBanks({ isIslamic: true });
    expect(islamic.total).toBe(1);
    expect(islamic.items[0]).toMatchObject({ bankId: 'B2', isIslamic: true, bankCategory: 'islamic' });

    const searched = await service.listBanks({ search: 'one' });
    expect(searched.total).toBe(1);
    expect(searched.items[0].bankId).toBe('B1');

    const country = await service.listBanks({ countryIso2: 'sa' });
    expect(country.total).toBe(1);
    expect(country.items[0].bankId).toBe('B2');
  });

  it('liste les scénarios et leur couverture d’agrégats', async () => {
    const scenarios = await service.listScenarios();
    expect(scenarios.total).toBe(3);
    expect(scenarios.items.map((item) => item.scenarioId).sort()).toEqual([
      'BASE_2024',
      'EBA_ADVERSE',
      'S1_RECESSION',
    ]);
    expect(scenarios.items.find((item) => item.scenarioId === 'BASE_2024')).toMatchObject({
      hasAggregates: true,
      aggregateCount: 2,
      aggregationMethods: ['median', 'p90'],
      allNonAdditive: true,
    });
  });

  it('groupe et filtre les validations M10, M11 et F-53', async () => {
    const all = await service.getValidation({});
    expect(all.m10.checks).toHaveLength(2);
    expect(all.m11.checks).toHaveLength(2);
    expect(all.f53.count).toBe(1);
    expect(all.publication.allowed).toBe(true);
    expect(all.f53.verdicts[0].kind).toBe('F53');

    const m10 = await service.getValidation({ kind: 'M10' });
    expect(m10.m10.checks).toHaveLength(2);
    expect(m10.m11.checks).toHaveLength(0);
    expect(m10.f53.count).toBe(0);

    const f53 = await service.getValidation({ kind: 'F53' });
    expect(f53.m10.checks).toHaveLength(0);
    expect(f53.m11.checks).toHaveLength(0);
    expect(f53.f53.count).toBe(1);

    const byFormula = await service.getValidation({ formulaId: 'F-53' });
    expect(byFormula.f53.count).toBe(1);
    expect(byFormula.m11.checks).toHaveLength(0);

    const failures = await service.getValidation({ result: 'FAIL' });
    expect(failures.m10.checks).toHaveLength(0);
    expect(failures.m11.checks).toHaveLength(0);
    expect(failures.f53.count).toBe(0);
    expect(failures.publication.allowed).toBe(true);
  });

  it('n’expose jamais F-53 comme résultat financier', async () => {
    const results = await service.listResults({ formulaId: 'F-53', includeAliases: true });
    expect(results.total).toBe(0);

    const aggregates = await service.listAggregates({});
    expect(aggregates.items.some((item) => item.bankCategory === 'islamic')).toBe(false);

    const validation = await service.getValidation({});
    expect(validation.safeguards.f53IsValidationOnly).toBe(true);
    expect(validation.safeguards.f53ResultRows).toBe(0);
  });

  it('expose un overview et des métadonnées sans chemin hôte', async () => {
    const overview = await service.getOverview();
    expect(overview.dataset.source).toBe('phase9-m10-m11');
    expect(overview.dataset.runIds).toEqual({ m10: 'm10-fixture', m11: 'm11-fixture' });
    expect(overview.counts.results).toBe(9);
    expect(overview.safeguards.additiveResults).toBe(false);
    expect(overview.safeguards.crossCurrencyAggregation).toBe(false);

    const metadata = await service.getMetadata();
    expect(metadata.counts).toMatchObject({
      results: 9,
      aggregates: 2,
      calculationLog: 9,
      m10Checks: 2,
      m11Checks: 2,
      f53Verdicts: 1,
      banks: 2,
      scenarios: 3,
    });
    expect(metadata.cache.hashesVerified).toBe(true);
    expect(JSON.stringify(metadata)).not.toContain(fixture.dir);
  });
});
