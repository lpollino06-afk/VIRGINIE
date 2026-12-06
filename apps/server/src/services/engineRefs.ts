/**
 * Référentiels fournis au moteur, lus dans la base (CCAM éventuellement importée par le centre,
 * tarifs NGAP saisis par le centre…) et dans data-seed (listes des règles). Mis en cache ;
 * `invalidate()` après toute modification d'un référentiel.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildReferentiels, type CcamTuple, type ListesRegles, type Referentiels } from '@cfs/engine';
import type { Database } from '../db/database.js';

export class RefsProvider {
  private cache: Referentiels | null = null;

  constructor(
    private readonly db: Database,
    private readonly seedDir: string | null,
  ) {}

  invalidate(): void {
    this.cache = null;
  }

  get(): Referentiels {
    if (this.cache) return this.cache;
    const db = this.db;
    const seed = <T>(f: string): T | null => {
      const file = this.seedDir ? join(this.seedDir, f) : null;
      return file && existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null;
    };
    const listes = seed<ListesRegles & { meta: unknown }>('listes-regles.json');
    if (!listes)
      throw new Error('Fichier data-seed/listes-regles.json introuvable : le logiciel est incomplet.');

    const ccamRows = db
      .prepare(
        'SELECT code, label, tariff, tariff2, subparagraph, flags, exo, grp, modifiers, gestures, notes, act_type FROM ccam_codes',
      )
      .all() as {
      code: string;
      label: string;
      tariff: number | null;
      tariff2: number | null;
      subparagraph: string;
      flags: string;
      exo: string;
      grp: string;
      modifiers: string;
      gestures: string;
      notes: string;
      act_type: string;
    }[];
    const ccamVersion = db
      .prepare("SELECT version, source, origin FROM ref_versions WHERE name = 'ccam'")
      .get() as { version: string; source: string; origin: string } | undefined;
    const codes: Record<string, CcamTuple> = {};
    for (const r of ccamRows) {
      codes[r.code] = [
        r.label,
        r.tariff,
        r.tariff2,
        r.subparagraph,
        r.flags,
        r.exo,
        r.grp,
        r.modifiers,
        r.gestures,
        r.notes,
        r.act_type,
      ];
    }

    const actes = (
      db
        .prepare('SELECT letter, alt_letter, coef, prior_agreement, label FROM ngap_codes ORDER BY id')
        .all() as {
        letter: string;
        alt_letter: string;
        coef: number | null;
        prior_agreement: number;
        label: string;
      }[]
    ).map((a) => ({
      lc: a.letter,
      alt: a.alt_letter || undefined,
      coef: a.coef,
      ap: !!a.prior_agreement,
      lib: a.label,
    }));
    const lettres = (db.prepare('SELECT letter FROM ngap_letters').all() as { letter: string }[]).map(
      (l) => ({ lc: l.letter }),
    );

    // Tarifs datés : une valeur saisie par le centre remplace la valeur livrée à la même date.
    const tarifsNgap: Record<string, [string, number][]> = {};
    const byCodeDate = new Map<string, number>();
    for (const t of db
      .prepare("SELECT code, effective_date, value FROM tariffs ORDER BY origin = 'user'")
      .all() as {
      code: string;
      effective_date: string;
      value: number;
    }[]) {
      byCodeDate.set(`${t.code}|${t.effective_date}`, t.value);
    }
    for (const [k, v] of byCodeDate) {
      const [code, date] = k.split('|') as [string, string];
      (tarifsNgap[code] ??= []).push([date, v]);
    }
    for (const l of Object.values(tarifsNgap)) l.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

    const hlf = Object.fromEntries(
      (
        db.prepare('SELECT code, basket, ceiling FROM hlf_ceilings').all() as {
          code: string;
          basket: string;
          ceiling: number;
        }[]
      ).map((r) => [r.code, [r.basket, r.ceiling] as [string, number]]),
    );
    const c2s = Object.fromEntries(
      (
        db.prepare('SELECT code, codification, responsibility_tariff, max_tariff FROM c2s_max').all() as {
          code: string;
          codification: string;
          responsibility_tariff: number;
          max_tariff: number;
        }[]
      ).map((r) => [
        r.code,
        [r.codification, r.responsibility_tariff, r.max_tariff] as [string, number, number],
      ]),
    );
    const c2sOdf = Object.fromEntries(
      (
        db.prepare('SELECT coef, label, responsibility_tariff, max_tariff FROM c2s_odf').all() as {
          coef: number;
          label: string;
          responsibility_tariff: number;
          max_tariff: number;
        }[]
      ).map((r) => [
        String(r.coef),
        [r.responsibility_tariff, r.max_tariff, r.label] as [number, number, string],
      ]),
    );
    const odfSeed = seed<{ preChirurgieOu16Ans?: { tarifMaximum: number } }>('c2s-odf.json');

    this.cache = buildReferentiels({
      ccam: ccamRows.length ? { v: ccamVersion?.version ?? '', codes } : null,
      ccamLabel: ccamVersion
        ? ccamVersion.origin === 'user'
          ? `importée (${ccamVersion.source})`
          : `v${ccamVersion.version}`
        : '',
      ngap: { actes, lettres },
      tarifsNgap,
      hlf,
      c2s,
      c2sOdf,
      c2sOdfPreChirurgie: odfSeed?.preChirurgieOu16Ans?.tarifMaximum ?? 381.12,
      listes,
    });
    return this.cache;
  }
}
