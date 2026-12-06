/**
 * Nomenclature (24 règles) : codes et lettres clés, coefficients, qualification du praticien,
 * localisation dentaire, modificateurs, référentiel CCAM, base de remboursement, tarifs NGAP datés.
 */
import { formatFr } from '../dates.js';
import { cohortMax, fd, groupBy, type Row, type RuleContext } from '../context.js';
import { dayOfWeek, fx, isHoliday, startsAny, validTooth } from '../helpers.js';
import { num } from '../values.js';
import { rule, type RuleImpl } from './rule.js';

const PERMANENT = /^[1-4][1-8]$/;
const NO_COEF_NEEDED = [
  'SNP',
  'TE2',
  'BDE',
  'BSA',
  'BSB',
  'BSC',
  'RNO',
  'CCP',
  'CDE',
  'VL',
  'VSP',
  'CCX',
  'MCX',
  'TLS',
  'TLD',
  'TLL',
  'POD',
  'POT',
  'FDA',
  'FDC',
  'FDR',
];

/** Valeur d'une lettre clé NGAP à une date (dernière date d'effet ≤ date). */
export function ngapTariff(ctx: RuleContext, code: string, D: string | null): number | null {
  const list = ctx.refs.tarifsNgap.get(code);
  if (!list) return null;
  const d = D ?? '9999';
  let v: number | null = null;
  for (const [f, x] of list) if (f <= d) v = x;
  return v;
}

const ccamRows = (ctx: RuleContext): Row[] => ctx.rows.filter((r) => r.nomenc === 'CCAM' && r.code && r.f);

export const nomenclatureRules: RuleImpl[] = [
  rule('N1', 'ligne', (ctx, emit) => {
    const L = ctx.refs.l;
    for (const r of ctx.rows) {
      if (!r.code) continue;
      const ccam = r.nomenc === 'CCAM';
      if (ccam && !/^[A-Z]{4}\d{3}$/.test(r.code)) emit(r, `${r.code} : 4 lettres + 3 chiffres attendus`);
      if (!ccam && !ctx.refs.ngapLetters.has(r.code) && !L.lettresConnues.includes(r.code)) {
        emit(r, `Lettre clé « ${r.code} » absente de l’annexe 2 de la NGAP`);
      }
      if (
        !ccam &&
        L.lettresConnues.includes(r.code) &&
        !L.consultations.includes(r.code) &&
        !L.majorations.includes(r.code) &&
        !L.teleconsultations.includes(r.code) &&
        !NO_COEF_NEEDED.includes(r.code) &&
        r.coefN === null
      ) {
        emit(r, `${r.code} sans coefficient`);
      }
    }
  }),

  ...(['N16', 'N17'] as const).map((id) =>
    rule(
      id,
      'ligne',
      (ctx, emit) => {
        for (const r of ctx.rows) {
          if (!r.code || r.nomenc === 'CCAM' || r.code === 'TO' || r.coefN === null) continue;
          const set = ctx.refs.ngapCoefs.get(r.code);
          if (!set) continue;
          const v = [...set];
          let ok = set.has(r.coefN);
          if (!ok && r.code === 'Z') ok = v.some((a) => v.some((b) => Math.abs(a + b - r.coefN!) < 0.01));
          if (!ok && (r.code === 'Z' ? 'N17' : 'N16') === id) {
            emit(
              r,
              `${r.code} ${r.coefN}${r.libelle ? ' – ' + r.libelle.trim() : ''} : coefficients prévus ${v.sort((a, b) => a - b).join(', ')}`,
            );
          }
        }
      },
      ['coef'],
    ),
  ),

  rule('N2', 'ligne', (ctx, emit) => {
    const L = ctx.refs.l;
    for (const r of ctx.rows) {
      if (!r.spe || r.nomenc === 'CCAM') continue;
      const c = r.code;
      const dentiste = L.specialitesDentaires.includes(r.spe);
      const med = L.specialitesMedicales.includes(r.spe);
      const bad =
        c === 'TO' && !dentiste
          ? 'TO est réservé aux chirurgiens-dentistes (ORT pour le médecin)'
          : c === 'ORT' && !med
            ? 'ORT est réservé aux médecins (TO pour le chirurgien-dentiste)'
            : c === 'Z' && dentiste && r.spe !== 'ODF'
              ? 'Radiodiagnostic Z dentaire réservé aux spécialistes qualifiés en ODF'
              : ['CD', 'VD'].includes(c) && r.spe !== 'OMNI'
                ? `${c} : chirurgien-dentiste omnipraticien uniquement`
                : ['CSD', 'VSD', 'ACD'].includes(c) && !['ODF', 'CO', 'MBD'].includes(r.spe)
                  ? `${c} : chirurgien-dentiste spécialiste qualifié uniquement`
                  : ['G', 'VG'].includes(c) && r.spe !== 'MG'
                    ? `${c} : médecin généraliste uniquement`
                    : null;
      if (bad) emit(r, bad);
    }
  }),

  rule('N3', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      if (r.nomenc === 'CCAM' && startsAny(r.code, ctx.lists.dent) && !r.dent)
        emit(r, `${r.code} sans n° de dent ni localisation`);
      if (r.dent && !r.dl.every(validTooth)) emit(r, `Localisation « ${r.dent} » non conforme ISO 3950`);
    }
    for (const r of ctx.rows) {
      if (r.dl.length > 16)
        emit(r, `${r.dl.length} localisations : 16 au maximum, regrouper en sextant, quadrant ou arcade`);
    }
  }),

  rule(
    'N4',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (r.mods.length > 4) emit(r, `${r.mods.length} modificateurs (4 maximum)`);
        const unk = r.mods.filter((x) => !ctx.refs.l.mods.has(x));
        if (unk.length) emit(r, `Inconnu : ${unk.join(', ')}`);
      }
    },
    ['modif'],
  ),

  rule(
    'N10',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows)
        if (r.mods.length && r.nomenc !== 'CCAM') emit(r, `Modificateur ${r.mods.join('')} sur ${r.code}`);
    },
    ['modif'],
  ),

  rule(
    'N5',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (!r.mods.includes('N')) continue;
        const perm = r.dl.length && PERMANENT.test(r.dl[0]!);
        if (r.age === null || r.age >= 13 || !perm) emit(r, `Âge ${r.age ?? '?'} ans, dent ${r.dent || '?'}`);
      }
    },
    ['modif'],
  ),

  rule(
    'N6',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (!r.mods.includes('9')) continue;
        const mx = cohortMax(r.D);
        if (r.age === null || r.age < 1 || r.age > mx) {
          emit(r, `Âge ${r.age ?? 'inconnu'} ans (cohorte 1–${mx} ans en ${r.D ? r.D.slice(0, 4) : ''})`);
        }
      }
    },
    ['modif'],
  ),

  rule(
    'N7',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (r.mods.includes('E') && (r.age === null || r.age >= 5))
          emit(r, `E (radio < 5 ans) avec un patient de ${r.age ?? '?'} ans`);
        if (r.mods.includes('A') && (r.age === null || (r.age >= 4 && r.age <= 80))) {
          emit(r, `A (anesthésie < 4 ans ou > 80 ans) avec un patient de ${r.age ?? '?'} ans`);
        }
      }
    },
    ['modif'],
  ),

  rule(
    'N8',
    'seance',
    (ctx, emit) => {
      for (const g of ctx.groups) {
        const urg = g.flatMap((x) => x.mods.filter((m) => 'OUPSF'.includes(m)));
        if (urg.length > 1)
          emit(g[0]!, `${urg.join(', ')} : une seule majoration d’urgence par patient et par praticien`);
      }
    },
    ['modif'],
  ),

  rule(
    'N9',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (r.mods.includes('U') && r.heure) {
          const h = Number.parseInt(r.heure, 10);
          if (h >= 8 && h < 20) emit(r, `U facturé à ${r.heure} (20 h – 8 h attendu)`);
        }
        if (r.mods.includes('F') && r.D && dayOfWeek(r.D) !== 0 && !isHoliday(r.D))
          emit(r, `F facturé un jour ouvré (${fd(r.D)})`);
      }
    },
    ['modif'],
  ),

  rule(
    'N11',
    'ligne',
    (ctx, emit) => {
      for (const r of ctx.rows) {
        if (r.mods.includes('K') && ctx.refs.l.specialitesDentaires.includes(r.spe) && r.spe !== 'CO')
          emit(r, `Praticien ${r.spe}`);
      }
    },
    ['modif'],
  ),

  rule('N12', 'ligne', (ctx, emit) => {
    if (!ctx.refs.ccam) return;
    for (const r of ctx.rows) {
      if (r.nomenc !== 'CCAM' || !r.code || ctx.refs.ccam.has(r.code)) continue;
      emit(
        r,
        `${r.code}${r.libelle ? ' – ' + r.libelle.slice(0, 70) : ''} absent de la CCAM ${ctx.refs.ccamLabel}`,
      );
    }
  }),

  rule('N13', 'ligne', (ctx, emit) => {
    for (const r of ccamRows(ctx)) {
      const f = r.f!;
      if (r.mods.length) {
        const bad = r.mods.filter((x) => !f.mods.includes(x));
        if (bad.length) {
          emit(
            r,
            `${bad.join(', ')} non prévu pour ${r.code}${f.mods.length ? ' (autorisés : ' + f.mods.join(', ') + ')' : ' (aucun modificateur autorisé)'}`,
          );
        }
      }
    }
    for (const r of ccamRows(ctx)) {
      const im = r.kMod;
      if (im && im.length && im.some((x) => !r.f!.mods.includes(x))) {
        emit(r, `Montant correspondant au modificateur ${im.join('+')}, non prévu pour ${r.code}`);
      }
    }
  }),

  rule(
    'N14',
    'ligne',
    (ctx, emit) => {
      for (const r of ccamRows(ctx)) {
        const f = r.f!;
        const b = num(r.base);
        if (f.tarif !== null && f.tarif > 0 && b !== null && b > 0 && r.k === null) {
          emit(
            r,
            `Base ${fx(b)} € pour un tarif CCAM de ${fx(f.tarif)} €${r.mods.length ? ' (modificateurs ' + r.mods.join('') + ')' : ''} – ${f.lib.slice(0, 60)}`,
          );
        }
      }
    },
    ['base'],
  ),

  ...(['N18', 'N20'] as const).map((id) =>
    rule(
      id,
      'ligne',
      (ctx, emit) => {
        for (const r of ccamRows(ctx)) {
          const f = r.f!;
          if (
            f.tarif !== null &&
            f.tarif > 0 &&
            (num(r.nr) || 0) > 0 &&
            num(r.base) === 0 &&
            (f.rsc ? 'N20' : 'N18') === id
          ) {
            emit(
              r,
              `${r.code} : tarif CCAM ${fx(f.tarif)} €, facturé en non remboursable${f.rsc ? ' (acte remboursable sous conditions : NR admis si les conditions ne sont pas remplies)' : ''}`,
            );
          }
        }
      },
      ['nr'],
    ),
  ),

  rule('N19', 'ligne', (ctx, emit) => {
    for (const r of ccamRows(ctx)) {
      const im = r.kMod;
      if (!im) continue;
      if (im.includes('N') && !(r.age !== null && r.age < 13 && r.dl.length && PERMANENT.test(r.dl[0]!))) {
        emit(
          r,
          `Montant correspondant au modificateur N (+15,7 %) pour un patient de ${r.age ?? '?'} ans, dent ${r.dent || '?'}`,
        );
      }
      const mx = cohortMax(r.D);
      if (im.includes('9') && !(r.age !== null && r.age >= 1 && r.age <= mx)) {
        emit(r, `Montant correspondant au modificateur 9 (+30 %) pour un patient de ${r.age ?? '?'} ans`);
      }
    }
  }),

  rule('N21', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const m9 = r.mods.includes('9') || (r.kMod ?? []).includes('9');
      if (m9 && r.nomenc === 'CCAM' && !ctx.refs.l.mod9.has(r.code)) {
        emit(
          r,
          `${r.code}${r.f ? ' – ' + r.f.lib.slice(0, 60) : ''} : hors liste des soins conservateurs éligibles au modificateur 9`,
        );
      }
    }
  }),

  rule('N22', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const s = ctx.refs.l.codesSupprimes[r.code];
      if (s) emit(r, `${r.code} ${s}`);
    }
  }),

  rule('N15', 'jour', (ctx, emit) => {
    for (const [ps, L] of groupBy(ctx.rows, (r) => r.praticien)) {
      const omni = L.find((x) => ['CD', 'VD'].includes(x.code));
      const spec = L.find(
        (x) =>
          (x.code === 'Z' && !['MG', 'MS', 'STOMATO'].includes(x.spe)) ||
          ['CSD', 'VSD', 'ACD'].includes(x.code),
      );
      if (omni && spec && !ctx.params.specialties[ps]) {
        emit(
          spec,
          `${ps} facture ${omni.code} et ${spec.code}${spec.coef ? ' ' + spec.coef : ''} : préciser sa qualification dans Paramètres (Z dentaire réservé aux spécialistes qualifiés en ODF)`,
        );
      }
    }
  }),

  ...(['NT1', 'NT2'] as const).map((id) =>
    rule(id, 'ligne', (ctx, emit) => {
      for (const r of ctx.rows) {
        if (r.cancel || r.avoir || !r.D) continue;
        const v = ngapTariff(ctx, r.code, r.D);
        if (v === null) continue;
        const k = r.coefN !== null && r.coefN > 0 ? r.coefN : 1;
        const att = Math.round(v * k * 100) / 100;
        const b = ctx.has('base') ? num(r.base) : null;
        const m = num(r.montant);
        if (b !== null && b > 0 && Math.abs(b - att) > 0.011) {
          if (id === 'NT1') {
            emit(
              r,
              `${r.code}${k !== 1 ? ' ' + k : ''} : base ${fx(b)} € au lieu de ${fx(att)} € (${fx(v)} €${k !== 1 ? ' × ' + k : ''} au ${formatFr(r.D)})`,
            );
          }
        } else if (b === null && m !== null && m > 0 && m < att - 0.011 && id === 'NT2') {
          emit(r, `${r.code}${k !== 1 ? ' ' + k : ''} : ${fx(m)} € facturés pour un tarif de ${fx(att)} €`);
        }
      }
    }),
  ),
];
