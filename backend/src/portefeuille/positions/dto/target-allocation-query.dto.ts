import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';

/**
 * Paramètres de `GET /portfolio/allocation/target`. Tout est optionnel : sans paramètre, c'est la règle
 * par défaut (réserve de cash 10 %, trois poches à parts égales, plafond 30 % par actif).
 * La cohérence entre les poids (somme + réserve ≤ 100 %) est vérifiée par `resolveTargetConfig`.
 */
export class TargetAllocationQueryDto {
  /** Plafond de poids par actif, en % de la valeur totale. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  cap?: number;

  /** Cash visé, en % de la valeur totale. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(99)
  reserve?: number;

  /** Poids cible de la poche « Matières premières (hors pétrole) », en %. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commodities?: number;

  /** Poids cible de la poche « Actions technologiques », en %. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  tech?: number;

  /** Poids cible de la poche « Pétrole », en %. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  oil?: number;
}
