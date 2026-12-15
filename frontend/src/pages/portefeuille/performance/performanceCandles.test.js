import { describe, expect, it } from "vitest";
import {
  DEFAULT_INTERVAL,
  PERFORMANCE_INTERVALS,
  buildCandles,
  intervalSeconds,
} from "./performanceCandles.js";

describe("PERFORMANCE_INTERVALS", () => {
  it("propose 1 min, 5 min, 15 min et 1 h", () => {
    expect(PERFORMANCE_INTERVALS.map((item) => item.key)).toEqual(["1m", "5m", "15m", "1h"]);
    expect(intervalSeconds("1h")).toBe(3600);
    expect(DEFAULT_INTERVAL).toBe("5m");
  });

  it("retombe sur 5 minutes si l'intervalle est inconnu", () => {
    expect(intervalSeconds("42m")).toBe(300);
  });
});

describe("buildCandles", () => {
  const samples = [
    { t: 0, value: 100 },
    { t: 30, value: 105 },
    { t: 60, value: 102 },
    { t: 120, value: 110 },
  ];

  it("regroupe les points en bougies OHLC sur l'intervalle demandé", () => {
    expect(buildCandles(samples, "1m")).toEqual([
      { time: 0, open: 100, high: 105, low: 100, close: 105 },
      { time: 60, open: 102, high: 102, low: 102, close: 102 },
      { time: 120, open: 110, high: 110, low: 110, close: 110 },
    ]);
  });

  it("élargit les fenêtres avec un intervalle plus grand", () => {
    const candles = buildCandles(samples, "5m");
    expect(candles).toHaveLength(1);
    expect(candles[0]).toEqual({ time: 0, open: 100, high: 110, low: 100, close: 110 });
  });

  it("renvoie une liste vide sans point", () => {
    expect(buildCandles([], "1m")).toEqual([]);
  });
});
