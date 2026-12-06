import { useCallback, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { CentreProvider } from '@/features/centres/CentreProvider';
import { ImportProvider, useImport } from '@/features/import/ImportProvider';
import { useServerEvents } from '@/api/useServerEvents';
import { useHotkeys } from '@/lib/hotkeys';
import { readPref, writePref } from '@/lib/storage';

/**
 * Cadre de l'application : barre latérale, barre supérieure, transitions entre écrans,
 * centre courant, import de fichier disponible partout (Ctrl+O), recherche (/).
 */
export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  // Après un import, on montre le contrôle (sauf si l'on est déjà sur « Données importées »).
  const onImported = useCallback(() => {
    if (location.pathname !== '/donnees' && location.pathname !== '/controle') void navigate('/controle');
  }, [location.pathname, navigate]);

  return (
    <CentreProvider>
      <ImportProvider onImported={onImported}>
        <Shell />
      </ImportProvider>
    </CentreProvider>
  );
}

function Shell() {
  const [collapsed, setCollapsed] = useState(() => readPref('cfs-sidebar', 'ouverte') === 'repliee');
  const searchRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const { chooseFile } = useImport();
  // On fige l'écran sortant pendant son animation de sortie.
  const outlet = useOutlet();
  useServerEvents();

  const toggle = (): void => {
    setCollapsed((c) => {
      writePref('cfs-sidebar', c ? 'ouverte' : 'repliee');
      return !c;
    });
  };

  useHotkeys([
    { key: '/', handler: () => searchRef.current?.focus() },
    { key: 'o', ctrl: true, allowInInput: true, handler: () => chooseFile() },
  ]);

  return (
    <div className="flex min-h-screen">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-md bg-ink px-3 py-2 text-bg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Aller au contenu
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar ref={searchRef} onImport={() => chooseFile()} />
        <main id="contenu" className="mx-auto w-full max-w-[1440px] flex-1 px-8 pt-8 pb-16">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {outlet}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
