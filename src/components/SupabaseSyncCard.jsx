import React, { useState, useEffect } from 'react';
import { Cloud, RefreshCw, CheckCircle2, AlertTriangle, Save } from 'lucide-react';
import {
  getSyncConfig,
  saveSyncConfig,
  clearSyncConfig,
  testSupabaseConnection,
  syncNow,
  subscribeSyncStatus,
} from '../sync/supabaseSync';

export default function SupabaseSyncCard({ showToast }) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [autoSync, setAutoSync] = useState(false);
  const [lastSync, setLastSync] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ state: 'idle', lastError: null });

  useEffect(() => {
    getSyncConfig().then((cfg) => {
      setUrl(cfg.url);
      setAnonKey(cfg.anonKey);
      setAutoSync(cfg.autoSync);
      setLastSync(cfg.lastSync);
    });
    return subscribeSyncStatus((st) => {
      setStatus(st);
      if (st.lastSync) setLastSync(st.lastSync);
    });
  }, []);

  const handleSaveAndTest = async () => {
    setBusy(true);
    try {
      await testSupabaseConnection(url, anonKey);
      await saveSyncConfig({ url, anonKey, autoSync });
      showToast?.('Supabase connected & sync settings saved!');
    } catch (err) {
      showToast?.('Supabase error: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      await saveSyncConfig({ url, anonKey, autoSync });
      const res = await syncNow();
      if (res.success) {
        showToast?.(`Synced! Pushed ${res.pushed}, Pulled ${res.pulled} records.`);
      } else {
        showToast?.('Sync failed: ' + res.error, 'error');
      }
    } catch (err) {
      showToast?.('Sync error: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    try {
      await clearSyncConfig();
      setUrl('');
      setAnonKey('');
      setAutoSync(false);
      showToast?.('Supabase sync settings cleared & disabled');
    } catch (err) {
      showToast?.('Clear failed: ' + err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-slate-900/60 border border-primary-500/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud size={18} className="text-primary-400" />
          <div>
            <h3 className="text-sm font-semibold text-shop-text">
              Supabase Two-Way Sync (Desktop ↔ Mobile APK)
            </h3>
            <p className="text-xs text-shop-muted">
              Free-tier cloud sync so Desktop & Mobile stay in sync even outside shop Wi-Fi.
            </p>
          </div>
        </div>
        {lastSync && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">
            Last sync: {lastSync}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-shop-muted mb-1">Supabase Project URL</label>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://xyzcompany.supabase.co"
            className="input-field text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-shop-muted mb-1">Supabase Anon Public Key</label>
          <input
            type="password"
            value={anonKey}
            onChange={(e) => setAnonKey(e.target.value)}
            placeholder="eyJhbGciOiJIUzI1NiIs..."
            className="input-field text-sm font-mono"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-shop-text cursor-pointer">
          <input
            type="checkbox"
            checked={autoSync}
            onChange={async (e) => {
              const next = e.target.checked;
              setAutoSync(next);
              if (!next) {
                try {
                  await saveSyncConfig({ url, anonKey, autoSync: false });
                } catch {}
              }
            }}
            className="rounded border-shop-border"
          />
          Auto-sync every 30 seconds when online
        </label>

        <div className="flex items-center gap-2">
          {(url || anonKey || status.state === 'error') && (
            <button
              type="button"
              onClick={handleClear}
              disabled={busy}
              className="btn-secondary text-xs px-3 py-1.5"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveAndTest}
            disabled={busy}
            className="btn-secondary text-xs px-3 py-1.5 gap-1.5"
          >
            <Save size={14} />
            Save & Test
          </button>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={busy || status.state === 'syncing'}
            className="btn-primary text-xs px-3 py-1.5 gap-1.5"
          >
            <RefreshCw size={14} className={status.state === 'syncing' ? 'animate-spin' : ''} />
            {status.state === 'syncing' ? 'Syncing…' : 'Sync Now'}
          </button>
        </div>
      </div>

      {status.state === 'error' && status.lastError && (
        <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
          <AlertTriangle size={14} />
          <span>{status.lastError}</span>
        </div>
      )}
      {status.state === 'synced' && (
        <div className="flex items-center gap-2 text-xs text-green-400 bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2">
          <CheckCircle2 size={14} />
          <span>Synced (Pushed: {status.pushed}, Pulled: {status.pulled})</span>
        </div>
      )}
    </div>
  );
}
