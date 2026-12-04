import { useCallback, useEffect, useState } from 'react';

/**
 * useLocalStorage<T>
 *
 * @param {string} key           – localStorage key
 * @param {T}      defaultValue  – fallback when key is absent or parse fails
 * @returns {[T, (value: T | ((prev: T) => T)) => void]}
 */
export function useLocalStorage(key, defaultValue) {
  const [storedValue, setStoredValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item !== null ? JSON.parse(item) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  // Keep in sync across tabs / windows
  useEffect(() => {
    function onStorage(e) {
      if (e.key !== key) return;
      try {
        setStoredValue(e.newValue !== null ? JSON.parse(e.newValue) : defaultValue);
      } catch {
        setStoredValue(defaultValue);
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key, defaultValue]);

  const setValue = useCallback(
    (value) => {
      setStoredValue((prev) => {
        const next = typeof value === 'function' ? value(prev) : value;
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch (err) {
          console.error('[useLocalStorage] write failed:', err);
        }
        return next;
      });
    },
    [key]
  );

  return [storedValue, setValue];
}
