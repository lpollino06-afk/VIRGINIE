/**
 * Historique (10 règles) : confrontation des actes du jour aux exports précédents du patient.
 * Évaluées seulement si l'historique contient des actes antérieurs pour les patients du jour.
 */
import { daysBetween } from '../dates.js';
import { byDate, fd, groupBy, type Row, type RuleContext } from '../context.js';
import { startsAny } from '../helpers.js';
import { rule, type Emit, type RuleImpl } from './rule.js';

/** Codes de scellement sans référentiel CCAM (le legacy les lit sinon dans les notes CCAM). */
const ONCE_PER_TOOTH_DEFAULT = [
  'HBBD005',
  'HBBD006',
  'HBBD007',
  'HBBD004',
  'HBBD039',
  'HBBD404',
  'HBBD098',
  'HBBD427',
];
/** Codes HBGD qui ne sont pas des avulsions (sans référentiel CCAM). */
const NOT_EXTRACTION = ['HBGD030', 'HBGD233', 'HBGD001', 'HBGD033', 'HBGD012'];

interface PatientHistory {
  /** Actes du patient (jour + historique), triés par date. */
  L: Row[];
  cur: Row[];
}

const onceCache = new WeakMap<object, Set<string>>();
function oncePerTooth(ctx: RuleContext): Set<string> {
  if (!ctx.refs.ccam) return new Set(ONCE_PER_TOOTH_DEFAULT);
  const hit = onceCache.get(ctx.refs.ccam);
  if (hit) return hit;
  const s = new Set(
    [...ctx.refs.ccam].filter(([, e]) => /une fois par dent/i.test(e.notes || '')).map(([c]) => c),
  );
  onceCache.set(ctx.refs.ccam, s);
  return s;
}

const isExtraction = (x: Row): boolean =>
  x.f
    ? /^(avulsion|germectomie)/i.test(x.f.lib || '')
    : x.code.startsWith('HBGD') && !NOT_EXTRACTION.includes(x.code);

/** Code d'avulsion (même critère que H1), avec ou sans référentiel CCAM. */
export const isExtractionCode = (code: string, ccam: RuleContext['refs']['ccam']): boolean => {
  if (!code.startsWith('HBGD')) return false;
  const f = ccam?.get(code);
  return f ? /^(avulsion|germectomie)/i.test(f.lib || '') : !NOT_EXTRACTION.includes(code);
};

/** Familles d'actes concernées par une dent extraite (H1, et AT1 pour le dossier patient). */
export const ON_TOOTH_FAMILIES = ['HBMD', 'HBFD', 'HBGD', 'HBBD', 'HBFA'];
const isProsthesis = (x: Row): boolean =>
  !!(x.f && x.f.sp && x.f.sp.startsWith('07.02.03') && !/transitoire|provisoire/i.test(x.f.lib || ''));
const sameTooth = (a: Row, b: Row): boolean => a.dl.some((d) => /^[1-8][1-8]$/.test(d) && b.dl.includes(d));

/** Patients ayant des actes antérieurs, avec leurs actes triés (calculé une fois par contrôle). */
const patientsCache = new WeakMap<RuleContext, PatientHistory[]>();
function patients(ctx: RuleContext): PatientHistory[] {
  if (!ctx.hx.length) return [];
  const hit = patientsCache.get(ctx);
  if (hit) return hit;
  const hp = new Set(ctx.hx.map((h) => h.patient));
  const out: PatientHistory[] = [];
  for (const [p, L] of groupBy(ctx.allr, (r) => (r.patient && r.D ? r.patient : null))) {
    if (!hp.has(p)) continue;
    L.sort(byDate);
    out.push({ L, cur: L.filter((x) => !x.hist) });
  }
  patientsCache.set(ctx, out);
  return out;
}

/** Actes antérieurs indexés par patient (calculé une fois par contrôle). */
const hxCache = new WeakMap<RuleContext, Map<string, Row[]>>();
const hxByPatient = (ctx: RuleContext): Map<string, Row[]> => {
  const hit = hxCache.get(ctx);
  if (hit) return hit;
  const m = groupBy(ctx.hx, (h) => h.patient);
  hxCache.set(ctx, m);
  return m;
};

/** Pour chaque acte du jour : actes strictement antérieurs du patient. */
const eachCurrent =
  (body: (r: Row, prev: Row[], L: Row[], emit: Emit, ctx: RuleContext) => void) =>
  (ctx: RuleContext, emit: Emit) => {
    for (const { L, cur } of patients(ctx)) {
      for (const r of cur)
        body(
          r,
          L.filter((x) => x !== r && x.D! < r.D!),
          L,
          emit,
          ctx,
        );
    }
  };

export const historiqueRules: RuleImpl[] = [
  rule(
    'H1',
    'historique',
    eachCurrent((r, prev, _L, emit) => {
      if (!startsAny(r.code, ON_TOOTH_FAMILIES) || !r.dl.length) return;
      const ex = prev.find((x) => x.code.startsWith('HBGD') && isExtraction(x) && sameTooth(x, r));
      if (ex)
        emit(
          r,
          `${r.code} dent ${r.dent} : dent extraite le ${fd(ex.D)} (${ex.code}${ex.hist ? ', export précédent' : ''})`,
        );
    }),
  ),

  rule(
    'H2',
    'historique',
    eachCurrent((r, prev, _L, emit, ctx) => {
      const once = oncePerTooth(ctx);
      if (!once.has(r.code) || !r.dl.length) return;
      const s = prev.find((x) => once.has(x.code) && sameTooth(x, r));
      if (s) emit(r, `Dent ${r.dent} : scellement déjà facturé le ${fd(s.D)} (${s.code})`);
    }),
  ),

  rule(
    'H3',
    'historique',
    eachCurrent((r, prev, _L, emit) => {
      if (!r.code.startsWith('HBFD') || !r.dl.length) return;
      const s = prev.find((x) => x.code === r.code && sameTooth(x, r));
      if (s) emit(r, `${r.code} dent ${r.dent} déjà facturé le ${fd(s.D)}`);
    }),
  ),

  rule(
    'H4',
    'historique',
    eachCurrent((r, prev, _L, emit) => {
      if (!isProsthesis(r) || !r.dl.length) return;
      const s = prev.find((x) => x.code === r.code && sameTooth(x, r) && daysBetween(x.D!, r.D!) < 1826);
      if (s)
        emit(
          r,
          `${r.code} dent ${r.dent} : déjà posée le ${fd(s.D)} (${Math.round(daysBetween(s.D!, r.D!) / 30.4)} mois)`,
        );
    }),
  ),

  rule(
    'H5',
    'historique',
    eachCurrent((r, prev, _L, emit) => {
      if (!r.code.startsWith('HBMD') || !r.dl.length) return;
      const s = prev.find(
        (x) => x.code.startsWith('HBMD') && sameTooth(x, r) && daysBetween(x.D!, r.D!) < 183,
      );
      if (s) emit(r, `Dent ${r.dent} : ${s.code} le ${fd(s.D)}, ${r.code} le ${fd(r.D)}`);
    }),
  ),

  rule(
    'H6',
    'historique',
    eachCurrent((r, prev, _L, emit) => {
      if (r.code !== 'HBJD001') return;
      const s = prev.find(
        (x) => ['HBJA003', 'HBJA171', 'HBJA634'].includes(x.code) && daysBetween(x.D!, r.D!) <= 183,
      );
      if (s)
        emit(
          r,
          `Assainissement ${s.code} le ${fd(s.D)} : vérifier que le détartrage porte sur une autre arcade`,
        );
    }),
  ),

  ...(['H7', 'H8'] as const).map((id) =>
    rule(
      id,
      'historique',
      eachCurrent((r, _prev, L, emit) => {
        if (r.code !== 'TO' && r.code !== 'ORT') return;
        const t = L.filter(
          (x) => (x.code === 'TO' || x.code === 'ORT') && x.coefN === r.coefN && x.D! <= r.D!,
        );
        if (id === 'H7' && r.coefN === 90 && t.length > 6)
          emit(r, `${t.length}e semestre TO 90 (dates : ${t.map((x) => fd(x.D)).join(', ')})`);
        if (id === 'H8' && (r.coefN === 75 || r.coefN === 50) && t.length > 1) {
          emit(
            r,
            `TO ${r.coefN} déjà facturé le ${t
              .filter((x) => x !== r)
              .map((x) => fd(x.D))
              .join(', ')}`,
          );
        }
      }),
    ),
  ),

  /** H9 : même acte (patient, date, code, dents, coefficient) déjà facturé sur une autre facture. */
  rule('H9', 'historique', (ctx, emit) => {
    if (!ctx.hx.length) return;
    const idx = groupBy(ctx.hx, (h) => `${h.patient}|${h.D}|${h.code}`);
    for (const { cur } of patients(ctx)) {
      for (const r of cur) {
        const dup = (idx.get(`${r.patient}|${r.D}|${r.code}`) ?? []).find(
          (x) =>
            x.dl.join(',') === r.dl.join(',') &&
            (x.coefN ?? '') === (r.coefN ?? '') &&
            x.numFact &&
            r.numFact &&
            x.numFact !== r.numFact,
        );
        if (dup) {
          emit(
            r,
            `${r.code}${r.dent ? ' dent ' + r.dent : ''} du ${fd(r.D)} : déjà facturé sur la facture ${dup.numFact}${dup.src ? ' (export ' + dup.src + ')' : ''}`,
          );
        }
      }
    }
  }),

  /** H10 : NIR ou date de naissance différents de l'historique pour le même dossier. */
  rule('H10', 'historique', (ctx, emit) => {
    for (const { cur } of patients(ctx)) {
      const r0 = cur[0];
      if (!r0) continue;
      const h = hxByPatient(ctx).get(r0.patient) ?? [];
      const n0 = r0.nir.replace(/\s/g, '');
      const hn = h.find((x) => x.nir && n0 && x.nir !== n0);
      const hb = h.find((x) => x.B && r0.B && x.B !== r0.B);
      if (hn || hb) {
        emit(
          r0,
          (hn ? `NIR ${n0} ≠ ${hn.nir} (le ${fd(hn.D)})` : '') +
            (hn && hb ? ' ; ' : '') +
            (hb ? `naissance ${fd(r0.B)} ≠ ${fd(hb.B)}` : ''),
        );
      }
    }
  }),
];
