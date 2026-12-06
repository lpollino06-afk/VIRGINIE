/**
 * Paramédical (15 règles) : lettres clés par profession, actes multiples (art. 11 B),
 * kinésithérapie, orthophonie, soins infirmiers (MAU, MCI, BSI, MIR), pédicurie, sages-femmes.
 */
import { daysBetween } from '../dates.js';
import { byDate, fd, groupBy, type Row, type RuleContext } from '../context.js';
import { isoWeek } from '../helpers.js';
import { codesOf, rule, type Emit, type RuleImpl } from './rule.js';

const PROFESSIONS: Record<string, string> = {
  INF: 'infirmiers',
  KINE: 'masseurs-kinésithérapeutes',
  ORTHOPHO: 'orthophonistes',
  ORTHOPT: 'orthoptistes',
  PODO: 'pédicures-podologues',
  SF: 'sages-femmes',
};

const eachGroup =
  (body: (g: Row[], c: ReturnType<typeof codesOf>, emit: Emit, ctx: RuleContext) => void) =>
  (ctx: RuleContext, emit: Emit) => {
    for (const g of ctx.groups) body(g, codesOf(g), emit, ctx);
  };

export const paramedicalRules: RuleImpl[] = [
  rule('PM1', 'ligne', (ctx, emit) => {
    const L = ctx.refs.l;
    for (const r of ctx.rows) {
      const pr = L.lettresProfessions[r.code];
      if (r.nomenc === 'CCAM' || !pr || !r.spe) continue;
      const para = L.professionsParamedicales.includes(r.spe);
      if (
        (para && r.spe !== pr && !(pr === 'INF' && r.spe === 'SF' && r.code === 'SFI')) ||
        (!para && !(r.code === 'AMY' && r.spe === 'OPHTA'))
      ) {
        emit(r, `${r.code} : lettre clé des ${PROFESSIONS[pr]} (praticien ${r.spe})`);
      }
    }
  }),

  rule('PM2', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows)
      if (r.code === 'AIS' && (!r.D || r.D >= '2026-06-02')) emit(r, `AIS facturé le ${fd(r.D)}`);
  }),

  rule(
    'PM3',
    'seance',
    eachGroup((g, _c, emit, ctx) => {
      const nb = g.filter((x) => ctx.refs.l.actesMultiplesArt11B.includes(x.code) && x.code !== 'AMK');
      if (nb.length > 2) {
        emit(
          nb[2]!,
          `${nb.length} actes NGAP (${nb.map((x) => `${x.code} ${x.coef || ''}`).join(', ')}) : pas d’honoraires à partir du 3e`,
        );
      } else if (
        nb.length === 2 &&
        nb.every((x) => {
          const st = ctx.refs.ngapCoefs.get(x.code);
          return !!st && x.coefN !== null && st.has(x.coefN) && !st.has(x.coefN * 2);
        })
      ) {
        emit(
          nb[1]!,
          `${nb.map((x) => `${x.code} ${x.coef}`).join(' + ')} : le second acte se note à 50 % de son coefficient`,
        );
      }
    }),
  ),

  rule(
    'PM4',
    'seance',
    eachGroup((g, _c, emit) => {
      const kin = g.filter(
        (x) => ['AMK', 'ARL', 'APM', 'TMK'].includes(x.code) && ![2.5, 3.5].includes(x.coefN as number),
      );
      if (kin.length > 1) emit(kin[1]!, kin.map((x) => `${x.code} ${x.coef || ''}`).join(' + '));
    }),
  ),

  rule(
    'PM5',
    'seance',
    eachGroup((g, _c, emit) => {
      const ort = g.filter((x) => ['AMO', 'TMO'].includes(x.code));
      if (ort.length > 1) emit(ort[1]!, ort.map((x) => `${x.code} ${x.coef || ''}`).join(' + '));
    }),
  ),

  rule(
    'PM6',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (!has('MAU')) return;
      const ami = g.filter((x) => x.code === 'AMI');
      if (
        ['BSA', 'BSB', 'BSC', 'AMX', 'IFI', 'MCI'].some(has) ||
        ami.length !== 1 ||
        (ami[0] && (ami[0].coefN as number) > 1.5)
      ) {
        emit(
          g.find((x) => x.code === 'MAU')!,
          cds.join(' + '),
        );
      }
    }),
  ),

  rule(
    'PM7',
    'seance',
    eachGroup((g, _c, emit) => {
      const n = g.filter((x) => x.code === 'MCI').length;
      if (n > 1) emit(g[0]!, `MCI × ${n}`);
    }),
  ),

  rule('PM8', 'jour', (ctx, emit) => {
    const bsi = groupBy(
      ctx.rows.filter((r) => ['BSA', 'BSB', 'BSC', 'AMI', 'MIR'].includes(r.code)),
      (r) => `${r.patient}|${fd(r.D)}`,
    );
    for (const [k, L] of bsi) {
      if (
        L.some((x) => ['BSA', 'BSB', 'BSC'].includes(x.code)) &&
        L.some((x) => x.code === 'AMI') &&
        !L.some((x) => x.code === 'MIR')
      ) {
        emit(
          L.find((x) => x.code === 'AMI')!,
          `AMI et ${L.filter((x) => /^BS/.test(x.code))
            .map((x) => x.code)
            .join(', ')} le ${k.split('|')[1]}`,
        );
      }
    }
  }),

  rule('PM9', 'jour', (ctx, emit) => {
    const mir = groupBy(
      ctx.rows.filter((r) => r.code === 'MIR' && r.D),
      (r) => `${r.praticien}|${isoWeek(r.D!)}`,
    );
    for (const [k, L] of mir) if (L.length > 20) emit(L[20]!, `${L.length} MIR (${k.split('|')[0]})`);
  }),

  rule(
    'PM10',
    'seance',
    eachGroup((g, { cds, has }, emit) => {
      if (g.some((x) => x.code === 'AMP' && x.coefN === 31.7) && ['POD', 'POT'].some(has))
        emit(g[0]!, cds.join(' + '));
    }),
  ),

  rule('PM11', 'patient', (ctx, emit) => {
    const vr = groupBy(
      ctx.rows.filter((r) => r.code === 'AMP' && r.coefN === 31.7),
      (r) => r.patient,
    );
    for (const L of vr.values()) if (L.length > 4) emit(L[4]!, `${L.length} séances`);
  }),

  rule(
    'PM12',
    'seance',
    eachGroup((g, { cds }, emit, ctx) => {
      const base = ['C', 'V', 'CCP'];
      if (
        g.some((x) => x.spe === 'SF' && base.includes(x.code)) &&
        g.some((x) => x.spe === 'SF' && !base.includes(x.code) && !ctx.refs.l.majorations.includes(x.code))
      ) {
        emit(g[0]!, cds.join(' + '));
      }
    }),
  ),

  rule('PM13', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows)
      if (r.code === 'MIP' && r.age !== null && r.age >= 7 && r.age < 80) emit(r, `Patient de ${r.age} ans`);
  }),

  /** PK1 : plus de 30 séances de kinésithérapie sur 365 jours glissants (jour + historique). */
  rule('PK1', 'historique', (ctx, emit) => {
    const KR = new Set(['AMK', 'TMK', 'APM', 'ARL']);
    const pk = groupBy(
      ctx.allr.filter(
        (r) =>
          r.patient &&
          r.D &&
          (KR.has(r.code) ||
            (r.spe === 'KINE' && !/^(IFD|IFS|IK|AMK)$/.test(r.code) && !((r.coefN as number) >= 20))),
      ),
      (r) => r.patient,
    );
    for (const L of pk.values()) {
      L.sort(byDate);
      for (const r of L.filter((x) => !x.hist)) {
        const win = L.filter((x) => x.D! <= r.D! && daysBetween(x.D!, r.D!) < 365);
        if (win.length > 30) {
          emit(
            r,
            `${win.length} séances de kinésithérapie du ${fd(L.find((x) => daysBetween(x.D!, r.D!) < 365)!.D)} au ${fd(r.D)}`,
          );
          break;
        }
      }
    }
  }),

  /** PO1 : 51e séance d'orthophonie depuis le dernier bilan (coefficient ≥ 20). */
  rule('PO1', 'historique', (ctx, emit) => {
    const po = groupBy(
      ctx.allr.filter(
        (r) => r.patient && r.D && (r.code === 'AMO' || r.code === 'TMO' || r.spe === 'ORTHOPHO'),
      ),
      (r) => r.patient,
    );
    for (const L of po.values()) {
      L.sort(byDate);
      let last: Row | null = null;
      let n = 0;
      for (const r of L) {
        if (r.coefN !== null && r.coefN >= 20) {
          last = r;
          n = 0;
          continue;
        }
        n++;
        if (n === 51 && !r.hist)
          emit(r, `51e séance depuis ${last ? 'le bilan du ' + fd(last.D) : 'le début de l’historique'}`);
      }
    }
  }),
];
