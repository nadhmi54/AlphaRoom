import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TargetAllocationView from "./TargetAllocationView.jsx";

const base = {
  totalValue: 100000,
  cashValue: 100000,
  cashPercent: 100,
  reservePercent: 10,
  cashGapPercent: 90,
  capPercent: 30,
  tolerancePoints: 2,
  status: "empty",
  summary: "Aucune position : le portefeuille est entièrement en cash.",
  pockets: [
    { pocket: "commodities", label: "Matières premières (hors pétrole)", targetPercent: 30, currentPercent: 0, gapPercent: -30, deltaValue: 30000, status: "underweight", assets: [] },
    { pocket: "tech", label: "Actions technologiques", targetPercent: 30, currentPercent: 0, gapPercent: -30, deltaValue: 30000, status: "underweight", assets: [] },
    { pocket: "oil", label: "Pétrole", targetPercent: 30, currentPercent: 0, gapPercent: -30, deltaValue: 30000, status: "underweight", assets: [] },
  ],
  outsidePockets: { value: 0, percent: 0, symbols: [] },
  assets: [],
  suggestions: [],
  fundingShortfall: 0,
  assumptions: ["Règle par défaut."],
  disclaimer: "Cible pédagogique, pas un portefeuille « optimal ».",
};

describe("TargetAllocationView", () => {
  it("chargement, erreur et indisponibilité sans cible", () => {
    const { rerender } = render(<TargetAllocationView target={null} loading />);
    expect(screen.getByText(/Calcul de la cible/)).toBeInTheDocument();
    rerender(<TargetAllocationView target={null} error="Serveur injoignable." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Serveur injoignable.");
    rerender(<TargetAllocationView target={null} />);
    expect(screen.getByText(/indisponible pour le moment/)).toBeInTheDocument();
  });

  it("portefeuille vide : phrase pédagogique, trois poches, aucun actif, aucune suggestion", () => {
    render(<TargetAllocationView target={base} />);
    expect(screen.getByRole("status")).toHaveTextContent("Aucune position");
    expect(screen.getByTestId("target-row-oil")).toHaveTextContent("sous-poche des matières premières");
    expect(screen.getByText("Aucun actif détenu.")).toBeInTheDocument();
    expect(screen.getByTestId("no-suggestion")).toBeInTheDocument();
    expect(screen.getByText(/Cible pédagogique · non optimale/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /métriques de risque/i })).not.toBeInTheDocument();
  });

  it("alerte de concentration en rôle « alert » et ligne hors poches", () => {
    render(
      <TargetAllocationView
        target={{
          ...base,
          status: "concentrated",
          summary: "AAPL dépasse le plafond de 30 % par actif.",
          outsidePockets: { value: 20000, percent: 20, symbols: ["BTC/USDT"] },
          assets: [{ symbol: "AAPL", pocket: "tech", value: 50000, weightPercent: 50, capPercent: 30, overCap: true, excessValue: 20000 }],
        }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("AAPL dépasse le plafond");
    expect(screen.getByTestId("target-row-outside")).toHaveTextContent("BTC/USDT");
    expect(screen.getByTestId("asset-cap-AAPL")).toHaveTextContent(/alléger d’environ/);
  });

  it("signale le manque de cash pour financer les achats suggérés", () => {
    render(<TargetAllocationView target={{ ...base, fundingShortfall: 12000 }} />);
    expect(screen.getByText(/dépassent de .*12.*000.* le cash disponible/)).toBeInTheDocument();
  });
});
