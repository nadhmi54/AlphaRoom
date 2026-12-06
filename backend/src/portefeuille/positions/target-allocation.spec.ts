import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { TargetAllocationQueryDto } from './dto/target-allocation-query.dto.js';
import {
  TOLERANCE_POINTS,
  TargetConfigError,
  computeTargetAllocation,
  defaultTargetConfig,
  pocketOf,
  resolveTargetConfig,
  type TargetAllocationResult,
} from './target-allocation.js';
import { PositionsService } from './positions.service.js';
import type { Holding } from './portfolio-math.js';

const REFERENCE = new Map<string, number>([
  ['XAU/USD', 2000],
  ['XAG/USD', 25],
  ['COPPER/USD', 4],
  ['NATGAS/USD', 3],
  ['AAPL', 200],
  ['MSFT', 400],
  ['NVDA', 100],
  ['GOOGL', 170],
  ['AMZN', 180],
  ['META', 500],
  ['TSLA', 250],
  ['WTI/USD', 80],
  ['BRENT/USD', 85],
]);

const compute = (cash: number, holdings: Holding[], config = defaultTargetConfig()) =>
  computeTargetAllocation(cash, holdings, config, { referencePrices: REFERENCE });
const pocket = (result: TargetAllocationResult, name: string) => result.pockets.find((row) => row.pocket === name)!;

describe('poches : chaque actif dans UNE seule poche', () => {
  it('classe pétrole, matières premières, tech et hors poches', () => {
    expect(pocketOf('WTI/USD')).toBe('oil');
    expect(pocketOf('BRENT/USD')).toBe('oil');
    expect(pocketOf('XAU/USD')).toBe('commodities');
    expect(pocketOf('NATGAS/USD')).toBe('commodities'); // gaz ≠ pétrole
    expect(pocketOf('AAPL')).toBe('tech');
    expect(pocketOf('NVDA')).toBe('tech');
    expect(pocketOf('BTC/USDT')).toBeNull();
    expect(pocketOf('EUR/USD')).toBeNull();
    expect(pocketOf('INCONNU')).toBeNull();
  });

  it('le pétrole n’est PAS compté deux fois (poche pétrole, pas matières premières)', () => {
    const r = compute(50000, [{ symbol: 'WTI/USD', quantity: 250, price: 80 }, { symbol: 'XAU/USD', quantity: 5, price: 2000 }]);
    expect(pocket(r, 'oil').currentValue).toBe(20000);
    expect(pocket(r, 'commodities').currentValue).toBe(10000);
    const pocketsTotal = r.pockets.reduce((sum, row) => sum + row.currentValue, 0);
    expect(pocketsTotal).toBe(30000); // somme exacte, aucun double comptage
    expect(pocket(r, 'oil').assets.map((a) => a.symbol)).toEqual(['WTI/USD']);
  });
});

describe('configuration de la cible', () => {
  it('règle par défaut : 10 % de cash, trois poches à 30 %, plafond 30 % par actif', () => {
    const config = defaultTargetConfig();
    expect(config).toMatchObject({ capPercent: 30, reservePercent: 10, custom: false });
    expect(config.targets).toEqual({ commodities: 30, tech: 30, oil: 30 });
  });

  it('réserve personnalisée : équipondération du reste', () => {
    const config = resolveTargetConfig({ reserve: 25 });
    expect(config.targets).toEqual({ commodities: 25, tech: 25, oil: 25 });
    expect(config.custom).toBe(true);
  });

  it('poids personnalisés acceptés si somme + réserve ≤ 100 %', () => {
    const config = resolveTargetConfig({ commodities: 20, tech: 50, oil: 20, reserve: 10, cap: 50 });
    expect(config).toMatchObject({ capPercent: 50, reservePercent: 10, custom: true });
    expect(config.targets).toEqual({ commodities: 20, tech: 50, oil: 20 });
  });

  it('refuse les paramètres incohérents', () => {
    expect(() => resolveTargetConfig({ commodities: 40, tech: 40, oil: 40 })).toThrow(TargetConfigError);
    expect(() => resolveTargetConfig({ commodities: 30, tech: 30, oil: 30, reserve: 20 })).toThrow(/dépassent 100/);
    expect(() => resolveTargetConfig({ tech: 50 })).toThrow(/trois poids/);
    expect(() => resolveTargetConfig({ cap: 0 })).toThrow(TargetConfigError);
    expect(() => resolveTargetConfig({ cap: 150 })).toThrow(TargetConfigError);
    expect(() => resolveTargetConfig({ reserve: 100 })).toThrow(TargetConfigError);
    expect(() => resolveTargetConfig({ reserve: -1 })).toThrow(TargetConfigError);
    expect(() => resolveTargetConfig({ commodities: -5, tech: 30, oil: 30 })).toThrow(TargetConfigError);
  });
});

describe('allocation cible vs actuelle', () => {
  it('portefeuille 100 % cash : statut « empty », cible de départ, achats pour chaque poche', () => {
    const r = compute(100000, []);
    expect(r.status).toBe('empty');
    expect(r.totalValue).toBe(100000);
    expect(r.pockets.map((row) => row.targetPercent)).toEqual([30, 30, 30]);
    expect(r.pockets.every((row) => row.currentPercent === 0 && row.status === 'underweight')).toBe(true);
    expect(r.pockets.map((row) => row.deltaValue)).toEqual([30000, 30000, 30000]);
    expect(r.summary).toContain('Aucune position');
    expect(r.suggestions.map((s) => s.action)).toEqual(['buy', 'buy', 'buy']);
    expect(r.suggestions.every((s) => s.amount === 30000)).toBe(true);
    expect(r.fundingShortfall).toBe(0); // 90 000 d'achats ≤ 100 000 de cash
  });

  it('écart actuel − cible en points de % et en $', () => {
    // total 100 000 : tech 45 000 (45 %), oil 10 000 (10 %), MP 5 000 (5 %), cash 40 000 (40 %).
    const r = compute(40000, [
      { symbol: 'AAPL', quantity: 100, price: 200 }, // 20 000
      { symbol: 'MSFT', quantity: 62.5, price: 400 }, // 25 000
      { symbol: 'WTI/USD', quantity: 125, price: 80 }, // 10 000
      { symbol: 'XAU/USD', quantity: 2.5, price: 2000 }, // 5 000
    ]);
    expect(pocket(r, 'tech')).toMatchObject({ currentPercent: 45, targetPercent: 30, gapPercent: 15, status: 'overweight', currentValue: 45000, targetValue: 30000, deltaValue: -15000 });
    expect(pocket(r, 'oil')).toMatchObject({ currentPercent: 10, gapPercent: -20, status: 'underweight', deltaValue: 20000 });
    expect(pocket(r, 'commodities')).toMatchObject({ currentPercent: 5, gapPercent: -25, status: 'underweight', deltaValue: 25000 });
    expect(r.cashPercent).toBe(40);
    expect(r.cashGapPercent).toBe(30); // 40 % de cash pour 10 % visés
    expect(r.status).toBe('rebalance'); // aucun actif > 30 % (AAPL 20 %, MSFT 25 %) mais les poches sont loin de la cible
  });

  it('tolérance : un écart de 2 points ou moins est « sur la cible »', () => {
    // tech 31 % (AAPL 15,5 % + MSFT 15,5 %), oil 29 %, MP 30 % → tout dans la tolérance, aucun actif > 30 %.
    const r = compute(10000, [
      { symbol: 'AAPL', quantity: 77.5, price: 200 }, // 15 500
      { symbol: 'MSFT', quantity: 38.75, price: 400 }, // 15 500
      { symbol: 'WTI/USD', quantity: 181.25, price: 80 }, // 14 500
      { symbol: 'BRENT/USD', quantity: 170.588235, price: 85 }, // ≈ 14 500
      { symbol: 'XAU/USD', quantity: 7.5, price: 2000 }, // 15 000
      { symbol: 'XAG/USD', quantity: 600, price: 25 }, // 15 000
    ]);
    expect(r.totalValue).toBe(100000);
    expect(r.pockets.map((row) => row.status)).toEqual(['on_target', 'on_target', 'on_target']);
    expect(Math.abs(pocket(r, 'tech').gapPercent)).toBeLessThanOrEqual(TOLERANCE_POINTS);
    expect(r.status).toBe('balanced');
    expect(r.suggestions).toEqual([]);
    expect(r.summary).toContain('proches de la cible');
  });

  it('actifs hors poches : affichés, sans cible', () => {
    const r = compute(50000, [
      { symbol: 'BTC/USDT', quantity: 0.5, price: 60000 }, // 30 000
      { symbol: 'EUR/USD', quantity: 10000, price: 2 }, // 20 000
    ]);
    expect(r.outsidePockets).toEqual({ value: 50000, percent: 50, symbols: ['BTC/USDT', 'EUR/USD'] });
    expect(r.pockets.every((row) => row.currentValue === 0)).toBe(true);
  });
});

describe('plafond de concentration par actif (30 %)', () => {
  const concentrated = () =>
    compute(30000, [
      { symbol: 'AAPL', quantity: 250, price: 200 }, // 50 000 = 50 %
      { symbol: 'XAU/USD', quantity: 10, price: 2000 }, // 20 000 = 20 %
    ]);

  it('alerte et montant à alléger pour revenir au plafond', () => {
    const r = concentrated();
    expect(r.status).toBe('concentrated');
    expect(r.concentratedSymbols).toEqual(['AAPL']);
    const aapl = r.assets.find((a) => a.symbol === 'AAPL')!;
    expect(aapl).toMatchObject({ weightPercent: 50, capPercent: 30, overCap: true, excessValue: 20000 });
    expect(r.assets.find((a) => a.symbol === 'XAU/USD')).toMatchObject({ overCap: false, excessValue: 0 });
    expect(r.summary).toContain('AAPL');
    expect(r.summary).toContain('plafond');
  });

  it('suggestion de vente en montant ET en quantité, jamais exécutée', () => {
    const sell = concentrated().suggestions.find((s) => s.reason === 'asset_cap')!;
    expect(sell).toMatchObject({ action: 'sell', pocket: 'tech', amount: 20000 });
    expect(sell.legs).toEqual([{ symbol: 'AAPL', amount: 20000, quantity: 100, price: 200, newPosition: false }]);
    expect(sell.text).toContain('alléger');
  });

  it('le plafond est paramétrable (cap=60 → plus d’alerte pour 50 %)', () => {
    const r = compute(30000, [{ symbol: 'AAPL', quantity: 250, price: 200 }, { symbol: 'XAU/USD', quantity: 10, price: 2000 }], resolveTargetConfig({ cap: 60 }));
    expect(r.concentratedSymbols).toEqual([]);
    expect(r.capPercent).toBe(60);
  });

  it('un seuil exactement égal au plafond ne déclenche pas l’alerte (seuil strict, comme l’existant)', () => {
    const r = compute(70000, [{ symbol: 'AAPL', quantity: 150, price: 200 }]); // 30 000 sur 100 000
    expect(r.assets[0]).toMatchObject({ weightPercent: 30, overCap: false });
    expect(r.concentratedSymbols).toEqual([]);
  });

  it('un renforcement ne dépasse jamais le plafond : le surplus est signalé « non placé »', () => {
    // Pétrole absent, cible 30 000 $ ; WTI + Brent ont chacun une place de 30 000 → tout est plaçable.
    const r = compute(100000, [], resolveTargetConfig({ cap: 10 })); // plafond 10 % = 10 000 par actif
    const oil = r.suggestions.find((s) => s.pocket === 'oil')!;
    expect(oil.legs.every((l) => l.amount <= 10000)).toBe(true);
    expect(oil.legs.map((l) => l.symbol)).toEqual(['WTI/USD', 'BRENT/USD']); // 2 actifs × 10 000
    expect(oil.unallocated).toBe(10000); // le troisième tiers ne rentre pas sous le plafond
    expect(oil.text).toContain('ne peuvent pas être placés');
  });
});

describe('suggestions de rééquilibrage', () => {
  it('poche sur-pondérée : alléger au prorata ; poche sous-pondérée : renforcer, ventes avant achats', () => {
    const r = compute(45000, [
      { symbol: 'AAPL', quantity: 100, price: 200 }, // 20 000
      { symbol: 'MSFT', quantity: 62.5, price: 400 }, // 25 000
      { symbol: 'WTI/USD', quantity: 125, price: 80 }, // 10 000
    ]);
    expect(r.totalValue).toBe(100000);
    const actions = r.suggestions.map((s) => `${s.action}:${s.pocket}`);
    expect(actions[0]).toBe('sell:tech');
    expect(actions).toContain('buy:oil');
    expect(actions).toContain('buy:commodities');
    const sell = r.suggestions.find((s) => s.action === 'sell')!;
    expect(sell.amount).toBe(15000); // 45 000 − 30 000
    // prorata : MSFT 25/45 (la plus grosse ligne d'abord), AAPL 20/45
    expect(sell.legs.map((l) => l.symbol)).toEqual(['MSFT', 'AAPL']);
    expect(sell.legs.map((l) => l.amount)).toEqual([8333.33, 6666.67]);
    expect(sell.legs.reduce((sum, l) => sum + l.amount, 0)).toBeCloseTo(15000, 1);
    // tous les actifs de la poche restent sous le plafond avant comme après
    const buyOil = r.suggestions.find((s) => s.action === 'buy' && s.pocket === 'oil')!;
    expect(buyOil.amount).toBe(20000);
    expect(buyOil.legs[0]).toMatchObject({ symbol: 'WTI/USD', newPosition: false });
  });

  it('un actif déjà allégé pour le plafond n’est pas allégé une seconde fois par sa poche', () => {
    const r = compute(0, [
      { symbol: 'AAPL', quantity: 250, price: 200 }, // 50 000
      { symbol: 'WTI/USD', quantity: 625, price: 80 }, // 50 000
    ]);
    const total = r.suggestions.filter((s) => s.action === 'sell' && s.legs.some((l) => l.symbol === 'AAPL')).reduce((sum, s) => sum + s.amount, 0);
    // AAPL : 50 000 → ne doit jamais descendre sous 0 ni être vendu plus que sa valeur.
    expect(total).toBeLessThanOrEqual(50000);
    const sold = new Map<string, number>();
    for (const s of r.suggestions.filter((x) => x.action === 'sell')) for (const l of s.legs) sold.set(l.symbol, (sold.get(l.symbol) ?? 0) + l.amount);
    expect(sold.get('AAPL')!).toBeLessThanOrEqual(50000);
    expect(sold.get('WTI/USD')!).toBeLessThanOrEqual(50000);
  });

  it('financement : signale quand les achats dépassent le cash disponible (cash + ventes)', () => {
    const r = compute(0, [{ symbol: 'AAPL', quantity: 500, price: 200 }]); // 100 % tech, 0 cash
    expect(r.availableCash).toBeGreaterThan(0); // ventes suggérées
    const buys = r.suggestions.filter((s) => s.action === 'buy').reduce((sum, s) => sum + s.amount, 0);
    expect(r.fundingShortfall).toBeCloseTo(Math.max(0, buys - r.availableCash), 2);
  });

  it('déterministe : mêmes entrées, mêmes sorties', () => {
    const holdings = [{ symbol: 'AAPL', quantity: 100, price: 200 }, { symbol: 'WTI/USD', quantity: 50, price: 80 }];
    expect(compute(70000, holdings)).toEqual(compute(70000, holdings));
  });

  it('quantité indicative nulle (null) si aucun prix connu : on n’invente rien', () => {
    const r = computeTargetAllocation(100000, [], defaultTargetConfig(), { referencePrices: new Map() });
    expect(r.suggestions.every((s) => s.legs.length === 0)).toBe(true);
    const withPriceless = computeTargetAllocation(0, [{ symbol: 'AAPL', quantity: 500, price: 200 }], defaultTargetConfig(), { referencePrices: new Map() });
    expect(withPriceless.suggestions.find((s) => s.action === 'sell')!.legs[0]!.quantity).toBe(
      withPriceless.suggestions.find((s) => s.action === 'sell')!.legs[0]!.amount / 200,
    );
  });

  it('présente les hypothèses et l’avertissement (poids non optimaux, pas d’exécution automatique)', () => {
    const r = compute(100000, []);
    expect(r.assumptions.join(' ')).toContain('sous-poche des matières premières');
    expect(r.assumptions.join(' ')).toContain('Règle par défaut');
    expect(r.disclaimer).toContain('pas un portefeuille « optimal »');
    expect(r.disclaimer).toContain('jamais exécutées automatiquement');
  });
});

describe('PositionsService.getTargetAllocation', () => {
  function service(cash: string, rows: Array<{ symbol: string; quantity: string; averagePrice: string }>, prices: Record<string, number>) {
    const portfolios = { findOne: async () => ({ id: 'pf1', ownerId: 'u1', cash }) };
    const positions = { find: async () => rows.map((row) => ({ id: row.symbol, portfolioId: 'pf1', stopLoss: null, takeProfit: null, ...row })) };
    const executions = { find: async () => [] };
    const source = { getPrices: async () => new Map(Object.entries(prices)) };
    return new PositionsService(portfolios as never, positions as never, executions as never, source as never);
  }

  it('assemble cash, positions valorisées et prix indicatifs du catalogue', async () => {
    const out = await service('50000.00', [{ symbol: 'AAPL', quantity: '250.000000', averagePrice: '200.0000' }], { AAPL: 200 }).getTargetAllocation('u1');
    expect(out.currency).toBe('USD');
    expect(out.totalValue).toBe(100000);
    expect(out.concentratedSymbols).toEqual(['AAPL']);
    // le pétrole n'est pas détenu : le prix indicatif vient du catalogue (jamais d'une valeur vide)
    const buyOil = out.suggestions.find((s) => s.action === 'buy' && s.pocket === 'oil')!;
    expect(buyOil.legs[0]!.price).toBeGreaterThan(0);
    expect(buyOil.legs[0]!.newPosition).toBe(true);
  });

  it('sans portefeuille : tout est vide, aucune erreur', async () => {
    const empty = new PositionsService({ findOne: async () => null } as never, {} as never, {} as never, { getPrices: async () => new Map() } as never);
    const out = await empty.getTargetAllocation('u1');
    expect(out).toMatchObject({ status: 'empty', totalValue: 0 });
  });

  it('paramètres incohérents : 400 avec le message en français', async () => {
    const s = service('1.00', [], {});
    await expect(s.getTargetAllocation('u1', { commodities: 50, tech: 50, oil: 50 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(s.getTargetAllocation('u1', { tech: 10 })).rejects.toThrow(/trois poids/);
  });
});

describe('TargetAllocationQueryDto', () => {
  it('convertit les paramètres de l’URL en nombres et borne les valeurs', async () => {
    const dto = plainToInstance(TargetAllocationQueryDto, { cap: '25', reserve: '15', tech: '40' });
    expect(dto).toMatchObject({ cap: 25, reserve: 15, tech: 40 });
    expect(await validate(dto)).toHaveLength(0);
    expect(await validate(plainToInstance(TargetAllocationQueryDto, { cap: '500' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(TargetAllocationQueryDto, { reserve: '-3' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(TargetAllocationQueryDto, { oil: 'abc' }))).not.toHaveLength(0);
  });
});
