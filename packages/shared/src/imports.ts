/**
 * Schémas des échanges liés à l'import d'un export et aux référentiels.
 */
import { z } from 'zod';

/** Un champ normalisé et la colonne du fichier qui l'alimente. */
export const importFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  required: z.boolean(),
  header: z.string().nullable(),
  /** Vrai si la colonne a été choisie manuellement (profil). */
  manual: z.boolean(),
  /** Règles qui ont besoin de cette colonne (affichées quand elle manque). */
  rules: z.array(z.string()),
});
export type ImportField = z.infer<typeof importFieldSchema>;

/** Créneau d'un extract quotidien : mi-journée ou fin de journée. */
export const extractSlotSchema = z.enum(['midi', 'soir']);
export type ExtractSlot = z.infer<typeof extractSlotSchema>;
export const SLOT_LABELS: Record<ExtractSlot, string> = { midi: 'Mi-journée', soir: 'Fin de journée' };

export const importSummarySchema = z.object({
  id: z.string(),
  fileName: z.string(),
  /** Créneau de l'extract (null pour un import ponctuel). */
  slot: extractSlotSchema.nullable(),
  sha256: z.string(),
  format: z.enum(['csv', 'excel']),
  formatDetail: z.string(),
  importedAt: z.string(),
  /** Date d'un import précédent du même fichier (même empreinte), sinon null. */
  previouslyImportedAt: z.string().nullable(),
  durationMs: z.number(),
  rowCount: z.number(),
  headers: z.array(z.string()),
  profile: z.string(),
  profileLabel: z.string(),
  fields: z.array(importFieldSchema),
  missingRequired: z.array(z.string()),
  unmappedHeaders: z.array(z.string()),
  stats: z.object({
    patients: z.number(),
    invoices: z.number(),
    practitioners: z.number(),
    avoirs: z.number(),
    ccam: z.number(),
    ngap: z.number(),
    periodStart: z.string().nullable(),
    periodEnd: z.string().nullable(),
    invalidDates: z.number(),
  }),
});
export type ImportSummary = z.infer<typeof importSummarySchema>;

export const importRowsSchema = z.object({
  total: z.number(),
  offset: z.number(),
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});
export type ImportRows = z.infer<typeof importRowsSchema>;

export const mappingOverridesSchema = z.record(z.string(), z.string().nullable());

export const mappingProfileSchema = z.object({
  profile: z.string(),
  overrides: mappingOverridesSchema,
});
export type MappingProfile = z.infer<typeof mappingProfileSchema>;

// --- Référentiels ---------------------------------------------------------------------------

export const refVersionSchema = z.object({
  name: z.string(),
  label: z.string(),
  version: z.string(),
  effectiveDate: z.string().nullable(),
  source: z.string(),
  loadedAt: z.string(),
  count: z.number(),
});
export type RefVersion = z.infer<typeof refVersionSchema>;

export const ccamCodeSchema = z.object({
  code: z.string(),
  label: z.string(),
  tariff: z.number().nullable(),
  tariff2: z.number().nullable(),
  subparagraph: z.string(),
  priorAgreement: z.boolean(),
  conditional: z.boolean(),
  modifiers: z.string(),
  gestures: z.string(),
  notes: z.string(),
  actType: z.string(),
  grp: z.string(),
});
export type CcamCode = z.infer<typeof ccamCodeSchema>;

export const ngapCodeSchema = z.object({
  letter: z.string(),
  altLetter: z.string(),
  coef: z.number().nullable(),
  priorAgreement: z.boolean(),
  label: z.string(),
  section: z.string(),
});
export type NgapCode = z.infer<typeof ngapCodeSchema>;

export const searchResultSchema = <T extends z.ZodType>(item: T) =>
  z.object({ total: z.number(), items: z.array(item) });

export const tariffRowSchema = z.object({
  code: z.string(),
  current: z.number().nullable(),
  currentSince: z.string().nullable(),
  history: z.array(
    z.object({
      effectiveDate: z.string(),
      value: z.number(),
      origin: z.enum(['seed', 'user']),
      source: z.string(),
    }),
  ),
});
export type TariffRow = z.infer<typeof tariffRowSchema>;

export const tariffInputSchema = z.object({
  code: z.string().trim().min(1).max(10),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date attendue au format AAAA-MM-JJ'),
  value: z.number().positive().max(100_000),
  source: z.string().trim().max(300).default(''),
});
export type TariffInput = z.infer<typeof tariffInputSchema>;

export const hlfRowSchema = z.object({
  code: z.string(),
  label: z.string(),
  basket: z.string(),
  ceiling: z.number(),
  effectiveDate: z.string(),
});
export const c2sRowSchema = z.object({
  code: z.string(),
  label: z.string(),
  codification: z.string(),
  responsibilityTariff: z.number(),
  maxTariff: z.number(),
  effectiveDate: z.string(),
});
export const c2sOdfRowSchema = z.object({
  coef: z.number(),
  label: z.string(),
  responsibilityTariff: z.number(),
  maxTariff: z.number(),
  effectiveDate: z.string(),
});

export const ccamImportResultSchema = z.object({
  version: z.string(),
  effectiveDate: z.string().nullable(),
  count: z.number(),
  tariffed: z.number(),
  priorAgreement: z.number(),
  conditional: z.number(),
  inferredTypes: z.number(),
});
export type CcamImportResult = z.infer<typeof ccamImportResultSchema>;
