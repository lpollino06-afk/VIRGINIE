/**
 * Ouverture de la base SQLite (`node:sqlite`, intégré à Node : aucun module natif à compiler)
 * et application des migrations, avec sauvegarde préalable.
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS, type Migration } from './migrations.js';
import { backupDatabase } from '../services/backup.js';
import type { Logger } from '../services/logger.js';

export type Database = DatabaseSync;

export function openDatabase(file: string): Database {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);
  return db;
}

/** Exécute `fn` dans une transaction (annulée si une exception est levée). */
export function transaction<T>(db: Database, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function currentSchemaVersion(db: Database): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const row = db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number | null };
  return row.v ?? 0;
}

export interface MigrationReport {
  from: number;
  to: number;
  applied: string[];
  backupFile: string | null;
}

/**
 * Applique les migrations manquantes. Si la base contenait déjà des données,
 * une copie de sauvegarde est faite AVANT toute modification.
 */
export function migrate(
  db: Database,
  opts: { backupsDir: string; logger?: Logger; migrations?: Migration[] },
): MigrationReport {
  const migrations = opts.migrations ?? MIGRATIONS;
  const from = currentSchemaVersion(db);
  const pending = migrations.filter((m) => m.version > from).sort((a, b) => a.version - b.version);
  let backupFile: string | null = null;

  if (pending.length && from > 0) {
    backupFile = backupDatabase(db, opts.backupsDir, `avant-migration-v${from}`);
    opts.logger?.info(`Sauvegarde avant migration : ${backupFile}`);
  }

  for (const m of pending) {
    transaction(db, () => {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(m.version, m.name);
    });
    opts.logger?.info(`Migration ${m.version} appliquée (${m.name})`);
  }

  return { from, to: pending.at(-1)?.version ?? from, applied: pending.map((m) => m.name), backupFile };
}

/** Vrai si le fichier de base existe déjà (premier lancement sinon). */
export const databaseExists = (file: string): boolean => existsSync(file);
