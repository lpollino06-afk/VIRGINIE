/**
 * Types des échanges du contrôle, de l'historique, des règles et de la vérification d'un acte.
 * Les gros résultats (milliers de points) ne sont pas revalidés champ par champ côté navigateur.
 */
import { z } from 'zod';

export type Severity = 'bloq' | 'alerte' | 'info';
export type IssueStatus = 'vu' | 'corrige' | 'justifie';

export interface ControlIssueView {
  key: string;
  ruleId: string;
  category: string;
  severity: Severity;
  label: string;
  source: string;
  message: string;
  line: number;
  status: IssueStatus | null;
  comment: string;
}

export interface ControlActeView {
  line: number;
  code: string;
  coef: string;
  dent: string;
  modifiers: string;
  amount: number | null;
  invoice: string;
  avoir: boolean;
  cancel: boolean;
}

/** Une séance : un patient, un jour, un praticien. */
export interface ControlGroupView {
  key: string;
  patientId: string;
  patientName: string;
  age: number | null;
  date: string | null;
  practitioner: string;
  specialty: string;
  invoices: string[];
  actes: ControlActeView[];
  issues: ControlIssueView[];
}

export interface ControlSummaryView {
  id: string;
  fileName: string;
  demo: boolean;
  createdAt: string;
  rows: number;
  patients: number;
  invoices: number;
  practitioners: string[];
  neutralized: number;
  durationMs: number;
  historyActs: number;
  historyPatients: number;
  historyAdded: number;
  counts: Record<Severity, number>;
  blockingLines: number;
  alertLines: number;
  totalAmount: number;
  blockedAmount: number;
  period: { start: string | null; end: string | null };
  skipped: { ruleId: string; label: string; missing: string[] }[];
  reportFile: string | null;
}

export interface ControlView {
  summary: ControlSummaryView;
  groups: ControlGroupView[];
}

export const controlViewSchema = z.custom<ControlView>(
  (v) => typeof v === 'object' && v !== null && 'summary' in v,
);

export const issueStatusInputSchema = z.object({
  status: z.enum(['vu', 'corrige', 'justifie']).nullable(),
  comment: z.string().max(2000).default(''),
});

// --- Historique ---------------------------------------------------------------------------

export interface HistoryImportView {
  id: number;
  fileName: string;
  importedAt: string;
  rowCount: number;
  acts: number;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface HistoryStatsView {
  acts: number;
  patients: number;
  periodStart: string | null;
  periodEnd: string | null;
  imports: HistoryImportView[];
  /** Actes repris d'une sauvegarde ou de la v1.6 (sans import d'origine). */
  restoredActs: number;
}
export const historyStatsSchema = z.custom<HistoryStatsView>(
  (v) => typeof v === 'object' && v !== null && 'acts' in v,
);

export interface TimelineActView {
  date: string;
  code: string;
  teeth: string;
  coef: number | null;
  practitioner: string;
  invoice: string;
  amount: number | null;
  source: string;
}
export interface PatientTimelineView {
  patient: string;
  birth: string | null;
  nir: string;
  acts: TimelineActView[];
}
export const timelineSchema = z.custom<PatientTimelineView>(
  (v) => typeof v === 'object' && v !== null && 'acts' in v,
);

// --- Règles -------------------------------------------------------------------------------

export interface RuleView {
  id: string;
  category: string;
  label: string;
  source: string;
  defaultSeverity: Severity;
  defaultEnabled: boolean;
  enabled: boolean;
  severity: Severity;
  customized: boolean;
  needs: string[];
  /** « legacy » : catalogue officiel ; « refonte » : règle ajoutée depuis (ex. Antécédents). */
  origin: 'legacy' | 'refonte';
}
export const rulesSchema = z.custom<RuleView[]>((v) => Array.isArray(v));

export const ruleUpdateSchema = z.object({
  enabled: z.boolean().nullable().optional(),
  severity: z.enum(['bloq', 'alerte', 'info']).nullable().optional(),
});

/** Fichier d'export / import de la configuration des règles (partage entre centres). */
export const rulesConfigFileSchema = z.object({
  app: z.literal('cfs-regles'),
  v: z.literal(1),
  overrides: z.record(
    z.string(),
    z.object({ enabled: z.boolean().optional(), severity: z.enum(['bloq', 'alerte', 'info']).optional() }),
  ),
});
export type RulesConfigFile = z.infer<typeof rulesConfigFileSchema>;

// --- Vérifier un acte ---------------------------------------------------------------------

export const verifyInputSchema = z.object({
  patient: z.string().trim().min(1, 'n° de dossier obligatoire').max(100),
  code: z.string().trim().min(1, 'acte obligatoire').max(20),
  coef: z.string().trim().max(10).default(''),
  teeth: z.string().trim().max(100).default(''),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  practitioner: z.string().trim().max(100).default(''),
  others: z.array(z.string().trim().max(20)).max(20).default([]),
});
export type VerifyInput = z.infer<typeof verifyInputSchema>;

export interface VerifyView {
  status: 'autorise' | 'a-verifier' | 'non-autorise';
  codeLabel: string;
  knownCode: boolean;
  issues: ControlIssueView[];
  possibleFrom: string | null;
  related: TimelineActView[];
  historyCount: number;
}
export const verifyViewSchema = z.custom<VerifyView>(
  (v) => typeof v === 'object' && v !== null && 'status' in v,
);

export interface SuggestionView {
  value: string;
  label: string;
}
export const suggestionsSchema = z.custom<SuggestionView[]>((v) => Array.isArray(v));

// --- Praticiens ---------------------------------------------------------------------------

export const SPECIALTIES = [
  'OMNI',
  'ODF',
  'CO',
  'MBD',
  'MG',
  'MS',
  'ALLERGO',
  'ANESTH',
  'ANDRO',
  'CARDIO',
  'CHIR',
  'CHIR_CARD',
  'CHIR_PLAST',
  'CHIR_PED',
  'CHIR_THOR',
  'CHIR_VASC',
  'CMF',
  'NEUROCHIR',
  'DERM',
  'ENDOC',
  'GASTRO',
  'GERIA',
  'GYN',
  'OBST',
  'HEMATO',
  'HEPATO',
  'INFECTIO',
  'URGENCE',
  'INTERNE',
  'NUCL',
  'PALLIA',
  'MPR',
  'NEONAT',
  'NEPHRO',
  'NEURO',
  'ONCO',
  'OPHTA',
  'ORTHO',
  'ORL',
  'PED',
  'PNEUMO',
  'PSY',
  'RADIO',
  'RADIOTH',
  'RHUMATO',
  'URO',
  'STOMATO',
  'MT',
  'PREV',
  'INF',
  'KINE',
  'ORTHOPHO',
  'ORTHOPT',
  'PODO',
  'SF',
] as const;

export interface PractitionerView {
  name: string;
  specialty: string;
  sector: '1' | '2' | 'OPTAM' | '';
  active: boolean;
  seenIn: number;
}
export const practitionersSchema = z.custom<PractitionerView[]>((v) => Array.isArray(v));
export const practitionerUpdateSchema = z.object({
  specialty: z.string().max(20).default(''),
  sector: z.enum(['1', '2', 'OPTAM', '']).default(''),
  active: z.boolean().default(true),
});

/** Événements envoyés au navigateur (SSE). */
export type ServerEvent =
  | { type: 'control'; centreId: number; fileName: string; bloq: number; alerte: number; auto: boolean }
  | { type: 'watch-error'; message: string };
