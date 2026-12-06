import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Filtres de lecture. Aucun paramètre ne désigne un fichier : le client ne
 * peut choisir que des valeurs métier, et le repository n'ouvre que des
 * fichiers de sa liste blanche.
 */

export const BANK_CATEGORIES = ['conventional', 'islamic', 'macro'] as const;
export const ENTITY_LEVELS = ['bank', 'country'] as const;
export const CALCULATION_STATUSES = [
  'CALCULATED',
  'PARTIAL',
  'NOT_APPLICABLE',
  'UNAVAILABLE',
  'VALIDATION_ERROR',
] as const;
export const VALUE_TYPES = ['level', 'buffer', 'delta', 'shock'] as const;
export const AGGREGATION_METHODS = ['median', 'p90'] as const;
export const VALIDATION_KINDS = ['ALL', 'M10', 'M11', 'F53'] as const;
export const VALIDATION_RESULTS = ['PASS', 'FAIL', 'WARN', 'SKIPPED'] as const;

function toBoolean({ value }: { value: unknown }): unknown {
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class ResultsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Matches(/^[A-Z0-9_]+$/)
  scenarioId?: string;

  @IsOptional()
  @Matches(/^\d{4}$/)
  period?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[a-z0-9_]+$/)
  indicator?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankId?: string;

  @IsOptional()
  @IsIn(BANK_CATEGORIES)
  bankCategory?: (typeof BANK_CATEGORIES)[number];

  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/)
  countryIso2?: string;

  @IsOptional()
  @IsIn(ENTITY_LEVELS)
  entityLevel?: (typeof ENTITY_LEVELS)[number];

  @IsOptional()
  @Matches(/^F-\d{2}$/)
  formulaId?: string;

  @IsOptional()
  @IsIn(CALCULATION_STATUSES)
  status?: (typeof CALCULATION_STATUSES)[number];

  @IsOptional()
  @Matches(/^[A-Za-z]{2,3}$/)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @IsOptional()
  @IsIn(VALUE_TYPES)
  valueType?: (typeof VALUE_TYPES)[number];

  /**
   * Les alias F-16 de F-13 sont exclus par défaut pour ne jamais les
   * double-compter. `true` les affiche explicitement, marqués `isAlias`.
   */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  includeAliases?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class AggregatesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Matches(/^[A-Z0-9_]+$/)
  scenarioId?: string;

  @IsOptional()
  @Matches(/^\d{4}$/)
  period?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[a-z0-9_]+$/)
  indicator?: string;

  @IsOptional()
  @IsIn(BANK_CATEGORIES)
  bankCategory?: (typeof BANK_CATEGORIES)[number];

  @IsOptional()
  @IsIn(AGGREGATION_METHODS)
  aggregationMethod?: (typeof AGGREGATION_METHODS)[number];

  @IsOptional()
  @Matches(/^[A-Za-z]{2,3}$/)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @IsOptional()
  @IsIn(VALUE_TYPES)
  valueType?: (typeof VALUE_TYPES)[number];
}

export class BanksQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(BANK_CATEGORIES)
  bankCategory?: (typeof BANK_CATEGORIES)[number];

  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/)
  countryIso2?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isIslamic?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class ValidationQueryDto {
  @IsOptional()
  @IsIn(VALIDATION_KINDS)
  kind?: (typeof VALIDATION_KINDS)[number];

  @IsOptional()
  @IsIn(VALIDATION_RESULTS)
  result?: (typeof VALIDATION_RESULTS)[number];

  @IsOptional()
  @Matches(/^(F-\d{2}|M\d{2})$/)
  formulaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  scope?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Z0-9_]+$/)
  checkId?: string;
}
