import { Stethoscope } from 'lucide-react';
import { toast } from 'sonner';
import { SPECIALTIES, type PractitionerView } from '@cfs/shared';
import { usePractitioners, useUpdatePractitioner } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatInt } from '@/lib/format';
import { cn } from '@/lib/cn';

const SECTORS: { value: PractitionerView['sector']; label: string }[] = [
  { value: '', label: 'Non renseigné' },
  { value: '1', label: 'Secteur 1' },
  { value: '2', label: 'Secteur 2' },
  { value: 'OPTAM', label: 'Secteur 2 OPTAM' },
];

const select = 'h-9 w-full rounded-lg border border-line bg-surface px-2 text-[14px]';

/**
 * Praticiens : spécialité (utilisée par les règles de compétence), secteur, actif.
 * Liste = praticiens déjà paramétrés + ceux vus dans l'export en cours. Enregistré à chaque changement.
 */
export function PractitionersCard() {
  const { data, isPending } = usePractitioners();
  const update = useUpdatePractitioner();

  const save = (p: PractitionerView, patch: Partial<PractitionerView>): void => {
    const next = { ...p, ...patch };
    update.mutate(
      { name: p.name, specialty: next.specialty, sector: next.sector, active: next.active },
      {
        onSuccess: () => toast.success(`${p.name} : enregistré`, { duration: 1600 }),
        onError: (e) =>
          toast.error('Enregistrement impossible', {
            description: e instanceof ApiError ? e.message : String(e),
          }),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[19px]">
          <Stethoscope className="size-5 text-muted" aria-hidden /> Praticiens
        </CardTitle>
      </CardHeader>
      <CardBody>
        {isPending ? (
          <Skeleton className="h-40" />
        ) : !data?.length ? (
          <p className="text-[15px] text-muted">
            Les praticiens apparaissent ici dès qu’un export a été importé.
          </p>
        ) : (
          <div className="scroll-thin max-h-[480px] overflow-auto rounded-lg border border-line">
            <table className="w-full text-[14.5px]">
              <thead className="sticky top-0 z-10 bg-surface-2 text-left text-[13px] text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Praticien</th>
                  <th className="w-44 px-3 py-2 font-semibold">Spécialité</th>
                  <th className="w-48 px-3 py-2 font-semibold">Secteur</th>
                  <th className="w-20 px-3 py-2 text-center font-semibold">Actif</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.name} className={cn('border-t border-line', !p.active && 'text-muted')}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{p.name}</div>
                      {p.seenIn > 0 && (
                        <div className="text-[12.5px] text-muted">
                          {formatInt(p.seenIn)} actes dans l’export en cours
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Spécialité de ${p.name}`}
                        value={p.specialty}
                        onChange={(e) => save(p, { specialty: e.target.value })}
                        className={select}
                      >
                        <option value="">Non renseignée</option>
                        {SPECIALTIES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Secteur de ${p.name}`}
                        value={p.sector}
                        onChange={(e) => save(p, { sector: e.target.value as PractitionerView['sector'] })}
                        className={select}
                      >
                        {SECTORS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${p.name} actif`}
                        checked={p.active}
                        onChange={(e) => save(p, { active: e.target.checked })}
                        className="size-4 accent-[var(--brand)]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[13px] text-muted">
          La spécialité complète celle de l’export et sert aux règles qui dépendent de la qualification du
          praticien (ex. Z dentaire réservé aux spécialistes qualifiés en ODF). Elle s’applique au prochain
          contrôle.
        </p>
      </CardBody>
    </Card>
  );
}
