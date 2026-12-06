/**
 * Facturation (7 règles) : avoirs, refacturations, doublons, mode dégradé, délais, prescription.
 */
import { daysBetween } from '../dates.js';
import { workingDays } from '../helpers.js';
import { fd } from '../context.js';
import { derived, rule, type RuleImpl } from './rule.js';

export const facturationRules: RuleImpl[] = [
  /** F1 : facture annulée par un avoir présent dans l'extraction. */
  derived('F1', 'facture', (ctx) => ctx.pairDrafts),
  /** F2 : avoir dont la facture est absente de l'extraction. */
  derived('F2', 'facture', (ctx) => ctx.pairDrafts),
  /** F3 : acte annulé puis refacturé sous un autre praticien ou à une autre date. */
  derived('F3', 'patient', (ctx) => ctx.pairDrafts),

  /** F4 : même code, mêmes dents, même coefficient dans la séance, sur deux factures différentes. */
  rule('F4', 'seance', (ctx, emit) => {
    for (const g of ctx.groups) {
      const seen = new Map<string, (typeof g)[number]>();
      for (const x of g) {
        const s = `${x.code}|${x.dl.join(',')}|${x.coefN}`;
        const o = seen.get(s);
        if (o && o.numFact && x.numFact && o.numFact !== x.numFact) {
          emit(
            x,
            `${x.code} facturé sur ${o.numFact} et ${x.numFact}${x.dent ? ' (dent ' + x.dent + ')' : ''}`,
          );
        }
        seen.set(s, x);
      }
    }
  }),

  /** F5 : feuille de soins en mode dégradé ou non sécurisé (une fois par facture). */
  rule(
    'F5',
    'facture',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (/d[ée]grad|non s[ée]cur/i.test(r.modeFact)) {
          emit(
            r,
            `${r.typeFact || 'FSE'} ${r.modeFact.toLowerCase()}${r.numFact ? ' – facture ' + r.numFact : ''}`,
          );
        }
      }
    },
    ['modeFact'],
  ),

  /** F6 : facture émise au-delà du délai (jours ouvrés). */
  rule(
    'F6',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (!r.F || !r.D) continue;
        const dd = daysBetween(r.D, r.F);
        if (dd > 730 || dd <= ctx.delai) continue;
        const wo = workingDays(r.D, r.F);
        if (wo > ctx.delai)
          emit(r, `Acte du ${fd(r.D)} facturé le ${fd(r.F)} (${wo} jours ouvrés, seuil ${ctx.delai})`);
      }
    },
    ['dateFact'],
  ),

  /** F7 : acte de plus de 2 ans (prescription). */
  rule(
    'F7',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (!r.F || !r.D) continue;
        const dd = daysBetween(r.D, r.F);
        if (dd > 730) emit(r, `Acte du ${fd(r.D)} facturé le ${fd(r.F)} (${dd} jours)`);
      }
    },
    ['dateFact'],
  ),
];
