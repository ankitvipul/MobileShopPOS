/**
 * src/platform/initPlatformBridge.js
 * Provides a compatible `window.electronAPI` implementation when running inside
 * Capacitor (Android/iOS) so all existing React pages work seamlessly offline.
 * On Desktop Electron, `window.electronAPI` is already injected by preload.js.
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App as CapApp } from '@capacitor/app';
import {
  initMobileDatabase,
  mobileQuery,
  mobileRun,
  mobileGet,
  mobileTransaction,
} from './mobileDatabase';

function zeroPad(n, width = 4) {
  return String(n).padStart(width, '0');
}

export async function initPlatformBridge() {
  // Desktop Electron already provides window.electronAPI via preload.js
  if (typeof window !== 'undefined' && window.electronAPI) {
    return { platform: 'electron' };
  }

  const isNative = Capacitor.isNativePlatform();
  if (isNative) {
    await initMobileDatabase();
  }

  const dbApi = {
    query: (sql, params = []) => mobileQuery(sql, params),
    run: (sql, params = []) => mobileRun(sql, params),
    get: (sql, params = []) => mobileGet(sql, params),
    transaction: (ops = []) => mobileTransaction(ops),
  };

  const settingsApi = {
    get: async (key) => {
      const row = await dbApi.get('SELECT value FROM settings WHERE key = ?', [key]);
      return row ? row.value : null;
    },
    set: async (key, value) => {
      await dbApi.run(
        "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now','localtime'))",
        [key, String(value)]
      );
      return { success: true };
    },
    getAll: async () => {
      const rows = await dbApi.query('SELECT key, value FROM settings');
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
  };

  const backupApi = {
    now: async () => {
      try {
        const tables = [
          'users',
          'settings',
          'distributors',
          'customers',
          'products',
          'imei_inventory',
          'second_hand_purchases',
          'sales_invoices',
          'invoice_items',
          'payments',
          'repair_jobs',
          'purchase_entries',
        ];
        const snapshot = { exportedAt: new Date().toISOString(), tables: {} };
        for (const t of tables) {
          snapshot.tables[t] = await dbApi.query(`SELECT * FROM ${t}`);
        }
        const stamp = new Date().toISOString().replace(/[T:]/g, '-').slice(0, 19);
        const fileName = `mobileshop_backup_${stamp}.json`;
        const res = await Filesystem.writeFile({
          path: fileName,
          data: JSON.stringify(snapshot, null, 2),
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        });
        if (isNative) {
          await Share.share({
            title: 'MobileShop POS Backup',
            text: `Backup created: ${fileName}`,
            url: res.uri,
          });
        }
        return { success: true, path: res.uri };
      } catch (err) {
        return { success: false, error: err.message };
      }
    },
    setFolder: async (folder) => {
      await settingsApi.set('backup_folder', folder || '');
      return { success: true };
    },
    getFolder: async () => {
      return (await settingsApi.get('backup_folder')) || 'Documents';
    },
  };

  const invoiceApi = {
    getNextNumber: async () => {
      const prefix = (await settingsApi.get('invoice_prefix')) || 'INV';
      const allInvoices = await dbApi.query('SELECT invoice_no FROM sales_invoices');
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
      while (await dbApi.get('SELECT id FROM sales_invoices WHERE invoice_no = ?', [candidate])) {
        candidateNum++;
        candidate = `${prefix}-${zeroPad(candidateNum)}`;
      }
      return candidate;
    },
    savePdf: async ({ html, htmlContent, invoiceNo }) => {
      try {
        const content = htmlContent || html;
        const safeName = `${(invoiceNo || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
        if (isNative && content) {
          const res = await Filesystem.writeFile({
            path: safeName,
            data: content,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
          });
          await Share.share({
            title: `Invoice ${invoiceNo || ''}`,
            text: `Invoice ${invoiceNo || ''} from MobileShop POS`,
            url: res.uri,
          });
          return { success: true, filePath: res.uri };
        }
        if (typeof window !== 'undefined') {
          window.print();
        }
        return { success: true, filePath: safeName };
      } catch (err) {
        return { success: false, error: err.message };
      }
    },
    openPdfFolder: async () => ({ success: false, error: 'Use Share / Documents on mobile' }),
    openPdf: async () => ({ success: false, error: 'Use Share on mobile' }),
  };

  const jobApi = {
    getNextNumber: async () => {
      const prefix = (await settingsApi.get('job_prefix')) || 'JOB';
      const allJobs = await dbApi.query('SELECT job_no FROM repair_jobs');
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
      while (await dbApi.get('SELECT id FROM repair_jobs WHERE job_no = ?', [candidate])) {
        candidateNum++;
        candidate = `${prefix}-${zeroPad(candidateNum)}`;
      }
      return candidate;
    },
  };

  window.electronAPI = {
    isMobile: true,
    platform: Capacitor.getPlatform(),
    db: dbApi,
    backup: backupApi,
    dialog: {
      openFolder: async () => null,
      saveFile: async () => null,
    },
    settings: settingsApi,
    invoice: invoiceApi,
    job: jobApi,
    app: {
      getVersion: async () => {
        if (isNative) {
          try {
            const info = await CapApp.getInfo();
            return info.version || '1.0.0';
          } catch {}
        }
        return '1.0.0';
      },
      getPath: async () => '',
    },
    shell: {
      openExternal: async (url) => {
        if (url && typeof window !== 'undefined') {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        return { success: true };
      },
    },
  };

  return { platform: Capacitor.getPlatform() };
}
