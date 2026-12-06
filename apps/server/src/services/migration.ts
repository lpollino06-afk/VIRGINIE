/**
 * Reprise des paramètres de la v1.6 (localStorage « cfs-params » du navigateur ou du logiciel
 * installé) dans le centre choisi : nom, préfixes, délai, plafonds HLF, spécialités, réglages des règles, tarifs NGAP
 * personnalisés, dossiers. L'historique se reprend par la restauration d'une sauvegarde JSON.
 */
import { RULES_BY_ID, type RuleOverride } from '@cfs/engine';
import type { SettingsPatch } from '@cfs/shared';
import type { Database } from '../db/database.js';
import { setRuleOverride, updatePractitioner } from './configService.js';
import { addUserTariff } from './referentiels/queries.js';
import { updateSettings } from './settings.js';

interface LegacyParams {
  centre?: string;
  devis?: string;
  consent?: string;
  radio?: string;
  dent?: string;
  delai?: string | number;
  hlf?: string;
  spe?: Record<string, string>;
  ruleOv?: Record<string, { off?: boolean; sev?: 'bloq' | 'alerte' | 'info' }>;
  ngapTar?: Record<string, number | string>;
  dirIn?: string;
  dirOut?: string;
  histAuto?: boolean;
  notif?: boolean;
}

export interface MigrationReport {
  settings: number;
  practitioners: number;
  rules: number;
  tariffs: number;
}

export function migrateV16Params(db: Database, centreId: number, json: string): MigrationReport {
  let p: LegacyParams;
  try {
    p = JSON.parse(json.trim()) as LegacyParams;
  } catch {
    throw new Error(
      'Le texte collé n’est pas lisible : copiez la valeur complète de « cfs-params » (elle commence par « { »).',
    );
  }
  if (!p || typeof p !== 'object') throw new Error('Paramètres v1.6 vides.');

  const patch: SettingsPatch = {};
  if (typeof p.centre === 'string') patch.centreName = p.centre;
  if (typeof p.devis === 'string') patch.prefixDevis = p.devis;
  if (typeof p.consent === 'string') patch.prefixConsent = p.consent;
  if (typeof p.radio === 'string') patch.prefixRadio = p.radio;
  if (typeof p.dent === 'string') patch.prefixDent = p.dent;
  const delai = Number(p.delai);
  if (Number.isInteger(delai) && delai > 0) patch.delaiJours = delai;
  if (typeof p.hlf === 'string') patch.hlfOverrides = p.hlf;
  if (typeof p.dirIn === 'string' && p.dirIn.trim()) patch.exportsDir = p.dirIn.trim();
  if (typeof p.dirOut === 'string' && p.dirOut.trim()) patch.reportsDir = p.dirOut.trim();
  if (typeof p.histAuto === 'boolean') patch.historyAutoAdd = p.histAuto;
  if (typeof p.notif === 'boolean') patch.notifyBlocking = p.notif;
  updateSettings(db, centreId, patch);

  let practitioners = 0;
  for (const [name, specialty] of Object.entries(p.spe ?? {})) {
    if (!name || typeof specialty !== 'string') continue;
    updatePractitioner(db, centreId, name, { specialty, sector: '', active: true });
    practitioners++;
  }

  // Réglages des règles : « off » = désactivée ; « sev » = gravité (et activation si désactivée par défaut).
  let rules = 0;
  for (const [id, o] of Object.entries(p.ruleOv ?? {})) {
    const rule = RULES_BY_ID.get(id);
    if (!rule || !o) continue;
    const next: RuleOverride = o.off ? { enabled: false } : { enabled: true, severity: o.sev };
    setRuleOverride(db, centreId, id, { enabled: next.enabled ?? null, severity: next.severity ?? null });
    rules++;
  }

  // Tarifs NGAP personnalisés : valables « pour toutes les dates » dans la v1.6 → repris à la date
  // de la plus ancienne valeur livrée pour ce code (cf. QUESTIONS-METIER Q17).
  let tariffs = 0;
  for (const [code, raw] of Object.entries(p.ngapTar ?? {})) {
    const value = Number(String(raw).replace(',', '.'));
    if (!code || !(value > 0)) continue;
    const first = db
      .prepare("SELECT MIN(effective_date) AS d FROM tariffs WHERE code = ? AND origin = 'seed'")
      .get(code) as { d: string | null };
    addUserTariff(db, {
      code,
      effectiveDate: first.d ?? '2000-01-01',
      value,
      source: 'Valeur personnalisée reprise de la v1.6',
    });
    tariffs++;
  }

  return { settings: Object.keys(patch).length, practitioners, rules, tariffs };
}
