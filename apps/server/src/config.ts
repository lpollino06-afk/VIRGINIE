/**
 * Emplacements des fichiers de l'application et du dossier de données.
 *
 * - Le dossier APPLICATIF (remplacé à chaque mise à jour) contient `app/` (serveur, front)
 *   et `data-seed/` (référentiels livrés).
 * - Le dossier de DONNÉES (conservé entre les versions) est `%LOCALAPPDATA%\ControleFacturation`,
 *   ou celui indiqué par la variable CFS_DATA_DIR.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_FILES, DEFAULT_PORT } from '@cfs/shared';

/** Version injectée par esbuild au moment du build (absente en développement). */
declare const __APP_VERSION__: string | undefined;
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '2.0.0-dev';

export interface AppPaths {
  /** Dossier du code exécuté (`app/` en production, `apps/server/src` en développement). */
  appRoot: string;
  /** Front compilé (index.html + assets), ou null s'il n'a pas encore été construit. */
  webDir: string | null;
  /** Référentiels livrés avec l'application. */
  seedDir: string | null;
  dataDir: string;
  databaseFile: string;
  logsDir: string;
  reportsDir: string;
  backupsDir: string;
  portFile: string;
  pidFile: string;
  tokenFile: string;
}

const firstExisting = (candidates: string[]): string | null => candidates.find((p) => existsSync(p)) ?? null;

/** Dossier de données : CFS_DATA_DIR, sinon %LOCALAPPDATA%\ControleFacturation. */
export function resolveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.CFS_DATA_DIR && env.CFS_DATA_DIR.trim()) return resolve(env.CFS_DATA_DIR.trim());
  const localAppData = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  return join(localAppData, 'ControleFacturation');
}

/** Port de départ : CFS_PORT s'il est valide, sinon 5178. */
export function resolveBasePort(env: NodeJS.ProcessEnv = process.env): number {
  const p = Number(env.CFS_PORT);
  return Number.isInteger(p) && p > 0 && p < 65536 ? p : DEFAULT_PORT;
}

/** Calcule tous les chemins et crée les sous-dossiers de données manquants. */
export function resolvePaths(env: NodeJS.ProcessEnv = process.env, appRoot?: string): AppPaths {
  const root = appRoot ?? dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(root, '..', '..', '..'); // depuis apps/server/src en développement
  const dataDir = resolveDataDir(env);
  const paths: AppPaths = {
    appRoot: root,
    webDir: firstExisting([join(root, 'web'), join(repoRoot, 'apps', 'web', 'dist')]),
    seedDir: firstExisting([join(root, '..', 'data-seed'), join(repoRoot, 'data-seed')]),
    dataDir,
    databaseFile: join(dataDir, DATA_FILES.database),
    logsDir: join(dataDir, DATA_FILES.logsDir),
    reportsDir: join(dataDir, DATA_FILES.reportsDir),
    backupsDir: join(dataDir, DATA_FILES.backupsDir),
    portFile: join(dataDir, DATA_FILES.port),
    pidFile: join(dataDir, DATA_FILES.pid),
    tokenFile: join(dataDir, DATA_FILES.token),
  };
  for (const dir of [paths.dataDir, paths.logsDir, paths.reportsDir, paths.backupsDir]) {
    mkdirSync(dir, { recursive: true });
  }
  return paths;
}
