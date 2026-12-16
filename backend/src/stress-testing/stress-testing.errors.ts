import { ServiceUnavailableException } from '@nestjs/common';

export type StressTestingErrorCode =
  | 'STRESS_TESTING_DATA_UNAVAILABLE'
  | 'STRESS_TESTING_DATA_CORRUPTED'
  | 'STRESS_TESTING_INTEGRITY_FAILED';

/**
 * Erreurs de données volontairement pauvres en détails techniques : on ne
 * renvoie jamais de chemin absolu, seulement un nom logique de fichier.
 */
export function dataUnavailable(detail: string): ServiceUnavailableException {
  return new ServiceUnavailableException({
    statusCode: 503,
    code: 'STRESS_TESTING_DATA_UNAVAILABLE' satisfies StressTestingErrorCode,
    message: 'Les données Stress Testing Phase 9 (M10/M11) sont indisponibles.',
    detail,
  });
}

export function dataCorrupted(file: string, detail: string): ServiceUnavailableException {
  return new ServiceUnavailableException({
    statusCode: 503,
    code: 'STRESS_TESTING_DATA_CORRUPTED' satisfies StressTestingErrorCode,
    message: 'Un fichier de données Stress Testing est illisible ou incohérent.',
    file,
    detail,
  });
}

export function integrityFailed(detail: string, file?: string): ServiceUnavailableException {
  return new ServiceUnavailableException({
    statusCode: 503,
    code: 'STRESS_TESTING_INTEGRITY_FAILED' satisfies StressTestingErrorCode,
    message: 'Le contrôle d’intégrité des données Stress Testing a échoué.',
    file,
    detail,
  });
}
