import { describe, expect, it } from "vitest";
import { buildInsights } from "./performanceInsights.js";

const session = {
  observations: 12,
  requiredObservations: 1,
  totalValue: 100000,
  volatility: 0.004,
  maxDrawdown: 0.05,
  var95: 0.02,
  sharpeRatio: 1.4,
  samples: [
    { t: 100, value: 100000 },
    { t: 200, value: 100200 },
    { t: 300, value: 95000 },
  ],
};

describe("indicateurs intraday expliqués", () => {
  it("explique les quatre valeurs depuis les relevés de séance avec les montants associés", () => {
    const insights = buildInsights(session);

    expect(insights.map(({ key }) => key)).toEqual([
      "volatility",
      "maxDrawdown",
      "var95",
      "sharpeRatio",
    ]);
    expect(insights.every(({ available }) => available)).toBe(true);
    expect(insights[0].display).toBe("0,40 %");
    expect(insights[0].explanation).toMatch(/400,00/);
    expect(insights[1].explanation).toMatch(/5.*200,00/);
    expect(insights[2].explanation).toMatch(/2.*000,00/);
    expect(insights[3].formula).toMatch(/sans unité/);
  });

  it("rend disponible chaque indicateur dès que ses données sont suffisantes", () => {
    const insights = buildInsights({
      observations: 1,
      totalValue: 100000,
      volatility: null,
      maxDrawdown: 0,
      var95: null,
      sharpeRatio: null,
      samples: [{ t: 100, value: 100000 }],
    });

    expect(insights.map(({ available }) => available)).toEqual([false, true, false, false]);
    expect(insights[1].display).toBe("0,00 %");
    expect(insights[0].pendingHint).toMatch(/Trois relevés/);
    expect(insights[2].pendingHint).toMatch(/Deux relevés/);
  });
});
