'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const { initDatabase } = require('./database');
const { registerIpcHandlers } = require('./ipc-handlers');

// ─── Settings helpers (simple JSON file, no extra deps) ─────────────────────
const settingsFilePath = () => path.join(app.getPath('userData'), 'settings.json');

function readAppSettings() {
  try {
    const raw = fs.readFileSync(settingsFilePath(), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeAppSettings(data) {
  fs.writeFileSync(settingsFilePath(), JSON.stringify(data, null, 2), 'utf-8');
}

// ─── Auto daily backup ───────────────────────────────────────────────────────
function runAutoDailyBackup(dbPath) {
  try {
    const settings = readAppSettings();
    const backupFolder = settings.backupFolder || '';
    if (!backupFolder) return;

    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    if (settings.lastBackupDate === today) return;

    if (!fs.existsSync(backupFolder)) {
      fs.mkdirSync(backupFolder, { recursive: true });
    }

    const destFile = path.join(backupFolder, `mobileshop_${today}.db`);
    fs.copyFileSync(dbPath, destFile);

    settings.lastBackupDate = today;
    writeAppSettings(settings);
    console.log(`[Backup] Auto-backup created: ${destFile}`);
  } catch (err) {
    console.error('[Backup] Auto-daily-backup failed:', err.message);
  }
}

// ─── Main window ─────────────────────────────────────────────────────────────
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 600,
    backgroundColor: '#0f172a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    icon: fs.existsSync(path.join(__dirname, '..', 'public', 'favicon.ico'))
      ? path.join(__dirname, '..', 'public', 'favicon.ico')
      : undefined,
    titleBarStyle: 'default',
    title: 'MobileShop POS',
  });

  const isDev = !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'build', 'index.html'));
  }

  // Allow F12 to toggle DevTools in any environment
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'mobileshop.db');

  // Initialise DB (creates tables, seeds defaults)
  initDatabase(dbPath);

  // Auto daily backup (non-blocking)
  setImmediate(() => runAutoDailyBackup(dbPath));

  // Register all IPC handlers (db, backup, dialog, settings, invoice/job numbers)
  registerIpcHandlers({ dbPath, readAppSettings, writeAppSettings });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Security: prevent new window navigation
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (event, url) => {
    const isDev = !app.isPackaged;
    if (isDev && url.startsWith('http://localhost:3000')) return;
    if (!isDev && url.startsWith('file://')) return;
    event.preventDefault();
  });

  contents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
});
