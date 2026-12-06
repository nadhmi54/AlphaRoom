import { apiFetch } from "./apiClient.js";

// Module M2 — Positions & répartition (lecture seule).
// status : "open" | "closed" | "all"
export const getPositions = (status = "all") =>
  apiFetch("/portfolio/positions", { query: { status } });

export const getAllocation = () => apiFetch("/portfolio/allocation");

export const updatePositionProtection = (symbol, protection) =>
  apiFetch("/portfolio/positions/protection", {
    method: "PATCH",
    body: { symbol, ...protection },
  });

// Allocation cible par poche (matières premières / tech / pétrole) vs actuelle, plafond par actif
// et suggestions de rééquilibrage (jamais exécutées). Paramètres facultatifs, en % :
// { cap, reserve, commodities, tech, oil }.
export const getTargetAllocation = (params = {}) =>
  apiFetch("/portfolio/allocation/target", { query: params });
