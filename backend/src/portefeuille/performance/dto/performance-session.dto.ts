import { Expose, Type } from 'class-transformer';

/** Un point de la séance : secondes epoch + valeur du portefeuille. */
export class PerformanceSessionSampleDto {
  @Expose() t!: number;
  @Expose() value!: number;
}

/** Indicateurs instantanés du jour, calculés sur la séance en cours. */
export class PerformanceSessionDto {
  @Expose() portfolioId!: string;

  @Expose() asOf!: string;

  /** Nombre d'observations intraday disponibles aujourd'hui. */
  @Expose() observations!: number;

  /** Minimum de points pour publier au moins un indicateur (1). */
  @Expose() requiredObservations!: number;

  @Expose() totalValue!: number;

  @Expose() volatility!: number | null;
  @Expose() maxDrawdown!: number | null;
  @Expose() var95!: number | null;
  @Expose() sharpeRatio!: number | null;

  @Expose() insufficientHistory!: string[];

  @Expose()
  @Type(() => PerformanceSessionSampleDto)
  samples!: PerformanceSessionSampleDto[];
}
