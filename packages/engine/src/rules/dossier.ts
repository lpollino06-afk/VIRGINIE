/**
 * Dossier (11 règles) : devis, information sur le dépassement, plafonds HLF, compte rendu,
 * consentement, accord préalable, actes remboursables sous conditions.
 */
import { parseDate } from '../dates.js';
import { fx, startsAny } from '../helpers.js';
import type { Row, RuleContext } from '../context.js';
import { num, yes } from '../values.js';
import { derived, rule, type RuleImpl } from './rule.js';

const ccamKnown = (ctx: RuleContext): Row[] => ctx.rows.filter((r) => r.nomenc === 'CCAM' && r.code && r.f);

export const dossierRules: RuleImpl[] = [
  // Branche devis / dépassement (une seule issue par ligne, calculée dans le contexte).
  derived('D1', 'ligne', (ctx) => ctx.devisDrafts),
  derived('D6', 'ligne', (ctx) => ctx.devisDrafts),
  derived('D2', 'ligne', (ctx) => ctx.devisDrafts),
  derived('D7', 'ligne', (ctx) => ctx.devisDrafts),
  derived('D8', 'ligne', (ctx) => ctx.devisDrafts),

  /** D9 : honoraire (forfaits C2S compris) au-dessus du plafond HLF 2026. */
  rule('D9', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const pl = ctx.hlf.get(r.code);
      const m = num(r.montant);
      const mm = m !== null ? m + (r.fdx || 0) : null;
      if (pl === undefined || mm === null) continue;
      if ((!r.D || r.D >= '2026-01-01' || ctx.hlfUser.has(r.code)) && mm > pl + 0.009) {
        const pn = ctx.refs.hlf.get(r.code);
        emit(
          r,
          `${r.code} facturé ${fx(mm)} € pour un plafond de ${fx(pl)} €${pn && !ctx.hlfUser.has(r.code) ? ' (panier ' + (pn[0] === 'RAC0' ? 'RAC 0' : 'RAC modéré') + ', 2026)' : ''}`,
        );
      }
    }
  }),

  rule(
    'D3',
    'ligne',
    (ctx, emit) => {
      if (!ctx.has('cr')) return;
      for (const r of ctx.rows) {
        if (((r.nomenc === 'CCAM' && startsAny(r.code, ctx.lists.radio)) || r.code === 'Z') && !yes(r.cr))
          emit(r, r.code);
      }
    },
    ['cr'],
  ),

  rule(
    'D4',
    'ligne',
    (ctx, emit) => {
      if (!ctx.has('consent')) return;
      for (const r of ctx.rows) {
        if (r.nomenc === 'CCAM' && startsAny(r.code, ctx.lists.consent) && !yes(r.consent)) emit(r, r.code);
      }
    },
    ['consent'],
  ),

  ...(['D5', 'D10'] as const).map((id) =>
    rule(id, 'ligne', (ctx, emit) => {
      for (const r of ccamKnown(ctx)) {
        const f = r.f!;
        if (!f.ap) continue;
        const msg = `${r.code}${f.lib ? ' – ' + f.lib.slice(0, 70) : ''}`;
        if (ctx.has('ap')) {
          if (id === 'D5' && !parseDate(r.ap)) emit(r, msg);
        } else if (id === 'D10') emit(r, msg);
      }
    }),
  ),

  rule('D11', 'ligne', (ctx, emit) => {
    for (const r of ccamKnown(ctx)) {
      const f = r.f!;
      if (f.rsc && !((num(r.nr) || 0) > 0))
        emit(
          r,
          `${r.code}${f.notes ? ' – ' + f.notes.slice(0, 220) : ' – conditions précisées dans la CCAM'}`,
        );
    }
  }),
];
