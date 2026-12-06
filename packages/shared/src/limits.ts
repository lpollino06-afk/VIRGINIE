/**
 * Limites connues du contrôle, conservées telles quelles depuis la v1.6
 * (Annexe B du cahier des charges) et affichées dans l'écran « À propos ».
 */
export const KNOWN_LIMITS = [
  {
    title: 'Consultations CS / C et DROM',
    detail:
      'Les montants des consultations CS / C (variables selon la spécialité et le secteur) et les tarifs des DROM ne sont pas contrôlés.',
  },
  {
    title: 'Conditions médicales',
    detail: 'Les conditions de remboursement et les indications médicales ne se lisent pas dans l’export.',
  },
  {
    title: 'Période postopératoire',
    detail: 'La période postopératoire n’est pas fournie par le fichier CCAM.',
  },
  {
    title: 'Notes CCAM',
    detail: 'Les notes CCAM en texte libre ne sont pas toutes traduites en règles.',
  },
  {
    title: 'Données absentes de l’export Veasy',
    detail:
      'Modificateurs, codes association, accord préalable, devis, médecin traitant et secteur ne figurent pas dans l’export Veasy : les règles qui en ont besoin restent des alertes « à vérifier ».',
  },
  {
    title: 'Jours fériés',
    detail: 'Les jours fériés pris en compte sont ceux de la métropole (hors Alsace-Moselle et DROM).',
  },
] as const;
