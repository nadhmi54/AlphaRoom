import { Controller, Get, Inject, NotFoundException, Query } from '@nestjs/common';
import { canonicalEngineSymbol } from '../../portefeuille/market-data/market-feed-config.js';
import { Auth } from '../../users/auth.decorator.js';
import { TRADING_ROLES } from '../../users/user-role.enum.js';
import { MarketHistoryService } from './history.js';
import { marketIndicatorsFor, type MarketIndicatorsResponse, type MarketIndicatorsUnavailable } from './indicator-panel.js';
import { IndicatorsQueryDto } from './market-indicators.dto.js';
import { INDICATOR_RANGES } from './indicator-panel.js';
import type { Candle } from './indicators.js';

export interface MarketCandlesResponse {
  available: true;
  symbol: string;
  interval: 'day';
  source: string;
  proxy: boolean;
  /** Bougies journalières réelles, la plus ancienne en premier. */
  candles: Candle[];
  asOf: string;
  generatedAt: string;
}

/**
 * Indicateurs techniques d'un actif, en lecture seule. Les formules viennent de `indicators.ts` ;
 * les bougies, de l'historique réel (Binance / Yahoo) déjà utilisé par le Market Analyst.
 * Protégé comme `/market/history` : rôles de trading.
 */
@Auth(...TRADING_ROLES)
@Controller('market')
export class MarketIndicatorsController {
  constructor(@Inject(MarketHistoryService) private readonly history: MarketHistoryService) {}

  @Get('indicators')
  async indicators(@Query() query: IndicatorsQueryDto): Promise<MarketIndicatorsResponse | MarketIndicatorsUnavailable> {
    const canonical = canonicalEngineSymbol(query.symbol);
    if (!canonical) throw new NotFoundException(`Actif inconnu : ${query.symbol}.`);
    // BTC/USD double BTC/USDT : un seul historique.
    const symbol = canonical === 'BTC/USD' ? 'BTC/USDT' : canonical;
    const history = await this.history.get(symbol);
    if (!history) {
      return {
        available: false,
        symbol: canonical,
        reason: 'Historique indisponible pour le moment (fournisseur injoignable ou actif non historisé). Aucune valeur n’est estimée.',
        generatedAt: new Date().toISOString(),
      };
    }
    return marketIndicatorsFor({
      symbol: canonical,
      range: query.range,
      candles: history.candles,
      source: history.source === 'binance' ? 'Binance' : 'Yahoo Finance',
      proxy: history.proxy,
    });
  }

  /**
   * Bougies journalières réelles (ouverture, plus haut, plus bas, clôture) pour tracer le graphique en chandeliers.
   * Lecture seule ; mêmes données et même cache que le panneau d'analyse technique.
   */
  @Get('candles')
  async candles(@Query() query: IndicatorsQueryDto): Promise<MarketCandlesResponse | MarketIndicatorsUnavailable> {
    const canonical = canonicalEngineSymbol(query.symbol);
    if (!canonical) throw new NotFoundException(`Actif inconnu : ${query.symbol}.`);
    const symbol = canonical === 'BTC/USD' ? 'BTC/USDT' : canonical;
    const history = await this.history.get(symbol);
    if (!history) {
      return {
        available: false,
        symbol: canonical,
        reason: 'Historique indisponible pour le moment (fournisseur injoignable ou actif non historisé). Aucune bougie n’est inventée.',
        generatedAt: new Date().toISOString(),
      };
    }
    const candles = history.candles.slice(-INDICATOR_RANGES[query.range]);
    return {
      available: true,
      symbol: canonical,
      interval: 'day',
      source: history.source === 'binance' ? 'Binance' : 'Yahoo Finance',
      proxy: history.proxy,
      candles,
      asOf: candles.at(-1)?.t ?? '',
      generatedAt: new Date().toISOString(),
    };
  }
}
