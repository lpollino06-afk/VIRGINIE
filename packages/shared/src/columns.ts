/**
 * Champs normalisés d'un export et alias d'en-têtes reconnus automatiquement.
 *
 * Repris À L'IDENTIQUE du legacy v1.6 (constante `F`, cf. docs/ANALYSE-LEGACY.md §2.2) :
 * mêmes champs, mêmes alias, même règle de rapprochement. Toute modification change
 * les résultats du contrôle et doit être documentée.
 */

export const FIELDS = [
  ['date', 'Date des soins (date de l’acte)', 'date_acte,date,date_soins,date_des_soins', true],
  ['dateFact', 'Date de facture', 'date_de_facture,date_facture', false],
  ['heure', 'Heure', 'heure,heure_acte', false],
  ['praticien', 'Praticien', 'praticien,medecin,dentiste,ps,executant', true],
  ['spe', 'Spécialité (OMNI, ODF, CO, MBD, MG, PED, PSY, CARDIO…)', 'specialite,spe,qualification', false],
  ['centre', 'Centre', 'centre,site', false],
  [
    'patient',
    'N° dossier patient',
    'n_dossier_patient,dossier,patient,id_patient,num_dossier,n_dossier',
    true,
  ],
  ['nom', 'Nom patient', 'nom,nom_patient,patient_nom', false],
  ['ddn', 'Date de naissance', 'ddn,date_naissance,naissance,date_de_naissance', false],
  ['nir', 'NIR', 'n_securite_sociale,nir,num_ss,secu,insee,n_ss,numero_ss', false],
  ['nature', 'Nature (F facture / A avoir)', 'nature', false],
  ['numFact', 'N° facture', 'n_facture,num_facture,numero_facture', false],
  ['numAvoir', 'N° avoir', 'n_avoir,num_avoir', false],
  ['typeFact', 'Type de facture (FSE, FSP…)', 'type_de_facture,type_facture', false],
  ['modeFact', 'Mode de facture (sécurisé, dégradé…)', 'mode_de_facture,mode_facture', false],
  ['amoFin', 'Fin des droits AMO', 'fin_droits_amo,droits_amo,amo_fin,fin_amo', false],
  ['amc', 'Mutuelle (AMC)', 'nom_amc,mutuelle,amc,complementaire,organisme_amc', false],
  [
    'amcNum',
    'N° adhérent AMC',
    'n_adherent_amc,num_amc,adherent,n_adherent,num_adherent,numero_adherent',
    false,
  ],
  ['amcFin', 'Fin des droits AMC', 'fin_droits_amc,amc_fin,fin_amc', false],
  ['tp', 'Tiers payant (AMO, AMO+AMC, NON)', 'tiers_payant,tp', false],
  ['nomenc', 'Nomenclature (CCAM / NGAP)', 'nomenclature,type_acte', false],
  ['code', 'Code acte ou lettre clé', 'code_acte,code,acte,lettre_cle,cotation', true],
  ['libelle', 'Libellé de l’acte', 'libelle_acte,libelle', false],
  ['coef', 'Coefficient NGAP', 'coefficient_lettre_cle,coef,coefficient', false],
  ['prixU', 'Prix unitaire', 'prix_unitaire', false],
  ['dent', 'Dent / localisation (ISO 3950)', 'dents,dent,localisation,numero_dent', false],
  ['modif', 'Modificateurs', 'modificateurs,modif,modificateur', false],
  ['assoc', 'Code association', 'association,code_association,assoc', false],
  ['montant', 'Montant facturé', 'honoraire_facture,montant,honoraires,montant_facture,total', false],
  ['base', 'Base de remboursement', 'brss_facture,base,base_remboursement,br,brss', false],
  ['depass', 'Dépassement', 'depassement', false],
  ['motifDep', 'Motif de dépassement', 'motif_de_depassement', false],
  ['nr', 'Non remboursable (NR)', 'nr', false],
  ['famille', 'Famille / regroupement', 'code_comptable,famille_acte', false],
  ['pAmo', 'Part AMO', 'part_ro,part_amo', false],
  ['pAmc', 'Part AMC', 'part_rc,part_amc', false],
  ['pPat', 'Part patient', 'part_patient,reste_a_charge,rac', false],
  ['ap', 'Date accord préalable', 'date_ap,accord_prealable,date_accord', false],
  ['debutOdf', 'Début du traitement ODF', 'debut_odf,debut_traitement,date_debut_odf', false],
  ['semestre', 'N° semestre ODF', 'semestre,semestre_odf', false],
  ['denture', 'Denture (lactéale, mixte, permanente)', 'denture', false],
  ['chir', 'ODF pré-chirurgicale (O/N)', 'pre_chirurgie,chirurgie_orthognatique,chir', false],
  ['devis', 'Devis signé (O/N)', 'devis,devis_signe', false],
  ['consent', 'Consentement (O/N)', 'consentement,consent', false],
  ['cr', 'Compte rendu (O/N)', 'compte_rendu,cr', false],
  ['regule', 'Urgence régulée SAS/15 (O/N)', 'regule,urgence_regulee,sas', false],
  ['handicap', 'Handicap AEEH/PCH (O/N)', 'handicap,aeeh,pch', false],
  ['just', 'Justification au dossier (O/N)', 'justification,justif', false],
] as const;

export type FieldKey = (typeof FIELDS)[number][0];
export const FIELD_KEYS: FieldKey[] = FIELDS.map((f) => f[0]);
export const REQUIRED_FIELDS: FieldKey[] = FIELDS.filter((f) => f[3]).map((f) => f[0]);
export const FIELD_LABELS = Object.fromEntries(FIELDS.map((f) => [f[0], f[1]])) as Record<FieldKey, string>;

/** Correspondance champ → en-tête du fichier (champ absent = colonne non trouvée). */
export type ColumnMapping = Partial<Record<FieldKey, string>>;

/** Correction manuelle : champ → en-tête choisi, ou null pour « ne pas utiliser ». */
export type MappingOverrides = Partial<Record<FieldKey, string | null>>;

/**
 * Normalisation d'un en-tête (legacy `norm`) : sans accents, minuscules,
 * tout caractère non alphanumérique → « _ », sans « _ » de bord.
 * « N° dossier patient » → « n_dossier_patient ».
 */
export const normHeader = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/**
 * Rapprochement automatique (legacy `mapCols`) : pour chaque champ, le PREMIER en-tête
 * du fichier (dans l'ordre du fichier) dont la forme normalisée est un alias du champ.
 * Les corrections manuelles s'appliquent ensuite, si l'en-tête choisi existe dans le fichier.
 */
export function mapColumns(headers: readonly string[], overrides: MappingOverrides = {}): ColumnMapping {
  const normalized = headers.map((h) => [h, normHeader(h)] as const);
  const mapping: ColumnMapping = {};
  for (const [key, , aliases] of FIELDS) {
    const list = aliases.split(',');
    const found = normalized.find(([, n]) => list.includes(n));
    if (found) mapping[key] = found[0];
  }
  for (const [key, header] of Object.entries(overrides) as [FieldKey, string | null][]) {
    if (header === null) delete mapping[key];
    else if (headers.includes(header)) mapping[key] = header;
  }
  return mapping;
}

/** Champs indispensables absents du rapprochement. */
export const missingRequired = (mapping: ColumnMapping): FieldKey[] =>
  REQUIRED_FIELDS.filter((k) => mapping[k] === undefined);

/** En-têtes du fichier qui ne correspondent à aucun champ. */
export const unmappedHeaders = (headers: readonly string[], mapping: ColumnMapping): string[] => {
  const used = new Set(Object.values(mapping));
  return headers.filter((h) => !used.has(h));
};

/** Profil de correspondance : Veasy reconnu à ses colonnes caractéristiques, sinon générique. */
export function detectProfile(headers: readonly string[]): 'veasy' | 'generique' {
  const n = new Set(headers.map(normHeader));
  const veasy = [
    'n_dossier_patient',
    'honoraire_facture',
    'brss_facture',
    'code_acte',
    'coefficient_lettre_cle',
  ];
  return veasy.filter((h) => n.has(h)).length >= 3 ? 'veasy' : 'generique';
}

export const PROFILE_LABELS: Record<string, string> = {
  veasy: 'Veasy (Visiodent)',
  generique: 'Autre logiciel',
};
