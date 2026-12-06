import { Controller, Get, Inject, Query } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Auth } from '../../../users/auth.decorator.js';
import { TRADING_ROLES } from '../../../users/user-role.enum.js';
import { MarketNewsService } from './market-news.service.js';

export class NewsQueryDto {
  /** Actif concerné (ex. AAPL, XAU/USD, BTC/USDT). Sans symbole : actualité générale des marchés. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  symbol?: string;
}

/** Actualités réelles d'un actif ou d'un marché. Lecture seule, protégée comme `/market/history`. */
@Auth(...TRADING_ROLES)
@Controller('market')
export class MarketNewsController {
  constructor(@Inject(MarketNewsService) private readonly news: MarketNewsService) {}

  @Get('news')
  get(@Query() query: NewsQueryDto) {
    return this.news.get(query.symbol);
  }
}
