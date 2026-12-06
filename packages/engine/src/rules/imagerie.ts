/**
 * Imagerie (10 règles) : échographie, guidage, scanographie, IRM, endoscopies ORL, radiologie,
 * médecine nucléaire, radiologie interventionnelle, actes à taux plein, anesthésie.
 * Toutes s'appuient sur le type d'acte de la CCAM (champ `mod`, cf. Q14).
 */
import type { Row, RuleContext } from '../context.js';
import { inG } from './associations.js';
import { rule, type Emit, type RuleImpl } from './rule.js';

/** Séances avec leurs actes CCAM (règles évaluées seulement si la CCAM est chargée). */
const eachCcamSeance =
  (body: (g: Row[], cc: Row[], byType: (t: string) => Row[], emit: Emit, ctx: RuleContext) => void) =>
  (ctx: RuleContext, emit: Emit) => {
    if (!ctx.refs.ccam) return;
    for (const g of ctx.groups) {
      const cc = g.filter((x) => x.nomenc === 'CCAM');
      body(g, cc, (t) => cc.filter((x) => x.f && x.f.mod === t), emit, ctx);
    }
  };

const region = (x: Row): string => {
  const ch = (x.f!.sp || '').slice(0, 2);
  return ['01', '02', '03', '11'].includes(ch)
    ? 'tête'
    : ['04', '06'].includes(ch)
      ? 'thorax'
      : ['05', '07', '08', '09'].includes(ch)
        ? 'abdomen'
        : ['13', '14'].includes(ch)
          ? 'membres'
          : 'autre';
};

const tariffedK = (x: Row): boolean => typeof x.k === 'number' && x.k > 0;

export const imagerieRules: RuleImpl[] = [
  rule(
    'IM1',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit) => {
      const ech = byType('E').filter((x) => x.code !== 'YYYY028');
      if (ech.length <= 1) return;
      const abd = ech.filter(
        (x) => /^0(7\.01\.03|8\.01\.02|9\.01\.02)/.test(x.f!.sp || '') && !/testicul|scrot/i.test(x.f!.lib),
      );
      const oth = ech.filter(
        (x) => /^1(6\.02\.01|0\.01\.01)/.test(x.f!.sp || '') || /testicul|scrot/i.test(x.f!.lib),
      );
      if (
        !(ech.length === 2 && abd.length === 1 && oth.length === 1) &&
        !(abd.length === 1 && oth.length === ech.length - 1 && ech.length <= 4)
      ) {
        emit(ech[1]!, `${ech.length} échographies : ${ech.map((x) => x.code).join(', ')}`);
      }
    }),
  ),

  rule(
    'IM2',
    'seance',
    eachCcamSeance((g, cc, _t, emit) => {
      if (!g.some((x) => x.code === 'YYYY028')) return;
      if (
        !cc.some(
          (x) =>
            x.code !== 'YYYY028' && x.f && /guidage échographique/i.test(x.f.lib + ' ' + (x.f.notes || '')),
        )
      ) {
        emit(
          g.find((x) => x.code === 'YYYY028')!,
          `YYYY028 avec ${
            cc
              .filter((x) => x.code !== 'YYYY028')
              .map((x) => x.code)
              .join(', ') || 'aucun autre acte'
          }`,
        );
      }
    }),
  ),

  rule(
    'IM3',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit) => {
      const sc = byType('S').filter((x) => !/^guidage/i.test(x.f!.lib));
      if (sc.length <= 1) return;
      const rg = sc.map(region);
      if (
        sc.length > 2 ||
        rg[0] === rg[1] ||
        rg.includes('autre') ||
        sc.some((x) => /conjoint|et de l'abdomen|thorax, de l'abdomen/i.test(x.f!.lib))
      ) {
        emit(sc[1]!, sc.map((x, i) => `${x.code} (${rg[i]})`).join(' + '));
      }
    }),
  ),

  rule(
    'IM4',
    'seance',
    eachCcamSeance((_g, cc, byType, emit) => {
      const irm = byType('I');
      if (
        irm.length > 1 ||
        (irm.length && cc.some((x) => x.f && x.f.mod !== 'I' && !/guidage/i.test(x.f.lib)))
      ) {
        emit(irm[0] ?? cc[0]!, cc.map((x) => x.code).join(' + '));
      }
    }),
  ),

  rule(
    'IM5',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit) => {
      const orl = byType('N').filter((x) => /nez|cavum|nasopharyn|larynx|pharyn/i.test(x.f!.lib));
      if (orl.length > 1) emit(orl[1]!, orl.map((x) => x.code).join(' + '));
    }),
  ),

  rule(
    'IM6',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit, ctx) => {
      const rx = byType('R').filter((x) => !inG(ctx, x.code, x.f) && tariffedK(x));
      if (rx.length > 2)
        emit(rx[2]!, `${rx.length} radiographies tarifées : ${rx.map((x) => x.code).join(', ')}`);
    }),
  ),

  rule(
    'IM7',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit) => {
      const nuc = byType('L').filter(tariffedK);
      if (nuc.length > 2)
        emit(nuc[2]!, `${nuc.length} actes de médecine nucléaire : ${nuc.map((x) => x.code).join(', ')}`);
    }),
  ),

  rule(
    'IM8',
    'seance',
    eachCcamSeance((_g, _cc, byType, emit) => {
      const rv = byType('V').filter(tariffedK);
      if (rv.length > 2)
        emit(
          rv[2]!,
          `${rv.length} actes de radiologie vasculaire ou interventionnelle : ${rv.map((x) => x.code).join(', ')}`,
        );
    }),
  ),

  rule(
    'IM9',
    'seance',
    eachCcamSeance((_g, cc, _t, emit) => {
      for (const x of cc.filter((y) => y.f && ['P', 'M', 'T', 'L', 'V'].includes(y.f.mod) && y.k === 0.5)) {
        emit(x, `${x.code} facturé à 50 % – ${x.f!.lib.slice(0, 60)}`);
      }
    }),
  ),

  rule(
    'AN1',
    'seance',
    eachCcamSeance((_g, cc, _t, emit) => {
      const an = cc.filter((x) => x.f && /^18\.01/.test(x.f.sp || ''));
      if (an.length && cc.some((x) => !an.includes(x) && x.praticien === an[0]!.praticien)) {
        emit(an[0]!, `${an[0]!.code} – ${an[0]!.f!.lib.slice(0, 60)}`);
      }
    }),
  ),
];
