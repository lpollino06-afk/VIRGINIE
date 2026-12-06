/**
 * Import d'un export, accessible depuis tout l'écran (Ctrl+O, bouton de la barre supérieure,
 * zones de dépôt, accueil) : un seul envoi à la fois, avec son état (en cours, erreur, résultat).
 *
 * Chaque extract est rattaché à un centre et à un moment de la journée (mi-journée, fin de
 * journée, ou hors suivi). Depuis l'accueil, ces choix sont déjà faits ; ailleurs, une fenêtre
 * les demande. L'import bascule l'interface sur le centre concerné.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { SLOT_LABELS, type ImportSummary } from '@cfs/shared';
import { useUploadImport } from '@/api/importHooks';
import { useAfterImport } from '@/api/appHooks';
import { useDashboard } from '@/api/centreHooks';
import { ApiError } from '@/api/client';
import { useCentre } from '@/features/centres/CentreProvider';
import { plural } from '@/lib/format';
import { ImportDialog, type ImportTarget } from './ImportDialog';

export type { ImportTarget };

interface ImportContextValue {
  /**
   * Envoie le fichier vers le centre et le créneau indiqués (sinon la fenêtre les demande) ;
   * renvoie le résumé, ou null en cas d'erreur (déjà affichée) ou d'abandon.
   */
  importFile: (file: File, target?: ImportTarget) => Promise<ImportSummary | null>;
  /** Ouvre le sélecteur de fichier (après la fenêtre de choix si aucune cible n'est donnée). */
  chooseFile: (target?: ImportTarget) => void;
  uploading: boolean;
  uploadingName: string | null;
  error: string | null;
}

const ImportContext = createContext<ImportContextValue | null>(null);

export function ImportProvider({
  children,
  onImported,
}: {
  children: ReactNode;
  onImported?: (s: ImportSummary) => void;
}) {
  const upload = useUploadImport();
  const refresh = useAfterImport();
  const { centres, current, switchTo } = useCentre();
  const { data: dashboard } = useDashboard();
  const inputRef = useRef<HTMLInputElement>(null);
  // Cible retenue pendant que le sélecteur de fichier est ouvert.
  const pickTarget = useRef<ImportTarget | null>(null);
  // Fenêtre de choix : fichier déjà déposé (ou null : on choisira le fichier ensuite).
  const [dialog, setDialog] = useState<{ file: File | null } | null>(null);
  const pending = useRef<((s: ImportSummary | null) => void) | null>(null);

  const send = useCallback(
    async (file: File, target: ImportTarget) => {
      try {
        await switchTo(target.centreId);
        const s = await upload.mutateAsync({ file, slot: target.slot });
        const centre = centres.find((c) => c.id === target.centreId)?.name;
        const what = [centres.length > 1 ? centre : null, target.slot ? SLOT_LABELS[target.slot] : null]
          .filter(Boolean)
          .join(' · ');
        toast.success(what ? `Export importé (${what})` : 'Export importé', {
          description: `${s.fileName} — ${plural(s.rowCount, 'ligne')}, ${plural(s.stats.patients, 'patient')}`,
        });
        refresh();
        onImported?.(s);
        return s;
      } catch (err) {
        toast.error('Import impossible', {
          description: err instanceof ApiError ? err.message : String(err),
        });
        return null;
      }
    },
    [upload, onImported, refresh, switchTo, centres],
  );

  const importFile = useCallback(
    (file: File, target?: ImportTarget) => {
      if (target) return send(file, target);
      pending.current?.(null);
      setDialog({ file });
      return new Promise<ImportSummary | null>((resolve) => {
        pending.current = resolve;
      });
    },
    [send],
  );

  const chooseFile = useCallback((target?: ImportTarget) => {
    if (!target) {
      setDialog({ file: null });
      return;
    }
    pickTarget.current = target;
    inputRef.current?.click();
  }, []);

  const closeDialog = (s: ImportSummary | null): void => {
    setDialog(null);
    pending.current?.(s);
    pending.current = null;
  };

  const value = useMemo<ImportContextValue>(
    () => ({
      importFile,
      chooseFile,
      uploading: upload.isPending,
      uploadingName: upload.isPending ? (upload.variables?.file.name ?? null) : null,
      error:
        upload.error instanceof ApiError ? upload.error.message : upload.error ? String(upload.error) : null,
    }),
    [importFile, chooseFile, upload.isPending, upload.variables, upload.error],
  );

  return (
    <ImportContext.Provider value={value}>
      {children}
      <ImportDialog
        open={!!dialog}
        file={dialog?.file ?? null}
        centres={centres}
        defaultCentreId={current?.id ?? centres[0]?.id ?? 1}
        dashboard={dashboard}
        onCancel={() => closeDialog(null)}
        onConfirm={(target) => {
          const file = dialog?.file;
          if (file) {
            const resolve = pending.current;
            pending.current = null;
            setDialog(null);
            void send(file, target).then((s) => resolve?.(s));
          } else {
            setDialog(null);
            chooseFile(target);
          }
        }}
      />
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt,.xlsx,.xls"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          const target = pickTarget.current;
          pickTarget.current = null;
          if (f && target) void send(f, target);
        }}
      />
    </ImportContext.Provider>
  );
}

export function useImport(): ImportContextValue {
  const ctx = useContext(ImportContext);
  if (!ctx) throw new Error('useImport doit être utilisé dans <ImportProvider>');
  return ctx;
}
