import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import { useSettings } from '@/api/hooks';
import { useCurrentControl } from '@/api/appHooks';
import { Button } from '@/components/ui/Button';
import { BrandMark } from '@/components/layout/BrandMark';
import { SEVERITY_META } from '@/components/ui/SeverityBadge';
import { formatDateTime, formatEuros, formatInt, formatIsoDate } from '@/lib/format';
import { cn } from '@/lib/cn';

const SEV_ORDER = { bloq: 0, alerte: 1, info: 2 } as const;
const STATUS = { vu: 'Vu', corrige: 'Corrigé', justifie: 'Justifié' } as const;

/**
 * Rapport imprimable du contrôle (« PDF » : Imprimer → Enregistrer au format PDF).
 * Tous les points, groupés par séance, sans virtualisation, sur fond blanc.
 */
export function RapportPage() {
  const { data: control, isPending } = useCurrentControl();
  const { data: settings } = useSettings();
  const navigate = useNavigate();

  useEffect(() => {
    if (!control) return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [control]);

  if (isPending) return <p className="p-10">Préparation du rapport…</p>;
  if (!control) {
    return (
      <div className="p-10">
        <p>Aucun contrôle à imprimer.</p>
        <Button className="mt-4" onClick={() => void navigate('/controle')}>
          Revenir au contrôle
        </Button>
      </div>
    );
  }
  const s = control.summary;
  const groups = control.groups
    .filter((g) => g.issues.length)
    .map((g) => ({ ...g, worst: Math.min(...g.issues.map((i) => SEV_ORDER[i.severity])) }))
    .sort((a, b) => a.worst - b.worst);

  return (
    <div className="report mx-auto max-w-[1000px] bg-white p-8 text-[13px] text-[#111827] print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Button onClick={() => void navigate('/controle')}>
          <ArrowLeft className="size-4" aria-hidden /> Revenir au contrôle
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden /> Imprimer ou enregistrer en PDF
        </Button>
      </div>

      <header className="mb-5 flex items-start justify-between gap-6 border-b-2 border-[#111827] pb-4">
        <div>
          <div className="text-[12px] font-semibold tracking-wider text-[#1d5bd8] uppercase">
            Rapport de contrôle de facturation
          </div>
          <h1 className="mt-1 font-display text-[24px] font-bold">
            {settings?.centreName || 'Centre de santé'}
          </h1>
          <p className="mt-1 text-[#4b5563]">
            {s.demo ? 'Exemple fictif' : `Export « ${s.fileName} »`} · contrôlé le{' '}
            {formatDateTime(s.createdAt)}
          </p>
        </div>
        <BrandMark className="size-12 shrink-0" />
      </header>

      <section className="mb-6 grid grid-cols-5 gap-3">
        {[
          ['Actes contrôlés', formatInt(s.rows)],
          ['Lignes bloquantes', formatInt(s.blockingLines)],
          ['Alertes', formatInt(s.counts.alerte)],
          ['Informations', formatInt(s.counts.info)],
          ['Montant bloqué', formatEuros(s.blockedAmount)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-md border border-[#d1d5db] p-3">
            <div className="text-[11px] text-[#4b5563]">{l}</div>
            <div className="text-[18px] font-bold">{v}</div>
          </div>
        ))}
      </section>

      {groups.length === 0 ? (
        <p>Aucune anomalie : facturation conforme.</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="mb-4 break-inside-avoid rounded-md border border-[#d1d5db]">
            <div className="flex flex-wrap justify-between gap-2 border-b border-[#d1d5db] bg-[#f3f4f6] px-3 py-2">
              <strong>
                {g.patientName || `Dossier ${g.patientId}`} · dossier {g.patientId}
              </strong>
              <span className="text-[#4b5563]">
                {formatIsoDate(g.date)} · {g.practitioner}
                {g.invoices.length ? ` · facture ${g.invoices.join(', ')}` : ''}
              </span>
            </div>
            <table className="w-full">
              <tbody>
                {g.issues.map((i) => (
                  <tr key={i.key} className="border-b border-[#e5e7eb] align-top last:border-0">
                    <td className={cn('w-24 px-3 py-2 font-semibold', SEVERITY_META[i.severity].text)}>
                      {SEVERITY_META[i.severity].label}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-semibold">{i.label}</div>
                      <div>{i.message}</div>
                      <div className="text-[11px] text-[#6b7280]">
                        {i.ruleId} · {i.source} · ligne {i.line}
                        {i.status ? ` · suivi : ${STATUS[i.status]}` : ''}
                        {i.comment ? ` · « ${i.comment} »` : ''}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))
      )}
      <footer className="mt-6 border-t border-[#d1d5db] pt-3 text-[11px] text-[#6b7280]">
        Contrôle facturation santé — NGAP du 16/11/2026, CCAM v84. Aide à la décision : les points « à
        vérifier » doivent être confirmés au dossier du patient.
      </footer>
    </div>
  );
}
