/**
 * Configuration du contrôle : paramètres du centre, réglages des règles, praticiens.
 */
import { RULES, RULES_BY_ID, type RuleOverride, type RunParams } from '@cfs/engine';
import type { PractitionerView, RuleView, Settings } from '@cfs/shared';
import { transaction, type Database } from '../db/database.js';
import { getSettings } from './settings.js';

export function runParams(
  db: Database,
  centreId: number,
  s: Settings = getSettings(db, centreId),
): RunParams {
  return {
    devis: s.prefixDevis,
    consent: s.prefixConsent,
    radio: s.prefixRadio,
    dent: s.prefixDent,
    delai: String(s.delaiJours),
    hlf: s.hlfOverrides,
    specialties: specialties(db, centreId),
    absentKeywords: s.antecedentsDentAbsente,
    flagKeywords: s.antecedentsAVerifier,
  };
}

export function specialties(db: Database, centreId: number): Record<string, string> {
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

// --- Règles ---------------------------------------------------------------------------------

export function ruleOverrides(db: Database, centreId: number): Record<string, RuleOverride> {
  const rows = db
    .prepare('SELECT rule_id, enabled, severity FROM rule_overrides WHERE centre_id = ?')
    .all(centreId) as {
    rule_id: string;
    enabled: number | null;
    severity: 'bloq' | 'alerte' | 'info' | null;
  }[];
  const out: Record<string, RuleOverride> = {};
  for (const r of rows) {
    if (!RULES_BY_ID.has(r.rule_id)) continue;
    const o: RuleOverride = {};
    if (r.enabled !== null) o.enabled = !!r.enabled;
    if (r.severity) o.severity = r.severity;
    out[r.rule_id] = o;
  }
  return out;
}

export function rulesView(db: Database, centreId: number): RuleView[] {
  const ov = ruleOverrides(db, centreId);
  return RULES.map((r) => {
    const o = ov[r.id];
    return {
      id: r.id,
      category: r.category,
      label: r.label,
      source: r.source,
      defaultSeverity: r.defaultSeverity,
      defaultEnabled: r.defaultEnabled,
      enabled: o?.enabled ?? r.defaultEnabled,
      severity: o?.severity ?? r.defaultSeverity,
      customized: !!o && (o.enabled !== undefined || o.severity !== undefined),
      needs: [...r.needs],
      origin: r.origin,
    };
  });
}

/** Réglage d'une règle : une valeur égale à la valeur par défaut est simplement retirée. */
export function setRuleOverride(
  db: Database,
  centreId: number,
  id: string,
  patch: { enabled?: boolean | null; severity?: RuleOverride['severity'] | null },
): void {
  const rule = RULES_BY_ID.get(id);
  if (!rule) throw new Error(`Règle inconnue : ${id}`);
  const cur = ruleOverrides(db, centreId)[id] ?? {};
  const next: RuleOverride = { ...cur };
  if (patch.enabled !== undefined) {
    if (patch.enabled === null || patch.enabled === rule.defaultEnabled) delete next.enabled;
    else next.enabled = patch.enabled;
  }
  if (patch.severity !== undefined) {
    if (patch.severity === null || patch.severity === rule.defaultSeverity) delete next.severity;
    else next.severity = patch.severity;
  }
  if (next.enabled === undefined && next.severity === undefined) {
    db.prepare('DELETE FROM rule_overrides WHERE centre_id = ? AND rule_id = ?').run(centreId, id);
    return;
  }
  db.prepare(
    `INSERT INTO rule_overrides (centre_id, rule_id, enabled, severity, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT (centre_id, rule_id) DO UPDATE SET enabled = excluded.enabled, severity = excluded.severity, updated_at = excluded.updated_at`,
  ).run(centreId, id, next.enabled === undefined ? null : next.enabled ? 1 : 0, next.severity ?? null);
}

export function replaceOverrides(
  db: Database,
  centreId: number,
  overrides: Record<string, RuleOverride>,
): number {
  return transaction(db, () => {
    db.prepare('DELETE FROM rule_overrides WHERE centre_id = ?').run(centreId);
    let n = 0;
    for (const [id, o] of Object.entries(overrides)) {
      if (!RULES_BY_ID.has(id)) continue;
      setRuleOverride(db, centreId, id, { enabled: o.enabled ?? null, severity: o.severity ?? null });
      n++;
    }
    return n;
  });
}

// --- Praticiens -----------------------------------------------------------------------------

/** Praticiens connus : table `practitioners` + praticiens vus dans l'historique. */
export function practitionersView(
  db: Database,
  centreId: number,
  seenInImport: Map<string, number> = new Map(),
): PractitionerView[] {
  const known = db
    .prepare('SELECT name, specialty, sector, active FROM practitioners WHERE centre_id = ?')
    .all(centreId) as {
    name: string;
    specialty: string | null;
    sector: '1' | '2' | 'OPTAM' | null;
    active: number;
  }[];
  const hist = db
    .prepare(
      "SELECT practitioner AS name, COUNT(*) AS n FROM history_acts WHERE centre_id = ? AND practitioner <> '' GROUP BY practitioner",
    )
    .all(centreId) as {
    name: string;
    n: number;
  }[];
  const map = new Map<string, PractitionerView>();
  for (const h of hist)
    map.set(h.name, { name: h.name, specialty: '', sector: '', active: true, seenIn: h.n });
  for (const [name, n] of seenInImport) {
    const p = map.get(name) ?? { name, specialty: '', sector: '', active: true, seenIn: 0 };
    p.seenIn += n;
    map.set(name, p);
  }
  for (const k of known) {
    const p = map.get(k.name) ?? { name: k.name, specialty: '', sector: '', active: true, seenIn: 0 };
    p.specialty = k.specialty ?? '';
    p.sector = k.sector ?? '';
    p.active = !!k.active;
    map.set(k.name, p);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export function updatePractitioner(
  db: Database,
  centreId: number,
  name: string,
  p: { specialty: string; sector: '1' | '2' | 'OPTAM' | ''; active: boolean },
): void {
  db.prepare(
    `INSERT INTO practitioners (centre_id, name, specialty, sector, active, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (centre_id, name) DO UPDATE SET specialty = excluded.specialty, sector = excluded.sector, active = excluded.active, updated_at = excluded.updated_at`,
  ).run(centreId, name, p.specialty || null, p.sector || null, p.active ? 1 : 0);
}
