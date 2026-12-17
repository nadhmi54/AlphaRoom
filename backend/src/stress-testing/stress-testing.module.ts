import { Module } from '@nestjs/common';
import { StressTestingController } from './stress-testing.controller.js';
import { StressTestingRepository } from './stress-testing.repository.js';
import { StressTestingService } from './stress-testing.service.js';

/**
 * Module de lecture des sorties Phase 9. Il ne dépend d'aucune table métier :
 * les données sont des fichiers M10/M11, lus une fois puis mis en cache.
 */
@Module({
  controllers: [StressTestingController],
  providers: [StressTestingRepository, StressTestingService],
  exports: [StressTestingService],
})
export class StressTestingModule {}
