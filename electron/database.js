'use strict';

/**
 * electron/database.js
 * Opens / creates the SQLite database, runs migrations, seeds defaults.
 * Uses better-sqlite3 (synchronous API – safe in the main process).
 */

const Database = require('better-sqlite3');
const crypto = require('crypto');

let db = null;

// ─── Schema ──────────────────────────────────────────────────────────────────

const SCHEMA_SQL = `
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

-- Users (role-based access)
CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  username        TEXT UNIQUE NOT NULL,
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL CHECK(role IN ('admin','staff')),
  full_name       TEXT,
  created_at      TEXT DEFAULT (datetime('now','localtime')),
  is_active       INTEGER DEFAULT 1
);

-- App settings (key/value store)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Products (accessories, cables, cases, etc.)
CREATE TABLE IF NOT EXISTS products (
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
  updated_at       TEXT DEFAULT (datetime('now','localtime'))
);

-- IMEI Inventory (mobile handsets tracked by IMEI)
CREATE TABLE IF NOT EXISTS imei_inventory (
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
  notes                TEXT,
  created_at           TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (distributor_id)  REFERENCES distributors(id),
  FOREIGN KEY (sold_invoice_id) REFERENCES sales_invoices(id)
);

-- Second-Hand / Exchange Phone Purchases
CREATE TABLE IF NOT EXISTS second_hand_purchases (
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
  FOREIGN KEY (imei_inventory_id) REFERENCES imei_inventory(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- Customers
CREATE TABLE IF NOT EXISTS customers (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT NOT NULL,
  phone            TEXT UNIQUE NOT NULL,
  alternate_phone  TEXT,
  address          TEXT,
  gstin            TEXT,
  opening_balance  REAL DEFAULT 0,
  balance_type     TEXT DEFAULT 'credit' CHECK(balance_type IN ('credit','debit')),
  created_at       TEXT DEFAULT (datetime('now','localtime'))
);

-- Distributors / Suppliers
CREATE TABLE IF NOT EXISTS distributors (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT NOT NULL,
  company          TEXT,
  phone            TEXT,
  email            TEXT,
  address          TEXT,
  gstin            TEXT,
  opening_balance  REAL DEFAULT 0,
  balance_type     TEXT DEFAULT 'debit' CHECK(balance_type IN ('credit','debit')),
  created_at       TEXT DEFAULT (datetime('now','localtime'))
);

-- Sales Invoices
CREATE TABLE IF NOT EXISTS sales_invoices (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no      TEXT UNIQUE NOT NULL,
  invoice_date    TEXT DEFAULT (date('now','localtime')),
  customer_id     INTEGER,
  customer_name   TEXT NOT NULL,
  customer_phone  TEXT,
  subtotal        REAL NOT NULL,
  discount_amount REAL DEFAULT 0,
  gst_amount      REAL DEFAULT 0,
  total_amount    REAL NOT NULL,
  paid_amount     REAL DEFAULT 0,
  balance_due     REAL DEFAULT 0,
  payment_mode    TEXT DEFAULT 'cash' CHECK(payment_mode IN ('cash','upi','card','credit','mixed','finance','split')),
  notes           TEXT,
  created_by      INTEGER,
  is_cancelled    INTEGER DEFAULT 0,
  created_at      TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (created_by)  REFERENCES users(id)
);

-- Sales Invoice Line Items
CREATE TABLE IF NOT EXISTS invoice_items (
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
  FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id),
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (imei_id)    REFERENCES imei_inventory(id)
);

-- Payments / Khata / Ledger entries
CREATE TABLE IF NOT EXISTS payments (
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
  FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- Repair Jobs
CREATE TABLE IF NOT EXISTS repair_jobs (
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
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (created_by)  REFERENCES users(id)
);

-- Purchase Entries (stock in)
CREATE TABLE IF NOT EXISTS purchase_entries (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_date       TEXT DEFAULT (date('now','localtime')),
  distributor_id   INTEGER,
  distributor_name TEXT,
  invoice_no       TEXT,
  total_amount     REAL NOT NULL,
  paid_amount      REAL DEFAULT 0,
  notes            TEXT,
  created_at       TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (distributor_id) REFERENCES distributors(id)
);
`;

// ─── Seeds ───────────────────────────────────────────────────────────────────

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function seedDefaults() {
  // Default admin user
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (userCount.cnt === 0) {
    db.prepare(`
      INSERT INTO users (username, password_hash, role, full_name)
      VALUES (?, ?, 'admin', 'Administrator')
    `).run('admin', sha256('admin123'));
    console.log('[DB] Default admin user created (username: admin, password: admin123)');
  }

  // Default staff user for immediate testing of role-based restricted access
  const staffExists = db.prepare("SELECT id FROM users WHERE username = 'staff'").get();
  if (!staffExists) {
    db.prepare(`
      INSERT INTO users (username, password_hash, role, full_name)
      VALUES (?, ?, 'staff', 'Shop Staff')
    `).run('staff', sha256('staff123'));
    console.log('[DB] Default staff user created (username: staff, password: staff123)');
  }

  // Default & requested suppliers / distributors (idempotent by name)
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
  const checkDistStmt = db.prepare('SELECT id FROM distributors WHERE LOWER(name) = LOWER(?)');
  const insertDistStmt = db.prepare('INSERT INTO distributors (name) VALUES (?)');
  for (const supName of defaultSuppliers) {
    if (!checkDistStmt.get(supName)) {
      insertDistStmt.run(supName);
    }
  }

  // Default settings
  const defaultSettings = {
    shop_name:        'Mobile Shop',
    shop_phone:       '',
    shop_address:     '',
    gst_no:           '',
    backup_folder:    '',
    invoice_prefix:   'INV',
    job_prefix:       'JOB',
    currency_symbol:  '₹',
  };

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  const insertMany = db.transaction((entries) => {
    for (const [key, value] of entries) {
      insertSetting.run(key, value);
    }
  });
  insertMany(Object.entries(defaultSettings));
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Open (or create) the SQLite database at dbPath, run migrations and seed data.
 * Must be called once from the main process before any IPC handler fires.
 *
 * @param {string} dbPath  Absolute path to the .db file.
 * @returns {Database}     The better-sqlite3 Database instance.
 */
function runMigrations(database) {
  try {
    // imei_inventory columns
    const cols = database.prepare("PRAGMA table_info(imei_inventory)").all().map(c => c.name);
    if (!cols.includes('ram')) database.exec("ALTER TABLE imei_inventory ADD COLUMN ram TEXT;");
    if (!cols.includes('hsn_code')) database.exec("ALTER TABLE imei_inventory ADD COLUMN hsn_code TEXT DEFAULT '8517';");
    if (!cols.includes('gst_percent')) database.exec("ALTER TABLE imei_inventory ADD COLUMN gst_percent REAL DEFAULT 18;");
    if (!cols.includes('source_type')) database.exec("ALTER TABLE imei_inventory ADD COLUMN source_type TEXT DEFAULT 'new';");
    if (!cols.includes('condition')) database.exec("ALTER TABLE imei_inventory ADD COLUMN condition TEXT DEFAULT 'Brand New';");
    if (!cols.includes('sold_date')) database.exec("ALTER TABLE imei_inventory ADD COLUMN sold_date TEXT;");
    if (!cols.includes('sold_invoice_id')) database.exec("ALTER TABLE imei_inventory ADD COLUMN sold_invoice_id INTEGER;");

    // sales_invoices columns for Indian GST, B2B, split payment and finance
    const invCols = database.prepare("PRAGMA table_info(sales_invoices)").all().map(c => c.name);
    if (!invCols.includes('customer_gstin')) database.exec("ALTER TABLE sales_invoices ADD COLUMN customer_gstin TEXT;");
    if (!invCols.includes('customer_address')) database.exec("ALTER TABLE sales_invoices ADD COLUMN customer_address TEXT;");
    if (!invCols.includes('place_of_supply')) database.exec("ALTER TABLE sales_invoices ADD COLUMN place_of_supply TEXT;");
    if (!invCols.includes('is_interstate')) database.exec("ALTER TABLE sales_invoices ADD COLUMN is_interstate INTEGER DEFAULT 0;");
    if (!invCols.includes('cgst_amount')) database.exec("ALTER TABLE sales_invoices ADD COLUMN cgst_amount REAL DEFAULT 0;");
    if (!invCols.includes('sgst_amount')) database.exec("ALTER TABLE sales_invoices ADD COLUMN sgst_amount REAL DEFAULT 0;");
    if (!invCols.includes('igst_amount')) database.exec("ALTER TABLE sales_invoices ADD COLUMN igst_amount REAL DEFAULT 0;");
    if (!invCols.includes('cash_paid')) database.exec("ALTER TABLE sales_invoices ADD COLUMN cash_paid REAL DEFAULT 0;");
    if (!invCols.includes('upi_paid')) database.exec("ALTER TABLE sales_invoices ADD COLUMN upi_paid REAL DEFAULT 0;");
    if (!invCols.includes('card_paid')) database.exec("ALTER TABLE sales_invoices ADD COLUMN card_paid REAL DEFAULT 0;");
    if (!invCols.includes('finance_amount')) database.exec("ALTER TABLE sales_invoices ADD COLUMN finance_amount REAL DEFAULT 0;");
    if (!invCols.includes('finance_company')) database.exec("ALTER TABLE sales_invoices ADD COLUMN finance_company TEXT;");
    if (!invCols.includes('finance_downpayment')) database.exec("ALTER TABLE sales_invoices ADD COLUMN finance_downpayment REAL DEFAULT 0;");
    if (!invCols.includes('finance_ref_no')) database.exec("ALTER TABLE sales_invoices ADD COLUMN finance_ref_no TEXT;");
    if (!invCols.includes('credit_amount')) database.exec("ALTER TABLE sales_invoices ADD COLUMN credit_amount REAL DEFAULT 0;");
    if (!invCols.includes('upi_ref_no')) database.exec("ALTER TABLE sales_invoices ADD COLUMN upi_ref_no TEXT;");
    if (!invCols.includes('card_ref_no')) database.exec("ALTER TABLE sales_invoices ADD COLUMN card_ref_no TEXT;");

    // invoice_items columns for GST breakdown & warranty IMEI details
    const itemCols = database.prepare("PRAGMA table_info(invoice_items)").all().map(c => c.name);
    if (!itemCols.includes('hsn_code')) database.exec("ALTER TABLE invoice_items ADD COLUMN hsn_code TEXT;");
    if (!itemCols.includes('imei2_no')) database.exec("ALTER TABLE invoice_items ADD COLUMN imei2_no TEXT;");
    if (!itemCols.includes('cgst_amount')) database.exec("ALTER TABLE invoice_items ADD COLUMN cgst_amount REAL DEFAULT 0;");
    if (!itemCols.includes('sgst_amount')) database.exec("ALTER TABLE invoice_items ADD COLUMN sgst_amount REAL DEFAULT 0;");
    if (!itemCols.includes('igst_amount')) database.exec("ALTER TABLE invoice_items ADD COLUMN igst_amount REAL DEFAULT 0;");
    if (!itemCols.includes('taxable_value')) database.exec("ALTER TABLE invoice_items ADD COLUMN taxable_value REAL DEFAULT 0;");

    // Sync metadata & columns for two-way Supabase sync
    database.exec(`
      CREATE TABLE IF NOT EXISTS sync_meta (
        key   TEXT PRIMARY KEY,
        value TEXT
      );
    `);

    const syncTables = [
      'users',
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
    for (const table of syncTables) {
      const tCols = database.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
      if (!tCols.includes('sync_uuid')) database.exec(`ALTER TABLE ${table} ADD COLUMN sync_uuid TEXT;`);
      if (!tCols.includes('updated_at')) database.exec(`ALTER TABLE ${table} ADD COLUMN updated_at TEXT;`);
      if (!tCols.includes('deleted_at')) database.exec(`ALTER TABLE ${table} ADD COLUMN deleted_at TEXT;`);
    }
    const settingsCols = database.prepare("PRAGMA table_info(settings)").all().map(c => c.name);
    if (!settingsCols.includes('updated_at')) database.exec("ALTER TABLE settings ADD COLUMN updated_at TEXT;");

    // Migrate existing sales_invoices CHECK constraint to allow 'finance' and 'split'
    const salesTbl = database.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='sales_invoices'").get();
    if (salesTbl && salesTbl.sql && (!salesTbl.sql.includes("'finance'") || !salesTbl.sql.includes("'split'"))) {
      const existingCols = database.prepare("PRAGMA table_info(sales_invoices)").all().map(c => c.name);
      const allowedNewCols = new Set([
        'id', 'invoice_no', 'invoice_date', 'customer_id', 'customer_name', 'customer_phone',
        'subtotal', 'discount_amount', 'gst_amount', 'total_amount', 'paid_amount', 'balance_due',
        'payment_mode', 'notes', 'created_by', 'is_cancelled', 'created_at',
        'customer_gstin', 'customer_address', 'place_of_supply', 'is_interstate',
        'cgst_amount', 'sgst_amount', 'igst_amount',
        'cash_paid', 'upi_paid', 'card_paid',
        'finance_amount', 'finance_company', 'finance_downpayment', 'finance_ref_no',
        'credit_amount', 'upi_ref_no', 'card_ref_no',
        'sync_uuid', 'updated_at', 'deleted_at',
      ]);
      const copyCols = existingCols.filter(c => allowedNewCols.has(c));
      const colsCsv = copyCols.map(c => `"${c}"`).join(', ');

      database.pragma('foreign_keys = OFF');
      try {
        const rebuildSalesInvoices = database.transaction(() => {
          database.exec('DROP TABLE IF EXISTS sales_invoices_new;');
          database.exec(`
            CREATE TABLE sales_invoices_new (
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
              updated_at          TEXT,
              deleted_at          TEXT,
              FOREIGN KEY (customer_id) REFERENCES customers(id),
              FOREIGN KEY (created_by)  REFERENCES users(id)
            );
          `);
          database.exec(`INSERT INTO sales_invoices_new (${colsCsv}) SELECT ${colsCsv} FROM sales_invoices;`);
          database.exec('DROP TABLE sales_invoices;');
          database.exec('ALTER TABLE sales_invoices_new RENAME TO sales_invoices;');
        });
        rebuildSalesInvoices();
        console.log('[DB Migration] Upgraded sales_invoices payment_mode constraint for finance/split.');
      } finally {
        database.pragma('foreign_keys = ON');
      }
    }
  } catch (err) {
    console.warn('[DB Migration Warning]:', err.message);
  }
}

function initDatabase(dbPath) {
  if (db) return db; // idempotent

  db = new Database(dbPath, { verbose: process.env.NODE_ENV === 'development' ? console.log : null });

  // Apply all schema statements
  db.exec(SCHEMA_SQL);

  // Run dynamic column migrations for existing databases
  runMigrations(db);

  // Seed default data
  seedDefaults();

  console.log(`[DB] Database initialised at: ${dbPath}`);
  return db;
}

/**
 * Return the already-opened Database instance.
 * Throws if initDatabase() was never called.
 *
 * @returns {Database}
 */
function getDb() {
  if (!db) throw new Error('[DB] Database has not been initialised. Call initDatabase() first.');
  return db;
}

module.exports = { initDatabase, getDb };
