import { createBrowserRouter } from 'react-router';
import { AppLayout } from './AppLayout';
import { AccueilPage } from '@/pages/AccueilPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

/**
 * Routes de l'application (les URL sont en français, lisibles).
 * L'accueil est chargé d'emblée ; les autres écrans sont chargés à la première visite
 * (fichiers séparés, ouverture plus rapide du logiciel).
 */
export const router = createBrowserRouter([
  // Rapport imprimable : sans barre latérale ni barre supérieure.
  { path: '/rapport', lazy: async () => ({ Component: (await import('@/pages/RapportPage')).RapportPage }) },
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <AccueilPage /> },
      {
        path: '/controle',
        lazy: async () => ({ Component: (await import('@/features/controle/ControlePage')).ControlePage }),
      },
      {
        path: '/verifier',
        lazy: async () => ({ Component: (await import('@/pages/VerifierPage')).VerifierPage }),
      },
      {
        path: '/donnees',
        lazy: async () => ({ Component: (await import('@/pages/DonneesPage')).DonneesPage }),
      },
      {
        path: '/nomenclatures',
        lazy: async () => ({ Component: (await import('@/pages/NomenclaturesPage')).NomenclaturesPage }),
      },
      {
        path: '/historique',
        lazy: async () => ({ Component: (await import('@/pages/HistoriquePage')).HistoriquePage }),
      },
      {
        path: '/antecedents',
        lazy: async () => ({ Component: (await import('@/pages/AntecedentsPage')).AntecedentsPage }),
      },
      { path: '/regles', lazy: async () => ({ Component: (await import('@/pages/ReglesPage')).ReglesPage }) },
      {
        path: '/parametres',
        lazy: async () => ({ Component: (await import('@/pages/ParametresPage')).ParametresPage }),
      },
      {
        path: '/a-propos',
        lazy: async () => ({ Component: (await import('@/pages/AProposPage')).AProposPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
