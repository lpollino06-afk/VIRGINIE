/**
 * Raccourcis clavier globaux.
 * Les touches simples (/, J, K) sont ignorées pendant la saisie dans un champ.
 */
import { useEffect, useRef } from 'react';

export interface Hotkey {
  /** Touche (insensible à la casse) : '/', 'j', 'k', 'o'… */
  key: string;
  ctrl?: boolean;
  handler: (e: KeyboardEvent) => void;
  /** Autoriser le raccourci même pendant la saisie (ex. Ctrl+O). */
  allowInInput?: boolean;
}

const isTyping = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

export function useHotkeys(hotkeys: Hotkey[]): void {
  const ref = useRef(hotkeys);
  useEffect(() => {
    ref.current = hotkeys;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      for (const h of ref.current) {
        if (e.key.toLowerCase() !== h.key.toLowerCase()) continue;
        if (!!h.ctrl !== (e.ctrlKey || e.metaKey)) continue;
        if (!h.allowInInput && isTyping(e.target)) continue;
        if (e.altKey) continue;
        e.preventDefault();
        h.handler(e);
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
