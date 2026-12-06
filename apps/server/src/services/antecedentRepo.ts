/**
 * Antécédents des patients d'UN centre (table antecedents) : import d'un fichier (les lignes
 * s'ajoutent, les doublons sont ignorés), nouvelle lecture avec d'autres colonnes, lecture pour
 * le moteur, statistiques, retrait d'un import, vidage.
 *
 * Le contenu du dernier fichier reste en mémoire (pas en base) pour pouvoir corriger ses colonnes.
 */
import { antecedentKey, normalizeAntecedent, type Antecedent, type RawRow } from '@cfs/engine';
import {
  ANTECEDENT_FIELD_KEYS,
  ANTECEDENT_FIELDS,
  ANTECEDENT_PROFILE,
  antecedentMissing,
  mapAntecedentColumns,
  type AntecedentImportResult,
  type AntecedentOverrides,
  type AntecedentsView,
  type PatientAntecedentView,
} from '@cfs/shared';
import { transaction, type Database } from '../db/database.js';
import { readExport } from './import/read.js';
import { getOverrides } from './mappings.js';

interface EntryRow {
  patient: string;
  entry_date: string | null;
  kind: string;
  label: string;
  teeth: string;
  code: string;
}

const toAntecedent = (r: EntryRow): Antecedent => ({
  patient: r.patient,
  date: r.entry_date,
  type: r.kind,
  label: r.label,
  teeth: r.teeth ? r.teeth.split(',') : [],
  code: r.code,
});

const CHUNK = 500;

export class AntecedentRepo {
  private last: { importId: number; fileName: string; headers: string[]; rows: RawRow[] } | null = null;

  constructor(
    private readonly db: Database,
    readonly centreId: number,
  ) {}

  private overrides(): AntecedentOverrides {
    return getOverrides(this.db, ANTECEDENT_PROFILE, ANTECEDENT_FIELD_KEYS) as AntecedentOverrides;
  }

  /** Lit le fichier (CSV, TXT, XLSX, XLS) et ajoute ses antécédents. Lève ImportError si illisible. */
  importFile(buf: Buffer, fileName: string): AntecedentImportResult {
    const parsed = readExport(buf, fileName);
    const res = this.db
      .prepare('INSERT INTO antecedent_imports (centre_id, file_name, sha256, row_count) VALUES (?, ?, ?, ?)')
      .run(this.centreId, fileName, parsed.sha256, parsed.rows.length);
    const importId = Number(res.lastInsertRowid);
    this.last = { importId, fileName, headers: parsed.headers, rows: parsed.rows };
    return this.store(importId, fileName, parsed.headers, parsed.rows);
  }

  /** Relit le dernier fichier avec les colonnes enregistrées (null s'il n'est plus en mémoire). */
  reapplyLast(): AntecedentImportResult | null {
    const l = this.last;
    if (!l) return null;
    this.db
      .prepare('DELETE FROM antecedents WHERE centre_id = ? AND import_id = ?')
      .run(this.centreId, l.importId);
    return this.store(l.importId, l.fileName, l.headers, l.rows);
  }

  private store(
    importId: number,
    fileName: string,
    headers: string[],
    rows: RawRow[],
  ): AntecedentImportResult {
    const mapping = mapAntecedentColumns(headers, this.overrides());
    const missing = antecedentMissing(mapping);
    let added = 0;
    let invalid = 0;
    if (!missing.length) {
      const insert = this.db.prepare(
        `INSERT OR IGNORE INTO antecedents (centre_id, entry_key, patient, entry_date, kind, label, teeth, code, import_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      transaction(this.db, () => {
        for (const raw of rows) {
          const a = normalizeAntecedent(raw, mapping);
          if (!a) {
            invalid++;
            continue;
          }
          const r = insert.run(
            this.centreId,
            antecedentKey(a),
            a.patient,
            a.date,
            a.type,
            a.label,
            a.teeth.join(','),
            a.code,
            importId,
          );
          added += Number(r.changes);
        }
      });
    } else invalid = rows.length;
    this.db.prepare('UPDATE antecedent_imports SET added = ? WHERE id = ?').run(added, importId);
    return {
      importId,
      fileName,
      rows: rows.length,
      added,
      duplicates: rows.length - added - invalid,
      invalid,
      missing,
    };
  }

  /** Antécédents des patients donnés (pour le contrôle). */
  forPatients(patients: readonly string[]): Antecedent[] {
    const out: Antecedent[] = [];
    for (let i = 0; i < patients.length; i += CHUNK) {
      const part = patients.slice(i, i + CHUNK);
      const rows = this.db
        .prepare(
          `SELECT patient, entry_date, kind, label, teeth, code FROM antecedents
           WHERE centre_id = ? AND patient IN (${part.map(() => '?').join(',')})`,
        )
        .all(this.centreId, ...part) as unknown as EntryRow[];
      for (const r of rows) out.push(toAntecedent(r));
    }
    return out;
  }

  forPatient(patient: string): PatientAntecedentView[] {
    const rows = this.db
      .prepare(
        `SELECT patient, entry_date, kind, label, teeth, code FROM antecedents
         WHERE centre_id = ? AND patient = ? ORDER BY entry_date DESC, id DESC`,
      )
      .all(this.centreId, patient) as unknown as EntryRow[];
    return rows.map((r) => ({
      date: r.entry_date,
      type: r.kind,
      label: r.label,
      teeth: r.teeth,
      code: r.code,
    }));
  }

  view(): AntecedentsView {
    const counts = this.db
      .prepare('SELECT COUNT(*) AS n, COUNT(DISTINCT patient) AS p FROM antecedents WHERE centre_id = ?')
      .get(this.centreId) as { n: number; p: number };
    const imports = this.db
      .prepare(
        `SELECT id, file_name AS fileName, imported_at AS importedAt, row_count AS rows, added
         FROM antecedent_imports WHERE centre_id = ? ORDER BY id DESC LIMIT 50`,
      )
      .all(this.centreId) as unknown as AntecedentsView['imports'];
    let lastFile: AntecedentsView['lastFile'] = null;
    if (this.last) {
      const overrides = this.overrides();
      const mapping = mapAntecedentColumns(this.last.headers, overrides);
      lastFile = {
        importId: this.last.importId,
        fileName: this.last.fileName,
        headers: this.last.headers,
        fields: ANTECEDENT_FIELDS.map(([key, label, , required]) => ({
          key,
          label,
          required,
          header: mapping[key] ?? null,
          manual: key in overrides,
        })),
      };
    }
    return {
      entries: counts.n,
      patients: counts.p,
      imports: imports.map((i) => ({ ...i, importedAt: `${String(i.importedAt).replace(' ', 'T')}Z` })),
      lastFile,
    };
  }

  /** Retire les antécédents apportés par un import (ceux déjà connus avant restent). */
  removeImport(id: number): number {
    return transaction(this.db, () => {
      const r = this.db
        .prepare('DELETE FROM antecedents WHERE centre_id = ? AND import_id = ?')
        .run(this.centreId, id);
      this.db.prepare('DELETE FROM antecedent_imports WHERE centre_id = ? AND id = ?').run(this.centreId, id);
      if (this.last?.importId === id) this.last = null;
      return Number(r.changes);
    });
  }

  clear(): number {
    return transaction(this.db, () => {
      const r = this.db.prepare('DELETE FROM antecedents WHERE centre_id = ?').run(this.centreId);
      this.db.prepare('DELETE FROM antecedent_imports WHERE centre_id = ?').run(this.centreId);
      this.last = null;
      return Number(r.changes);
    });
  }
}
