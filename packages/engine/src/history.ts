/**
 * Alimentation de l'historique patient (legacy `histSave`), sous forme pure :
 * à partir des lignes d'un export, la liste des actes à enregistrer et des actes à retirer.
 *
 * - lignes sans patient, date ou code : ignorées ;
 * - un avoir retire de l'historique les actes du patient ayant même n° de facture et même code ;
 * - une ligne neutralisée (paire facture / avoir) n'est pas enregistrée ;
 * - la clé d'acte (patient|date|code|dents|facture|coefficient|praticien) évite tout doublon.
 */
import { actKey, pairInvoices, type HistAct, type Row } from './context.js';
import type { Acte } from './normalize.js';
import { num } from './values.js';

/** Opération sur l'historique, à appliquer DANS L'ORDRE (comme le legacy, ligne par ligne). */
export type HistoryOp =
  | { type: 'upsert'; act: HistAct }
  /** Retrait des actes du patient ayant même n° de facture et même code (avoir). */
  | { type: 'remove'; patient: string; invoice: string; code: string };

export interface HistoryChanges {
  ops: HistoryOp[];
  upserts: number;
  periodStart: string | null;
  periodEnd: string | null;
}

/** Applique des opérations à un historique en mémoire (clé d'acte → acte). */
export function applyHistoryOps(store: Map<string, HistAct>, ops: readonly HistoryOp[]): void {
  for (const op of ops) {
    if (op.type === 'upsert') store.set(op.act.id, op.act);
    else
      for (const [k, h] of store)
        if (h.patient === op.patient && h.invoice === op.invoice && h.code === op.code) store.delete(k);
  }
}

/**
 * @param actes lignes normalisées de l'export
 * @param source nom du fichier d'origine
 * @param alreadyPaired lignes déjà passées par l'appariement (sinon il est fait ici)
 */
export function historyChanges(
  actes: readonly (Acte | Row)[],
  source: string,
  alreadyPaired = false,
): HistoryChanges {
  const rows: Row[] = alreadyPaired
    ? (actes as Row[])
    : actes.map((a) => ({ ...(a as Acte), cancel: false, fdx: 0, kMod: null }));
  if (!alreadyPaired) pairInvoices(rows);
  const out: HistoryChanges = { ops: [], upserts: 0, periodStart: null, periodEnd: null };
  for (const r of rows) {
    if (!r.patient || !r.D || !r.code) continue;
    if (r.avoir) {
      if (r.numFact) out.ops.push({ type: 'remove', patient: r.patient, invoice: r.numFact, code: r.code });
      continue;
    }
    if (r.cancel) continue;
    if (!out.periodStart || r.D < out.periodStart) out.periodStart = r.D;
    if (!out.periodEnd || r.D > out.periodEnd) out.periodEnd = r.D;
    out.upserts++;
    out.ops.push({
      type: 'upsert',
      act: {
        id: actKey(r),
        patient: r.patient,
        date: r.D,
        code: r.code,
        teeth: r.dl.join(','),
        invoice: r.numFact,
        coef: r.coefN,
        practitioner: r.praticien,
        specialty: r.spe,
        amount: num(r.montant),
        nir: r.nir.replace(/\s/g, ''),
        birth: r.B,
        semester: r.semestre,
        source,
      },
    });
  }
  return out;
}

/**
 * Ordre de l'historique attendu par les règles (comme le legacy) : patients dans l'ordre de leur
 * première apparition dans l'export du jour, puis actes par clé croissante.
 */
export function orderHistory(acts: readonly HistAct[], patientsInOrder: readonly string[]): HistAct[] {
  const rank = new Map(patientsInOrder.map((p, i) => [p, i] as const));
  return [...acts]
    .filter((a) => rank.has(a.patient))
    .sort((a, b) => rank.get(a.patient)! - rank.get(b.patient)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Sauvegarde au format du legacy (`app: 'cfs-historique'`) : enregistrement compact. */
export interface LegacyHistRecord {
  id: string;
  p: string;
  d: string;
  c: string;
  t?: string;
  f?: string;
  k?: number | null;
  ps?: string;
  s?: string;
  m?: number | null;
  n?: string;
  b?: string;
  sem?: string;
  src?: string;
  imp?: string;
}

export const fromLegacyRecord = (h: LegacyHistRecord): HistAct => ({
  id: h.id,
  patient: h.p,
  date: h.d,
  code: h.c,
  teeth: h.t ?? '',
  invoice: h.f ?? '',
  coef: h.k ?? null,
  practitioner: h.ps ?? '',
  specialty: h.s ?? '',
  amount: h.m ?? null,
  nir: h.n ?? '',
  birth: h.b || null,
  semester: h.sem ?? '',
  source: h.src ?? '',
});

export const toLegacyRecord = (h: HistAct, imported = ''): LegacyHistRecord => ({
  id: h.id,
  p: h.patient,
  d: h.date,
  c: h.code,
  t: h.teeth,
  f: h.invoice,
  k: h.coef,
  ps: h.practitioner,
  s: h.specialty,
  m: h.amount,
  n: h.nir,
  b: h.birth ?? '',
  sem: h.semester,
  src: h.source,
  imp: imported,
});
