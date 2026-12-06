/**
 * Utilitaires métier repris du legacy : jours fériés, jours ouvrés, semaine ISO, NIR, dents.
 * Toutes les dates sont des dates civiles AAAA-MM-JJ (cf. dates.ts).
 */
import { addDays, toUtcMs, type IsoDate } from './dates.js';

/** Jour de la semaine (0 = dimanche … 6 = samedi), comme `Date.getDay()`. */
export const dayOfWeek = (iso: IsoDate): number => new Date(toUtcMs(iso)).getUTCDay();

function easter(y: number): IsoDate {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}

const FIXED_HOLIDAYS = ['1-1', '5-1', '5-8', '7-14', '8-15', '11-1', '11-11', '12-25'];

/** Jour férié de métropole : fêtes fixes, lundi de Pâques, Ascension, lundi de Pentecôte (legacy `ferie`). */
export function isHoliday(iso: IsoDate): boolean {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  if (FIXED_HOLIDAYS.includes(`${m}-${d}`)) return true;
  const e = easter(y);
  return [1, 39, 50].some((n) => addDays(e, n) === iso);
}

/** Jours ouvrés après `a` jusqu'à `b` inclus, plafonné à 400 (legacy `ouvres`). */
export function workingDays(a: IsoDate, b: IsoDate): number {
  let n = 0;
  let d = a;
  while (d < b && n < 400) {
    d = addDays(d, 1);
    if (dayOfWeek(d) % 6 && !isHoliday(d)) n++;
  }
  return n;
}

/** Semaine ISO « AAAA-S » (legacy `isoWeek`). */
export function isoWeek(iso: IsoDate): string {
  const t = addDays(iso, 3 - ((dayOfWeek(iso) + 6) % 7));
  const year = Number(t.slice(0, 4));
  const w1 = `${year}-01-04`;
  const diff = (toUtcMs(t) - toUtcMs(w1)) / 864e5;
  return `${year}-${1 + Math.round((diff - 3 + ((dayOfWeek(w1) + 6) % 7)) / 7)}`;
}

/** NIR à 15 caractères avec clé de contrôle valide (Corse 2A/2B comprise). */
export function nirOk(value: string): boolean {
  const n = String(value || '')
    .replace(/\s/g, '')
    .toUpperCase();
  if (!/^[1-478]\d{2}(0[1-9]|1[0-2]|[2-9]\d)(\d{2}|2A|2B)\d{6}\d{2}$/.test(n)) return false;
  const b = n.slice(0, 13).replace('2A', '19').replace('2B', '18');
  return 97 - Number(BigInt(b) % 97n) === Number(n.slice(13));
}

/** Localisation dentaire valide ISO 3950. */
export const validTooth = (d: string): boolean =>
  /^(00|01|02|0[3-8]|10|20|30|40|[1-4][1-8]|[5-8][1-5])$/.test(d);
/** Dent ou zone maxillaire / mandibulaire. */
export const isMaxillary = (d: string): boolean => /^(1[1-8]|2[1-8]|5[1-5]|6[1-5]|01|0[345]|10|20)$/.test(d);
export const isMandibular = (d: string): boolean => /^(3[1-8]|4[1-8]|7[1-5]|8[1-5]|02|0[678]|30|40)$/.test(d);

/** Liste de préfixes saisie dans les paramètres (« HBLD, HBKD »). */
export const prefixes = (s: unknown): string[] =>
  String(s || '')
    .split(/[,;\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);

export const startsAny = (code: string, list: readonly string[]): boolean =>
  list.some((p) => code.startsWith(p));

/** Montant au format du legacy dans les messages (point décimal ; l'interface le francise). */
export const fx = (n: number): string => n.toFixed(2);
