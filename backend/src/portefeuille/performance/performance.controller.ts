import { Controller, Get, Post, ParseUUIDPipe, Param, Query } from '@nestjs/common';
import { Auth } from '../../users/auth.decorator.js';
import { TRADING_ROLES } from '../../users/user-role.enum.js';
import { CurrentProfile } from '../../users/current-profile.decorator.js';
import type { Profile } from '../../users/profile.entity.js';
import { PerformanceHistoryQueryDto } from './dto/performance-history-query.dto.js';
import { PerformanceHistoryDto, PerformanceMetricsDto } from './dto/performance-response.dto.js';
import { PerformanceSessionDto } from './dto/performance-session.dto.js';
import { PerformanceService } from './performance.service.js';

/**
 * Indicateurs de performance et de risque du portefeuille (module M3).
 * L'identifiant de l'URL est celui du portefeuille (`portfolio.id`), et non
 * celui du profil : le service vérifie la propriété avant de répondre.
 */
@Auth(...TRADING_ROLES)
@Controller('portfolios')
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  @Get(':id/performance')
  current(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentProfile() profile: Profile,
  ): Promise<PerformanceMetricsDto> {
    return this.performance.getCurrent(id, profile.id);
  }

  /**
   * Indicateurs **instantanés du jour** (séance en cours) et la série intraday
   * qui alimente les bougies. Se distinguent de `:id/performance` (historique
   * quotidien) : leur calcul porte sur les points collectés aujourd'hui.
   */
  @Get(':id/performance/session')
  session(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentProfile() profile: Profile,
  ): Promise<PerformanceSessionDto> {
    return this.performance.getSession(id, profile.id);
  }

  @Get(':id/performance/history')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentProfile() profile: Profile,
    @Query() query: PerformanceHistoryQueryDto,
  ): Promise<PerformanceHistoryDto> {
    return this.performance.getHistory(id, profile.id, query);
  }

  /**
   * Génère un historique synthétique pour la démonstration. `days` est le
   * nombre de jours de passé à remplir (défaut 30, borné entre 2 et 365).
   */
  @Post(':id/performance/seed')
  seed(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentProfile() profile: Profile,
    @Query('days') days?: string,
  ): Promise<{ created: number }> {
    const count = days ? Number(days) : 30;
    return this.performance.seedHistory(id, profile.id, count);
  }
}
