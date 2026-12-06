import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarCheck, CircleAlert, CircleCheck, OctagonX, ScanSearch } from 'lucide-react';
import type { VerifyView } from '@cfs/shared';
import { useVerify } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { AutoInput } from '@/components/ui/AutoInput';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { formatEuros, formatIsoDate, plural } from '@/lib/format';
import { cn } from '@/lib/cn';

const today = (): string => new Date().toISOString().slice(0, 10);

const STATUS = {
  autorise: { label: 'Autorisé', icon: CircleCheck, cls: 'bg-ok-soft text-ok border-ok/30' },
  'a-verifier': {
    label: 'À vérifier avant de facturer',
    icon: CircleAlert,
    cls: 'bg-alerte-soft text-alerte border-alerte/30',
  },
  'non-autorise': { label: 'Non autorisé', icon: OctagonX, cls: 'bg-bloq-soft text-bloq border-bloq/30' },
} as const;

/** Vérifier un acte avant de le facturer, avec l'historique du patient et les règles actives. */
export function VerifierPage() {
  const verify = useVerify();
  const [form, setForm] = useState({
    patient: '',
    code: '',
    coef: '',
    teeth: '',
    date: today(),
    practitioner: '',
    others: '',
  });
  const [result, setResult] = useState<{ v: VerifyView; code: string } | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    verify.mutate(
      {
        patient: form.patient.trim(),
        code: form.code.trim(),
        coef: form.coef.trim(),
        teeth: form.teeth.trim(),
        date: form.date || today(),
        practitioner: form.practitioner.trim(),
        others: form.others
          .split(/[\s,;+]+/)
          .map((x) => x.trim().toUpperCase())
          .filter(Boolean),
      },
      { onSuccess: (v) => setResult({ v, code: form.code.trim().toUpperCase() }) },
    );
  };

  const input = 'h-11 rounded-lg border border-line bg-surface px-3 text-[16px] font-normal shadow-card';

  return (
    <>
      <PageHeader
        eyebrow="Avant facturation"
        title="Vérifier un acte"
        description="Saisissez l’acte prévu : il est contrôlé avec les règles actives et l’historique du patient (dent extraite, fréquences, délais, semestres ODF, incompatibilités…)."
      />
      <Card className="p-6">
        <form onSubmit={submit} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <AutoInput
            kind="patients"
            label="N° de dossier patient"
            value={form.patient}
            onChange={set('patient')}
            required
          />
          <AutoInput
            kind="codes"
            label="Acte (CCAM ou lettre NGAP)"
            value={form.code}
            onChange={set('code')}
            placeholder="HBJD001, TO, AMI…"
            required
            uppercase
          />
          <label className="grid gap-1.5 text-[14px] font-medium">
            Coefficient (NGAP)
            <input
              value={form.coef}
              onChange={(e) => set('coef')(e.target.value)}
              inputMode="decimal"
              placeholder="ex. 90"
              className={input}
            />
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">
            Dent(s)
            <input
              value={form.teeth}
              onChange={(e) => set('teeth')(e.target.value)}
              placeholder="ex. 36 ou 11,21"
              className={input}
            />
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">
            Date prévue
            <input
              type="date"
              value={form.date}
              onChange={(e) => set('date')(e.target.value)}
              className={input}
            />
          </label>
          <AutoInput
            kind="practitioners"
            label="Praticien"
            value={form.practitioner}
            onChange={set('practitioner')}
          />
          <label className="grid gap-1.5 text-[14px] font-medium">
            Autres actes de la séance
            <input
              value={form.others}
              onChange={(e) => set('others')(e.target.value)}
              placeholder="ex. CS, MCS"
              className={cn(input, 'uppercase')}
            />
          </label>
          <div className="flex items-end">
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={verify.isPending}>
              <ScanSearch className="size-5" aria-hidden />
              {verify.isPending ? 'Vérification…' : 'Vérifier'}
            </Button>
          </div>
        </form>
        {verify.isError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-bloq/30 bg-bloq-soft px-4 py-2.5 text-bloq"
          >
            {verify.error instanceof ApiError
              ? `${verify.error.message}${verify.error.detail ? ' — ' + verify.error.detail : ''}`
              : String(verify.error)}
          </p>
        )}
      </Card>

      <AnimatePresence mode="wait">
        {result && (
          <motion.section
            key={JSON.stringify(result.v.issues.map((i) => i.key)) + result.code}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 space-y-5"
            aria-live="polite"
          >
            <Result r={result.v} code={result.code} />
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

function Result({ r, code }: { r: VerifyView; code: string }) {
  const st = STATUS[r.status];
  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 border-b border-line p-6">
          <motion.span
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-display text-[20px] font-bold',
              st.cls,
            )}
          >
            <st.icon className="size-6" aria-hidden />
            <span>{st.label}</span>
          </motion.span>
          <div className="min-w-0">
            <div className="font-semibold">{code}</div>
            <div className="text-[14px] text-muted">{r.codeLabel}</div>
          </div>
        </div>
        <div className="space-y-4 p-6">
          {r.possibleFrom && (
            <p className="flex items-center gap-2 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 text-[16px] text-brand">
              <CalendarCheck className="size-5" aria-hidden />
              Possible à partir du <strong>{formatIsoDate(r.possibleFrom)}</strong> pour les règles de délai.
            </p>
          )}
          {r.issues.length ? (
            <ul className="space-y-2">
              {r.issues.map((i) => (
                <li key={i.key} className="flex items-start gap-3 rounded-lg border border-line px-4 py-3">
                  <SeverityBadge severity={i.severity} className="mt-0.5" />
                  <span>
                    <span className="block font-semibold">{i.label}</span>
                    <span className="block text-[15px]">{i.message}</span>
                    <span className="block text-[13px] text-muted">
                      {i.ruleId} · {i.source}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[16px]">
              Aucune règle active ne s’oppose à cet acte
              {r.historyCount
                ? ` compte tenu des ${plural(r.historyCount, 'acte')} de l’historique du patient`
                : ''}
              .
            </p>
          )}
          {!r.historyCount && (
            <p className="text-[14px] text-muted">
              <strong>Aucun acte enregistré pour ce dossier</strong> dans l’historique : seules les règles
              sans historique ont pu être vérifiées. Vérifiez le n° de dossier.
            </p>
          )}
          {!r.knownCode && (
            <p className="text-[14px] text-bloq">
              Ce code n’existe ni dans la CCAM ni dans la NGAP enregistrées.
            </p>
          )}
        </div>
      </Card>

      {r.related.length > 0 && (
        <Card className="p-6">
          <h2 className="mb-3 text-[18px]">
            Historique utile du patient ({plural(r.related.length, 'acte')} : même code ou même dent)
          </h2>
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-[15px]">
              <thead className="bg-surface-2 text-left text-[13px] text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">Acte</th>
                  <th className="px-3 py-2 font-semibold">Dent</th>
                  <th className="px-3 py-2 font-semibold">Praticien</th>
                  <th className="px-3 py-2 font-semibold">Facture</th>
                  <th className="px-3 py-2 text-right font-semibold">Montant</th>
                </tr>
              </thead>
              <tbody>
                {r.related.map((h, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-2 tabular">{formatIsoDate(h.date)}</td>
                    <td className="px-3 py-2">
                      {h.code}
                      {h.coef !== null && h.coef !== 1 ? ` ${h.coef}` : ''}
                    </td>
                    <td className="px-3 py-2">{h.teeth}</td>
                    <td className="px-3 py-2">{h.practitioner}</td>
                    <td className="px-3 py-2">{h.invoice}</td>
                    <td className="px-3 py-2 text-right tabular">
                      {h.amount !== null ? formatEuros(h.amount) : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="text-[13px] text-muted">
        Aide à la décision : le résultat dépend de l’historique enregistré sur ce poste et des règles actives
        (écran Règles). Les contrôles Administratif, Mutuelle et Dossier ne sont pas simulés.
      </p>
    </>
  );
}
