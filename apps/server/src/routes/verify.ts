/**
 * « Vérifier un acte » avant facturation, et autocomplétion (codes, patients, praticiens).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { verifyAct } from '@cfs/engine';
import { normHeader, verifyInputSchema, type SuggestionView, type VerifyView } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { ruleOverrides, runParams } from '../services/configService.js';
import { frenchify } from '../services/controlService.js';
import { scopeOf } from './centreOf.js';

export async function verifyRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.post('/api/verify', async (req): Promise<VerifyView> => {
    const v = verifyInputSchema.parse(req.body ?? {});
    const code = v.code.toUpperCase().replace(/\s/g, '');
    const refs = ctx.refs.get();
    const c = scopeOf(req, ctx);
    const history = c.history.forPatients([v.patient]);
    const r = verifyAct(
      { ...v, code },
      { history, params: runParams(ctx.db, c.id), refs, overrides: ruleOverrides(ctx.db, c.id) },
    );
    const ccam = refs.ccam?.get(code);
    const ngap = refs.l.lettresConnues.includes(code) || refs.ngapLetters.has(code);
    return {
      status: r.status,
      codeLabel: ccam ? ccam.lib : ngap ? 'Acte NGAP' : 'Code inconnu des nomenclatures',
      knownCode: !!ccam || ngap,
      issues: r.issues.map((i) => ({
        key: i.key,
        ruleId: i.ruleId,
        category: i.category,
        severity: i.severity,
        label: i.label,
        source: i.source,
        message: frenchify(i.message),
        line: i.line,
        status: null,
        comment: '',
      })),
      possibleFrom: r.possibleFrom,
      related: r.related.slice(0, 60).map((h) => ({
        date: h.date,
        code: h.code,
        teeth: h.teeth,
        coef: h.coef,
        practitioner: h.practitioner,
        invoice: h.invoice,
        amount: h.amount,
        source: h.source,
      })),
      historyCount: r.historyCount,
    };
  });

  const q = z.object({ q: z.string().max(100).default('') });

  app.get('/api/autocomplete/codes', async (req): Promise<SuggestionView[]> => {
    const term = q.parse(req.query).q.trim();
    if (!term) return [];
    const up = term.toUpperCase();
    const words = normHeader(term).split('_').filter(Boolean);
    const ccam = ctx.db
      .prepare(
        `SELECT code, label FROM ccam_codes WHERE ${words.map(() => 'search LIKE ?').join(' AND ')}
         ORDER BY (code LIKE ?) DESC, code LIMIT 8`,
      )
      .all(...words.map((w) => `%${w}%`), `${up}%`) as { code: string; label: string }[];
    const ngap = ctx.db
      .prepare(
        'SELECT letter AS code, label FROM ngap_letters WHERE letter LIKE ? ORDER BY length(letter), letter LIMIT 5',
      )
      .all(`${up}%`) as { code: string; label: string }[];
    return [...ngap, ...ccam].slice(0, 10).map((x) => ({ value: x.code, label: x.label }));
  });

  app.get('/api/autocomplete/patients', async (req): Promise<SuggestionView[]> => {
    const term = q.parse(req.query).q.trim();
    if (!term) return [];
    return scopeOf(req, ctx)
      .history.searchPatients(term)
      .map((p) => ({
        value: p.patient,
        label: `${p.acts} actes, dernier le ${p.last.split('-').reverse().join('/')}`,
      }));
  });

  app.get('/api/autocomplete/practitioners', async (req): Promise<SuggestionView[]> => {
    return scopeOf(req, ctx)
      .history.practitioners()
      .map((p) => ({ value: p, label: '' }));
  });
}
