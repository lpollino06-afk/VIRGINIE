/**
 * Lecture d'un export CSV / TXT (papaparse), avec le même résultat que le legacy :
 * en-têtes « trim » ; lignes entièrement vides ignorées ; colonnes manquantes = chaîne vide ;
 * en cas d'en-tête en double, la dernière colonne l'emporte.
 */
import Papa from 'papaparse';
import type { RawRow } from '@cfs/engine';

export type Separator = ';' | ',' | '\t';

export const SEPARATOR_LABELS: Record<Separator, string> = {
  ';': 'point-virgule',
  ',': 'virgule',
  '\t': 'tabulation',
};

/**
 * Séparateur déterminé sur la première ligne : le plus fréquent entre « ; », tabulation et « , »,
 * « ; » en cas d'égalité. (Le legacy lisait mal les fichiers tabulés : correction Q1.)
 */
export function detectSeparator(text: string): Separator {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string): number => first.split(c).length - 1;
  const semi = count(';');
  const tab = count('\t');
  const comma = count(',');
  if (semi >= tab && semi >= comma) return ';';
  return tab >= comma ? '\t' : ',';
}

export function parseCsv(text: string): { headers: string[]; rows: RawRow[]; separator: Separator } {
  const separator = detectSeparator(text);
  const parsed = Papa.parse<string[]>(text, { delimiter: separator, skipEmptyLines: false });
  const grid = parsed.data;
  const headers = (grid.shift() ?? []).map((h) => h.trim());
  const rows: RawRow[] = [];
  for (const cells of grid) {
    if (!cells.some((c) => c.trim())) continue;
    const row: RawRow = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ''));
    rows.push(row);
  }
  return { headers: [...new Set(headers)], rows, separator };
}
