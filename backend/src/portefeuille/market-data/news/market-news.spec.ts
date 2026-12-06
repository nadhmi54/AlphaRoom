import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { FinnhubNewsProvider, MAX_ITEMS, parseFinnhubNews } from './finnhub-news.provider.js';
import { MarketNewsController } from './market-news.controller.js';
import { MarketNewsService } from './market-news.service.js';
import { cleanText, safeUrl, scopeFor, type NewsItem, type NewsProvider } from './news-provider.js';

const row = (id: number, seconds: number, extra: Record<string, unknown> = {}) => ({
  id,
  datetime: seconds,
  headline: `Titre ${id}`,
  source: 'Reuters',
  summary: `Résumé ${id}`,
  url: `https://exemple.test/${id}`,
  ...extra,
});

const service = (env: Record<string, string | undefined>) => new MarketNewsService(new ConfigService(env));

describe('lecture du flux Finnhub', () => {
  it('garde les champs de la source, trie du plus récent au plus ancien, sentiment toujours null', () => {
    const items = parseFinnhubNews([row(1, 1_700_000_000), row(2, 1_700_100_000)]);
    expect(items.map((i) => i.id)).toEqual(['2', '1']);
    expect(items[0]).toEqual({
      id: '2',
      publishedAt: new Date(1_700_100_000 * 1000).toISOString(),
      source: 'Reuters',
      title: 'Titre 2',
      url: 'https://exemple.test/2',
      summary: 'Résumé 2',
      sentiment: null,
    });
  });

  it('écarte les lignes invalides, les doublons et les liens non http(s) ; n’invente aucun sentiment', () => {
    const items = parseFinnhubNews([
      row(1, 1_700_000_000),
      row(1, 1_700_000_000), // doublon
      row(2, 1_700_000_001, { headline: '   ' }), // titre vide
      row(3, 1_700_000_002, { url: 'javascript:alert(1)' }), // lien dangereux
      row(4, 0), // date invalide
      row(5, 1_700_000_003, { sentiment: 'positive' }), // la source gratuite n'en fournit pas : ignoré
      null,
      'texte',
    ]);
    expect(items.map((i) => i.id)).toEqual(['5', '1']);
    expect(items.every((i) => i.sentiment === null)).toBe(true);
    expect(parseFinnhubNews({ erreur: 'x' })).toEqual([]);
  });

  it('borne le nombre d’actualités et nettoie le texte', () => {
    const many = Array.from({ length: 40 }, (_, i) => row(i + 1, 1_700_000_000 + i));
    expect(parseFinnhubNews(many)).toHaveLength(MAX_ITEMS);
    expect(cleanText('a\u0000b\n\nc', 50)).toBe('a b c');
    expect(cleanText('x'.repeat(500), 20)).toHaveLength(20);
    expect(safeUrl('ftp://x')).toBeNull();
    expect(safeUrl('https://ok.test/a')).toBe('https://ok.test/a');
  });
});

describe('fournisseur Finnhub', () => {
  it('n’appelle jamais le réseau sans clé', async () => {
    const provider = new FinnhubNewsProvider(undefined);
    expect(provider.isConfigured()).toBe(false);
    expect(new FinnhubNewsProvider('   ').isConfigured()).toBe(false);
  });

  it('actualité d’une entreprise : company-news sur 7 jours ; catégorie : /news', async () => {
    const calls: string[] = [];
    const provider = new FinnhubNewsProvider('SECRET');
    provider.fetchImpl = async (url) => {
      calls.push(url);
      return { ok: true, status: 200, json: async () => [row(1, 1_700_000_000)] };
    };
    const now = new Date('2026-12-06T10:00:00Z');
    await provider.fetch({ kind: 'company', symbol: 'AAPL' }, now);
    await provider.fetch({ kind: 'category', category: 'crypto' }, now);
    expect(calls[0]).toContain('/company-news?symbol=AAPL&from=2026-11-29&to=2026-12-06&token=SECRET');
    expect(calls[1]).toContain('/news?category=crypto&token=SECRET');
  });

  it('une erreur HTTP lève une erreur sans le jeton', async () => {
    const provider = new FinnhubNewsProvider('SECRET');
    provider.fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({}) });
    await expect(provider.fetch({ kind: 'category', category: 'general' })).rejects.toThrow('HTTP 429');
    await provider.fetch({ kind: 'category', category: 'general' }).catch((e: Error) => expect(e.message).not.toContain('SECRET'));
  });
});

describe('MarketNewsService', () => {
  it('source non configurée : état explicite, aucune actualité, aucun appel réseau', async () => {
    const out = await service({}).get('AAPL');
    expect(out).toMatchObject({ status: 'not_configured', provider: 'Finnhub', items: [], symbol: 'AAPL', fetchedAt: null });
    expect(out.message).toContain('FINNHUB_API_KEY');
    expect(out.message).toContain('Aucune actualité n’est inventée');
    expect(out.disclaimer).toContain('distinctes des news scénarisées');
  });

  it('NEWS_PROVIDER=none coupe la fonction même avec une clé', async () => {
    expect((await service({ FINNHUB_API_KEY: 'k', NEWS_PROVIDER: 'none' }).get('AAPL')).status).toBe('not_configured');
  });

  it('portée selon le marché : action → entreprise ; crypto, devises, matières premières → catégorie', () => {
    expect(scopeFor('AAPL', 'stock')).toEqual({ kind: 'company', symbol: 'AAPL' });
    expect(scopeFor('BTC/USDT', 'crypto')).toEqual({ kind: 'category', category: 'crypto' });
    expect(scopeFor('EUR/USD', 'forex')).toEqual({ kind: 'category', category: 'forex' });
    expect(scopeFor('XAU/USD', 'commodity')).toEqual({ kind: 'category', category: 'general' });
    expect(scopeFor(undefined, undefined)).toEqual({ kind: 'category', category: 'general' });
  });

  it('renvoie les vraies actualités du fournisseur, avec date, source, titre', async () => {
    const s = service({ FINNHUB_API_KEY: 'k' });
    const items: NewsItem[] = [{ id: '1', publishedAt: '2026-12-05T10:00:00.000Z', source: 'Reuters', title: 'Apple publie ses résultats', url: 'https://x.test/1', summary: '', sentiment: null }];
    const fetch = vi.fn(async () => items);
    s.useProvider({ name: 'Finnhub', isConfigured: () => true, fetch } as NewsProvider);
    const out = await s.get('aapl', new Date('2026-12-06T10:00:00Z'));
    expect(fetch).toHaveBeenCalledWith({ kind: 'company', symbol: 'AAPL' });
    expect(out).toMatchObject({ status: 'ok', symbol: 'AAPL', scopeLabel: 'Actualité de AAPL', sentimentAvailable: false, fetchedAt: '2026-12-06T10:00:00.000Z' });
    expect(out.items).toEqual(items);
  });

  it('cache 5 minutes ; source en panne → « indisponible » sans actualité, nouvel essai après 1 minute', async () => {
    const s = service({ FINNHUB_API_KEY: 'k' });
    const fetch = vi.fn().mockRejectedValueOnce(new Error('HTTP 500')).mockResolvedValue([]);
    s.useProvider({ name: 'Finnhub', isConfigured: () => true, fetch } as NewsProvider);
    const t0 = new Date('2026-12-06T10:00:00Z');
    const down = await s.get('BTC/USDT', t0);
    expect(down).toMatchObject({ status: 'unavailable', items: [] });
    expect(down.message).toContain('aucune actualité n’est inventée');
    await s.get('BTC/USDT', new Date(t0.getTime() + 30_000)); // dans la minute : cache
    expect(fetch).toHaveBeenCalledTimes(1);
    const back = await s.get('BTC/USDT', new Date(t0.getTime() + 61_000));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(back).toMatchObject({ status: 'ok', items: [] });
    await s.get('BTC/USDT', new Date(t0.getTime() + 120_000)); // succès mis en cache 5 min
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sentiment : n’est « disponible » que si la source en fournit un', async () => {
    const s = service({ FINNHUB_API_KEY: 'k' });
    s.useProvider({
      name: 'Autre',
      isConfigured: () => true,
      fetch: async () => [{ id: '1', publishedAt: '2026-12-05T10:00:00.000Z', source: 'X', title: 'T', url: 'https://x.test', summary: '', sentiment: 'positive' }],
    } as NewsProvider);
    expect((await s.get(undefined)).sentimentAvailable).toBe(true);
  });

  it('le contrôleur délègue au service', async () => {
    const s = service({});
    const controller = new MarketNewsController(s);
    expect(await controller.get({ symbol: 'XAU/USD' })).toMatchObject({ status: 'not_configured', symbol: 'XAU/USD', scope: { kind: 'category', category: 'general' } });
  });
});
