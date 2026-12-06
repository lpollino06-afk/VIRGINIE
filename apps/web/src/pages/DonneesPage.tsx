import { useState } from 'react';
import { motion } from 'motion/react';
import { Columns3, Rows3, Upload } from 'lucide-react';
import { useCurrentImport } from '@/api/importHooks';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { DropZone } from '@/features/controle/DropZone';
import { useImport } from '@/features/import/ImportProvider';
import { ImportStats, ImportWarnings } from '@/features/import/ImportResultCard';
import { MappingTable } from '@/features/import/MappingTable';
import { RowsTable } from '@/features/import/RowsTable';
import { formatInt } from '@/lib/format';
import { cn } from '@/lib/cn';

type Tab = 'colonnes' | 'lignes';

/** Données importées : chiffres de l'export, correspondance des colonnes, lignes brutes. */
export function DonneesPage() {
  const { data: s, isPending } = useCurrentImport();
  const { importFile, chooseFile, uploading } = useImport();
  const [tab, setTab] = useState<Tab>('colonnes');

  if (isPending || uploading) {
    return (
      <>
        <PageHeader eyebrow="Contrôle du fichier" title="Données importées" />
        <Skeleton className="h-64 rounded-2xl" />
      </>
    );
  }

  if (!s) {
    return (
      <>
        <PageHeader
          eyebrow="Contrôle du fichier"
          title="Données importées"
          description="Importez un export pour voir son contenu, les colonnes reconnues et corriger la correspondance si besoin."
        />
        <DropZone onFile={(f) => void importFile(f)} />
      </>
    );
  }

  const found = s.fields.filter((f) => f.header).length;
  const tabs: { key: Tab; label: string; icon: typeof Rows3 }[] = [
    { key: 'colonnes', label: `Correspondance des colonnes (${found}/${s.fields.length})`, icon: Columns3 },
    { key: 'lignes', label: `Lignes importées (${formatInt(s.rowCount)})`, icon: Rows3 },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Contrôle du fichier"
        title={<span className="break-all">{s.fileName}</span>}
        description={`${s.formatDetail} · profil ${s.profileLabel} · lu en ${s.durationMs} ms`}
        actions={
          <Button onClick={() => chooseFile()}>
            <Upload className="size-[18px]" aria-hidden /> Importer un autre fichier
          </Button>
        }
      />
      <div className="space-y-6">
        <Card className="space-y-5 p-6">
          <ImportStats s={s} />
          <ImportWarnings s={s} />
        </Card>

        <div className="flex items-center gap-1 border-b border-line" role="tablist" aria-label="Vue">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'relative flex h-11 items-center gap-2 px-4 text-[15px] font-medium transition-colors',
                tab === t.key ? 'text-brand' : 'text-muted hover:text-ink',
              )}
            >
              <t.icon className="size-[18px]" aria-hidden />
              {t.label}
              {tab === t.key && (
                <motion.span
                  layoutId="donnees-tab"
                  className="absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-brand"
                />
              )}
            </button>
          ))}
        </div>

        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          role="tabpanel"
        >
          {tab === 'colonnes' ? <MappingTable s={s} /> : <RowsTable s={s} />}
        </motion.div>
      </div>
    </>
  );
}
