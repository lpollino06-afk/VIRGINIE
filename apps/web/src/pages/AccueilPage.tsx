/**
 * Accueil : le point du jour. Pour chaque centre suivi, les deux extracts du jour (mi-journée,
 * fin de journée) : fait (heure, lignes bloquantes) ou à faire (bouton d'import).
 * Volontairement sobre : le détail est dans l'écran Contrôle de chaque centre.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Building2, CheckCircle2, Circle, FileUp, Plus, Settings2 } from 'lucide-react';
import { SLOT_LABELS, type DashboardCentreView, type ExtractSlot } from '@cfs/shared';
import { useDashboard } from '@/api/centreHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { CentreNameDialog } from '@/features/centres/CentreNameDialog';
import { useCentre } from '@/features/centres/CentreProvider';
import { useImport } from '@/features/import/ImportProvider';
import { cn } from '@/lib/cn';
import { formatTime, plural } from '@/lib/format';

const SLOTS: ExtractSlot[] = ['midi', 'soir'];

/** « samedi 6 décembre 2026 » (jour renvoyé par le serveur, heure locale du poste). */
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const s = new Date(y!, m! - 1, d!).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function AccueilPage() {
  const { data, isPending, isError, error } = useDashboard();
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();

  const total = (data?.centres.length ?? 0) * SLOTS.length;
  const done = data?.centres.reduce((n, c) => n + SLOTS.filter((s) => c.slots[s]).length, 0) ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Suivi du jour"
        title={data ? longDate(data.date) : 'Accueil'}
        description={
          data
            ? done === total
              ? `Tous les extracts du jour sont faits (${done} sur ${total}).`
              : `${plural(done, 'extract fait', 'extracts faits')} sur ${total} aujourd’hui.`
            : undefined
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => void navigate('/parametres#centres')}>
              <Settings2 className="size-[18px]" aria-hidden /> Gérer les centres
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-[18px]" aria-hidden /> Ajouter un centre
            </Button>
          </>
        }
      />

      {isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-[84px] rounded-xl" />
          <Skeleton className="h-[84px] rounded-xl" />
        </div>
      ) : isError ? (
        <Card className="p-6" role="alert">
          <p className="text-bloq">{error instanceof ApiError ? error.message : 'Suivi indisponible.'}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div
            role="table"
            aria-label="Extracts du jour par centre"
            className="divide-y divide-line [&>*]:grid [&>*]:grid-cols-[minmax(180px,1.2fr)_1fr_1fr] [&>*]:items-center [&>*]:gap-4 [&>*]:px-5"
          >
            <div role="row" className="py-3 text-[13px] font-semibold tracking-wide text-muted uppercase">
              <span role="columnheader">Centre</span>
              {SLOTS.map((s) => (
                <span key={s} role="columnheader">
                  {SLOT_LABELS[s]}
                </span>
              ))}
            </div>
            {data.centres.map((c, i) => (
              <CentreRow key={c.id} centre={c} index={i} />
            ))}
          </div>
        </Card>
      )}

      {data && data.centres.length === 1 && (
        <p className="mt-5 flex items-center gap-2 text-[15px] text-muted">
          <Building2 className="size-[18px]" aria-hidden />
          Vous suivez plusieurs centres ? Ajoutez-les : chacun aura son historique et ses réglages.
        </p>
      )}

      <CentreNameDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}

function CentreRow({ centre, index }: { centre: DashboardCentreView; index: number }) {
  const { switchTo } = useCentre();
  const navigate = useNavigate();
  const open = (): void => void switchTo(centre.id).then(() => navigate('/controle'));

  return (
    <motion.div
      role="row"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
      className="min-h-[84px] py-3"
    >
      <span role="rowheader" className="min-w-0">
        <button
          type="button"
          onClick={open}
          className="group flex max-w-full items-center gap-1.5 rounded-md text-left text-[17px] font-semibold hover:text-brand"
          title="Ouvrir le contrôle de ce centre"
        >
          <span className="truncate">{centre.name}</span>
          <ArrowRight
            className="size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            aria-hidden
          />
        </button>
      </span>
      {SLOTS.map((s) => (
        <SlotCell key={s} centre={centre} slot={s} onOpen={open} />
      ))}
    </motion.div>
  );
}

function SlotCell({
  centre,
  slot,
  onOpen,
}: {
  centre: DashboardCentreView;
  slot: ExtractSlot;
  onOpen: () => void;
}) {
  const { chooseFile, uploading } = useImport();
  const st = centre.slots[slot];

  if (!st)
    return (
      <span role="cell" className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-[15px] text-muted">
          <Circle className="size-[18px]" aria-hidden /> À faire
        </span>
        <Button
          size="sm"
          disabled={uploading}
          onClick={() => chooseFile({ centreId: centre.id, slot })}
          aria-label={`Importer l’extract ${SLOT_LABELS[slot].toLowerCase()} de ${centre.name}`}
        >
          <FileUp className="size-4" aria-hidden /> Importer
        </Button>
      </span>
    );

  const bloq = st.blockingLines;
  return (
    <span role="cell">
      <button
        type="button"
        onClick={onOpen}
        title={`${st.fileName} — ${plural(st.rows, 'ligne')}`}
        className="flex flex-col items-start rounded-md text-left hover:opacity-80"
      >
        <span className="flex items-center gap-2 text-[15px] font-medium">
          <CheckCircle2 className="size-[18px] text-ok" aria-hidden /> Fait à {formatTime(st.at)}
        </span>
        <span
          className={cn(
            'mt-1 ml-[26px] inline-flex items-center rounded-full px-2 py-0.5 text-[13px] font-medium',
            bloq ? 'bg-bloq-soft text-bloq' : 'bg-ok-soft text-ok',
          )}
        >
          {bloq ? plural(bloq, 'ligne bloquante', 'lignes bloquantes') : 'Aucune ligne bloquante'}
        </span>
      </button>
    </span>
  );
}
