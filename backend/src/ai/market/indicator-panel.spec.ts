import { describe, expect, it } from 'vitest';
import { ATR_PERIOD, INDICATOR_RANGES, buildIndicatorPanel, marketIndicatorsFor, priceUnitFor } from './indicator-panel.js';
import { atr, levels, rsi, sma } from './indicators.js';
import { candlesFrom, trending } from './test-data.js';

const noisy = (n: number, base = 100) => Array.from({ length: n }, (_, i) => base + Math.sin(i / 2) * 3 + i * 0.05);

describe('panneau d’analyse technique', () => {
  it('reprend EXACTEMENT les résultats de indicators.ts (aucune formule dupliquée)', () => {
    const candles = candlesFrom(noisy(80));
    const closes = candles.map((c) => c.close);
    const panel = buildIndicatorPanel(candles, { roundPrice: (v) => v });
    expect(panel.indicators.rsi14.value).toBeCloseTo(Math.round(rsi(closes, 14)! * 10) / 10, 10);
    expect(panel.indicators.sma20.value).toBe(sma(closes, 20));
    expect(panel.indicators.sma50.value).toBe(sma(closes, 50));
    expect(panel.indicators.atr14.value).toBe(atr(candles, 14));
    expect(panel.indicators.support20.value).toBe(levels(candles, 20)!.support);
    expect(panel.indicators.resistance20.value).toBe(levels(candles, 20)!.resistance);
    expect(Object.values(panel.indicators).every((v) => v.status === 'ok')).toBe(true);
    expect(panel.candles).toBe(80);
  });

  it('« données insuffisantes » plutôt qu’une valeur inventée : SMA 50 absente avec 30 bougies', () => {
    const panel = buildIndicatorPanel(candlesFrom(noisy(30)));
    expect(panel.indicators.sma50).toMatchObject({ status: 'insufficient', value: null, required: 50, available: 30 });
    expect(panel.indicators.sma50.message).toContain('Données insuffisantes');
    expect(panel.indicators.sma20.status).toBe('ok');
    expect(panel.indicators.rsi14.status).toBe('ok');
  });

  it('aucune valeur du tout avec une seule bougie ; seuils exacts : RSI et ATR dès 15 bougies, niveaux dès 20', () => {
    const one = buildIndicatorPanel(candlesFrom([100]));
    expect(Object.values(one.indicators).every((v) => v.status === 'insufficient' && v.value === null)).toBe(true);
    expect(one.rsiReading).toBeNull();

    expect(buildIndicatorPanel(candlesFrom(noisy(14))).indicators.rsi14.status).toBe('insufficient');
    expect(buildIndicatorPanel(candlesFrom(noisy(ATR_PERIOD + 1))).indicators.rsi14.status).toBe('ok');
    expect(buildIndicatorPanel(candlesFrom(noisy(ATR_PERIOD + 1))).indicators.atr14.status).toBe('ok');
    expect(buildIndicatorPanel(candlesFrom(noisy(19))).indicators.support20.status).toBe('insufficient');
    expect(buildIndicatorPanel(candlesFrom(noisy(20))).indicators.support20.status).toBe('ok');
  });

  it('lecture du RSI avec les seuils 70 / 30', () => {
    expect(buildIndicatorPanel(candlesFrom(trending(40, 100, 0.01))).rsiReading).toBe('overbought');
    expect(buildIndicatorPanel(candlesFrom(trending(40, 100, -0.01))).rsiReading).toBe('oversold');
    expect(buildIndicatorPanel(candlesFrom(Array(40).fill(100) as number[])).rsiReading).toBe('neutral');
  });

  it('unité de prix de la plateforme', () => {
    expect(priceUnitFor('XAU/USD')).toBe('USD par once troy (oz)');
    expect(priceUnitFor('AAPL')).toBe('USD par action');
    expect(priceUnitFor('INCONNU')).toBe('USD');
  });

  it('réponse du marché : fenêtre demandée, date, source, unité et avertissement', () => {
    const candles = candlesFrom(noisy(130, 2000));
    const now = new Date('2026-12-06T10:00:00Z');
    const full = marketIndicatorsFor({ symbol: 'XAU/USD', range: '6m', candles, source: 'Yahoo Finance', proxy: false, now });
    expect(full).toMatchObject({ available: true, symbol: 'XAU/USD', range: '6m', interval: 'day', source: 'Yahoo Finance', generatedAt: '2026-12-06T10:00:00.000Z', priceUnit: 'USD par once troy (oz)', candles: 130 });
    expect(full.asOf).toBe(candles.at(-1)!.t);
    expect(full.indicators.sma50.status).toBe('ok');
    expect(full.disclaimer).toContain('pas des prévisions');

    // Une fenêtre courte réduit les bougies : la SMA 50 devient « insuffisante » au lieu d'être extrapolée.
    const short = marketIndicatorsFor({ symbol: 'XAU/USD', range: '1m', candles, source: 'Yahoo Finance', proxy: false, now });
    expect(short.candles).toBe(INDICATOR_RANGES['1m']);
    expect(short.indicators.sma50).toMatchObject({ status: 'insufficient', value: null });
    expect(short.indicators.sma20.status).toBe('ok');
  });

  it('est déterministe', () => {
    const candles = candlesFrom(noisy(70));
    expect(buildIndicatorPanel(candles)).toEqual(buildIndicatorPanel(candles));
  });
});
