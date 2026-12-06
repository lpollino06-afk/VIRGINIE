import { useState } from 'react';
import { motion } from 'motion/react';
import { PageHeader } from '@/components/ui/PageHeader';
import { RefVersions } from '@/features/nomenclatures/RefVersions';
import { CcamSearch, NgapSearch } from '@/features/nomenclatures/SearchTables';
import { C2sTables, HlfTable, TariffsPanel } from '@/features/nomenclatures/TariffTables';
import { cn } from '@/lib/cn';

const TABS = [
  { key: 'ccam', label: 'CCAM' },
  { key: 'ngap', label: 'NGAP' },
  { key: 'tarifs', label: 'Tarifs NGAP' },
  { key: 'hlf', label: 'Plafonds HLF' },
  { key: 'c2s', label: 'Tarifs C2S' },
] as const;
type Tab = (typeof TABS)[number]['key'];

/** Nomenclatures : référentiels chargés, recherche, tarifs datés, plafonds et tarifs C2S. */
export function NomenclaturesPage() {
  const [tab, setTab] = useState<Tab>('ccam');
  return (
    <>
      <PageHeader
        eyebrow="Référentiels"
        title="Nomenclatures"
        description="CCAM, NGAP, tarifs datés, plafonds HLF et tarifs C2S utilisés par le contrôle. Chaque valeur a une date d’effet et une source."
      />
      <div className="space-y-6">
        <RefVersions />
        <div
          className="flex items-center gap-1 overflow-x-auto border-b border-line"
          role="tablist"
          aria-label="Référentiel"
        >
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'relative h-11 px-4 text-[15px] font-medium whitespace-nowrap transition-colors',
                tab === t.key ? 'text-brand' : 'text-muted hover:text-ink',
              )}
            >
              {t.label}
              {tab === t.key && (
                <motion.span
                  layoutId="nomenc-tab"
                  className="absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-brand"
                />
              )}
            </button>
          ))}
        </div>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          role="tabpanel"
        >
          {tab === 'ccam' && <CcamSearch />}
          {tab === 'ngap' && <NgapSearch />}
          {tab === 'tarifs' && <TariffsPanel />}
          {tab === 'hlf' && <HlfTable />}
          {tab === 'c2s' && <C2sTables />}
        </motion.div>
      </div>
    </>
  );
}
