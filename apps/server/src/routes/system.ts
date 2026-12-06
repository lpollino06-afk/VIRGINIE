/**
 * Routes système : état du serveur, arrêt, informations « À propos ».
 */
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { APP_ID, APP_NAME, KNOWN_LIMITS, SHUTDOWN_TOKEN_HEADER, type About, type Health } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { currentSchemaVersion } from '../db/database.js';
import { isLoopback } from '../security.js';

const sameToken = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function systemRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  /** Utilisé par start.bat pour reconnaître une instance déjà lancée. */
  app.get('/api/health', async (): Promise<Health> => ({
    app: APP_ID,
    version: ctx.version,
    status: 'ok',
    port: ctx.getPort(),
    startedAt: ctx.startedAt,
  }));

  /** Arrêt propre (stop.bat) : depuis 127.0.0.1 uniquement, avec le jeton du dossier de données. */
  app.post('/api/shutdown', async (req, reply) => {
    const token = req.headers[SHUTDOWN_TOKEN_HEADER];
    if (
      !isLoopback(req.socket.remoteAddress) ||
      typeof token !== 'string' ||
      !sameToken(token, ctx.shutdownToken)
    ) {
      return reply.code(403).send({ error: 'Arrêt refusé : jeton local absent ou invalide.' });
    }
    ctx.requestShutdown('demande d’arrêt (stop.bat)');
    return reply.code(202).send({ status: 'arrêt en cours' });
  });

  app.get('/api/about', async (): Promise<About> => {
    const refs = ctx.db
      .prepare('SELECT name, version, effective_date AS effectiveDate FROM ref_versions ORDER BY name')
      .all() as { name: string; version: string; effectiveDate: string | null }[];
    return {
      app: APP_ID,
      name: APP_NAME,
      version: ctx.version,
      nodeVersion: process.version,
      dataDir: ctx.paths.dataDir,
      databaseFile: ctx.paths.databaseFile,
      schemaVersion: currentSchemaVersion(ctx.db),
      startedAt: ctx.startedAt,
      referentiels: refs,
      knownLimits: KNOWN_LIMITS.map((l) => ({ ...l })),
      recentErrors: ctx.logger.recentErrors().slice(0, 20),
    };
  });
}
