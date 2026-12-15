import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PerformanceDashboard from "./PerformanceDashboard.jsx";
import { getPerformanceSession } from "../../../services/performanceService.js";

vi.mock("../../../services/performanceService.js", () => ({
  getPerformanceSession: vi.fn(),
}));

const buildSession = (overrides = {}) => ({
  asOf: "2026-12-06",
  observations: 12,
  requiredObservations: 1,
  totalValue: 100000,
  volatility: 0.004,
  maxDrawdown: 0.05,
  var95: 0.02,
  sharpeRatio: 1.4,
  samples: [
    { t: 1796558400, value: 100000 },
    { t: 1796558460, value: 100200 },
    { t: 1796558520, value: 95000 },
  ],
  ...overrides,
});

describe("PerformanceDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPerformanceSession.mockResolvedValue(buildSession());
  });

  it("affiche les indicateurs de séance, leur explication et leur formule", async () => {
    render(<PerformanceDashboard portfolioId="pf1" initialCash={100000} />);

    await screen.findByText("Volatilité de séance");
    expect(screen.getByText("Max drawdown")).toBeInTheDocument();
    expect(screen.getByText("VaR 95 %")).toBeInTheDocument();
    expect(screen.getByText("Ratio de Sharpe")).toBeInTheDocument();

    expect(screen.getByText("0,40 %")).toBeInTheDocument();
    expect(screen.getByText(/variations observées représentent environ/)).toBeInTheDocument();
    expect(screen.getAllByText("Comment c’est calculé")).toHaveLength(4);
    expect(screen.getByText(/quantile 5 % des rendements observés/)).toBeInTheDocument();
    const plot = screen.getByTestId("performance-candle-plot");
    expect(plot.querySelector("svg")).toBeInTheDocument();
    expect(plot.querySelectorAll("rect")).toHaveLength(1);
    expect(getPerformanceSession).toHaveBeenCalledWith("pf1");
    fireEvent.click(screen.getByRole("button", { name: "1 min" }));
    expect(plot.querySelectorAll("rect")).toHaveLength(3);
  });

  it("affiche les indicateurs calculables dès le premier trade sans seuil de dix relevés", async () => {
    getPerformanceSession.mockResolvedValue(
      buildSession({
        observations: 1,
        volatility: null,
        maxDrawdown: 0,
        var95: null,
        sharpeRatio: null,
        samples: [{ t: 1796558400, value: 100000 }],
      }),
    );

    render(<PerformanceDashboard portfolioId="pf1" initialCash={100000} />);

    await screen.findByText("Volatilité de séance");
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.getByText("0,00 %")).toBeInTheDocument();
    expect(screen.getAllByText(/Trois relevés sont nécessaires/)).toHaveLength(2);
    expect(screen.getByText(/Deux relevés sont nécessaires/)).toBeInTheDocument();
    expect(screen.queryByText(/10 relevés/)).not.toBeInTheDocument();
  });

  it("n’utilise pas de chiffres quotidiens si le chargement intraday échoue", async () => {
    getPerformanceSession.mockRejectedValue(new Error("Internal server error"));

    render(<PerformanceDashboard portfolioId="pf1" initialCash={100000} />);

    await screen.findByRole("status");
    expect(
      screen.getByText(/migration « performance_intraday_values » a été appliquée/),
    ).toBeInTheDocument();
    expect(screen.getByTestId("performance-candle-plot")).toHaveTextContent(
      "Aucune donnée de séance",
    );
  });

  it("expose le sélecteur 1 min / 5 min / 15 min / 1 h des bougies", async () => {
    render(<PerformanceDashboard portfolioId="pf1" initialCash={100000} />);
    await screen.findByText("Volatilité de séance");

    const hour = screen.getByRole("button", { name: "1 h" });
    expect(screen.getByRole("button", { name: "1 min" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5 min" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "15 min" })).toBeInTheDocument();

    expect(hour).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(hour);
    expect(hour).toHaveAttribute("aria-pressed", "true");
  });

  it("invite à passer un premier ordre sans portefeuille", () => {
    render(<PerformanceDashboard />);

    expect(screen.getByText(/passez un premier ordre/)).toBeInTheDocument();
    expect(getPerformanceSession).not.toHaveBeenCalled();
  });
});
