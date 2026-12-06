/**
 * Antécédents (2 règles propres à la refonte, absentes du legacy) : confrontation des actes du
 * jour au dossier patient (fichier d'antécédents du centre).
 *
 * Le format du fichier et les règles exactes restent à préciser (docs/QUESTIONS-METIER.md, Q18
 * et Q19) : les mots recherchés sont réglables par centre (Paramètres > Antécédents).
 * Sans fichier d'antécédents, ces règles ne produisent rien.
 */
import { describeAntecedent, keywordList, matchKeyword } from '../antecedents.js';
import { fd } from '../context.js';
import { startsAny } from '../helpers.js';
import type { Category, Severity } from '../model.js';
import { isExtractionCode, ON_TOOTH_FAMILIES } from './historique.js';
import { rule, type RuleImpl } from './rule.js';

/** Métadonnées (même forme que le catalogue officiel docs/catalogue-regles.json). */
export const REFONTE_CATALOGUE: {
  id: string;
  categorie: Category;
  gravite: Severity;
  libelle: string;
  source: string;
  actif_par_defaut: boolean;
}[] = [
  {
    id: 'AT1',
    categorie: 'Antécédents',
    gravite: 'alerte',
    libelle: 'Acte sur une dent notée absente ou extraite dans le dossier patient',
    source: 'Dossier patient (fichier d’antécédents du centre) ; mêmes actes que H1',
    actif_par_defaut: true,
  },
  {
    id: 'AT2',
    categorie: 'Antécédents',
    gravite: 'info',
    libelle: 'Antécédent médical à rapprocher de la facturation',
    source: 'Dossier patient (fichier d’antécédents du centre) ; mots choisis par le centre',
    actif_par_defaut: true,
  },
];

const MAX_LISTED = 3;

export const antecedentsRules: RuleImpl[] = [
  /**
   * AT1 : acte sur une dent (mêmes familles que H1) alors qu'un antécédent ANTÉRIEUR (ou non daté)
   * note cette dent absente : mot de la liste « dent absente », ou code d'avulsion.
   */
  rule('AT1', 'patient', (ctx, emit) => {
    if (!ctx.antecedents.size) return;
    const keywords = keywordList(ctx.params.absentKeywords);
    for (const r of ctx.rows) {
      if (!r.dl.length || !startsAny(r.code, ON_TOOTH_FAMILIES)) continue;
      const list = ctx.antecedents.get(r.patient);
      if (!list) continue;
      for (const tooth of r.dl.filter((d) => /^[1-8][1-8]$/.test(d))) {
        const a = list.find(
          (x) =>
            x.teeth.includes(tooth) &&
            (!x.date || !r.D || x.date < r.D) &&
            (matchKeyword(x, keywords) !== null || isExtractionCode(x.code, ctx.refs.ccam)),
        );
        if (a) {
          emit(
            r,
            `${r.code} dent ${tooth} : dent notée absente au dossier patient${a.date ? ` le ${fd(a.date)}` : ''} (« ${describeAntecedent(a)} »)`,
          );
          break;
        }
      }
    }
  }),

  /** AT2 : le patient a au dossier un antécédent contenant un mot de la liste du centre (une fois par patient). */
  rule('AT2', 'patient', (ctx, emit) => {
    if (!ctx.antecedents.size) return;
    const keywords = keywordList(ctx.params.flagKeywords);
    if (!keywords.length) return;
    const seen = new Set<string>();
    for (const r of ctx.rows) {
      if (!r.patient || seen.has(r.patient)) continue;
      seen.add(r.patient);
      const hits = (ctx.antecedents.get(r.patient) ?? []).filter((a) => matchKeyword(a, keywords) !== null);
      if (!hits.length) continue;
      const listed = hits
        .slice(0, MAX_LISTED)
        .map((a) => `« ${describeAntecedent(a)} »${a.date ? ` (${fd(a.date)})` : ''}`)
        .join(', ');
      const more = hits.length > MAX_LISTED ? ` et ${hits.length - MAX_LISTED} autre(s)` : '';
      emit(r, `Antécédent au dossier à rapprocher de la facturation : ${listed}${more}`);
    }
  }),
];
