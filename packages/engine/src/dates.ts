/**
 * Dates CIVILES (sans heure ni fuseau) au format AAAA-MM-JJ.
 *
 * Le legacy manipulait des objets Date locaux ; ici tout est calculé en UTC sur des dates
 * civiles, ce qui donne les mêmes résultats sans dépendre du fuseau ni des changements d'heure.
 * Les débordements (31/02 → 03/03) suivent la sémantique de `new Date(a, m, j)` du legacy.
 */
export type IsoDate = string;

const DAY_MS = 86_400_000;
const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** Date civile à partir d'année / mois (1-12) / jour, avec débordement à la JavaScript. */
export function fromYmd(y: number, m: number, d: number): IsoDate {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y >= 0 && y < 100) t.setUTCFullYear(y); // Date.UTC interprète 0–99 comme 1900–1999
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const parts = (iso: IsoDate): [number, number, number] => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return [y, m, d];
};

/** Millisecondes UTC à minuit de la date civile. */
export const toUtcMs = (iso: IsoDate): number => {
  const [y, m, d] = parts(iso);
  return Date.UTC(y, m - 1, d);
};

/**
 * Lecture d'une date d'export (legacy `pd`) :
 * - JJ/MM/AA(AA) avec séparateur / . - (année à 2 chiffres : > 50 → 19xx, sinon 20xx) ;
 * - AAAA-MM-JJ ;
 * - nombre à 5 chiffres = numéro de série Excel (base 30/12/1899).
 */
export function parseDate(v: unknown): IsoDate | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += y > 50 ? 1900 : 2000;
    return fromYmd(y, Number(m[2]), Number(m[1]));
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return fromYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  if (/^\d{5}$/.test(s)) return addDays('1899-12-30', Number(s));
  return null;
}

export const addDays = (iso: IsoDate, n: number): IsoDate => {
  const t = new Date(toUtcMs(iso) + n * DAY_MS);
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};

/** Ajout de mois avec la sémantique de `Date.setMonth` (31/08 − 6 mois → 03/03). */
export const addMonthsJs = (iso: IsoDate, n: number): IsoDate => {
  const [y, m, d] = parts(iso);
  return fromYmd(y, m + n, d);
};

/** Écart en jours entre deux dates civiles (b − a). */
export const daysBetween = (a: IsoDate, b: IsoDate): number => Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);

/** Âge en années révolues à la date `at` (legacy `age`). */
export function ageAt(birth: IsoDate | null, at: IsoDate | null): number | null {
  if (!birth || !at) return null;
  const [by, bm, bd] = parts(birth);
  const [y, m, d] = parts(at);
  let a = y - by;
  if (m < bm || (m === bm && d < bd)) a--;
  return a;
}

/** Affichage JJ/MM/AAAA (legacy `fd`). */
export const formatFr = (iso: IsoDate | null): string => {
  if (!iso) return '';
  const [y, m, d] = parts(iso);
  return `${pad(d)}/${pad(m)}/${pad(y, 4)}`;
};

/** Année civile d'une date. */
export const yearOf = (iso: IsoDate): number => parts(iso)[0];
