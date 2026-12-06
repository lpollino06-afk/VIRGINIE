/**
 * Lecture des référentiels pour l'écran Nomenclatures (recherche, tarifs datés, plafonds).
 */
import {
  normHeader,
  type CcamCode,
  type NgapCode,
  type RefVersion,
  type TariffInput,
  type TariffRow,
} from '@cfs/shared';
import type { Database } from '../../db/database.js';
import { REF_LABELS } from './seed.js';

const COUNT_SQL: Record<string, string> = {
  ccam: 'SELECT COUNT(*) AS n FROM ccam_codes',
  ngap: 'SELECT COUNT(*) AS n FROM ngap_codes',
  'tarifs-ngap': 'SELECT COUNT(DISTINCT code) AS n FROM tariffs',
  hlf: 'SELECT COUNT(*) AS n FROM hlf_ceilings',
  'c2s-dentaire': 'SELECT COUNT(*) AS n FROM c2s_max',
  'c2s-odf': 'SELECT COUNT(*) AS n FROM c2s_odf',
};

export function refVersions(db: Database): RefVersion[] {
  const rows = db
    .prepare(
      'SELECT name, version, effective_date, source, origin, loaded_at FROM ref_versions ORDER BY name',
    )
    .all() as {
    name: string;
    version: string;
    effective_date: string | null;
    source: string;
    origin: string;
    loaded_at: string;
  }[];
  return rows.map((r) => ({
    name: r.name,
    label: REF_LABELS[r.name] ?? r.name,
    version: r.version,
    effectiveDate: r.effective_date,
    source: r.origin === 'user' ? `Importée par l’utilisateur : ${r.source}` : r.source,
    loadedAt: `${r.loaded_at.replace(' ', 'T')}Z`,
    count: COUNT_SQL[r.name] ? (db.prepare(COUNT_SQL[r.name]!).get() as { n: number }).n : 0,
  }));
}

/** Clause de recherche : chaque mot doit figurer dans le texte normalisé (comme le legacy). */
function wordsClause(q: string): { where: string; params: string[] } {
  const words = normHeader(q).split('_').filter(Boolean);
  return {
    where: words.length ? words.map(() => 'search LIKE ?').join(' AND ') : '1 = 1',
    params: words.map((w) => `%${w}%`),
  };
}

interface CcamRow {
  code: string;
  label: string;
  tariff: number | null;
  tariff2: number | null;
  subparagraph: string;
  flags: string;
  grp: string;
  modifiers: string;
  gestures: string;
  notes: string;
  act_type: string;
}

export function searchCcam(db: Database, q: string, limit: number): { total: number; items: CcamCode[] } {
  const { where, params } = wordsClause(q);
  // Un code exact passe en premier.
  const exact = q.trim().toUpperCase();
  const total = (
    db.prepare(`SELECT COUNT(*) AS n FROM ccam_codes WHERE ${where}`).get(...params) as { n: number }
  ).n;
  const rows = db
    .prepare(`SELECT * FROM ccam_codes WHERE ${where} ORDER BY (code = ?) DESC, code LIMIT ?`)
    .all(...params, exact, limit) as unknown as CcamRow[];
  return {
    total,
    items: rows.map((r) => ({
      code: r.code,
      label: r.label,
      tariff: r.tariff,
      tariff2: r.tariff2,
      subparagraph: r.subparagraph,
      priorAgreement: r.flags.includes('A'),
      conditional: r.flags.includes('R'),
      modifiers: r.modifiers,
      gestures: r.gestures,
      notes: r.notes,
      actType: r.act_type,
      grp: r.grp,
    })),
  };
}

export function searchNgap(db: Database, q: string, limit: number): { total: number; items: NgapCode[] } {
  const { where, params } = wordsClause(q);
  const actes = db
    .prepare(
      `SELECT letter, alt_letter, coef, prior_agreement, label, section FROM ngap_codes WHERE ${where} ORDER BY id`,
    )
    .all(...params) as {
    letter: string;
    alt_letter: string;
    coef: number | null;
    prior_agreement: number;
    label: string;
    section: string;
  }[];
  // Les lettres clés seules (annexe 2) n'apparaissent que sur recherche, comme dans le legacy.
  const lettres = q.trim()
    ? (db.prepare(`SELECT letter, label FROM ngap_letters WHERE ${where} ORDER BY letter`).all(...params) as {
        letter: string;
        label: string;
      }[])
    : [];
  const items: NgapCode[] = [
    ...actes.map((a) => ({
      letter: a.letter,
      altLetter: a.alt_letter,
      coef: a.coef,
      priorAgreement: !!a.prior_agreement,
      label: a.label,
      section: a.section,
    })),
    ...lettres.map((l) => ({
      letter: l.letter,
      altLetter: '',
      coef: null,
      priorAgreement: false,
      label: l.label,
      section: 'Annexe 2 — lettre clé',
    })),
  ];
  return { total: items.length, items: items.slice(0, limit) };
}

/** Tarifs NGAP datés : livrés + saisis (une saisie remplace la valeur livrée à la même date). */
export function tariffs(db: Database, today = new Date().toISOString().slice(0, 10)): TariffRow[] {
  const rows = db
    .prepare(
      'SELECT code, effective_date, value, origin, source FROM tariffs ORDER BY code, effective_date, origin',
    )
    .all() as {
    code: string;
    effective_date: string;
    value: number;
    origin: 'seed' | 'user';
    source: string;
  }[];
  const byCode = new Map<string, Map<string, (typeof rows)[number]>>();
  for (const r of rows) {
    if (!byCode.has(r.code)) byCode.set(r.code, new Map());
    const dates = byCode.get(r.code)!;
    const prev = dates.get(r.effective_date);
    if (!prev || r.origin === 'user') dates.set(r.effective_date, r);
  }
  return [...byCode.entries()].map(([code, dates]) => {
    const history = [...dates.values()].sort((a, b) => a.effective_date.localeCompare(b.effective_date));
    const current = history.filter((h) => h.effective_date <= today).at(-1);
    return {
      code,
      current: current?.value ?? null,
      currentSince: current?.effective_date ?? null,
      history: history.map((h) => ({
        effectiveDate: h.effective_date,
        value: h.value,
        origin: h.origin,
        source: h.source,
      })),
    };
  });
}

export function addUserTariff(db: Database, t: TariffInput): void {
  db.prepare(
    `INSERT INTO tariffs (code, effective_date, value, origin, source) VALUES (?, ?, ?, 'user', ?)
     ON CONFLICT (code, effective_date, origin) DO UPDATE SET value = excluded.value, source = excluded.source`,
  ).run(t.code.toUpperCase(), t.effectiveDate, t.value, t.source || 'Saisie du centre');
}

export function deleteUserTariff(db: Database, code: string, effectiveDate: string): boolean {
  const r = db
    .prepare("DELETE FROM tariffs WHERE code = ? AND effective_date = ? AND origin = 'user'")
    .run(code, effectiveDate);
  return Number(r.changes) > 0;
}

export function hlfList(db: Database) {
  return (
    db
      .prepare(
        `SELECT h.code, COALESCE(c.label, '') AS label, h.basket, h.ceiling, h.effective_date AS effectiveDate
         FROM hlf_ceilings h LEFT JOIN ccam_codes c ON c.code = h.code ORDER BY h.code`,
      )
      .all() as { code: string; label: string; basket: string; ceiling: number; effectiveDate: string }[]
  ).map((r) => ({
    ...r,
    basket: r.basket === 'RAC0' ? 'RAC 0' : r.basket === 'RACM' ? 'RAC modéré' : r.basket,
  }));
}

export function c2sList(db: Database) {
  return db
    .prepare(
      `SELECT m.code, COALESCE(c.label, '') AS label, m.codification, m.responsibility_tariff AS responsibilityTariff,
              m.max_tariff AS maxTariff, m.effective_date AS effectiveDate
       FROM c2s_max m LEFT JOIN ccam_codes c ON c.code = m.code ORDER BY m.code`,
    )
    .all();
}

export function c2sOdfList(db: Database) {
  return db
    .prepare(
      `SELECT coef, label, responsibility_tariff AS responsibilityTariff, max_tariff AS maxTariff, effective_date AS effectiveDate
       FROM c2s_odf ORDER BY coef`,
    )
    .all();
}
