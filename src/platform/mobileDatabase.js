/**
 * src/platform/mobileDatabase.js
 * Offline-first SQLite engine for Capacitor (Android/iOS) using @capacitor-community/sqlite.
 * Mirrors electron/database.js schema, migrations, and default seeds.
 */

import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

const DB_NAME = 'mobileshop_pos';

let sqliteConnection = null;
let dbInstance = null;

// Pure-JS SHA-256 fallback (matches Node crypto.createHash('sha256').digest('hex'))
async function sha256Hex(text) {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal synchronous fallback if subtle is unavailable
  const { sha256Fallback } = await import('./sha256Fallback');
  return sha256Fallback(text);
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    username        TEXT UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL CHECK(role IN ('admin','staff')),
    full_name       TEXT,
    created_at      TEXT DEFAULT (datetime('now','localtime')),
    is_active       INTEGER DEFAULT 1,
    sync_uuid       TEXT,
    updated_at      TEXT DEFAULT (datetime('now','localtime')),
    deleted_at      TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT,
    updated_at TEXT DEFAULT (datetime('now','localtime'))
  );`,
  `CREATE TABLE IF NOT EXISTS distributors (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    name             TEXT NOT NULL,
    company          TEXT,
    phone            TEXT,
    email            TEXT,
    address          TEXT,
    gstin            TEXT,
    opening_balance  REAL DEFAULT 0,
    balance_type     TEXT DEFAULT 'debit' CHECK(balance_type IN ('credit','debit')),
    created_at       TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid        TEXT,
    updated_at       TEXT DEFAULT (datetime('now','localtime')),
    deleted_at       TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS customers (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    name             TEXT NOT NULL,
    phone            TEXT UNIQUE NOT NULL,
    alternate_phone  TEXT,
    address          TEXT,
    gstin            TEXT,
    opening_balance  REAL DEFAULT 0,
    balance_type     TEXT DEFAULT 'credit' CHECK(balance_type IN ('credit','debit')),
    created_at       TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid        TEXT,
    updated_at       TEXT DEFAULT (datetime('now','localtime')),
    deleted_at       TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS products (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    name             TEXT NOT NULL,
    brand            TEXT,
    category         TEXT NOT NULL,
    barcode          TEXT UNIQUE,
    purchase_rate    REAL DEFAULT 0,
    selling_price    REAL NOT NULL,
    stock_qty        INTEGER DEFAULT 0,
    min_stock_alert  INTEGER DEFAULT 5,
    unit             TEXT DEFAULT 'PCS',
    gst_percent      REAL DEFAULT 18,
    hsn_code         TEXT,
    created_at       TEXT DEFAULT (datetime('now','localtime')),
    updated_at       TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid        TEXT,
    deleted_at       TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS sales_invoices (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_no          TEXT UNIQUE NOT NULL,
    invoice_date        TEXT DEFAULT (date('now','localtime')),
    customer_id         INTEGER,
    customer_name       TEXT NOT NULL,
    customer_phone      TEXT,
    subtotal            REAL NOT NULL,
    discount_amount     REAL DEFAULT 0,
    gst_amount          REAL DEFAULT 0,
    total_amount        REAL NOT NULL,
    paid_amount         REAL DEFAULT 0,
    balance_due         REAL DEFAULT 0,
    payment_mode        TEXT DEFAULT 'cash' CHECK(payment_mode IN ('cash','upi','card','credit','mixed','finance','split')),
    notes               TEXT,
    created_by          INTEGER,
    is_cancelled        INTEGER DEFAULT 0,
    created_at          TEXT DEFAULT (datetime('now','localtime')),
    customer_gstin      TEXT,
    customer_address    TEXT,
    place_of_supply     TEXT,
    is_interstate       INTEGER DEFAULT 0,
    cgst_amount         REAL DEFAULT 0,
    sgst_amount         REAL DEFAULT 0,
    igst_amount         REAL DEFAULT 0,
    cash_paid           REAL DEFAULT 0,
    upi_paid            REAL DEFAULT 0,
    card_paid           REAL DEFAULT 0,
    finance_amount      REAL DEFAULT 0,
    finance_company     TEXT,
    finance_downpayment REAL DEFAULT 0,
    finance_ref_no      TEXT,
    credit_amount       REAL DEFAULT 0,
    upi_ref_no          TEXT,
    card_ref_no         TEXT,
    sync_uuid           TEXT,
    updated_at          TEXT DEFAULT (datetime('now','localtime')),
    deleted_at          TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS imei_inventory (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    brand                TEXT NOT NULL,
    model                TEXT NOT NULL,
    ram                  TEXT,
    storage              TEXT,
    color                TEXT,
    imei1                TEXT UNIQUE NOT NULL,
    imei2                TEXT,
    purchase_rate        REAL NOT NULL,
    selling_price        REAL NOT NULL,
    hsn_code             TEXT DEFAULT '8517',
    gst_percent          REAL DEFAULT 18,
    source_type          TEXT DEFAULT 'new' CHECK(source_type IN ('new','second_hand','exchange')),
    condition            TEXT DEFAULT 'Brand New',
    status               TEXT DEFAULT 'available' CHECK(status IN ('available','sold','repaired','returned')),
    distributor_id       INTEGER,
    purchase_date        TEXT DEFAULT (date('now','localtime')),
    purchase_invoice_no  TEXT,
    sold_invoice_id      INTEGER,
    sold_date            TEXT,
    notes                TEXT,
    created_at           TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid            TEXT,
    updated_at           TEXT DEFAULT (datetime('now','localtime')),
    deleted_at           TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS second_hand_purchases (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_no            TEXT UNIQUE NOT NULL,
    purchase_date          TEXT DEFAULT (date('now','localtime')),
    customer_name          TEXT NOT NULL,
    customer_phone         TEXT NOT NULL,
    id_proof_type          TEXT NOT NULL,
    id_proof_number        TEXT NOT NULL,
    brand                  TEXT NOT NULL,
    model                  TEXT NOT NULL,
    ram                    TEXT,
    storage                TEXT,
    color                  TEXT,
    imei1                  TEXT NOT NULL,
    imei2                  TEXT,
    device_condition       TEXT NOT NULL,
    purchase_price         REAL NOT NULL,
    expected_selling_price REAL,
    imei_inventory_id      INTEGER,
    notes                  TEXT,
    created_by             INTEGER,
    created_at             TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid              TEXT,
    updated_at             TEXT DEFAULT (datetime('now','localtime')),
    deleted_at             TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS invoice_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id    INTEGER NOT NULL,
    item_type     TEXT NOT NULL CHECK(item_type IN ('product','imei')),
    product_id    INTEGER,
    imei_id       INTEGER,
    item_name     TEXT NOT NULL,
    imei_no       TEXT,
    quantity      INTEGER DEFAULT 1,
    unit_price    REAL NOT NULL,
    discount      REAL DEFAULT 0,
    gst_percent   REAL DEFAULT 0,
    total_price   REAL NOT NULL,
    purchase_rate REAL DEFAULT 0,
    hsn_code      TEXT,
    imei2_no      TEXT,
    cgst_amount   REAL DEFAULT 0,
    sgst_amount   REAL DEFAULT 0,
    igst_amount   REAL DEFAULT 0,
    taxable_value REAL DEFAULT 0,
    sync_uuid     TEXT,
    updated_at    TEXT DEFAULT (datetime('now','localtime')),
    deleted_at    TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS payments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_date  TEXT DEFAULT (date('now','localtime')),
    party_type    TEXT NOT NULL CHECK(party_type IN ('customer','distributor')),
    party_id      INTEGER NOT NULL,
    party_name    TEXT NOT NULL,
    amount        REAL NOT NULL,
    payment_mode  TEXT DEFAULT 'cash',
    reference_no  TEXT,
    invoice_id    INTEGER,
    notes         TEXT,
    created_by    INTEGER,
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid     TEXT,
    updated_at    TEXT DEFAULT (datetime('now','localtime')),
    deleted_at    TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS repair_jobs (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    job_no               TEXT UNIQUE NOT NULL,
    received_date        TEXT DEFAULT (date('now','localtime')),
    customer_id          INTEGER,
    customer_name        TEXT NOT NULL,
    customer_phone       TEXT NOT NULL,
    device_brand         TEXT NOT NULL,
    device_model         TEXT NOT NULL,
    device_imei          TEXT,
    device_color         TEXT,
    problem_description  TEXT NOT NULL,
    unlock_code          TEXT,
    accessories_received TEXT,
    estimated_cost       REAL DEFAULT 0,
    advance_paid         REAL DEFAULT 0,
    status               TEXT DEFAULT 'received' CHECK(status IN ('received','diagnosing','repairing','waiting_parts','ready','delivered','cancelled')),
    technician_name      TEXT,
    repair_notes         TEXT,
    parts_used           TEXT,
    parts_cost           REAL DEFAULT 0,
    labour_charge        REAL DEFAULT 0,
    total_charge         REAL DEFAULT 0,
    final_paid           REAL DEFAULT 0,
    delivered_date       TEXT,
    created_by           INTEGER,
    created_at           TEXT DEFAULT (datetime('now','localtime')),
    updated_at           TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid            TEXT,
    deleted_at           TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS purchase_entries (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_date       TEXT DEFAULT (date('now','localtime')),
    distributor_id   INTEGER,
    distributor_name TEXT,
    invoice_no       TEXT,
    total_amount     REAL NOT NULL,
    paid_amount      REAL DEFAULT 0,
    notes            TEXT,
    created_at       TEXT DEFAULT (datetime('now','localtime')),
    sync_uuid        TEXT,
    updated_at       TEXT DEFAULT (datetime('now','localtime')),
    deleted_at       TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS sync_meta (
    key   TEXT PRIMARY KEY,
    value TEXT
  );`,
];

async function seedDefaults(db) {
  const userRes = await db.query('SELECT COUNT(*) AS cnt FROM users');
  const cnt = userRes.values?.[0]?.cnt ?? 0;
  if (cnt === 0) {
    const adminHash = await sha256Hex('admin123');
    await db.run(
      "INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, 'admin', 'Administrator')",
      ['admin', adminHash]
    );
  }

  const staffRes = await db.query("SELECT id FROM users WHERE username = 'staff'");
  if (!staffRes.values || staffRes.values.length === 0) {
    const staffHash = await sha256Hex('staff123');
    await db.run(
      "INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, 'staff', 'Shop Staff')",
      ['staff', staffHash]
    );
  }

  const defaultSuppliers = [
    'Bablu bhaia',
    'Jio Mart',
    'Flipkart',
    'Amazon',
    'Solve',
    'Star Communication',
    'Akash mobile Belthararoad',
    'Vivo Store',
    'Nothing Store',
    'Poco Store',
    'Samsung Store',
    'Oppo Store',
  ];
  for (const supName of defaultSuppliers) {
    const existing = await db.query('SELECT id FROM distributors WHERE LOWER(name) = LOWER(?)', [supName]);
    if (!existing.values || existing.values.length === 0) {
      await db.run('INSERT INTO distributors (name) VALUES (?)', [supName]);
    }
  }

  const defaultSettings = {
    shop_name: 'Mobile Shop',
    shop_phone: '',
    shop_address: '',
    gst_no: '',
    backup_folder: '',
    invoice_prefix: 'INV',
    job_prefix: 'JOB',
    currency_symbol: '₹',
  };
  for (const [k, v] of Object.entries(defaultSettings)) {
    await db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v]);
  }
}

export async function initMobileDatabase() {
  if (dbInstance) return dbInstance;

  sqliteConnection = new SQLiteConnection(CapacitorSQLite);
  const ret = await sqliteConnection.checkConnectionsConsistency();
  const isConn = (await sqliteConnection.isConnection(DB_NAME, false)).result;

  if (ret.result && isConn) {
    dbInstance = await sqliteConnection.retrieveConnection(DB_NAME, false);
  } else {
    dbInstance = await sqliteConnection.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  }

  await dbInstance.open();

  for (const stmt of SCHEMA_STATEMENTS) {
    await dbInstance.execute(stmt);
  }

  await seedDefaults(dbInstance);
  return dbInstance;
}

export async function mobileQuery(sql, params = []) {
  const db = await initMobileDatabase();
  const res = await db.query(sql, params);
  return res.values || [];
}

export async function mobileRun(sql, params = []) {
  const db = await initMobileDatabase();
  const res = await db.run(sql, params);
  return {
    changes: res.changes?.changes ?? 0,
    lastInsertRowid: res.changes?.lastId ?? 0,
  };
}

export async function mobileGet(sql, params = []) {
  const rows = await mobileQuery(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function mobileTransaction(operations = []) {
  const db = await initMobileDatabase();
  const results = [];
  await db.execute('BEGIN TRANSACTION;');
  try {
    for (const op of operations) {
      const res = await db.run(op.sql, op.params ?? []);
      results.push({
        changes: res.changes?.changes ?? 0,
        lastInsertRowid: res.changes?.lastId ?? 0,
      });
    }
    await db.execute('COMMIT;');
    return results;
  } catch (err) {
    try {
      await db.execute('ROLLBACK;');
    } catch {}
    throw err;
  }
}
