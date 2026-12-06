import { describe, expect, it, vi } from 'vitest';
import type { AssetHistory } from './history.js';
import { BacktestInputError } from './scenario-backtest.js';
import { ScenarioBacktestController } from './scenario-backtest.controller.js';
import { ScenarioBacktestService, MIN_COMMON_DAYS } from './scenario-backtest.service.js';
import { historyOf } from './test-data.js';

const serie = (n: number, from: number) => Array.from({ length: n }, (_, i) => from + Math.sin(i / 4) * 5 + i * 0.5);

function build(map: Record<string, AssetHistory | null>) {
  const history = { getMany: vi.fn(async (symbols: string[]) => symbols.map((s) => map[s] ?? null)) };
  return new ScenarioBacktestService(history as never);
}

const full = {
  'XAU/USD': historyOf('XAU/USD', serie(100, 2000), 'commodity'),
  AAPL: historyOf('AAPL', serie(100, 180), 'stock'),
  'WTI/USD': historyOf('WTI/USD', serie(100, 70), 'commodity'),
};

describe('ScenarioBacktestService', () => {
  it('historique réel : trois poches par défaut, métriques, courbe et avertissement', async () => {
    const out = (await build(full).run({ source: 'historique', strategy: 'buy_hold' })) as any;
    expect(out).toMatchObject({ available: true, source: 'historique', symbols: ['XAU/USD', 'AAPL', 'WTI/USD'] });
    expect(out.metrics.transactions).toBe(3);
    expect(out.metrics.volatilityAnnualized).toBe(true);
    expect(out.equityCurve).toHaveLength(100);
    expect(out.disclaimer).toMatch(/pas une prévision/);
    expect(out.assumptions.join(' ')).toMatch(/aucun ordre n’est envoyé/);
  });

  it('allocation cible : réserve de cash paramétrable et rééquilibrages', async () => {
    const out = (await build(full).run({ source: 'historique', strategy: 'target_allocation', reserve: 20, rebalance: 10 })) as any;
    expect(out.parameters).toMatchObject({ reservePercent: 20, rebalanceEvery: 10 });
    expect(out.metrics.exposureAveragePercent).toBeLessThan(85);
    expect(out.metrics.transactions).toBeGreaterThan(3);
  });

  it('historique manquant : « indisponible », rien d’inventé', async () => {
    const out = (await build({ AAPL: full.AAPL }).run({ source: 'historique', strategy: 'buy_hold' })) as any;
    expect(out.available).toBe(false);
    expect(out.reason).toMatch(/XAU\/USD/);
  });

  it('trop peu de dates communes : indisponible', async () => {
    const short = { ...full, AAPL: historyOf('AAPL', serie(MIN_COMMON_DAYS - 5, 180), 'stock') };
    const out = (await build(short).run({ source: 'historique', strategy: 'buy_hold' })) as any;
    expect(out.available).toBe(false);
    expect(out.reason).toMatch(/au moins/);
  });

  it('actif inconnu : erreur d’entrée', async () => {
    await expect(build(full).run({ source: 'historique', strategy: 'buy_hold', symbols: ['ZZZ'] })).rejects.toThrow(BacktestInputError);
  });

  it('scénario Panic Tuesday : rejoué minute par minute, volatilité non annualisée', async () => {
    const out = (await build({}).run({ source: 'scenario', strategy: 'buy_hold', scenario: 'panic_tuesday' })) as any;
    expect(out).toMatchObject({ available: true, source: 'scenario', scenarioId: 'panic_tuesday' });
    expect(out.period.stepUnit).toBe('minute');
    expect(out.metrics.volatilityAnnualized).toBe(false);
    expect(out.metrics.maxDrawdownPercent).toBeLessThan(0);
    expect(out.dataSource).toMatch(/pas des cotations réelles/);
  });

  it('le contrôleur traduit une erreur d’entrée en 400', async () => {
    const controller = new ScenarioBacktestController(build(full) as never);
    await expect(controller.run({ source: 'historique', strategy: 'buy_hold', symbols: ['ZZZ'] } as never)).rejects.toThrow(/Actif inconnu/);
  });
});
