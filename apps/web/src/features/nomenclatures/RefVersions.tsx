import { useRef } from 'react';
import { motion } from 'motion/react';
import { BookOpenText, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useImportCcam, useRefVersions } from '@/api/refHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { formatInt, formatIsoDate } from '@/lib/format';

const ORDER = ['ccam', 'ngap', 'tarifs-ngap', 'hlf', 'c2s-dentaire', 'c2s-odf'];

/** Versions des référentiels chargés, et import d'une nouvelle CCAM (fichier ameli). */
export function RefVersions() {
  const { data, isPending } = useRefVersions();
  const importCcam = useImportCcam();
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = (file: File | undefined): void => {
    if (!file) return;
    const id = toast.loading(`Import de la CCAM « ${file.name} »…`);
    importCcam.mutate(file, {
      onSuccess: (r) =>
        toast.success(`CCAM v${r.version} importée`, {
          id,
          description: `${formatInt(r.count)} codes, dont ${formatInt(r.tariffed)} tarifés, ${r.priorAgreement} soumis à accord préalable. La base a été sauvegardée avant le remplacement.`,
        }),
      onError: (e) =>
        toast.error('Import de la CCAM impossible', {
          id,
          description: e instanceof ApiError ? e.message : String(e),
        }),
    });
  };

  if (isPending) return <Skeleton className="h-36 rounded-2xl" />;
  const versions = [...(data ?? [])].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

  return (
    <section
      className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
      aria-label="Référentiels chargés"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div className="flex items-center gap-2.5">
          <BookOpenText className="size-5 text-brand" aria-hidden />
          <h2 className="text-[17px]">Référentiels chargés</h2>
        </div>
        <Button size="sm" onClick={() => inputRef.current?.click()} disabled={importCcam.isPending}>
          {importCcam.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <FileUp className="size-4" aria-hidden />
          )}
          Importer une nouvelle CCAM (fichier ameli)
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".xls,.xlsx,.csv"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {versions.length ? (
        <dl className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {versions.map((v, i) => (
            <motion.div
              key={v.name}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="border-line px-6 py-4 not-first:border-l max-lg:[&:nth-child(2n+1)]:border-l-0"
            >
              <dt className="text-[13px] font-medium text-muted">{v.label}</dt>
              <dd className="mt-1 font-display text-[19px] font-bold">
                {v.name === 'ccam'
                  ? `v${v.version}`
                  : /^\d{4}-\d{2}-\d{2}$/.test(v.version)
                    ? formatIsoDate(v.version)
                    : v.version}
              </dd>
              <dd className="text-[13px] text-muted">
                {v.effectiveDate ? `au ${formatIsoDate(v.effectiveDate)} · ` : ''}
                {formatInt(v.count)}{' '}
                {v.name === 'tarifs-ngap' ? 'lettres' : v.name === 'c2s-odf' ? 'coefficients' : 'codes'}
              </dd>
              <Tooltip content={v.source}>
                <dd className="mt-1 cursor-help truncate text-[12px] text-muted/80 underline decoration-dotted underline-offset-2">
                  Source
                </dd>
              </Tooltip>
            </motion.div>
          ))}
        </dl>
      ) : (
        <p className="px-6 py-5 text-muted">
          Aucun référentiel chargé : le dossier « data-seed » du logiciel est introuvable.
        </p>
      )}
    </section>
  );
}
