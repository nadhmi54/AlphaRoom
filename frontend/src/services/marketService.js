import { apiFetch } from "./apiClient.js";

// Prix en temps réel : dernier prix de chaque actif + mini-courbe.
export const getQuotes = () => apiFetch("/market/quotes");

// Courbe d'un actif. range : "5m" | "1h" | "24h".
// Fonctionne pour les 4 actifs natifs ET les paires Binance arbitraires (ex. ETHUSDT).
export const getHistory = (symbol, range = "5m") =>
  apiFetch("/market/history", { query: { symbol, range } });

// Recherche d'actifs dans un marché : "crypto" (Binance) ou
// "stock" | "commodity" | "forex" (catalogue local côté backend).
export const searchSymbols = (q, market = "crypto") =>
  apiFetch("/market/search", { query: { q, market } });

// Prix spot en temps réel d'une paire Binance arbitraire (ex. ETHUSDT).
export const getSpotPrice = (symbol) =>
  apiFetch("/market/spot", { query: { symbol } });

// Analyse technique d'un actif (RSI, SMA 20/50, ATR, supports/résistances), calculée par le serveur.
// range : "1m" | "3m" | "6m" (fenêtre de bougies journalières).
export const getMarketIndicators = (symbol, range = "6m") =>
  apiFetch("/market/indicators", { query: { symbol, range } });

// Actualités réelles d'un actif ou d'un marché (source externe configurable côté serveur).
// Sans clé ou source en panne, la réponse porte status "not_configured" ou "unavailable" (jamais de fausse news).
export const getMarketNews = (symbol) =>
  apiFetch("/market/news", { query: symbol ? { symbol } : undefined });

// Backtest pédagogique d'une stratégie simple (achat-conservation ou allocation cible), calculé par le serveur.
// params : { source: "historique" | "scenario", strategy: "buy_hold" | "target_allocation", reserve?, rebalance?, symbols?: string[] }
// Lecture seule : aucun ordre n'est passé et le portefeuille n'est pas modifié.
export const getMarketBacktest = ({ symbols, ...params } = {}) =>
  apiFetch("/market/backtest", {
    query: { ...params, ...(symbols?.length ? { symbols: symbols.join(",") } : {}) },
  });

// Bougies journalières réelles d'un actif (ouverture, plus haut, plus bas, clôture) pour le graphique en chandeliers.
// range : "1m" | "3m" | "6m". Sans historique, la réponse porte available:false (aucune bougie inventée).
export const getMarketCandles = (symbol, range = "6m") =>
  apiFetch("/market/candles", { query: { symbol, range } });
