import { useState } from 'react';
import { toast } from 'sonner';
import type { CentreView } from '@cfs/shared';
import { useCentreMutations } from '@/api/centreHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Modal, ModalClose, ModalDescription, ModalTitle } from '@/components/ui/Modal';

/** Ajout d'un centre suivi (centre absent) ou changement de son nom. */
export function CentreNameDialog({
  open,
  onOpenChange,
  centre,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  centre?: CentreView;
  onCreated?: (c: CentreView) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} width={460}>
      <Body centre={centre} onDone={() => onOpenChange(false)} onCreated={onCreated} />
    </Modal>
  );
}

function Body({
  centre,
  onDone,
  onCreated,
}: {
  centre?: CentreView;
  onDone: () => void;
  onCreated?: (c: CentreView) => void;
}) {
  const { create, rename } = useCentreMutations();
  const [name, setName] = useState(centre?.name ?? '');
  const busy = create.isPending || rename.isPending;
  const fail = (e: unknown): void => {
    toast.error('Enregistrement impossible', { description: e instanceof ApiError ? e.message : String(e) });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return;
        if (centre)
          rename.mutate(
            { id: centre.id, name: n },
            { onSuccess: () => (toast.success('Centre renommé'), onDone()), onError: fail },
          );
        else
          create.mutate(n, {
            onSuccess: (c) => {
              toast.success(`Centre « ${c.name} » ajouté`);
              onCreated?.(c);
              onDone();
            },
            onError: fail,
          });
      }}
    >
      <ModalTitle className="font-display text-[22px] leading-tight">
        {centre ? 'Renommer le centre' : 'Ajouter un centre suivi'}
      </ModalTitle>
      <ModalDescription className="mt-2 text-[15px] text-muted">
        {centre
          ? 'Le nouveau nom apparaît sur l’accueil, les rapports et les exports.'
          : 'Le centre aura son propre historique, ses réglages et sa configuration des règles.'}
      </ModalDescription>
      <label className="mt-5 block">
        <span className="block text-[15px] font-medium">Nom du centre</span>
        <input
          autoFocus
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex. Centre de santé des Lilas"
          className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[16px] shadow-card"
        />
      </label>
      <div className="mt-6 flex justify-end gap-2">
        <ModalClose asChild>
          <Button>Annuler</Button>
        </ModalClose>
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
          {busy ? 'Patientez…' : centre ? 'Renommer' : 'Ajouter'}
        </Button>
      </div>
    </form>
  );
}
