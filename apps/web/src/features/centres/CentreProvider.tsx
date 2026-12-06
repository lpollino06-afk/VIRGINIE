/**
 * Centre affiché par l'interface. Changer de centre recharge toutes les données propres au centre
 * (contrôle, import, historique, réglages, règles) ; les nomenclatures restent en cache.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { CentreView } from '@cfs/shared';
import { useCentres } from '@/api/centreHooks';
import { getCentreId, setCentreId } from '@/lib/centre';

/** Données communes à tous les centres : inutile de les recharger au changement de centre. */
const SHARED_KEYS = new Set(['centres', 'dashboard', 'ref', 'health', 'about', 'suggest']);

interface CentreContextValue {
  centres: CentreView[];
  current: CentreView | null;
  /** Passe au centre indiqué ; la promesse se résout quand ses données sont rechargées. */
  switchTo: (id: number) => Promise<void>;
}

const CentreContext = createContext<CentreContextValue | null>(null);

export function CentreProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data, isError } = useCentres();
  const [currentId, setCurrentId] = useState(getCentreId);

  const switchTo = useCallback(
    async (id: number) => {
      if (id === getCentreId()) return;
      setCentreId(id);
      setCurrentId(id);
      await qc.resetQueries({ predicate: (q) => !SHARED_KEYS.has(String(q.queryKey[0])) });
    },
    [qc],
  );

  // Centre retenu absent (supprimé, base restaurée…) : on passe au premier centre. Fait pendant
  // le rendu (rien n'est affiché tant que le centre n'est pas valide) : les données en cache de
  // l'ancien centre sont oubliées avant le montage des écrans.
  const valid = !!data && data.some((c) => c.id === currentId);
  if (data?.length && !valid) {
    const first = data[0]!.id;
    setCentreId(first);
    qc.removeQueries({ predicate: (q) => !SHARED_KEYS.has(String(q.queryKey[0])) });
    setCurrentId(first);
  }

  const value = useMemo<CentreContextValue>(
    () => ({
      centres: data ?? [],
      current: data?.find((c) => c.id === currentId) ?? null,
      switchTo,
    }),
    [data, currentId, switchTo],
  );

  // On attend la liste (lecture locale, quasi immédiate) pour ne rien demander au mauvais centre.
  if (!isError && !valid) return null;
  return <CentreContext.Provider value={value}>{children}</CentreContext.Provider>;
}

export function useCentre(): CentreContextValue {
  const ctx = useContext(CentreContext);
  if (!ctx) throw new Error('useCentre doit être utilisé dans <CentreProvider>');
  return ctx;
}
