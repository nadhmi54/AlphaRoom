import { Controller, Get } from '@nestjs/common';
import { Auth } from '../users/auth.decorator.js';
import { UserRole } from '../users/user-role.enum.js';
import { AiStressTestingService } from './ai-stress-testing.service.js';
import type {
  CatalogResponse,
  ScopeAComparison,
  ScopeBCalibration,
  ScopeCTraining,
  StressGridResponse,
  XaiResponse,
} from './ai-stress-testing.types.js';

/**
 * Consultation lecture seule de l'UX AI Stress Testing (étape de labo).
 *
 * Accès strictement réservé au rôle `game_master`. Le module expose le
 * catalogue de l'UX (variables, intensités, banques, cibles, modèles), le
 * snapshot des résultats labo des scopes A, B et C du 2026-12-05, la grille
 * de stress figée du scope E (calculée par le labo le 2026-12-06, servie
 * telle quelle — le frontend filtre côté client) et les explications XAI
 * globales figées du scope F. Aucun endpoint ne calcule, ne prédit, ne
 * relance ni ne modifie quoi que ce soit.
 */
@Auth(UserRole.GAME_MASTER)
@Controller('ai-stress-testing')
export class AiStressTestingController {
  constructor(private readonly service: AiStressTestingService) {}

  @Get('catalog')
  catalog(): CatalogResponse {
    return this.service.getCatalog();
  }

  @Get('comparison')
  comparison(): ScopeAComparison {
    return this.service.getComparison();
  }

  @Get('calibration')
  calibration(): ScopeBCalibration {
    return this.service.getCalibration();
  }

  @Get('training')
  training(): ScopeCTraining {
    return this.service.getTraining();
  }

  @Get('grid')
  grid(): StressGridResponse {
    return this.service.getStressGrid();
  }

  @Get('xai')
  xai(): XaiResponse {
    return this.service.getXaiExplanations();
  }
}
