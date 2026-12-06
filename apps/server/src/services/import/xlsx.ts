/**
 * Lecture d'un export Excel (.xlsx, .xls) avec SheetJS : première feuille, première ligne = en-têtes.
 *
 * Toutes les cellules sont converties en TEXTE, comme dans un CSV :
 * - date → JJ/MM/AAAA, heure seule → HH:MM ;
 * - nombre → sa valeur brute (68.12), jamais le texte formaté (« 1 234,56 » serait ambigu).
 * (Le legacy transformait certaines dates Excel en texte illisible : voir Q16.)
 */
import * as XLSX from 'xlsx';
import type { RawRow } from '@cfs/engine';

const pad = (n: number): string => String(n).padStart(2, '0');

function cellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  if (cell.t === 'e') return '';
  if (cell.t === 'd' && cell.v instanceof Date) {
    const d = cell.v;
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  if (cell.t === 'n' && typeof cell.v === 'number' && cell.z && XLSX.SSF.is_date(cell.z)) {
    const p = XLSX.SSF.parse_date_code(cell.v);
    if (p) {
      if (cell.v < 1) return `${pad(p.H)}:${pad(p.M)}`; // heure seule
      return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
    }
  }
  return String(cell.v);
}

export function parseWorkbook(buf: Buffer): { headers: string[]; rows: RawRow[]; sheet: string } {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: false, cellNF: true, cellText: false });
  const sheet = wb.SheetNames[0];
  if (!sheet) throw new Error('le classeur ne contient aucune feuille');
  const ws = wb.Sheets[sheet]!;
  if (!ws['!ref']) return { headers: [], rows: [], sheet };
  const range = XLSX.utils.decode_range(ws['!ref']);

  const read = (r: number): string[] => {
    const out: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) out.push(cellText(ws[XLSX.utils.encode_cell({ r, c })]));
    return out;
  };

  // En-têtes : vides → « Colonne N », doublons suffixés (_1, _2…) comme SheetJS.
  const seen = new Map<string, number>();
  const headers = read(range.s.r).map((h, i) => {
    const base = h.trim() || `Colonne ${i + 1}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}_${n}` : base;
  });

  const rows: RawRow[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const cells = read(r);
    if (!cells.some((c) => c.trim())) continue;
    const row: RawRow = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ''));
    rows.push(row);
  }
  return { headers, rows, sheet };
}

/** Grille brute (toutes feuilles : la plus longue), pour l'import d'une CCAM ameli. */
export function readLargestSheetGrid(buf: Buffer): unknown[][] {
  const wb = XLSX.read(buf, { type: 'buffer' });
  let best: unknown[][] = [];
  for (const name of wb.SheetNames) {
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: '' });
    if (grid.length > best.length) best = grid;
  }
  return best;
}
