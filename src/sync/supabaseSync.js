/**
 * src/sync/supabaseSync.js
 * Two-way offline-first sync engine between local SQLite (Desktop Electron or
 * Mobile Capacitor) and Supabase PostgreSQL via PostgREST.
 */

const EXCLUDED_SETTINGS = new Set([
  'backup_folder',
  'supabase_url',
  'supabase_anon_key',
  'supabase_auto_sync',
  'supabase_last_sync',
]);

let syncInProgress = false;
let autoSyncTimer = null;
const listeners = new Set();

let currentStatus = {
  state: 'idle', // 'idle' | 'syncing' | 'synced' | 'error' | 'offline'
  lastSync: null,
  lastError: null,
  pushed: 0,
  pulled: 0,
};

function notifyStatus(patch) {
  currentStatus = { ...currentStatus, ...patch };
  for (const fn of listeners) {
    try {
      fn(currentStatus);
    } catch {}
  }
}

export function subscribeSyncStatus(listener) {
  listeners.add(listener);
  listener(currentStatus);
  return () => listeners.delete(listener);
}

export function getSyncStatus() {
  return currentStatus;
}

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeUrl(url) {
  const raw = String(url || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    if (u.hostname === 'supabase.com' || u.hostname === 'www.supabase.com') {
      throw new Error('Dashboard लिंक की जगह Supabase Settings > API से Project URL (https://xxx.supabase.co) डालें।');
    }
    return u.origin;
  } catch (err) {
    if (err?.message?.includes('Dashboard लिंक')) throw err;
    return raw;
  }
}

async function getDb() {
  if (!window.electronAPI?.db) {
    throw new Error('Database bridge is not initialized.');
  }
  return window.electronAPI.db;
}

export async function getSyncConfig() {
  const settings = window.electronAPI?.settings;
  if (!settings) return { url: '', anonKey: '', autoSync: false, lastSync: '' };
  const all = await settings.getAll();
  return {
    url: all.supabase_url || '',
    anonKey: all.supabase_anon_key || '',
    autoSync: all.supabase_auto_sync === '1' || all.supabase_auto_sync === 'true',
    lastSync: all.supabase_last_sync || '',
  };
}

export async function saveSyncConfig({ url, anonKey, autoSync }) {
  const settings = window.electronAPI?.settings;
  if (!settings) throw new Error('Settings bridge unavailable.');
  await settings.set('supabase_url', normalizeUrl(url));
  await settings.set('supabase_anon_key', String(anonKey || '').trim());
  await settings.set('supabase_auto_sync', autoSync ? '1' : '0');
  if (autoSync) {
    startAutoSync();
  } else {
    stopAutoSync();
  }
}

export async function clearSyncConfig() {
  stopAutoSync();
  const settings = window.electronAPI?.settings;
  if (settings) {
    await settings.set('supabase_url', '');
    await settings.set('supabase_anon_key', '');
    await settings.set('supabase_auto_sync', '0');
  }
  notifyStatus({ state: 'idle', lastError: null, pushed: 0, pulled: 0 });
}

async function supabaseFetch(baseUrl, anonKey, path, options = {}) {
  const res = await fetch(`${normalizeUrl(baseUrl)}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase HTTP ${res.status}: ${txt || res.statusText}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function testSupabaseConnection(url, anonKey) {
  const cleanUrl = normalizeUrl(url);
  const cleanKey = String(anonKey || '').trim();
  if (!cleanUrl || !cleanKey) {
    throw new Error('Please enter both Supabase URL and Anon Key.');
  }
  await supabaseFetch(cleanUrl, cleanKey, 'pos_settings?select=key&limit=1', { method: 'GET' });
  return { ok: true };
}

// Tables in foreign-key dependency order
const SYNC_TABLES = [
  {
    name: 'users',
    naturalKey: 'username',
    columns: ['username', 'password_hash', 'role', 'full_name', 'is_active', 'created_at'],
    fks: [],
  },
  {
    name: 'distributors',
    naturalKey: 'name',
    columns: ['name', 'company', 'phone', 'email', 'address', 'gstin', 'opening_balance', 'balance_type', 'created_at'],
    fks: [],
  },
  {
    name: 'customers',
    naturalKey: 'phone',
    columns: ['name', 'phone', 'alternate_phone', 'address', 'gstin', 'opening_balance', 'balance_type', 'created_at'],
    fks: [],
  },
  {
    name: 'products',
    naturalKey: 'barcode',
    columns: ['name', 'brand', 'category', 'barcode', 'purchase_rate', 'selling_price', 'stock_qty', 'min_stock_alert', 'unit', 'gst_percent', 'hsn_code', 'created_at'],
    fks: [],
  },
  {
    name: 'sales_invoices',
    naturalKey: 'invoice_no',
    columns: [
      'invoice_no', 'invoice_date', 'customer_name', 'customer_phone', 'subtotal',
      'discount_amount', 'gst_amount', 'total_amount', 'paid_amount', 'balance_due',
      'payment_mode', 'notes', 'is_cancelled', 'customer_gstin', 'customer_address',
      'place_of_supply', 'is_interstate', 'cgst_amount', 'sgst_amount', 'igst_amount',
      'cash_paid', 'upi_paid', 'card_paid', 'finance_amount', 'finance_company',
      'finance_downpayment', 'finance_ref_no', 'credit_amount', 'upi_ref_no',
      'card_ref_no', 'created_at',
    ],
    fks: [{ localCol: 'customer_id', remoteCol: 'customer_sync_uuid', refTable: 'customers' }],
  },
  {
    name: 'imei_inventory',
    naturalKey: 'imei1',
    columns: [
      'brand', 'model', 'ram', 'storage', 'color', 'imei1', 'imei2',
      'purchase_rate', 'selling_price', 'hsn_code', 'gst_percent', 'source_type',
      'condition', 'status', 'purchase_date', 'purchase_invoice_no', 'sold_date',
      'notes', 'created_at',
    ],
    fks: [
      { localCol: 'distributor_id', remoteCol: 'distributor_sync_uuid', refTable: 'distributors' },
      { localCol: 'sold_invoice_id', remoteCol: 'sold_invoice_sync_uuid', refTable: 'sales_invoices' },
    ],
  },
  {
    name: 'second_hand_purchases',
    naturalKey: 'purchase_no',
    columns: [
      'purchase_no', 'purchase_date', 'customer_name', 'customer_phone',
      'id_proof_type', 'id_proof_number', 'brand', 'model', 'ram', 'storage',
      'color', 'imei1', 'imei2', 'device_condition', 'purchase_price',
      'expected_selling_price', 'notes', 'created_at',
    ],
    fks: [{ localCol: 'imei_inventory_id', remoteCol: 'imei_inventory_sync_uuid', refTable: 'imei_inventory' }],
  },
  {
    name: 'invoice_items',
    naturalKey: null,
    columns: [
      'item_type', 'item_name', 'imei_no', 'quantity', 'unit_price', 'discount',
      'gst_percent', 'total_price', 'purchase_rate', 'hsn_code', 'imei2_no',
      'cgst_amount', 'sgst_amount', 'igst_amount', 'taxable_value',
    ],
    fks: [
      { localCol: 'invoice_id', remoteCol: 'invoice_sync_uuid', refTable: 'sales_invoices' },
      { localCol: 'product_id', remoteCol: 'product_sync_uuid', refTable: 'products' },
      { localCol: 'imei_id', remoteCol: 'imei_sync_uuid', refTable: 'imei_inventory' },
    ],
  },
  {
    name: 'payments',
    naturalKey: null,
    columns: ['payment_date', 'party_type', 'party_name', 'amount', 'payment_mode', 'reference_no', 'notes', 'created_at'],
    fks: [{ localCol: 'invoice_id', remoteCol: 'invoice_sync_uuid', refTable: 'sales_invoices' }],
    specialPartyFk: true,
  },
  {
    name: 'repair_jobs',
    naturalKey: 'job_no',
    columns: [
      'job_no', 'received_date', 'customer_name', 'customer_phone', 'device_brand',
      'device_model', 'device_imei', 'device_color', 'problem_description',
      'unlock_code', 'accessories_received', 'estimated_cost', 'advance_paid',
      'status', 'technician_name', 'repair_notes', 'parts_used', 'parts_cost',
      'labour_charge', 'total_charge', 'final_paid', 'delivered_date', 'created_at',
    ],
    fks: [{ localCol: 'customer_id', remoteCol: 'customer_sync_uuid', refTable: 'customers' }],
  },
  {
    name: 'purchase_entries',
    naturalKey: null,
    columns: ['entry_date', 'distributor_name', 'invoice_no', 'total_amount', 'paid_amount', 'notes', 'created_at'],
    fks: [{ localCol: 'distributor_id', remoteCol: 'distributor_sync_uuid', refTable: 'distributors' }],
  },
];

async function ensureLocalUuids(db) {
  for (const t of SYNC_TABLES) {
    const missing = await db.query(
      `SELECT id FROM ${t.name} WHERE sync_uuid IS NULL OR sync_uuid = ''`
    );
    for (const row of missing) {
      await db.run(
        `UPDATE ${t.name} SET sync_uuid = ?, updated_at = COALESCE(updated_at, datetime('now','localtime')) WHERE id = ?`,
        [generateUuid(), row.id]
      );
    }
  }
}

async function resolveUuidForId(db, table, id) {
  if (!id) return null;
  const row = await db.get(`SELECT sync_uuid FROM ${table} WHERE id = ?`, [id]);
  return row?.sync_uuid || null;
}

async function resolveIdForUuid(db, table, uuid) {
  if (!uuid) return null;
  const row = await db.get(`SELECT id FROM ${table} WHERE sync_uuid = ?`, [uuid]);
  return row?.id ?? null;
}

function parseSyncMs(ts) {
  if (!ts) return 0;
  const s = String(ts).trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s) ? s.replace(' ', 'T') : s;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export async function syncNow() {
  if (syncInProgress) {
    return { success: false, error: 'Sync already in progress.' };
  }

  const config = await getSyncConfig();
  if (!config.url || !config.anonKey) {
    return { success: false, error: 'Supabase URL / Anon Key not configured.' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    notifyStatus({ state: 'offline', lastError: 'Device is offline' });
    return { success: false, error: 'Device is offline.' };
  }

  syncInProgress = true;
  notifyStatus({ state: 'syncing', lastError: null });

  let pushed = 0;
  let pulled = 0;

  try {
    const db = await getDb();
    await ensureLocalUuids(db);

    const lastPullRow = await db.get("SELECT value FROM sync_meta WHERE key = 'last_pull_iso'");
    const lastPushRow = await db.get("SELECT value FROM sync_meta WHERE key = 'last_push_local'");
    const lastPullIso = lastPullRow?.value || '1970-01-01T00:00:00.000Z';
    const lastPushLocal = lastPushRow?.value || '';
    const syncStartLocalRow = await db.get("SELECT datetime('now','localtime') as ts");
    const syncStartLocal = syncStartLocalRow?.ts || '';
    const syncStartedIso = new Date().toISOString();
    let maxPullIso = lastPullIso;
    let maxPushIso = '';

    // 1. Pull remote rows first so seeded records adopt server sync_uuids
    for (const t of SYNC_TABLES) {
      const remoteRows = await supabaseFetch(
        config.url,
        config.anonKey,
        `${t.name}?updated_at=gt.${encodeURIComponent(lastPullIso)}&order=updated_at.asc`,
        { method: 'GET' }
      );
      if (!Array.isArray(remoteRows) || remoteRows.length === 0) continue;

      for (const rr of remoteRows) {
        if (rr.updated_at && rr.updated_at > maxPullIso) {
          maxPullIso = rr.updated_at;
        }

        let existing = await db.get(`SELECT * FROM ${t.name} WHERE sync_uuid = ?`, [rr.sync_uuid]);
        if (!existing && t.naturalKey && rr[t.naturalKey]) {
          existing = await db.get(
            `SELECT * FROM ${t.name} WHERE ${t.naturalKey} = ?`,
            [rr[t.naturalKey]]
          );
        }

        if (existing) {
          // Never overwrite local changes created during sync or newer unpushed local updates
          const localMs = parseSyncMs(existing.updated_at);
          const syncStartMs = parseSyncMs(syncStartLocal);
          const lastPushMs = parseSyncMs(lastPushLocal);
          const remoteMs = parseSyncMs(rr.updated_at);
          const changedDuringSync = Boolean(localMs > 0 && syncStartMs > 0 && localMs >= syncStartMs);
          const unpushedLocal = Boolean(localMs > 0 && lastPushMs > 0 && localMs >= lastPushMs);
          if (changedDuringSync || ((unpushedLocal || !lastPushLocal) && localMs > 0 && localMs >= remoteMs)) {
            continue;
          }
        }

        const resolvedFks = {};
        for (const fk of t.fks) {
          resolvedFks[fk.localCol] = await resolveIdForUuid(db, fk.refTable, rr[fk.remoteCol]);
        }
        if (t.specialPartyFk) {
          const refTable = rr.party_type === 'distributor' ? 'distributors' : 'customers';
          resolvedFks.party_id = (await resolveIdForUuid(db, refTable, rr.party_sync_uuid)) ?? 0;
        }

        if (t.name === 'invoice_items' && !resolvedFks.invoice_id) continue;

        const allCols = [
          'sync_uuid',
          ...t.columns,
          ...t.fks.map((f) => f.localCol),
          ...(t.specialPartyFk ? ['party_id'] : []),
          'updated_at',
          'deleted_at',
        ];
        const values = [
          rr.sync_uuid,
          ...t.columns.map((c) => rr[c] ?? null),
          ...t.fks.map((f) => resolvedFks[f.localCol] ?? null),
          ...(t.specialPartyFk ? [resolvedFks.party_id] : []),
          rr.updated_at || syncStartedIso,
          rr.deleted_at || null,
        ];

        if (existing) {
          const setClause = allCols.map((c) => `${c} = ?`).join(', ');
          await db.run(`UPDATE ${t.name} SET ${setClause} WHERE id = ?`, [...values, existing.id]);
        } else {
          const placeholders = allCols.map(() => '?').join(', ');
          await db.run(
            `INSERT INTO ${t.name} (${allCols.join(', ')}) VALUES (${placeholders})`,
            values
          );
        }
        pulled++;
      }
    }

    // 2. Push ONLY dirty/unsynced local rows -> Supabase (prevents touching unchanged rows & race overwrites)
    for (const t of SYNC_TABLES) {
      const rows = lastPushLocal
        ? await db.query(`SELECT * FROM ${t.name} WHERE updated_at IS NULL OR updated_at >= ?`, [lastPushLocal])
        : await db.query(`SELECT * FROM ${t.name}`);
      if (!rows || rows.length === 0) continue;

      const payload = [];
      for (const r of rows) {
        const item = { sync_uuid: r.sync_uuid };
        for (const col of t.columns) {
          item[col] = r[col] ?? null;
        }
        for (const fk of t.fks) {
          item[fk.remoteCol] = await resolveUuidForId(db, fk.refTable, r[fk.localCol]);
        }
        if (t.specialPartyFk) {
          const refTable = r.party_type === 'distributor' ? 'distributors' : 'customers';
          item.party_sync_uuid = await resolveUuidForId(db, refTable, r.party_id);
        }
        if (r.deleted_at) item.deleted_at = r.deleted_at;
        payload.push(item);
      }

      for (let i = 0; i < payload.length; i += 100) {
        const chunk = payload.slice(i, i + 100);
        const resRows = await supabaseFetch(config.url, config.anonKey, `${t.name}?on_conflict=sync_uuid`, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify(chunk),
        });
        if (Array.isArray(resRows)) {
          for (const sr of resRows) {
            if (sr.updated_at && sr.updated_at > maxPushIso) {
              maxPushIso = sr.updated_at;
            }
          }
        }
        pushed += chunk.length;
      }
    }

    // Push non-excluded settings only if dirty or initial sync
    const allSettings = lastPushLocal
      ? await db.query('SELECT key, value FROM settings WHERE updated_at IS NULL OR updated_at >= ?', [lastPushLocal])
      : await db.query('SELECT key, value FROM settings');
    const settingsPayload = allSettings
      .filter((s) => !EXCLUDED_SETTINGS.has(s.key))
      .map((s) => ({ key: s.key, value: s.value ?? '' }));
    if (settingsPayload.length > 0) {
      await supabaseFetch(config.url, config.anonKey, 'pos_settings?on_conflict=key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(settingsPayload),
      });
    }

    // Pull settings
    const remoteSettings = await supabaseFetch(
      config.url,
      config.anonKey,
      `pos_settings?updated_at=gt.${encodeURIComponent(lastPullIso)}`,
      { method: 'GET' }
    );
    if (Array.isArray(remoteSettings)) {
      for (const rs of remoteSettings) {
        if (EXCLUDED_SETTINGS.has(rs.key)) continue;
        await db.run(
          "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now','localtime'))",
          [rs.key, rs.value ?? '']
        );
      }
    }

    // Advance cursors past both pulled & pushed server timestamps so our own push isn't echoed back
    const candidates = [lastPullIso, maxPullIso, maxPushIso, syncStartedIso].filter(Boolean);
    const nextPullIso = candidates.reduce((best, cur) => (parseSyncMs(cur) > parseSyncMs(best) ? cur : best), lastPullIso);
    await db.run("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('last_pull_iso', ?)", [
      nextPullIso,
    ]);
    if (syncStartLocal) {
      await db.run("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('last_push_local', ?)", [
        syncStartLocal,
      ]);
    }
    const prettyTime = new Date().toLocaleString('en-IN');
    await window.electronAPI.settings.set('supabase_last_sync', prettyTime);

    notifyStatus({
      state: 'synced',
      lastSync: prettyTime,
      lastError: null,
      pushed,
      pulled,
    });
    return { success: true, pushed, pulled, timestamp: prettyTime };
  } catch (err) {
    notifyStatus({ state: 'error', lastError: err.message });
    return { success: false, error: err.message };
  } finally {
    syncInProgress = false;
  }
}

export function startAutoSync(intervalMs = 30000) {
  stopAutoSync();
  autoSyncTimer = setInterval(async () => {
    const cfg = await getSyncConfig();
    if (cfg.autoSync && cfg.url && cfg.anonKey) {
      syncNow();
    }
  }, intervalMs);
}

export function stopAutoSync() {
  if (autoSyncTimer) {
    clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }
}
