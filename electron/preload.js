'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Safely invoke an IPC channel and return the result.
 * All DB / system calls go through this bridge – the renderer never touches
 * Node APIs directly.
 */
const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('electronAPI', {
  // ── Database ──────────────────────────────────────────────────────────────
  db: {
    /**
     * Run a SELECT and return all matching rows.
     * @param {string} sql
     * @param {any[]} [params=[]]
     * @returns {Promise<object[]>}
     */
    query: (sql, params = []) => invoke('db:query', sql, params),

    /**
     * Run an INSERT / UPDATE / DELETE statement.
     * @param {string} sql
     * @param {any[]} [params=[]]
     * @returns {Promise<{ changes: number, lastInsertRowid: number }>}
     */
    run: (sql, params = []) => invoke('db:run', sql, params),

    /**
     * Run a SELECT and return the first matching row (or undefined).
     * @param {string} sql
     * @param {any[]} [params=[]]
     * @returns {Promise<object|undefined>}
     */
    get: (sql, params = []) => invoke('db:get', sql, params),

    /**
     * Execute multiple statements inside a single atomic transaction.
     * @param {{ sql: string, params?: any[] }[]} operations
     * @returns {Promise<{ changes: number, lastInsertRowid: number }[]>}
     */
    transaction: (operations) => invoke('db:transaction', operations),
  },

  // ── Backup & Restore (Local + Google Drive) ───────────────────────────────
  backup: {
    /** Immediately copy the DB to destFolder. */
    now: (destFolder) => invoke('backup:now', destFolder),
    /** Persist the automatic-backup destination folder. */
    setFolder: (folder) => invoke('backup:set-folder', folder),
    /** Retrieve the saved backup folder (empty string if not set). */
    getFolder: () => invoke('backup:get-folder'),
    /** Pick a local .db backup file, restore it, and restart the app. */
    restoreFile: () => invoke('backup:restore-file'),
  },

  gdrive: {
    getStatus: () => invoke('gdrive:get-status'),
    saveConfig: (cfg) => invoke('gdrive:save-config', cfg),
    connect: () => invoke('gdrive:connect'),
    disconnect: () => invoke('gdrive:disconnect'),
    uploadBackup: () => invoke('gdrive:upload-backup'),
    listBackups: () => invoke('gdrive:list-backups'),
    restoreBackup: (fileId) => invoke('gdrive:restore-backup', fileId),
  },

  // ── Native dialogs ────────────────────────────────────────────────────────
  dialog: {
    /** Opens a native folder-picker dialog, returns the chosen path or null. */
    openFolder: () => invoke('dialog:open-folder'),
    /**
     * Opens a native save-file dialog.
     * @param {{ title?: string, defaultPath?: string, filters?: {name:string, extensions:string[]}[] }} options
     * @returns {Promise<string|null>} chosen path or null if cancelled
     */
    saveFile: (options = {}) => invoke('dialog:save-file', options),
  },

  // ── Settings ──────────────────────────────────────────────────────────────
  settings: {
    get: (key) => invoke('settings:get', key),
    set: (key, value) => invoke('settings:set', key, value),
    getAll: () => invoke('settings:get-all'),
  },

  // ── Invoice / Job number generation & PDF ─────────────────────────────────
  invoice: {
    getNextNumber: () => invoke('invoice:get-next-number'),
    savePdf: (payload) => invoke('invoice:save-pdf', payload),
    openPdfFolder: () => invoke('invoice:open-pdf-folder'),
    openPdf: (filePath) => invoke('invoice:open-pdf', filePath),
  },
  job: {
    getNextNumber: () => invoke('job:get-next-number'),
  },

  // ── App info ──────────────────────────────────────────────────────────────
  app: {
    getVersion: () => invoke('app:get-version'),
    getPath: (name) => invoke('app:get-path', name),
  },

  // ── External links (e.g. WhatsApp Web) ────────────────────────────────────
  shell: {
    openExternal: (url) => invoke('shell:open-external', url),
  },
});
