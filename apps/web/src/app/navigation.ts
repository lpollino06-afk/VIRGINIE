import {
  BookOpenText,
  ClipboardCheck,
  Database,
  HeartPulse,
  History,
  House,
  Info,
  ListChecks,
  ScanSearch,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Description courte (info-bulle quand la barre est repliée). */
  hint: string;
}

/** Écrans de l'application, dans l'ordre de la barre latérale. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Accueil', icon: House, hint: 'Suivi des extracts du jour, par centre' },
  {
    to: '/controle',
    label: 'Contrôle du jour',
    icon: ClipboardCheck,
    hint: 'Importer et contrôler l’export du jour',
  },
  {
    to: '/verifier',
    label: 'Vérifier un acte',
    icon: ScanSearch,
    hint: 'Vérifier un acte avant de le facturer',
  },
  {
    to: '/donnees',
    label: 'Données importées',
    icon: Database,
    hint: 'Lignes importées et colonnes reconnues',
  },
  {
    to: '/nomenclatures',
    label: 'Nomenclatures',
    icon: BookOpenText,
    hint: 'CCAM, NGAP, tarifs et plafonds',
  },
  { to: '/historique', label: 'Historique patients', icon: History, hint: 'Actes des exports précédents' },
  {
    to: '/antecedents',
    label: 'Antécédents',
    icon: HeartPulse,
    hint: 'Dossier patient : antécédents confrontés à la facturation',
  },
  { to: '/regles', label: 'Règles', icon: ListChecks, hint: 'Catalogue des règles de contrôle' },
  { to: '/parametres', label: 'Paramètres', icon: Settings, hint: 'Centres, dossiers, praticiens' },
];

export const FOOTER_NAV: NavItem[] = [
  { to: '/a-propos', label: 'À propos', icon: Info, hint: 'Version, données, limites connues' },
];
