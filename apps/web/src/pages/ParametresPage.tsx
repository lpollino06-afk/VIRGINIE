import { FolderOpen, MonitorSmartphone } from 'lucide-react';
import { toast } from 'sonner';
import { useSettings } from '@/api/hooks';
import { useDesktopShortcut } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { SettingsForm } from '@/features/parametres/SettingsForm';
import { PractitionersCard } from '@/features/parametres/PractitionersCard';
import { MigrationCard } from '@/features/parametres/MigrationCard';
import { CentresCard } from '@/features/parametres/CentresCard';
import { useCentre } from '@/features/centres/CentreProvider';

/** Paramètres : centres suivis, réglages du centre affiché, praticiens, reprise de la v1.6, raccourci. */
export function ParametresPage() {
  const { data, isPending, isError, error } = useSettings();
  const { current } = useCentre();
  const shortcut = useDesktopShortcut();

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="Paramètres"
        description={
          <>
            Centre affiché : <strong className="text-ink">{current?.name}</strong>. Réglages enregistrés dans
            la base locale, conservés lors des mises à jour du logiciel.
          </>
        }
      />
      <div className="mb-6">
        <CentresCard />
      </div>
      {isPending ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : isError ? (
        <Card className="p-6" role="alert">
          <p className="text-bloq">
            {error instanceof ApiError ? error.message : 'Paramètres indisponibles.'}
          </p>
        </Card>
      ) : (
        // Le formulaire repart des valeurs enregistrées chaque fois qu'elles changent (après enregistrement, migration…).
        <SettingsForm key={JSON.stringify(data)} saved={data} />
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="xl:col-span-2">
          <PractitionersCard />
        </div>
        <MigrationCard />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[19px]">
              <MonitorSmartphone className="size-5 text-muted" aria-hidden /> Raccourci
            </CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            <p className="text-[15px]">
              Ajoute sur le Bureau un raccourci « Contrôle facturation » qui lance le logiciel et ouvre le
              navigateur.
            </p>
            <Button
              variant="primary"
              disabled={shortcut.isPending}
              onClick={() =>
                shortcut.mutate(undefined, {
                  onSuccess: () => toast.success('Raccourci créé sur le Bureau'),
                  onError: (e) =>
                    toast.error('Création impossible', {
                      description: e instanceof ApiError ? e.message : String(e),
                    }),
                })
              }
            >
              Créer le raccourci sur le Bureau
            </Button>
            <p className="flex items-center gap-2 text-[13px] text-muted">
              <FolderOpen className="size-4" aria-hidden /> Les données sont stockées hors du dossier du
              logiciel (voir « À propos »).
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
