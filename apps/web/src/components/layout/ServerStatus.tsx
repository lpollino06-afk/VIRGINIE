import { useHealth } from '@/api/hooks';
import { cn } from '@/lib/cn';

/** Pastille d'état du serveur local (en bas de la barre latérale). */
export function ServerStatus({ collapsed }: { collapsed: boolean }) {
  const { data, isError, isPending } = useHealth();
  const ok = !!data && !isError;
  const label = isPending ? 'Connexion…' : ok ? 'Serveur local actif' : 'Serveur injoignable';
  const detail = ok ? `127.0.0.1:${data.port} · v${data.version}` : 'Relancez start.bat';

  return (
    <div
      className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5', collapsed && 'justify-center px-0')}
      role="status"
      aria-live="polite"
    >
      <span className="relative flex size-2.5 shrink-0">
        {ok && <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-50" />}
        <span
          className={cn(
            'relative inline-flex size-2.5 rounded-full',
            ok ? 'bg-ok' : isPending ? 'bg-muted' : 'bg-bloq',
          )}
        />
      </span>
      {collapsed ? (
        <span className="sr-only">{label}</span>
      ) : (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[13px] font-medium">{label}</span>
          <span className="block truncate text-[12px] text-muted">{detail}</span>
        </span>
      )}
    </div>
  );
}
