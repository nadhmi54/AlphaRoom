import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HistoryPanel from "./HistoryPanel.jsx";

const assets = [{ symbol: "AAPL", unit: "action" }];
const filters = { symbol: "", side: "", from: "", to: "" };

const account = {
  history: { page: 1, pageSize: 20, total: 2, pages: 1 },
  executions: [
    {
      id: "e2", symbol: "AAPL", side: "sell", quantity: 15, price: 130, amount: 1950, executedAt: "2026-10-24T18:02:00Z",
      realizedPnl: 300, cashBefore: 97800, cashAfter: 99750, positionBefore: 20, positionAfter: 5, averagePriceAfter: 110,
    },
    {
      id: "e1", symbol: "AAPL", side: "buy", quantity: 10, price: 100, amount: 1000, executedAt: "2026-10-24T18:00:00Z",
      realizedPnl: 0, cashBefore: 100000, cashAfter: 99000, positionBefore: 0, positionAfter: 10, averagePriceAfter: 100,
    },
  ],
};

function renderPanel(acc = account) {
  return render(
    <HistoryPanel account={acc} assets={assets} filters={filters} onFilter={vi.fn()} onClear={vi.fn()} page={1} onPage={vi.fn()} loading={false} onRefresh={vi.fn()} />,
  );
}

describe("HistoryPanel — exécutions du moteur", () => {
  it("annonce le moteur d’exécution et rappelle qu’aucun ordre réel n’est envoyé", () => {
    renderPanel();
    expect(screen.getByRole("heading", { name: /Exécutions du moteur \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/moteur d’exécution/);
    expect(screen.getByRole("note")).toHaveTextContent(/aucun ordre n’est envoyé sur un marché réel/);
    expect(screen.getByRole("note")).toHaveTextContent(/Aucun achat n’est déclenché automatiquement/);
  });

  it("montre cash avant / après, quantité, prix, position résultante et P&L pour chaque exécution", () => {
    renderPanel();
    const rows = screen.getAllByRole("row").slice(1);
    const sell = within(rows[0]);
    expect(sell.getByText("Vente")).toBeInTheDocument();
    expect(sell.getByTestId("exec-cash-before")).toHaveTextContent(/97\s800/);
    expect(sell.getByTestId("exec-cash-after")).toHaveTextContent(/99\s750/);
    expect(sell.getByTestId("exec-position")).toHaveTextContent(/5 action · PM/);
    expect(rows[0]).toHaveTextContent(/130/);
    expect(rows[0]).toHaveTextContent(/300/);
    const buy = within(rows[1]);
    expect(buy.getByTestId("exec-cash-after")).toHaveTextContent(/99\s000/);
    expect(buy.getByTestId("exec-position")).toHaveTextContent(/10 action/);
  });

  it("position soldée : l’indique au lieu d’une quantité nulle", () => {
    renderPanel({ ...account, executions: [{ ...account.executions[0], positionAfter: 0, averagePriceAfter: 0 }] });
    expect(screen.getByTestId("exec-position")).toHaveTextContent("Position soldée");
  });

  it("anciennes réponses sans journal : tirets, pas de valeur inventée", () => {
    const legacy = { ...account.executions[1] };
    for (const key of ["cashBefore", "cashAfter", "positionBefore", "positionAfter", "averagePriceAfter"]) delete legacy[key];
    renderPanel({ ...account, executions: [legacy] });
    expect(screen.getByTestId("exec-cash-before")).toHaveTextContent("—");
    expect(screen.getByTestId("exec-position")).toHaveTextContent("—");
  });

  it("sans exécution : message vide", () => {
    renderPanel({ history: { total: 0, pages: 0 }, executions: [] });
    expect(screen.getByText(/Aucune opération pour l’instant/)).toBeInTheDocument();
  });
});
