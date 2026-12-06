/**
 * Événements temps réel (SSE), ouverture des dossiers dans l'Explorateur, raccourci Bureau,
 * migration des paramètres de la v1.6.
 */
import { mkdirSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { migrateV16Params } from '../services/migration.js';
import { createDesktopShortcut, openFolder } from '../services/windows.js';
import { centreIdOf, scopeOf } from './centreOf.js';

export async function systemExtraRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  /** Flux d'événements : nouvel export contrôlé automatiquement, erreur de surveillance… */
  app.get('/api/events', (req, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    });
    res.write('retry: 5000\n\n');
    const unsubscribe = ctx.events.subscribe((e) => res.write(`data: ${JSON.stringify(e)}\n\n`));
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => {
      clearInterval(ping);
      unsubscribe();
    });
  });

  app.post('/api/system/open-folder', async (req, reply) => {
    const { target } = z
      .object({ target: z.enum(['data', 'reports', 'logs', 'backups']) })
      .parse(req.body ?? {});
    const path = {
      data: ctx.paths.dataDir,
      reports: scopeOf(req, ctx).controls.reportsDir(),
      logs: ctx.paths.logsDir,
      backups: ctx.paths.backupsDir,
    }[target];
    if (process.platform !== 'win32')
      return reply.code(501).send({ error: 'Disponible uniquement sous Windows.' });
    mkdirSync(path, { recursive: true });
    openFolder(path);
    return { path };
  });

  app.post('/api/system/desktop-shortcut', async (_req, reply) => {
    if (process.platform !== 'win32')
      return reply.code(501).send({ error: 'Disponible uniquement sous Windows.' });
    try {
      return { path: createDesktopShortcut(ctx.paths.appRoot) };
    } catch (err) {
      return reply.code(500).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/migration/v16-params', async (req, reply) => {
    const { json } = z.object({ json: z.string().min(2).max(2_000_000) }).parse(req.body ?? {});
    try {
      const report = migrateV16Params(ctx.db, centreIdOf(req, ctx), json);
      ctx.refs.invalidate();
      ctx.logger.info(`Migration v1.6 : ${JSON.stringify(report)}`);
      return report;
    } catch (err) {
      return reply.code(422).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });
}
