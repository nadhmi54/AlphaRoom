import { Module } from '@nestjs/common';
import { OrderBookModule } from '../order-book/order-book.module.js';
import { BinanceRestModule } from './binance-rest.module.js';
import { MarketDataController } from './market-data.controller.js';
import { MarketDataService } from './market-data.service.js';
import { MarketNewsController } from './news/market-news.controller.js';
import { MarketNewsService } from './news/market-news.service.js';

/**
 * Prix en temps réel : flux Binance / Finnhub, repli simulé quand le marché est
 * fermé, historique en base, et recopie du prix dans le carnet d'ordres.
 * BinanceRestService : accès REST public pour la recherche et les actifs custom.
 */
@Module({
  imports: [OrderBookModule, BinanceRestModule],
  controllers: [MarketDataController, MarketNewsController],
  providers: [MarketDataService, MarketNewsService],
  exports: [MarketDataService],
})
export class MarketDataModule {}
