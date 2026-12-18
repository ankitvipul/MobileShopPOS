import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings, Store, Database, Users, Shield, Receipt,
  Building2, Save, FolderOpen, RefreshCw, CheckCircle2,
  AlertTriangle, Plus, Trash2, KeyRound, Cloud, Upload,
  RotateCcw, LogOut, HelpCircle
} from 'lucide-react';
import { formatCurrency, formatDate } from '../utils/formatters';
import SupabaseSyncCard from '../components/SupabaseSyncCard';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('shop'); // 'shop' | 'backup' | 'users' | 'distributors'
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg border shadow-xl text-sm font-medium ${
          toast.type === 'error' ? 'bg-red-900/90 text-red-200 border-red-500/50' : 'bg-green-900/90 text-green-200 border-green-500/50'
        }`}>
          {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="border-b border-shop-border pb-5">
        <h1 className="text-2xl font-bold text-shop-text flex items-center gap-2.5">
          <Settings className="text-primary-400" />
          System Settings & Control Panel
        </h1>
        <p className="text-sm text-shop-muted mt-0.5">
          Configure shop details, local offline backup sync, role permissions, and suppliers
        </p>
      </div>

      {/* Settings Tabs */}
      <div className="flex bg-shop-card border border-shop-border rounded-xl p-1 gap-1 max-w-2xl">
        <button
          onClick={() => setActiveTab('shop')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'shop' ? 'bg-primary-600 text-white shadow-sm' : 'text-shop-muted hover:text-shop-text'
          }`}
        >
          <Store size={15} />
          Shop Profile
        </button>

        <button
          onClick={() => setActiveTab('backup')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'backup' ? 'bg-primary-600 text-white shadow-sm' : 'text-shop-muted hover:text-shop-text'
          }`}
        >
          <Database size={15} />
          Offline & Backup
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'users' ? 'bg-primary-600 text-white shadow-sm' : 'text-shop-muted hover:text-shop-text'
          }`}
        >
          <Users size={15} />
          Users & Roles
        </button>

        <button
          onClick={() => setActiveTab('distributors')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'distributors' ? 'bg-primary-600 text-white shadow-sm' : 'text-shop-muted hover:text-shop-text'
          }`}
        >
          <Building2 size={15} />
          Distributors
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'shop' && <ShopProfileTab showToast={showToast} />}
      {activeTab === 'backup' && <BackupTab showToast={showToast} />}
      {activeTab === 'users' && <UsersTab showToast={showToast} />}
      {activeTab === 'distributors' && <DistributorsTab showToast={showToast} />}
    </div>
  );
}

// ─── TAB 1: SHOP PROFILE ──────────────────────────────────────────────────────

function ShopProfileTab({ showToast }) {
  const [profile, setProfile] = useState({
    shop_name: 'Mobile Hub & Repair Care',
    shop_phone: '',
    shop_address: '',
    gst_no: '',
    invoice_prefix: 'INV',
    job_prefix: 'JOB',
    currency_symbol: '₹',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      if (!window.electronAPI?.settings) return;
      try {
        const rows = await window.electronAPI.settings.getAll();
        if (rows && typeof rows === 'object') {
          setProfile((prev) => ({ ...prev, ...rows }));
        }
      } catch (e) {}
    }
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (window.electronAPI?.settings) {
        for (const [k, v] of Object.entries(profile)) {
          await window.electronAPI.settings.set(k, v);
        }
      }
      showToast('Shop profile saved successfully');
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card space-y-5">
      <h2 className="text-base font-bold text-shop-text">Store Identity & Invoice Header</h2>

      <form onSubmit={handleSave} className="space-y-4 max-w-2xl">
        <div>
          <label className="text-xs font-semibold text-shop-text block mb-1">Store / Business Name *</label>
          <input
            type="text"
            required
            value={profile.shop_name}
            onChange={(e) => setProfile({ ...profile, shop_name: e.target.value })}
            className="input-field text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">Contact Phone</label>
            <input
              type="text"
              value={profile.shop_phone}
              onChange={(e) => setProfile({ ...profile, shop_phone: e.target.value })}
              className="input-field text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">GSTIN Number</label>
            <input
              type="text"
              value={profile.gst_no}
              onChange={(e) => setProfile({ ...profile, gst_no: e.target.value })}
              placeholder="e.g. 27ABCDE1234F1Z5"
              className="input-field text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-shop-text block mb-1">Complete Store Address</label>
          <textarea
            rows="2"
            value={profile.shop_address}
            onChange={(e) => setProfile({ ...profile, shop_address: e.target.value })}
            className="input-field text-sm"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">Bill Prefix</label>
            <input
              type="text"
              value={profile.invoice_prefix}
              onChange={(e) => setProfile({ ...profile, invoice_prefix: e.target.value })}
              className="input-field text-sm font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">Repair Job Prefix</label>
            <input
              type="text"
              value={profile.job_prefix}
              onChange={(e) => setProfile({ ...profile, job_prefix: e.target.value })}
              className="input-field text-sm font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">Currency Symbol</label>
            <input
              type="text"
              value={profile.currency_symbol}
              onChange={(e) => setProfile({ ...profile, currency_symbol: e.target.value })}
              className="input-field text-sm"
            />
          </div>
        </div>

        <button type="submit" disabled={saving} className="btn-primary mt-2">
          <Save size={16} />
          {saving ? 'Saving...' : 'Save Profile Changes'}
        </button>
      </form>
    </div>
  );
}

// ─── TAB 2: BACKUP & OFFLINE-FIRST ───────────────────────────────────────────

function BackupTab({ showToast }) {
  const [backupFolder, setBackupFolder] = useState('');
  const [lastBackupDate, setLastBackupDate] = useState('Never');
  const [backingUp, setBackingUp] = useState(false);

  // Google Drive State
  const [gdriveStatus, setGdriveStatus] = useState({ configured: false, connected: false, clientId: '', email: '', lastSync: '' });
  const [clientIdInput, setClientIdInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const [gdriveBusy, setGdriveBusy] = useState(false);
  const [gdriveError, setGdriveError] = useState('');
  const [driveFiles, setDriveFiles] = useState([]);

  const loadGdriveStatus = useCallback(async () => {
    if (!window.electronAPI?.gdrive) return;
    try {
      const st = await window.electronAPI.gdrive.getStatus();
      setGdriveStatus(st);
      if (st.clientId) setClientIdInput(st.clientId);
      if (st.connected) setGdriveError('');
    } catch (e) {}
  }, []);

  useEffect(() => {
    async function loadBackupInfo() {
      if (!window.electronAPI?.backup) return;
      try {
        const folder = await window.electronAPI.backup.getFolder();
        if (folder) setBackupFolder(folder);
      } catch (e) {}
    }
    loadBackupInfo();
    loadGdriveStatus();
  }, [loadGdriveStatus]);

  const handleSelectFolder = async () => {
    if (!window.electronAPI?.dialog) return;
    try {
      const folderPath = await window.electronAPI.dialog.openFolder();
      if (folderPath) {
        setBackupFolder(folderPath);
        await window.electronAPI.backup.setFolder(folderPath);
        showToast('Backup folder set to: ' + folderPath);
      }
    } catch (err) {
      showToast('Folder selection error: ' + err.message, 'error');
    }
  };

  const handleBackupNow = async () => {
    if (!backupFolder) {
      showToast('Please select a backup folder first', 'error');
      return;
    }
    setBackingUp(true);
    try {
      const result = await window.electronAPI.backup.now(backupFolder);
      if (result?.success) {
        const now = new Date().toLocaleString('en-IN');
        setLastBackupDate(now);
        const savedName = result.path ? result.path.split(/[\\/]/).pop() : (result.filename || 'mobileshop.db');
        showToast(`Backup successful: ${savedName}`);
      } else {
        showToast('Backup failed: ' + (result?.error || 'Unknown error'), 'error');
      }
    } catch (err) {
      showToast('Backup error: ' + err.message, 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreLocalFile = async () => {
    if (!window.electronAPI?.backup?.restoreFile) return;
    if (!window.confirm('चेतावनी: बैकअप फाइल से रीस्टोर करने पर वर्तमान डेटा बदल जाएगा और ऐप रीस्टार्ट होगा। क्या आप जारी रखना चाहते हैं?')) {
      return;
    }
    try {
      const res = await window.electronAPI.backup.restoreFile();
      if (res?.canceled) return;
    } catch (err) {
      showToast('Restore failed: ' + err.message, 'error');
    }
  };

  const handleSaveGdriveConfig = async (e) => {
    e.preventDefault();
    if (!clientIdInput.trim() || !clientSecretInput.trim()) {
      showToast('Please enter both Client ID and Client Secret', 'error');
      return;
    }
    try {
      await window.electronAPI.gdrive.saveConfig({
        clientId: clientIdInput.trim(),
        clientSecret: clientSecretInput.trim(),
      });
      await loadGdriveStatus();
      showToast('Google Drive API keys saved! Now click "Connect Google Drive".');
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error');
    }
  };

  const handleConnectGdrive = async () => {
    setGdriveBusy(true);
    setGdriveError('');
    try {
      const res = await window.electronAPI.gdrive.connect();
      if (res?.success) {
        await loadGdriveStatus();
        showToast(`Connected to Google Drive${res.email ? ` (${res.email})` : ''}!`);
      }
    } catch (err) {
      setGdriveError(err.message);
      showToast('Google Drive connect error: ' + err.message, 'error');
    } finally {
      setGdriveBusy(false);
    }
  };

  const handleDisconnectGdrive = async () => {
    if (!window.confirm('Disconnect Google Drive account?')) return;
    await window.electronAPI.gdrive.disconnect();
    setDriveFiles([]);
    setGdriveError('');
    await loadGdriveStatus();
    showToast('Google Drive disconnected');
  };

  const handleUploadToDrive = async () => {
    setGdriveBusy(true);
    setGdriveError('');
    try {
      const res = await window.electronAPI.gdrive.uploadBackup();
      if (res?.success) {
        await loadGdriveStatus();
        showToast(`Uploaded to Google Drive: ${res.file?.name || 'Backup'}`);
        const list = await window.electronAPI.gdrive.listBackups();
        setDriveFiles(list || []);
      }
    } catch (err) {
      setGdriveError(err.message);
      await loadGdriveStatus();
      showToast('Upload error: ' + err.message, 'error');
    } finally {
      setGdriveBusy(false);
    }
  };

  const handleListDriveBackups = async () => {
    setGdriveBusy(true);
    setGdriveError('');
    try {
      const list = await window.electronAPI.gdrive.listBackups();
      setDriveFiles(list || []);
      if (!list || list.length === 0) {
        showToast('No backups found in MobileShopPOS_Backups on Drive', 'error');
      }
    } catch (err) {
      setGdriveError(err.message);
      await loadGdriveStatus();
      showToast('Failed to list backups: ' + err.message, 'error');
    } finally {
      setGdriveBusy(false);
    }
  };

  const handleRestoreFromDrive = async (file) => {
    if (!window.confirm(`क्या आप वाकई "${file.name}" से पूरा डेटा रीस्टोर करना चाहते हैं? ऐप रीस्टार्ट होगा।`)) {
      return;
    }
    setGdriveBusy(true);
    setGdriveError('');
    try {
      await window.electronAPI.gdrive.restoreBackup(file.id);
    } catch (err) {
      setGdriveError(err.message);
      await loadGdriveStatus();
      showToast('Drive restore failed: ' + err.message, 'error');
      setGdriveBusy(false);
    }
  };

  return (
    <div className="card space-y-6">
      <SupabaseSyncCard showToast={showToast} />
      <div>
        <h2 className="text-base font-bold text-shop-text flex items-center gap-2">
          <Database className="text-primary-400" />
          Offline-First SQLite Database & Auto-Backup
        </h2>
        <p className="text-xs text-shop-muted mt-1">
          Your shop data is 100% offline and stored in a local SQLite database. Configure an automated local backup folder or sync directly with Google Drive (100% Free).
        </p>
      </div>

      {/* Local Backup & Restore */}
      <div className="p-4 rounded-xl bg-shop-bg border border-shop-border space-y-4 max-w-3xl">
        <div>
          <label className="text-xs font-semibold text-shop-text block mb-1">
            Designated Local Backup Folder (Drive Desktop / USB / D: Drive)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={backupFolder || 'No backup folder configured'}
              className="input-field text-sm font-mono text-shop-muted"
            />
            <button
              onClick={handleSelectFolder}
              className="btn-secondary whitespace-nowrap text-xs"
            >
              <FolderOpen size={16} />
              Browse Folder
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-shop-border text-xs">
          <div>
            <span className="text-shop-muted">Last Backup Status: </span>
            <span className="font-semibold text-shop-text">{lastBackupDate}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRestoreLocalFile}
              className="btn-secondary py-2 text-xs flex items-center gap-1.5"
              title="कंप्यूटर की .db फाइल से डेटा वापस लाएं"
            >
              <RotateCcw size={14} />
              Restore from File (.db)
            </button>

            <button
              onClick={handleBackupNow}
              disabled={backingUp}
              className="btn-primary py-2 text-xs"
            >
              <RefreshCw size={14} className={backingUp ? 'animate-spin' : ''} />
              {backingUp ? 'Backing up...' : 'Backup Database Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Google Drive Cloud Backup & Restore */}
      <div className="p-4 rounded-xl bg-shop-bg border border-shop-border space-y-4 max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-shop-text flex items-center gap-2">
              <Cloud size={17} className="text-primary-400" />
              Google Drive Cloud Backup & Restore (Free 15 GB)
            </h3>
            <p className="text-xs text-shop-muted mt-0.5">
              {gdriveStatus.connected
                ? `Connected: ${gdriveStatus.email || 'Google Account'}${gdriveStatus.lastSync ? ` • Last Sync: ${gdriveStatus.lastSync}` : ''}`
                : 'Connect your free Google Drive account to upload & restore shop backups anytime.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="btn-secondary py-1.5 px-2.5 text-xs flex items-center gap-1"
            >
              <HelpCircle size={13} />
              {showGuide ? 'Hide Guide' : '2-Min Free Setup Guide'}
            </button>

            {gdriveStatus.connected && (
              <button
                type="button"
                onClick={handleDisconnectGdrive}
                className="py-1.5 px-2.5 text-xs rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 flex items-center gap-1"
              >
                <LogOut size={13} />
                Disconnect
              </button>
            )}
          </div>
        </div>

        {showGuide && (
          <div className="p-3 rounded-lg bg-blue-950/30 border border-blue-500/30 text-xs text-blue-100 space-y-1.5">
            <p className="font-bold text-blue-300">फ्री Google Drive Client ID बनाने के आसान स्टेप्स (100% Free):</p>
            <ol className="list-decimal pl-4 space-y-1 text-[11px] text-shop-text/90">
              <li>ब्राउज़र में <strong>console.cloud.google.com</strong> खोलें और अपनी Gmail से लॉगिन करें।</li>
              <li><strong>New Project</strong> बनाएं (जैसे <em>MobileShopPOS</em>) और <strong>APIs &amp; Services &gt; Library</strong> में जाकर <strong>Google Drive API</strong> को <strong>Enable</strong> करें।</li>
              <li><strong>OAuth consent screen</strong> में External चुनें, App Name डालें, और <strong>Test users</strong> में अपनी वही Gmail ID जोड़ें।</li>
              <li><strong>Credentials &gt; Create Credentials &gt; OAuth client ID</strong> में Application type = <strong>Desktop app</strong> चुनें।</li>
              <li>मिले हुए <strong>Client ID</strong> और <strong>Client Secret</strong> को नीचे पेस्ट करके <strong>Save Keys</strong> दबाएं, फिर <strong>Connect Google Drive</strong> पर क्लिक करें।</li>
              <li><strong>जरूरी (7-दिन एक्सपायरी रोकने के लिए):</strong> OAuth consent screen &gt; Publishing status में जाकर <strong>PUBLISH APP</strong> दबाकर उसे <em>In Production</em> कर दें, वरना Google हर 7 दिन में टोकन एक्सपायर कर देगा।</li>
            </ol>
          </div>
        )}

        {gdriveError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{gdriveError}</span>
            </div>
            {gdriveStatus.configured && !gdriveStatus.connected && (
              <button
                type="button"
                onClick={handleConnectGdrive}
                disabled={gdriveBusy}
                className="btn-primary py-1 px-3 text-xs"
              >
                <Cloud size={13} />
                Reconnect Google Drive
              </button>
            )}
          </div>
        )}

        {/* API Keys Form (show when not connected or when editing) */}
        {(!gdriveStatus.connected || showGuide) && (
          <form onSubmit={handleSaveGdriveConfig} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-shop-border/60">
            <div>
              <label className="text-[11px] text-shop-muted block mb-1">Google OAuth Client ID</label>
              <input
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="xxxx.apps.googleusercontent.com"
                className="input-field text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-shop-muted block mb-1">
                Google OAuth Client Secret {gdriveStatus.configured && '(पहले से सेव है ✓)'}
              </label>
              <input
                type="password"
                value={clientSecretInput}
                onChange={(e) => setClientSecretInput(e.target.value)}
                placeholder={gdriveStatus.configured ? '•••••••• (बदलने के लिए नया डालें)' : 'GOCSPX-...'}
                className="input-field text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="submit" className="btn-secondary py-1.5 px-3 text-xs">
                <Save size={13} />
                Save Keys
              </button>
              {!gdriveStatus.connected && (
                <button
                  type="button"
                  onClick={handleConnectGdrive}
                  disabled={gdriveBusy || !gdriveStatus.configured}
                  className="btn-primary py-1.5 px-4 text-xs"
                >
                  <Cloud size={14} />
                  {gdriveBusy ? 'Connecting...' : 'Connect Google Drive'}
                </button>
              )}
            </div>
          </form>
        )}

        {/* Connected Actions */}
        {gdriveStatus.connected && (
          <div className="space-y-3 pt-2 border-t border-shop-border/60">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleUploadToDrive}
                disabled={gdriveBusy}
                className="btn-primary py-2 px-4 text-xs flex items-center gap-1.5"
              >
                <Upload size={14} />
                {gdriveBusy ? 'Syncing...' : 'Upload Backup to Google Drive Now'}
              </button>
              <button
                type="button"
                onClick={handleListDriveBackups}
                disabled={gdriveBusy}
                className="btn-secondary py-2 px-4 text-xs flex items-center gap-1.5"
              >
                <RefreshCw size={14} className={gdriveBusy ? 'animate-spin' : ''} />
                Load Drive Backups (Restore)
              </button>
            </div>

            {driveFiles.length > 0 && (
              <div className="border border-shop-border rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-shop-card text-shop-muted text-[11px]">
                    <tr className="border-b border-shop-border">
                      <th className="py-2 px-3">Backup File (Drive)</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Size</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {driveFiles.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2 px-3 font-mono text-shop-text">{f.name}</td>
                        <td className="py-2 px-3 text-shop-muted">{f.createdTime ? new Date(f.createdTime).toLocaleString('en-IN') : '—'}</td>
                        <td className="py-2 px-3 text-right font-mono text-shop-muted">
                          {f.size ? `${(Number(f.size) / 1024).toFixed(0)} KB` : '—'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRestoreFromDrive(f)}
                            disabled={gdriveBusy}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw size={12} />
                            Restore
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/30 max-w-3xl text-xs space-y-1.5 text-blue-200">
        <p className="font-bold flex items-center gap-1.5">
          <Shield size={14} />
          Automatic Daily Backup Protection:
        </p>
        <p className="text-shop-muted">
          Every day when the app starts, it checks if a backup was generated today. If not, it automatically writes a fresh copy timestamped e.g. <code className="text-primary-300">mobileshop_2026-11-28.db</code> to your chosen directory.
        </p>
      </div>
    </div>
  );
}

// ─── TAB 3: USERS & ROLE-BASED ACCESS ─────────────────────────────────────────

function UsersTab({ showToast }) {
  const [users, setUsers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    full_name: '',
    password: '',
    role: 'staff',
  });

  const loadUsers = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    try {
      const rows = await window.electronAPI.db.query(
        'SELECT id, username, full_name, role, is_active, created_at FROM users ORDER BY id ASC'
      );
      setUsers(rows || []);
    } catch (e) {}
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!newUser.username.trim() || !newUser.password.trim()) {
      showToast('Username and password are required', 'error');
      return;
    }

    try {
      // SHA-256 hash
      const enc = new TextEncoder();
      const hashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(newUser.password));
      const hashHex = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      await window.electronAPI.db.run(
        'INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)',
        [newUser.username.trim(), hashHex, newUser.role, newUser.full_name.trim()]
      );

      showToast(`User ${newUser.username} created`);
      setModalOpen(false);
      setNewUser({ username: '', full_name: '', password: '', role: 'staff' });
      loadUsers();
    } catch (err) {
      showToast('Error creating user: ' + err.message, 'error');
    }
  };

  return (
    <div className="card space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-shop-text">Role-Based User Permissions</h2>
          <p className="text-xs text-shop-muted">
            Admin has full financial & profit visibility. Staff users can bill and repair but cannot see purchase costs or profit margins.
          </p>
        </div>

        <button onClick={() => setModalOpen(true)} className="btn-primary py-2 text-xs">
          <Plus size={16} />
          Add Staff / User
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-shop-border text-shop-muted uppercase text-[11px]">
              <th className="py-2.5 px-3">Username</th>
              <th className="py-2.5 px-3">Full Name</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3">Purchase Rates & Profit Visibility</th>
              <th className="py-2.5 px-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-shop-border/40">
            {users.map((u) => (
              <tr key={u.id} className="table-row-hover">
                <td className="py-2.5 px-3 font-semibold text-shop-text">{u.username}</td>
                <td className="py-2.5 px-3 text-shop-muted">{u.full_name || '—'}</td>
                <td className="py-2.5 px-3">
                  <span className={`badge uppercase ${
                    u.role === 'admin'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  }`}>
                    {u.role}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  {u.role === 'admin' ? (
                    <span className="text-green-400 font-semibold">✓ Full Access (Cost & Profit)</span>
                  ) : (
                    <span className="text-shop-muted">✗ Hidden (Staff Restricted)</span>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  <span className="badge bg-green-500/20 text-green-400">Active</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="card w-full max-w-md space-y-4">
            <h3 className="text-base font-bold text-shop-text">Create User Account</h3>
            <form onSubmit={handleAddUser} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  placeholder="e.g. staff1"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Full Name</label>
                <input
                  type="text"
                  value={newUser.full_name}
                  onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                  placeholder="e.g. Rahul Sharma"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Password *</label>
                <input
                  type="password"
                  required
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  placeholder="Secret password"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Role *</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="input-field text-sm"
                >
                  <option value="staff">Staff (Sales & Repairs Only - Costs Hidden)</option>
                  <option value="admin">Admin (Full Access & Profit Reports)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TAB 4: DISTRIBUTORS & SUPPLIERS ─────────────────────────────────────────

function DistributorsTab({ showToast }) {
  const [distributors, setDistributors] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    address: '',
    gstin: '',
  });

  const loadDistributors = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    try {
      const rows = await window.electronAPI.db.query('SELECT * FROM distributors ORDER BY name ASC');
      setDistributors(rows || []);
    } catch (e) {}
  }, []);

  useEffect(() => {
    loadDistributors();
  }, [loadDistributors]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      await window.electronAPI.db.run(
        `INSERT INTO distributors (name, company, phone, email, address, gstin) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          formData.name.trim(),
          formData.company.trim() || null,
          formData.phone.trim() || null,
          formData.email.trim() || null,
          formData.address.trim() || null,
          formData.gstin.trim() || null,
        ]
      );
      showToast('Distributor added');
      setModalOpen(false);
      setFormData({ name: '', company: '', phone: '', email: '', address: '', gstin: '' });
      loadDistributors();
    } catch (err) {
      showToast('Failed to add: ' + err.message, 'error');
    }
  };

  return (
    <div className="card space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-shop-text">Distributors & Wholesale Suppliers</h2>
          <p className="text-xs text-shop-muted">
            Manage your mobile phone and accessory vendor accounts
          </p>
        </div>

        <button onClick={() => setModalOpen(true)} className="btn-primary py-2 text-xs">
          <Plus size={16} />
          Add Distributor
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-shop-border text-shop-muted uppercase text-[11px]">
              <th className="py-2.5 px-3">Contact Name</th>
              <th className="py-2.5 px-3">Company / Agency</th>
              <th className="py-2.5 px-3">Phone</th>
              <th className="py-2.5 px-3">GSTIN</th>
              <th className="py-2.5 px-3">City / Address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-shop-border/40">
            {distributors.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-shop-muted">
                  No distributors registered. Click "+ Add Distributor" to add your first supplier.
                </td>
              </tr>
            ) : (
              distributors.map((d) => (
                <tr key={d.id} className="table-row-hover">
                  <td className="py-2.5 px-3 font-semibold text-shop-text">{d.name}</td>
                  <td className="py-2.5 px-3 text-shop-text">{d.company || '—'}</td>
                  <td className="py-2.5 px-3 font-mono text-primary-300">{d.phone || '—'}</td>
                  <td className="py-2.5 px-3 font-mono text-shop-muted">{d.gstin || '—'}</td>
                  <td className="py-2.5 px-3 text-shop-muted">{d.address || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="card w-full max-w-md space-y-4">
            <h3 className="text-base font-bold text-shop-text">Add Distributor / Supplier</h3>
            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Contact Person *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Amit Telecommunications"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Agency / Company</label>
                <input
                  type="text"
                  value={formData.company}
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                  placeholder="e.g. Xiaomi State Distributor"
                  className="input-field text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={formData.gstin}
                    onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                    className="input-field text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Market / City"
                  className="input-field text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Distributor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
