import { describe, expect, it } from 'vitest';
import {
  BACKTEST_DISCLAIMER,
  BacktestInputError,
  alignOnCommonDates,
  makeStrategy,
  runBacktest,
  type StrategyFn,
} from './scenario-backtest.js';

const up = (n: number, from = 100, step = 1) => Array.from({ length: n }, (_, i) => from + i * step);

describe('runBacktest — achat-conservation', () => {
  it('achète une seule fois à t=0 (poids égaux) puis ne fait plus rien', () => {
    const run = runBacktest({
      series: [{ symbol: 'A', closes: up(30) }, { symbol: 'B', closes: up(30, 50, 0.5) }],
      initialCash: 10_000,
      strategy: makeStrategy('buy_hold', { reserve: 0, rebalanceEvery: 5 }),
      periodsPerYear: 252,
    });
    expect(run.metrics.transactions).toBe(2);
    expect(run.trades.every((t) => t.step === 0 && t.side === 'buy')).toBe(true);
    expect(run.trades[0]!.amount).toBeCloseTo(5000, 1);
    expect(run.metrics.exposureAveragePercent).toBeGreaterThan(99);
  });

  it('rendement = variation du portefeuille (un seul actif, tout investi)', () => {
    const run = runBacktest({
      series: [{ symbol: 'A', closes: [100, 110, 121] }],
      initialCash: 1000,
      strategy: makeStrategy('buy_hold', { reserve: 0, rebalanceEvery: 5 }),
      periodsPerYear: null,
    });
    expect(run.metrics.finalValue).toBeCloseTo(1210, 1);
    expect(run.metrics.returnPercent).toBeCloseTo(21, 1);
    expect(run.metrics.maxDrawdownPercent).toBe(0);
    expect(run.metrics.volatilityAnnualized).toBe(false);
  });

  it('drawdown maximal mesuré sur la courbe de valeur', () => {
    const run = runBacktest({
      series: [{ symbol: 'A', closes: [100, 120, 60, 90] }],
      initialCash: 1000,
      strategy: makeStrategy('buy_hold', { reserve: 0, rebalanceEvery: 5 }),
      periodsPerYear: null,
    });
    expect(run.metrics.maxDrawdownPercent).toBeCloseTo(-50, 1);
  });
});

describe('runBacktest — allocation cible', () => {
  it('garde la réserve de cash et rééquilibre tous les N pas', () => {
    const run = runBacktest({
      series: [{ symbol: 'A', closes: up(25, 100, 2) }, { symbol: 'B', closes: up(25, 100, 0) }],
      initialCash: 10_000,
      strategy: makeStrategy('target_allocation', { reserve: 0.1, rebalanceEvery: 10 }),
      periodsPerYear: 252,
    });
    expect(run.equity[0]!.exposurePercent).toBeCloseTo(90, 1);
    const steps = new Set(run.trades.map((t) => t.step));
    expect([...steps].sort((a, b) => a - b)).toEqual([0, 10, 20]);
    // Après un rééquilibrage, l'exposition revient à 90 %.
    expect(run.equity[10]!.exposurePercent).toBeCloseTo(90, 1);
    // Le cash ne devient jamais négatif : exposition ≤ 100 %.
    expect(run.equity.every((p) => p.exposurePercent <= 100.0001)).toBe(true);
  });

  it('vend la part qui a trop monté (ventes avant achats)', () => {
    const run = runBacktest({
      series: [{ symbol: 'A', closes: [100, 200, 200] }, { symbol: 'B', closes: [100, 100, 100] }],
      initialCash: 1000,
      strategy: makeStrategy('target_allocation', { reserve: 0, rebalanceEvery: 1 }),
      periodsPerYear: null,
    });
    const atStep1 = run.trades.filter((t) => t.step === 1);
    expect(atStep1[0]).toMatchObject({ symbol: 'A', side: 'sell' });
    expect(atStep1[1]).toMatchObject({ symbol: 'B', side: 'buy' });
  });
});

describe('runBacktest — aucune fuite du futur', () => {
  const series = [{ symbol: 'A', closes: up(20) }, { symbol: 'B', closes: up(20, 80, -1) }];

  it('à chaque pas t, la stratégie ne reçoit que t + 1 prix par actif', () => {
    const seen: number[] = [];
    const spy: StrategyFn = (history, t) => {
      seen.push(...history.map((h) => h.length));
      expect(history.every((h) => h.length === t + 1)).toBe(true);
      return null;
    };
    const run = runBacktest({ series, initialCash: 1000, strategy: spy, periodsPerYear: null });
    expect(run.visibleLengths).toEqual(Array.from({ length: 20 }, (_, t) => t + 1));
    expect(seen).toHaveLength(40);
  });

  it('modifier les prix futurs ne change ni les décisions ni la courbe passée', () => {
    const t0 = 12;
    const mutated = series.map((s) => ({ ...s, closes: s.closes.map((p, i) => (i > t0 ? p * 3 + 50 : p)) }));
    const strategy = makeStrategy('target_allocation', { reserve: 0.1, rebalanceEvery: 4 });
    const a = runBacktest({ series, initialCash: 5000, strategy, periodsPerYear: null });
    const b = runBacktest({ series: mutated, initialCash: 5000, strategy, periodsPerYear: null });
    expect(b.equity.slice(0, t0 + 1)).toEqual(a.equity.slice(0, t0 + 1));
    expect(b.trades.filter((t) => t.step <= t0)).toEqual(a.trades.filter((t) => t.step <= t0));
  });

  it('la stratégie reçoit une copie : la modifier ne fausse pas les prix', () => {
    const tamper: StrategyFn = (history) => {
      history.forEach((h) => h.fill(1));
      return null;
    };
    const run = runBacktest({ series, initialCash: 1000, strategy: tamper, periodsPerYear: null });
    expect(run.metrics.finalValue).toBe(1000);
  });
});

describe('runBacktest — validations et déterminisme', () => {
  const ok = { series: [{ symbol: 'A', closes: up(10) }], initialCash: 1000, strategy: makeStrategy('buy_hold', { reserve: 0, rebalanceEvery: 1 }), periodsPerYear: null };

  it('refuse les entrées invalides', () => {
    expect(() => runBacktest({ ...ok, series: [] })).toThrow(BacktestInputError);
    expect(() => runBacktest({ ...ok, series: [{ symbol: 'A', closes: [100] }] })).toThrow(/deux pas/);
    expect(() => runBacktest({ ...ok, series: [{ symbol: 'A', closes: [100, 0, 3] }] })).toThrow(/Prix invalides/);
    expect(() => runBacktest({ ...ok, series: [{ symbol: 'A', closes: up(5) }, { symbol: 'B', closes: up(4) }] })).toThrow(/même longueur/);
    expect(() => runBacktest({ ...ok, initialCash: 0 })).toThrow(/Capital/);
  });

  it('mêmes entrées, mêmes sorties', () => {
    expect(runBacktest(ok)).toEqual(runBacktest(ok));
  });

  it('sharpe null quand il y a trop peu de rendements', () => {
    const run = runBacktest({ ...ok, series: [{ symbol: 'A', closes: [100, 101, 102] }] });
    expect(run.metrics.sharpe).toBeNull();
  });

  it('le texte d’avertissement rappelle que ce n’est pas une prévision', () => {
    expect(BACKTEST_DISCLAIMER).toMatch(/pas une prévision/);
  });
});

describe('alignOnCommonDates', () => {
  it('ne garde que les dates communes (la crypto cote le week-end)', () => {
    const out = alignOnCommonDates([
      { symbol: 'BTC', dates: ['d1', 'd2', 'd3', 'd4'], closes: [1, 2, 3, 4] },
      { symbol: 'AAPL', dates: ['d1', 'd3', 'd4', 'd5'], closes: [10, 30, 40, 50] },
    ]);
    expect(out.dates).toEqual(['d1', 'd3', 'd4']);
    expect(out.series[0]!.closes).toEqual([1, 3, 4]);
    expect(out.series[1]!.closes).toEqual([10, 30, 40]);
  });
});
