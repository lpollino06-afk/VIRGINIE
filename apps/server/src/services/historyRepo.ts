/**
 * Historique patient en base (table history_acts) : alimentation, lecture pour le moteur,
 * statistiques, retrait d'un import, sauvegarde / restauration au format du legacy, purge.
 */
import {
  fromLegacyRecord,
  orderHistory,
  toLegacyRecord,
  type HistAct,
  type HistoryOp,
  type LegacyHistRecord,
} from '@cfs/engine';
import type { HistoryImportView, HistoryStatsView, PatientTimelineView } from '@cfs/shared';
import { transaction, type Database } from '../db/database.js';

interface ActRow {
  act_key: string;
  patient: string;
  act_date: string;
  code: string;
  teeth: string;
  invoice: string;
  coef: number | null;
  practitioner: string;
  specialty: string;
  amount: number | null;
  nir: string;
  birth_date: string | null;
  semester: string;
  source: string;
}

const toAct = (r: ActRow): HistAct => ({
  id: r.act_key,
  patient: r.patient,
  date: r.act_date,
  code: r.code,
  teeth: r.teeth,
  invoice: r.invoice,
  coef: r.coef,
  practitioner: r.practitioner,
  specialty: r.specialty,
  amount: r.amount,
  nir: r.nir,
  birth: r.birth_date,
  semester: r.semester,
  source: r.source,
});

const COLS =
  'act_key, patient, act_date, code, teeth, invoice, coef, practitioner, specialty, amount, nir, birth_date, semester, source';

/** Historique d'UN centre : toutes les requêtes sont filtrées sur `centre_id`. */
export class HistoryRepo {
  constructor(
    private readonly db: Database,
    readonly centreId: number,
  ) {}

  count(): number {
    return (
      this.db.prepare('SELECT COUNT(*) AS n FROM history_acts WHERE centre_id = ?').get(this.centreId) as {
        n: number;
      }
    ).n;
  }

  /** Applique les opérations DANS L'ORDRE (ajouts, retraits par avoir). Renvoie le nombre d'actes ajoutés. */
  apply(ops: readonly HistoryOp[], importId: number | null): { added: number; total: number } {
    const before = this.count();
    const upsert = this.db.prepare(
      `INSERT INTO history_acts (${COLS}, import_id, centre_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (centre_id, act_key) DO UPDATE SET patient = excluded.patient, act_date = excluded.act_date, code = excluded.code,
         teeth = excluded.teeth, invoice = excluded.invoice, coef = excluded.coef, practitioner = excluded.practitioner,
         specialty = excluded.specialty, amount = excluded.amount, nir = excluded.nir, birth_date = excluded.birth_date,
         semester = excluded.semester, source = excluded.source, import_id = excluded.import_id, added_at = datetime('now')`,
    );
    const remove = this.db.prepare(
      'DELETE FROM history_acts WHERE centre_id = ? AND patient = ? AND invoice = ? AND code = ?',
    );
    transaction(this.db, () => {
      for (const op of ops) {
        if (op.type === 'remove') remove.run(this.centreId, op.patient, op.invoice, op.code);
        else {
          const a = op.act;
          upsert.run(
            a.id,
            a.patient,
            a.date,
            a.code,
            a.teeth,
            a.invoice,
            a.coef,
            a.practitioner,
            a.specialty,
            a.amount,
            a.nir,
            a.birth,
            a.semester,
            a.source,
            importId,
            this.centreId,
          );
        }
      }
    });
    const total = this.count();
    return { added: Math.max(0, total - before), total };
  }

  /** Actes des patients donnés, dans l'ordre attendu par le moteur. */
  forPatients(patients: readonly string[]): HistAct[] {
    const out: HistAct[] = [];
    const unique = [...new Set(patients)];
    for (let i = 0; i < unique.length; i += 500) {
      const chunk = unique.slice(i, i + 500);
      const rows = this.db
        .prepare(
          `SELECT ${COLS} FROM history_acts WHERE centre_id = ? AND patient IN (${chunk.map(() => '?').join(',')})`,
        )
        .all(this.centreId, ...chunk) as unknown as ActRow[];
      out.push(...rows.map(toAct));
    }
    return orderHistory(out, unique);
  }

  stats(): HistoryStatsView {
    const s = this.db
      .prepare(
        'SELECT COUNT(*) AS acts, COUNT(DISTINCT patient) AS patients, MIN(act_date) AS mn, MAX(act_date) AS mx FROM history_acts WHERE centre_id = ?',
      )
      .get(this.centreId) as { acts: number; patients: number; mn: string | null; mx: string | null };
    const imports = (
      this.db
        .prepare(
          `SELECT i.id, i.file_name, i.imported_at, i.row_count, i.period_start, i.period_end,
                  (SELECT COUNT(*) FROM history_acts h WHERE h.import_id = i.id) AS acts
           FROM imports i WHERE i.centre_id = ? AND i.in_history = 1 ORDER BY i.id DESC`,
        )
        .all(this.centreId) as {
        id: number;
        file_name: string;
        imported_at: string;
        row_count: number;
        period_start: string | null;
        period_end: string | null;
        acts: number;
      }[]
    ).map((r): HistoryImportView => ({
      id: r.id,
      fileName: r.file_name,
      importedAt: `${r.imported_at.replace(' ', 'T')}Z`,
      rowCount: r.row_count,
      acts: r.acts,
      periodStart: r.period_start,
      periodEnd: r.period_end,
    }));
    const restored = (
      this.db
        .prepare('SELECT COUNT(*) AS n FROM history_acts WHERE centre_id = ? AND import_id IS NULL')
        .get(this.centreId) as { n: number }
    ).n;
    return {
      acts: s.acts,
      patients: s.patients,
      periodStart: s.mn,
      periodEnd: s.mx,
      imports,
      restoredActs: restored,
    };
  }

  markImported(importId: number): void {
    this.db
      .prepare('UPDATE imports SET in_history = 1 WHERE id = ? AND centre_id = ?')
      .run(importId, this.centreId);
  }

  removeImport(importId: number): number {
    return transaction(this.db, () => {
      const r = this.db
        .prepare('DELETE FROM history_acts WHERE centre_id = ? AND import_id = ?')
        .run(this.centreId, importId);
      this.db
        .prepare('UPDATE imports SET in_history = 0 WHERE id = ? AND centre_id = ?')
        .run(importId, this.centreId);
      return Number(r.changes);
    });
  }

  clear(): number {
    return transaction(this.db, () => {
      const r = this.db.prepare('DELETE FROM history_acts WHERE centre_id = ?').run(this.centreId);
      this.db.prepare('UPDATE imports SET in_history = 0 WHERE centre_id = ?').run(this.centreId);
      return Number(r.changes);
    });
  }

  purgeOlderThan(years: number, today = new Date()): number {
    const cutoff = `${today.getFullYear() - years}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return Number(
      this.db
        .prepare('DELETE FROM history_acts WHERE centre_id = ? AND act_date < ?')
        .run(this.centreId, cutoff).changes,
    );
  }

  /** Sauvegarde au format du legacy (`app: 'cfs-historique'`), relisible par la v1.6 et par ce logiciel. */
  exportLegacy() {
    const s = this.stats();
    const acts = (
      this.db
        .prepare(`SELECT ${COLS} FROM history_acts WHERE centre_id = ? ORDER BY act_key`)
        .all(this.centreId) as unknown as ActRow[]
    ).map(toAct);
    return {
      app: 'cfs-historique' as const,
      v: 1,
      meta: { n: s.acts, min: s.periodStart, max: s.periodEnd, at: new Date().toISOString() },
      actes: acts.map((a) => toLegacyRecord(a)),
    };
  }

  /** Restauration d'une sauvegarde (v1.6 ou ce logiciel) : ajoute ou remplace les actes. */
  restoreLegacy(records: unknown[]): number {
    const ops: HistoryOp[] = [];
    for (const r of records) {
      const h = r as LegacyHistRecord;
      if (!h || typeof h !== 'object' || !h.id || !h.p || !h.d || !h.c) continue;
      ops.push({ type: 'upsert', act: fromLegacyRecord(h) });
    }
    this.apply(ops, null);
    return ops.length;
  }

  timeline(patient: string): PatientTimelineView {
    const acts = (
      this.db
        .prepare(
          `SELECT ${COLS} FROM history_acts WHERE centre_id = ? AND patient = ? ORDER BY act_date DESC, act_key`,
        )
        .all(this.centreId, patient) as unknown as ActRow[]
    ).map(toAct);
    const withBirth = acts.find((a) => a.birth);
    const withNir = acts.find((a) => a.nir);
    return {
      patient,
      birth: withBirth?.birth ?? null,
      nir: withNir?.nir ?? '',
      acts: acts.map((a) => ({
        date: a.date,
        code: a.code,
        teeth: a.teeth,
        coef: a.coef,
        practitioner: a.practitioner,
        invoice: a.invoice,
        amount: a.amount,
        source: a.source,
      })),
    };
  }

  searchPatients(q: string, limit = 10): { patient: string; acts: number; last: string }[] {
    return this.db
      .prepare(
        `SELECT patient, COUNT(*) AS acts, MAX(act_date) AS last FROM history_acts WHERE centre_id = ? AND patient LIKE ?
         GROUP BY patient ORDER BY patient LIMIT ?`,
      )
      .all(this.centreId, `${q.replace(/[%_]/g, '')}%`, limit) as {
      patient: string;
      acts: number;
      last: string;
    }[];
  }

  practitioners(): string[] {
    return (
      this.db
        .prepare(
          "SELECT DISTINCT practitioner FROM history_acts WHERE centre_id = ? AND practitioner <> '' ORDER BY practitioner",
        )
        .all(this.centreId) as {
        practitioner: string;
      }[]
    ).map((r) => r.practitioner);
  }
}
