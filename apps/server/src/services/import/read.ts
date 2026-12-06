/**
 * Lecture d'un export (CSV, TXT, XLSX, XLS) → en-têtes + lignes brutes textuelles.
 * Les erreurs sont des messages français destinés à l'utilisateur.
 */
import { createHash } from 'node:crypto';
import type { RawRow } from '@cfs/engine';
import { decodeText, ENCODING_LABELS, type TextEncoding } from './decode.js';
import { parseCsv, SEPARATOR_LABELS, type Separator } from './csv.js';
import { parseWorkbook } from './xlsx.js';

export interface ParsedExport {
  format: 'csv' | 'excel';
  /** Détails techniques lisibles : « UTF-8, point-virgule » ou « feuille Export ». */
  formatDetail: string;
  encoding: TextEncoding | null;
  separator: Separator | null;
  headers: string[];
  rows: RawRow[];
  sha256: string;
}

export class ImportError extends Error {}

const ACCEPTED = /\.(csv|txt|xlsx|xls)$/i;

export function readExport(buf: Buffer, fileName: string): ParsedExport {
  if (!ACCEPTED.test(fileName)) {
    throw new ImportError(`« ${fileName} » n’est pas un export CSV ou Excel (.csv, .txt, .xlsx, .xls).`);
  }
  if (!buf.length) throw new ImportError(`Le fichier « ${fileName} » est vide.`);
  const sha256 = createHash('sha256').update(buf).digest('hex');

  let parsed: ParsedExport;
  if (/\.xlsx?$/i.test(fileName)) {
    try {
      const { headers, rows, sheet } = parseWorkbook(buf);
      parsed = {
        format: 'excel',
        formatDetail: `Excel, feuille « ${sheet} »`,
        encoding: null,
        separator: null,
        headers,
        rows,
        sha256,
      };
    } catch (err) {
      throw new ImportError(
        `Le fichier Excel « ${fileName} » ne peut pas être lu (${err instanceof Error ? err.message : 'format inconnu'}). Enregistrez-le à nouveau depuis Excel, ou exportez-le en CSV.`,
      );
    }
  } else {
    const { text, encoding } = decodeText(buf);
    const { headers, rows, separator } = parseCsv(text);
    parsed = {
      format: 'csv',
      formatDetail: `${ENCODING_LABELS[encoding]}, séparateur ${SEPARATOR_LABELS[separator]}`,
      encoding,
      separator,
      headers,
      rows,
      sha256,
    };
  }

  if (!parsed.headers.length)
    throw new ImportError(`Le fichier « ${fileName} » ne contient pas de ligne d’en-tête.`);
  if (!parsed.rows.length)
    throw new ImportError(`Le fichier « ${fileName} » ne contient aucune ligne de données.`);
  return parsed;
}
