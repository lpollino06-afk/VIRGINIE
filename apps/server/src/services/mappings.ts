/**
 * Profils de correspondance des colonnes (table `column_mappings`) :
 * corrections manuelles enregistrées par profil (Veasy, autre logiciel…).
 */
import { FIELD_KEYS, type FieldKey, type MappingOverrides } from '@cfs/shared';
import type { Database } from '../db/database.js';

/**
 * Corrections enregistrées d'un profil. `keys` : champs admis (ceux de l'export de facturation
 * par défaut ; ceux du fichier d'antécédents pour son profil).
 */
export function getOverrides(
  db: Database,
  profile: string,
  keys: readonly string[] = FIELD_KEYS,
): MappingOverrides {
  const row = db.prepare('SELECT mapping FROM column_mappings WHERE profile = ?').get(profile) as
    { mapping: string } | undefined;
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.mapping) as Record<string, string | null>;
    const out: MappingOverrides = {};
    for (const [k, v] of Object.entries(parsed)) if (keys.includes(k)) out[k as FieldKey] = v;
    return out;
  } catch {
    return {};
  }
}

export function saveOverrides(
  db: Database,
  profile: string,
  overrides: Record<string, string | null>,
  keys: readonly string[] = FIELD_KEYS,
): MappingOverrides {
  const clean: MappingOverrides = {};
  for (const [k, v] of Object.entries(overrides)) if (keys.includes(k)) clean[k as FieldKey] = v;
  db.prepare(
    `INSERT INTO column_mappings (profile, mapping, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT (profile) DO UPDATE SET mapping = excluded.mapping, updated_at = excluded.updated_at`,
  ).run(profile, JSON.stringify(clean));
  return clean;
}

/** Spécialités connues des praticiens d'un centre (table `practitioners`), pour la normalisation. */
export function practitionerSpecialties(db: Database, centreId: number): Record<string, string> {
  const rows = db
    .prepare(
      "SELECT name, specialty FROM practitioners WHERE centre_id = ? AND specialty IS NOT NULL AND specialty <> ''",
    )
    .all(centreId) as {
    name: string;
    specialty: string;
  }[];
  return Object.fromEntries(rows.map((r) => [r.name, r.specialty]));
}
