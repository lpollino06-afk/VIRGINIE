/**
 * Centres suivis : liste, création, renommage, suppression, et services propres à chaque centre
 * (import courant, historique, contrôle). Chaque centre a ses données : historique patients,
 * paramètres, praticiens, réglage des règles, suivi des points.
 *
 * Écran d'accueil : pour chaque centre, état des extracts du jour (mi-journée, fin de journée).
 */
import type { CentreView, DashboardView, ExtractSlot, SlotStatusView } from '@cfs/shared';
import type { AppPaths } from '../config.js';
import { transaction, type Database } from '../db/database.js';
import { backupDatabase } from './backup.js';
import { ControlService } from './controlService.js';
import type { RefsProvider } from './engineRefs.js';
import { AntecedentRepo } from './antecedentRepo.js';
import { HistoryRepo } from './historyRepo.js';
import { ImportService } from './import/importService.js';
import type { Logger } from './logger.js';

/** Services d'un centre. */
export interface CentreScope {
  id: number;
  imports: ImportService;
  history: HistoryRepo;
  antecedents: AntecedentRepo;
  controls: ControlService;
}

export class CentreNotFoundError extends Error {
  constructor() {
    super('Centre introuvable : il a peut-être été supprimé. Rechargez la page.');
  }
}

/** Date locale du poste au format AAAA-MM-JJ. */
export const localDate = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export class CentreRegistry {
  private readonly scopes = new Map<number, CentreScope>();

  constructor(private readonly deps: { db: Database; refs: RefsProvider; logger: Logger; paths: AppPaths }) {}

  list(): CentreView[] {
    return this.deps.db
      .prepare('SELECT id, name FROM centres ORDER BY position, id')
      .all() as unknown as CentreView[];
  }

  exists(id: number): boolean {
    return !!this.deps.db.prepare('SELECT 1 FROM centres WHERE id = ?').get(id);
  }

  /** Centre par défaut quand la requête n'en précise pas : le premier de la liste. */
  defaultId(): number {
    const first = this.list()[0];
    if (first) return first.id;
    // Il reste toujours au moins un centre : on en recrée un si la table est vide.
    return this.create('Mon centre').id;
  }

  /** Services du centre (créés à la première utilisation). */
  scope(id: number): CentreScope {
    let s = this.scopes.get(id);
    if (s) return s;
    if (!this.exists(id)) throw new CentreNotFoundError();
    const { db, refs, logger, paths } = this.deps;
    const imports = new ImportService(db, id);
    const history = new HistoryRepo(db, id);
    const antecedents = new AntecedentRepo(db, id);
    const controls = new ControlService({ db, imports, refs, history, antecedents, logger, paths }, id);
    s = { id, imports, history, antecedents, controls };
    this.scopes.set(id, s);
    return s;
  }

  all(): CentreScope[] {
    return this.list().map((c) => this.scope(c.id));
  }

  create(name: string): CentreView {
    const pos = (
      this.deps.db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM centres').get() as { p: number }
    ).p;
    const r = this.deps.db
      .prepare('INSERT INTO centres (name, position) VALUES (?, ?)')
      .run(name.trim(), pos);
    this.deps.logger.info('Centre ajouté');
    return { id: Number(r.lastInsertRowid), name: name.trim() };
  }

  rename(id: number, name: string): CentreView {
    if (!this.exists(id)) throw new CentreNotFoundError();
    this.deps.db.prepare('UPDATE centres SET name = ? WHERE id = ?').run(name.trim(), id);
    return { id, name: name.trim() };
  }

  /** Supprime un centre ET toutes ses données (sauvegarde de la base juste avant). */
  remove(id: number): void {
    if (!this.exists(id)) throw new CentreNotFoundError();
    if (this.list().length <= 1) throw new Error('Impossible de supprimer le dernier centre.');
    const { db, paths } = this.deps;
    backupDatabase(db, paths.backupsDir, 'avant-suppression-centre');
    transaction(db, () => {
      for (const table of [
        'history_acts',
        'antecedents',
        'antecedent_imports',
        'practitioners',
        'rule_overrides',
        'issue_status',
        'settings',
        'runs',
      ])
        db.prepare(`DELETE FROM ${table} WHERE centre_id = ?`).run(id);
      db.prepare('DELETE FROM imports WHERE centre_id = ?').run(id);
      db.prepare('DELETE FROM centres WHERE id = ?').run(id);
    });
    this.scopes.delete(id);
    this.deps.logger.info('Centre supprimé (sauvegarde faite avant)');
  }

  /** Accueil : dernier contrôle de chaque créneau du jour, pour chaque centre. */
  dashboard(date = localDate()): DashboardView {
    const rows = this.deps.db
      .prepare(
        `SELECT centre_id, slot, created_at, file_name, row_count, blocking_lines, alert_lines
         FROM runs
         WHERE slot IS NOT NULL AND date(created_at, 'localtime') = ?
         ORDER BY id`,
      )
      .all(date) as {
      centre_id: number;
      slot: ExtractSlot;
      created_at: string;
      file_name: string;
      row_count: number;
      blocking_lines: number;
      alert_lines: number;
    }[];
    // Le dernier contrôle d'un créneau l'emporte (un extract refait remplace le précédent).
    const last = new Map<string, SlotStatusView>();
    for (const r of rows) {
      last.set(`${r.centre_id}|${r.slot}`, {
        at: `${r.created_at.replace(' ', 'T')}Z`,
        fileName: r.file_name,
        rows: r.row_count,
        blockingLines: r.blocking_lines,
        alertLines: r.alert_lines,
      });
    }
    return {
      date,
      centres: this.list().map((c) => ({
        id: c.id,
        name: c.name,
        slots: { midi: last.get(`${c.id}|midi`) ?? null, soir: last.get(`${c.id}|soir`) ?? null },
      })),
    };
  }
}
