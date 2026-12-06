/**
 * Lecture des valeurs d'un export (repris du legacy).
 */

/**
 * Nombre au format français ou anglais (legacy `num`) : espaces retirés, PREMIÈRE virgule
 * remplacée par un point, puis `parseFloat` (« 1 234,56 € » → 1234.56). Vide ou illisible → null.
 */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number.parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isNaN(n) ? null : n;
}

/** Valeur « oui » d'une colonne O/N (legacy `yes`) : o, oui, y, yes, 1, x, vrai, true. */
export const yes = (v: unknown): boolean => /^(o|oui|y|yes|1|x|vrai|true)$/i.test(String(v ?? '').trim());

/** Liste de dents (legacy `dents`) : séparateurs espace , ; / -, un chiffre seul complété (3 → 03). */
export const splitTeeth = (s: unknown): string[] =>
  String(s ?? '')
    .split(/[\s,;/-]+/)
    .filter(Boolean)
    .map((d) => (/^\d$/.test(d) ? `0${d}` : d));

/**
 * Modificateurs (legacy) : avec séparateur (espace , ; + /) → découpage ;
 * sinon chaque caractère est un modificateur (« N9 » → N, 9).
 */
export const splitModifiers = (s: string): string[] =>
  s
    ? (/[\s,;+/]/.test(s) ? s.split(/[\s,;+/]+/) : s.split('')).map((x) => x.toUpperCase()).filter(Boolean)
    : [];
