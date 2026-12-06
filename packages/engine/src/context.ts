/**
 * Contexte d'exécution des règles : tout ce que le legacy calculait au début de `run()`.
 *
 * - lignes de travail (copies des actes, jamais les entrées mutées) ;
 * - appariement factures / avoirs (F1, F2, F3) et lignes neutralisées ;
 * - forfaits C2S rattachés aux actes (`fdx`) ;
 * - historique utile (HX) et ensemble jour + historique (ALLR) ;
 * - séances (patient + jour + praticien) ;
 * - code CCAM et taux d'association déduit de chaque ligne ;
 * - branche devis / dépassement (D1, D6, C4, D2, D7, D8), calculée une fois.
 */
import type { FieldKey } from '@cfs/shared';
import { formatFr, toUtcMs, yearOf, type IsoDate } from './dates.js';
import { fx, prefixes, startsAny } from './helpers.js';
import { buildIncompatibilities, type IncompatRule } from './inc.js';
import type { Acte } from './normalize.js';
import { rateOf } from './rate.js';
import type { CcamEntry, Referentiels } from './refs.js';
import { num, yes } from './values.js';

/** Acte d'un export précédent (table history_acts / sauvegarde legacy). */
export interface HistAct {
  /** Clé d'acte : patient|date|code|dents|facture|coefficient|praticien. */
  id: string;
  patient: string;
  date: IsoDate;
  code: string;
  teeth: string;
  invoice: string;
  coef: number | null;
  practitioner: string;
  specialty: string;
  amount: number | null;
  nir: string;
  birth: IsoDate | null;
  semester: string;
  source: string;
}

/** Ligne de travail du moteur : un acte du jour ou un acte de l'historique. */
export type Row = Acte & {
  cancel: boolean;
  /** Code CCAM du référentiel (lignes CCAM connues). */
  f?: CcamEntry | null;
  /** Taux d'association déduit (lignes CCAM tarifées). */
  k?: number | null;
  kMod: string[] | null;
  /** Forfaits C2S rattachés (FDO, FDA, FDC, FDR). */
  fdx: number;
  fdoOk?: boolean;
  /** Acte d'un export précédent. */
  hist?: boolean;
  /** Clé d'acte (historique) et fichier d'origine. */
  id?: string;
  src?: string;
};

export interface RunParams {
  /** Préfixes CCAM soumis à devis, consentement, compte rendu, localisation dentaire. */
  devis: string;
  consent: string;
  radio: string;
  dent: string;
  /** Délai maximal acte → facture, en jours ouvrés. */
  delai: string;
  /** Plafonds HLF saisis par le centre (texte « CODE=montant », un par ligne). */
  hlf: string;
  /** Spécialité de chaque praticien (Paramètres). */
  specialties: Record<string, string>;
  /** Mots signalant une dent absente dans un antécédent (règle AT1), séparés par des virgules. */
  absentKeywords?: string;
  /** Mots des antécédents à rapprocher de la facturation (règle AT2). */
  flagKeywords?: string;
}

/** Antécédent du dossier patient (fichier d'antécédents du centre). */
export interface Antecedent {
  patient: string;
  date: IsoDate | null;
  type: string;
  label: string;
  /** Dents (ISO 3950). */
  teeth: string[];
  code: string;
}

export interface Draft {
  id: string;
  row: Row;
  msg: string;
}

export interface RuleContext {
  refs: Referentiels;
  params: RunParams;
  /** Colonne présente dans l'export (legacy `MAP[x] != null`). */
  has: (field: FieldKey) => boolean;
  all: Row[];
  /** Lignes non neutralisées par un avoir. */
  rows: Row[];
  hx: Row[];
  allr: Row[];
  /** Séances, dans l'ordre d'apparition. */
  groups: Row[][];
  pairDrafts: Draft[];
  devisDrafts: Draft[];
  hlf: Map<string, number>;
  hlfUser: Map<string, number>;
  lists: { devis: string[]; consent: string[]; radio: string[]; dent: string[] };
  delai: number;
  inc: Record<string, IncompatRule[]>;
  /** Antécédents du dossier, par patient (vide sans fichier d'antécédents). */
  antecedents: Map<string, Antecedent[]>;
}

// --- Petits prédicats du legacy -----------------------------------------------------------

export const fd = formatFr;
export const isC2S = (r: { amc: string }): boolean => /C2S|CMU/i.test(r.amc);
export const isTO = (r: { code: string }): boolean => r.code === 'TO' || r.code === 'ORT';
/** Cohorte d'âge du modificateur 9 et du vernis fluoré : 26 ans en 2026, 27 en 2027, 28 ensuite. */
export const cohortMax = (D: IsoDate | null): number =>
  D ? Math.min(28, Math.max(26, yearOf(D) - 2000)) : 26;
/** Tri chronologique stable (une date absente vaut 0, comme `Date − null` dans le legacy). */
export const byDate = (a: Row, b: Row): number => (a.D ? toUtcMs(a.D) : 0) - (b.D ? toUtcMs(b.D) : 0);

/** Clé d'acte de l'historique (legacy `hKey`). */
export const actKey = (r: {
  patient: string;
  D: IsoDate | null;
  code: string;
  dl: string[];
  numFact: string;
  coefN: number | null;
  praticien: string;
}): string => [r.patient, r.D ?? '', r.code, r.dl.join(','), r.numFact, r.coefN ?? '', r.praticien].join('|');

/** Dépassement : colonne Dépassement si présente, sinon montant − base. */
export function dep(ctx: RuleContext, r: Row): number {
  const m = num(r.montant);
  return ctx.has('depass') ? num(r.depass) || 0 : m !== null && num(r.base) !== null ? m - num(r.base)! : 0;
}

export const isODForPro = (ctx: RuleContext, r: Row): boolean =>
  r.code === 'TO' ||
  r.code === 'ORT' ||
  /ORTHO|PROTH|ODF|PFC|IMP/i.test(r.famille) ||
  startsAny(r.code, ctx.lists.devis);

// --- Construction -------------------------------------------------------------------------

/**
 * Acte de l'historique converti en ligne de travail (legacy `histFor`). Seuls les champs conservés
 * dans l'historique sont renseignés (comme dans le legacy) : c'est aussi ce qui rend la conversion
 * de 200 000 actes rapide.
 */
export function histToRow(h: HistAct): Row {
  return {
    line: 0,
    hist: true,
    id: h.id,
    patient: h.patient,
    D: h.date,
    B: h.birth,
    F: null,
    code: h.code,
    dl: h.teeth ? h.teeth.split(',') : [],
    dent: h.teeth,
    numFact: h.invoice || '',
    coefN: h.coef,
    praticien: h.practitioner || '',
    spe: h.specialty || '',
    montant: h.amount === null ? '' : String(h.amount),
    nir: h.nir || '',
    semestre: h.semester || '',
    src: h.source,
    nomenc: '',
    mods: [],
    avoir: false,
    cancel: false,
    age: null,
    key: '',
    kMod: null,
    fdx: 0,
  } as unknown as Row;
}

/** Appariement factures / avoirs (legacy `pairs`) : neutralise et produit F1, F2, F3. */
export function pairInvoices(all: Row[]): Draft[] {
  const out: Draft[] = [];
  const fac = all.filter((r) => !r.avoir);
  const av = all.filter((r) => r.avoir);
  const byN = new Map<string, Row[]>();
  const byP = new Map<string, Row[]>();
  for (const f of fac) {
    const k = `${f.numFact}|${f.code}|${f.patient}`;
    (byN.get(k) ?? byN.set(k, []).get(k)!).push(f);
    const k2 = `${f.patient}|${f.code}`;
    (byP.get(k2) ?? byP.set(k2, []).get(k2)!).push(f);
  }
  for (const a of av) {
    const f = a.numFact
      ? (byN.get(`${a.numFact}|${a.code}|${a.patient}`) ?? []).find((x) => !x.cancel)
      : undefined;
    if (f) {
      f.cancel = a.cancel = true;
      out.push({ id: 'F1', row: f, msg: `Facture ${f.numFact} annulée par l’avoir ${a.numAvoir || ''}` });
    } else {
      a.cancel = true;
      out.push({
        id: 'F2',
        row: a,
        msg: `Avoir ${a.numAvoir || ''} sur la facture ${a.numFact || '?'} (acte du ${fd(a.D)}, ${a.praticien})`,
      });
    }
    const re = (byP.get(`${a.patient}|${a.code}`) ?? []).find((x) => !x.cancel && x !== f);
    if (re && (re.praticien !== a.praticien || fd(re.D) !== fd(a.D))) {
      out.push({
        id: 'F3',
        row: re,
        msg: `Annulé : ${a.praticien}, acte du ${fd(a.D)} → refacturé : ${re.praticien}, acte du ${fd(re.D)}`,
      });
    }
  }
  return out;
}

/** Branche devis / dépassement du legacy (une seule issue possible par ligne). */
function devisBranch(ctx: RuleContext, r: Row): Draft | null {
  const ccam = r.nomenc === 'CCAM';
  const m = num(r.montant);
  const d = dep(ctx, r);
  const prosthetic =
    ccam &&
    (r.f && r.f.sp
      ? r.f.sp.startsWith('07.02.03') || ctx.hlf.has(r.code)
      : startsAny(r.code, ctx.lists.devis));
  if (prosthetic) {
    if (!ctx.has('devis'))
      return {
        id: 'D6',
        row: r,
        msg: `${r.code}${r.libelle ? ' – ' + r.libelle.slice(0, 70) : ''} : ${fx(m ?? 0)} €`,
      };
    if (!yes(r.devis)) return { id: 'D1', row: r, msg: `${r.code} : devis non signé` };
    return null;
  }
  if (
    d > 0.009 &&
    !isC2S(r) &&
    !isODForPro(ctx, r) &&
    !((num(r.nr) || 0) > 0) &&
    /^HB[MFGJBQ]|^CS?D$/.test(r.code)
  ) {
    return {
      id: 'C4',
      row: r,
      msg: `Dépassement de ${fx(d)} € sur ${r.code}${r.libelle ? ' – ' + r.libelle.slice(0, 60) : ''}`,
    };
  }
  if (d > 0.009 && !isC2S(r)) {
    if (d > 70 && !yes(r.devis)) {
      return {
        id: 'D8',
        row: r,
        msg: `Dépassement de ${fx(d)} € sur ${r.code}${!ctx.has('devis') ? ' : devis signé à vérifier' : ' : devis non signé'}`,
      };
    }
    if (!ctx.has('devis'))
      return {
        id: 'D7',
        row: r,
        msg: `Dépassement de ${fx(d)} € sur ${r.code}${r.motifDep ? '' : ' (motif non renseigné)'}`,
      };
    if (!yes(r.devis)) return { id: 'D2', row: r, msg: `Dépassement de ${fx(d)} €` };
  }
  return null;
}

export interface ContextInput {
  actes: readonly Acte[];
  history: readonly HistAct[];
  /** Antécédents du dossier patient (facultatif). */
  antecedents?: readonly Antecedent[];
  columns: ReadonlySet<FieldKey>;
  params: RunParams;
  refs: Referentiels;
}

export function buildContext(input: ContextInput): RuleContext {
  const { refs, params } = input;
  const all: Row[] = input.actes.map((a) => ({ ...a, cancel: false, fdx: 0, kMod: null }));

  // Plafonds HLF : livrés + corrections du centre.
  const hlf = new Map([...refs.hlf].map(([c, v]) => [c, v[1]] as const));
  const hlfUser = new Map(
    String(params.hlf || '')
      .split(/[\n;,]+/)
      .map((x) => x.split(/[=: ]+/))
      .filter((a) => a.length >= 2 && /^[A-Z]{4}\d{3}$/i.test(a[0]!.trim()) && num(a[1]) !== null)
      .map((a) => [a[0]!.trim().toUpperCase(), num(a[1])!] as const),
  );
  hlfUser.forEach((v, k) => hlf.set(k, v));

  const pairDrafts = pairInvoices(all);
  const rows = all.filter((r) => !r.cancel);

  // Séances (patient | jour | praticien), dans l'ordre d'apparition.
  const groupMap = new Map<string, Row[]>();
  for (const r of rows) (groupMap.get(r.key) ?? groupMap.set(r.key, []).get(r.key)!).push(r);
  const groups = [...groupMap.values()];

  // Forfaits C2S rattachés aux actes de la séance.
  for (const L of groups) {
    const fdForfaits = L.filter((x) => /^FD[ACR]$/.test(x.code));
    for (const f of L.filter((x) => x.code === 'FDO')) {
      const t = L.find((x) => isTO(x) && [90, 180, 60].includes(x.coefN as number));
      if (t) {
        t.fdx += num(f.montant) || 0;
        f.fdoOk = true;
      }
    }
    for (const f of fdForfaits) {
      const t = L.find((x) => {
        const c = refs.c2s.get(x.code);
        return !!c && c[0] === f.code && (!f.dl.length || x.dl.some((d) => f.dl.includes(d)));
      });
      if (t) t.fdx += num(f.montant) || 0;
    }
  }

  // Historique utile : ni un acte de l'export du jour, ni un acte annulé par un avoir du jour.
  const avk = new Set(
    all.filter((a) => a.avoir && a.numFact).map((a) => `${a.numFact}|${a.code}|${a.patient}`),
  );
  const curIds = new Set(all.map(actKey));
  const hx = input.history
    .filter((h) => !curIds.has(h.id) && !avk.has(`${h.invoice}|${h.code}|${h.patient}`))
    .map(histToRow);
  for (const h of hx) h.f = refs.ccam?.get(h.code) ?? null;
  const aK = (r: Row): string => [r.patient, r.D ?? '', r.code, r.dl.join(','), r.coefN ?? ''].join('|');
  const curA = new Set(rows.map(aK));
  const allr = rows.concat(hx.filter((h) => !curA.has(aK(h))));

  // Code CCAM et taux d'association de chaque ligne CCAM connue.
  if (refs.ccam) {
    for (const r of rows) {
      if (r.nomenc !== 'CCAM' || !r.code) continue;
      const f = refs.ccam.get(r.code);
      if (!f) continue;
      r.f = f;
      const { k, kMod } = rateOf(r, f, refs);
      r.k = k;
      r.kMod = kMod;
    }
  }

  const ctx: RuleContext = {
    refs,
    params,
    has: (k) => input.columns.has(k),
    all,
    rows,
    hx,
    allr,
    groups,
    pairDrafts,
    devisDrafts: [],
    hlf,
    hlfUser,
    lists: {
      devis: prefixes(params.devis),
      consent: prefixes(params.consent),
      radio: prefixes(params.radio),
      dent: prefixes(params.dent),
    },
    delai: num(params.delai) || 30,
    inc: buildIncompatibilities(refs.ccam),
    antecedents: groupBy(input.antecedents ?? [], (a) => a.patient || null),
  };
  for (const r of rows) {
    const d = devisBranch(ctx, r);
    if (d) ctx.devisDrafts.push(d);
  }
  return ctx;
}

/** Regroupe des lignes par clé, dans l'ordre d'apparition. */
export function groupBy<T>(items: readonly T[], key: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of items) {
    const k = key(x);
    if (k === null) continue;
    (m.get(k) ?? m.set(k, []).get(k)!).push(x);
  }
  return m;
}
