import { NavLink } from 'react-router';
import { motion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { FOOTER_NAV, NAV_ITEMS, type NavItem } from '@/app/navigation';
import { cn } from '@/lib/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { ServerStatus } from './ServerStatus';
import { BrandMark } from './BrandMark';

function NavEntry({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'group relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium outline-none transition-colors',
          isActive ? 'text-brand' : 'text-muted hover:bg-surface-2 hover:text-ink',
          collapsed && 'justify-center px-0',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            // Pastille active qui glisse d'un élément à l'autre.
            <motion.span
              layoutId="nav-active"
              className="absolute inset-0 rounded-lg bg-brand-soft"
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
            />
          )}
          <Icon className="relative size-[19px] shrink-0" strokeWidth={isActive ? 2.3 : 1.9} aria-hidden />
          {collapsed ? (
            <span className="sr-only">{item.label}</span>
          ) : (
            <span className="relative truncate">{item.label}</span>
          )}
        </>
      )}
    </NavLink>
  );
  return collapsed ? (
    <Tooltip content={item.label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

/** Barre de navigation latérale, repliable. */
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ type: 'spring', stiffness: 400, damping: 40 }}
      className="sticky top-0 flex h-screen shrink-0 flex-col border-r border-line bg-surface px-3 py-4"
      aria-label="Navigation principale"
    >
      <div className={cn('mb-6 flex items-center gap-3 px-2', collapsed && 'justify-center px-0')}>
        <BrandMark className="size-10 shrink-0" />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-[16px] font-bold tracking-tight">
              Contrôle facturation
            </div>
            <div className="truncate text-[12.5px] text-muted">Santé · NGAP &amp; CCAM</div>
          </div>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <NavEntry key={item.to} item={item} collapsed={collapsed} />
        ))}
      </nav>

      <div className="mt-4 flex flex-col gap-1 border-t border-line pt-4">
        {FOOTER_NAV.map((item) => (
          <NavEntry key={item.to} item={item} collapsed={collapsed} />
        ))}
        <ServerStatus collapsed={collapsed} />
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            'flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] text-muted hover:bg-surface-2 hover:text-ink',
            collapsed && 'justify-center px-0',
          )}
          aria-label={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
        >
          {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
          {!collapsed && 'Replier'}
        </button>
      </div>
    </motion.aside>
  );
}
