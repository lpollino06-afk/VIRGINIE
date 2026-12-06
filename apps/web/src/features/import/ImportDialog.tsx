/**
 * Avant d'importer : pour quel centre, et quel extract du jour (mi-journée ou fin de journée).
 * Ce choix alimente l'écran d'accueil.
 */
import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { SLOT_LABELS, type CentreView, type DashboardView, type ExtractSlot } from '@cfs/shared';
import { Button } from '@/components/ui/Button';
import { Modal, ModalClose, ModalDescription, ModalTitle } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/format';

export interface ImportTarget {
  centreId: number;
  /** null : import ponctuel, hors suivi de l'accueil. */
  slot: ExtractSlot | null;
}

type SlotChoice = ExtractSlot | 'aucun';

/** Créneau proposé : mi-journée tant qu'il n'est pas fait (et avant 15 h), sinon fin de journée. */
export function suggestSlot(dashboard: DashboardView | undefined, centreId: number): ExtractSlot {
  const slots = dashboard?.centres.find((c) => c.id === centreId)?.slots;
  if (slots?.midi) return 'soir';
  return new Date().getHours() < 15 ? 'midi' : 'soir';
}

export function ImportDialog({
  open,
  file,
  centres,
  defaultCentreId,
  dashboard,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  file: File | null;
  centres: CentreView[];
  defaultCentreId: number;
  dashboard: DashboardView | undefined;
  onCancel: () => void;
  onConfirm: (t: ImportTarget) => void;
}) {
  return (
    <Modal open={open} onOpenChange={(o) => !o && onCancel()}>
      <Body
        file={file}
        centres={centres}
        defaultCentreId={defaultCentreId}
        dashboard={dashboard}
        onConfirm={onConfirm}
      />
    </Modal>
  );
}

function Body({
  file,
  centres,
  defaultCentreId,
  dashboard,
  onConfirm,
}: {
  file: File | null;
  centres: CentreView[];
  defaultCentreId: number;
  dashboard: DashboardView | undefined;
  onConfirm: (t: ImportTarget) => void;
}) {
  const [centreId, setCentreId] = useState(defaultCentreId);
  const [slot, setSlot] = useState<SlotChoice>(() => suggestSlot(dashboard, defaultCentreId));
  const slots = dashboard?.centres.find((c) => c.id === centreId)?.slots;

  const changeCentre = (id: number): void => {
    setCentreId(id);
    setSlot(suggestSlot(dashboard, id));
  };

  const choices: { value: SlotChoice; label: string; hint: string }[] = [
    ...(['midi', 'soir'] as const).map((s) => {
      const done = slots?.[s];
      return {
        value: s,
        label: SLOT_LABELS[s],
        hint: done ? `Déjà fait à ${formatTime(done.at)} : sera remplacé` : 'À faire aujourd’hui',
      };
    }),
    { value: 'aucun', label: 'Hors suivi', hint: 'Contrôle ponctuel, n’apparaît pas sur l’accueil' },
  ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm({ centreId, slot: slot === 'aucun' ? null : slot });
      }}
    >
      <ModalTitle className="font-display text-[22px] leading-tight">Importer un extract</ModalTitle>
      <ModalDescription className="mt-2 text-[15px] text-muted">
        Indiquez le centre et le moment de la journée : l’accueil saura que cet extract est fait.
      </ModalDescription>

      {file && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-[15px]">
          <FileSpreadsheet className="size-[18px] shrink-0 text-muted" aria-hidden />
          <span className="truncate font-medium">{file.name}</span>
        </p>
      )}

      {centres.length > 1 ? (
        <label className="mt-5 block">
          <span className="block text-[15px] font-medium">Centre</span>
          <select
            value={centreId}
            onChange={(e) => changeCentre(Number(e.target.value))}
            className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[16px] shadow-card"
          >
            {centres.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="mt-5 text-[15px]">
          Centre : <strong>{centres[0]?.name}</strong>
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="text-[15px] font-medium">Extract</legend>
        <div className="mt-1.5 grid gap-2">
          {choices.map((c) => (
            <label
              key={c.value}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                slot === c.value ? 'border-brand bg-brand-soft' : 'border-line hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="slot"
                value={c.value}
                checked={slot === c.value}
                onChange={() => setSlot(c.value)}
                className="size-4 accent-brand"
              />
              <span>
                <span className="block text-[15px] font-medium">{c.label}</span>
                <span className="block text-[13px] text-muted">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 flex justify-end gap-2">
        <ModalClose asChild>
          <Button>Annuler</Button>
        </ModalClose>
        <Button type="submit" variant="primary" autoFocus>
          {file ? 'Importer' : 'Choisir le fichier…'}
        </Button>
      </div>
    </form>
  );
}
