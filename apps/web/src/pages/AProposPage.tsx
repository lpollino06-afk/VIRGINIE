import { motion } from 'motion/react';
import { AlertTriangle, Copy, Database, FolderOpen, HardDrive, Info, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAbout } from '@/api/hooks';
import { useOpenFolder } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { formatDateTime } from '@/lib/format';

function Row({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  return (
    <div className="grid grid-cols-[180px_1fr_auto] items-center gap-3 border-b border-line py-2.5 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 truncate font-medium" title={value}>
        {value}
      </dd>
      {copy ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Copier : ${label}`}
          onClick={() =>
            navigator.clipboard.writeText(value).then(
              () => toast.success('Copié dans le presse-papiers'),
              () => toast.error('Copie refusée par le navigateur'),
            )
          }
        >
          <Copy className="size-4" />
        </Button>
      ) : (
        <span />
      )}
    </div>
  );
}

/** Version, emplacement des données, référentiels, limites connues, dernières erreurs. */
export function AProposPage() {
  const { data, isPending, isError, error } = useAbout();
  const openFolder = useOpenFolder();

  return (
    <>
      <PageHeader
        eyebrow="Informations"
        title="À propos"
        description="Version du logiciel, emplacement des données et limites connues du contrôle."
      />
      {isPending ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : isError ? (
        <Card className="p-6" role="alert">
          <p className="text-bloq">
            {error instanceof ApiError ? error.message : 'Informations indisponibles.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="size-5 text-muted" aria-hidden /> Logiciel
              </CardTitle>
            </CardHeader>
            <CardBody>
              <dl className="text-[15px]">
                <Row label="Application" value={data.name} />
                <Row label="Version" value={data.version} />
                <Row label="Moteur Node.js" value={data.nodeVersion} />
                <Row label="Démarré le" value={formatDateTime(data.startedAt)} />
                <Row label="Schéma de la base" value={`version ${data.schemaVersion}`} />
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="size-5 text-muted" aria-hidden /> Données
              </CardTitle>
            </CardHeader>
            <CardBody>
              <dl className="text-[15px]">
                <Row label="Dossier de données" value={data.dataDir} copy />
                <Row label="Base" value={data.databaseFile} copy />
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    ['data', 'Données'],
                    ['reports', 'Rapports'],
                    ['backups', 'Sauvegardes'],
                    ['logs', 'Journaux'],
                  ] as const
                ).map(([target, label]) => (
                  <Button
                    key={target}
                    size="sm"
                    onClick={() =>
                      openFolder.mutate(target, {
                        onError: (e) =>
                          toast.error('Ouverture impossible', {
                            description: e instanceof ApiError ? e.message : String(e),
                          }),
                      })
                    }
                  >
                    <FolderOpen className="size-4" aria-hidden /> {label}
                  </Button>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-2 text-[13px] text-muted">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                Le serveur n’écoute que sur cette machine (127.0.0.1). Aucune donnée n’est envoyée sur
                Internet. Une sauvegarde de la base est faite chaque jour (30 jours conservés).
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="size-5 text-muted" aria-hidden /> Référentiels
              </CardTitle>
            </CardHeader>
            <CardBody>
              {data.referentiels.length ? (
                <dl className="text-[15px]">
                  {data.referentiels.map((r) => (
                    <Row
                      key={r.name}
                      label={r.name}
                      value={`${r.version}${r.effectiveDate ? ` — au ${r.effectiveDate}` : ''}`}
                    />
                  ))}
                </dl>
              ) : (
                <p className="text-[15px] text-muted">
                  Aucun référentiel enregistré : relancez le logiciel pour recharger les référentiels livrés
                  (CCAM, NGAP, tarifs, plafonds HLF, C2S).
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-muted" aria-hidden /> Dernières erreurs
              </CardTitle>
            </CardHeader>
            <CardBody>
              {data.recentErrors.length ? (
                <ul className="space-y-2 text-[14px]">
                  {data.recentErrors.map((e) => (
                    <li key={e.at + e.message} className="rounded-lg bg-surface-2 px-3 py-2">
                      <span className="text-muted">{formatDateTime(e.at)} — </span>
                      {e.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[15px] text-muted">Aucune erreur depuis le démarrage.</p>
              )}
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Limites connues du contrôle</CardTitle>
            </CardHeader>
            <CardBody>
              <ul className="grid gap-3 md:grid-cols-2">
                {data.knownLimits.map((l, i) => (
                  <motion.li
                    key={l.title}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="rounded-lg border border-line p-4"
                  >
                    <div className="font-semibold">{l.title}</div>
                    <p className="mt-1 text-[15px] text-muted">{l.detail}</p>
                  </motion.li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
