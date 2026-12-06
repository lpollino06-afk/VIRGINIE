/**
 * Chargement des référentiels livrés (dossier data-seed/) dans SQLite.
 *
 * Au démarrage, chaque référentiel est (re)chargé si sa version livrée diffère de celle en base.
 * Une CCAM importée par l'utilisateur n'est jamais remplacée par une CCAM livrée plus ancienne.
 * Les tarifs NGAP saisis par l'utilisateur (origine 'user') ne sont jamais touchés.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normHeader } from '@cfs/shared';
import { transaction, type Database } from '../../db/database.js';
import type { Logger } from '../logger.js';
import type { CcamData } from './ccamXls.js';

export interface SeedMeta {
  name: string;
  version: string;
  effectiveDate: string | null;
  source: string;
}

export const REF_LABELS: Record<string, string> = {
  ccam: 'CCAM',
  ngap: 'NGAP',
  'tarifs-ngap': 'Tarifs NGAP',
  hlf: 'Plafonds HLF',
  'c2s-dentaire': 'Tarifs C2S dentaires',
  'c2s-odf': 'Tarifs C2S orthodontie',
};

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const searchText = (...parts: string[]): string => normHeader(parts.join(' '));
const frToIso = (d: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

function currentVersion(db: Database, name: string): { version: string; origin: string } | undefined {
  return db.prepare('SELECT version, origin FROM ref_versions WHERE name = ?').get(name) as
    { version: string; origin: string } | undefined;
}

function setVersion(db: Database, meta: SeedMeta, origin: 'seed' | 'user'): void {
  db.prepare(
    `INSERT INTO ref_versions (name, version, effective_date, source, origin, loaded_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (name) DO UPDATE SET version = excluded.version, effective_date = excluded.effective_date,
       source = excluded.source, origin = excluded.origin, loaded_at = excluded.loaded_at`,
  ).run(meta.name, meta.version, meta.effectiveDate, meta.source, origin);
}

/** Remplace la CCAM en base (livrée ou importée). */
export function storeCcam(db: Database, data: CcamData, origin: 'seed' | 'user'): number {
  const insert = db.prepare(
    `INSERT INTO ccam_codes (code, label, tariff, tariff2, subparagraph, flags, exo, grp, modifiers, gestures, notes, act_type, search)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  transaction(db, () => {
    db.exec('DELETE FROM ccam_codes');
    for (const [code, a] of Object.entries(data.codes)) {
      insert.run(
        code,
        a[0],
        a[1],
        a[2],
        a[3],
        a[4],
        a[5],
        a[6],
        a[7],
        a[8],
        a[9],
        a[10],
        searchText(code, a[0]),
      );
    }
    setVersion(
      db,
      { name: 'ccam', version: data.v, effectiveDate: frToIso(data.date), source: data.src },
      origin,
    );
  });
  return Object.keys(data.codes).length;
}

interface NgapSeed {
  meta: SeedMeta;
  actes: { lc: string; alt?: string; coef: number | null; ap?: boolean; lib: string; sect?: string }[];
  lettres: { lc: string; lib: string }[];
}
interface TarifsSeed {
  meta: SeedMeta;
  tarifs: { code: string; effectiveDate: string; value: number }[];
}
interface HlfSeed {
  meta: SeedMeta;
  plafonds: { code: string; panier: string; plafond: number }[];
}
interface C2sSeed {
  meta: SeedMeta;
  tarifs: { code: string; codification: string; tarifResponsabilite: number; tarifMaximum: number }[];
}
interface C2sOdfSeed {
  meta: SeedMeta;
  tarifs: { coef: number; tarifResponsabilite: number; tarifMaximum: number; libelle: string }[];
}

const loaders: Record<string, (db: Database, file: string) => SeedMeta> = {
  ngap(db, file) {
    const d = readJson<NgapSeed>(file);
    const a = db.prepare(
      'INSERT INTO ngap_codes (letter, alt_letter, coef, prior_agreement, label, section, search) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const l = db.prepare('INSERT OR REPLACE INTO ngap_letters (letter, label, search) VALUES (?, ?, ?)');
    db.exec('DELETE FROM ngap_codes; DELETE FROM ngap_letters;');
    for (const x of d.actes) {
      a.run(
        x.lc,
        x.alt ?? '',
        x.coef,
        x.ap ? 1 : 0,
        x.lib,
        x.sect ?? '',
        searchText(x.lc, x.alt ?? '', String(x.coef ?? ''), x.lib),
      );
    }
    for (const x of d.lettres) l.run(x.lc, x.lib, searchText(x.lc, x.lib));
    return d.meta;
  },
  'tarifs-ngap'(db, file) {
    const d = readJson<TarifsSeed>(file);
    const ins = db.prepare(
      "INSERT INTO tariffs (code, effective_date, value, origin, source) VALUES (?, ?, ?, 'seed', ?)",
    );
    db.exec("DELETE FROM tariffs WHERE origin = 'seed'");
    for (const t of d.tarifs) ins.run(t.code, t.effectiveDate, t.value, d.meta.source);
    return d.meta;
  },
  hlf(db, file) {
    const d = readJson<HlfSeed>(file);
    const ins = db.prepare(
      'INSERT INTO hlf_ceilings (code, basket, ceiling, effective_date) VALUES (?, ?, ?, ?)',
    );
    db.exec('DELETE FROM hlf_ceilings');
    for (const p of d.plafonds) ins.run(p.code, p.panier, p.plafond, d.meta.effectiveDate ?? '');
    return d.meta;
  },
  'c2s-dentaire'(db, file) {
    const d = readJson<C2sSeed>(file);
    const ins = db.prepare(
      'INSERT INTO c2s_max (code, codification, responsibility_tariff, max_tariff, effective_date) VALUES (?, ?, ?, ?, ?)',
    );
    db.exec('DELETE FROM c2s_max');
    for (const t of d.tarifs)
      ins.run(t.code, t.codification, t.tarifResponsabilite, t.tarifMaximum, d.meta.effectiveDate ?? '');
    return d.meta;
  },
  'c2s-odf'(db, file) {
    const d = readJson<C2sOdfSeed>(file);
    const ins = db.prepare(
      'INSERT INTO c2s_odf (coef, label, responsibility_tariff, max_tariff, effective_date) VALUES (?, ?, ?, ?, ?)',
    );
    db.exec('DELETE FROM c2s_odf');
    for (const t of d.tarifs)
      ins.run(t.coef, t.libelle, t.tarifResponsabilite, t.tarifMaximum, d.meta.effectiveDate ?? '');
    return d.meta;
  },
};

/** Fichier CCAM livré le plus récent (ccam-v84.json, ccam-v85.json…). */
export function latestCcamSeed(seedDir: string): string | null {
  const files = readdirSync(seedDir)
    .map((f) => ({ f, v: Number(/^ccam-v(\d+)\.json$/.exec(f)?.[1]) }))
    .filter((x) => x.v)
    .sort((a, b) => b.v - a.v);
  return files[0] ? join(seedDir, files[0].f) : null;
}

export function loadTypes(seedDir: string | null): {
  parCode: Record<string, string>;
  parRubrique: Record<string, string>;
} {
  const file = seedDir ? join(seedDir, 'ccam-types-actes.json') : null;
  if (!file || !existsSync(file)) return { parCode: {}, parRubrique: {} };
  return readJson(file);
}

/** Charge les référentiels livrés manquants ou mis à jour. Renvoie les noms chargés. */
export function loadSeeds(db: Database, seedDir: string | null, logger?: Logger): string[] {
  if (!seedDir) {
    logger?.warn('Dossier data-seed introuvable : référentiels non chargés.');
    return [];
  }
  const loaded: string[] = [];

  const ccamFile = latestCcamSeed(seedDir);
  if (ccamFile) {
    const data = readJson<CcamData>(ccamFile);
    const cur = currentVersion(db, 'ccam');
    const keepUser = cur?.origin === 'user' && Number(cur.version) >= Number(data.v);
    if (!keepUser && cur?.version !== data.v) {
      storeCcam(db, data, 'seed');
      loaded.push(`CCAM v${data.v}`);
    }
  }

  for (const [name, load] of Object.entries(loaders)) {
    const file = join(seedDir, `${name}.json`);
    if (!existsSync(file)) continue;
    const meta = readJson<{ meta: SeedMeta }>(file).meta;
    if (currentVersion(db, name)?.version === meta.version) continue;
    transaction(db, () => {
      load(db, file);
      setVersion(db, meta, 'seed');
    });
    loaded.push(`${REF_LABELS[name] ?? name} ${meta.version}`);
  }
  if (loaded.length) logger?.info(`Référentiels chargés : ${loaded.join(', ')}`);
  return loaded;
}
