import { useState } from 'react';
import { ArrowRightLeft, CircleCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useMigrateV16 } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';

/**
 * Reprise de la version 1.6 : les paramètres (localStorage « cfs-params ») se collent ici ;
 * l'historique se reprend par la restauration de sa sauvegarde JSON (écran Historique).
 */
export function MigrationCard() {
  const migrate = useMigrateV16();
  const [json, setJson] = useState('');
  const r = migrate.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[19px]">
          <ArrowRightLeft className="size-5 text-muted" aria-hidden /> Reprendre la version 1.6
        </CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <ol className="list-decimal space-y-1.5 pl-5 text-[14.5px]">
          <li>
            Ouvrez l’ancienne version (fichier controle-facturation.html) dans le même navigateur qu’avant.
          </li>
          <li>
            Appuyez sur <Kbd>F12</Kbd>, onglet <strong>Console</strong>, tapez{' '}
            <code className="rounded bg-surface-2 px-1">copy(localStorage[&apos;cfs-params&apos;])</code> puis{' '}
            <Kbd>Entrée</Kbd> : les paramètres sont copiés.
          </li>
          <li>Collez-les ci-dessous et cliquez sur « Reprendre ».</li>
          <li>
            Pour l’historique : dans la v1.6, « Sauvegarder l’historique », puis ici écran{' '}
            <strong>Historique</strong> → « Restaurer une sauvegarde ».
          </li>
        </ol>
        <textarea
          value={json}
          onChange={(e) => setJson(e.target.value)}
          rows={4}
          spellCheck={false}
          aria-label="Paramètres de la version 1.6 (texte JSON)"
          placeholder='{"centre":"…","devis":"HBLD,HBKD", …}'
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[13px] shadow-card"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={json.trim().length < 2 || migrate.isPending}
            onClick={() =>
              migrate.mutate(json, {
                onSuccess: () => {
                  toast.success('Paramètres de la version 1.6 repris');
                  setJson('');
                },
                onError: (e) =>
                  toast.error('Reprise impossible', {
                    description: e instanceof ApiError ? e.message : String(e),
                  }),
              })
            }
          >
            {migrate.isPending ? 'Reprise…' : 'Reprendre'}
          </Button>
          {r && (
            <span className="flex items-center gap-1.5 text-[14px] text-ok" role="status">
              <CircleCheck className="size-4" aria-hidden />
              {r.settings} réglages, {r.practitioners} praticiens, {r.rules} règles, {r.tariffs} tarifs repris
            </span>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
