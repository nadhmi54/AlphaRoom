import { apiFetch } from "./apiClient.js";

// Module M3 — Performance & risque.
// L'identifiant attendu est celui du portefeuille (account.portfolio.id),
// pas celui du profil : le backend vérifie que le portefeuille appartient
// bien à l'utilisateur du JWT.
export const getPerformance = (portfolioId) =>
  apiFetch(`/portfolios/${portfolioId}/performance`);

export const getPerformanceHistory = (portfolioId, { page = 1, limit = 90 } = {}) =>
  apiFetch(`/portfolios/${portfolioId}/performance/history`, { query: { page, limit } });

// Indicateurs « instantanés » de la séance du jour et série intraday qui
// alimente les bougies. À ne pas confondre avec `getPerformance` (calculé sur
// l'historique quotidien des snapshots).
export const getPerformanceSession = (portfolioId) =>
  apiFetch(`/portfolios/${portfolioId}/performance/session`);

// Génère un historique synthétique pour la démonstration (développement).
export const seedPerformanceHistory = (portfolioId, days = 30) =>
  apiFetch(`/portfolios/${portfolioId}/performance/seed`, {
    method: "POST",
    query: { days },
  });
