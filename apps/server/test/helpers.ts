/**
 * Outils de test : application isolée (dossier de données temporaire, base migrée).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { resolvePaths, type AppPaths } from '../src/config.js';
import type { AppContext } from '../src/context.js';
import { migrate, openDatabase, type Database } from '../src/db/database.js';
import { createServices } from '../src/services/appContext.js';
import { Logger } from '../src/services/logger.js';
import { loadSeeds } from '../src/services/referentiels/seed.js';

export const PORT = 5178;
export const HOST = { host: `127.0.0.1:${PORT}` };
export const REPO = resolve(import.meta.dirname, '..', '..', '..');

export interface TestApp {
  app: FastifyInstance;
  db: Database;
  dir: string;
  paths: AppPaths;
  shutdownReasons: string[];
  close: () => Promise<void>;
}

export async function createTestApp(opts: { seeds?: boolean } = {}): Promise<TestApp> {
  const dir = mkdtempSync(join(tmpdir(), 'cfs-test-'));
  const paths = { ...resolvePaths({ CFS_DATA_DIR: dir }), webDir: null, seedDir: join(REPO, 'data-seed') };
  const db = openDatabase(paths.databaseFile);
  migrate(db, { backupsDir: paths.backupsDir });
  if (opts.seeds) loadSeeds(db, paths.seedDir);
  const shutdownReasons: string[] = [];
  const logger = new Logger(paths.logsDir);
  const ctx: AppContext = {
    db,
    ...createServices(db, paths, logger),
    paths,
    logger,
    version: 'test',
    startedAt: new Date().toISOString(),
    getPort: () => PORT,
    shutdownToken: 'jeton-de-test',
    requestShutdown: (r) => shutdownReasons.push(r),
  };
  const app = await buildApp(ctx);
  return {
    app,
    db,
    dir,
    paths,
    shutdownReasons,
    close: async () => {
      await app.close();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Envoie un fichier comme le fait le front (corps brut + nom dans x-file-name). */
export const upload = (app: FastifyInstance, url: string, fileName: string, body: Buffer) =>
  app.inject({
    method: 'POST',
    url,
    headers: {
      ...HOST,
      'content-type': 'application/octet-stream',
      'x-file-name': encodeURIComponent(fileName),
    },
    payload: body,
  });
