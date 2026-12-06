import { Inject, Injectable } from '@nestjs/common';
import { PANIC_TUESDAY_SCENARIO, calculateScenarioPrice } from '../../game-room/scenario/panic-tuesday.scenario.js';
import { canonicalEngineSymbol } from '../../portefeuille/market-data/market-feed-config.js';
import { CRYPTO_DAYS, TRADING_DAYS } from './indicators.js';
import { MarketHistoryService, type AssetHistory } from './history.js';
import {
  BACKTEST_DISCLAIMER,
  BacktestInputError,
  DEFAULT_RESERVE,
  STRATEGY_LABELS,
  alignOnCommonDates,
  makeStrategy,
  runBacktest,
  type BacktestMetrics,
  type BacktestTrade,
  type EquityPoint,
  type StrategyId,
} from './scenario-backtest.js';

export const BACKTEST_SOURCES = ['historique', 'scenario'] as const;
export type BacktestSource = (typeof BACKTEST_SOURCES)[number];

/** Par défaut, un actif par poche : matières premières, tech, pétrole (comme l'allocation cible). */
export const DEFAULT_BACKTEST_SYMBOLS = ['XAU/USD', 'AAPL', 'WTI/USD'];
export const MAX_BACKTEST_SYMBOLS = 5;
export const BACKTEST_CAPITAL = 100_000;
export const DEFAULT_REBALANCE_DAYS = 20;
export const DEFAULT_REBALANCE_MINUTES = 10;
export const MIN_COMMON_DAYS = 20;

/** Scénarios de la salle rejouables (un seul pour l'instant). */
export const BACKTEST_SCENARIOS = { panic_tuesday: PANIC_TUESDAY_SCENARIO } as const;
export type BacktestScenarioId = keyof typeof BACKTEST_SCENARIOS;

export interface BacktestRequest {
  source: BacktestSource;
  strategy: StrategyId;
  symbols?: string[];
  scenario?: BacktestScenarioId;
  /** Réserve de cash en % (allocation cible). */
  reserve?: number;
  /** Pas entre deux rééquilibrages. */
  rebalance?: number;
  /** Nombre de bougies journalières retenues (historique). */
  days?: number;
}

export interface BacktestResponse {
  available: true;
  source: BacktestSource;
  strategy: StrategyId;
  strategyLabel: string;
  symbols: string[];
  scenarioId?: string;
  scenarioName?: string;
  period: { from: string; to: string; steps: number; stepUnit: 'jour' | 'minute' };
  parameters: { reservePercent: number; rebalanceEvery: number | null; initialCapital: number };
  metrics: BacktestMetrics;
  equityCurve: EquityPoint[];
  trades: BacktestTrade[];
  dataSource: string;
  assumptions: string[];
  disclaimer: string;
}

export interface BacktestUnavailable {
  available: false;
  reason: string;
}

const ASSUMPTIONS = [
  'À chaque pas, la stratégie ne voit que les prix connus jusque-là : aucune donnée du futur n’est utilisée.',
  'Décision et exécution au cours de clôture du pas, quantités fractionnaires, sans frais ni glissement, sans vente à découvert.',
  'Aucune optimisation : poids égaux, réserve de cash et fréquence de rééquilibrage fixés à l’avance, pas ajustés sur les résultats.',
  'Les ordres sont simulés dans ce calcul : aucun ordre n’est envoyé sur un marché réel et aucun achat n’est lancé dans ton portefeuille.',
];

@Injectable()
export class ScenarioBacktestService {
  constructor(@Inject(MarketHistoryService) private readonly history: MarketHistoryService) {}

  async run(request: BacktestRequest): Promise<BacktestResponse | BacktestUnavailable> {
    const reserve = request.strategy === 'target_allocation' ? (request.reserve ?? DEFAULT_RESERVE * 100) / 100 : 0;
    return request.source === 'scenario' ? this.runScenario(request, reserve) : this.runHistorical(request, reserve);
  }

  /** Rejeu d'un scénario de la salle, minute par minute (un seul actif : l'allocation cible n'a alors rien à répartir). */
  private runScenario(request: BacktestRequest, reserve: number): BacktestResponse {
    const id = request.scenario ?? 'panic_tuesday';
    const scenario = BACKTEST_SCENARIOS[id];
    if (!scenario) throw new BacktestInputError(`Scénario inconnu : ${id}.`);
    const minutes = Array.from({ length: scenario.durationMinutes + 1 }, (_, minute) => minute);
    const closes = minutes.map((minute) => calculateScenarioPrice(minute * 60, 0).price);
    const rebalanceEvery = request.rebalance ?? DEFAULT_REBALANCE_MINUTES;
    const run = runBacktest({
      series: [{ symbol: scenario.symbol, closes }],
      initialCash: BACKTEST_CAPITAL,
      strategy: makeStrategy(request.strategy, { reserve, rebalanceEvery }),
      periodsPerYear: null,
    });
    return {
      available: true,
      source: 'scenario',
      strategy: request.strategy,
      strategyLabel: STRATEGY_LABELS[request.strategy],
      symbols: [scenario.symbol],
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      period: { from: 'minute 0', to: `minute ${scenario.durationMinutes}`, steps: run.steps, stepUnit: 'minute' },
      parameters: { reservePercent: reserve * 100, rebalanceEvery: request.strategy === 'target_allocation' ? rebalanceEvery : null, initialCapital: BACKTEST_CAPITAL },
      metrics: run.metrics,
      equityCurve: run.equity,
      trades: run.trades.slice(0, 50),
      dataSource: `Scénario pédagogique « ${scenario.name} » (prix simulés de la Game Room, pas des cotations réelles)`,
      assumptions: [...ASSUMPTIONS, 'Volatilité et Sharpe sont exprimés par minute de simulation (non annualisés).'],
      disclaimer: BACKTEST_DISCLAIMER,
    };
  }

  /** Rejeu sur l'historique journalier réel (Binance / Yahoo), sur les dates communes à tous les actifs. */
  private async runHistorical(request: BacktestRequest, reserve: number): Promise<BacktestResponse | BacktestUnavailable> {
    const requested = request.symbols?.length ? request.symbols : DEFAULT_BACKTEST_SYMBOLS;
    const symbols: string[] = [];
    for (const raw of requested) {
      const canonical = canonicalEngineSymbol(raw);
      if (!canonical) throw new BacktestInputError(`Actif inconnu : ${raw}.`);
      const symbol = canonical === 'BTC/USD' ? 'BTC/USDT' : canonical;
      if (!symbols.includes(symbol)) symbols.push(symbol);
    }
    if (symbols.length > MAX_BACKTEST_SYMBOLS) throw new BacktestInputError(`Au plus ${MAX_BACKTEST_SYMBOLS} actifs.`);

    const histories = await this.history.getMany(symbols);
    const missing = symbols.filter((_, i) => histories[i] === null);
    if (missing.length > 0) {
      return { available: false, reason: `Historique indisponible pour ${missing.join(', ')} : le backtest n’est pas calculé (aucune donnée n’est inventée).` };
    }
    const loaded = histories as AssetHistory[];
    const aligned = alignOnCommonDates(loaded.map((h) => ({ symbol: h.symbol, dates: h.candles.map((c) => c.t), closes: h.candles.map((c) => c.close) })));
    const keep = request.days ?? 130;
    const dates = aligned.dates.slice(-keep);
    const series = aligned.series.map((s) => ({ ...s, closes: s.closes.slice(-keep) }));
    if (dates.length < MIN_COMMON_DAYS) {
      return { available: false, reason: `Seulement ${dates.length} jour(s) de cotation commun(s) à ces actifs : il en faut au moins ${MIN_COMMON_DAYS} pour un backtest.` };
    }
    const allCrypto = loaded.every((h) => h.category === 'crypto');
    const rebalanceEvery = request.rebalance ?? DEFAULT_REBALANCE_DAYS;
    const run = runBacktest({
      series,
      initialCash: BACKTEST_CAPITAL,
      strategy: makeStrategy(request.strategy, { reserve, rebalanceEvery }),
      periodsPerYear: allCrypto ? CRYPTO_DAYS : TRADING_DAYS,
    });
    const sources = [...new Set(loaded.map((h) => (h.source === 'binance' ? 'Binance' : 'Yahoo Finance')))].join(' et ');
    return {
      available: true,
      source: 'historique',
      strategy: request.strategy,
      strategyLabel: STRATEGY_LABELS[request.strategy],
      symbols,
      period: { from: dates[0]!, to: dates[dates.length - 1]!, steps: run.steps, stepUnit: 'jour' },
      parameters: { reservePercent: reserve * 100, rebalanceEvery: request.strategy === 'target_allocation' ? rebalanceEvery : null, initialCapital: BACKTEST_CAPITAL },
      metrics: run.metrics,
      equityCurve: run.equity,
      trades: run.trades.slice(0, 50),
      dataSource: `Historique journalier réel (${sources}), jours de cotation communs aux ${symbols.length} actif${symbols.length > 1 ? 's' : ''}`,
      assumptions: [...ASSUMPTIONS, 'Volatilité annualisée (252 jours de bourse, 365 pour la crypto seule).'],
      disclaimer: BACKTEST_DISCLAIMER,
    };
  }
}
