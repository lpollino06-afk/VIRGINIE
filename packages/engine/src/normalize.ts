/**
 * Normalisation des lignes d'un export : portage exact de `prep()` du legacy
 * (docs/ANALYSE-LEGACY.md §2.3). Fonction pure : lignes brutes + correspondance → actes.
 */
import { FIELD_KEYS, type ColumnMapping, type FieldKey } from '@cfs/shared';
import { ageAt, parseDate, type IsoDate } from './dates.js';
import { num, splitModifiers, splitTeeth } from './values.js';

/** Ligne brute : en-tête → valeur textuelle (le serveur convertit déjà les cellules Excel en texte). */
export type RawRow = Record<string, string>;

/** Acte normalisé (une ligne de l'export). */
export type Acte = Record<FieldKey, string> & {
  /** Numéro de ligne de DONNÉES (1 = première ligne après l'en-tête ; ligne du fichier = line + 1). */
  line: number;
  /** Date des soins, de naissance, de facture. */
  D: IsoDate | null;
  B: IsoDate | null;
  F: IsoDate | null;
  /** Modificateurs, dents (ISO 3950). */
  mods: string[];
  dl: string[];
  /** Avoir : nature commençant par A, ou montant négatif. */
  avoir: boolean;
  /** Âge révolu à la date des soins. */
  age: number | null;
  /** Coefficient numérique, en valeur absolue (les avoirs ont des coefficients négatifs). */
  coefN: number | null;
  /** Séance : patient | date | praticien. */
  key: string;
};

export interface NormalizeOptions {
  mapping: ColumnMapping;
  /** Spécialité par praticien (Paramètres), utilisée si l'export n'a pas de colonne spécialité. */
  specialties?: Record<string, string>;
}

const CCAM_CODE = /^[A-Z]{4}\d{3}$/;

export function normalizeRow(raw: RawRow, index: number, opts: NormalizeOptions): Acte {
  const get = (k: FieldKey): string => {
    const col = opts.mapping[k];
    return col === undefined ? '' : (raw[col] ?? '');
  };
  const o = { line: index + 1 } as Acte;
  for (const k of FIELD_KEYS) o[k] = String(get(k)).trim();

  o.D = parseDate(get('date'));
  o.B = parseDate(get('ddn'));
  o.code = o.code.toUpperCase().replace(/\s/g, '');
  o.spe = o.spe.toUpperCase();
  o.nomenc = o.nomenc.toUpperCase() || (CCAM_CODE.test(o.code) ? 'CCAM' : 'NGAP');
  o.mods = splitModifiers(o.modif);
  o.F = parseDate(get('dateFact'));
  const spe = opts.specialties?.[o.praticien];
  if (!o.spe && spe) o.spe = spe;
  o.dl = splitTeeth(o.dent);
  o.avoir = /^A/i.test(o.nature) || (num(o.montant) ?? 0) < 0;
  const sm = /semestre\s*(\d+)/i.exec(o.libelle);
  if (!o.semestre && sm && !/demi/i.test(o.libelle)) o.semestre = sm[1]!;
  o.age = ageAt(o.B, o.D);
  const c = num(o.coef);
  o.coefN = c === null ? null : Math.abs(c);
  o.key = `${o.patient}|${o.D ?? ''}|${o.praticien}`;
  return o;
}

export const normalizeRows = (rows: readonly RawRow[], opts: NormalizeOptions): Acte[] =>
  rows.map((r, i) => normalizeRow(r, i, opts));
