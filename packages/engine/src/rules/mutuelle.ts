/**
 * Mutuelle (13 règles, désactivées par défaut) : droits AMO / AMC, tiers payant, parts, C2S.
 * M1, M2, M3, M5, C1 : une seule fois par séance (dédoublonnage dans run.ts).
 */
import { parseDate } from '../dates.js';
import { fx } from '../helpers.js';
import { dep, fd, isC2S, isODForPro, isTO, type Row, type RuleContext } from '../context.js';
import { num, yes } from '../values.js';
import { derived, rule, type RuleImpl } from './rule.js';

/** Tiers payant : colonne, sinon « AMO+AMC » si une part complémentaire est facturée. */
const tiersPayant = (r: Row): string => r.tp.toUpperCase() || ((num(r.pAmc) || 0) > 0 ? 'AMO+AMC' : '');

export const mutuelleRules: RuleImpl[] = [
  rule(
    'M1',
    'patient',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        const amoF = parseDate(r.amoFin);
        if (amoF && r.D && amoF < r.D) emit(r, `Droits AMO clos le ${fd(amoF)}`);
      }
    },
    ['amoFin'],
  ),

  rule('M2', 'patient', (ctx, emit) => {
    for (const r of ctx.rows) {
      if (tiersPayant(r).includes('AMC') && !r.amc) {
        emit(r, `Part complémentaire de ${fx(num(r.pAmc) || 0)} € sans mutuelle renseignée`);
      }
    }
  }),

  rule(
    'M5',
    'patient',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (tiersPayant(r).includes('AMC') && r.amc && !r.amcNum && ctx.has('amcNum') && !isC2S(r))
          emit(r, r.amc.trim());
      }
    },
    ['amcNum'],
  ),

  rule(
    'M3',
    'patient',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        const amcF = parseDate(r.amcFin);
        if (tiersPayant(r).includes('AMC') && amcF && r.D && amcF < r.D)
          emit(r, `${r.amc} : droits clos le ${fd(amcF)}`);
      }
    },
    ['amcFin'],
  ),

  rule('M4', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const m = num(r.montant);
      const pa = [num(r.pAmo), num(r.pAmc), num(r.pPat)];
      if (m === null || !pa.some((x) => x !== null)) continue;
      const s = pa.reduce<number>((a, b) => a + (b || 0), 0);
      if (Math.abs(s - m) > 0.01) emit(r, `Parts ${fx(s)} € pour ${fx(m)} € facturés`);
    }
  }),

  rule(
    'C1',
    'patient',
    (ctx, emit) => {
      for (const r of ctx.rows)
        if (isC2S(r) && (num(r.pPat) || 0) > 0.009) emit(r, `Part patient de ${fx(num(r.pPat)!)} €`);
    },
    ['amc'],
  ),

  rule(
    'C8',
    'seance',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (isC2S(r) && r.code === 'FDO' && !r.fdoOk)
          emit(r, `FDO ${fx(num(r.montant) || 0)} € sans TO 90, 180 ou 60 le même jour`);
      }
    },
    ['amc'],
  ),

  ...(['C2', 'C3'] as const).map((id) =>
    rule(
      id,
      'ligne',
      (ctx, emit) => {
        for (const r of ctx.rows) {
          if (!isC2S(r)) continue;
          const d = dep(ctx, r);
          if (
            d > 0.009 &&
            !ctx.refs.c2s.has(r.code) &&
            !(isTO(r) && ctx.refs.c2sOdf.has(r.coefN as number)) &&
            r.code !== 'FDO'
          ) {
            if ((isODForPro(ctx, r) ? 'C3' : 'C2') === id) emit(r, `Dépassement de ${fx(d)} € (${r.code})`);
          }
        }
      },
      ['amc'],
    ),
  ),

  /** C4 : branche « soin conservateur ou chirurgical avec dépassement » du legacy. */
  derived('C4', 'ligne', (ctx) => ctx.devisDrafts),

  rule(
    'C5',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        const c = ctx.refs.c2s.get(r.code);
        const m = num(r.montant);
        if (!isC2S(r) || !c || m === null) continue;
        const [cd, tr, mx] = c;
        const tot = m + (r.fdx || 0);
        if (tot > mx + 0.009)
          emit(
            r,
            `${r.code} : ${fx(tot)} € facturés pour un tarif maximum C2S de ${fx(mx)} € (${cd}, tarif de responsabilité ${fx(tr)} €)`,
          );
      }
    },
    ['amc'],
  ),

  ...(['C6', 'C7'] as const).map((id) =>
    rule(
      id,
      'ligne',
      (ctx: RuleContext, emit) => {
        for (const r of ctx.rows) {
          const m = num(r.montant);
          const o = ctx.refs.c2sOdf.get(r.coefN as number);
          if (!isC2S(r) || !isTO(r) || m === null || !o) continue;
          const [tr, mx0, lb] = o;
          const tot = m + (r.fdx || 0);
          const chir = r.coefN === 90 && (yes(r.chir) || (r.age !== null && r.age >= 16));
          const mx = chir ? ctx.refs.c2sOdfPreChirurgie : mx0;
          if (tot > mx + 0.009) {
            if (id === 'C6') {
              emit(
                r,
                `TO ${r.coefN} (${chir ? 'multiattaches après 16 ans, préalable à la chirurgie' : lb}) : ${fx(tot)} € facturés pour un maximum C2S de ${fx(mx)} € (base ${fx(tr)} €)`,
              );
            }
          } else if (r.coefN === 90 && !chir && tot > 333.009 && id === 'C7') {
            emit(
              r,
              `TO 90 à ${fx(tot)} € : vérifier que le traitement est avec multiattaches (sinon maximum 333,00 €)`,
            );
          }
        }
      },
      ['amc'],
    ),
  ),
];
