/**
 * Règles (activation, gravité, export / import de la configuration) et praticiens.
 */
import type { FastifyInstance } from 'fastify';
import {
  practitionerUpdateSchema,
  ruleUpdateSchema,
  rulesConfigFileSchema,
  type PractitionerView,
  type RuleView,
} from '@cfs/shared';
import type { AppContext } from '../context.js';
import {
  practitionersView,
  replaceOverrides,
  ruleOverrides,
  rulesView,
  setRuleOverride,
  updatePractitioner,
} from '../services/configService.js';
import { centreIdOf, scopeOf } from './centreOf.js';

export async function ruleRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/rules', async (req): Promise<RuleView[]> => rulesView(ctx.db, centreIdOf(req, ctx)));

  app.put<{ Params: { id: string } }>('/api/rules/:id', async (req, reply) => {
    const patch = ruleUpdateSchema.parse(req.body ?? {});
    try {
      setRuleOverride(ctx.db, centreIdOf(req, ctx), req.params.id, patch);
    } catch (err) {
      return reply.code(404).send({ error: err instanceof Error ? err.message : String(err) });
    }
    return rulesView(ctx.db, centreIdOf(req, ctx));
  });

  app.post('/api/rules/reset', async (req) => {
    ctx.db.prepare('DELETE FROM rule_overrides WHERE centre_id = ?').run(centreIdOf(req, ctx));
    return rulesView(ctx.db, centreIdOf(req, ctx));
  });

  app.get('/api/rules/config', async (req, reply) => {
    const file = { app: 'cfs-regles', v: 1, overrides: ruleOverrides(ctx.db, centreIdOf(req, ctx)) };
    const name = 'Configuration des regles.json';
    return reply.header('Content-Disposition', `attachment; filename="${name}"`).send(file);
  });

  app.post('/api/rules/config', async (req, reply) => {
    let body: unknown = req.body;
    if (Buffer.isBuffer(body)) {
      try {
        body = JSON.parse(body.toString('utf8').replace(/^\uFEFF/, ''));
      } catch {
        return reply.code(422).send({ error: 'Fichier illisible (JSON attendu).' });
      }
    }
    const parsed = rulesConfigFileSchema.safeParse(body);
    if (!parsed.success)
      return reply
        .code(422)
        .send({ error: 'Ce fichier n’est pas une configuration de règles exportée par ce logiciel.' });
    const n = replaceOverrides(ctx.db, centreIdOf(req, ctx), parsed.data.overrides);
    return { applied: n, rules: rulesView(ctx.db, centreIdOf(req, ctx)) };
  });

  app.get('/api/practitioners', async (req): Promise<PractitionerView[]> => {
    const c = scopeOf(req, ctx);
    const input = c.imports.controlInput();
    const seen = new Map<string, number>();
    for (const a of input?.actes ?? [])
      if (a.praticien) seen.set(a.praticien, (seen.get(a.praticien) ?? 0) + 1);
    return practitionersView(ctx.db, c.id, seen);
  });

  app.put<{ Params: { name: string } }>('/api/practitioners/:name', async (req) => {
    updatePractitioner(
      ctx.db,
      centreIdOf(req, ctx),
      decodeURIComponent(req.params.name),
      practitionerUpdateSchema.parse(req.body ?? {}),
    );
    return { ok: true };
  });
}
