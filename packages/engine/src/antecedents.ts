/**
 * Antécédents du dossier patient : normalisation des lignes du fichier et recherche de mots.
 * Fonctions pures (le serveur lit le fichier et enregistre les lignes).
 */
import type { AntecedentFieldKey, AntecedentMapping } from '@cfs/shared';
import type { Antecedent } from './context.js';
import { parseDate } from './dates.js';
import type { RawRow } from './normalize.js';
import { splitTeeth } from './values.js';

/** Ligne du fichier → antécédent (null sans n° de dossier ni information exploitable). */
export function normalizeAntecedent(raw: RawRow, mapping: AntecedentMapping): Antecedent | null {
  const get = (k: AntecedentFieldKey): string => {
    const col = mapping[k];
    return col === undefined ? '' : String(raw[col] ?? '').trim();
  };
  const patient = get('patient');
  const type = get('type');
  const label = get('libelle');
  const code = get('code').toUpperCase().replace(/\s/g, '');
  if (!patient || (!type && !label && !code)) return null;
  return {
    patient,
    date: parseDate(get('date')),
    type,
    label,
    teeth: splitTeeth(get('dent')).filter((d) => /^\d{2}$/.test(d)),
    code,
  };
}

/** Clé d'un antécédent : deux lignes identiques ne sont enregistrées qu'une fois. */
export const antecedentKey = (a: Antecedent): string =>
  [a.patient, a.date ?? '', a.type, a.label, a.teeth.join(','), a.code].join('|');

/** Texte comparable : sans accents, minuscules, mots séparés par une espace, bordé d'espaces. */
const words = (s: string): string =>
  ` ${s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/** Liste de mots saisie dans les Paramètres (séparés par virgule, point-virgule ou retour à la ligne). */
export const keywordList = (s: string | undefined): string[] =>
  String(s ?? '')
    .split(/[,;\n]+/)
    .map((k) => words(k).trim())
    .filter(Boolean);

/** Premier mot (ou groupe de mots) de la liste présent dans l'antécédent, mot entier. */
export function matchKeyword(a: Antecedent, keywords: readonly string[]): string | null {
  if (!keywords.length) return null;
  const text = words(`${a.type} ${a.label} ${a.code}`);
  return keywords.find((k) => text.includes(` ${k} `)) ?? null;
}

/** Libellé court d'un antécédent pour les messages : type et libellé, sinon code. */
export const describeAntecedent = (a: Antecedent): string =>
  [a.type, a.label].filter(Boolean).join(' : ').slice(0, 80) || a.code;
