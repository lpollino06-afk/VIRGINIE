/**
 * Catalogue des règles : les 163 du catalogue officiel (docs/catalogue-regles.json, copié dans
 * catalogue.json), puis les règles propres à la refonte (REFONTE_CATALOGUE, hors parité legacy),
 * chacune avec son implémentation (rules/*.ts).
 */
import catalogue from './catalogue.json' with { type: 'json' };
import type { Category, RuleScope, Severity } from './model.js';
import type { FieldKey } from '@cfs/shared';
import { administratifRules } from './rules/administratif.js';
import { associationsRules } from './rules/associations.js';
import { dossierRules } from './rules/dossier.js';
import { facturationRules } from './rules/facturation.js';
import { historiqueRules } from './rules/historique.js';
import { imagerieRules } from './rules/imagerie.js';
import { medicalRules } from './rules/medical.js';
import { mutuelleRules } from './rules/mutuelle.js';
import { nomenclatureRules } from './rules/nomenclature.js';
import { odfRules } from './rules/odf.js';
import { paramedicalRules } from './rules/paramedical.js';
import type { RuleImpl } from './rules/rule.js';
import { antecedentsRules, REFONTE_CATALOGUE } from './rules/antecedents.js';

export interface RuleMeta {
  id: string;
  /** « legacy » : catalogue officiel (163 règles, parité) ; « refonte » : règles ajoutées depuis. */
  origin: 'legacy' | 'refonte';
  category: Category;
  defaultSeverity: Severity;
  defaultEnabled: boolean;
  label: string;
  source: string;
  scope: RuleScope;
  needs: readonly FieldKey[];
}

export interface RegisteredRule extends RuleMeta {
  impl: RuleImpl;
}

interface CatalogueEntry {
  id: string;
  categorie: string;
  gravite: string;
  libelle: string;
  source: string;
  actif_par_defaut: boolean;
}

const IMPLEMENTATIONS: RuleImpl[] = [
  ...facturationRules,
  ...administratifRules,
  ...mutuelleRules,
  ...nomenclatureRules,
  ...associationsRules,
  ...medicalRules,
  ...imagerieRules,
  ...paramedicalRules,
  ...odfRules,
  ...dossierRules,
  ...historiqueRules,
  ...antecedentsRules,
];

const byId = new Map(IMPLEMENTATIONS.map((r) => [r.id, r] as const));

/** Règles dans l'ordre du catalogue officiel, puis les règles propres à la refonte. */
export const RULES: RegisteredRule[] = [
  ...(catalogue.regles as CatalogueEntry[]).map((c) => ({ c, origin: 'legacy' as const })),
  ...REFONTE_CATALOGUE.map((c) => ({ c, origin: 'refonte' as const })),
].map(({ c, origin }) => {
  const impl = byId.get(c.id);
  if (!impl) throw new Error(`Règle ${c.id} sans implémentation`);
  return {
    id: c.id,
    origin,
    category: c.categorie as Category,
    defaultSeverity: c.gravite as Severity,
    defaultEnabled: c.actif_par_defaut,
    label: c.libelle,
    source: c.source,
    scope: impl.scope,
    needs: impl.needs ?? [],
    impl,
  };
});

export const RULES_BY_ID = new Map(RULES.map((r) => [r.id, r] as const));
export const CATALOGUE_VERSION = catalogue.version;

/** Implémentations sans entrée de catalogue (doit rester vide). */
export const orphanImplementations = (): string[] =>
  IMPLEMENTATIONS.map((r) => r.id).filter((id) => !RULES_BY_ID.has(id));
