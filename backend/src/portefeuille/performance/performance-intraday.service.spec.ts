import { describe, expect, it, vi } from 'vitest';
import type { TradingPortfolio } from '../trading/portfolio.entity.js';
import type { TradingPosition } from '../trading/position.entity.js';
import type { TradeExecution } from '../trading/trade-execution.entity.js';
import type { PerformanceIntradayValue } from './performance-intraday-value.entity.js';
import {
  MIN_SESSION_OBSERVATIONS,
  PerformanceIntradayService,
  SAMPLE_INTERVAL_MS,
} from './performance-intraday.service.js';
import { PerformanceMetricsService } from './performance-metrics.service.js';
import type { PortfolioValuationService } from './portfolio-valuation.service.js';

const PORTFOLIO = { id: 'pf1', ownerId: 'u1', cash: '90000.00' } as TradingPortfolio;

function sampleRow(at: Date, value: number): PerformanceIntradayValue {
  return {
    id: `v-${at.getTime()}`,
    portfolioId: 'pf1',
    capturedAt: at,
    totalValue: value.toFixed(2),
    source: 'tick',
    createdAt: at,
  } as PerformanceIntradayValue;
}

function openPosition(quantity = '5.000000'): TradingPosition {
  return { id: 'pos1', portfolioId: 'pf1', symbol: 'AAPL', quantity } as TradingPosition;
}

interface BuildOptions {
  rows?: PerformanceIntradayValue[];
  lastRow?: PerformanceIntradayValue | null;
  positions?: TradingPosition[];
  newTrades?: TradeExecution[];
  portfolios?: TradingPortfolio[];
  totalValue?: number;
  saved?: PerformanceIntradayValue[];
}

// Repositories factices : on n'implémente que les méthodes réellement appelées
// par le service, ce qui suffit à vérifier sa logique sans base de données.
function build(options: BuildOptions = {}) {
  const saved = options.saved ?? [];
  const values = {
    find: vi.fn(async () => options.rows ?? []),
    findOne: vi.fn(async () => options.lastRow ?? null),
    create: vi.fn((row: Partial<PerformanceIntradayValue>) => ({ id: 'new', ...row })),
    save: vi.fn(async (row: PerformanceIntradayValue) => {
      saved.push(row);
      return row;
    }),
  };
  const positions = { find: vi.fn(async () => options.positions ?? []) };
  const trades = { find: vi.fn(async () => options.newTrades ?? []) };
  const valuation = {
    valuate: vi.fn(async () => ({ totalValue: options.totalValue ?? 100000 })),
    findAllPortfolios: vi.fn(async () => options.portfolios ?? []),
  };

  const service = new PerformanceIntradayService(
    values as never,
    positions as never,
    trades as never,
    valuation as unknown as PortfolioValuationService,
    new PerformanceMetricsService(),
  );

  return { service, values, positions, trades, valuation, saved };
}

describe('PerformanceIntradayService.getSession', () => {
  it('calcule le drawdown dès le premier relevé sans attendre dix points', async () => {
    const rows = [sampleRow(new Date(2026, 0, 1, 9, 0), 100000)];
    const { service } = build({ rows });

    const session = await service.getSession(PORTFOLIO);

    expect(session.observations).toBe(1);
    expect(session.requiredObservations).toBe(1);
    expect(session.insufficientHistory).toEqual(['volatility', 'var95', 'sharpeRatio']);
    expect(session.volatility).toBeNull();
    expect(session.maxDrawdown).toBe(0);
    expect(session.var95).toBeNull();
    expect(session.sharpeRatio).toBeNull();
    expect(session.totalValue).toBe(100000);
  });

  it('calcule la VaR après deux relevés et tous les indicateurs après trois', async () => {
    const twoRows = [100, 102].map((value, i) =>
      sampleRow(new Date(2026, 0, 1, 9, i), value),
    );
    const { service: twoPointService } = build({ rows: twoRows });
    const twoPointSession = await twoPointService.getSession(PORTFOLIO);

    expect(twoPointSession.observations).toBe(2);
    expect(twoPointSession.var95).toBe(-0.02);
    expect(twoPointSession.maxDrawdown).toBe(0);
    expect(twoPointSession.volatility).toBeNull();
    expect(twoPointSession.sharpeRatio).toBeNull();

    const values = [100, 102, 101];
    const rows = values.map((value, i) => sampleRow(new Date(2026, 0, 1, 9, i), value));
    const { service } = build({ rows });

    const session = await service.getSession(PORTFOLIO);

    expect(session.observations).toBe(3);
    expect(session.requiredObservations).toBe(MIN_SESSION_OBSERVATIONS);
    expect(session.insufficientHistory).toEqual([]);
    expect(typeof session.volatility).toBe('number');
    expect(typeof session.maxDrawdown).toBe('number');
    expect(typeof session.var95).toBe('number');
    expect(typeof session.sharpeRatio).toBe('number');
    expect(session.totalValue).toBe(101);
  });

  it('expose les points de la séance en secondes epoch (base des bougies)', async () => {
    const at = new Date(2026, 0, 1, 9, 30, 0);
    const { service } = build({ rows: [sampleRow(at, 100000)] });

    const session = await service.getSession(PORTFOLIO);

    expect(session.samples).toEqual([{ t: Math.floor(at.getTime() / 1000), value: 100000 }]);
  });

  it('ne renvoie aucun point ni indicateur quand la séance est vide', async () => {
    const { service } = build({ rows: [] });

    const session = await service.getSession(PORTFOLIO);

    expect(session.observations).toBe(0);
    expect(session.samples).toEqual([]);
    expect(session.totalValue).toBe(0);
    expect(session.insufficientHistory).toHaveLength(4);
  });
});

describe('PerformanceIntradayService.recordSample', () => {
  it('enregistre la valeur valorisée, arrondie et marquée trade', async () => {
    const { service, values, valuation, saved } = build({ totalValue: 123456.789 });

    const row = await service.recordSample(PORTFOLIO, 'trade');

    expect(valuation.valuate).toHaveBeenCalledWith(PORTFOLIO);
    expect(values.save).toHaveBeenCalledOnce();
    expect(saved).toHaveLength(1);
    expect(row.portfolioId).toBe('pf1');
    expect(row.totalValue).toBe('123456.79');
    expect(row.source).toBe('trade');
  });

  it('marque tick par défaut', async () => {
    const { service, saved } = build({ totalValue: 100000 });

    await service.recordSample(PORTFOLIO);

    expect(saved[0].source).toBe('tick');
  });
});

describe('PerformanceIntradayService.recordAll', () => {
  it('capture immédiatement la valeur après un nouveau trade', async () => {
    const { service, values, saved } = build({
      portfolios: [PORTFOLIO],
      lastRow: sampleRow(new Date(Date.now() - 5_000), 100000),
      newTrades: [{ id: 't1' } as TradeExecution],
    });

    const result = await service.recordAll();

    expect(result).toEqual({ processed: 1, failed: 0 });
    expect(values.save).toHaveBeenCalledOnce();
    expect(saved[0].source).toBe('trade');
  });

  it('échantillonne à cadence fixe tant que des positions sont ouvertes', async () => {
    const { service, saved } = build({
      portfolios: [PORTFOLIO],
      lastRow: sampleRow(new Date(Date.now() - SAMPLE_INTERVAL_MS - 1_000), 100000),
      newTrades: [],
      positions: [openPosition()],
    });

    const result = await service.recordAll();

    expect(result.processed).toBe(1);
    expect(saved[0].source).toBe('tick');
  });

  it('capture un premier point quand la séance est encore vide et des positions sont ouvertes', async () => {
    const { service, saved } = build({
      portfolios: [PORTFOLIO],
      lastRow: null,
      newTrades: [],
      positions: [openPosition()],
    });

    const result = await service.recordAll();

    expect(result.processed).toBe(1);
    expect(saved).toHaveLength(1);
  });

  it('ne rééchantillonne pas avant la fin de la cadence', async () => {
    const { service, saved } = build({
      portfolios: [PORTFOLIO],
      lastRow: sampleRow(new Date(Date.now() - 1_000), 100000),
      newTrades: [],
      positions: [openPosition()],
    });

    const result = await service.recordAll();

    expect(result).toEqual({ processed: 0, failed: 0 });
    expect(saved).toHaveLength(0);
  });

  it('n’écrit rien quand aucune position n’est ouverte', async () => {
    const { service, saved } = build({
      portfolios: [PORTFOLIO],
      lastRow: sampleRow(new Date(Date.now() - SAMPLE_INTERVAL_MS - 1_000), 100000),
      newTrades: [],
      positions: [openPosition('0.000000')],
    });

    const result = await service.recordAll();

    expect(result).toEqual({ processed: 0, failed: 0 });
    expect(saved).toHaveLength(0);
  });

  it('isole l’échec d’un portefeuille sans arrêter le lot', async () => {
    const { service, valuation } = build({
      portfolios: [PORTFOLIO],
      newTrades: [{ id: 't1' } as TradeExecution],
    });
    valuation.valuate.mockRejectedValue(new Error('boom'));

    const result = await service.recordAll();

    expect(result).toEqual({ processed: 0, failed: 1 });
  });
});
