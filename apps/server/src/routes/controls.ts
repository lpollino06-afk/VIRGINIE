/**
 * Contrôle : exécution sur l'import courant du centre, exemple fictif, suivi des points, exports.
 */
import type { FastifyInstance } from 'fastify';
import { issueStatusInputSchema, type ControlView } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { scopeOf } from './centreOf.js';

const attachment = (name: string): string =>
  `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`;
const stamp = () => new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h');

export async function controlRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.post('/api/controls', async (req, reply): Promise<ControlView | void> => {
    const c = scopeOf(req, ctx);
    try {
      const view = c.controls.runImport();
      ctx.events.emit({
        type: 'control',
        centreId: c.id,
        fileName: view.summary.fileName,
        bloq: view.summary.counts.bloq,
        alerte: view.summary.counts.alerte,
        auto: false,
      });
      return view;
    } catch (err) {
      return reply.code(422).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/controls/demo', async (req): Promise<ControlView> => scopeOf(req, ctx).controls.runDemo());

  app.get('/api/controls/current', async (req, reply): Promise<ControlView | void> => {
    return (
      scopeOf(req, ctx).controls.getCurrent() ??
      reply.code(404).send({ error: 'Aucun contrôle pour l’instant.' })
    );
  });

  app.put<{ Params: { key: string } }>('/api/issues/:key/status', async (req) => {
    const { status, comment } = issueStatusInputSchema.parse(req.body ?? {});
    scopeOf(req, ctx).controls.setStatus(decodeURIComponent(req.params.key), status, comment);
    return { ok: true };
  });

  app.get('/api/controls/current/export.csv', async (req, reply) => {
    const c = scopeOf(req, ctx);
    if (!c.controls.getCurrent()) return reply.code(404).send({ error: 'Aucun contrôle à exporter.' });
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', attachment(`Controle facturation ${stamp()}.csv`))
      .send(c.controls.csv());
  });

  app.get('/api/controls/current/export.xlsx', async (req, reply) => {
    const c = scopeOf(req, ctx);
    if (!c.controls.getCurrent()) return reply.code(404).send({ error: 'Aucun contrôle à exporter.' });
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', attachment(`Controle facturation ${stamp()}.xlsx`))
      .send(c.controls.xlsx());
  });

  app.post('/api/controls/current/report', async (req, reply) => {
    const c = scopeOf(req, ctx);
    if (!c.controls.getCurrent()) return reply.code(404).send({ error: 'Aucun contrôle à enregistrer.' });
    return { file: c.controls.saveReport() };
  });
}
