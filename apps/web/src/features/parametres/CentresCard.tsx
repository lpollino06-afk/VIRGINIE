/**
 * Centres suivis : ajout, changement de nom, suppression (avec ses données, après confirmation
 * par le nom du centre). Il reste toujours au moins un centre.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { CentreView } from '@cfs/shared';
import { useCentreMutations } from '@/api/centreHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CentreNameDialog } from '@/features/centres/CentreNameDialog';
import { useCentre } from '@/features/centres/CentreProvider';

export function CentresCard() {
  const { centres, current, switchTo } = useCentre();
  const { remove } = useCentreMutations();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<CentreView | null>(null);
  const [deleting, setDeleting] = useState<CentreView | null>(null);
  const { hash } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  // Arrivée depuis l'accueil (« Gérer les centres ») : la carte est mise en vue.
  useEffect(() => {
    if (hash === '#centres') ref.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <div id="centres" ref={ref} className="scroll-mt-24">
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2 text-[19px]">
              <Building2 className="size-5 text-muted" aria-hidden /> Centres suivis
            </CardTitle>
            <p className="mt-1 text-[14px] text-muted">
              Chaque centre a son historique, ses réglages, ses praticiens et sa configuration des règles. Les
              réglages ci-dessous concernent le centre affiché en haut de l’écran.
            </p>
          </div>
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-[18px]" aria-hidden /> Ajouter
          </Button>
        </CardHeader>
        <CardBody>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {centres.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{c.name}</span>
                {c.id === current?.id ? (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[13px] font-medium text-brand">
                    Affiché
                  </span>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => void switchTo(c.id)}>
                    Afficher
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRenaming(c)}
                  aria-label={`Renommer ${c.name}`}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleting(c)}
                  disabled={centres.length < 2}
                  aria-label={`Supprimer ${c.name}`}
                  title={centres.length < 2 ? 'Il faut garder au moins un centre' : undefined}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </CardBody>

        <CentreNameDialog open={adding} onOpenChange={setAdding} />
        <CentreNameDialog
          open={!!renaming}
          onOpenChange={(o) => !o && setRenaming(null)}
          centre={renaming ?? undefined}
        />
        <ConfirmDialog
          open={!!deleting}
          onOpenChange={(o) => !o && setDeleting(null)}
          title={`Supprimer « ${deleting?.name ?? ''} » ?`}
          confirmLabel="Supprimer le centre"
          typeToConfirm={deleting?.name}
          busy={remove.isPending}
          onConfirm={() => {
            if (!deleting) return;
            remove.mutate(deleting, {
              onSuccess: () => {
                toast.success(`Centre « ${deleting.name} » supprimé`, {
                  description: 'Une sauvegarde de la base a été faite juste avant.',
                });
                setDeleting(null);
              },
              onError: (e) =>
                toast.error('Suppression impossible', {
                  description: e instanceof ApiError ? e.message : String(e),
                }),
            });
          }}
        >
          <p>
            Son historique, ses réglages, ses praticiens, sa configuration des règles et son suivi des
            extracts seront supprimés. Les autres centres ne sont pas touchés.
          </p>
          <p>Une sauvegarde de la base est faite juste avant (dossier « sauvegardes »).</p>
        </ConfirmDialog>
      </Card>
    </div>
  );
}
