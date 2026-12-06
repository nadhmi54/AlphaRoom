import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LiveChart from "./LiveChart.jsx";
import { getMarketCandles } from "../../../services/marketService.js";

vi.mock("../../../services/marketService.js", () => ({ getMarketCandles: vi.fn() }));

const points = Array.from({ length: 30 }, (_, i) => ({ t: 1_700_000_000_000 + i * 1000, price: 20 + i * 0.01 }));
const daily = {
  available: true,
  symbol: "XAU/USD",
  interval: "day",
  source: "Yahoo Finance",
  candles: [
    { t: "2026-10-06", open: 20, high: 21, low: 19.5, close: 20.5 },
    { t: "2026-10-07", open: 20.5, high: 21.2, low: 20.1, close: 21 },
  ],
};

beforeEach(() => {
  vi.mocked(getMarketCandles).mockReset();
});

describe("LiveChart — bougies journalières", () => {
  it("avec un actif, affiche par défaut les vraies bougies journalières et leur source", async () => {
    vi.mocked(getMarketCandles).mockResolvedValue(daily);
    render(<LiveChart points={points} symbol="XAU/USD" />);
    await waitFor(() => expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("Journalier"));
    expect(getMarketCandles).toHaveBeenCalledWith("XAU/USD", "6m");
    expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("07/10/2026");
    expect(screen.getByText(/source Yahoo Finance/)).toBeInTheDocument();
  });

  it("historique indisponible : le dit et retombe sur les bougies en direct, sans inventer de journalières", async () => {
    vi.mocked(getMarketCandles).mockResolvedValue({ available: false, reason: "Historique indisponible pour le moment." });
    render(<LiveChart points={points} symbol="XAU/USD" />);
    expect(await screen.findByText(/Bougies journalières indisponibles/)).toHaveTextContent(/Historique indisponible pour le moment/);
    expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("5s");
    expect(screen.getByTestId("ohlc-bar")).not.toHaveTextContent("Journalier");
  });

  it("serveur sans la route (404) : retombe aussi sur le direct au lieu d'un cadre vide", async () => {
    vi.mocked(getMarketCandles).mockRejectedValue(Object.assign(new Error("Not found"), { status: 404 }));
    render(<LiveChart points={points} symbol="BTCUSDT" />);
    expect(await screen.findByText(/Bougies journalières indisponibles/)).toBeInTheDocument();
    expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("5s");
  });

  it("un intervalle court repasse sur le direct sans appeler l'historique", async () => {
    vi.mocked(getMarketCandles).mockResolvedValue(daily);
    render(<LiveChart points={points} symbol="XAU/USD" />);
    await waitFor(() => expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("Journalier"));
    fireEvent.click(screen.getByRole("button", { name: "5s" }));
    expect(screen.getByTestId("ohlc-bar")).toHaveTextContent("5s");
    expect(getMarketCandles).toHaveBeenCalledTimes(1);
  });
});
