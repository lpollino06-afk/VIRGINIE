/**
 * Import d'un export et correspondance des colonnes.
 *
 * Le fichier est envoyé tel quel (application/octet-stream) ; son nom est dans l'en-tête
 * `x-file-name` (encodé URI). Pas de formulaire multipart : plus simple et sans dépendance.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  extractSlotSchema,
  mappingProfileSchema,
  type ImportRows,
  type ImportSummary,
  type MappingProfile,
} from '@cfs/shared';
import type { AppContext } from '../context.js';
import { ImportError } from '../services/import/read.js';
import { getOverrides, saveOverrides } from '../services/mappings.js';
import { scopeOf } from './centreOf.js';

const NOT_FOUND = {
  error: 'Cet import n’est plus disponible (le logiciel a été redémarré). Importez à nouveau le fichier.',
};

export const fileNameFrom = (header: unknown): string => {
  const raw = typeof header === 'string' ? header : '';
  try {
    return decodeURIComponent(raw).replace(/[\\/]/g, '_').slice(0, 255) || 'export';
  } catch {
    return raw || 'export';
  }
};

export async function importRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.post('/api/imports', async (req, reply): Promise<ImportSummary | void> => {
    const body = req.body;
    if (!Buffer.isBuffer(body)) {
      return reply.code(400).send({ error: 'Aucun fichier reçu.' });
    }
    const fileName = fileNameFrom(req.headers['x-file-name']);
    // Créneau de l'extract (en-tête x-cfs-slot : « midi » ou « soir ») ; absent = import ponctuel.
    const slotRaw = req.headers['x-cfs-slot'];
    const slot = slotRaw ? extractSlotSchema.parse(slotRaw) : null;
    const c = scopeOf(req, ctx);
    try {
      const summary = c.imports.importFile(body, fileName, slot);
      ctx.logger.info(
        `Import : ${summary.rowCount} lignes, ${summary.formatDetail}, profil ${summary.profile}`,
      );
      // Le contrôle est lancé aussitôt (s'il manque une colonne indispensable, l'écran l'explique).
      try {
        const view = c.controls.runImport(summary.id);
        ctx.events.emit({
          type: 'control',
          centreId: c.id,
          fileName,
          bloq: view.summary.counts.bloq,
          alerte: view.summary.counts.alerte,
          auto: false,
        });
      } catch (err) {
        ctx.logger.error('Contrôle après import impossible', err);
      }
      return summary;
    } catch (err) {
      if (err instanceof ImportError) return reply.code(422).send({ error: err.message });
      throw err;
    }
  });

  app.get('/api/imports/current', async (req, reply): Promise<ImportSummary | void> => {
    const s = scopeOf(req, ctx).imports.current();
    return s ?? reply.code(404).send({ error: 'Aucun export importé pour l’instant.' });
  });

  app.get<{ Params: { id: string } }>(
    '/api/imports/:id',
    async (req, reply): Promise<ImportSummary | void> => {
      return scopeOf(req, ctx).imports.get(req.params.id) ?? reply.code(404).send(NOT_FOUND);
    },
  );

  const rowsQuery = z.object({
    offset: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(5000).default(2000),
  });
  app.get<{ Params: { id: string } }>(
    '/api/imports/:id/rows',
    async (req, reply): Promise<ImportRows | void> => {
      const { offset, limit } = rowsQuery.parse(req.query);
      const page = scopeOf(req, ctx).imports.rows(req.params.id, offset, limit);
      return page ? { ...page, offset } : reply.code(404).send(NOT_FOUND);
    },
  );

  app.get<{ Params: { profile: string } }>(
    '/api/mappings/:profile',
    async (req): Promise<MappingProfile> => ({
      profile: req.params.profile,
      overrides: getOverrides(ctx.db, req.params.profile),
    }),
  );

  app.put<{ Params: { profile: string } }>('/api/mappings/:profile', async (req): Promise<MappingProfile> => {
    const { overrides } = mappingProfileSchema.pick({ overrides: true }).parse(req.body ?? {});
    return { profile: req.params.profile, overrides: saveOverrides(ctx.db, req.params.profile, overrides) };
  });
}
