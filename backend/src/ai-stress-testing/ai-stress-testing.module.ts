import { Module } from '@nestjs/common';
import { AiStressTestingController } from './ai-stress-testing.controller.js';
import { AiStressTestingService } from './ai-stress-testing.service.js';

/**
 * Module de consultation du labo AI Stress Testing. Il ne dépend d'aucune
 * table métier ni d'aucun fichier : il sert un snapshot figé des résultats
 * Phase 2B (scopes A, B, C) produit en mémoire par le labo Python.
 */
@Module({
  controllers: [AiStressTestingController],
  providers: [AiStressTestingService],
  exports: [AiStressTestingService],
})
export class AiStressTestingModule {}
