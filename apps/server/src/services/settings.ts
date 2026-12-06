/**
 * Lecture / écriture des paramètres (table `settings`, une clé par champ, valeur JSON).
 *
 * Chaque centre a ses paramètres (`centre_id`). Quelques réglages concernent le logiciel entier
 * (arrêt automatique, démarrage avec Windows) : ils sont rangés sous `centre_id = 0`.
 * Le nom du centre vient de la table `centres`. Les valeurs absentes prennent les valeurs par
 * défaut du schéma partagé.
 */
import { settingsSchema, type Settings, type SettingsPatch } from '@cfs/shared';
import { transaction, type Database } from '../db/database.js';

/** Réglages communs à tous les centres. */
export const GLOBAL_KEYS: readonly (keyof Settings)[] = ['autoStopHours', 'startWithWindows'];
export const GLOBAL_CENTRE = 0;

const scopeOf = (key: string, centreId: number): number =>
  (GLOBAL_KEYS as readonly string[]).includes(key) ? GLOBAL_CENTRE : centreId;

export function getSettings(db: Database, centreId: number): Settings {
  const rows = db
    .prepare('SELECT centre_id, key, value FROM settings WHERE centre_id IN (?, ?)')
    .all(centreId, GLOBAL_CENTRE) as { centre_id: number; key: string; value: string }[];
  const raw: Record<string, unknown> = {};
  for (const { centre_id, key, value } of rows) {
    if (centre_id !== scopeOf(key, centreId)) continue;
    try {
      raw[key] = JSON.parse(value);
    } catch {
      // valeur illisible : ignorée, la valeur par défaut s'applique
    }
  }
  const centre = db.prepare('SELECT name FROM centres WHERE id = ?').get(centreId) as
    { name: string } | undefined;
  raw.centreName = centre?.name ?? '';
  // Les clés inconnues sont ignorées ; une valeur invalide revient à sa valeur par défaut.
  const parsed = settingsSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const defaults = settingsSchema.parse({});
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const one = settingsSchema.shape[k].safeParse(raw[k]);
    if (one.success) (defaults as Record<string, unknown>)[k] = one.data;
  }
  return defaults;
}

/** Réglages du logiciel seuls (arrêt automatique, démarrage avec Windows). */
export function getGlobalSettings(db: Database): Pick<Settings, 'autoStopHours' | 'startWithWindows'> {
  const s = getSettings(db, GLOBAL_CENTRE);
  return { autoStopHours: s.autoStopHours, startWithWindows: s.startWithWindows };
}

export function updateSettings(db: Database, centreId: number, patch: SettingsPatch): Settings {
  const upsert = db.prepare(
    `INSERT INTO settings (centre_id, key, value, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT (centre_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  transaction(db, () => {
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (key === 'centreName') {
        const name = String(value).trim();
        if (name) db.prepare('UPDATE centres SET name = ? WHERE id = ?').run(name, centreId);
        continue;
      }
      upsert.run(scopeOf(key, centreId), key, JSON.stringify(value));
    }
  });
  return getSettings(db, centreId);
}

/** Valeur technique propre à un centre (ex. date du dernier export surveillé). */
export function getRaw(db: Database, centreId: number, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE centre_id = ? AND key = ?').get(centreId, key) as
    { value: string } | undefined;
  return row?.value ?? null;
}

export function setRaw(db: Database, centreId: number, key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (centre_id, key, value, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT (centre_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(centreId, key, value);
}
