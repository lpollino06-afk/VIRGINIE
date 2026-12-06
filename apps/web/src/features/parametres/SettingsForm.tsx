import { useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, FolderSearch, History, MonitorCog, Save, SlidersHorizontal, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Settings, SettingsPatch } from '@cfs/shared';
import { useUpdateSettings } from '@/api/hooks';
import { ApiError } from '@/api/client';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

const input =
  'mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[16px] font-normal shadow-card';

function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="block text-[15px] font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[13px] text-muted">{hint}</span> : null}
    </label>
  );
}

/** Interrupteur accessible (case à cocher stylée, rôle « switch »). */
function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2.5">
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {hint ? <span className="block text-[13px] text-muted">{hint}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={cn(
            'h-6 w-11 rounded-full border transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus',
            checked ? 'border-brand bg-brand' : 'border-line-strong bg-surface-3',
          )}
        />
        <motion.span
          className="absolute top-1 left-1 size-4 rounded-full bg-white shadow-card"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
        />
      </span>
    </label>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Bell; title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[19px]">
          <Icon className="size-5 text-muted" aria-hidden /> {title}
        </CardTitle>
      </CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

/** Différence entre la saisie et les valeurs enregistrées (seuls les champs modifiés partent). */
function diff(saved: Settings, draft: Settings): SettingsPatch {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(draft) as (keyof Settings)[]) if (draft[k] !== saved[k]) out[k] = draft[k];
  return out as SettingsPatch;
}

/**
 * Tous les réglages du centre affiché (et ceux, communs, du logiciel) dans un seul formulaire ; une barre « Enregistrer » apparaît dès
 * qu'un champ change. Le composant est remonté (clé) quand les valeurs enregistrées changent.
 */
export function SettingsForm({ saved }: { saved: Settings }) {
  const update = useUpdateSettings();
  const [d, setD] = useState<Settings>(saved);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]): void => setD((p) => ({ ...p, [k]: v }));
  const patch = diff(saved, d);
  const dirty = Object.keys(patch).length > 0;

  const submit = (e?: FormEvent): void => {
    e?.preventDefault();
    if (!dirty) return;
    update.mutate(patch, {
      onSuccess: () => toast.success('Paramètres enregistrés'),
      onError: (err) =>
        toast.error('Enregistrement impossible', {
          description:
            err instanceof ApiError ? `${err.message}${err.detail ? ' — ' + err.detail : ''}` : String(err),
        }),
    });
  };

  const int = (v: string, min: number, max: number): number =>
    Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-2">
      <Section icon={FolderSearch} title="Dossiers">
        <div className="space-y-4">
          <Field
            label="Dossier des exports du logiciel de facturation"
            hint="Chemin complet, ex. C:\Exports\Facturation. Chaque centre peut avoir le sien ; surveillé si l’option est activée."
          >
            <input
              value={d.exportsDir}
              onChange={(e) => set('exportsDir', e.target.value)}
              maxLength={500}
              placeholder="C:\…"
              className={input}
              spellCheck={false}
            />
          </Field>
          <Field label="Dossier des rapports" hint="Vide : sous-dossier « rapports » du dossier de données.">
            <input
              value={d.reportsDir}
              onChange={(e) => set('reportsDir', e.target.value)}
              maxLength={500}
              placeholder="(par défaut)"
              className={input}
              spellCheck={false}
            />
          </Field>
        </div>
      </Section>

      <Section icon={Bell} title="Automatismes">
        <div className="divide-y divide-line">
          <Toggle
            label="Surveiller le dossier des exports"
            hint="Chaque nouvel export déposé est contrôlé automatiquement : le premier du jour compte comme extract de mi-journée, les suivants comme fin de journée."
            checked={d.watchEnabled}
            onChange={(v) => set('watchEnabled', v)}
          />
          <Toggle
            label="Notifier les lignes bloquantes"
            hint="Notification Windows quand un contrôle automatique trouve un point bloquant."
            checked={d.notifyBlocking}
            onChange={(v) => {
              set('notifyBlocking', v);
              // L'autorisation du navigateur se demande sur un geste de l'utilisateur.
              if (v && typeof Notification !== 'undefined' && Notification.permission === 'default')
                void Notification.requestPermission();
            }}
          />
          <Toggle
            label="Enregistrer le rapport après chaque contrôle"
            checked={d.autoReport}
            onChange={(v) => set('autoReport', v)}
          />
        </div>
      </Section>

      <Section icon={History} title="Historique">
        <div className="divide-y divide-line">
          <Toggle
            label="Ajouter chaque export contrôlé à l’historique"
            hint="Recommandé : les règles de fréquence et de dent extraite s’appuient sur l’historique."
            checked={d.historyAutoAdd}
            onChange={(v) => set('historyAutoAdd', v)}
          />
          <Field
            label="Conservation (années)"
            hint="Durée proposée pour la purge des actes anciens (écran Historique)."
            className="pt-3"
          >
            <input
              type="number"
              min={1}
              max={30}
              value={d.historyRetentionYears}
              onChange={(e) => set('historyRetentionYears', int(e.target.value, 1, 30))}
              className={cn(input, 'w-32')}
            />
          </Field>
        </div>
      </Section>

      <Section icon={MonitorCog} title="Logiciel (tous les centres)">
        <div className="divide-y divide-line">
          <Toggle
            label="Démarrer avec Windows"
            hint="Lance le logiciel (sans ouvrir le navigateur) à l’ouverture de session."
            checked={d.startWithWindows}
            onChange={(v) => set('startWithWindows', v)}
          />
          <Field label="Arrêt automatique après inactivité (heures, 0 = jamais)" className="pt-3">
            <input
              type="number"
              min={0}
              max={168}
              value={d.autoStopHours}
              onChange={(e) => set('autoStopHours', int(e.target.value, 0, 168))}
              className={cn(input, 'w-32')}
            />
          </Field>
        </div>
      </Section>

      <div className="xl:col-span-2">
        <Section icon={SlidersHorizontal} title="Paramètres de contrôle">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Préfixes CCAM soumis à devis" hint="Séparés par des virgules.">
              <input
                value={d.prefixDevis}
                onChange={(e) => set('prefixDevis', e.target.value.toUpperCase())}
                className={input}
                spellCheck={false}
              />
            </Field>
            <Field label="Préfixes CCAM soumis à consentement éclairé">
              <input
                value={d.prefixConsent}
                onChange={(e) => set('prefixConsent', e.target.value.toUpperCase())}
                className={input}
                spellCheck={false}
              />
            </Field>
            <Field label="Préfixes CCAM d’imagerie (cliché obligatoire)">
              <input
                value={d.prefixRadio}
                onChange={(e) => set('prefixRadio', e.target.value.toUpperCase())}
                className={input}
                spellCheck={false}
              />
            </Field>
            <Field label="Préfixes CCAM exigeant un n° de dent">
              <input
                value={d.prefixDent}
                onChange={(e) => set('prefixDent', e.target.value.toUpperCase())}
                className={input}
                spellCheck={false}
              />
            </Field>
            <Field
              label="Délai de facturation (jours ouvrés)"
              hint="Délai maximal entre la date des soins et la date de facture."
            >
              <input
                type="number"
                min={1}
                max={365}
                value={d.delaiJours}
                onChange={(e) => set('delaiJours', int(e.target.value, 1, 365))}
                className={cn(input, 'w-32')}
              />
            </Field>
            <Field
              label="Plafonds HLF corrigés ou ajoutés"
              hint="Un par ligne : CODE=montant (code CCAM à 7 caractères). Ils remplacent la valeur du référentiel daté."
            >
              <textarea
                value={d.hlfOverrides}
                onChange={(e) => set('hlfOverrides', e.target.value)}
                rows={4}
                maxLength={5000}
                spellCheck={false}
                className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[14px] shadow-card"
              />
            </Field>
          </div>
        </Section>
      </div>

      <AnimatePresence>
        {dirty && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="fixed right-6 bottom-6 z-30 flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sheet"
            role="status"
          >
            <span className="text-[14px] text-muted">{Object.keys(patch).length} réglage(s) modifié(s)</span>
            <Button onClick={() => setD(saved)}>
              <Undo2 className="size-4" aria-hidden /> Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={update.isPending}>
              <Save className="size-4" aria-hidden /> {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
