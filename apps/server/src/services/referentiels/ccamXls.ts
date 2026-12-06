/**
 * Conversion du fichier CCAM d'ameli (xls) vers le format compact du legacy (`ccam.json`).
 *
 * Reprend `ccamFrom()` du legacy et produit EN PLUS les champs que seul l'outil de conversion
 * du legacy fournissait : tarif hors secteur 1, exonération, type d'acte (Q14).
 * Vérifié : sur ccam-v84.xls, le résultat est identique à legacy/ccam.json (test automatisé).
 *
 * Format d'un code : [libellé, tarif, tarif hors S1 (si différent), sous-paragraphe,
 *   drapeaux (R = remboursable sous conditions, A = accord préalable), exo, regroupement,
 *   modificateurs, gestes complémentaires, notes de facturation, type d'acte].
 */
import { normHeader } from '@cfs/shared';

export type CcamTuple = [
  lib: string,
  tarif: number | null,
  tarif2: number | null,
  sp: string,
  flags: string,
  exo: string,
  grp: string,
  mods: string,
  gc: string,
  notes: string,
  type: string,
];

export interface CcamData {
  v: string;
  date: string;
  src: string;
  codes: Record<string, CcamTuple>;
}

export interface CcamTypes {
  /** Type d'acte connu par code (CCAM v84 du legacy). */
  parCode: Record<string, string>;
  /** Type d'acte par sous-paragraphe, quand tous les codes de la rubrique ont le même. */
  parRubrique: Record<string, string>;
}

export interface CcamConversion {
  data: CcamData;
  /** Codes dont le type d'acte a été déduit de la rubrique (codes nouveaux). */
  inferredTypes: number;
}

export class CcamFormatError extends Error {}

const num = (v: unknown): number | null => {
  if (v === '' || v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isNaN(n) ? null : n;
};

interface Cols {
  code: number;
  lib?: number;
  act?: number;
  ph?: number;
  tarif?: number;
  tarif2?: number;
  rsc?: number;
  ap?: number;
  exo?: number;
  grp?: number;
}

/** Repère la ligne d'en-tête et les colonnes par leur nom (robuste aux colonnes déplacées). */
function findColumns(grid: unknown[][]): { headerRow: number; cols: Cols } {
  for (let i = 0; i < Math.min(grid.length, 40); i++) {
    const n = (grid[i] ?? []).map(normHeader);
    const code = n.findIndex((x) => /^code(_acte)?$|^code_ccam$/.test(x));
    if (code < 0) continue;
    const cols: Cols = { code };
    n.forEach((x, j) => {
      if (j === code) return;
      if (cols.lib === undefined && /texte|libelle|designation/.test(x)) cols.lib = j;
      else if (cols.act === undefined && /^activite/.test(x)) cols.act = j;
      else if (cols.ph === undefined && /^phase/.test(x)) cols.ph = j;
      else if (cols.tarif === undefined && /tarif|prix/.test(x) && !/secteur_2|non_optam|s2|hors/.test(x))
        cols.tarif = j;
      else if (cols.tarif2 === undefined && /tarif|prix/.test(x)) cols.tarif2 = j;
      else if (cols.rsc === undefined && /sous_c|rembt|remb/.test(x)) cols.rsc = j;
      else if (cols.ap === undefined && /accord|^ap$|entente/.test(x)) cols.ap = j;
      else if (cols.exo === undefined && /^exo/.test(x)) cols.exo = j;
      else if (cols.grp === undefined && /regroup/.test(x)) cols.grp = j;
    });
    return { headerRow: i, cols };
  }
  throw new CcamFormatError('Colonne « Code » introuvable : ce fichier n’est pas la CCAM d’ameli.');
}

/** Version et date d'application lues dans le titre du fichier (« CCAM version 84 applicable 31/07/2026 »). */
function readTitle(grid: unknown[][], headerRow: number): { v: string; date: string } {
  const text = grid
    .slice(0, headerRow + 1)
    .flat()
    .map(String)
    .join(' ');
  return {
    v: /version\s+(\d+)/i.exec(text)?.[1] ?? '',
    date: /applicable\s+(?:au\s+)?(\d{2}\/\d{2}\/\d{4})/i.exec(text)?.[1] ?? '',
  };
}

export function convertCcamGrid(grid: unknown[][], types: CcamTypes, src: string): CcamConversion {
  const { headerRow, cols } = findColumns(grid);
  const cell = (row: unknown[], i: number | undefined): unknown => (i === undefined ? '' : (row[i] ?? ''));

  interface Entry {
    lib: string;
    tarif: number | null;
    tarif2: number | null;
    sp: string;
    flags: string;
    exo: string;
    grp: string;
    mods: string;
    gc: string;
    notes: string;
  }
  const out = new Map<string, Entry>();
  let sp = '';
  let last: Entry | null = null;

  for (const row of grid.slice(headerRow + 1)) {
    const raw = String(cell(row, cols.code)).trim();
    const code = raw.toUpperCase().replace(/\s/g, '');
    const text = String(cell(row, cols.lib)).trim();

    if (/^\d{2}(\.\d{2}){1,4}$/.test(raw)) {
      sp = raw; // nouvelle rubrique
      last = null;
      continue;
    }
    if (/^\d{1,2}$/.test(raw)) {
      last = null; // nouveau chapitre : son texte d'introduction n'appartient à aucun acte
      continue;
    }
    if (!/^[A-Z]{4}\d{3}$/.test(code)) {
      // Lignes rattachées à l'acte précédent : modificateurs, gestes complémentaires, notes.
      if (last) {
        if (raw.startsWith('[')) last.mods = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (text.startsWith('(')) last.gc = (text.match(/[A-Z]{4}\d{3}/g) ?? []).join(' ');
        else if (/^(facturation|codage|indication|prise en charge)/i.test(text)) {
          const note = text.replace(/\r?\n/g, ' ').trim();
          last.notes = ((last.notes ? `${last.notes} | ` : '') + note).slice(0, 500);
        }
      }
      continue;
    }

    const act = String(cell(row, cols.act) || '1').trim();
    const ph = String(cell(row, cols.ph) || '0').trim();
    const t = num(cell(row, cols.tarif));
    const t2 = num(cell(row, cols.tarif2));
    const e: Entry = out.get(code) ?? {
      lib: '',
      tarif: null,
      tarif2: null,
      sp: '',
      flags: '',
      exo: '',
      grp: '',
      mods: '',
      gc: '',
      notes: '',
    };
    if (!e.lib && text) e.lib = text;
    // Tarif de référence : activité 1, phase 0 (ou la première valeur trouvée).
    if (
      (act === '1' || act === '' || e.tarif === null) &&
      t !== null &&
      (e.tarif === null || (act === '1' && ['0', '1', ''].includes(ph)))
    ) {
      e.tarif = t;
      e.tarif2 = t2;
    }
    if (String(cell(row, cols.rsc)).trim().toUpperCase() === 'RC' && !e.flags.includes('R')) e.flags += 'R';
    if (String(cell(row, cols.ap)).trim().toUpperCase() === 'AP' && !e.flags.includes('A')) e.flags += 'A';
    if (!e.exo) e.exo = String(cell(row, cols.exo)).trim();
    if (!e.grp) e.grp = String(cell(row, cols.grp)).trim();
    e.sp = sp;
    out.set(code, e);
    last = e;
  }

  if (!out.size)
    throw new CcamFormatError('Aucun code CCAM (4 lettres + 3 chiffres) trouvé dans le fichier.');

  let inferredTypes = 0;
  const codes: Record<string, CcamTuple> = {};
  for (const [code, e] of out) {
    let type = types.parCode[code] ?? '';
    if (!(code in types.parCode) && types.parRubrique[e.sp]) {
      type = types.parRubrique[e.sp]!;
      inferredTypes++;
    }
    codes[code] = [
      e.lib,
      e.tarif,
      e.tarif2 !== null && e.tarif2 !== e.tarif ? e.tarif2 : null,
      e.sp,
      e.flags,
      e.exo,
      e.grp,
      e.mods,
      e.gc,
      e.notes,
      type,
    ];
  }
  return { data: { ...readTitle(grid, headerRow), src, codes }, inferredTypes };
}
