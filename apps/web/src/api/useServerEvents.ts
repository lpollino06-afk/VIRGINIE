/**
 * Écoute des événements du serveur (SSE, /api/events) : export contrôlé automatiquement par la
 * surveillance d'un dossier (quel que soit le centre), erreur de surveillance. Rafraîchit les
 * écrans et prévient l'utilisateur.
 */
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { ServerEvent, Settings } from '@cfs/shared';
import { useCentre } from '@/features/centres/CentreProvider';
import { getCentreId } from '@/lib/centre';
import { queryKeys } from './hooks';
import { keys } from './appHooks';
import { centreKeys } from './centreHooks';
import { importKeys } from './importHooks';

/** Notification Windows (via le navigateur) si l'utilisateur l'a autorisée. */
function notify(title: string, body: string): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/favicon.svg', tag: 'cfs-controle' });
  } catch {
    // Certains navigateurs refusent les notifications hors service worker : le toast suffit.
  }
}

export function useServerEvents(): void {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const centre = useCentre();
  // Valeurs lues au moment de l'événement (sans rouvrir le flux à chaque changement).
  const centreRef = useRef(centre);
  useEffect(() => {
    centreRef.current = centre;
  }, [centre]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/events');
    es.onmessage = (msg: MessageEvent<string>) => {
      let e: ServerEvent;
      try {
        e = JSON.parse(msg.data) as ServerEvent;
      } catch {
        return;
      }
      if (e.type === 'control') {
        void qc.invalidateQueries({ queryKey: centreKeys.dashboard });
        if (e.centreId === getCentreId()) {
          void qc.invalidateQueries({ queryKey: keys.control });
          void qc.invalidateQueries({ queryKey: keys.history });
          void qc.invalidateQueries({ queryKey: importKeys.current });
        }
        if (!e.auto) return;
        const { centres, switchTo } = centreRef.current;
        const name = centres.length > 1 ? centres.find((c) => c.id === e.centreId)?.name : undefined;
        const text = e.bloq
          ? `${e.bloq} point(s) bloquant(s), ${e.alerte} alerte(s)`
          : `Aucun point bloquant, ${e.alerte} alerte(s)`;
        const show = e.bloq ? toast.error : toast.success;
        show(`Nouvel export contrôlé${name ? ` (${name})` : ''} : ${e.fileName}`, {
          description: text,
          duration: 10_000,
          action: {
            label: 'Voir',
            onClick: () => void switchTo(e.centreId).then(() => navigate('/controle')),
          },
        });
        const settings = qc.getQueryData<Settings>(queryKeys.settings);
        if (e.bloq && settings?.notifyBlocking !== false)
          notify(
            'Contrôle facturation : lignes bloquantes',
            `${name ? `${name} — ` : ''}${e.fileName} — ${text}`,
          );
      } else if (e.type === 'watch-error') {
        toast.error('Surveillance du dossier des exports', { description: e.message, duration: 10_000 });
      }
    };
    return () => es.close();
  }, [qc, navigate]);
}
