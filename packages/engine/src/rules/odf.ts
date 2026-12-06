/**
 * ODF (12 règles) : orthopédie dento-faciale (lettre TO) — coefficients, accord préalable,
 * âge au début du traitement, semestres, contention, surveillance.
 * Comme dans le legacy, seul TO déclenche ce bloc (ORT exclu, cf. Q12).
 */
import { addMonthsJs, ageAt, daysBetween, parseDate } from '../dates.js';
import { fd, groupBy, type Row, type RuleContext } from '../context.js';
import { num, yes } from '../values.js';
import { rule, type Emit, type RuleImpl } from './rule.js';

interface ToInfo {
  r: Row;
  c: number | null;
  trait: boolean;
  apD: string | null;
  deb: string | null;
  chir: boolean;
  sem: number | null;
}

/** Lignes TO et leurs données (traitement = coefficient renseigné, hors examen 15 et céphalométrie). */
function toRows(ctx: RuleContext): ToInfo[] {
  const byKey = new Map(ctx.groups.map((g) => [g[0]!.key, g] as const));
  return ctx.rows
    .filter((r) => r.code === 'TO')
    .map((r) => {
      const c = r.coefN;
      const ceph = c === 5 && (byKey.get(r.key) ?? []).some((x) => x.code === 'TO' && x.coefN === 15);
      return {
        r,
        c,
        trait: c !== null && c !== 15 && !ceph,
        apD: parseDate(r.ap),
        deb: parseDate(r.debutOdf),
        chir: yes(r.chir),
        sem: num(r.semestre),
      };
    });
}

const forTreatments =
  (body: (t: ToInfo, emit: Emit, ctx: RuleContext) => void) => (ctx: RuleContext, emit: Emit) => {
    for (const t of toRows(ctx)) if (t.trait) body(t, emit, ctx);
  };

export const odfRules: RuleImpl[] = [
  rule('O10', 'ligne', (ctx, emit) => {
    const allowed = ctx.refs.l.coefficientsTO;
    for (const { r, c } of toRows(ctx)) {
      if (c !== null && !allowed.includes(c)) {
        emit(
          r,
          `TO ${c}${r.libelle ? ' – ' + r.libelle.trim() : ''} (valeurs prévues : ${allowed.join(', ')})`,
        );
      }
    }
  }),
  rule(
    'O1',
    'ligne',
    forTreatments((t, emit, ctx) => {
      if (ctx.has('ap') && !t.apD) emit(t.r, `TO ${t.c} sans date d’accord`);
    }),
    ['ap'],
  ),
  rule(
    'O9',
    'ligne',
    forTreatments((t, emit, ctx) => {
      if (ctx.has('debutOdf') && !t.deb && t.c === 90) emit(t.r, 'Contrôle des 16 ans impossible');
    }),
    ['debutOdf'],
  ),
  rule(
    'O2',
    'ligne',
    forTreatments((t, emit) => {
      if (!t.deb) return;
      const aDeb = ageAt(t.r.B, t.deb);
      if (aDeb !== null && aDeb >= 16 && !t.chir) emit(t.r, `Âge au début du traitement : ${aDeb} ans`);
    }),
    ['debutOdf'],
  ),
  rule(
    'O11',
    'ligne',
    forTreatments((t, emit) => {
      const { r } = t;
      if (t.deb || t.sem === null || !r.D || !r.B) return;
      const est = addMonthsJs(r.D, -6 * (t.sem - 1));
      const ae = ageAt(r.B, est)!;
      if (ae >= 16 && !t.chir)
        emit(r, `Semestre ${t.sem} : début estimé vers ${fd(est)}, patient alors âgé de ${ae} ans`);
    }),
  ),
  rule(
    'O12',
    'ligne',
    forTreatments((t, emit) => {
      const { r } = t;
      if (t.deb || (t.sem !== null && r.D && r.B)) return;
      if (r.age !== null && r.age >= 16 && !t.chir)
        emit(r, `Patient de ${r.age} ans, TO ${t.c}${r.libelle ? ' – ' + r.libelle.trim() : ''}`);
    }),
  ),
  rule(
    'O8',
    'ligne',
    forTreatments((t, emit) => {
      const aDeb = ageAt(t.r.B, t.deb);
      if (t.chir && aDeb !== null && aDeb >= 16 && t.sem !== null && t.sem > 1)
        emit(t.r, `Semestre n° ${t.sem}`);
    }),
    ['chir'],
  ),
  rule(
    'O3',
    'ligne',
    forTreatments((t, emit) => {
      if (t.apD && t.deb && daysBetween(t.apD, t.deb) > 183)
        emit(t.r, `Accord du ${fd(t.apD)}, début le ${fd(t.deb)}`);
    }),
    ['ap', 'debutOdf'],
  ),
  rule(
    'O4',
    'ligne',
    forTreatments((t, emit) => {
      if (t.apD && t.r.D && daysBetween(t.apD, t.r.D) > 365) emit(t.r, `Accord du ${fd(t.apD)}`);
    }),
    ['ap'],
  ),
  rule(
    'O5',
    'ligne',
    forTreatments((t, emit) => {
      if (t.c === 90 && t.sem !== null && t.sem > 6) emit(t.r, `Semestre n° ${t.sem} (90 TO × 6 = 540 TO)`);
    }),
  ),
  rule(
    'O6',
    'ligne',
    forTreatments((t, emit) => {
      if (t.c === 90 && t.sem !== null && t.sem > 3 && /lact|mixte/i.test(t.r.denture)) {
        emit(
          t.r,
          `Semestre n° ${t.sem} en denture ${t.r.denture} : 4e semestre sur examen conjoint uniquement`,
        );
      }
    }),
    ['denture'],
  ),

  /** O7 : plus de 2 surveillances TO 5 par semestre (hors séances avec un TO 15). */
  rule('O7', 'patient', (ctx, emit) => {
    const k15 = new Set(ctx.rows.filter((x) => x.code === 'TO' && x.coefN === 15).map((x) => x.key));
    const sv = groupBy(
      ctx.rows.filter((r) => r.code === 'TO' && r.coefN === 5 && !k15.has(r.key)),
      (r) => `${r.patient}|${r.semestre || '?'}`,
    );
    for (const L of sv.values())
      if (L.length > 2) emit(L[2]!, `${L.length} surveillances TO 5 sur le semestre`);
  }),
];
