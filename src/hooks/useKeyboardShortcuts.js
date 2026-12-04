import { useEffect, useRef } from 'react';

/**
 * useKeyboardShortcuts
 *
 * @param {Array<{
 *   key: string,
 *   ctrlKey?: boolean,
 *   shiftKey?: boolean,
 *   altKey?: boolean,
 *   handler: (e: KeyboardEvent) => void,
 *   description: string,
 * }>} shortcuts
 *
 * @returns {Array} – the same shortcuts array (for display in a help panel)
 */
export function useKeyboardShortcuts(shortcuts = []) {
  // Keep a stable ref so the effect doesn't re-run on every render
  const shortcutsRef = useRef(shortcuts);
  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    function onKeyDown(e) {
      // Skip when focus is inside an input / textarea / contenteditable
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable) {
        return;
      }

      for (const sc of shortcutsRef.current) {
        const keyMatch   = e.key.toLowerCase() === sc.key.toLowerCase();
        const ctrlMatch  = !!sc.ctrlKey  === e.ctrlKey;
        const shiftMatch = !!sc.shiftKey === e.shiftKey;
        const altMatch   = !!sc.altKey   === e.altKey;

        if (keyMatch && ctrlMatch && shiftMatch && altMatch) {
          e.preventDefault();
          sc.handler(e);
          break; // first match wins
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []); // intentionally empty — shortcutsRef handles updates

  return shortcuts;
}
