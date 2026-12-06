/**
 * Schémas Zod des échanges entre le front et le serveur.
 * Le serveur valide ses entrées avec ces schémas ; le front en déduit ses types.
 */
import { z } from 'zod';

/** Réponse de `GET /api/health` (utilisée par le lanceur et par le front). */
export const healthSchema = z.object({
  app: z.string(),
  version: z.string(),
  status: z.literal('ok'),
  port: z.number().int(),
  startedAt: z.string(),
});
export type Health = z.infer<typeof healthSchema>;

/** Une limite connue du contrôle, affichée dans « À propos » (Annexe B du cahier des charges). */
export const knownLimitSchema = z.object({ title: z.string(), detail: z.string() });

/** Réponse de `GET /api/about`. */
export const aboutSchema = z.object({
  app: z.string(),
  name: z.string(),
  version: z.string(),
  nodeVersion: z.string(),
  dataDir: z.string(),
  databaseFile: z.string(),
  schemaVersion: z.number().int(),
  startedAt: z.string(),
  referentiels: z.array(
    z.object({ name: z.string(), version: z.string(), effectiveDate: z.string().nullable() }),
  ),
  knownLimits: z.array(knownLimitSchema),
  recentErrors: z.array(z.object({ at: z.string(), message: z.string() })),
});
export type About = z.infer<typeof aboutSchema>;

/** Paramètres généraux du centre (table `settings`). Les champs s'enrichiront phase par phase. */
export const settingsSchema = z.object({
  centreName: z.string().max(200).default(''),
  /** Dossier où le logiciel de facturation dépose ses exports (surveillé). */
  exportsDir: z.string().max(500).default(''),
  /** Dossier des rapports (vide = « rapports » du dossier de données). */
  reportsDir: z.string().max(500).default(''),
  watchEnabled: z.boolean().default(false),
  notifyBlocking: z.boolean().default(true),
  autoReport: z.boolean().default(true),
  /** Arrêt automatique après N heures sans utilisation (0 = jamais). */
  autoStopHours: z.number().int().min(0).max(168).default(0),
  startWithWindows: z.boolean().default(false),
  historyAutoAdd: z.boolean().default(true),
  historyRetentionYears: z.number().int().min(1).max(30).default(5),
  // Paramètres de contrôle repris du legacy (valeurs par défaut identiques).
  prefixDevis: z.string().max(500).default('HBLD,HBKD'),
  prefixConsent: z.string().max(500).default('HBGD,HBFA,LBLD,LBMP'),
  prefixRadio: z.string().max(500).default('HBQK,LAQK,HAQK'),
  prefixDent: z.string().max(500).default('HBMD,HBLD,HBFD,HBGD,HBBD,HBJD,HBPD,HBKD'),
  delaiJours: z.number().int().min(1).max(365).default(8),
  /** Plafonds HLF corrigés ou ajoutés : « CODE=montant », un par ligne. */
  hlfOverrides: z.string().max(5000).default(''),
  // Contrôles liés aux antécédents du dossier patient (propres à la refonte, à ajuster : Q19).
  /** Mots qui signalent une dent absente dans un antécédent (règle AT1), séparés par des virgules. */
  antecedentsDentAbsente: z.string().max(1000).default('extraction, extraite, avulsion, absente, agénésie'),
  /** Mots des antécédents à rapprocher de la facturation (règle AT2), séparés par des virgules. */
  antecedentsAVerifier: z.string().max(2000).default('ALD, grossesse, allergie, anticoagulant'),
});
export type Settings = z.infer<typeof settingsSchema>;

/** Mise à jour partielle des paramètres (`PUT /api/settings`). */
export const settingsPatchSchema = settingsSchema.partial();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

/** Format d'erreur renvoyé par toutes les routes : un message lisible en français. */
export const apiErrorSchema = z.object({ error: z.string(), detail: z.string().optional() });
export type ApiError = z.infer<typeof apiErrorSchema>;
