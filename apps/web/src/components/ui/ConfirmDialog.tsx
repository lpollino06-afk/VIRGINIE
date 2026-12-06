import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal, ModalClose, ModalDescription, ModalTitle } from './Modal';

/**
 * Fenêtre de confirmation d'une action irréversible.
 * `typeToConfirm` impose de taper un mot (ex. « VIDER », le nom d'un centre) avant de pouvoir
 * valider ; la casse n'est pas prise en compte.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm,
  danger = true,
  typeToConfirm,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  danger?: boolean;
  typeToConfirm?: string;
  busy?: boolean;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <Body
        title={title}
        confirmLabel={confirmLabel}
        onConfirm={onConfirm}
        danger={danger}
        typeToConfirm={typeToConfirm}
        busy={busy}
      >
        {children}
      </Body>
    </Modal>
  );
}

/** Contenu monté à chaque ouverture : le mot de confirmation repart vide. */
function Body({
  title,
  children,
  confirmLabel,
  onConfirm,
  danger,
  typeToConfirm,
  busy,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  danger: boolean;
  typeToConfirm?: string;
  busy?: boolean;
}) {
  const [typed, setTyped] = useState('');
  const ok = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.trim().toUpperCase();
  const upper = !!typeToConfirm && typeToConfirm === typeToConfirm.toUpperCase();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) onConfirm();
      }}
    >
      <ModalTitle className="font-display text-[22px] leading-tight">{title}</ModalTitle>
      <ModalDescription asChild>
        <div className="mt-3 space-y-2 text-[15px] text-muted">{children}</div>
      </ModalDescription>
      {typeToConfirm && (
        <label className="mt-4 block text-[14px] font-medium">
          Tapez <strong>{typeToConfirm}</strong> pour confirmer
          <input
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className={`mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[16px] font-normal ${upper ? 'uppercase' : ''}`}
          />
        </label>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <ModalClose asChild>
          <Button>Annuler</Button>
        </ModalClose>
        <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={!ok || busy}>
          {busy ? 'Patientez…' : confirmLabel}
        </Button>
      </div>
    </form>
  );
}
