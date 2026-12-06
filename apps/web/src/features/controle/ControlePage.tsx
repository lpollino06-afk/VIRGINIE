import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Info,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Timer,
  Upload,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCurrentImport } from '@/api/importHooks';
import { useCurrentControl, useOpenFolder, useRunControl, useRunDemo, useSaveReport } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { useImport } from '@/features/import/ImportProvider';
import { ImportWarnings } from '@/features/import/ImportResultCard';
import { useHotkeys } from '@/lib/hotkeys';
import { formatIsoDate, plural } from '@/lib/format';
import { DropZone } from './DropZone';
import { ControlProgress } from './ControlProgress';
import { SummaryPanel, type Verdict } from './SummaryPanel';
import { DEFAULT_FILTERS, IssueToolbar, type Filters } from './IssueToolbar';
import { IssueGroups } from './IssueGroups';
import { IssueDetailSheet } from './IssueDetailSheet';
import { useControlView } from './useControlFilters';
import type { ControlGroup, ControlIssue } from './types';
import { download } from '@/lib/download';

/**
 * Écran « Contrôle du jour » : import de l'export, résultat du moteur, filtres, détail et suivi
 * des points, exports. Raccourcis : J / K (point suivant / précédent), Entrée (détail).
 */
export function ControlePage() {
  const { data: control, isPending } = useCurrentControl();
  const { data: currentImport } = useCurrentImport();
  const { importFile, chooseFile, uploading, uploadingName } = useImport();
  const runDemo = useRunDemo();
  const rerun = useRunControl();
  const saveReport = useSaveReport();
  const openFolder = useOpenFolder();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const toolbarSearch = useRef<HTMLInputElement>(null);

  const view = useControlView(control, filters);
  const selected = useMemo(
    () => view.ordered.find((o) => o.issue.key === selectedKey) ?? null,
    [view.ordered, selectedKey],
  );

  const move = (delta: number): void => {
    if (!view.ordered.length) return;
    const idx = selected ? view.ordered.findIndex((o) => o.issue.key === selected.issue.key) : -1;
    const next = view.ordered[Math.max(0, Math.min(view.ordered.length - 1, idx + delta))];
    if (next) setSelectedKey(next.issue.key);
  };

  useHotkeys([
    { key: 'j', handler: () => move(1) },
    { key: 'k', handler: () => move(-1) },
    { key: 'Enter', handler: () => selected && setSheetOpen(true) },
  ]);

  const startDemo = (): void => {
    setFilters(DEFAULT_FILTERS);
    setSelectedKey(null);
    runDemo.mutate(undefined, {
      onSuccess: () =>
        toast.success('Exemple chargé', {
          description: 'Patients et actes fictifs : rien n’est enregistré.',
        }),
      onError: (e) =>
        toast.error('Exemple indisponible', { description: e instanceof ApiError ? e.message : String(e) }),
    });
  };

  const onSaveReport = (): void => {
    saveReport.mutate(undefined, {
      onSuccess: ({ file }) =>
        toast.success('Rapport enregistré', {
          description: file,
          action: { label: 'Ouvrir le dossier', onClick: () => openFolder.mutate('reports') },
        }),
      onError: (e) =>
        toast.error('Enregistrement impossible', {
          description: e instanceof ApiError ? e.message : String(e),
        }),
    });
  };

  const s = control?.summary;
  const k = view.kpis;
  const importForControl =
    currentImport && s && !s.demo && currentImport.fileName === s.fileName ? currentImport : null;
  const incomplete = (importForControl?.missingRequired.length ?? 0) > 0;
  const verdict: Verdict = incomplete ? 'incomplet' : k.blockingLines ? 'bloq' : k.alerts ? 'alerte' : 'ok';
  const busy = uploading || runDemo.isPending || rerun.isPending;
  const title = !s
    ? 'Contrôle de la facturation du jour'
    : incomplete
      ? 'Export importé : colonnes à compléter'
      : verdict === 'bloq'
        ? `${plural(k.blockingLines, 'ligne')} à corriger avant télétransmission`
        : verdict === 'alerte'
          ? `Aucun blocage, ${plural(k.alerts, 'alerte')} à vérifier`
          : 'Facturation conforme : prête à télétransmettre';
  const period = s?.period.start
    ? s.period.start === s.period.end
      ? formatIsoDate(s.period.start)
      : `${formatIsoDate(s.period.start)} → ${formatIsoDate(s.period.end)}`
    : '';

  return (
    <div>
      <PageHeader
        eyebrow="Contrôle avant télétransmission"
        title={title}
        description={
          s ? (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                {s.demo ? 'Exemple fictif' : `Export « ${s.fileName} »`} — {plural(s.rows, 'acte')},{' '}
                {plural(s.patients, 'patient')}
                {s.invoices ? `, ${plural(s.invoices, 'facture')}` : ''}
                {period ? ` — ${period}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[14px]">
                <Timer className="size-4" aria-hidden /> contrôlé en {s.durationMs} ms
              </span>
              <span className="inline-flex items-center gap-1.5 text-[14px]">
                <Users className="size-4" aria-hidden />
                {s.historyActs
                  ? `${plural(s.historyActs, 'acte antérieur', 'actes antérieurs')} pris en compte pour ${plural(s.historyPatients, 'patient')}`
                  : 'aucun acte antérieur pour ces patients'}
              </span>
            </span>
          ) : (
            'Importez l’export journalier de votre logiciel (CSV ou Excel). Chaque ligne d’acte est vérifiée selon la NGAP et la CCAM en vigueur, et comparée à l’historique des patients.'
          )
        }
        actions={
          s ? (
            <>
              <Button onClick={() => download('/api/controls/current/export.csv')} disabled={busy}>
                <FileDown className="size-[18px]" aria-hidden /> CSV
              </Button>
              <Button onClick={() => download('/api/controls/current/export.xlsx')} disabled={busy}>
                <FileSpreadsheet className="size-[18px]" aria-hidden /> Excel
              </Button>
              <Button onClick={() => void navigate('/rapport')} disabled={busy}>
                <Printer className="size-[18px]" aria-hidden /> PDF
              </Button>
              {!s.demo && (
                <Tooltip content="Enregistrer le rapport dans le dossier des rapports">
                  <Button
                    variant="ghost"
                    onClick={onSaveReport}
                    aria-label="Enregistrer le rapport"
                    disabled={saveReport.isPending}
                  >
                    <Save className="size-[18px]" aria-hidden />
                  </Button>
                </Tooltip>
              )}
              {!s.demo && (
                <Tooltip content="Voir l’exemple de contrôle (fictif, rien n’est enregistré)">
                  <Button variant="ghost" onClick={startDemo} aria-label="Voir l’exemple de contrôle">
                    <Sparkles className="size-[18px]" aria-hidden />
                  </Button>
                </Tooltip>
              )}
              <Tooltip content="Importer un autre export">
                <Button variant="ghost" onClick={() => chooseFile()} aria-label="Importer un autre export">
                  <Upload className="size-[18px]" aria-hidden />
                </Button>
              </Tooltip>
            </>
          ) : null
        }
      />

      <AnimatePresence mode="wait">
        {busy && (
          <motion.div key="encours" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ControlProgress
              fileName={uploadingName ?? (runDemo.isPending ? 'Exemple fictif' : (s?.fileName ?? 'Export'))}
              progress={60}
            />
          </motion.div>
        )}

        {!busy && !isPending && !s && (
          <motion.div key="vide" exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
            <DropZone onFile={(f) => void importFile(f)} onDemo={startDemo} />
          </motion.div>
        )}

        {!busy && s && control && (
          <motion.div
            key={`resultat-${s.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {s.demo && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand/25 bg-brand-soft px-4 py-2.5 text-[14px] text-brand">
                <span className="flex items-center gap-2">
                  <Sparkles className="size-4 shrink-0" aria-hidden />
                  Exemple fictif : patients, actes et historique inventés. Rien n’est enregistré.
                </span>
                <Button size="sm" variant="ghost" onClick={() => chooseFile()}>
                  <Upload className="size-4" aria-hidden /> Importer un vrai export
                </Button>
              </div>
            )}
            {importForControl && <ImportWarnings s={importForControl} compact />}

            <SummaryPanel k={k} verdict={verdict} />

            {(s.skipped.length > 0 || view.done > 0 || s.historyAdded > 0 || s.reportFile) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-muted">
                {view.done > 0 && (
                  <span>
                    {view.done} point{view.done > 1 ? 's' : ''} sur {view.total} corrigé
                    {view.done > 1 ? 's' : ''} ou justifié{view.done > 1 ? 's' : ''}
                  </span>
                )}
                {s.historyAdded > 0 && <span>{plural(s.historyAdded, 'acte')} ajoutés à l’historique</span>}
                {s.reportFile && (
                  <button
                    type="button"
                    onClick={() => openFolder.mutate('reports')}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <FolderOpen className="size-4" aria-hidden /> Rapport enregistré
                  </button>
                )}
                {s.skipped.length > 0 && (
                  <Tooltip
                    content={s.skipped.map((x) => `${x.ruleId} : ${x.missing.join(', ')}`).join(' · ')}
                  >
                    <Link to="/donnees" className="inline-flex items-center gap-1.5 hover:text-ink">
                      <Info className="size-4" aria-hidden />
                      {plural(s.skipped.length, 'contrôle')} non évalués faute de colonne
                    </Link>
                  </Tooltip>
                )}
                {!s.demo && (
                  <button
                    type="button"
                    onClick={() => rerun.mutate()}
                    className="inline-flex items-center gap-1.5 hover:text-ink"
                  >
                    <RotateCcw className="size-4" aria-hidden /> Relancer le contrôle
                  </button>
                )}
              </div>
            )}

            <IssueToolbar
              filters={filters}
              onChange={setFilters}
              counts={view.counts}
              categories={view.categories}
              practitioners={s.practitioners}
              searchRef={toolbarSearch}
            />
            <IssueGroups
              groups={view.visible}
              groupBy={filters.groupBy}
              selectedKey={selectedKey}
              selectedGroupIndex={selected?.groupIndex ?? -1}
              onOpen={(issue: ControlIssue, _group: ControlGroup) => {
                setSelectedKey(issue.key);
                setSheetOpen(true);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <IssueDetailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        issue={selected?.issue ?? null}
        group={selected?.group ?? null}
      />
    </div>
  );
}
