import { apiFetch } from '../../../services/apiClient.js';

// Module Stress Testing — Phase 9 (M10/M11), lecture seule.
// Ces sept appels sont les seuls points d'entrée : aucune donnée n'est
// recalculée, additionnée ou convertie côté client. Le backend applique
// @Auth(GAME_MASTER) et vérifie l'intégrité des fichiers.

export const getStressTestingOverview = () => apiFetch('/stress-testing/overview');

export const getStressTestingScenarios = () => apiFetch('/stress-testing/scenarios');

export const getStressTestingBanks = (query) => apiFetch('/stress-testing/banks', { query });

export const getStressTestingResults = (query) => apiFetch('/stress-testing/results', { query });

export const getStressTestingAggregates = (query) =>
  apiFetch('/stress-testing/aggregates', { query });

export const getStressTestingValidation = (query) =>
  apiFetch('/stress-testing/validation', { query });

export const getStressTestingMetadata = () => apiFetch('/stress-testing/metadata');
