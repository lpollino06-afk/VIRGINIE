/**
 * Thème clair / sombre / système. Le choix est appliqué en ajoutant la classe `dark` sur <html>.
 */
import { useCallback, useEffect, useState } from 'react';
import { readPref, writePref } from './storage';

export type ThemePref = 'clair' | 'sombre' | 'systeme';
const KEY = 'cfs-theme';
const QUERY = '(prefers-color-scheme: dark)';

export function useTheme(): { pref: ThemePref; setPref: (p: ThemePref) => void; isDark: boolean } {
  const [pref, setPrefState] = useState<ThemePref>(() => readPref(KEY, 'systeme') as ThemePref);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(QUERY).matches);

  // Suit le réglage de Windows (mode sombre) en direct.
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = (): void => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = pref === 'sombre' || (pref === 'systeme' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const setPref = useCallback((p: ThemePref) => {
    writePref(KEY, p);
    setPrefState(p);
  }, []);

  return { pref, setPref, isDark };
}
