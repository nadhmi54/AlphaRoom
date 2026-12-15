import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PerformanceIntradayService, SAMPLE_INTERVAL_MS } from './performance-intraday.service.js';

/**
 * Collecte intraday de la valeur du portefeuille.
 *
 * Implémentation native sans @nestjs/schedule, comme le job quotidien : un
 * `setInterval` appelle régulièrement `recordAll()`, qui enregistre un point
 * dès qu'un trade est détecté puis à cadence fixe tant que des positions sont
 * ouvertes. Désactivé sous `NODE_ENV=test` pour ne pas écrire pendant les tests.
 */
@Injectable()
export class PerformanceIntradayRecorder implements OnModuleInit {
  private readonly logger = new Logger(PerformanceIntradayRecorder.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly intraday: PerformanceIntradayService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.sample(), SAMPLE_INTERVAL_MS);
    this.timer.unref();
    this.logger.log(
      `Collecte intraday démarrée : un point toutes les ${SAMPLE_INTERVAL_MS / 1000} s tant que des positions sont ouvertes.`,
    );
  }

  /** Enregistre les points dus ; ne lève jamais (un échec est journalisé). */
  async sample(): Promise<void> {
    try {
      const { processed, failed } = await this.intraday.recordAll();
      if (processed > 0 || failed > 0) {
        this.logger.log(`Points intraday : ${processed} enregistré(s), ${failed} en échec.`);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Échec de la collecte intraday : ${reason}`);
    }
  }
}
