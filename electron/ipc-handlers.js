'use strict';

/**
 * electron/ipc-handlers.js
 * Registers all ipcMain handlers consumed by the renderer via window.electronAPI.
 *
 * Call registerIpcHandlers({ dbPath, readAppSettings, writeAppSettings })
 * once from main.js after the DB is initialised.
 */

const { ipcMain, app, dialog, BrowserWindow, shell } = require('electron');
const { execFile } = require('child_process');
const http = require('http');
const https = require('https');
const path = require('path');
const fs   = require('fs');

const { getDb } = require('./database');

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Zero-pad a number to `width` digits. */
function zeroPad(n, width = 4) {
  return String(n).padStart(width, '0');
}

/** YYYY-MM-DD timestamp string. */
function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Copy the SQLite DB file to destFolder.
 * Returns the full path of the new backup file.
 */
function performBackup(dbPath, destFolder) {
  if (!destFolder || !destFolder.trim()) {
    throw new Error('Destination folder is not set.');
  }
  if (!fs.existsSync(destFolder)) {
    fs.mkdirSync(destFolder, { recursive: true });
  }
  const stamp = new Date().toISOString().replace(/[T:]/g, '-').slice(0, 19);
  const destFile = path.join(destFolder, `mobileshop_${stamp}.db`);
  fs.copyFileSync(dbPath, destFile);
  return destFile;
}

// ─── Main registration function ───────────────────────────────────────────────

/**
 * @param {{ dbPath: string, readAppSettings: () => object, writeAppSettings: (data: object) => void }} ctx
 */
function registerIpcHandlers({ dbPath, readAppSettings, writeAppSettings }) {
  const db = getDb();

  // ── Database ──────────────────────────────────────────────────────────────

  /** SELECT → returns all rows */
  ipcMain.handle('db:query', (_e, sql, params = []) => {
    try {
      return db.prepare(sql).all(params);
    } catch (err) {
      console.error('[IPC db:query]', err.message, '\nSQL:', sql);
      throw err;
    }
  });

  /** INSERT / UPDATE / DELETE → returns { changes, lastInsertRowid } */
  ipcMain.handle('db:run', (_e, sql, params = []) => {
    try {
      const info = db.prepare(sql).run(params);
      return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
    } catch (err) {
      console.error('[IPC db:run]', err.message, '\nSQL:', sql);
      throw err;
    }
  });

  /** SELECT → returns first row or undefined */
  ipcMain.handle('db:get', (_e, sql, params = []) => {
    try {
      return db.prepare(sql).get(params) ?? null;
    } catch (err) {
      console.error('[IPC db:get]', err.message, '\nSQL:', sql);
      throw err;
    }
  });

  /**
   * Atomic transaction.
   * operations: Array<{ sql: string, params?: any[] }>
   * Returns Array<{ changes, lastInsertRowid }>
   */
  ipcMain.handle('db:transaction', (_e, operations) => {
    try {
      const results = [];
      const run = db.transaction(() => {
        for (const op of operations) {
          const info = db.prepare(op.sql).run(op.params ?? []);
          results.push({ changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) });
        }
      });
      run();
      return results;
    } catch (err) {
      console.error('[IPC db:transaction]', err.message);
      throw err;
    }
  });

  // ── Backup ────────────────────────────────────────────────────────────────

  /** Immediately back up the DB to the given folder. */
  ipcMain.handle('backup:now', (_e, destFolder) => {
    try {
      const dest = performBackup(dbPath, destFolder);
      // Update lastBackupDate so the daily check is satisfied
      const settings = readAppSettings();
      settings.lastBackupDate = todayStamp();
      writeAppSettings(settings);
      return { success: true, path: dest };
    } catch (err) {
      console.error('[IPC backup:now]', err.message);
      return { success: false, error: err.message };
    }
  });

  /** Save the backup folder preference to userData/settings.json. */
  ipcMain.handle('backup:set-folder', (_e, folder) => {
    try {
      const settings = readAppSettings();
      settings.backupFolder = folder;
      writeAppSettings(settings);
      // Also mirror into the DB settings table so the React UI can read it
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('backup_folder', ?)").run(folder);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  /** Return the currently saved backup folder (empty string if not set). */
  ipcMain.handle('backup:get-folder', () => {
    const settings = readAppSettings();
    return settings.backupFolder || '';
  });

  // ── Native dialogs ────────────────────────────────────────────────────────

  /** Open a native folder-picker; returns the chosen path or null. */
  ipcMain.handle('dialog:open-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select Folder',
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  /**
   * Open a native save-file dialog.
   * options: { title?, defaultPath?, filters? }
   * Returns the chosen path or null.
   */
  ipcMain.handle('dialog:save-file', async (_e, options = {}) => {
    const result = await dialog.showSaveDialog({
      title: options.title || 'Save File',
      defaultPath: options.defaultPath,
      filters: options.filters || [{ name: 'All Files', extensions: ['*'] }],
    });
    return result.canceled ? null : (result.filePath ?? null);
  });

  // ── Settings (DB-backed) ──────────────────────────────────────────────────

  /** Get a single setting value by key. */
  ipcMain.handle('settings:get', (_e, key) => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : null;
  });

  /** Set (upsert) a single setting value. */
  ipcMain.handle('settings:set', (_e, key, value) => {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, String(value));
    return { success: true };
  });

  /** Return all settings as a plain key→value object. */
  ipcMain.handle('settings:get-all', () => {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  });

  // ── Invoice number generation ─────────────────────────────────────────────

  /**
   * Returns the next invoice number string, e.g. "INV-0042".
   * Reads the prefix from settings and ensures uniqueness against sales_invoices.
   */
  ipcMain.handle('invoice:get-next-number', () => {
    const prefixRow = db.prepare("SELECT value FROM settings WHERE key = 'invoice_prefix'").get();
    const prefix = (prefixRow ? prefixRow.value : 'INV') || 'INV';

    const allInvoices = db.prepare("SELECT invoice_no FROM sales_invoices").all();
    let maxNum = 0;
    for (const inv of allInvoices) {
      if (inv.invoice_no) {
        const match = inv.invoice_no.match(/(\d+)$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    }

    let candidateNum = maxNum + 1;
    let candidate = `${prefix}-${zeroPad(candidateNum)}`;
    while (db.prepare("SELECT id FROM sales_invoices WHERE invoice_no = ?").get(candidate)) {
      candidateNum++;
      candidate = `${prefix}-${zeroPad(candidateNum)}`;
    }

    return candidate;
  });

  // ── Repair job number generation ──────────────────────────────────────────

  /**
   * Returns the next job number string, e.g. "JOB-0007".
   * Reads the prefix from settings and ensures uniqueness against repair_jobs.
   */
  ipcMain.handle('job:get-next-number', () => {
    const prefixRow = db.prepare("SELECT value FROM settings WHERE key = 'job_prefix'").get();
    const prefix = (prefixRow ? prefixRow.value : 'JOB') || 'JOB';

    const allJobs = db.prepare("SELECT job_no FROM repair_jobs").all();
    let maxNum = 0;
    for (const j of allJobs) {
      if (j.job_no) {
        const match = j.job_no.match(/(\d+)$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    }

    let candidateNum = maxNum + 1;
    let candidate = `${prefix}-${zeroPad(candidateNum)}`;
    while (db.prepare("SELECT id FROM repair_jobs WHERE job_no = ?").get(candidate)) {
      candidateNum++;
      candidate = `${prefix}-${zeroPad(candidateNum)}`;
    }

    return candidate;
  });

  // ── App info ──────────────────────────────────────────────────────────────

  ipcMain.handle('app:get-version', () => app.getVersion());

  ipcMain.handle('app:get-path', (_e, name) => {
    try {
      return app.getPath(name);
    } catch {
      return null;
    }
  });

  ipcMain.handle('shell:open-external', (_e, url) => {
    return shell.openExternal(url);
  });

  // ── Invoice PDF Generation, Local Archive & Clipboard Copy ────────────────

  function getInvoicesFolder() {
    const dir = path.join(app.getPath('documents'), 'MobileShopPOS', 'Invoices');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  function copyFileToClipboardWin(filePath) {
    return new Promise((resolve) => {
      if (process.platform !== 'win32') return resolve(false);
      const escaped = filePath.replace(/'/g, "''");
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', `Set-Clipboard -Path '${escaped}'`],
        { windowsHide: true },
        (err) => resolve(!err)
      );
    });
  }

  ipcMain.handle('invoice:save-pdf', async (_e, { invoiceNo, customerName, htmlContent, copyToClipboard = true }) => {
    const folderPath = getInvoicesFolder();
    const safeCust = String(customerName || 'Customer')
      .replace(/[<>:"/\\|?*]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 40) || 'Customer';
    const safeInv = String(invoiceNo || 'INV').replace(/[<>:"/\\|?*]+/g, '').trim();
    const filePath = path.join(folderPath, `${safeInv}_${safeCust}.pdf`);

    const pdfWin = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    try {
      await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
      const pdfBuffer = await pdfWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
      });
      fs.writeFileSync(filePath, pdfBuffer);
      const copied = copyToClipboard ? await copyFileToClipboardWin(filePath) : false;
      return { success: true, filePath, folderPath, copiedToClipboard: copied };
    } finally {
      if (!pdfWin.isDestroyed()) pdfWin.close();
    }
  });

  ipcMain.handle('invoice:open-pdf-folder', () => {
    const folderPath = getInvoicesFolder();
    return shell.openPath(folderPath);
  });

  ipcMain.handle('invoice:open-pdf', (_e, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) return 'File not found';
    return shell.openPath(filePath);
  });

  // ── Local DB Restore (.db file) ──────────────────────────────────────────

  function replaceDbAndRelaunch(sourceFile) {
    // Validate SQLite header
    const fd = fs.openSync(sourceFile, 'r');
    const headerBuf = Buffer.alloc(16);
    fs.readSync(fd, headerBuf, 0, 16, 0);
    fs.closeSync(fd);
    if (!headerBuf.toString('utf8').startsWith('SQLite format 3')) {
      throw new Error('Selected file is not a valid MobileShop SQLite (.db) backup.');
    }

    // Close active DB before replacing file
    try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch {}
    try { db.close(); } catch {}

    // Remove stale WAL/SHM files
    for (const ext of ['-wal', '-shm']) {
      if (fs.existsSync(dbPath + ext)) {
        try { fs.unlinkSync(dbPath + ext); } catch {}
      }
    }
    fs.copyFileSync(sourceFile, dbPath);
    app.relaunch();
    app.exit(0);
  }

  ipcMain.handle('backup:restore-file', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const res = await dialog.showOpenDialog(win, {
      title: 'Select MobileShop Backup (.db) to Restore',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (res.canceled || !res.filePaths?.length) {
      return { canceled: true };
    }
    replaceDbAndRelaunch(res.filePaths[0]);
    return { success: true };
  });

  // ── Google Drive Cloud Backup & Restore (OAuth2 Loopback + Drive v3) ──────

  function httpsJson(urlStr, options = {}, bodyStr = null) {
    return new Promise((resolve, reject) => {
      const u = new URL(urlStr);
      const req = https.request({
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: options.method || 'GET',
        headers: options.headers || {},
      }, (res) => {
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed = null;
          try { parsed = JSON.parse(raw); } catch { parsed = { raw }; }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const err = new Error(parsed?.error_description || parsed?.error?.message || `HTTP ${res.statusCode}: ${raw.slice(0, 200)}`);
            err.statusCode = res.statusCode;
            err.oauthError = parsed?.error || '';
            reject(err);
          }
        });
      });
      req.on('error', reject);
      if (bodyStr) req.write(bodyStr);
      req.end();
    });
  }

  function httpsDownloadToFile(urlStr, headers, destFile) {
    return new Promise((resolve, reject) => {
      const u = new URL(urlStr);
      const req = https.request({
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'GET',
        headers,
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return httpsDownloadToFile(res.headers.location, headers, destFile).then(resolve, reject);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const err = new Error(`Download failed with HTTP ${res.statusCode}`);
          err.statusCode = res.statusCode;
          return reject(err);
        }
        const out = fs.createWriteStream(destFile);
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(destFile)));
        out.on('error', reject);
      });
      req.on('error', reject);
      req.end();
    });
  }

  function clearGdriveTokens() {
    const cur = readAppSettings();
    writeAppSettings({
      ...cur,
      gdrive_tokens: null,
    });
  }

  async function getValidGdriveToken(forceRefresh = false) {
    const s = readAppSettings();
    const tokens = s.gdrive_tokens;
    const clientId = (s.gdrive_client_id || '').trim();
    const clientSecret = (s.gdrive_client_secret || '').trim();
    if (!tokens?.refresh_token && !tokens?.access_token) {
      throw new Error('Google Drive कनेक्ट नहीं है। कृपया "Connect Google Drive" पर क्लिक करके लॉगिन करें।');
    }
    const now = Date.now();
    if (!forceRefresh && tokens.access_token && tokens.expiry_date && now < tokens.expiry_date - 60000) {
      return tokens.access_token;
    }
    if (!tokens.refresh_token || !clientId || !clientSecret) {
      clearGdriveTokens();
      throw new Error('Google Drive सत्र समाप्त हो गया है। कृपया "Connect Google Drive" पर क्लिक करके फिर से लॉगिन करें।');
    }
    const form = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }).toString();
    try {
      const refreshed = await httpsJson('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(form),
        },
      }, form);
      const latest = readAppSettings();
      const updatedTokens = {
        ...(latest.gdrive_tokens || tokens),
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token || tokens.refresh_token,
        expiry_date: Date.now() + (Number(refreshed.expires_in || 3600) * 1000),
      };
      writeAppSettings({ ...latest, gdrive_tokens: updatedTokens });
      return updatedTokens.access_token;
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (err?.oauthError === 'invalid_grant' || err?.statusCode === 400 || err?.statusCode === 401 || msg.includes('expired') || msg.includes('revoked')) {
        clearGdriveTokens();
        throw new Error('Google Drive टोकन एक्सपायर या रद्द हो गया है। कृपया नीचे "Connect Google Drive" पर क्लिक करके फिर से लॉगिन करें। (स्थायी समाधान के लिए Google Cloud में OAuth App को "Publish App" / Production में कर दें)');
      }
      throw err;
    }
  }

  async function withValidGdriveToken(taskFn) {
    const token = await getValidGdriveToken(false);
    try {
      return await taskFn(token);
    } catch (err) {
      if (err?.statusCode === 401) {
        const freshToken = await getValidGdriveToken(true);
        return await taskFn(freshToken);
      }
      throw err;
    }
  }

  async function ensureGdriveBackupFolder(accessToken) {
    const q = encodeURIComponent("name = 'MobileShopPOS_Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
    const list = await httpsJson(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (list.files && list.files.length > 0) {
      return list.files[0].id;
    }
    const meta = JSON.stringify({
      name: 'MobileShopPOS_Backups',
      mimeType: 'application/vnd.google-apps.folder',
    });
    const created = await httpsJson('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(meta),
      },
    }, meta);
    return created.id;
  }

  ipcMain.handle('gdrive:get-status', () => {
    const s = readAppSettings();
    return {
      configured: Boolean(s.gdrive_client_id && s.gdrive_client_secret),
      connected: Boolean(s.gdrive_tokens?.refresh_token || s.gdrive_tokens?.access_token),
      clientId: s.gdrive_client_id || '',
      email: s.gdrive_email || '',
      lastSync: s.gdrive_last_sync || '',
    };
  });

  ipcMain.handle('gdrive:save-config', (_e, { clientId, clientSecret }) => {
    const s = readAppSettings();
    writeAppSettings({
      ...s,
      gdrive_client_id: (clientId || '').trim(),
      gdrive_client_secret: (clientSecret || '').trim(),
    });
    return { success: true };
  });

  ipcMain.handle('gdrive:disconnect', () => {
    const s = readAppSettings();
    writeAppSettings({
      ...s,
      gdrive_tokens: null,
      gdrive_email: '',
    });
    return { success: true };
  });

  ipcMain.handle('gdrive:connect', () => {
    const s = readAppSettings();
    const clientId = (s.gdrive_client_id || '').trim();
    const clientSecret = (s.gdrive_client_secret || '').trim();
    if (!clientId || !clientSecret) {
      throw new Error('Please enter Google OAuth Client ID and Client Secret first.');
    }

    return new Promise((resolve, reject) => {
      const server = http.createServer(async (req, res) => {
        try {
          const reqUrl = new URL(req.url, 'http://127.0.0.1');
          if (reqUrl.pathname !== '/oauth2callback') {
            res.writeHead(404);
            return res.end('Not found');
          }
          const code = reqUrl.searchParams.get('code');
          const errParam = reqUrl.searchParams.get('error');
          if (errParam || !code) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h2>Google Sign-In Cancelled or Failed</h2><p>You can close this tab and return to MobileShop POS.</p>');
            server.close();
            return reject(new Error(errParam || 'Authorization code not received'));
          }

          const port = server.address().port;
          const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
          const form = new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }).toString();

          const tokenRes = await httpsJson('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'Content-Length': Buffer.byteLength(form),
            },
          }, form);

          let email = '';
          try {
            const info = await httpsJson('https://www.googleapis.com/oauth2/v2/userinfo', {
              headers: { Authorization: `Bearer ${tokenRes.access_token}` },
            });
            email = info.email || '';
          } catch {}

          const cur = readAppSettings();
          writeAppSettings({
            ...cur,
            gdrive_tokens: {
              access_token: tokenRes.access_token,
              refresh_token: tokenRes.refresh_token || cur.gdrive_tokens?.refresh_token,
              expiry_date: Date.now() + (Number(tokenRes.expires_in || 3600) * 1000),
            },
            gdrive_email: email,
          });

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<div style="font-family:Arial;text-align:center;padding:40px;"><h2 style="color:green;">Google Drive Connected!</h2><p>You can close this browser tab and return to MobileShop POS.</p></div>');
          server.close();
          resolve({ success: true, email });
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<h2>Error connecting Google Drive</h2><p>${err.message}</p>`);
          server.close();
          reject(err);
        }
      });

      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email');
        authUrl.searchParams.set('access_type', 'offline');
        authUrl.searchParams.set('prompt', 'consent');
        shell.openExternal(authUrl.toString());
      });

      setTimeout(() => {
        try { server.close(); } catch {}
      }, 180000);
    });
  });

  ipcMain.handle('gdrive:upload-backup', async () => {
    try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch {}
    const stamp = new Date().toISOString().replace(/[T:]/g, '-').slice(0, 19);
    const fileName = `mobileshop_backup_${stamp}.db`;
    const dbBuffer = fs.readFileSync(dbPath);

    const uploaded = await withValidGdriveToken(async (accessToken) => {
      const folderId = await ensureGdriveBackupFolder(accessToken);
      const boundary = '----MobileShopPOSBoundary' + Date.now();
      const metadataPart = Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        JSON.stringify({ name: fileName, parents: [folderId] }) +
        `\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`
      );
      const endPart = Buffer.from(`\r\n--${boundary}--`);
      const multipartBody = Buffer.concat([metadataPart, dbBuffer, endPart]);

      return new Promise((resolve, reject) => {
        const req = https.request({
          hostname: 'www.googleapis.com',
          path: '/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime,size',
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
            'Content-Length': multipartBody.length,
          },
        }, (res) => {
          const chunks = [];
          res.on('data', (d) => chunks.push(d));
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            let parsed = null;
            try { parsed = JSON.parse(raw); } catch { parsed = { raw }; }
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(parsed);
            } else {
              const err = new Error(parsed?.error?.message || `Upload failed (${res.statusCode})`);
              err.statusCode = res.statusCode;
              reject(err);
            }
          });
        });
        req.on('error', reject);
        req.write(multipartBody);
        req.end();
      });
    });

    const syncTime = new Date().toLocaleString('en-IN');
    const cur = readAppSettings();
    writeAppSettings({ ...cur, gdrive_last_sync: syncTime });

    return { success: true, file: uploaded, lastSync: syncTime };
  });

  ipcMain.handle('gdrive:list-backups', async () => {
    return withValidGdriveToken(async (accessToken) => {
      const folderId = await ensureGdriveBackupFolder(accessToken);
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const list = await httpsJson(
        `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=15&fields=files(id,name,createdTime,size)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      return list.files || [];
    });
  });

  ipcMain.handle('gdrive:restore-backup', async (_e, fileId) => {
    if (!fileId) throw new Error('Backup file ID is required.');
    const tmpFile = path.join(app.getPath('temp'), `restore_mobileshop_${Date.now()}.db`);
    await withValidGdriveToken(async (accessToken) => {
      await httpsDownloadToFile(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { Authorization: `Bearer ${accessToken}` },
        tmpFile
      );
    });
    replaceDbAndRelaunch(tmpFile);
    return { success: true };
  });

  console.log('[IPC] All handlers registered.');
}

module.exports = { registerIpcHandlers };
