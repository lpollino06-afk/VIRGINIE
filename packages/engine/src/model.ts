/**
 * Modèle de données du moteur de règles.
 *
 * Le moteur est une bibliothèque PURE : il reçoit des actes normalisés, l'historique utile,
 * la configuration et les référentiels, et renvoie des points de contrôle (« issues »).
 * Il ne lit ni n'écrit aucun fichier et ne fait aucune requête réseau.
 *
 * Les règles sont portées en phase 3 depuis `legacy/controle-facturation.html`
 * (voir `docs/ANALYSE-LEGACY.md`).
 */

/** Gravité d'un point de contrôle. */
export type Severity = 'bloq' | 'alerte' | 'info';

/** Libellés affichés des gravités (jamais la couleur seule). */
export const SEVERITY_LABELS: Record<Severity, string> = {
  bloq: 'Bloquant',
  alerte: 'Alerte',
  info: 'Info',
};

/**
 * Catégories de règles : les 11 du legacy (dans son ordre d'affichage), puis celles propres à la
 * refonte (règles absentes du catalogue officiel).
 */
export const LEGACY_CATEGORIES = [
  'Facturation',
  'Administratif',
  'Mutuelle',
  'Nomenclature',
  'Associations',
  'Médical',
  'Imagerie',
  'Paramédical',
  'ODF',
  'Dossier',
  'Historique',
] as const;
export const CATEGORIES = [...LEGACY_CATEGORIES, 'Antécédents'] as const;
export type Category = (typeof CATEGORIES)[number];

/** Portée d'une règle : à quel niveau elle regarde les données. */
export type RuleScope = 'ligne' | 'seance' | 'facture' | 'patient' | 'historique' | 'jour';

/** Point de contrôle produit par une règle, avant application de la configuration. */
export interface IssueDraft {
  /** Ligne concernée. */
  line: number;
  /** Gabarit du message et ses valeurs (mise en forme française faite par l'interface). */
  message: string;
}

/** Point de contrôle final. */
export interface Issue extends IssueDraft {
  ruleId: string;
  category: Category;
  severity: Severity;
}

/** Définition d'une règle (cf. cahier des charges §5.1). */
export interface RuleDef<Ctx = unknown> {
  /** Identifiant stable repris du legacy : 'F4', 'H9', 'MC1'… */
  id: string;
  category: Category;
  defaultSeverity: Severity;
  defaultEnabled: boolean;
  label: string;
  source: string;
  scope: RuleScope;
  /** Colonnes indispensables : sans elles, la règle est ignorée et signalée. */
  needs?: readonly string[];
  check(ctx: Ctx): IssueDraft[];
}

/** Réglage utilisateur d'une règle (table `rule_overrides`). */
export interface RuleOverride {
  enabled?: boolean;
  severity?: Severity;
}
