import { useSyncExternalStore } from 'react';

/** Vrai quand le thème sombre est appliqué (classe `dark` sur <html>), mis à jour en direct. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const obs = new MutationObserver(onChange);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      return () => obs.disconnect();
    },
    () => document.documentElement.classList.contains('dark'),
  );
}
