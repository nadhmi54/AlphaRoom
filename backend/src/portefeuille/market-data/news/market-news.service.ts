import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveMarketAsset } from '../../trading/market-assets.js';
import { FinnhubNewsProvider } from './finnhub-news.provider.js';
import { scopeFor, scopeLabel, type NewsItem, type NewsProvider, type NewsScope } from './news-provider.js';

export const NEWS_DISCLAIMER =
  'Actualités réelles fournies par une source externe, à titre d’information pédagogique : elles ne sont ni des prévisions ni des conseils d’achat ou de vente, et sont distinctes des news scénarisées de la Game Room.';

const CACHE_TTL_MS = 5 * 60_000;
const FAILURE_TTL_MS = 60_000;

export type NewsStatus = 'ok' | 'not_configured' | 'unavailable';

export interface MarketNewsResponse {
  status: NewsStatus;
  /** Source utilisée (ou prévue), ex. « Finnhub ». */
  provider: string;
  scope: NewsScope;
  scopeLabel: string;
  symbol: string | null;
  items: NewsItem[];
  /** Vrai quand aucun fournisseur ne donne de sentiment pour ces actualités. */
  sentimentAvailable: boolean;
  fetchedAt: string | null;
  /** Explication à afficher quand la source n'est pas configurée ou injoignable. */
  message?: string;
  disclaimer: string;
}

@Injectable()
export class MarketNewsService {
  private readonly logger = new Logger(MarketNewsService.name);
  private readonly cache = new Map<string, { at: number; value: MarketNewsResponse }>();
  private provider: NewsProvider;

  constructor(@Inject(ConfigService) config: ConfigService) {
    // NEWS_PROVIDER=none coupe la fonction ; « finnhub » (défaut) réutilise FINNHUB_API_KEY.
    const wanted = (config.get<string>('NEWS_PROVIDER') ?? 'finnhub').toLowerCase();
    const key = wanted === 'none' ? undefined : config.get<string>('FINNHUB_API_KEY');
    this.provider = new FinnhubNewsProvider(key);
  }

  /** Permet de remplacer le fournisseur dans les tests. */
  useProvider(provider: NewsProvider) {
    this.provider = provider;
    this.cache.clear();
  }

  async get(symbol: string | undefined, now: Date = new Date()): Promise<MarketNewsResponse> {
    const asset = symbol ? resolveMarketAsset(symbol) : undefined;
    const scope = scopeFor(asset?.symbol, asset?.category);
    const base = {
      provider: this.provider.name,
      scope,
      scopeLabel: scopeLabel(scope),
      symbol: asset?.symbol ?? null,
      sentimentAvailable: false,
      disclaimer: NEWS_DISCLAIMER,
    };

    if (!this.provider.isConfigured()) {
      return {
        ...base,
        status: 'not_configured',
        items: [],
        fetchedAt: null,
        message: `Source non configurée : ajoute FINNHUB_API_KEY dans backend/.env (clé gratuite sur finnhub.io) pour afficher de vraies actualités. Aucune actualité n’est inventée.`,
      };
    }

    const key = JSON.stringify(scope);
    const cached = this.cache.get(key);
    if (cached && now.getTime() - cached.at < (cached.value.status === 'ok' ? CACHE_TTL_MS : FAILURE_TTL_MS)) return cached.value;

    let value: MarketNewsResponse;
    try {
      const items = await this.provider.fetch(scope);
      value = {
        ...base,
        status: 'ok',
        items,
        sentimentAvailable: items.some((item) => item.sentiment !== null),
        fetchedAt: now.toISOString(),
      };
    } catch (error) {
      this.logger.warn(`Actualités indisponibles (${this.provider.name}, ${scopeLabel(scope)}) : ${(error as Error).message}`);
      value = {
        ...base,
        status: 'unavailable',
        items: [],
        fetchedAt: null,
        message: `Source indisponible pour le moment (${this.provider.name} ne répond pas). Réessaie plus tard : aucune actualité n’est inventée.`,
      };
    }
    this.cache.set(key, { at: now.getTime(), value });
    return value;
  }
}
