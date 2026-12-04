import React, { createContext, useContext, useCallback } from 'react';

const DatabaseContext = createContext(null);

export function DatabaseProvider({ children }) {
  // ── Core DB helpers ──────────────────────────────────────────────────────
  const query = useCallback((sql, params = []) => {
    return window.electronAPI.db.query(sql, params);
  }, []);

  const run = useCallback((sql, params = []) => {
    return window.electronAPI.db.run(sql, params);
  }, []);

  const get = useCallback((sql, params = []) => {
    return window.electronAPI.db.get(sql, params);
  }, []);

  const transaction = useCallback((ops) => {
    return window.electronAPI.db.transaction(ops);
  }, []);

  // ── Settings helpers ─────────────────────────────────────────────────────
  const settingsGet = useCallback((key) => {
    return window.electronAPI.settings.get(key);
  }, []);

  const settingsSet = useCallback((key, value) => {
    return window.electronAPI.settings.set(key, value);
  }, []);

  const settingsGetAll = useCallback(() => {
    return window.electronAPI.settings.getAll();
  }, []);

  // ── Backup helpers ───────────────────────────────────────────────────────
  const backupNow = useCallback((folder) => {
    return window.electronAPI.backup.now(folder);
  }, []);

  const backupSetFolder = useCallback((folder) => {
    return window.electronAPI.backup.setFolder(folder);
  }, []);

  const backupGetFolder = useCallback(() => {
    return window.electronAPI.backup.getFolder();
  }, []);

  const value = {
    db: { query, run, get, transaction },
    settings: { get: settingsGet, set: settingsSet, getAll: settingsGetAll },
    backup: { now: backupNow, setFolder: backupSetFolder, getFolder: backupGetFolder },
  };

  return (
    <DatabaseContext.Provider value={value}>
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used inside DatabaseProvider');
  return ctx;
}

export default DatabaseContext;
