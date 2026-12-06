import { isAbsolute, resolve, sep } from 'node:path';

/**
 * Configuration du module Stress Testing (Phase 9, lecture seule).
 *
 * Les fichiers M10/M11 ne sont jamais référencés par un chemin fourni par le
 * client : ils sont résolus à partir d'une liste blanche et du répertoire de
 * données configuré. Un chemin absolu ou contenant `..` ne peut donc jamais
 * sortir du répertoire de données.
 */

export const STRESS_TESTING_DATA_DIR_ENV = 'STRESS_TESTING_DATA_DIR';
export const STRESS_TESTING_VERIFY_HASHES_ENV = 'STRESS_TESTING_VERIFY_HASHES';

/** Sorties Phase 9 par défaut, relatives au dossier `backend/` en développement. */
export const DEFAULT_DATA_DIR_CANDIDATES = [
  '../stress_testing_data_preparation/phase_9/outputs',
  'stress_testing_data_preparation/phase_9/outputs',
] as const;

/**
 * Liste blanche des fichiers consommés. Les clés sont des noms logiques
 * exposables (sans chemin hôte), les valeurs des chemins relatifs au
 * répertoire de données.
 */
export const ALLOWED_FILES = {
  m10Manifest: 'm10/run_manifest.json',
  m10Results: 'm10/bank_stress_results.csv',
  m10Summary: 'm10/scenario_impact_summary.csv',
  m10Log: 'm10/calculation_log.csv',
  m10Validation: 'm10/m10_validation.csv',
  m11Manifest: 'm11/run_manifest.json',
  m11Validation: 'm11/validation_report.csv',
} as const;

export type AllowedFileKey = keyof typeof ALLOWED_FILES;

const ALLOWED_RELATIVE_PATHS = new Set<string>(Object.values(ALLOWED_FILES));

/**
 * Résout un fichier de la liste blanche sous `dataDir`.
 *
 * Refuse tout chemin non listé, absolu, ou qui sortirait du répertoire de
 * données après normalisation. Utilisé par le repository et couvert par les
 * tests de traversée de chemin.
 */
export function resolveAllowedFile(dataDir: string, relativePath: string): string {
  if (!relativePath || isAbsolute(relativePath) || relativePath.includes('\0')) {
    throw new Error('Chemin de fichier non autorisé.');
  }
  if (!ALLOWED_RELATIVE_PATHS.has(relativePath)) {
    throw new Error('Fichier hors liste blanche.');
  }

  const base = resolve(dataDir);
  const target = resolve(base, relativePath);
  const prefix = base.endsWith(sep) ? base : `${base}${sep}`;
  if (target !== base && !target.startsWith(prefix)) {
    throw new Error('Chemin hors du répertoire de données.');
  }
  return target;
}

/** `true` par défaut ; seules les valeurs explicitement négatives désactivent. */
export function parseVerifyHashes(value: string | undefined): boolean {
  if (value === undefined) return true;
  const normalized = value.trim().toLowerCase();
  if (['false', '0', 'no', 'off', 'non'].includes(normalized)) return false;
  return true;
}

export function defaultDataDirCandidates(cwd = process.cwd()): string[] {
  return DEFAULT_DATA_DIR_CANDIDATES.map((candidate) => resolve(cwd, candidate));
}
