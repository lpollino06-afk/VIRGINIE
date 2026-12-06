import { useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { FileSpreadsheet, FolderSync, Sparkles, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { cn } from '@/lib/cn';

const ACCEPTED = /\.(csv|txt|xlsx|xls)$/i;

/**
 * Zone d'import par glisser-déposer (état vide de l'écran Contrôle).
 * Le contour s'anime quand un fichier la survole.
 */
export function DropZone({ onFile, onDemo }: { onFile: (file: File) => void; onDemo?: () => void }) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const take = (file: File | undefined): void => {
    if (!file) return;
    if (!ACCEPTED.test(file.name)) {
      setError(`« ${file.name} » n’est pas un export CSV ou Excel (.csv, .txt, .xlsx, .xls).`);
      return;
    }
    setError(null);
    onFile(file);
  };

  const onDrop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'relative overflow-hidden rounded-2xl border-2 border-dashed bg-surface p-10 text-center shadow-card transition-colors md:p-14',
        over ? 'drop-active border-transparent bg-brand/[0.03]' : 'border-line-strong',
      )}
    >
      <motion.div
        animate={over ? { y: -6, scale: 1.06 } : { y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 18 }}
        className="mx-auto grid size-20 place-items-center rounded-2xl bg-surface-2"
      >
        <UploadCloud
          className={cn('size-10 transition-colors', over ? 'text-brand' : 'text-ink')}
          strokeWidth={1.6}
          aria-hidden
        />
      </motion.div>
      <h2 className="mt-6 text-[28px]">
        {over ? 'Déposez le fichier pour lancer le contrôle' : 'Glissez l’export du jour ici'}
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-muted">
        Export Veasy ou autre logiciel, au format CSV ou Excel. Chaque ligne est vérifiée selon la NGAP, la
        CCAM v84 et l’historique des patients. Les données restent sur ce poste.
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" size="lg" onClick={() => inputRef.current?.click()}>
          <FileSpreadsheet className="size-5" aria-hidden />
          Choisir un fichier
          <Kbd className="ml-1 border-white/30 bg-white/15 text-brand-ink/90 dark:border-black/20 dark:bg-black/10">
            Ctrl O
          </Kbd>
        </Button>
        {onDemo && (
          <Button size="lg" onClick={onDemo}>
            <Sparkles className="size-5 text-brand" aria-hidden />
            Charger un exemple
          </Button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {error && (
        <p
          role="alert"
          className="mx-auto mt-5 max-w-xl rounded-lg border border-bloq/30 bg-bloq-soft px-4 py-2.5 text-[15px] text-bloq"
        >
          {error}
        </p>
      )}

      <div className="mx-auto mt-8 flex max-w-xl items-center justify-center gap-2 text-[13px] text-muted">
        <FolderSync className="size-4" aria-hidden />
        <span>
          Contrôle automatique de chaque nouvel export : activez la surveillance du dossier dans{' '}
          <Link to="/parametres" className="font-medium text-brand underline-offset-2 hover:underline">
            Paramètres
          </Link>
          .
        </span>
      </div>
    </motion.div>
  );
}
