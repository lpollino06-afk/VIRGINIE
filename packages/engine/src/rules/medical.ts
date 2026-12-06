/**
 * Médical (30 règles) : majorations de coordination (MCS…), téléconsultation et téléexpertise,
 * urgences, majorations horaires, âges, fréquences, dépassements, spécialités réservées,
 * cumuls consultation + acte, ophtalmologie.
 */
import { daysBetween, yearOf } from '../dates.js';
import { byDate, dep, fd, groupBy, isC2S, type Row, type RuleContext } from '../context.js';
import { dayOfWeek, fx, isHoliday } from '../helpers.js';
import { num } from '../values.js';
import { codesOf, rule, type Emit, type RuleImpl } from './rule.js';

const eachGroup =
  (body: (g: Row[], c: ReturnType<typeof codesOf>, emit: Emit, ctx: RuleContext) => void) =>
  (ctx: RuleContext, emit: Emit) => {
    for (const g of ctx.groups) body(g, codesOf(g), emit, ctx);
  };

const GEN = ['G', 'GS', 'VG', 'VGS'];
const SPECIALIST_CONSULT = [
  'C',
  'CS',
  'CNP',
  'CNPSY',
  'CsC',
  'CSC',
  'V',
  'VS',
  'APC',
  'APY',
  'ACD',
  'COE',
  'CCX',
];
const AVIS = ['APC', 'APY', 'ACD'];
const COORD = ['MCS', 'MCC', 'MCG'];

/** Ligne de consultation + actes dérogatoires (CUMUL) de la séance. */
function cumulPairs(ctx: RuleContext, g: Row[]) {
  const L = ctx.refs.l;
  const cc = g.filter((x) => x.nomenc === 'CCAM');
  const cons = g.filter((x) => L.consultations.includes(x.code));
  return cons.length && cc.length ? cc.filter((x) => L.cumulConsultation[x.code]) : [];
}

/** Compteurs sur le jour + l'historique (TE2, GL, IMT, avis ponctuels, CCP, CDE, VL, RNO). */
function counters(ctx: RuleContext, codes: string[], keyOf: (r: Row) => string): Map<string, Row[]> {
  const m = groupBy(
    ctx.allr.filter((r) => codes.includes(r.code)),
    keyOf,
  );
  for (const L of m.values()) L.sort(byDate);
  return m;
}

/** Premier acte du jour à partir du rang i (legacy `addL`). */
const pickFrom = (L: Row[], i: number): Row | undefined => L.slice(i).find((x) => !x.hist);

export const medicalRules: RuleImpl[] = [
  rule(
    'MD1',
    'seance',
    eachGroup((g, { cds, has }, emit, ctx) => {
      const dep0 = g.some(
        (x) =>
          ((ctx.has('depass')
            ? num(x.depass)
            : (num(x.montant) ?? 0) - (num(x.base) ?? num(x.montant) ?? 0)) ?? 0) > 0.009,
      );
      if (COORD.some(has) && dep0)
        emit(g[0]!, `${cds.filter((c) => COORD.includes(c)).join(', ')} avec dépassement`);
    }),
  ),

  rule(
    'MC1',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (!has('MCS')) return;
      const m0 = g.find((x) => x.code === 'MCS')!;
      if (g.some((x) => x.spe === 'MG') || GEN.some(has)) {
        emit(
          m0,
          `MCS avec ${g.find((x) => x.spe === 'MG') ? `praticien généraliste (${m0.praticien})` : cds.filter((c) => GEN.includes(c)).join(', ')}`,
        );
      }
    }),
  ),

  rule(
    'MC2',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (!has('MCS') || g.some((x) => x.spe === 'MG') || GEN.some(has)) return;
      const m0 = g.find((x) => x.code === 'MCS')!;
      if (!g.some((x) => SPECIALIST_CONSULT.includes(x.code))) {
        emit(m0, `MCS facturée avec ${cds.filter((c) => c !== 'MCS').join(', ') || 'aucun autre acte'}`);
      }
    }),
  ),

  rule(
    'MC3',
    'seance',
    eachGroup((g, _c, emit) => {
      const mcs = g.filter((x) => x.code === 'MCS');
      if (mcs.length > 1) emit(mcs[1]!, `${mcs.length} MCS le ${fd(mcs[0]!.D)}`);
    }),
  ),

  rule(
    'MC4',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (has('MCS') && AVIS.some(has))
        emit(
          g.find((x) => x.code === 'MCS')!,
          `MCS + ${cds.filter((c) => AVIS.includes(c)).join(', ')}`,
        );
    }),
  ),

  rule(
    'MD2',
    'seance',
    eachGroup((g, { cds, has }, emit, ctx) => {
      if (ctx.refs.l.teleconsultations.some(has) && ['MCS', 'F', 'MM', 'MN'].some(has))
        emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule(
    'MD3',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (has('MU') && ['F', 'MM', 'MN'].some(has)) emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule('MD4', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      if ((r.code === 'MN' || r.code === 'MM') && r.heure) {
        const h = Number.parseInt(r.heure, 10);
        if (h >= 8 && h < 20) emit(r, `${r.code} à ${r.heure}`);
      }
      if (r.code === 'F' && r.D && dayOfWeek(r.D) !== 0 && !isHoliday(r.D)) {
        emit(
          r,
          `F le ${fd(r.D)}${dayOfWeek(r.D) === 6 ? ' (samedi : admis à partir de 12 h pour le médecin de garde en PDSA)' : ' (jour ouvré)'}`,
        );
      }
    }
  }),

  rule(
    'MD5',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (has('MHP') && ['F', 'MN', 'MM', 'MDD', 'MDN'].some(has)) emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule(
    'MD6',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (has('TE2') && g.some((x) => x.code !== 'TE2' && x.nomenc === 'NGAP')) emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule('MD7', 'historique', (ctx, emit) => {
    for (const L of counters(
      ctx,
      ['TE2'],
      (r) => `TE2|${r.patient}|${r.praticien}|${r.D ? yearOf(r.D) : ''}`,
    ).values()) {
      const x = L.length > 4 ? pickFrom(L, 4) : undefined;
      if (x) emit(x, `${L.length} TE2 dans l’année (${L[0]!.praticien})`);
    }
  }),

  rule('MD8', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const a = ctx.refs.l.agesLettres[r.code];
      if (!a || r.age === null) continue;
      const [min, max] = a;
      if (r.age < min || r.age >= max) {
        const range =
          max >= 200
            ? `à partir de ${min} ans`
            : min > 0
              ? `de ${min} à moins de ${max} ans`
              : `moins de ${max} ans`;
        emit(r, `${r.code} pour un patient de ${r.age} ans (prévu : ${range})`);
      }
    }
  }),

  rule('MD9', 'historique', (ctx, emit) => {
    const m = counters(
      ctx,
      ['GL1', 'GL2', 'GL3', 'IMT'],
      (r) => `${r.code}|${r.patient}${r.code === 'IMT' ? '' : '|' + (r.D ? yearOf(r.D) : '')}`,
    );
    for (const [k, L] of m) {
      const x = L.length > 1 ? pickFrom(L, 1) : undefined;
      if (x) emit(x, `${k.split('|')[0]} facturé ${L.length} fois (${L.map((y) => fd(y.D)).join(', ')})`);
    }
  }),

  rule('MD10', 'historique', (ctx, emit) => {
    for (const [k, L] of counters(ctx, AVIS, (r) => `${r.code}|${r.patient}`)) {
      for (let i = 1; i < L.length; i++) {
        const a = L[i - 1]!;
        const b = L[i]!;
        if (b.D && a.D && daysBetween(a.D, b.D) < 122 && !(b.hist && a.hist)) {
          emit(b.hist ? a : b, `${k.split('|')[0]} le ${fd(a.D)} puis le ${fd(b.D)}`);
          break;
        }
      }
    }
  }),

  rule('MD11', 'ligne', (ctx, emit) => {
    const L = ctx.refs.l;
    for (const r of ctx.rows) {
      const medical =
        L.specialitesMedicales.includes(r.spe) ||
        (!r.spe &&
          ((L.consultations.includes(r.code) && !['CD', 'CSD', 'VD', 'VSD', 'CXD', 'ACD'].includes(r.code)) ||
            L.majorations.includes(r.code)));
      if (!medical) continue;
      const d = dep(ctx, r);
      if (d > 0.009 && !isC2S(r)) emit(r, `Dépassement de ${fx(d)} € sur ${r.code}`);
    }
  }),

  rule('MD12', 'jour', (ctx, emit) => {
    const L = ctx.refs.l;
    const tps = new Map<string, { n: number; t: number; spe: string; r: Row }>();
    for (const r of ctx.rows.filter((x) => L.consultations.includes(x.code))) {
      const t = tps.get(r.praticien) ?? tps.set(r.praticien, { n: 0, t: 0, spe: r.spe, r }).get(r.praticien)!;
      t.n++;
      if (L.teleconsultations.includes(r.code) || r.code === 'TE2') t.t++;
    }
    for (const [ps, t] of tps) {
      const lim = t.spe === 'PSY' ? 40 : 20;
      if (t.n >= 10 && (100 * t.t) / t.n > lim) {
        emit(
          t.r,
          `${ps} : ${Math.round((100 * t.t) / t.n)} % de téléconsultations sur ${t.n} consultations (seuil annuel ${lim} %)`,
        );
      }
    }
  }),

  rule(
    'MD13',
    'seance',
    eachGroup((g, { has }, emit) => {
      if ((has('CsC') || has('CSC')) && has('DEQP003')) emit(g[0]!, 'CsC + DEQP003');
    }),
  ),

  rule(
    'MD14',
    'seance',
    (ctx, emit) => {
      for (const g of ctx.groups) {
        for (const x of cumulPairs(ctx, g)) {
          if (ctx.refs.l.cumulConsultation[x.code]![0] !== 0.5) continue;
          const pu = num(x.prixU);
          const mt = num(x.montant);
          if (pu && mt && Math.abs(mt - pu) < 0.01) emit(x, `${x.code} facturé ${fx(mt)} € (100 %)`);
        }
      }
    },
    ['prixU'],
  ),

  rule('MD15', 'seance', (ctx, emit) => {
    for (const g of ctx.groups) {
      for (const x of cumulPairs(ctx, g))
        if (x.code === 'GLQP012' && x.age !== null && x.age <= 40) emit(x, `Patient de ${x.age} ans`);
    }
  }),

  rule('MD16', 'seance', (ctx, emit) => {
    for (const g of ctx.groups) {
      for (const x of cumulPairs(ctx, g)) {
        const sp = ctx.refs.l.cumulConsultation[x.code]![1];
        if (sp && x.spe && !sp.includes(x.spe))
          emit(
            x,
            `${x.code} cumulable avec la consultation pour ${sp.join(', ')} uniquement (praticien ${x.spe})`,
          );
      }
    }
  }),

  rule(
    'MD17',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (['COE', 'COD', 'COB', 'COH', 'COK', 'COG'].some(has) && ['MEG', 'NFE'].some(has))
        emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule('MD18', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      if (
        r.spe &&
        ((['COD', 'COB'].includes(r.code) && r.spe === 'PED') ||
          (['COH', 'COK', 'COG'].includes(r.code) && r.spe === 'MG'))
      ) {
        emit(
          r,
          `${r.code} facturé par ${r.spe === 'PED' ? 'un pédiatre (COH, COK ou COG)' : 'un généraliste (COD ou COB)'}`,
        );
      }
    }
  }),

  rule('MD19', 'historique', (ctx, emit) => {
    const m = counters(
      ctx,
      ['CCP', 'CDE', 'VL'],
      (r) => `${r.code}|${r.patient}|${r.code === 'CCP' ? '' : r.D ? yearOf(r.D) : ''}`,
    );
    for (const [k, L] of m) {
      const c = k.split('|')[0]!;
      const lim = c === 'VL' ? 4 : 1;
      const x = L.length > lim ? pickFrom(L, lim) : undefined;
      if (x) emit(x, `${c} facturé ${L.length} fois (${L.map((y) => fd(y.D)).join(', ')})`);
    }
  }),

  rule(
    'MD20',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (['CCX', 'MCX', 'CCP', 'VL'].some(has) && ['MCS', 'MCG', 'MCC'].some(has))
        emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule(
    'MD21',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (has('MCC') && !(has('CsC') || has('CSC'))) emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule('MD22', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      if (
        ['CNPSY', 'VNPSY', 'APY', 'MCY'].includes(r.code) &&
        r.spe &&
        !['PSY', 'NEURO', 'GERIA', 'MS'].includes(r.spe)
      ) {
        emit(r, `${r.code} (praticien ${r.spe})`);
      }
    }
  }),

  rule('MD23', 'ligne', (ctx, emit) => {
    const RES: Record<string, string[]> = {
      CsC: ['CARDIO'],
      CSC: ['CARDIO'],
      CDE: ['DERM'],
      U03: ['URGENCE'],
      U45: ['URGENCE'],
      CEP: ['PED'],
      MCC: ['CARDIO'],
    };
    for (const r of ctx.rows) {
      const allowed = RES[r.code];
      if (allowed && r.spe && !allowed.includes(r.spe) && r.spe !== 'MS')
        emit(r, `${r.code} (praticien ${r.spe})`);
    }
  }),

  rule('OP1', 'jour', (ctx, emit) => {
    for (const L of groupBy(ctx.rows, (r) => `${r.patient}|${fd(r.D)}`).values()) {
      const amy = L.find((x) => x.code === 'AMY' && x.coefN === 8.5);
      if (
        amy &&
        L.some(
          (x) =>
            x !== amy &&
            ((['CS', 'TC', 'TCS', 'APC'].includes(x.code) && (!x.spe || x.spe === 'OPHTA')) ||
              ['BLQP010', 'BJQP002'].includes(x.code)),
        )
      ) {
        emit(
          amy,
          `AMY 8,5 avec ${L.filter((x) => x !== amy)
            .map((x) => x.code)
            .join(', ')}`,
        );
      }
    }
  }),

  rule(
    'OP2',
    'seance',
    eachGroup((g, { cds, has }, emit, ctx) => {
      const L = ctx.refs.l;
      if (
        has('RNO') &&
        (g.some((x) => L.majorations.includes(x.code)) ||
          g.some(
            (x) =>
              x.code !== 'RNO' &&
              (['AMY', 'C', 'CS', 'TC', 'TCS', 'APC'].includes(x.code) ||
                ['BGQP007', 'BGQP009', 'BGQP140', 'BLQP010', 'BJQP002'].includes(x.code)),
          ))
      ) {
        emit(g[0]!, cds.join(' + '));
      }
    }),
  ),

  rule('OP3', 'historique', (ctx, emit) => {
    for (const L of counters(ctx, ['RNO'], (r) => `RNO|${r.patient}`).values()) {
      const x = L.length > 1 ? pickFrom(L, 1) : undefined;
      if (x) emit(x, `RNO facturé ${L.length} fois (${L.map((y) => fd(y.D)).join(', ')})`);
    }
  }),
];
