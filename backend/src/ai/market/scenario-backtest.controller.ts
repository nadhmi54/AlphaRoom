import { BadRequestException, Controller, Get, Inject, Query } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Auth } from '../../users/auth.decorator.js';
import { TRADING_ROLES } from '../../users/user-role.enum.js';
import { BacktestInputError, STRATEGIES, type StrategyId } from './scenario-backtest.js';
import {
  BACKTEST_SCENARIOS,
  BACKTEST_SOURCES,
  MAX_BACKTEST_SYMBOLS,
  ScenarioBacktestService,
  type BacktestScenarioId,
  type BacktestSource,
} from './scenario-backtest.service.js';

/** Paramètres de `GET /market/backtest`. Tout est facultatif : défaut = historique réel, trois poches, achat-conservation. */
export class BacktestQueryDto {
  @IsOptional()
  @IsIn(BACKTEST_SOURCES)
  source: BacktestSource = 'historique';

  @IsOptional()
  @IsIn(STRATEGIES)
  strategy: StrategyId = 'buy_hold';

  /** Symboles séparés par des virgules : `XAU/USD,AAPL,WTI/USD`. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : value))
  @IsArray()
  @ArrayMaxSize(MAX_BACKTEST_SYMBOLS)
  @IsString({ each: true })
  @MaxLength(20, { each: true })
  symbols?: string[];

  @IsOptional()
  @IsIn(Object.keys(BACKTEST_SCENARIOS))
  scenario?: BacktestScenarioId;

  /** Réserve de cash en % (allocation cible). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(90)
  reserve?: number;

  /** Nombre de pas entre deux rééquilibrages (allocation cible). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(130)
  rebalance?: number;

  /** Nombre de jours d'historique retenus. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(20)
  @Max(130)
  days?: number;
}

/** Backtest par scénario : lecture seule, aucun ordre n'est passé. */
@Auth(...TRADING_ROLES)
@Controller('market')
export class ScenarioBacktestController {
  constructor(@Inject(ScenarioBacktestService) private readonly backtest: ScenarioBacktestService) {}

  @Get('backtest')
  async run(@Query() query: BacktestQueryDto) {
    try {
      return await this.backtest.run(query);
    } catch (error) {
      if (error instanceof BacktestInputError) throw new BadRequestException(error.message);
      throw error;
    }
  }
}
