import { cleanText, safeUrl, type NewsItem, type NewsProvider, type NewsScope } from './news-provider.js';

const BASE = process.env.MARKET_NEWS_FINNHUB_URL ?? 'https://finnhub.io/api/v1';
const TIMEOUT_MS = 8_000;
/** Fenêtre de l'actualité d'une entreprise (jours). */
const COMPANY_NEWS_DAYS = 7;
export const MAX_ITEMS = 12;

type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const day = (date: Date) => date.toISOString().slice(0, 10);

/** Réponse Finnhub `/news` et `/company-news` : tableau de { id, datetime (secondes), headline, source, summary, url }. */
export function parseFinnhubNews(payload: unknown): NewsItem[] {
  if (!Array.isArray(payload)) return [];
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const raw of payload) {
    const row = raw as Record<string, unknown> | null;
    if (!row || typeof row !== 'object') continue;
    const title = cleanText(row.headline, 240);
    const url = safeUrl(row.url);
    const seconds = Number(row.datetime);
    if (!title || !url || !Number.isFinite(seconds) || seconds <= 0) continue;
    const id = String(row.id ?? url);
    if (seen.has(id) || seen.has(url)) continue;
    seen.add(id);
    seen.add(url);
    items.push({
      id,
      publishedAt: new Date(seconds * 1000).toISOString(),
      source: cleanText(row.source, 60) || 'Source non précisée',
      title,
      url,
      summary: cleanText(row.summary, 400),
      // Le flux gratuit ne fournit AUCUN sentiment : on n'en invente pas.
      sentiment: null,
    });
  }
  return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, MAX_ITEMS);
}

/**
 * Fournisseur Finnhub : la clé `FINNHUB_API_KEY` est déjà prévue par le projet pour le prix d'AAPL.
 * Le jeton passe dans l'URL (comme pour le flux de prix) et n'est jamais journalisé.
 */
export class FinnhubNewsProvider implements NewsProvider {
  readonly name = 'Finnhub';
  /** Remplaçable dans les tests (aucun appel réseau). */
  fetchImpl: FetchLike = (url, init) => globalThis.fetch(url, init);

  constructor(private readonly apiKey: string | undefined) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim());
  }

  async fetch(scope: NewsScope, now: Date = new Date()): Promise<NewsItem[]> {
    const token = encodeURIComponent(this.apiKey!.trim());
    const url =
      scope.kind === 'company'
        ? `${BASE}/company-news?symbol=${encodeURIComponent(scope.symbol)}&from=${day(new Date(now.getTime() - COMPANY_NEWS_DAYS * 86_400_000))}&to=${day(now)}&token=${token}`
        : `${BASE}/news?category=${scope.category}&token=${token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await this.fetchImpl(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
      // Message d'erreur sans l'URL : elle contient le jeton.
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseFinnhubNews(await response.json());
    } finally {
      clearTimeout(timer);
    }
  }
}
