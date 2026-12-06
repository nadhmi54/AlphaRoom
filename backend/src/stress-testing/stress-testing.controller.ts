import { Controller, Get, Query } from '@nestjs/common';
import { Auth } from '../users/auth.decorator.js';
import { UserRole } from '../users/user-role.enum.js';
import {
  AggregatesQueryDto,
  BanksQueryDto,
  ResultsQueryDto,
  ValidationQueryDto,
} from './dto/stress-testing-query.dto.js';
import { StressTestingService } from './stress-testing.service.js';
import type {
  BankSummary,
  Paginated,
  ScenarioListResponse,
  StressAggregate,
  StressResult,
  StressTestingMetadata,
  StressTestingOverview,
  StressTestingValidation,
} from './types/stress-testing.types.js';

/**
 * Lecture seule des résultats Phase 9 (M10/M11).
 *
 * Accès strictement réservé au rôle `game_master` : les traders, les
 * administrateurs et les visiteurs non authentifiés sont refusés. Aucun
 * endpoint ne recalcule, ne relance ou ne modifie les sorties M10/M11.
 */
@Auth(UserRole.GAME_MASTER)
@Controller('stress-testing')
export class StressTestingController {
  constructor(private readonly service: StressTestingService) {}

  @Get('overview')
  overview(): Promise<StressTestingOverview> {
    return this.service.getOverview();
  }

  @Get('scenarios')
  scenarios(): Promise<ScenarioListResponse> {
    return this.service.listScenarios();
  }

  @Get('banks')
  banks(@Query() query: BanksQueryDto): Promise<Paginated<BankSummary>> {
    return this.service.listBanks(query);
  }

  @Get('results')
  results(@Query() query: ResultsQueryDto): Promise<Paginated<StressResult>> {
    return this.service.listResults(query);
  }

  @Get('aggregates')
  aggregates(@Query() query: AggregatesQueryDto): Promise<Paginated<StressAggregate>> {
    return this.service.listAggregates(query);
  }

  @Get('validation')
  validation(@Query() query: ValidationQueryDto): Promise<StressTestingValidation> {
    return this.service.getValidation(query);
  }

  @Get('metadata')
  metadata(): Promise<StressTestingMetadata> {
    return this.service.getMetadata();
  }
}
