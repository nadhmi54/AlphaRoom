import { Body, Controller, Get, Inject, Patch, Query } from '@nestjs/common';
import { Auth } from '../../users/auth.decorator.js';
import { TRADING_ROLES } from '../../users/user-role.enum.js';
import { CurrentProfile } from '../../users/current-profile.decorator.js';
import type { Profile } from '../../users/profile.entity.js';
import { PositionsQueryDto } from './dto/positions-query.dto.js';
import { TargetAllocationQueryDto } from './dto/target-allocation-query.dto.js';
import { PositionsService } from './positions.service.js';
import { UpdateProtectionDto } from './dto/update-protection.dto.js';

@Auth(...TRADING_ROLES)
@Controller('portfolio')
export class PositionsController {
  constructor(@Inject(PositionsService) private readonly positions: PositionsService) {}

  @Get('positions') list(
    @CurrentProfile() profile: Profile,
    @Query() query: PositionsQueryDto,
  ) {
    return this.positions.getPositions(profile.id, query.status);
  }

  @Get('allocation') allocation(@CurrentProfile() profile: Profile) {
    return this.positions.getAllocation(profile.id);
  }

  /**
   * Cible vs actuel par poche, plafond par actif, suggestions de rééquilibrage (jamais exécutées).
   * Paramètres facultatifs : `cap`, `reserve`, `commodities`, `tech`, `oil` (en %).
   */
  @Get('allocation/target') targetAllocation(
    @CurrentProfile() profile: Profile,
    @Query() query: TargetAllocationQueryDto,
  ) {
    return this.positions.getTargetAllocation(profile.id, query);
  }

  @Patch('positions/protection') updateProtection(
    @CurrentProfile() profile: Profile,
    @Body() dto: UpdateProtectionDto,
  ) {
    return this.positions.updateProtection(profile.id, dto.symbol, dto);
  }
}
