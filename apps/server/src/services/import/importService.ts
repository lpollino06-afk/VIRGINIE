/**
 * Import d'un export : lecture, correspondance des colonnes, normalisation, statistiques.
 *
 * RGPD : le contenu du fichier reste EN MÉMOIRE (les derniers imports de la session) ;
 * seule l'empreinte et des compteurs sont enregistrés en base (table `imports`).
 * Chaque centre a son propre service (import courant et imports récents séparés).
 */
import { randomUUID } from 'node:crypto';
import {
  FIELDS,
  PROFILE_LABELS,
  detectProfile,
  mapColumns,
  missingRequired,
  unmappedHeaders,
  type ExtractSlot,
  type FieldKey,
  type ImportSummary,
} from '@cfs/shared';
import { FIELD_RULES, normalizeRows, type Acte } from '@cfs/engine';
import type { Database } from '../../db/database.js';
import { getOverrides, practitionerSpecialties } from '../mappings.js';
import { readExport, type ParsedExport } from './read.js';

interface StoredImport {
  id: string;
  fileName: string;
  importedAt: string;
  previouslyImportedAt: string | null;
  durationMs: number;
  parsed: ParsedExport;
  /** Identifiant de la ligne `imports` en base. */
  dbImportId: number;
  /** Créneau de l'extract : mi-journée, fin de journée, ou aucun (import ponctuel). */
  slot: ExtractSlot | null;
}

/** Ce dont le contrôle a besoin pour un import. */
export interface ControlInputData {
  importId: string;
  dbImportId: number;
  fileName: string;
  slot: ExtractSlot | null;
  actes: Acte[];
  columns: Set<FieldKey>;
}

const MAX_KEPT = 5;

export class ImportService {
  private readonly store = new Map<string, StoredImport>();
  private currentId: string | null = null;

  constructor(
    private readonly db: Database,
    readonly centreId: number,
  ) {}

  /** Lit le fichier, l'enregistre (empreinte) et le garde en mémoire comme import courant. */
  importFile(buf: Buffer, fileName: string, slot: ExtractSlot | null = null): ImportSummary {
    const t0 = performance.now();
    const parsed = readExport(buf, fileName);
    const durationMs = Math.round(performance.now() - t0);

    const previous = this.db
      .prepare('SELECT imported_at FROM imports WHERE centre_id = ? AND sha256 = ? ORDER BY id DESC LIMIT 1')
      .get(this.centreId, parsed.sha256) as { imported_at: string } | undefined;

    const stored: StoredImport = {
      id: randomUUID(),
      fileName,
      importedAt: new Date().toISOString(),
      previouslyImportedAt: previous ? `${previous.imported_at.replace(' ', 'T')}Z` : null,
      durationMs,
      parsed,
      dbImportId: 0,
      slot,
    };
    const summary = this.summarize(stored);

    const res = this.db
      .prepare(
        `INSERT INTO imports (centre_id, slot, file_name, sha256, row_count, period_start, period_end, in_history)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        this.centreId,
        slot,
        fileName,
        parsed.sha256,
        parsed.rows.length,
        summary.stats.periodStart,
        summary.stats.periodEnd,
      );
    stored.dbImportId = Number(res.lastInsertRowid);

    this.store.set(stored.id, stored);
    this.currentId = stored.id;
    while (this.store.size > MAX_KEPT) this.store.delete(this.store.keys().next().value!);
    return summary;
  }

  current(): ImportSummary | null {
    const s = this.currentId ? this.store.get(this.currentId) : undefined;
    return s ? this.summarize(s) : null;
  }

  get(id: string): ImportSummary | null {
    const s = this.store.get(id);
    return s ? this.summarize(s) : null;
  }

  rows(
    id: string,
    offset: number,
    limit: number,
  ): { total: number; headers: string[]; rows: string[][] } | null {
    const s = this.store.get(id);
    if (!s) return null;
    const { headers, rows } = s.parsed;
    return {
      total: rows.length,
      headers,
      rows: rows.slice(offset, offset + limit).map((r) => headers.map((h) => r[h] ?? '')),
    };
  }

  /** Actes normalisés et colonnes présentes : l'entrée du moteur pour cet import. */
  controlInput(id?: string): ControlInputData | null {
    const s = this.store.get(id ?? this.currentId ?? '');
    if (!s) return null;
    const opts = this.normalizeOptions(s.parsed.headers);
    return {
      importId: s.id,
      dbImportId: s.dbImportId,
      fileName: s.fileName,
      slot: s.slot,
      actes: normalizeRows(s.parsed.rows, opts),
      columns: new Set(Object.keys(opts.mapping) as FieldKey[]),
    };
  }

  /** Lecture d'un fichier hors import courant (import en lot dans l'historique). */
  static readForHistory(
    buf: Buffer,
    fileName: string,
    db: Database,
    centreId: number,
  ): { actes: Acte[]; sha256: string; rows: number } {
    const parsed = readExport(buf, fileName);
    const mapping = mapColumns(parsed.headers, getOverrides(db, detectProfile(parsed.headers)));
    return {
      actes: normalizeRows(parsed.rows, { mapping, specialties: practitionerSpecialties(db, centreId) }),
      sha256: parsed.sha256,
      rows: parsed.rows.length,
    };
  }

  private normalizeOptions(headers: string[]) {
    const profile = detectProfile(headers);
    return {
      mapping: mapColumns(headers, getOverrides(this.db, profile)),
      specialties: practitionerSpecialties(this.db, this.centreId),
    };
  }

  /** Résumé recalculé à chaque appel : il tient compte des corrections de colonnes en cours. */
  private summarize(s: StoredImport): ImportSummary {
    const { headers, rows } = s.parsed;
    const profile = detectProfile(headers);
    const overrides = getOverrides(this.db, profile);
    const mapping = mapColumns(headers, overrides);
    const actes = normalizeRows(rows, {
      mapping,
      specialties: practitionerSpecialties(this.db, this.centreId),
    });

    const distinct = (f: (a: Acte) => string): number => new Set(actes.map(f).filter(Boolean)).size;
    const dates = actes
      .map((a) => a.D)
      .filter((d): d is string => !!d)
      .sort();

    return {
      id: s.id,
      fileName: s.fileName,
      slot: s.slot,
      sha256: s.parsed.sha256,
      format: s.parsed.format,
      formatDetail: s.parsed.formatDetail,
      importedAt: s.importedAt,
      previouslyImportedAt: s.previouslyImportedAt,
      durationMs: s.durationMs,
      rowCount: rows.length,
      headers,
      profile,
      profileLabel: PROFILE_LABELS[profile] ?? profile,
      fields: FIELDS.map(([key, label, , required]) => ({
        key,
        label,
        required,
        header: mapping[key] ?? null,
        manual: key in overrides,
        rules: [...(FIELD_RULES[key] ?? [])],
      })),
      missingRequired: missingRequired(mapping),
      unmappedHeaders: unmappedHeaders(headers, mapping),
      stats: {
        patients: distinct((a) => a.patient),
        invoices: distinct((a) => a.numFact),
        practitioners: distinct((a) => a.praticien),
        avoirs: actes.filter((a) => a.avoir).length,
        ccam: actes.filter((a) => a.nomenc === 'CCAM').length,
        ngap: actes.filter((a) => a.nomenc === 'NGAP').length,
        periodStart: dates[0] ?? null,
        periodEnd: dates.at(-1) ?? null,
        invalidDates: mapping.date ? actes.filter((a) => !a.D).length : 0,
      },
    };
  }
}
