import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, MoreThanOrEqual } from 'typeorm';
import type { Repository } from 'typeorm';
import { PerformanceIntradayValue } from './performance-intraday-value.entity.js';
import { PerformanceMetricsService } from './performance-metrics.service.js';
import { PortfolioValuationService } from './portfolio-valuation.service.js';
import type { TradingPortfolio } from '../trading/portfolio.entity.js';
import { TradingPosition } from '../trading/position.entity.js';
import { TradeExecution } from '../trading/trade-execution.entity.js';

/** Minimum de points pour calculer au moins un indicateur de séance. */
export const MIN_SESSION_OBSERVATIONS = 1;

/** Cadence d'échantillonnage tant que des positions sont ouvertes. */
export const SAMPLE_INTERVAL_MS = 15_000;

/** Indicateurs **instantanés du jour**, calculés sur la séance en cours. */
export interface SessionMetrics {
  asOf: string;
  observations: number;
  requiredObservations: number;
  totalValue: number;
  /** Volatilité de séance (non annualisée), `null` tant qu'il manque des points. */
  volatility: number | null;
  maxDrawdown: number | null;
  var95: number | null;
  sharpeRatio: number | null;
  insufficientHistory: string[];
  /** Points de la séance, en secondes epoch — base des bougies. */
  samples: { t: number; value: number }[];
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 1e6) / 1e6;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Minuit local : début de la séance. */
function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * Valeur intraday du portefeuille : enregistrement des points de la séance et
 * calcul des indicateurs **instantanés** (sur le jour, pas sur l'historique
 * quotidien).
 *
 * Le module reste en lecture seule vis-à-vis du trading : il observe
 * `trade_executions` et `trading_positions` pour décider quand échantillonner,
 * mais ne les modifie jamais. Seule sa propre table `performance_intraday_values`
 * est écrite.
 */
@Injectable()
export class PerformanceIntradayService {
  private readonly logger = new Logger(PerformanceIntradayService.name);

  constructor(
    @InjectRepository(PerformanceIntradayValue)
    private readonly values: Repository<PerformanceIntradayValue>,
    @InjectRepository(TradingPosition)
    private readonly positions: Repository<TradingPosition>,
    @InjectRepository(TradeExecution)
    private readonly trades: Repository<TradeExecution>,
    private readonly valuation: PortfolioValuationService,
    private readonly metrics: PerformanceMetricsService,
  ) {}

  /** Indicateurs de la séance du jour, sans rien écrire. */
  async getSession(portfolio: TradingPortfolio): Promise<SessionMetrics> {
    const rows = await this.values.find({
      where: { portfolioId: portfolio.id, capturedAt: MoreThanOrEqual(startOfToday()) },
      order: { capturedAt: 'ASC' },
    });

    const values = rows.map((row) => Number(row.totalValue));
    const observations = values.length;
    const samples = rows.map((row) => ({
      t: Math.floor(row.capturedAt.getTime() / 1000),
      value: Number(row.totalValue),
    }));
    const totalValue = observations > 0 ? values[observations - 1] : 0;

    const insufficientHistory: string[] = [];
    let volatility: number | null = null;
    let maxDrawdown: number | null = null;
    let var95: number | null = null;
    let sharpeRatio: number | null = null;

    const returns = this.metrics.computeDailyReturns(values);
    if (observations >= MIN_SESSION_OBSERVATIONS) {
      maxDrawdown = round(this.metrics.computeMaxDrawdown(values));
    }
    if (returns.length >= 1) {
      var95 = round(this.metrics.computeVaR(returns));
    }
    // Volatility and Sharpe need at least two returns (three value points).
    if (returns.length >= 2) {
      volatility = round(this.metrics.computeSessionVolatility(returns));
      sharpeRatio = round(this.metrics.computeSessionSharpeRatio(returns));
    }
    if (volatility === null) insufficientHistory.push('volatility');
    if (maxDrawdown === null) insufficientHistory.push('maxDrawdown');
    if (var95 === null) insufficientHistory.push('var95');
    if (sharpeRatio === null) insufficientHistory.push('sharpeRatio');

    return {
      asOf: today(),
      observations,
      requiredObservations: MIN_SESSION_OBSERVATIONS,
      totalValue,
      volatility,
      maxDrawdown,
      var95,
      sharpeRatio,
      insufficientHistory,
      samples,
    };
  }

  /** Enregistre un point de la séance à partir de la valorisation du moment. */
  async recordSample(
    portfolio: TradingPortfolio,
    source: 'trade' | 'tick' = 'tick',
  ): Promise<PerformanceIntradayValue> {
    const valuation = await this.valuation.valuate(portfolio);
    const row = this.values.create({
      portfolioId: portfolio.id,
      capturedAt: new Date(),
      totalValue: valuation.totalValue.toFixed(2),
      source,
    });
    return this.values.save(row);
  }

  /**
   * Parcourt les portefeuilles et enregistre un point quand c'est justifié :
   * immédiatement après un nouveau trade, puis à cadence fixe tant que des
   * positions sont ouvertes. Un échec isolé n'arrête pas le lot.
   */
  async recordAll(): Promise<{ processed: number; failed: number }> {
    const portfolios = await this.valuation.findAllPortfolios();
    let processed = 0;
    let failed = 0;

    for (const portfolio of portfolios) {
      try {
        if (await this.sampleIfNeeded(portfolio)) processed += 1;
      } catch (error) {
        failed += 1;
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Échantillon intraday ignoré pour ${portfolio.id} : ${reason}`);
      }
    }

    return { processed, failed };
  }

  private async sampleIfNeeded(portfolio: TradingPortfolio): Promise<boolean> {
    const last = await this.values.findOne({
      where: { portfolioId: portfolio.id },
      order: { capturedAt: 'DESC' },
    });
    const since = last ? last.capturedAt : startOfToday();

    // Dès qu'un trade est enregistré, la valeur est capturée sans attendre.
    const newTrades = await this.trades.find({
      where: { portfolioId: portfolio.id, executedAt: MoreThan(since) },
    });
    if (newTrades.length > 0) {
      await this.recordSample(portfolio, 'trade');
      return true;
    }

    // Sinon, on échantillonne à cadence fixe tant que des positions sont ouvertes.
    const elapsed = last ? Date.now() - last.capturedAt.getTime() : Number.POSITIVE_INFINITY;
    if (elapsed >= SAMPLE_INTERVAL_MS && (await this.hasOpenPositions(portfolio.id))) {
      await this.recordSample(portfolio, 'tick');
      return true;
    }

    return false;
  }

  /** Vrai si le portefeuille détient au moins une ligne à quantité positive. */
  private async hasOpenPositions(portfolioId: string): Promise<boolean> {
    const rows = await this.positions.find({ where: { portfolioId } });
    return rows.some((row) => Number(row.quantity) > 0);
  }
}
