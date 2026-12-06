import { Injectable } from '@nestjs/common';
import {
  CALIBRATION,
  CATALOG,
  COMPARISON,
  STRESS_GRID,
  TRAINING,
  XAI_EXPLANATIONS,
} from './lab-snapshot.js';
import type {
  CatalogResponse,
  ScopeAComparison,
  ScopeBCalibration,
  ScopeCTraining,
  StressGridResponse,
  XaiResponse,
} from './ai-stress-testing.types.js';

/**
 * Consultation lecture seule du snapshot labo Phase 2B (scopes A, B, C, E, F).
 *
 * Aucun calcul, aucune lecture de fichier, aucune prédiction : chaque méthode
 * retourne une copie profonde du snapshot figé. Les réponses sont donc
 * déterministes et identiques à chaque appel.
 */
@Injectable()
export class AiStressTestingService {
  getCatalog(): CatalogResponse {
    return structuredClone(CATALOG);
  }

  getComparison(): ScopeAComparison {
    return structuredClone(COMPARISON);
  }

  getCalibration(): ScopeBCalibration {
    return structuredClone(CALIBRATION);
  }

  getTraining(): ScopeCTraining {
    return structuredClone(TRAINING);
  }

  getStressGrid(): StressGridResponse {
    return structuredClone(STRESS_GRID);
  }

  getXaiExplanations(): XaiResponse {
    return structuredClone(XAI_EXPLANATIONS);
  }
}
