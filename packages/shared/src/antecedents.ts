/**
 * Antécédents des patients (dossier patient) : un fichier par centre, importé une première fois
 * sur les 12 derniers mois puis complété par des imports réguliers (les doublons sont ignorés).
 *
 * Le format du fichier n'est pas encore connu (docs/QUESTIONS-METIER.md, Q18) : les colonnes sont
 * reconnues par des alias courants et peuvent être corrigées à la main dans l'écran Antécédents.
 */
import { z } from 'zod';
import { normHeader } from './columns.js';

export const ANTECEDENT_FIELDS = [
  [
    'patient',
    'N° dossier patient',
    'n_dossier_patient,dossier,patient,id_patient,num_dossier,n_dossier,n_patient,num_patient',
    true,
  ],
  [
    'date',
    'Date',
    'date,date_antecedent,date_saisie,date_debut,date_observation,date_acte,date_de_l_antecedent',
    false,
  ],
  ['type', 'Type / catégorie', 'type,type_antecedent,categorie,rubrique,nature,famille', false],
  [
    'libelle',
    'Libellé / description',
    'libelle,antecedent,antecedents,description,intitule,pathologie,observation,commentaire,libelle_acte',
    false,
  ],
  ['dent', 'Dent (ISO 3950)', 'dents,dent,localisation,numero_dent', false],
  ['code', 'Code (acte, CIM-10…)', 'code,code_acte,cim10,cim_10,code_cim', false],
] as const;

export type AntecedentFieldKey = (typeof ANTECEDENT_FIELDS)[number][0];
export const ANTECEDENT_FIELD_KEYS: AntecedentFieldKey[] = ANTECEDENT_FIELDS.map((f) => f[0]);
export type AntecedentMapping = Partial<Record<AntecedentFieldKey, string>>;
export type AntecedentOverrides = Partial<Record<AntecedentFieldKey, string | null>>;

/** Profil de correspondance enregistré pour ce fichier (table column_mappings). */
export const ANTECEDENT_PROFILE = 'antecedents';

/** Même règle de rapprochement que l'export de facturation (premier en-tête dont l'alias correspond). */
export function mapAntecedentColumns(
  headers: readonly string[],
  overrides: AntecedentOverrides = {},
): AntecedentMapping {
  const normalized = headers.map((h) => [h, normHeader(h)] as const);
  const mapping: AntecedentMapping = {};
  for (const [key, , aliases] of ANTECEDENT_FIELDS) {
    const list = aliases.split(',');
    const found = normalized.find(([, n]) => list.includes(n));
    if (found) mapping[key] = found[0];
  }
  for (const [key, header] of Object.entries(overrides) as [AntecedentFieldKey, string | null][]) {
    if (header === null) delete mapping[key];
    else if (headers.includes(header)) mapping[key] = header;
  }
  return mapping;
}

/** Il faut le patient et au moins une information (type, libellé ou code). */
export function antecedentMissing(mapping: AntecedentMapping): string[] {
  const out: string[] = [];
  if (!mapping.patient) out.push('N° dossier patient');
  if (!mapping.type && !mapping.libelle && !mapping.code) out.push('Type, libellé ou code');
  return out;
}

// --- Échanges -------------------------------------------------------------------------------

export interface AntecedentFieldView {
  key: AntecedentFieldKey;
  label: string;
  required: boolean;
  header: string | null;
  manual: boolean;
}

export interface AntecedentImportView {
  id: number;
  fileName: string;
  importedAt: string;
  rows: number;
  added: number;
}

/** Résultat d'un import (ou d'une nouvelle lecture avec d'autres colonnes). */
export interface AntecedentImportResult {
  importId: number;
  fileName: string;
  rows: number;
  /** Lignes nouvelles enregistrées. */
  added: number;
  /** Lignes déjà connues (doublons d'un import précédent ou du même fichier). */
  duplicates: number;
  /** Lignes ignorées faute de n° de dossier ou d'information. */
  invalid: number;
  missing: string[];
}

export interface AntecedentsView {
  entries: number;
  patients: number;
  imports: AntecedentImportView[];
  /** Colonnes du dernier fichier importé pendant cette session (null après un redémarrage). */
  lastFile: { importId: number; fileName: string; headers: string[]; fields: AntecedentFieldView[] } | null;
}

export interface PatientAntecedentView {
  date: string | null;
  type: string;
  label: string;
  teeth: string;
  code: string;
}

export const antecedentImportResultSchema = z.custom<AntecedentImportResult>(
  (v) => typeof v === 'object' && v !== null && 'added' in v,
);
export const antecedentsViewSchema = z.custom<AntecedentsView>(
  (v) => typeof v === 'object' && v !== null && 'entries' in v,
);
export const patientAntecedentsSchema = z.custom<PatientAntecedentView[]>((v) => Array.isArray(v));
export const antecedentOverridesSchema = z.record(z.string(), z.string().nullable());
