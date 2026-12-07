import { useMemo, useState } from "react";
import {
  DEFAULT_INTERVAL,
  PERFORMANCE_INTERVALS,
  buildCandles,
} from "./performanceCandles.js";

const WIDTH = 960;
const HEIGHT = 280;
const PLOT = { left: 14, right: 874, top: 18, bottom: 238 };
const GREEN = "#3fd1a0";
const RED = "#ff6b7a";

const timeLabel = (timeSec) =>
  new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(timeSec * 1000),
  );

const priceLabel = (value) =>
  new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(value);

function makePlot(candles) {
  if (!candles.length) return null;

  const sourceLow = Math.min(...candles.map((candle) => candle.low));
  const sourceHigh = Math.max(...candles.map((candle) => candle.high));
  const sourceRange = sourceHigh - sourceLow;
  const padding = (sourceRange || Math.max(Math.abs(sourceHigh) * 0.0001, 1)) * 0.12;
  const min = sourceLow - padding;
  const max = sourceHigh + padding;
  const plotHeight = PLOT.bottom - PLOT.top;
  const plotWidth = PLOT.right - PLOT.left;
  const y = (value) => PLOT.bottom - ((value - min) / (max - min)) * plotHeight;
  const step = plotWidth / candles.length;
  const bodyWidth = Math.max(4, Math.min(18, step * 0.58));

  return {
    min,
    max,
    y,
    items: candles.map((candle, index) => {
      const center = PLOT.left + step * (index + 0.5);
      const openY = y(candle.open);
      const closeY = y(candle.close);
      return {
        candle,
        center,
        highY: y(candle.high),
        lowY: y(candle.low),
        bodyY: Math.min(openY, closeY),
        bodyHeight: Math.max(2, Math.abs(closeY - openY)),
        bodyWidth,
        color: candle.close >= candle.open ? GREEN : RED,
      };
    }),
  };
}

function PerformanceCandlePlot({ candles, referenceValue, onSelect }) {
  const plot = useMemo(() => makePlot(candles), [candles]);
  if (!plot) return null;

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = plot.max - ((plot.max - plot.min) * index) / 4;
    return { value, y: PLOT.top + ((PLOT.bottom - PLOT.top) * index) / 4 };
  });
  const referenceVisible =
    Number.isFinite(referenceValue) && referenceValue >= plot.min && referenceValue <= plot.max;
  const timeIndices = [...new Set([0, Math.floor((candles.length - 1) / 2), candles.length - 1])];

  return (
    <div className="pf-candle-plot" data-testid="performance-candle-plot">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${candles.length} bougie${candles.length > 1 ? "s" : ""} de la valeur du portefeuille`}
      >
        {ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={tick.y}
              y2={tick.y}
              className="pf-candle-grid"
            />
            <text x="890" y={tick.y + 4} className="pf-candle-axis">
              {priceLabel(tick.value)}
            </text>
          </g>
        ))}

        {referenceVisible && (
          <>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={plot.y(referenceValue)}
              y2={plot.y(referenceValue)}
              className="pf-candle-reference"
            />
            <text x="890" y={plot.y(referenceValue) - 5} className="pf-candle-axis">
              Capital
            </text>
          </>
        )}

        {plot.items.map((item) => (
          <g
            key={item.candle.time}
            className="pf-candle"
            onMouseEnter={() => onSelect(item.candle.time)}
          >
            <line
              x1={item.center}
              x2={item.center}
              y1={item.highY}
              y2={item.lowY}
              stroke={item.color}
              strokeWidth="2"
            />
            <rect
              x={item.center - item.bodyWidth / 2}
              y={item.bodyY}
              width={item.bodyWidth}
              height={item.bodyHeight}
              fill={item.color}
              rx="1"
            />
          </g>
        ))}

        {timeIndices.map((index) => (
          <text
            key={candles[index].time}
            x={PLOT.left + ((index + 0.5) / candles.length) * (PLOT.right - PLOT.left)}
            y="265"
            textAnchor="middle"
            className="pf-candle-axis"
          >
            {timeLabel(candles[index].time)}
          </text>
        ))}
      </svg>
    </div>
  );
}

/**
 * Courbe de la valeur du portefeuille en chandeliers japonais.
 *
 * Chaque point de la séance est une cotation de la valeur ; l'agrégation OHLC
 * par intervalle produit des bougies vertes (clôture ≥ ouverture) ou rouges.
 * Le sélecteur 1 min / 5 min / 15 min / 1 h permet de lisser plus ou moins.
 */
export default function PerformanceCandles({ samples = [], referenceValue }) {
  const [interval, setIntervalKey] = useState(DEFAULT_INTERVAL);
  const [hoveredTime, setHoveredTime] = useState(null);

  const candles = useMemo(() => buildCandles(samples, interval), [samples, interval]);
  const activeCandle =
    candles.find((candle) => candle.time === hoveredTime) ?? candles[candles.length - 1];

  const priceLines = referenceValue
    ? [{ price: referenceValue, label: `Capital de départ ${referenceValue} $` }]
    : [];

  const emptyText =
    samples.length === 0
      ? "Aucune donnée de séance : un premier point est enregistré dès qu’un ordre est passé."
      : "Pas encore assez de points pour dessiner une bougie sur cet intervalle : choisissez un pas plus fin ou attendez le prochain relevé.";

  return (
    <section className="m1-card pf-chart" aria-label="Bougies de la séance">
      <div className="m1-card-heading">
        <div>
          <span className="ck-eyebrow">SÉANCE DU JOUR</span>
          <h3>Valeur du portefeuille</h3>
        </div>
        <div className="pf-intervals" role="group" aria-label="Intervalle des bougies">
          {PERFORMANCE_INTERVALS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="pf-interval"
              aria-pressed={item.key === interval}
              onClick={() => setIntervalKey(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {activeCandle && (
        <div className="pf-candle-ohlc" aria-live="polite">
          <strong>{timeLabel(activeCandle.time)}</strong>
          <span>O&nbsp; {priceLabel(activeCandle.open)} $</span>
          <span>H&nbsp; {priceLabel(activeCandle.high)} $</span>
          <span>L&nbsp; {priceLabel(activeCandle.low)} $</span>
          <span>C&nbsp; {priceLabel(activeCandle.close)} $</span>
        </div>
      )}

      {candles.length ? (
        <PerformanceCandlePlot
          candles={candles}
          referenceValue={priceLines[0]?.price}
          onSelect={setHoveredTime}
        />
      ) : (
        <div className="pf-candle-empty" data-testid="performance-candle-plot">
          {emptyText}
        </div>
      )}
    </section>
  );
}
