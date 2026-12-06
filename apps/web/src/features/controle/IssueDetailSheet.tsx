import { useState } from 'react';
import { motion } from 'motion/react';
import {
  BookMarked,
  CheckCheck,
  Eye,
  HeartPulse,
  History,
  MessageSquareText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { usePatientAntecedents } from '@/api/antecedentHooks';
import { toast } from 'sonner';
import type { IssueStatus } from '@cfs/shared';
import { useSetIssueStatus, useTimeline } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { Sheet } from '@/components/ui/Sheet';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatEuros, formatIsoDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { ControlGroup, ControlIssue } from './types';

const STATUSES: { value: IssueStatus; label: string; icon: typeof Eye }[] = [
  { value: 'vu', label: 'Vu', icon: Eye },
  { value: 'corrige', label: 'Corrigé', icon: CheckCheck },
  { value: 'justifie', label: 'Justifié', icon: ShieldCheck },
];

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Eye;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-7 first:mt-0">
      <h3 className="mb-3 flex items-center gap-2 font-sans text-[13px] font-semibold tracking-wide text-muted uppercase">
        <Icon className="size-4" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * Détail d'un point : ligne d'origine, règle et source, historique utile du patient, suivi.
 * Le panneau reste ouvert quand on passe d'un point à l'autre (J / K) ; seul son contenu change.
 */
export function IssueDetailSheet({
  open,
  onOpenChange,
  issue,
  group,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  issue: ControlIssue | null;
  group: ControlGroup | null;
}) {
  if (!issue || !group) return null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={issue.label}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={issue.severity} />
          <span>
            {issue.category} · règle {issue.ruleId} · ligne {issue.line}
          </span>
        </span>
      }
      footer={
        <span className="flex items-center gap-1.5 text-[13px] text-muted">
          <Kbd>J</Kbd> / <Kbd>K</Kbd> point suivant / précédent · <Kbd>Échap</Kbd> fermer
        </span>
      }
    >
      <DetailBody key={issue.key} issue={issue} group={group} />
    </Sheet>
  );
}

function DetailBody({ issue, group }: { issue: ControlIssue; group: ControlGroup }) {
  const [status, setStatus] = useState<IssueStatus | null>(issue.status);
  const [comment, setComment] = useState(issue.comment);
  const save = useSetIssueStatus();
  const acte = group.actes.find((a) => a.line === issue.line);
  const { data: timeline, isPending } = useTimeline(group.patientId || null);
  const { data: antecedents } = usePatientAntecedents(group.patientId || null);
  const teeth = (acte?.dent ?? '').split(/[\s,;/-]+/).filter(Boolean);
  const related = (timeline?.acts ?? []).filter(
    (h) =>
      !(h.date === group.date && h.invoice === acte?.invoice) &&
      (h.code === acte?.code || (teeth.length && teeth.some((d) => h.teeth.split(',').includes(d)))),
  );

  const submit = (next: IssueStatus | null, text = comment): void => {
    save.mutate(
      { key: issue.key, status: next, comment: text },
      {
        onSuccess: () => toast.success(next ? 'Suivi enregistré' : 'Suivi retiré'),
        onError: (e) =>
          toast.error('Enregistrement impossible', {
            description: e instanceof ApiError ? e.message : String(e),
          }),
      },
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18 }}
    >
      <p
        className={cn(
          'rounded-lg border px-4 py-3 text-[16px]',
          issue.severity === 'bloq' && 'border-bloq/30 bg-bloq-soft',
          issue.severity === 'alerte' && 'border-alerte/30 bg-alerte-soft',
          issue.severity === 'info' && 'border-info/30 bg-info-soft',
        )}
      >
        {issue.message}
      </p>

      <Section icon={MessageSquareText} title="Ligne d’origine">
        <dl className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-2 rounded-lg border border-line p-4 text-[15px]">
          <dt className="text-muted">Patient</dt>
          <dd>
            {group.patientName ? `${group.patientName} · ` : ''}dossier {group.patientId}
            {group.age !== null ? ` · ${group.age} ans` : ''}
          </dd>
          <dt className="text-muted">Date des soins</dt>
          <dd>{formatIsoDate(group.date) || '—'}</dd>
          <dt className="text-muted">Praticien</dt>
          <dd>
            {group.practitioner || '—'}
            {group.specialty ? ` (${group.specialty})` : ''}
          </dd>
          {acte && (
            <>
              <dt className="text-muted">Facture</dt>
              <dd>{acte.invoice || '—'}</dd>
              <dt className="text-muted">Acte</dt>
              <dd>
                {acte.code}
                {acte.coef ? ` ${acte.coef}` : ''}
                {acte.dent ? ` · dent ${acte.dent}` : ''}
                {acte.modifiers ? ` · modificateurs ${acte.modifiers}` : ''}
              </dd>
              <dt className="text-muted">Montant</dt>
              <dd className="tabular">{acte.amount !== null ? formatEuros(acte.amount) : 'non renseigné'}</dd>
            </>
          )}
          <dt className="text-muted">Ligne du fichier</dt>
          <dd>
            {issue.line + 1} (ligne de données n° {issue.line})
          </dd>
        </dl>
      </Section>

      <Section icon={BookMarked} title="Règle et référence">
        <p className="text-[15px]">
          <span className="font-semibold">{issue.ruleId}</span> — {issue.label}
        </p>
        <p className="mt-1 text-[15px] text-muted">Source : {issue.source}</p>
      </Section>

      <Section icon={History} title="Historique utile du patient">
        {isPending ? (
          <Skeleton className="h-16" />
        ) : related.length ? (
          <ol className="relative ml-2 border-l border-line pl-5">
            {related.slice(0, 12).map((h, i) => (
              <motion.li
                key={`${h.date}-${h.code}-${h.invoice}-${i}`}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 + i * 0.03 }}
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
                </div>
                <div className="text-[13px] text-muted">
                  {h.practitioner || '—'} · facture {h.invoice || '—'}
                  {h.source ? ` · ${h.source}` : ''}
                </div>
              </motion.li>
            ))}
          </ol>
        ) : (
          <p className="text-[15px] text-muted">
            Aucun acte antérieur pour ce code ou ces dents dans l’historique.
          </p>
        )}
      </Section>

      {!!antecedents?.length && (
        <Section icon={HeartPulse} title="Antécédents au dossier">
          <ul className="divide-y divide-line rounded-lg border border-line text-[14px]">
            {antecedents.slice(0, 8).map((a, i) => {
              const onTooth = teeth.some((d) => a.teeth.split(',').includes(d));
              return (
                <li key={i} className={cn('px-3 py-2', onTooth && 'bg-alerte-soft')}>
                  <div className="font-medium">{[a.type, a.label].filter(Boolean).join(' : ') || a.code}</div>
                  <div className="text-[13px] text-muted">
                    {[a.date ? formatIsoDate(a.date) : 'Sans date', a.teeth && `dent ${a.teeth}`, a.code]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </li>
              );
            })}
          </ul>
          {antecedents.length > 8 && (
            <p className="mt-2 text-[13px] text-muted">
              + {antecedents.length - 8} autre(s) : écran Antécédents, « Antécédents d’un patient ».
            </p>
          )}
        </Section>
      )}

      <Section icon={CheckCheck} title="Suivi">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Statut du point">
          {STATUSES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={status === s.value}
              onClick={() => setStatus(s.value)}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-[15px] font-medium transition-colors',
                status === s.value
                  ? 'border-brand bg-brand text-brand-ink'
                  : 'border-line bg-surface hover:bg-surface-2',
              )}
            >
              <s.icon className="size-4" aria-hidden />
              {s.label}
            </button>
          ))}
        </div>
        <label className="mt-3 block">
          <span className="text-[14px] font-medium">Commentaire</span>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Ex. : devis signé retrouvé au dossier papier"
            className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[15px] placeholder:text-muted/80"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => submit(status)} disabled={!status || save.isPending}>
            Enregistrer le suivi
          </Button>
          {issue.status && (
            <Button
              variant="ghost"
              onClick={() => {
                setStatus(null);
                setComment('');
                submit(null, '');
              }}
            >
              <X className="size-4" aria-hidden /> Retirer le suivi
            </Button>
          )}
        </div>
        <p className="mt-2 text-[13px] text-muted">
          Le suivi est conservé dans la base et retrouvé si le même fichier est réimporté.
        </p>
      </Section>
    </motion.div>
  );
}
