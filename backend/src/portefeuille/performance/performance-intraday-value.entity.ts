import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Valeur de marché du portefeuille échantillonnée **pendant la séance**.
 *
 * Contrairement à `performance_snapshots` (une ligne par jour), cette table
 * empile un grand nombre de points intraday : c'est la série qui alimente les
 * indicateurs instantanés du jour et les bougies japonaises.
 *
 * Un point est écrit dès qu'un trade est exécuté, puis régulièrement tant que
 * des positions sont ouvertes (voir `performance-intraday.recorder.ts`). Le
 * module n'écrit jamais dans les tables de trading : il lit `trade_executions`
 * et `trading_positions` en lecture seule pour savoir quand échantillonner.
 */
@Entity({ name: 'performance_intraday_values' })
@Index('idx_performance_intraday_values_portfolio_time', ['portfolioId', 'capturedAt'])
export class PerformanceIntradayValue {
  @PrimaryGeneratedColumn('uuid') id!: string;

  @Column({ name: 'portfolio_id', type: 'uuid' }) portfolioId!: string;

  /** Instant de la mesure : c'est l'abscisse des bougies. */
  @Column({ name: 'captured_at', type: 'timestamptz' }) capturedAt!: Date;

  @Column({ name: 'total_value', type: 'numeric', precision: 18, scale: 2 })
  totalValue!: string;

  /** Origine du point : `trade` (exécution détectée) ou `tick` (échantillon périodique). */
  @Column({ type: 'varchar', length: 16, default: 'tick' }) source!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
