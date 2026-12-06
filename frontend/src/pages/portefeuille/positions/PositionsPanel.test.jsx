import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PositionsPanel from "./PositionsPanel.jsx";
import { getAllocation, getPositions, getTargetAllocation } from "../../../services/positionsService.js";
import { ApiError } from "../../../services/apiClient.js";
import { updatePositionProtection } from "../../../services/positionsService.js";
import { closePosition } from "../../../services/orderBookService.js";

vi.mock("../../../services/positionsService.js", () => ({
  getPositions: vi.fn(),
  getAllocation: vi.fn(),
  getTargetAllocation: vi.fn(),
  updatePositionProtection: vi.fn(),
}));

vi.mock("../../../services/orderBookService.js", () => ({
  closePosition: vi.fn(),
}));

const positionsResponse = {
  currency: "USD",
  summary: {
    openCount: 1,
    closedCount: 1,
    marketValue: 21000,
    unrealizedPnl: 1000,
    realizedPnl: -250.5,
    winningCycles: 0,
    losingCycles: 1,
  },
  open: [
    {
      symbol: "AAPL",
      quantity: 100,
      averagePrice: 200,
      currentPrice: 210,
      priceAvailable: true,
      marketValue: 21000,
      costBasis: 20000,
      unrealizedPnl: 1000,
      unrealizedPercent: 5,
      weightPercent: 21,
      realizedPnl: 0,
      openedAt: "2026-10-01T10:00:00Z",
    },
  ],
  closed: [
    {
      symbol: "BTC/USD",
      status: "closed",
      openedAt: "2026-10-02T10:00:00Z",
      closedAt: "2026-10-03T10:00:00Z",
      quantity: 0,
      averagePrice: 0,
      averageBuyPrice: 60000,
      averageSellPrice: 59000,
      realizedPnl: -250.5,
      returnPercent: -1.67,
    },
  ],
};

const allocationResponse = (overrides = {}) => ({
  currency: "USD",
  totalValue: 100000,
  cashValue: 79000,
  investedValue: 21000,
  thresholdPercent: 30,
  slices: [
    { key: "CASH", kind: "cash", value: 79000, weightPercent: 79, concentrated: false },
    { key: "AAPL", kind: "asset", value: 21000, weightPercent: 21, concentrated: false },
  ],
  concentratedSymbols: [],
  largestAssetWeightPercent: 21,
  status: "ok",
  message: "Portefeuille bien réparti.",
  ...overrides,
});

const targetResponse = (overrides = {}) => ({
  currency: "USD",
  totalValue: 100000,
  cashValue: 55000,
  cashPercent: 55,
  reservePercent: 10,
  cashGapPercent: 45,
  capPercent: 30,
  tolerancePoints: 2,
  customTargets: false,
  status: "rebalance",
  summary: "Ton portefeuille s'écarte de la cible, surtout sur « Pétrole ».",
  pockets: [
    { pocket: "commodities", label: "Matières premières (hors pétrole)", targetPercent: 30, currentPercent: 0, gapPercent: -30, currentValue: 0, targetValue: 30000, deltaValue: 30000, status: "underweight", assets: [] },
    { pocket: "tech", label: "Actions technologiques", targetPercent: 30, currentPercent: 45, gapPercent: 15, currentValue: 45000, targetValue: 30000, deltaValue: -15000, status: "overweight", assets: [{ symbol: "AAPL", value: 45000, weightPercent: 45 }] },
    { pocket: "oil", label: "Pétrole", targetPercent: 30, currentPercent: 0, gapPercent: -30, currentValue: 0, targetValue: 30000, deltaValue: 30000, status: "underweight", assets: [] },
  ],
  outsidePockets: { value: 0, percent: 0, symbols: [] },
  assets: [{ symbol: "AAPL", pocket: "tech", value: 45000, weightPercent: 45, capPercent: 30, overCap: true, excessValue: 15000 }],
  concentratedSymbols: ["AAPL"],
  suggestions: [
    { action: "sell", reason: "asset_cap", pocket: "tech", amount: 15000, unallocated: 0, text: "AAPL pèse 45 % du portefeuille, au-dessus du plafond de 30 % : alléger.", legs: [{ symbol: "AAPL", amount: 15000, quantity: 75, price: 200, newPosition: false }] },
    { action: "buy", reason: "pocket_underweight", pocket: "oil", amount: 30000, unallocated: 0, text: "Pétrole ne représente que 0 % du portefeuille : renforcer.", legs: [{ symbol: "WTI/USD", amount: 30000, quantity: 375, price: 80, newPosition: true }] },
  ],
  availableCash: 70000,
  fundingShortfall: 0,
  assumptions: ["Règle par défaut : réserve de cash 10 %."],
  disclaimer: "Cible pédagogique, pas un portefeuille « optimal ».",
  ...overrides,
});

describe("PositionsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPositions.mockResolvedValue(positionsResponse);
    getAllocation.mockResolvedValue(allocationResponse());
    getTargetAllocation.mockResolvedValue(targetResponse());
    updatePositionProtection.mockResolvedValue({});
    closePosition.mockResolvedValue({});
  });

  it("affiche le résumé et les positions ouvertes avec leur P&L latent", async () => {
    render(<PositionsPanel refreshKey={1} assets={[{ symbol: "AAPL", name: "Apple", unit: "action" }]} />);

    const row = (await screen.findByText("Apple")).closest("tr");
    expect(within(row).getByText("AAPL")).toBeInTheDocument();
    expect(within(row).getByText(/\+.*1\s?000,00/)).toHaveClass("is-positive", { exact: false });
    expect(screen.getByText("Portefeuille bien réparti.")).toBeInTheDocument();
    expect(getPositions).toHaveBeenCalledWith("all");
  });

  it("colore la perte réalisée en négatif sur l'onglet des positions fermées", async () => {
    render(<PositionsPanel refreshKey={1} />);
    await screen.findByText("AAPL");

    fireEvent.click(screen.getByRole("tab", { name: /Fermées/ }));

    const row = screen.getByText("BTC/USD").closest("tr");
    expect(within(row).getAllByText(/250,50/)[0].closest("td")).toHaveClass("is-negative");
    expect(within(row).getByText(/-1,67 %/)).toBeInTheDocument();
  });

  it("affiche l'alerte de concentration quand le backend la déclenche", async () => {
    getAllocation.mockResolvedValue(
      allocationResponse({
        status: "warning",
        message: "AAPL représente 45 % du portefeuille.",
        concentratedSymbols: ["AAPL"],
        slices: [
          { key: "CASH", kind: "cash", value: 55000, weightPercent: 55, concentrated: false },
          { key: "AAPL", kind: "asset", value: 45000, weightPercent: 45, concentrated: true },
        ],
      }),
    );
    render(<PositionsPanel refreshKey={1} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("AAPL représente 45 %");
    fireEvent.click(screen.getByRole("tab", { name: "Répartition" }));
    expect(screen.getByText("Concentré")).toBeInTheDocument();
  });

  it("explique quoi faire quand il n'y a aucune position", async () => {
    getPositions.mockResolvedValue({
      currency: "USD",
      summary: { openCount: 0, closedCount: 0, marketValue: 0, unrealizedPnl: 0, realizedPnl: 0, winningCycles: 0, losingCycles: 0 },
      open: [],
      closed: [],
    });
    getAllocation.mockResolvedValue(allocationResponse({ status: "empty", slices: [], totalValue: 100000 }));
    render(<PositionsPanel refreshKey={1} />);

    expect(await screen.findByText(/Aucune position ouverte/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Fermées/ }));
    expect(screen.getByText(/Aucune position fermée/)).toBeInTheDocument();
  });

  it("recharge les données quand refreshKey change", async () => {
    const { rerender } = render(<PositionsPanel refreshKey={1} />);
    await screen.findByText("AAPL");
    rerender(<PositionsPanel refreshKey={2} />);
    await waitFor(() => expect(getPositions).toHaveBeenCalledTimes(2));
  });

  it("invite à se connecter sur une erreur 401", async () => {
    getPositions.mockRejectedValue(new ApiError(401, "Unauthorized"));
    render(<PositionsPanel refreshKey={1} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Connectez-vous");
  });

  it("enregistre les protections de la position puis resynchronise le portefeuille", async () => {
    const onExecuted = vi.fn();
    render(<PositionsPanel refreshKey={1} onExecuted={onExecuted} />);
    await screen.findByText("AAPL");

    fireEvent.click(screen.getByText("Protections"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Stop-loss AAPL" }), {
      target: { value: "190" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Take-profit AAPL" }), {
      target: { value: "240" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(updatePositionProtection).toHaveBeenCalledWith("AAPL", {
        stopLoss: 190,
        takeProfit: 240,
      }),
    );
    expect(onExecuted).toHaveBeenCalledOnce();
  });

  it("demande confirmation avant la fermeture au marché", async () => {
    const onExecuted = vi.fn();
    render(<PositionsPanel refreshKey={1} onExecuted={onExecuted} />);
    await screen.findByText("AAPL");

    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Vendre toute la position AAPL");
    fireEvent.click(screen.getByRole("button", { name: "Confirmer la fermeture" }));

    await waitFor(() => expect(closePosition).toHaveBeenCalledWith("AAPL"));
    expect(onExecuted).toHaveBeenCalledOnce();
  });

  it("onglet Répartition : tableau « Cible vs actuel », plafond par actif et suggestions (sans ordre passé)", async () => {
    render(<PositionsPanel refreshKey={1} />);
    await screen.findByText("AAPL");
    fireEvent.click(screen.getByRole("tab", { name: "Répartition" }));

    const tech = await screen.findByTestId("target-row-tech");
    expect(within(tech).getByText(/Actions technologiques/)).toBeInTheDocument();
    expect(within(tech).getByText("Sur-pondérée")).toBeInTheDocument();
    expect(within(tech).getByText("+15 pt")).toBeInTheDocument();
    expect(within(screen.getByTestId("target-row-oil")).getByText("Sous-pondérée")).toBeInTheDocument();
    expect(screen.getByTestId("target-row-cash")).toHaveTextContent("10 %");
    expect(screen.getByTestId("asset-cap-AAPL")).toHaveTextContent(/Au-dessus du plafond/);
    expect(screen.getByText(/Aucun ordre n’est passé/)).toBeInTheDocument();
    expect(screen.getByText(/nouvelle ligne/)).toBeInTheDocument();
    expect(closePosition).not.toHaveBeenCalled();
  });

  it("une erreur de l'allocation cible ne cache ni les positions ni le donut", async () => {
    getTargetAllocation.mockRejectedValue(new Error("Cible indisponible."));
    render(<PositionsPanel refreshKey={1} />);
    expect(await screen.findByText("AAPL")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Répartition" }));
    expect(await screen.findByText("Cible indisponible.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Répartition du portefeuille/ })).toBeInTheDocument();
  });

  it("le bouton « Voir les métriques de risque » ouvre l'onglet Risque de la page", async () => {
    const onOpenRisk = vi.fn();
    render(<PositionsPanel refreshKey={1} onOpenRisk={onOpenRisk} />);
    await screen.findByText("AAPL");
    fireEvent.click(screen.getByRole("tab", { name: "Répartition" }));
    fireEvent.click(await screen.findByRole("button", { name: /métriques de risque/i }));
    expect(onOpenRisk).toHaveBeenCalledOnce();
  });
});
