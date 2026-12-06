import { useDeferredValue, useId, useState } from 'react';
import { useSuggestions } from '@/api/appHooks';
import { cn } from '@/lib/cn';

/**
 * Champ de saisie avec suggestions (codes CCAM / NGAP, patients connus, praticiens).
 * Liste native <datalist> : accessible au clavier, sans dépendance.
 */
export function AutoInput({
  kind,
  label,
  value,
  onChange,
  placeholder,
  required,
  className,
  uppercase,
}: {
  kind: 'codes' | 'patients' | 'practitioners';
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  uppercase?: boolean;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const q = useDeferredValue(value);
  const { data } = useSuggestions(kind, focused ? q : '');
  return (
    <label className={cn('grid gap-1.5 text-[14px] font-medium', className)}>
      {label}
      <input
        list={`${id}-list`}
        value={value}
        required={required}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(uppercase ? e.target.value.toUpperCase() : e.target.value)}
        className="h-11 rounded-lg border border-line bg-surface px-3 text-[16px] font-normal shadow-card"
      />
      <datalist id={`${id}-list`}>
        {(data ?? []).map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </datalist>
    </label>
  );
}
