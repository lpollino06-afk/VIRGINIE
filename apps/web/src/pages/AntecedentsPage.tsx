/**
 * Antécédents des patients (dossier patient) du centre affiché : import du fichier (12 derniers
 * mois, puis mises à jour régulières qui s'ajoutent), colonnes reconnues ou corrigées, réglage des
 * contrôles AT1 / AT2, antécédents d'un patient.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import {
  Archive,
  CircleCheck,
  CircleDashed,
  FileUp,
  Hand,
  HeartPulse,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AntecedentFieldView, AntecedentImportResult, AntecedentsView, Settings } from '@cfs/shared';
import { useAntecedentMutations, useAntecedents, usePatientAntecedents } from '@/api/antecedentHooks';
import { useSettings, useUpdateSettings } from '@/api/hooks';
import { ApiError } from '@/api/client';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { AutoInput } from '@/components/ui/AutoInput';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCentre } from '@/features/centres/CentreProvider';
import { cn } from '@/lib/cn';
import { pickFiles } from '@/lib/download';
import { formatDateTime, formatInt, formatIsoDate, plural } from '@/lib/format';

const errText = (e: unknown): string => (e instanceof ApiError ? e.message : String(e));
const AUTO = '__auto';
const NONE = '__none';

/** Compte rendu d'un import en notification. */
function announce(r: AntecedentImportResult): void {
  if (r.missing.length) {
    toast.warning('Colonnes à compléter', {
      description: `${r.fileName} : colonne(s) introuvable(s) : ${r.missing.join(', ')}. Choisissez-les dans « Colonnes du fichier ».`,
      duration: 10_000,
    });
    return;
  }
  const parts = [
    plural(r.added, 'antécédent ajouté', 'antécédents ajoutés'),
    r.duplicates ? plural(r.duplicates, 'déjà connu', 'déjà connus') : null,
    r.invalid ? plural(r.invalid, 'ligne ignorée', 'lignes ignorées') : null,
  ].filter(Boolean);
  toast.success('Antécédents importés', { description: `${r.fileName} — ${parts.join(', ')}` });
}

export function AntecedentsPage() {
  const { data, isPending } = useAntecedents();
  const { current } = useCentre();
  const m = useAntecedentMutations();
  const [confirm, setConfirm] = useState<null | 'clear' | { id: number; name: string }>(null);

  const importFile = async (): Promise<void> => {
    const [file] = await pickFiles('.csv,.txt,.xlsx,.xls');
    if (!file) return;
    m.importFile.mutate(file, {
      onSuccess: announce,
      onError: (e) => toast.error('Import impossible', { description: errText(e) }),
    });
  };

  const runConfirm = (): void => {
    if (confirm === 'clear')
      m.clear.mutate(undefined, {
        onSuccess: (r) =>
          toast.success(
            `Antécédents vidés (${plural(r.removed, 'ligne')}). Une sauvegarde a été faite avant.`,
          ),
        onError: (e) => toast.error('Vidage impossible', { description: errText(e) }),
        onSettled: () => setConfirm(null),
      });
    else if (confirm)
      m.removeImport.mutate(confirm.id, {
        onSuccess: (r) => toast.success(`Import retiré (${plural(r.removed, 'antécédent')})`),
        onError: (e) => toast.error('Retrait impossible', { description: errText(e) }),
        onSettled: () => setConfirm(null),
      });
  };

  const tiles = [
    { icon: HeartPulse, label: 'Antécédents enregistrés', value: data?.entries ?? 0 },
    { icon: Users, label: 'Patients', value: data?.patients ?? 0 },
    { icon: Archive, label: 'Fichiers importés', value: data?.imports.length ?? 0 },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Dossier patient"
        title="Antécédents des patients"
        description={`Antécédents de ${current?.name ?? 'ce centre'}, confrontés à la facturation à chaque contrôle. Importez d’abord les 12 derniers mois (un fichier), puis les mises à jour : chaque import s’ajoute, les lignes déjà connues sont ignorées.`}
        actions={
          <Button variant="primary" onClick={() => void importFile()} disabled={m.importFile.isPending}>
            <FileUp className="size-[18px]" aria-hidden />
            {m.importFile.isPending ? 'Import…' : 'Importer un fichier d’antécédents'}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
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
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <ImportsCard data={data} isPending={isPending} onRemove={(id, name) => setConfirm({ id, name })} />
          {data?.lastFile && <ColumnsCard last={data.lastFile} />}
        </div>
        <div className="space-y-6">
          <ChecksCard />
          <PatientCard />
          <Card className="p-5">
            <Button variant="danger" onClick={() => setConfirm('clear')} disabled={!data?.entries}>
              <Trash2 className="size-4" aria-hidden /> Vider les antécédents de ce centre
            </Button>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'clear' ? 'Vider tous les antécédents ?' : 'Retirer cet import ?'}
        confirmLabel={confirm === 'clear' ? 'Vider les antécédents' : 'Retirer'}
        typeToConfirm={confirm === 'clear' ? 'VIDER' : undefined}
        busy={m.clear.isPending || m.removeImport.isPending}
        onConfirm={runConfirm}
      >
        {confirm === 'clear' ? (
          <>
            <p>
              Les {formatInt(data?.entries ?? 0)} antécédents de {current?.name} seront supprimés. Les autres
              centres ne sont pas touchés.
            </p>
            <p>Une copie de la base est faite juste avant, dans le dossier des sauvegardes.</p>
          </>
        ) : confirm ? (
          <p>
            Les antécédents apportés par « {confirm.name} » sont retirés (ceux déjà connus par un import
            précédent restent).
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

function ImportsCard({
  data,
  isPending,
  onRemove,
}: {
  data: AntecedentsView | undefined;
  isPending: boolean;
  onRemove: (id: number, name: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Archive className="size-5 text-muted" aria-hidden /> Fichiers importés
        </CardTitle>
      </CardHeader>
      <CardBody>
        {isPending ? (
          <Skeleton className="h-32" />
        ) : data?.imports.length ? (
          <div className="scroll-thin max-h-[360px] overflow-auto rounded-lg border border-line">
            <table className="w-full text-[14px]" aria-label="Fichiers d’antécédents importés">
              <thead className="sticky top-0 bg-surface-2 text-left text-[13px] text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Fichier</th>
                  <th className="px-3 py-2 font-semibold">Importé le</th>
                  <th className="px-3 py-2 text-right font-semibold">Lignes</th>
                  <th className="px-3 py-2 text-right font-semibold">Ajoutés</th>
                  <th className="px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.imports.map((imp) => (
                  <tr key={imp.id} className="border-t border-line">
                    <td className="max-w-[240px] truncate px-3 py-2 font-medium" title={imp.fileName}>
                      {imp.fileName}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(imp.importedAt)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatInt(imp.rows)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatInt(imp.added)}</td>
                    <td className="px-2 py-1 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Retirer l’import ${imp.fileName}`}
                        onClick={() => onRemove(imp.id, imp.fileName)}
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
            Aucun fichier. Importez les antécédents des 12 derniers mois (CSV ou Excel) : les colonnes sont
            reconnues automatiquement et peuvent être corrigées ensuite.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function FieldState({ f }: { f: AntecedentFieldView }) {
  if (f.header)
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-[13.5px] font-medium',
          f.manual ? 'text-brand' : 'text-ok',
        )}
      >
        {f.manual ? <Hand className="size-4" aria-hidden /> : <CircleCheck className="size-4" aria-hidden />}
        {f.manual ? 'Choisie' : 'Reconnue'}
      </span>
    );
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[13.5px] font-medium',
        f.required ? 'text-bloq' : 'text-muted',
      )}
    >
      <CircleDashed className="size-4" aria-hidden /> {f.manual ? 'Non utilisée' : 'Absente'}
    </span>
  );
}

/** Colonnes du dernier fichier : une correction est enregistrée et le fichier relu aussitôt. */
function ColumnsCard({ last }: { last: NonNullable<AntecedentsView['lastFile']> }) {
  const { saveMapping } = useAntecedentMutations();
  const overrides = Object.fromEntries(last.fields.filter((f) => f.manual).map((f) => [f.key, f.header]));

  const change = (key: string, value: string): void => {
    const next: Record<string, string | null> = { ...overrides };
    if (value === AUTO) delete next[key];
    else next[key] = value === NONE ? null : value;
    saveMapping.mutate(next, {
      onSuccess: (r) => (r.result ? announce(r.result) : toast.success('Correspondance enregistrée')),
      onError: (e) => toast.error('Enregistrement impossible', { description: errText(e) }),
    });
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Colonnes du fichier</CardTitle>
          <p className="mt-1 text-[14px] text-muted">
            « {last.fileName} » : une correction est retenue pour les prochains fichiers, et celui-ci est relu
            aussitôt.
          </p>
        </div>
      </CardHeader>
      <CardBody>
        <table className="w-full text-[14px]" aria-label="Colonnes du fichier d’antécédents">
          <thead className="text-left text-[13px] text-muted">
            <tr>
              <th className="pb-2 font-semibold">Information</th>
              <th className="pb-2 font-semibold">Colonne du fichier</th>
              <th className="pb-2 font-semibold">État</th>
            </tr>
          </thead>
          <tbody>
            {last.fields.map((f) => (
              <tr key={f.key} className="border-t border-line">
                <td className="py-2 pr-3 font-medium">
                  {f.label}
                  {f.required && <span className="text-bloq"> *</span>}
                </td>
                <td className="py-2 pr-3">
                  <select
                    aria-label={`Colonne pour « ${f.label} »`}
                    value={f.manual ? (f.header ?? NONE) : AUTO}
                    disabled={saveMapping.isPending}
                    onChange={(e) => change(f.key, e.target.value)}
                    className="h-9 w-full max-w-[260px] rounded-md border border-line bg-surface px-2 text-[14px]"
                  >
                    <option value={AUTO}>Automatique{!f.manual && f.header ? ` (${f.header})` : ''}</option>
                    {last.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                    <option value={NONE}>Ne pas utiliser</option>
                  </select>
                </td>
                <td className="py-2">
                  <FieldState f={f} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[13px] text-muted">
          * Indispensable, avec au moins le type, le libellé ou le code.
        </p>
      </CardBody>
    </Card>
  );
}

/** Mots recherchés par les contrôles AT1 et AT2 (réglages du centre). */
function ChecksCard() {
  const { data } = useSettings();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[19px]">
          <SlidersHorizontal className="size-5 text-muted" aria-hidden /> Contrôles
        </CardTitle>
      </CardHeader>
      <CardBody>
        {data ? <ChecksForm key={JSON.stringify(data)} saved={data} /> : <Skeleton className="h-40" />}
      </CardBody>
    </Card>
  );
}

function ChecksForm({ saved }: { saved: Settings }) {
  const update = useUpdateSettings();
  const [absent, setAbsent] = useState(saved.antecedentsDentAbsente);
  const [flag, setFlag] = useState(saved.antecedentsAVerifier);
  const dirty = absent !== saved.antecedentsDentAbsente || flag !== saved.antecedentsAVerifier;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    update.mutate(
      { antecedentsDentAbsente: absent, antecedentsAVerifier: flag },
      {
        onSuccess: () =>
          toast.success('Contrôles enregistrés', { description: 'Ils s’appliquent au prochain contrôle.' }),
        onError: (err) => toast.error('Enregistrement impossible', { description: errText(err) }),
      },
    );
  };
  const area =
    'mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[15px] font-normal shadow-card';
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="block text-[15px] font-medium">Mots signalant une dent absente (AT1)</span>
        <textarea
          value={absent}
          onChange={(e) => setAbsent(e.target.value)}
          rows={2}
          maxLength={1000}
          className={area}
        />
        <span className="mt-1 block text-[13px] text-muted">
          Un soin facturé sur une dent notée ainsi au dossier (ou avec un code d’avulsion) est signalé.
        </span>
      </label>
      <label className="block">
        <span className="block text-[15px] font-medium">
          Antécédents à rapprocher de la facturation (AT2)
        </span>
        <textarea
          value={flag}
          onChange={(e) => setFlag(e.target.value)}
          rows={2}
          maxLength={2000}
          className={area}
        />
        <span className="mt-1 block text-[13px] text-muted">
          Mots séparés par des virgules (mots entiers, sans tenir compte des accents). Exemples à ajuster.
        </span>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/regles" className="text-[14px] font-medium text-brand hover:underline">
          Activer ou changer la gravité (Règles, catégorie Antécédents)
        </Link>
        <Button type="submit" variant="primary" disabled={!dirty || update.isPending}>
          {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </div>
    </form>
  );
}

function PatientCard() {
  const [patient, setPatient] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const { data, isFetching } = usePatientAntecedents(opened);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[19px]">
          <UserRound className="size-5 text-muted" aria-hidden /> Antécédents d’un patient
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
            <Search className="size-4" aria-hidden /> Afficher
          </Button>
        </form>
        {opened && (
          <div className="mt-4" aria-live="polite">
            {isFetching ? (
              <Skeleton className="h-16" />
            ) : data?.length ? (
              <ul className="divide-y divide-line rounded-lg border border-line text-[14px]">
                {data.map((a, i) => (
                  <li key={i} className="px-3 py-2">
                    <div className="font-medium">
                      {[a.type, a.label].filter(Boolean).join(' : ') || a.code}
                    </div>
                    <div className="text-[13px] text-muted">
                      {[a.date ? formatIsoDate(a.date) : 'Sans date', a.teeth && `dent ${a.teeth}`, a.code]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-muted">Aucun antécédent pour le dossier {opened}.</p>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
