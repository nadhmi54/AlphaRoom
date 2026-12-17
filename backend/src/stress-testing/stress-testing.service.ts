import { Injectable } from '@nestjs/common';
import type {
  AggregatesQueryDto,
  BanksQueryDto,
  ResultsQueryDto,
  ValidationQueryDto,
} from './dto/stress-testing-query.dto.js';
import { StressTestingRepository } from './stress-testing.repository.js';
import type {
  BankSummary,
  Paginated,
  ScenarioListResponse,
  StressAggregate,
  StressResult,
  StressTestingMetadata,
  StressTestingOverview,
  StressTestingValidation,
  ValidationCheck,
} from './types/stress-testing.types.js';

function paginate<T>(items: readonly T[], page: number, limit: number): Paginated<T> {
  const total = items.length;
  const pageCount = total === 0 ? 0 : Math.ceil(total / limit);
  const start = (page - 1) * limit;
  return {
    total,
    page,
    limit,
    pageCount,
    items: items.slice(start, start + limit),
  };
}

function countBy<T>(items: readonly T[], key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const value = key(item);
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b, 'en')));
}

function contains(value: string, needle: string): boolean {
  return value.toLowerCase().includes(needle);
}

@Injectable()
export class StressTestingService {
  constructor(private readonly repository: StressTestingRepository) {}

  async getOverview(): Promise<StressTestingOverview> {
    const dataset = await this.repository.getDataset();
    return dataset.overview;
  }

  async getMetadata(): Promise<StressTestingMetadata> {
    const dataset = await this.repository.getDataset();
    return dataset.metadata;
  }

  async listScenarios(): Promise<ScenarioListResponse> {
    const dataset = await this.repository.getDataset();
    return { total: dataset.scenarios.length, items: dataset.scenarios };
  }

  async listBanks(query: BanksQueryDto): Promise<Paginated<BankSummary>> {
    const dataset = await this.repository.getDataset();
    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const countryIso2 = query.countryIso2?.toUpperCase();
    const search = query.search?.trim().toLowerCase();

    const items = dataset.banks.filter((bank) => {
      if (query.bankCategory && bank.bankCategory !== query.bankCategory) return false;
      if (countryIso2 && bank.countryIso2.toUpperCase() !== countryIso2) return false;
      if (query.isIslamic !== undefined && bank.isIslamic !== query.isIslamic) return false;
      if (search && !contains(bank.bankName, search) && !contains(bank.bankId, search)) {
        return false;
      }
      return true;
    });

    return paginate(items, page, limit);
  }

  async listResults(query: ResultsQueryDto): Promise<Paginated<StressResult>> {
    const dataset = await this.repository.getDataset();
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const includeAliases = query.includeAliases ?? false;
    const countryIso2 = query.countryIso2?.toUpperCase();
    const currency = query.currency?.toUpperCase();
    const search = query.search?.trim().toLowerCase();

    const items = dataset.results.filter((result) => {
      if (!includeAliases && result.isAlias) return false;
      if (query.scenarioId && result.scenarioId !== query.scenarioId) return false;
      if (query.period && result.period !== query.period) return false;
      if (query.indicator && result.indicator !== query.indicator) return false;
      if (query.bankId && result.bankId !== query.bankId && result.entityId !== query.bankId) {
        return false;
      }
      if (query.bankCategory && result.bankCategory !== query.bankCategory) return false;
      if (countryIso2 && result.countryIso2.toUpperCase() !== countryIso2) return false;
      if (query.entityLevel && result.entityLevel !== query.entityLevel) return false;
      if (query.formulaId && result.formulaId !== query.formulaId) return false;
      if (query.status && result.calculationStatus !== query.status) return false;
      if (currency && result.currency.toUpperCase() !== currency) return false;
      if (query.unit && result.unit !== query.unit) return false;
      if (query.valueType && result.valueType !== query.valueType) return false;
      if (
        search &&
        !contains(result.entityName, search) &&
        !contains(result.entityId, search) &&
        !contains(result.resultId, search)
      ) {
        return false;
      }
      return true;
    });

    return paginate(items, page, limit);
  }

  async listAggregates(query: AggregatesQueryDto): Promise<Paginated<StressAggregate>> {
    const dataset = await this.repository.getDataset();
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const currency = query.currency?.toUpperCase();

    const items = dataset.aggregates.filter((aggregate) => {
      if (query.scenarioId && aggregate.scenarioId !== query.scenarioId) return false;
      if (query.period && aggregate.period !== query.period) return false;
      if (query.indicator && aggregate.indicator !== query.indicator) return false;
      if (query.bankCategory && aggregate.bankCategory !== query.bankCategory) return false;
      if (query.aggregationMethod && aggregate.aggregationMethod !== query.aggregationMethod) {
        return false;
      }
      if (currency && aggregate.currency.toUpperCase() !== currency) return false;
      if (query.unit && aggregate.unit !== query.unit) return false;
      if (query.valueType && aggregate.valueType !== query.valueType) return false;
      return true;
    });

    return paginate(items, page, limit);
  }

  async getValidation(query: ValidationQueryDto): Promise<StressTestingValidation> {
    const dataset = await this.repository.getDataset();
    const kind = query.kind ?? 'ALL';

    const matches = (check: ValidationCheck) => {
      if (kind !== 'ALL' && check.kind !== kind) return false;
      if (query.result && check.result !== query.result) return false;
      if (query.formulaId && check.formulaId !== query.formulaId) return false;
      if (query.scope && check.scope !== query.scope) return false;
      if (query.checkId && check.checkId !== query.checkId) return false;
      return true;
    };

    const m10Checks = dataset.m10Checks.filter(matches);
    const m11Checks = dataset.m11Checks.filter(matches);
    const f53Verdicts = dataset.f53Verdicts.filter(matches);

    return {
      ...dataset.validation,
      m10: {
        checks: m10Checks,
        counts: countBy(m10Checks, (check) => check.result),
      },
      m11: {
        checks: m11Checks,
        counts: countBy(m11Checks, (check) => check.result),
      },
      f53: {
        verdicts: f53Verdicts,
        count: f53Verdicts.length,
      },
    };
  }
}
