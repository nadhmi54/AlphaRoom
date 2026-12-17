import { apiFetch } from '../../../services/apiClient.js';

// Module AI Stress Testing — consultation labo (lecture seule).
// Le backend ne calcule rien : il sert un snapshot figé des résultats du
// labo Phase 2B (scopes A, B, C), la grille de stress figée du scope E et
// les explications XAI globales figées du scope F.
// @Auth(GAME_MASTER) côté serveur.

export const getAiStressCatalog = () => apiFetch('/ai-stress-testing/catalog');

export const getAiStressComparison = () => apiFetch('/ai-stress-testing/comparison');

export const getAiStressCalibration = () => apiFetch('/ai-stress-testing/calibration');

export const getAiStressTraining = () => apiFetch('/ai-stress-testing/training');

export const getAiStressGrid = () => apiFetch('/ai-stress-testing/grid');

export const getAiStressXai = () => apiFetch('/ai-stress-testing/xai');
