import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  CalendarRange,
  DatabaseBackup,
  FileUp,
  History,
  Search,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSettings } from '@/api/hooks';
import { useHistoryMutations, useHistoryStats, useTimeline } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { useCentre } from '@/features/centres/CentreProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Sheet } from '@/components/ui/Sheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AutoInput } from '@/components/ui/AutoInput';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { download, pickFiles } from '@/lib/download';
import { formatDateTime, formatEuros, formatInt, formatIsoDate, plural } from '@/lib/format';

const errText = (e: unknown): string => (e instanceof ApiError ? e.message : String(e));

/** Historique des patients : statistiques, imports, sauvegarde / restauration, fiche patient. */
export function HistoriquePage() {
  const { data: stats, isPending } = useHistoryStats();
  const { current } = useCentre();
  const { data: settings } = useSettings();
  const m = useHistoryMutations();
  const [batch, setBatch] = useState<{ done: number; total: number; name: string } | null>(null);
  const [confirm, setConfirm] = useState<null | 'clear' | 'purge' | { id: number; name: string }>(null);
  const [patient, setPatient] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const years = settings?.historyRetentionYears ?? 5;

  /** Import en lot : les fichiers partent un par un (progression visible, un échec n'arrête pas le lot). */
  const importBatch = async (): Promise<void> => {
    const files = await pickFiles('.csv,.txt,.xlsx,.xls', true);
    if (!files.length) return;
    let added = 0;
    const failed: string[] = [];
    for (const [i, f] of files.entries()) {
      setBatch({ done: i, total: files.length, name: f.name });
      try {
        added += (await m.importFile.mutateAsync(f)).added;
      } catch (e) {
        failed.push(`${f.name} : ${errText(e)}`);
      }
    }
    setBatch(null);
    toast.success(
      `${plural(files.length - failed.length, 'export importé', 'exports importés')} · ${plural(added, 'acte ajouté', 'actes ajoutés')}`,
    );
    if (failed.length)
      toast.error(`${plural(failed.length, 'fichier refusé', 'fichiers refusés')}`, {
        description: failed.join('\n'),
      });
  };

  const restore = async (): Promise<void> => {
    const [file] = await pickFiles('.json');
    if (!file) return;
    m.restore.mutate(file, {
      onSuccess: (r) =>
        toast.success(
          `Sauvegarde restaurée : ${plural(r.restored, 'acte')} repris, ${formatInt(r.total)} au total`,
        ),
      onError: (e) => toast.error('Restauration impossible', { description: errText(e) }),
    });
  };

  const runConfirm = (): void => {
    if (confirm === 'clear') {
      m.clear.mutate(undefined, {
        onSuccess: (r) =>
          toast.success(`Historique vidé (${plural(r.removed, 'acte')}). Une sauvegarde a été faite avant.`),
        onError: (e) => toast.error('Vidage impossible', { description: errText(e) }),
        onSettled: () => setConfirm(null),
      });
    } else if (confirm === 'purge') {
      m.purge.mutate(years, {
        onSuccess: (r) =>
          toast.success(`${plural(r.removed, 'acte ancien supprimé', 'actes anciens supprimés')}`),
        onError: (e) => toast.error('Purge impossible', { description: errText(e) }),
        onSettled: () => setConfirm(null),
      });
    } else if (confirm) {
      m.removeImport.mutate(confirm.id, {
        onSuccess: (r) => toast.success(`Import retiré (${plural(r.removed, 'acte')})`),
        onError: (e) => toast.error('Retrait impossible', { description: errText(e) }),
        onSettled: () => setConfirm(null),
      });
    }
  };

  const tiles = [
    { icon: History, label: 'Actes enregistrés', value: stats?.acts ?? 0 },
    { icon: Users, label: 'Patients', value: stats?.patients ?? 0 },
    { icon: Archive, label: 'Imports', value: stats?.imports.length ?? 0 },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Mémoire du centre"
        title="Historique des patients"
        description={`Historique de ${current?.name ?? 'ce centre'} : les actes des exports précédents, pour détecter dent extraite, fréquences, semestres ODF et doubles facturations. Enregistré sur ce poste, hors du dossier du logiciel.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.div
            key={t.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card className="flex items-center gap-4 p-5">
              <span className="grid size-11 place-items-center rounded-lg bg-brand-soft text-brand">
                <t.icon className="size-5" aria-hidden />
              </span>
              <div>
                <div className="text-[13px] text-muted">{t.label}</div>
                <div className="font-display text-[26px] leading-tight font-bold tabular">
                  {isPending ? (
                    <Skeleton className="h-7 w-20" />
                  ) : (
                    <AnimatedNumber value={t.value} format={formatInt} />
                  )}
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <Card className="flex items-center gap-4 p-5">
            <span className="grid size-11 place-items-center rounded-lg bg-brand-soft text-brand">
              <CalendarRange className="size-5" aria-hidden />
            </span>
            <div>
              <div className="text-[13px] text-muted">Période couverte</div>
              <div className="text-[16px] font-semibold tabular">
                {stats?.periodStart
                  ? `${formatIsoDate(stats.periodStart)} → ${formatIsoDate(stats.periodEnd)}`
                  : '—'}
              </div>
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Archive className="size-5 text-muted" aria-hidden /> Imports enregistrés
            </CardTitle>
            <Button variant="primary" onClick={() => void importBatch()} disabled={!!batch}>
              <FileUp className="size-4" aria-hidden /> Importer des exports passés
            </Button>
          </CardHeader>
          <CardBody>
            {batch && (
              <div className="mb-4 rounded-lg border border-brand/25 bg-brand-soft p-3" role="status">
                <div className="flex justify-between text-[14px]">
                  <span className="truncate">Import de « {batch.name} »</span>
                  <span className="tabular">
                    {batch.done + 1} / {batch.total}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
                  <motion.div
                    className="h-full bg-brand"
                    animate={{ width: `${((batch.done + 0.5) / batch.total) * 100}%` }}
                  />
                </div>
              </div>
            )}
            {isPending ? (
              <Skeleton className="h-40" />
            ) : stats?.imports.length ? (
              <div className="scroll-thin max-h-[420px] overflow-auto rounded-lg border border-line">
                <table className="w-full text-[14px]">
                  <thead className="sticky top-0 bg-surface-2 text-left text-[13px] text-muted">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Fichier</th>
                      <th className="px-3 py-2 font-semibold">Importé le</th>
                      <th className="px-3 py-2 font-semibold">Période</th>
                      <th className="px-3 py-2 text-right font-semibold">Actes</th>
                      <th className="px-3 py-2">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.imports.map((imp) => (
                      <tr key={imp.id} className="border-t border-line">
                        <td className="max-w-[240px] truncate px-3 py-2 font-medium" title={imp.fileName}>
                          {imp.fileName}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(imp.importedAt)}</td>
                        <td className="px-3 py-2 whitespace-nowrap tabular">
                          {imp.periodStart
                            ? `${formatIsoDate(imp.periodStart)} → ${formatIsoDate(imp.periodEnd)}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular">{formatInt(imp.acts)}</td>
                        <td className="px-2 py-1 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Retirer l’import ${imp.fileName}`}
                            onClick={() => setConfirm({ id: imp.id, name: imp.fileName })}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[15px] text-muted">
                Aucun import. Chaque export contrôlé est ajouté automatiquement (réglable dans Paramètres) ;
                importez ici les exports des 2 à 5 dernières années pour un contrôle complet dès le premier
                jour.
              </p>
            )}
            {!!stats?.restoredActs && (
              <p className="mt-3 text-[13px] text-muted">
                + {plural(stats.restoredActs, 'acte repris', 'actes repris')} d’une sauvegarde ou de la
                version 1.6 (sans import d’origine).
              </p>
            )}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="size-5 text-muted" aria-hidden /> Fiche patient
              </CardTitle>
            </CardHeader>
            <CardBody>
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (patient.trim()) setOpened(patient.trim());
                }}
              >
                <AutoInput
                  kind="patients"
                  label="N° de dossier"
                  value={patient}
                  onChange={setPatient}
                  className="flex-1"
                />
                <Button type="submit" disabled={!patient.trim()}>
                  <Search className="size-4" aria-hidden /> Ouvrir
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DatabaseBackup className="size-5 text-muted" aria-hidden /> Sauvegarde et maintenance
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Button onClick={() => download('/api/history/backup')}>Télécharger une sauvegarde</Button>
                <Button onClick={() => void restore()} disabled={m.restore.isPending}>
                  {m.restore.isPending ? 'Restauration…' : 'Restaurer une sauvegarde'}
                </Button>
              </div>
              <p className="text-[13px] text-muted">
                La restauration accepte aussi le fichier « Historique patients … .json » de la version 1.6
                (fusion, sans doublon).
              </p>
              <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
                <Button onClick={() => setConfirm('purge')}>
                  Supprimer les actes de plus de {years} ans
                </Button>
                <Button variant="danger" onClick={() => setConfirm('clear')} disabled={!stats?.acts}>
                  <Trash2 className="size-4" aria-hidden /> Vider l’historique
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm === 'clear'
            ? 'Vider tout l’historique ?'
            : confirm === 'purge'
              ? `Supprimer les actes de plus de ${years} ans ?`
              : 'Retirer cet import ?'
        }
        confirmLabel={
          confirm === 'clear' ? 'Vider l’historique' : confirm === 'purge' ? 'Supprimer' : 'Retirer'
        }
        typeToConfirm={confirm === 'clear' ? 'VIDER' : undefined}
        busy={m.clear.isPending || m.purge.isPending || m.removeImport.isPending}
        onConfirm={runConfirm}
      >
        {confirm === 'clear' ? (
          <>
            <p>
              Les {formatInt(stats?.acts ?? 0)} actes de {plural(stats?.patients ?? 0, 'patient')} seront
              supprimés : les règles d’historique (dent extraite, fréquences, ODF…) ne verront plus rien.
            </p>
            <p>Une copie de la base est faite juste avant, dans le dossier des sauvegardes.</p>
          </>
        ) : confirm === 'purge' ? (
          <p>
            Les actes antérieurs à {years} ans (réglage « Conservation » des Paramètres) sont supprimés
            définitivement.
          </p>
        ) : confirm ? (
          <p>
            Les actes apportés par « {confirm.name} » sont retirés de l’historique (ceux présents dans
            d’autres imports sont conservés).
          </p>
        ) : null}
      </ConfirmDialog>

      <PatientSheet patient={opened} onClose={() => setOpened(null)} />
    </>
  );
}

function PatientSheet({ patient, onClose }: { patient: string | null; onClose: () => void }) {
  const { data, isPending, isError, error } = useTimeline(patient);
  return (
    <Sheet
      open={!!patient}
      onOpenChange={(o) => !o && onClose()}
      title={`Dossier ${patient ?? ''}`}
      description={
        data
          ? `${plural(data.acts.length, 'acte')} dans l’historique${data.birth ? ` · né(e) le ${formatIsoDate(data.birth)}` : ''}`
          : undefined
      }
    >
      {isPending ? (
        <Skeleton className="h-60" />
      ) : isError ? (
        <p role="alert" className="text-bloq">
          {errText(error)}
        </p>
      ) : !data.acts.length ? (
        <p className="text-muted">Aucun acte enregistré pour ce dossier.</p>
      ) : (
        <ol className="relative ml-2 border-l border-line pl-5">
          {data.acts.map((h, i) => (
            <motion.li
              key={`${h.date}-${h.code}-${h.invoice}-${i}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i, 20) * 0.02 }}
              className="relative pb-4 last:pb-0"
            >
              <span
                className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-surface bg-brand"
                aria-hidden
              />
              <div className="text-[15px] font-medium">
                {formatIsoDate(h.date)} · {h.code}
                {h.coef !== null && h.coef !== 1 ? ` ${h.coef}` : ''}
                {h.teeth ? ` · dent ${h.teeth}` : ''}
                {h.amount !== null ? (
                  <span className="ml-2 text-muted tabular">{formatEuros(h.amount)}</span>
                ) : null}
              </div>
              <div className="text-[13px] text-muted">
                {h.practitioner || '—'} · facture {h.invoice || '—'}
                {h.source ? ` · ${h.source}` : ''}
              </div>
            </motion.li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
