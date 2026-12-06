import type { AssetCategory } from '../../trading/market-assets.js';

/**
 * Actualités de marché « fondamentales » (hors séance simulée).
 *
 * RÈGLE D'OR : une actualité n'existe que si une source réelle l'a fournie. Pas de source configurée
 * ou source injoignable → état `not_configured` / `unavailable`, jamais de titre, de chiffre ou de
 * sentiment fabriqué. Ces actualités n'ont rien à voir avec les news SCÉNARISÉES de la Game Room
 * (`news_fresh`, `news_no_reaction`) : elles ne sont jamais mélangées.
 */

export type NewsSentiment = 'positive' | 'neutral' | 'negative';

export interface NewsItem {
  id: string;
  /** Date de publication (ISO 8601). */
  publishedAt: string;
  /** Média d'origine (ex. « Reuters »). */
  source: string;
  title: string;
  url: string;
  /** Court résumé fourni par la source (peut être vide). */
  summary: string;
  /** Sentiment fourni par la source. `null` quand elle n'en donne pas (le cas du flux gratuit Finnhub). */
  sentiment: NewsSentiment | null;
}

/** Ce qu'on demande à un fournisseur : l'actualité d'une entreprise cotée, ou d'une catégorie de marché. */
export type NewsScope =
  | { kind: 'company'; symbol: string }
  | { kind: 'category'; category: 'general' | 'forex' | 'crypto' };

export interface NewsProvider {
  /** Nom court affiché à l'utilisateur. */
  readonly name: string;
  /** Faux quand la clé / la configuration manque : on n'appelle alors jamais le réseau. */
  isConfigured(): boolean;
  /** Récupère les actualités. Lève une erreur si la source est injoignable (l'appelant en fait l'état « indisponible »). */
  fetch(scope: NewsScope): Promise<NewsItem[]>;
}

/** Portée de la recherche pour un actif de la plateforme. */
export function scopeFor(symbol: string | undefined, category: AssetCategory | undefined): NewsScope {
  if (category === 'stock' && symbol) return { kind: 'company', symbol: symbol.toUpperCase() };
  if (category === 'crypto') return { kind: 'category', category: 'crypto' };
  if (category === 'forex') return { kind: 'category', category: 'forex' };
  return { kind: 'category', category: 'general' };
}

export function scopeLabel(scope: NewsScope): string {
  if (scope.kind === 'company') return `Actualité de ${scope.symbol}`;
  if (scope.category === 'crypto') return 'Actualité des cryptomonnaies';
  if (scope.category === 'forex') return 'Actualité des devises';
  return 'Actualité générale des marchés';
}

/** Retire les caractères de contrôle et borne la longueur : le texte est affiché tel quel, jamais interprété. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const stripped = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return stripped.length > max ? `${stripped.slice(0, max - 1).trimEnd()}…` : stripped;
}

/** N'accepte que des liens http(s). */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}
