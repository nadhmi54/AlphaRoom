import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { DEFAULT_INDICATOR_RANGE, INDICATOR_RANGES, type IndicatorRange } from './indicator-panel.js';

/** Paramètres de `GET /market/indicators?symbol=...&range=...`. */
export class IndicatorsQueryDto {
  @IsString()
  @MaxLength(20)
  symbol!: string;

  /** Fenêtre de bougies journalières : 1m ≈ 30, 3m ≈ 90, 6m ≈ 130 (défaut). */
  @IsOptional()
  @IsIn(Object.keys(INDICATOR_RANGES))
  range: IndicatorRange = DEFAULT_INDICATOR_RANGE;
}
