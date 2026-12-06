// Extrait les référentiels codés en dur dans le legacy v1.6 vers des fichiers de données datés
// et sourcés dans data-seed/. Le legacy n'est PAS modifié (lecture seule).
//
//   ngap.json             NGAP du 16/11/2026 (actes + lettres clés)
//   tarifs-ngap.json      valeurs datées des lettres clés (NGT) et leurs sources (NGTSRC)
//   hlf.json              plafonds HLF 2026 (MEMO2026.hlf)
//   c2s-dentaire.json     tarifs maximum C2S dentaires 2026 (MEMO2026.c2s)
//   c2s-odf.json          tarifs C2S orthodontie (C2SODF + plafond 381,12 € codé en dur)
//   ccam-types-actes.json type d'acte CCAM (champ « mod » de legacy/ccam.json : E, S, I, R…)
//
// Usage : node scripts/extract-legacy-referentiels.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'legacy', 'controle-facturation.html'), 'utf8');
const out = join(root, 'data-seed');
mkdirSync(out, { recursive: true });
const LEGACY = 'legacy/controle-facturation.html (v1.6)';

/**
 * Littéral JavaScript `const NOM=…;` (ou `…,NOM=…`) du legacy, évalué (fichier local de confiance).
 * `scope` fournit les constantes dont dépend l'expression (ex. NGAPK = CONSULT.concat(…)).
 */
function literal(name, scope = {}) {
  const m = new RegExp(`(?:const |,)${name}=`).exec(html);
  if (!m) throw new Error(`Constante ${name} introuvable dans le legacy`);
  let i = m.index + m[0].length;
  let depth = 0;
  let inStr = null;
  const from = i;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth--;
    else if ((ch === ';' || ch === ',' || ch === '\n') && depth === 0 && i > from) break;
  }
  const value = new Function(...Object.keys(scope), `return (${html.slice(from, i)});`)(
    ...Object.values(scope),
  );
  return value instanceof Set ? [...value] : value;
}

const write = (file, data) => {
  writeFileSync(join(out, file), JSON.stringify(data, null, 1) + '\n', 'utf8');
  console.log(`  • data-seed/${file}`);
};

console.log('▶ Extraction des référentiels du legacy');

// NGAP
const ngapJson = /<script id="ngapData" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1];
const ngap = JSON.parse(ngapJson);
write('ngap.json', {
  meta: {
    name: 'ngap',
    version: ngap.version,
    effectiveDate: '2026-11-16',
    source: `NGAP en vigueur au 16/11/2026 (PDF Assurance Maladie, docs/sources/NGAP-16-11-2026.pdf), extraite de ${LEGACY}`,
  },
  actes: ngap.actes,
  lettres: ngap.lettres,
});

// Tarifs NGAP datés
const NGT = literal('NGT');
const NGTSRC = literal('NGTSRC');
const tarifs = Object.entries(NGT).flatMap(([code, list]) =>
  list.map(([effectiveDate, value]) => ({ code, effectiveDate, value })),
);
write('tarifs-ngap.json', {
  meta: {
    name: 'tarifs-ngap',
    version: tarifs
      .map((t) => t.effectiveDate)
      .sort()
      .at(-1),
    effectiveDate: null,
    source: `${NGTSRC} — extrait de ${LEGACY}`,
  },
  sources: NGTSRC.split(' ; ').map((s) => s.replace(/\.$/, '')),
  tarifs,
});

// Mémo 2026 : plafonds HLF et tarifs C2S dentaires
const MEMO = literal('MEMO2026');
write('hlf.json', {
  meta: {
    name: 'hlf',
    version: '2026',
    effectiveDate: '2026-01-01',
    source: `Convention dentaire, annexe V (honoraires limites de facturation au 1er janvier 2026), mémo Assurance Maladie « Ce qui change au 1er janvier 2026 » (docs/sources/memo-dentiste-ce-qui-change-2026.pdf) — extrait de ${LEGACY}`,
  },
  plafonds: Object.entries(MEMO.hlf).map(([code, [panier, plafond]]) => ({ code, panier, plafond })),
});
write('c2s-dentaire.json', {
  meta: {
    name: 'c2s-dentaire',
    version: '2026',
    effectiveDate: '2026-01-01',
    source: `Convention dentaire, annexe XVIII (tarifs C2S au 1er janvier 2026), même mémo — extrait de ${LEGACY}`,
  },
  tarifs: Object.entries(MEMO.c2s).map(([code, [codification, tarifResponsabilite, tarifMaximum]]) => ({
    code,
    codification,
    tarifResponsabilite,
    tarifMaximum,
  })),
});

// C2S orthodontie
const C2SODF = literal('C2SODF');
write('c2s-odf.json', {
  meta: {
    name: 'c2s-odf',
    version: '2024-02-23',
    effectiveDate: '2024-02-23',
    source: `Arrêté du 23 février 2024 (panier C2S, orthopédie dento-faciale ; docs/sources/tarifs-orthodontie-C2S.pdf) — extrait de ${LEGACY}`,
  },
  tarifs: Object.entries(C2SODF).map(([coef, [tarifResponsabilite, tarifMaximum, libelle]]) => ({
    coef: Number(coef),
    tarifResponsabilite,
    tarifMaximum,
    libelle,
  })),
  preChirurgieOu16Ans: {
    coef: 90,
    tarifMaximum: 381.12,
    note: 'Valeur codée en dur dans le legacy (règle C6), source à confirmer : voir docs/QUESTIONS-METIER.md Q4.',
  },
});

// Types d'actes CCAM (champ « mod » du legacy, absent du fichier ameli : voir Q14)
const ccam = JSON.parse(readFileSync(join(root, 'legacy', 'ccam.json'), 'utf8'));
const parCode = {};
const bySp = new Map();
for (const [code, a] of Object.entries(ccam.codes)) {
  const sp = a[3];
  const mod = a[10] || '';
  if (mod) parCode[code] = mod;
  if (!bySp.has(sp)) bySp.set(sp, new Set());
  bySp.get(sp).add(mod);
}
const parRubrique = {};
for (const [sp, mods] of bySp) if (mods.size === 1 && [...mods][0]) parRubrique[sp] = [...mods][0];
write('ccam-types-actes.json', {
  meta: {
    name: 'ccam-types-actes',
    version: ccam.v,
    effectiveDate: null,
    source: `Champ « type d'acte » de legacy/ccam.json (CCAM v${ccam.v}), produit par l'outil de conversion du legacy ; absent du fichier ameli (Q14)`,
  },
  legende: {
    E: 'échographie',
    S: 'scanographie',
    I: 'IRM',
    R: 'radiologie conventionnelle',
    N: 'endoscopie',
    L: 'médecine nucléaire',
    V: 'radiologie vasculaire et interventionnelle',
    P: 'anatomie et cytologie pathologiques',
    M: 'électromyographie et explorations neurophysiologiques',
    T: 'radiothérapie',
  },
  parCode,
  parRubrique,
});

// Listes et tables utilisées par les règles (codes, modificateurs, cumuls, âges, professions…)
const CONSULT = literal('CONSULT');
const LPROF = literal('LPROF');
const MAJ = literal('MAJ');
const TELE = literal('TELE');
write('listes-regles.json', {
  meta: {
    name: 'listes-regles',
    version: '1.6',
    effectiveDate: null,
    source: `Constantes du moteur de règles du legacy (NGAP annexe 2, Liste des actes III-2 / III-3, mémo dentaire 2026) — extraites de ${LEGACY}`,
  },
  parametresParDefaut: literal('DEF'),
  modificateurs: literal('MODS'),
  modificateursPourcentage: literal('MODPCT'),
  modificateursMontantFixe: literal('MODFIX'),
  modificateur9Eligibles: literal('MOD9'),
  codesSupprimes: literal('SUPPR'),
  associationsDentairesRubriques: literal('GSP'),
  associationsDentairesCodes: literal('GCODES'),
  autoAssociables100: literal('SELF100'),
  autoAssociablesDeuxArcades: literal('SELF2ARC'),
  autoAssociablesDeuxArcadesExclus: literal('SELF2EXC'),
  cumulConsultation: literal('CUMUL'),
  agesLettres: literal('AGEL'),
  lettresProfessions: LPROF,
  actesMultiplesArt11B: literal('L11B'),
  consultations: CONSULT,
  majorations: MAJ,
  teleconsultations: TELE,
  lettresConnues: literal('NGAPK', { CONSULT, LPROF, MAJ, TELE }),
  specialitesDentaires: literal('DENTISTE'),
  specialitesMedicales: literal('MEDECIN'),
  professionsParamedicales: literal('PARAMED'),
  coefficientsTO: literal('TOCOEF'),
});

console.log('✔ Terminé');
