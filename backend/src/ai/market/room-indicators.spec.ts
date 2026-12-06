import { describe, expect, it } from 'vitest';
import type { SessionData } from '../contract/session-data.js';
import { roomCandles, roomIndicators } from './room-indicators.js';

function session(minutes: number, symbols = ['XAU/USD']): SessionData {
  const prices = symbols.flatMap((symbol, s) =>
    Array.from({ length: minutes + 1 }, (_, minute) => ({ minute, symbol, price: 2700 + s * 100 + Math.sin(minute / 2) * 5 + minute })),
  );
  return { sessionId: 'room-1', run: 1, initialCash: 100000, durationMinutes: 30, symbols, prices, events: [], participants: [] };
}

describe('analyse technique de la salle', () => {
  it('séance qui vient de démarrer : indisponible, aucune valeur', () => {
    const out = roomIndicators({ ...session(0), prices: [] });
    expect(out).toMatchObject({ available: false, symbol: 'XAU/USD' });
  });

  it('peu de minutes jouées : RSI / SMA 20 / SMA 50 en « données insuffisantes »', () => {
    const out = roomIndicators(session(9)) as any;
    expect(out).toMatchObject({ available: true, symbol: 'XAU/USD', interval: 'minute', asOfMinute: 9, candles: 10, priceUnit: '$US' });
    expect(out.indicators.rsi14.status).toBe('insufficient');
    expect(out.indicators.sma20.status).toBe('insufficient');
    expect(out.indicators.sma50).toMatchObject({ status: 'insufficient', value: null });
  });

  it('assez de minutes : RSI et SMA 20 calculés, SMA 50 toujours absente sur 30 minutes', () => {
    const out = roomIndicators(session(25)) as any;
    expect(out.indicators.rsi14.status).toBe('ok');
    expect(out.indicators.sma20.status).toBe('ok');
    expect(out.indicators.support20.status).toBe('ok');
    expect(out.indicators.sma50.status).toBe('insufficient');
    expect(out.note).toContain('Rien de ce qui reste à venir');
  });

  it('ANTI-FUITE : changer les prix des minutes FUTURES ne change aucun indicateur à la minute t', () => {
    const base = session(25);
    const t = 20;
    const tampered: SessionData = {
      ...base,
      prices: base.prices.map((p) => (p.minute > t ? { ...p, price: p.price * 3 } : p)),
    };
    const upToT = (s: SessionData) => ({ ...s, prices: s.prices.filter((p) => p.minute <= t) });
    expect(roomIndicators(upToT(tampered))).toEqual(roomIndicators(upToT(base)));
    // roomCandles sait aussi borner explicitement la minute.
    expect(roomCandles(tampered, 'XAU/USD', t)).toEqual(roomCandles(base, 'XAU/USD', t));
    expect(roomCandles(tampered, 'XAU/USD', t).at(-1)!.t).toBe('min 20');
  });

  it('plusieurs actifs : choix de l’actif, refus d’un actif étranger à la salle', () => {
    const multi = session(25, ['XAU/USD', 'AAPL']);
    expect((roomIndicators(multi, 'AAPL') as any).symbol).toBe('AAPL');
    expect((roomIndicators(multi) as any).symbols).toEqual(['XAU/USD', 'AAPL']);
    expect(roomIndicators(multi, 'TSLA')).toMatchObject({ available: false, symbol: 'TSLA' });
  });

  it('ignore les prix invalides et garde la dernière valeur d’une minute répétée', () => {
    const s = session(3);
    s.prices.push({ minute: 3, symbol: 'XAU/USD', price: 4242 }, { minute: 2, symbol: 'XAU/USD', price: Number.NaN }, { minute: 1, symbol: 'XAU/USD', price: -5 });
    const candles = roomCandles(s, 'XAU/USD');
    expect(candles).toHaveLength(4);
    expect(candles.at(-1)!.close).toBe(4242);
    expect(candles.every((c) => c.close > 0)).toBe(true);
  });
});
