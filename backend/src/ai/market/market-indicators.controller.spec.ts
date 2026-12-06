import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AssetHistory } from './history.js';
import { MarketIndicatorsController } from './market-indicators.controller.js';
import { historyOf } from './test-data.js';

const serie = Array.from({ length: 100 }, (_, i) => 2000 + Math.sin(i / 3) * 20 + i);

function build(map: Record<string, AssetHistory | null>) {
  const history = { get: vi.fn(async (symbol: string) => map[symbol] ?? null) };
  return { controller: new MarketIndicatorsController(history as never), history };
}

describe('GET /market/indicators', () => {
  it('renvoie les indicateurs d’un actif avec la source et l’unité', async () => {
    const { controller } = build({ 'XAU/USD': historyOf('XAU/USD', serie, 'commodity', { source: 'yahoo' }) });
    const out = (await controller.indicators({ symbol: 'xau/usd', range: '6m' })) as any;
    expect(out).toMatchObject({ available: true, symbol: 'XAU/USD', source: 'Yahoo Finance', priceUnit: 'USD par once troy (oz)', interval: 'day' });
    expect(out.indicators.rsi14.status).toBe('ok');
    expect(out.indicators.sma50.status).toBe('ok');
  });

  it('BTC/USD utilise l’historique de BTC/USDT et se présente sous son propre symbole', async () => {
    const { controller, history } = build({ 'BTC/USDT': historyOf('BTC/USDT', serie, 'crypto', { source: 'binance' }) });
    const out = (await controller.indicators({ symbol: 'BTC/USD', range: '3m' })) as any;
    expect(history.get).toHaveBeenCalledWith('BTC/USDT');
    expect(out).toMatchObject({ available: true, symbol: 'BTC/USD', source: 'Binance', range: '3m' });
  });

  it('« données insuffisantes » : historique court → valeurs nulles, jamais inventées', async () => {
    const { controller } = build({ AAPL: historyOf('AAPL', serie.slice(0, 22), 'stock') });
    const out = (await controller.indicators({ symbol: 'AAPL', range: '6m' })) as any;
    expect(out.indicators.sma50).toMatchObject({ status: 'insufficient', value: null });
    expect(out.indicators.sma20.status).toBe('ok');
  });

  it('actif connu mais historique indisponible : réponse « indisponible » sans valeur', async () => {
    const { controller } = build({});
    const out = (await controller.indicators({ symbol: 'AAPL', range: '6m' })) as any;
    expect(out).toMatchObject({ available: false, symbol: 'AAPL' });
    expect(out.reason).toContain('Aucune valeur n’est estimée');
    expect(out.indicators).toBeUndefined();
  });

  it('actif inconnu : 404', async () => {
    const { controller } = build({});
    await expect(controller.indicators({ symbol: 'ZZZZ', range: '6m' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('GET /market/candles', () => {
  it('renvoie les bougies journalières réelles de la fenêtre demandée, avec la source', async () => {
    const { controller } = build({ 'XAU/USD': historyOf('XAU/USD', serie, 'commodity', { source: 'yahoo' }) });
    const out = (await controller.candles({ symbol: 'xau/usd', range: '1m' })) as any;
    expect(out).toMatchObject({ available: true, symbol: 'XAU/USD', interval: 'day', source: 'Yahoo Finance' });
    expect(out.candles).toHaveLength(30);
    expect(out.candles[0]).toEqual(expect.objectContaining({ open: expect.any(Number), high: expect.any(Number), low: expect.any(Number), close: expect.any(Number) }));
    expect(out.asOf).toBe(out.candles.at(-1).t);
  });

  it('BTC/USD utilise l’historique de BTC/USDT', async () => {
    const { controller, history } = build({ 'BTC/USDT': historyOf('BTC/USDT', serie, 'crypto', { source: 'binance' }) });
    const out = (await controller.candles({ symbol: 'BTC/USD', range: '6m' })) as any;
    expect(history.get).toHaveBeenCalledWith('BTC/USDT');
    expect(out).toMatchObject({ symbol: 'BTC/USD', source: 'Binance' });
    expect(out.candles).toHaveLength(100);
  });

  it('historique indisponible : réponse « indisponible », aucune bougie inventée', async () => {
    const { controller } = build({});
    const out = (await controller.candles({ symbol: 'AAPL', range: '6m' })) as any;
    expect(out).toMatchObject({ available: false, symbol: 'AAPL' });
    expect(out.candles).toBeUndefined();
  });

  it('actif inconnu : 404', async () => {
    const { controller } = build({});
    await expect(controller.candles({ symbol: 'ZZZ', range: '6m' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

