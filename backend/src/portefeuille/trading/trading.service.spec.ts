import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Order } from '../order-book/order.entity.js';
import { TradeExecution } from './trade-execution.entity.js';
import { TradingPortfolio } from './portfolio.entity.js';
import { TradingPosition } from './position.entity.js';
import { TradingService } from './trading.service.js';

const OWNER_ID = '0b22e972-475d-4254-a039-060e8e2a4925';
const PORTFOLIO_ID = '1ab4673d-beb4-42b2-acfc-a897b33ceedd';

function makePortfolio(over: Partial<TradingPortfolio> = {}): TradingPortfolio {
  return Object.assign(new TradingPortfolio(), {
    id: PORTFOLIO_ID,
    ownerId: OWNER_ID,
    cash: '29814.60',
    initialCash: '100000.00',
    createdAt: new Date('2026-10-24T17:54:49.000Z'),
    updatedAt: new Date('2026-10-24T18:09:00.000Z'),
    ...over,
  });
}

function setup() {
  const portfolio = makePortfolio();
  const qb = {
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
  };

  const portfolios = {
    findOne: vi.fn().mockResolvedValue(portfolio),
    create: vi.fn((x: Partial<TradingPortfolio>) => makePortfolio(x)),
    save: vi.fn(async (x: TradingPortfolio) => x),
  };
  const positions = {
    find: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  const executions = {
    find: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue({ affected: 12 }),
    createQueryBuilder: vi.fn(() => qb),
  };
  const orders = {
    delete: vi.fn().mockResolvedValue({ affected: 3 }),
  };
  const marks = {
    find: vi.fn().mockResolvedValue([]),
  };

  const manager = {
    getRepository: vi.fn((entity: unknown) => {
      if (entity === TradingPortfolio) {
        return { findOne: vi.fn().mockResolvedValue(portfolio), save: portfolios.save };
      }
      if (entity === TradingPosition) return { delete: positions.delete };
      if (entity === TradeExecution) return { delete: executions.delete };
      if (entity === Order) return { delete: orders.delete };
      throw new Error('repository inattendu');
    }),
  };
  const dataSource = {
    transaction: vi.fn(async (callback: (m: typeof manager) => Promise<unknown>) =>
      callback(manager),
    ),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new TradingService(dataSource as any, portfolios as any, positions as any, executions as any, marks as any);
  return { service, portfolios, positions, executions, orders, manager, dataSource, portfolio };
}

describe('TradingService.resetPortfolio', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('efface les positions et exécutions du compte', async () => {
    await ctx.service.resetPortfolio(OWNER_ID);

    expect(ctx.executions.delete).toHaveBeenCalledWith({ portfolioId: PORTFOLIO_ID });
    expect(ctx.positions.delete).toHaveBeenCalledWith({ portfolioId: PORTFOLIO_ID });
  });

  it('supprime aussi les ordres en attente dans le carnet', async () => {
    await ctx.service.resetPortfolio(OWNER_ID);

    // Sinon le cash réservé par un achat limite resterait bloqué.
    expect(ctx.orders.delete).toHaveBeenCalledWith({ ownerId: OWNER_ID });
  });

  it('remet le cash et le capital initial à 100 000 USD', async () => {
    await ctx.service.resetPortfolio(OWNER_ID);

    expect(ctx.portfolio.cash).toBe('100000.00');
    expect(ctx.portfolio.initialCash).toBe('100000.00');
    expect(ctx.portfolios.save).toHaveBeenCalledTimes(1);
  });

  it('renvoie un Dashboard vide avec un rendement nul', async () => {
    const result = await ctx.service.resetPortfolio(OWNER_ID);

    expect(result.portfolio).toMatchObject({
      cash: 100000,
      initialCash: 100000,
      marketValue: 0,
      totalValue: 100000,
      returnAmount: 0,
      returnPercent: 0,
    });
    expect(result.positions).toEqual([]);
    expect(result.executions).toEqual([]);
    expect(result.history.total).toBe(0);
    expect(result.stats.totalOrders).toBe(0);
    expect(result.equityCurve).toHaveLength(1);
    expect(result.equityCurve[0].value).toBe(100000);
  });

  it('fonctionne dans une transaction avec verrou pessimiste', async () => {
    await ctx.service.resetPortfolio(OWNER_ID);

    expect(ctx.dataSource.transaction).toHaveBeenCalledTimes(1);
    const portfolioRepo = ctx.manager.getRepository.mock.results[0].value;
    expect(portfolioRepo.findOne).toHaveBeenCalledWith({
      where: { id: PORTFOLIO_ID },
      lock: { mode: 'pessimistic_write' },
    });
  });
});

describe('TradingService.getPortfolio — journal des exécutions du moteur', () => {
  const exec = (id: string, side: 'buy' | 'sell', quantity: number, price: number, at: string) =>
    Object.assign(new TradeExecution(), {
      id,
      ownerId: OWNER_ID,
      portfolioId: PORTFOLIO_ID,
      requestId: id,
      orderId: id,
      symbol: 'AAPL',
      side,
      quantity: String(quantity),
      price: String(price),
      amount: (quantity * price).toFixed(2),
      executedAt: new Date(at),
    });

  async function withExecutions() {
    const ctx = setup();
    const all = [
      exec('e1', 'buy', 10, 100, '2026-10-24T18:00:00Z'),
      exec('e2', 'buy', 10, 120, '2026-10-24T18:01:00Z'),
      exec('e3', 'sell', 15, 130, '2026-10-24T18:02:00Z'),
    ];
    ctx.executions.find.mockResolvedValue(all);
    // L'historique paginé est renvoyé du plus récent au plus ancien.
    const qb = ctx.executions.createQueryBuilder();
    qb.getManyAndCount.mockResolvedValue([[...all].reverse(), 3]);
    const out = await ctx.service.getPortfolio(OWNER_ID, {} as never);
    return Object.fromEntries(out.executions.map((e) => [e.id, e]));
  }

  it('chaque exécution porte cash avant / après, quantité, prix, position résultante et P&L', async () => {
    const byId = await withExecutions();
    expect(byId.e1).toMatchObject({ side: 'buy', quantity: 10, price: 100, cashBefore: 100000, cashAfter: 99000, positionBefore: 0, positionAfter: 10, averagePriceAfter: 100, realizedPnl: 0 });
    expect(byId.e2).toMatchObject({ cashBefore: 99000, cashAfter: 97800, positionBefore: 10, positionAfter: 20, averagePriceAfter: 110, realizedPnl: 0 });
    // Vente de 15 à 130 avec un prix moyen de 110 : +300 réalisés, 5 titres restants.
    expect(byId.e3).toMatchObject({ side: 'sell', cashBefore: 97800, cashAfter: 99750, positionBefore: 20, positionAfter: 5, averagePriceAfter: 110, realizedPnl: 300 });
  });

  it('le cash est continu d’une exécution à la suivante (rien n’apparaît hors moteur)', async () => {
    const byId = await withExecutions();
    expect(byId.e2!.cashBefore).toBe(byId.e1!.cashAfter);
    expect(byId.e3!.cashBefore).toBe(byId.e2!.cashAfter);
  });

  it('une position soldée remet la quantité et le prix moyen à zéro', async () => {
    const ctx = setup();
    const all = [exec('a', 'buy', 4, 50, '2026-10-24T18:00:00Z'), exec('b', 'sell', 4, 60, '2026-10-24T18:01:00Z')];
    ctx.executions.find.mockResolvedValue(all);
    ctx.executions.createQueryBuilder().getManyAndCount.mockResolvedValue([[...all].reverse(), 2]);
    const out = await ctx.service.getPortfolio(OWNER_ID, {} as never);
    const closing = out.executions.find((e) => e.id === 'b')!;
    expect(closing).toMatchObject({ positionBefore: 4, positionAfter: 0, averagePriceAfter: 0, realizedPnl: 40, cashAfter: 100040 });
  });
});
