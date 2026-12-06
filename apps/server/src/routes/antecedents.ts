/**
 * Antécédents des patients (dossier patient) du centre : import d'un fichier, correction des
 * colonnes, imports passés, vidage, antécédents d'un patient.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ANTECEDENT_FIELD_KEYS,
  ANTECEDENT_PROFILE,
  antecedentOverridesSchema,
  type AntecedentImportResult,
  type AntecedentsView,
  type PatientAntecedentView,
} from '@cfs/shared';
import type { AppContext } from '../context.js';
import { backupDatabase } from '../services/backup.js';
import { ImportError } from '../services/import/read.js';
import { saveOverrides } from '../services/mappings.js';
import { scopeOf } from './centreOf.js';
import { fileNameFrom } from './imports.js';

export async function antecedentRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/antecedents', async (req): Promise<AntecedentsView> => scopeOf(req, ctx).antecedents.view());

  /** Import d'un fichier d'antécédents : ses lignes s'ajoutent à celles déjà connues. */
  app.post('/api/antecedents', async (req, reply) => {
    if (!Buffer.isBuffer(req.body)) return reply.code(400).send({ error: 'Aucun fichier reçu.' });
    const fileName = fileNameFrom(req.headers['x-file-name']);
    try {
      const r: AntecedentImportResult = scopeOf(req, ctx).antecedents.importFile(req.body, fileName);
      ctx.logger.info(
        `Antécédents : ${r.rows} lignes, ${r.added} ajoutées, ${r.duplicates} déjà connues, ${r.invalid} ignorées`,
      );
      return r;
    } catch (err) {
      if (err instanceof ImportError) return reply.code(422).send({ error: err.message });
      throw err;
    }
  });

  /** Correction des colonnes (enregistrée pour les prochains fichiers), puis nouvelle lecture du dernier. */
  app.put('/api/antecedents/mapping', async (req) => {
    const overrides = antecedentOverridesSchema.parse(req.body ?? {});
    saveOverrides(ctx.db, ANTECEDENT_PROFILE, overrides, ANTECEDENT_FIELD_KEYS);
    return { result: scopeOf(req, ctx).antecedents.reapplyLast() };
  });

  app.delete<{ Params: { id: string } }>('/api/antecedents/imports/:id', async (req) => ({
    removed: scopeOf(req, ctx).antecedents.removeImport(Number(req.params.id)),
  }));

  app.delete('/api/antecedents', async (req, reply) => {
    const { confirm } = z.object({ confirm: z.string().optional() }).parse(req.query);
    if (confirm !== 'VIDER')
      return reply
        .code(400)
        .send({ error: 'Confirmation manquante : tapez VIDER pour vider les antécédents.' });
    backupDatabase(ctx.db, ctx.paths.backupsDir, 'avant-vidage-antecedents');
    return { removed: scopeOf(req, ctx).antecedents.clear() };
  });

  app.get<{ Params: { id: string } }>(
    '/api/patients/:id/antecedents',
    async (req): Promise<PatientAntecedentView[]> =>
      scopeOf(req, ctx).antecedents.forPatient(decodeURIComponent(req.params.id)),
  );
}
