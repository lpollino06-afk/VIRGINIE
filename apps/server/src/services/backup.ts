/**
 * Sauvegardes de la base dans `sauvegardes/` :
 * - quotidienne (une par jour au démarrage), conservée 30 jours ;
 * - avant chaque migration de schéma (les 10 dernières sont conservées).
 *
 * `VACUUM INTO` produit une copie cohérente et compacte, même base ouverte.
 */
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const DAILY_PREFIX = 'cfs-';
const DAILY_KEEP_DAYS = 30;
const MIGRATION_KEEP = 10;

const stamp = (d = new Date()): string => d.toISOString().slice(0, 19).replace(/[:T]/g, '-');

/** Copie la base vers `sauvegardes/<prefixe>-<horodatage>.sqlite` et renvoie le chemin. */
export function backupDatabase(db: DatabaseSync, backupsDir: string, prefix: string): string {
  const file = join(backupsDir, `${prefix}-${stamp()}.sqlite`);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  pruneByPrefix(backupsDir, prefix.replace(/v\d+$/, ''), MIGRATION_KEEP);
  return file;
}

/** Sauvegarde du jour si elle n'existe pas encore ; supprime celles de plus de 30 jours. */
export function dailyBackup(db: DatabaseSync, backupsDir: string, today = new Date()): string | null {
  const day = today.toISOString().slice(0, 10);
  const file = join(backupsDir, `${DAILY_PREFIX}${day}.sqlite`);
  let created: string | null = null;
  if (!existsSync(file)) {
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    created = file;
  }
  const limit = new Date(today.getTime() - DAILY_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  for (const f of readdirSync(backupsDir)) {
    const m = /^cfs-(\d{4}-\d{2}-\d{2})\.sqlite$/.exec(f);
    if (m && m[1]! < limit) rmSync(join(backupsDir, f), { force: true });
  }
  return created;
}

function pruneByPrefix(dir: string, prefix: string, keep: number): void {
  const files = readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.sqlite'))
    .sort()
    .reverse();
  for (const f of files.slice(keep)) rmSync(join(dir, f), { force: true });
}
