/**
 * Historique patient : statistiques, import en lot, retrait d'un import, sauvegarde,
 * restauration (format v1.6 compris), vidage, purge, chronologie d'un patient.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { historyChanges } from '@cfs/engine';
import type { HistoryStatsView, PatientTimelineView } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { backupDatabase } from '../services/backup.js';
import { ImportError } from '../services/import/read.js';
import { ImportService } from '../services/import/importService.js';
import { fileNameFrom } from './imports.js';
import { scopeOf } from './centreOf.js';

export async function historyRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/history/stats', async (req): Promise<HistoryStatsView> => scopeOf(req, ctx).history.stats());

  /** Import d'un export passé (un fichier par requête ; le navigateur envoie les fichiers un à un). */
  app.post('/api/history/imports', async (req, reply) => {
    if (!Buffer.isBuffer(req.body)) return reply.code(400).send({ error: 'Aucun fichier reçu.' });
    const fileName = fileNameFrom(req.headers['x-file-name']);
    const c = scopeOf(req, ctx);
    try {
      const { actes, sha256, rows } = ImportService.readForHistory(req.body, fileName, ctx.db, c.id);
      const changes = historyChanges(actes, fileName);
      const res = ctx.db
        .prepare(
          'INSERT INTO imports (centre_id, file_name, sha256, row_count, period_start, period_end, in_history) VALUES (?, ?, ?, ?, ?, ?, 1)',
        )
        .run(c.id, fileName, sha256, rows, changes.periodStart, changes.periodEnd);
      const { added } = c.history.apply(changes.ops, Number(res.lastInsertRowid));
      ctx.logger.info(`Historique : import en lot, ${rows} lignes, ${added} actes ajoutés`);
      return { fileName, rows, added };
    } catch (err) {
      if (err instanceof ImportError) return reply.code(422).send({ error: err.message });
      throw err;
    }
  });

  app.delete<{ Params: { id: string } }>('/api/history/imports/:id', async (req) => {
    return { removed: scopeOf(req, ctx).history.removeImport(Number(req.params.id)) };
  });

  app.get('/api/history/backup', async (req, reply) => {
    const data = scopeOf(req, ctx).history.exportLegacy();
    const name = `Historique patients ${new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h')}.json`;
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      )
      .send(JSON.stringify(data));
  });

  app.post('/api/history/restore', async (req, reply) => {
    let data: unknown = req.body;
    if (Buffer.isBuffer(data)) {
      try {
        data = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, ''));
      } catch {
        return reply.code(422).send({ error: 'Ce fichier n’est pas une sauvegarde lisible (JSON attendu).' });
      }
    }
    const d = data as { app?: string; actes?: unknown };
    if (!d || d.app !== 'cfs-historique' || !Array.isArray(d.actes)) {
      return reply
        .code(422)
        .send({ error: 'Ce fichier n’est pas une sauvegarde de l’historique (v1.6 ou ce logiciel).' });
    }
    backupDatabase(ctx.db, ctx.paths.backupsDir, 'avant-restauration');
    const c = scopeOf(req, ctx);
    const restored = c.history.restoreLegacy(d.actes);
    return { restored, total: c.history.count() };
  });

  app.delete('/api/history', async (req, reply) => {
    const { confirm } = z.object({ confirm: z.string().optional() }).parse(req.query);
    if (confirm !== 'VIDER')
      return reply.code(400).send({ error: 'Confirmation manquante : tapez VIDER pour vider l’historique.' });
    backupDatabase(ctx.db, ctx.paths.backupsDir, 'avant-vidage');
    return { removed: scopeOf(req, ctx).history.clear() };
  });

  app.post('/api/history/purge', async (req) => {
    const { years } = z.object({ years: z.number().int().min(1).max(30) }).parse(req.body ?? {});
    return { removed: scopeOf(req, ctx).history.purgeOlderThan(years) };
  });

  app.get<{ Params: { id: string } }>(
    '/api/patients/:id/timeline',
    async (req): Promise<PatientTimelineView> => {
      return scopeOf(req, ctx).history.timeline(decodeURIComponent(req.params.id));
    },
  );
}
