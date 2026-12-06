/**
 * Référentiels utilisés par le moteur, sous forme typée et indexée.
 * Le moteur ne lit aucun fichier : l'appelant (serveur, tests) lui fournit ces données,
 * issues de data-seed/ et de la base.
 */

/** Code CCAM (format du legacy `fromEmbedded`). */
export interface CcamEntry {
  lib: string;
  tarif: number | null;
  t2: number | null;
  /** Sous-paragraphe (rubrique), ex. « 07.02.02.05 ». */
  sp: string;
  /** Remboursable sous conditions. */
  rsc: boolean;
  /** Soumis à accord préalable. */
  ap: boolean;
  exo: string;
  grp: string;
  mods: string[];
  /** Gestes complémentaires autorisés. */
  gc: string[];
  notes: string;
  /** Type d'acte : E échographie, S scanner, I IRM, R radio, N endoscopie, L, V, P, M, T. */
  mod: string;
}

/** Tuple compact de data-seed/ccam-vXX.json. */
export type CcamTuple = [
  string,
  number | null,
  number | null,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export interface NgapActe {
  lc: string;
  alt?: string;
  coef: number | null;
  ap?: boolean;
  lib: string;
}

/** Listes et tables des règles (data-seed/listes-regles.json). */
export interface ListesRegles {
  parametresParDefaut: Record<string, unknown>;
  modificateurs: string[];
  modificateursPourcentage: Record<string, number>;
  modificateursMontantFixe: Record<string, number>;
  modificateur9Eligibles: string[];
  codesSupprimes: Record<string, string>;
  associationsDentairesRubriques: string[];
  associationsDentairesCodes: string[];
  autoAssociables100: string[];
  autoAssociablesDeuxArcades: string[];
  autoAssociablesDeuxArcadesExclus: string[];
  cumulConsultation: Record<string, [number, string[] | null]>;
  agesLettres: Record<string, [number, number]>;
  lettresProfessions: Record<string, string>;
  actesMultiplesArt11B: string[];
  consultations: string[];
  majorations: string[];
  teleconsultations: string[];
  lettresConnues: string[];
  specialitesDentaires: string[];
  specialitesMedicales: string[];
  professionsParamedicales: string[];
  coefficientsTO: number[];
}

/** Données brutes fournies au moteur (format data-seed). */
export interface RawReferentiels {
  ccam: { v: string; codes: Record<string, CcamTuple> } | null;
  /** Libellé de la CCAM pour les messages (« v84 » ou « importée (fichier.xls) »). */
  ccamLabel?: string;
  ngap: { actes: NgapActe[]; lettres: { lc: string }[] };
  /** Tarifs NGAP datés : code → [[date d'effet, valeur], …] triés par date. */
  tarifsNgap: Record<string, [string, number][]>;
  /** Plafonds HLF : code → [panier, plafond]. */
  hlf: Record<string, [string, number]>;
  /** Tarifs C2S dentaires : code → [codification, tarif de responsabilité, tarif maximum]. */
  c2s: Record<string, [string, number, number]>;
  /** Tarifs C2S orthodontie : coefficient TO → [tarif de responsabilité, maximum, libellé]. */
  c2sOdf: Record<string, [number, number, string]>;
  /** Maximum C2S du TO 90 en pré-chirurgie ou après 16 ans (C6). */
  c2sOdfPreChirurgie: number;
  listes: ListesRegles;
}

/** Référentiels indexés, prêts pour les règles. */
export interface Referentiels {
  ccam: Map<string, CcamEntry> | null;
  ccamLabel: string;
  /** Lettre NGAP → coefficients prévus (lettre et lettre alternative). */
  ngapCoefs: Map<string, Set<number>>;
  /** Lettres clés de l'annexe 2. */
  ngapLetters: Set<string>;
  ngapActes: NgapActe[];
  tarifsNgap: Map<string, [string, number][]>;
  hlf: Map<string, [string, number]>;
  c2s: Map<string, [string, number, number]>;
  c2sOdf: Map<number, [number, number, string]>;
  c2sOdfPreChirurgie: number;
  l: ListesRegles & {
    mods: Set<string>;
    mod9: Set<string>;
    gcodes: Set<string>;
    self2exc: Set<string>;
  };
}

export const ccamFromTuple = (a: CcamTuple): CcamEntry => ({
  lib: a[0],
  tarif: a[1],
  t2: a[2],
  sp: a[3],
  rsc: a[4].includes('R'),
  ap: a[4].includes('A'),
  exo: a[5],
  grp: a[6],
  mods: a[7] ? a[7].split('') : [],
  gc: a[8] ? a[8].split(' ') : [],
  notes: a[9] || '',
  mod: a[10] || '',
});

export function buildReferentiels(raw: RawReferentiels): Referentiels {
  const ccam = raw.ccam
    ? new Map(Object.entries(raw.ccam.codes).map(([c, a]) => [c, ccamFromTuple(a)] as const))
    : null;
  const ngapCoefs = new Map<string, Set<number>>();
  for (const a of raw.ngap.actes) {
    for (const l of [a.lc, a.alt].filter((x): x is string => !!x)) {
      if (!ngapCoefs.has(l)) ngapCoefs.set(l, new Set());
      ngapCoefs.get(l)!.add(a.coef as number);
    }
  }
  const l = raw.listes;
  return {
    ccam,
    ccamLabel: raw.ccamLabel ?? (raw.ccam ? `v${raw.ccam.v}` : ''),
    ngapCoefs,
    ngapLetters: new Set(raw.ngap.lettres.map((x) => x.lc.toUpperCase())),
    ngapActes: raw.ngap.actes,
    tarifsNgap: new Map(Object.entries(raw.tarifsNgap)),
    hlf: new Map(Object.entries(raw.hlf)),
    c2s: new Map(Object.entries(raw.c2s)),
    c2sOdf: new Map(Object.entries(raw.c2sOdf).map(([k, v]) => [Number(k), v] as const)),
    c2sOdfPreChirurgie: raw.c2sOdfPreChirurgie,
    l: {
      ...l,
      mods: new Set(l.modificateurs),
      mod9: new Set(l.modificateur9Eligibles),
      gcodes: new Set(l.associationsDentairesCodes),
      self2exc: new Set(l.autoAssociablesDeuxArcadesExclus),
    },
  };
}
