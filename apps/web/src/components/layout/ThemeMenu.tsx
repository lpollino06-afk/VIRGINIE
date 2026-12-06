import * as DM from '@radix-ui/react-dropdown-menu';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePref } from '@/lib/theme';

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'clair', label: 'Clair', icon: Sun },
  { value: 'sombre', label: 'Sombre', icon: Moon },
  { value: 'systeme', label: 'Comme Windows', icon: Monitor },
];

/** Choix du thème d'affichage. */
export function ThemeMenu() {
  const { pref, setPref, isDark } = useTheme();
  const Current = isDark ? Moon : Sun;
  return (
    <DM.Root>
      <DM.Trigger
        className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-ink shadow-card hover:bg-surface-2"
        aria-label="Thème d’affichage"
      >
        <Current className="size-[18px]" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-pop"
        >
          <DM.Label className="px-2.5 py-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">
            Thème
          </DM.Label>
          {OPTIONS.map((o) => (
            <DM.Item
              key={o.value}
              onSelect={() => setPref(o.value)}
              className="flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[15px] outline-none data-[highlighted]:bg-surface-2"
            >
              <o.icon className="size-4 text-muted" />
              <span className="flex-1">{o.label}</span>
              {pref === o.value && <Check className="size-4 text-ok" />}
            </DM.Item>
          ))}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
