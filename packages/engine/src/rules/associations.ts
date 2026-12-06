/**
 * Associations (27 règles) : cumul consultation + acte technique, codes association, actes
 * bucco-dentaires (taux plein / 50 %), gestes complémentaires, incompatibilités des notes CCAM,
 * SNP, détartrages, vernis fluoré.
 */
import { daysBetween, yearOf } from '../dates.js';
import { byDate, cohortMax, fd, groupBy, isTO, type Row, type RuleContext } from '../context.js';
import { isMandibular, isMaxillary, isoWeek } from '../helpers.js';
import type { CcamEntry } from '../refs.js';
import { num, yes } from '../values.js';
import { rule, type Emit, type RuleImpl } from './rule.js';

/** Acte bucco-dentaire associable à taux plein (Liste III-3 B 2 g, code 4). */
export const inG = (ctx: RuleContext, code: string, f: CcamEntry | null | undefined): boolean =>
  ctx.refs.l.gcodes.has(code) ||
  !!(
    f &&
    f.sp &&
    ctx.refs.l.associationsDentairesRubriques.some((p) => f.sp === p || f.sp.startsWith(p + '.'))
  );

interface Seance {
  g: Row[];
  cc: Row[];
  cons: Row[];
  ng: Row[];
}

const seances = (ctx: RuleContext): Seance[] => {
  const L = ctx.refs.l;
  return ctx.groups.map((g) => ({
    g,
    cc: g.filter((x) => x.nomenc === 'CCAM'),
    cons: g.filter((x) => L.consultations.includes(x.code)),
    ng: g.filter(
      (x) => x.nomenc === 'NGAP' && x.code !== 'TO' && !L.consultations.includes(x.code) && x.code !== 'SNP',
    ),
  }));
};

const eachSeance =
  (body: (s: Seance, emit: Emit, ctx: RuleContext) => void) => (ctx: RuleContext, emit: Emit) => {
    for (const s of seances(ctx)) body(s, emit, ctx);
  };

const NON_DENTAL_TYPES = ['E', 'S', 'I', 'R', 'P', 'M', 'T', 'L', 'V'];

/** Actes CCAM tarifés de la séance : bucco-dentaires (Gs) et « autres » (O). */
function tariffed(ctx: RuleContext, cc: Row[]) {
  const T = cc.filter((x) => x.f && x.f.tarif !== null && x.f.tarif > 0 && x.k !== null && x.k !== undefined);
  const Gs = T.filter((x) => inG(ctx, x.code, x.f));
  const O = T.filter(
    (x) =>
      !inG(ctx, x.code, x.f) &&
      !/^1[89]\./.test(x.f!.sp || '') &&
      !/^YYYY/.test(x.code) &&
      !NON_DENTAL_TYPES.includes(x.f!.mod),
  );
  return { Gs, O };
}

/** Analyse d'un acte bucco-dentaire répété dans la séance (règles DA1 et DA2). */
function twinInfo(ctx: RuleContext, x: Row, Gs: Row[]) {
  const twins = Gs.filter((y) => y !== x && y.code === x.code);
  const sp = x.f!.sp || '';
  const L = ctx.refs.l;
  const self100 = L.autoAssociables100.some((p) => sp.startsWith(p));
  const self2 = L.autoAssociablesDeuxArcades.some((p) => sp.startsWith(p)) && !L.self2exc.has(x.code);
  const twoArc =
    twins.length > 0 &&
    ((x.dl.some(isMaxillary) && twins.some((y) => y.dl.some(isMandibular))) ||
      (x.dl.some(isMandibular) && twins.some((y) => y.dl.some(isMaxillary))));
  return { twins, self2, fullOk: !twins.length || self100 || (self2 && twoArc) };
}

/** Lignes du jour regroupées par patient et date (tous praticiens). */
const byPatientDay = (ctx: RuleContext) =>
  groupBy(ctx.rows, (r) => (r.patient && r.D ? `${r.patient}|${r.D}` : null));

const IMPLANT = /^LBLD(075|066|281|117|015|010|013|004|020)$/;

export const associationsRules: RuleImpl[] = [
  rule(
    'S1',
    'seance',
    eachSeance(({ cons, cc }, emit, ctx) => {
      if (!cons.length || !cc.length) return;
      const nonDer = cc.filter((x) => !ctx.refs.l.cumulConsultation[x.code]);
      if (nonDer.length) {
        emit(
          cons[0]!,
          `${cons.map((x) => x.code).join('+')} avec ${nonDer.map((x) => x.code).join(', ')} : la consultation ne se cumule pas`,
        );
      }
    }),
  ),

  rule(
    'S2',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (ctx.has('assoc') && cc.length >= 2 && cc.some((x) => !x.assoc)) {
        emit(
          cc[0]!,
          `${cc.length} actes CCAM, code association manquant sur ${cc
            .filter((x) => !x.assoc)
            .map((x) => x.code)
            .join(', ')}`,
        );
      }
    }),
    ['assoc'],
  ),

  rule(
    'S3',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) if (r.assoc && !/^[1-5]$/.test(r.assoc)) emit(r, `Code « ${r.assoc} »`);
    },
    ['assoc'],
  ),

  rule(
    'S4',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows)
        if (r.assoc === '5' && !yes(r.just))
          emit(r, 'Actes à des moments différents : justification à porter au dossier');
    },
    ['assoc'],
  ),

  rule(
    'S5',
    'seance',
    eachSeance(({ ng, cc }, emit) => {
      if (ng.length && cc.length && ng.length + cc.length > 2)
        emit(ng[0]!, `${ng.length + cc.length} actes : 2 au plus (100 % puis 50 %)`);
    }),
  ),

  /** S6 : même code, mêmes dents, même coefficient dans la séance, sur la même facture (ou sans n°). */
  rule('S6', 'seance', (ctx, emit) => {
    for (const g of ctx.groups) {
      const seen = new Map<string, Row>();
      for (const x of g) {
        const s = `${x.code}|${x.dl.join(',')}|${x.coefN}`;
        const o = seen.get(s);
        if (o && !(o.numFact && x.numFact && o.numFact !== x.numFact))
          emit(x, `${x.code}${x.dent ? ' dent ' + x.dent : ''}`);
        seen.set(s, x);
      }
    }
  }),

  rule(
    'S7',
    'seance',
    eachSeance(({ g, cc }, emit) => {
      const snp = g.filter((x) => x.code === 'SNP');
      if (snp.length && cc.length) emit(snp[0]!, `SNP avec ${cc.map((x) => x.code).join(', ')}`);
    }),
  ),

  rule('S8', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) if (r.code === 'SNP' && !yes(r.regule)) emit(r, 'Régulation non tracée');
  }),

  rule('S9', 'jour', (ctx, emit) => {
    const wk = groupBy(
      ctx.rows.filter((r) => r.code === 'SNP' && r.D),
      (r) => `${r.praticien}|${isoWeek(r.D!)}`,
    );
    for (const [k, L] of wk) {
      if (L.length > 10)
        emit(L[10]!, `${L.length} SNP en semaine ${k.split('|')[1]!.split('-')[1]} (${k.split('|')[0]})`);
    }
  }),

  rule('S10', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows)
      if (r.code === 'CXD' && !yes(r.handicap)) emit(r, 'Grille des adaptations / AEEH-PCH non renseignée');
  }),

  /** S11 : n'est évaluée que sans référentiel CCAM (cf. Q8) ; DA2 couvre le cas sinon. */
  rule('S11', 'seance', (ctx, emit) => {
    if (ctx.refs.ccam) return;
    for (const g of ctx.groups) {
      const dt = g.filter((x) => x.code === 'HBJD001');
      if (dt.length < 2) continue;
      const full = dt.filter((x) => {
        const pu = num(x.prixU);
        const mt = num(x.montant);
        return x.assoc ? x.assoc === '1' || x.assoc === '4' : pu && mt ? Math.abs(mt - pu) < 0.01 : false;
      });
      if (full.length > 1) emit(full[1]!, `${full.length} HBJD001 à taux plein le ${fd(g[0]!.D)}`);
    }
  }),

  rule('S12', 'historique', (ctx, emit) => {
    for (const L of groupBy(
      ctx.allr.filter((r) => r.code === 'HBJD001'),
      (r) => r.patient,
    ).values()) {
      L.sort(byDate);
      for (let i = 2; i < L.length; i++) {
        const w = [L[i]!, L[i - 1]!, L[i - 2]!].find((x) => !x.hist);
        if (w && L[i]!.D && L[i - 2]!.D && daysBetween(L[i - 2]!.D!, L[i]!.D!) < 183) {
          emit(
            w,
            `3 HBJD001 en moins de 6 mois (${[L[i - 2]!, L[i - 1]!, L[i]!].map((x) => fd(x.D)).join(', ')})`,
          );
          break;
        }
      }
    }
  }),

  rule(
    'DA1',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (!ctx.refs.ccam) return;
      const { Gs, O } = tariffed(ctx, cc);
      for (const x of Gs) {
        const { twins, fullOk } = twinInfo(ctx, x, Gs);
        if (x.k === 0.5 && fullOk && !O.length) {
          emit(
            x,
            `${x.code} facturé à 50 % (${(num(x.montant) ?? Number.NaN).toFixed(2)} €) alors qu’il est associable à taux plein (code 4)${twins.length ? '' : ' – ' + x.f!.lib.slice(0, 50)}`,
          );
        }
      }
    }),
  ),

  rule(
    'DA2',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (!ctx.refs.ccam) return;
      const { Gs } = tariffed(ctx, cc);
      for (const x of Gs) {
        const { twins, fullOk, self2 } = twinInfo(ctx, x, Gs);
        if (
          x.k === 1 &&
          twins.length &&
          !fullOk &&
          twins.some((y) => y.k === 1) &&
          Gs.indexOf(x) > Gs.indexOf(twins[0]!)
        ) {
          emit(
            x,
            `${twins.length + 1} ${x.code} à taux plein dans la séance${self2 ? ' : taux plein seulement si réalisés sur les deux arcades' : ' : acte non associable à lui-même à taux plein'}`,
          );
        }
      }
    }),
  ),

  ...(['CH1', 'DA3'] as const).map((id) =>
    rule(
      id,
      'seance',
      eachSeance(({ cc }, emit, ctx) => {
        if (!ctx.refs.ccam) return;
        const { O } = tariffed(ctx, cc);
        const ks = O.map((x) => x.k as number)
          .sort((a, b) => b - a)
          .join(',');
        if (O.length === 3 && ks === '1,0.75,0.5') {
          if (id === 'CH1') emit(O[2]!, O.map((x) => `${x.code} ${(x.k as number) * 100} %`).join(' + '));
        } else if (O.length > 2 && O.filter((x) => (x.k as number) > 0).length > 2) {
          if (id === 'DA3')
            emit(
              O[2]!,
              `${O.length} actes hors bucco-dentaire tarifés (${O.map((x) => x.code).join(', ')}) : 2 au plus, le second à 50 %`,
            );
        } else if (
          O.length === 2 &&
          O.every((x) => x.k === 1) &&
          !O.some((x) => ctx.refs.l.cumulConsultation[x.code])
        ) {
          if (id === 'DA3')
            emit(
              O[1]!,
              `${O.map((x) => x.code).join(' + ')} tous deux à taux plein : le second se facture à 50 % (règle générale)`,
            );
        }
      }),
    ),
  ),

  rule(
    'DA4',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (!ctx.refs.ccam) return;
      const rx = cc.filter((x) => x.f && x.f.sp === '07.01.04.01');
      const endo = cc.filter((x) => x.f && x.f.sp && x.f.sp.startsWith('07.02.02.06'));
      for (const e of endo) {
        const x = rx.find((y) => y.dl.some((d) => e.dl.includes(d)));
        if (x) {
          emit(
            x,
            `${x.code} (radio diagnostique) avec ${e.code} (endodontie) sur la dent ${e.dl.find((d) => x.dl.includes(d))}`,
          );
          break;
        }
      }
    }),
  ),

  rule(
    'DA5',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (!ctx.refs.ccam) return;
      const princ = new Set(cc.flatMap((x) => (x.f && x.f.gc ? x.f.gc : [])));
      for (const x of cc) {
        if (x.f && /^18\./.test(x.f.sp || '') && !princ.has(x.code)) {
          emit(x, `${x.code} – ${x.f.lib.slice(0, 70)} : aucun acte principal de la séance ne l’autorise`);
        }
      }
    }),
  ),

  rule('DA6', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const f = r.f;
      if (r.nomenc !== 'CCAM' || !f || !/^HBBD/.test(r.code) || !/molaires permanentes/.test(f.notes || ''))
        continue;
      const bad = r.dl.filter((d) => !/^[1-4][67]$/.test(d));
      const old = r.age !== null && r.age >= 16;
      if (bad.length || old) {
        emit(
          r,
          (bad.length ? `Dents ${bad.join(', ')} hors 1res et 2es molaires permanentes` : '') +
            (old ? (bad.length ? ' ; ' : '') + `patient de ${r.age} ans` : ''),
        );
      }
    }
  }),

  rule(
    'DA7',
    'seance',
    eachSeance(({ cc }, emit, ctx) => {
      if (!ctx.refs.ccam || !ctx.has('assoc')) return;
      const ac = cc.map((x) => x.assoc).filter(Boolean);
      if (ac.includes('4') && ac.some((a) => a !== '4'))
        emit(cc[0]!, `Codes ${[...new Set(ac)].join(', ')} dans la même séance`);
    }),
    ['assoc'],
  ),

  // Incompatibilités le même jour (même patient, tous praticiens).
  ...(['IC1', 'IC2'] as const).map((id) =>
    rule(id, 'jour', (ctx, emit) => {
      const seenI = new Set<string>();
      for (const [k, L] of byPatientDay(ctx)) {
        if (L.length < 2) continue;
        for (const a of L) {
          const ru = ctx.inc[a.code];
          if (!ru) continue;
          for (const x of ru) {
            for (const b of L) {
              if (b === a || b.code === a.code) continue;
              const sp = (b.f && b.f.sp) || '';
              if (x.codes.includes(b.code) || x.sps.some((s) => sp.startsWith(s))) {
                const pk = [a.code, b.code].sort().join('|') + k;
                if (seenI.has(pk)) continue;
                seenI.add(pk);
                if ((x.cond ? 'IC2' : 'IC1') === id)
                  emit(a, `${a.code} et ${b.code} le ${fd(a.D)} : ${x.txt}`);
              }
            }
          }
        }
      }
    }),
  ),

  rule('IC3', 'jour', (ctx, emit) => {
    for (const L of byPatientDay(ctx).values()) {
      if (L.length < 2) continue;
      for (const a of L) {
        if (!/^HBQK/.test(a.code)) continue;
        const im = L.find((b) => IMPLANT.test(b.code));
        if (im) emit(a, `${a.code} le jour de la pose d’implant ${im.code}`);
      }
    }
  }),

  rule('IC4', 'jour', (ctx, emit) => {
    for (const L of byPatientDay(ctx).values()) {
      if (L.length < 2) continue;
      for (const a of L) {
        if (
          /^LAQK0(01|08|12)$/.test(a.code) &&
          a.age !== null &&
          a.age >= 16 &&
          L.some(isTO) &&
          !yes(a.chir)
        ) {
          emit(
            a,
            `${a.code} chez un patient de ${a.age} ans en orthodontie : vérifier le début du traitement avant 16 ans ou la chirurgie orthognathique`,
          );
        }
      }
    }
  }),

  rule('IC5', 'jour', (ctx, emit) => {
    for (const L of byPatientDay(ctx).values()) {
      if (L.length < 2) continue;
      for (const a of L) {
        if (a.code !== 'YYYY044') continue;
        const ch = L.find(
          (b) =>
            b !== a && b.f && b.f.sp && Number(b.f.sp.slice(0, 2)) >= 1 && Number(b.f.sp.slice(0, 2)) <= 19,
        );
        if (ch) emit(a, `YYYY044 avec ${ch.code} (chapitre ${ch.f!.sp.slice(0, 2)})`);
      }
    }
  }),

  rule('V1', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      if (r.code !== 'HBLD045') continue;
      const mx = cohortMax(r.D);
      if (r.age !== null && (r.age < 1 || r.age > mx)) {
        emit(
          r,
          `Vernis fluoré pour un patient de ${r.age} ans (pris en charge de 1 à ${mx} ans, risque carieux élevé)`,
        );
      }
    }
  }),

  rule('V2', 'historique', (ctx, emit) => {
    const vf = groupBy(
      ctx.allr.filter((r) => r.code === 'HBLD045'),
      (r) => `${r.patient}|${r.D ? yearOf(r.D) : ''}`,
    );
    for (const L of vf.values()) {
      L.sort(byDate);
      if (L.length > 2) {
        const x = L.slice(2).find((y) => !y.hist);
        if (x)
          emit(
            x,
            `${L.length} vernis fluorés HBLD045 dans l’année (${L.map((y) => fd(y.D)).join(', ')}) : 2 séances par an prises en charge`,
          );
      }
    }
  }),
];
