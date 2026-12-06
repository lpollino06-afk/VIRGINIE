/**
 * Paramètres du centre (et réglages communs du logiciel), centres suivis, écran d'accueil.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  centreInputSchema,
  settingsPatchSchema,
  type CentreView,
  type DashboardView,
  type Settings,
} from '@cfs/shared';
import type { AppContext } from '../context.js';
import { getSettings, updateSettings } from '../services/settings.js';
import { centreIdOf } from './centreOf.js';

export async function settingsRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/settings', async (req): Promise<Settings> => getSettings(ctx.db, centreIdOf(req, ctx)));

  app.put('/api/settings', async (req): Promise<Settings> => {
    const patch = settingsPatchSchema.parse(req.body ?? {});
    const saved = updateSettings(ctx.db, centreIdOf(req, ctx), patch);
    ctx.onSettingsChanged?.(Object.keys(patch));
    return saved;
  });

  // --- Centres -------------------------------------------------------------------------------

  app.get('/api/centres', async (): Promise<CentreView[]> => ctx.centres.list());

  app.post('/api/centres', async (req): Promise<CentreView> => {
    const { name } = centreInputSchema.parse(req.body ?? {});
    return ctx.centres.create(name);
  });

  app.put<{ Params: { id: string } }>('/api/centres/:id', async (req): Promise<CentreView> => {
    const { name } = centreInputSchema.parse(req.body ?? {});
    return ctx.centres.rename(Number(req.params.id), name);
  });

  /** Suppression d'un centre et de ses données : le nom exact du centre doit être confirmé. */
  app.delete<{ Params: { id: string } }>('/api/centres/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const { confirm } = z.object({ confirm: z.string().default('') }).parse(req.query);
    const centre = ctx.centres.list().find((c) => c.id === id);
    if (!centre) return reply.code(404).send({ error: 'Centre introuvable.' });
    if (confirm.trim() !== centre.name)
      return reply.code(400).send({ error: 'Confirmation manquante : tapez le nom exact du centre.' });
    try {
      ctx.centres.remove(id);
    } catch (err) {
      return reply.code(409).send({ error: err instanceof Error ? err.message : String(err) });
    }
    ctx.onSettingsChanged?.(['watchEnabled']);
    return { ok: true };
  });

  /** Accueil : extracts du jour (mi-journée, fin de journée) de chaque centre. */
  app.get('/api/dashboard', async (req): Promise<DashboardView> => {
    const { date } = z
      .object({
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      })
      .parse(req.query);
    return ctx.centres.dashboard(date);
  });
}
