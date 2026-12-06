import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { TradingModule } from './portefeuille/trading/trading.module.js';
import { OrderBookModule } from './portefeuille/order-book/order-book.module.js';
import { PositionsModule } from './portefeuille/positions/positions.module.js';
import { AiModule } from './ai/ai.module.js';
import { MarketDataModule } from './portefeuille/market-data/market-data.module.js';
import { GameRoomModule } from './game-room/game-room.module.js';
import { PerformanceModule } from './portefeuille/performance/performance.module.js';
import { MarketModule } from './portefeuille/market/market.module.js';
import { AcademyModule } from './academy/academy.module.js';
import { StressTestingModule } from './stress-testing/stress-testing.module.js';
import { AiStressTestingModule } from './ai-stress-testing/ai-stress-testing.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsersModule,
    TradingModule,
    OrderBookModule,
    PositionsModule,
    MarketDataModule,
    GameRoomModule,
    PerformanceModule,
    MarketModule,
    AiModule,
    AcademyModule,
    StressTestingModule,
    AiStressTestingModule,
    // Domain modules (marché & exécution, portefeuille & risque, IA,
    // stress testing...) plug in here as they're built — see the README's
    // "Modules fonctionnels" table for the 6 modules this maps to.
  ],
})
export class AppModule {}
