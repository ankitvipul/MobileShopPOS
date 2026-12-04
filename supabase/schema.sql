-- ============================================================================
-- MobileShop POS - Supabase (PostgreSQL) Sync Schema
-- Run this entire script once in your Supabase Dashboard -> SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Auto-update updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users
CREATE TABLE IF NOT EXISTS public.users (
  sync_uuid     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  full_name     TEXT,
  is_active     INTEGER DEFAULT 1,
  created_at    TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ
);

-- 2. Settings (non-device-specific shop settings)
CREATE TABLE IF NOT EXISTS public.pos_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Distributors
CREATE TABLE IF NOT EXISTS public.distributors (
  sync_uuid       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  company         TEXT,
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  gstin           TEXT,
  opening_balance DOUBLE PRECISION DEFAULT 0,
  balance_type    TEXT DEFAULT 'debit',
  created_at      TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

-- 4. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  sync_uuid       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  phone           TEXT UNIQUE NOT NULL,
  alternate_phone TEXT,
  address         TEXT,
  gstin           TEXT,
  opening_balance DOUBLE PRECISION DEFAULT 0,
  balance_type    TEXT DEFAULT 'credit',
  created_at      TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

-- 5. Products (Accessories)
CREATE TABLE IF NOT EXISTS public.products (
  sync_uuid       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  brand           TEXT,
  category        TEXT NOT NULL,
  barcode         TEXT UNIQUE,
  purchase_rate   DOUBLE PRECISION DEFAULT 0,
  selling_price   DOUBLE PRECISION NOT NULL,
  stock_qty       INTEGER DEFAULT 0,
  min_stock_alert INTEGER DEFAULT 5,
  unit            TEXT DEFAULT 'PCS',
  gst_percent     DOUBLE PRECISION DEFAULT 18,
  hsn_code        TEXT,
  created_at      TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

-- 6. Sales Invoices
CREATE TABLE IF NOT EXISTS public.sales_invoices (
  sync_uuid           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no          TEXT UNIQUE NOT NULL,
  invoice_date        TEXT,
  customer_sync_uuid  UUID,
  customer_name       TEXT NOT NULL,
  customer_phone      TEXT,
  subtotal            DOUBLE PRECISION NOT NULL,
  discount_amount     DOUBLE PRECISION DEFAULT 0,
  gst_amount          DOUBLE PRECISION DEFAULT 0,
  total_amount        DOUBLE PRECISION NOT NULL,
  paid_amount         DOUBLE PRECISION DEFAULT 0,
  balance_due         DOUBLE PRECISION DEFAULT 0,
  payment_mode        TEXT DEFAULT 'cash',
  notes               TEXT,
  is_cancelled        INTEGER DEFAULT 0,
  customer_gstin      TEXT,
  customer_address    TEXT,
  place_of_supply     TEXT,
  is_interstate       INTEGER DEFAULT 0,
  cgst_amount         DOUBLE PRECISION DEFAULT 0,
  sgst_amount         DOUBLE PRECISION DEFAULT 0,
  igst_amount         DOUBLE PRECISION DEFAULT 0,
  cash_paid           DOUBLE PRECISION DEFAULT 0,
  upi_paid            DOUBLE PRECISION DEFAULT 0,
  card_paid           DOUBLE PRECISION DEFAULT 0,
  finance_amount      DOUBLE PRECISION DEFAULT 0,
  finance_company     TEXT,
  finance_downpayment DOUBLE PRECISION DEFAULT 0,
  finance_ref_no      TEXT,
  credit_amount       DOUBLE PRECISION DEFAULT 0,
  upi_ref_no          TEXT,
  card_ref_no         TEXT,
  created_at          TEXT,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ
);

-- 7. IMEI Inventory
CREATE TABLE IF NOT EXISTS public.imei_inventory (
  sync_uuid              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand                  TEXT NOT NULL,
  model                  TEXT NOT NULL,
  ram                    TEXT,
  storage                TEXT,
  color                  TEXT,
  imei1                  TEXT UNIQUE NOT NULL,
  imei2                  TEXT,
  purchase_rate          DOUBLE PRECISION NOT NULL,
  selling_price          DOUBLE PRECISION NOT NULL,
  hsn_code               TEXT DEFAULT '8517',
  gst_percent            DOUBLE PRECISION DEFAULT 18,
  source_type            TEXT DEFAULT 'new',
  condition              TEXT DEFAULT 'Brand New',
  status                 TEXT DEFAULT 'available',
  distributor_sync_uuid  UUID,
  purchase_date          TEXT,
  purchase_invoice_no    TEXT,
  sold_invoice_sync_uuid UUID,
  sold_date              TEXT,
  notes                  TEXT,
  created_at             TEXT,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at             TIMESTAMPTZ
);

-- 8. Second-Hand Purchases
CREATE TABLE IF NOT EXISTS public.second_hand_purchases (
  sync_uuid                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_no              TEXT UNIQUE NOT NULL,
  purchase_date            TEXT,
  customer_name            TEXT NOT NULL,
  customer_phone           TEXT NOT NULL,
  id_proof_type            TEXT NOT NULL,
  id_proof_number          TEXT NOT NULL,
  brand                    TEXT NOT NULL,
  model                    TEXT NOT NULL,
  ram                      TEXT,
  storage                  TEXT,
  color                    TEXT,
  imei1                    TEXT NOT NULL,
  imei2                    TEXT,
  device_condition         TEXT NOT NULL,
  purchase_price           DOUBLE PRECISION NOT NULL,
  expected_selling_price   DOUBLE PRECISION,
  imei_inventory_sync_uuid UUID,
  notes                    TEXT,
  created_at               TEXT,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at               TIMESTAMPTZ
);

-- 9. Invoice Line Items
CREATE TABLE IF NOT EXISTS public.invoice_items (
  sync_uuid         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_sync_uuid UUID NOT NULL,
  item_type         TEXT NOT NULL,
  product_sync_uuid UUID,
  imei_sync_uuid    UUID,
  item_name         TEXT NOT NULL,
  imei_no           TEXT,
  quantity          INTEGER DEFAULT 1,
  unit_price        DOUBLE PRECISION NOT NULL,
  discount          DOUBLE PRECISION DEFAULT 0,
  gst_percent       DOUBLE PRECISION DEFAULT 0,
  total_price       DOUBLE PRECISION NOT NULL,
  purchase_rate     DOUBLE PRECISION DEFAULT 0,
  hsn_code          TEXT,
  imei2_no          TEXT,
  cgst_amount       DOUBLE PRECISION DEFAULT 0,
  sgst_amount       DOUBLE PRECISION DEFAULT 0,
  igst_amount       DOUBLE PRECISION DEFAULT 0,
  taxable_value     DOUBLE PRECISION DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);

-- 10. Payments / Khata
CREATE TABLE IF NOT EXISTS public.payments (
  sync_uuid         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_date      TEXT,
  party_type        TEXT NOT NULL,
  party_sync_uuid   UUID,
  party_name        TEXT NOT NULL,
  amount            DOUBLE PRECISION NOT NULL,
  payment_mode      TEXT DEFAULT 'cash',
  reference_no      TEXT,
  invoice_sync_uuid UUID,
  notes             TEXT,
  created_at        TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);

-- 11. Repair Jobs
CREATE TABLE IF NOT EXISTS public.repair_jobs (
  sync_uuid            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_no               TEXT UNIQUE NOT NULL,
  received_date        TEXT,
  customer_sync_uuid   UUID,
  customer_name        TEXT NOT NULL,
  customer_phone       TEXT NOT NULL,
  device_brand         TEXT NOT NULL,
  device_model         TEXT NOT NULL,
  device_imei          TEXT,
  device_color         TEXT,
  problem_description  TEXT NOT NULL,
  unlock_code          TEXT,
  accessories_received TEXT,
  estimated_cost       DOUBLE PRECISION DEFAULT 0,
  advance_paid         DOUBLE PRECISION DEFAULT 0,
  status               TEXT DEFAULT 'received',
  technician_name      TEXT,
  repair_notes         TEXT,
  parts_used           TEXT,
  parts_cost           DOUBLE PRECISION DEFAULT 0,
  labour_charge        DOUBLE PRECISION DEFAULT 0,
  total_charge         DOUBLE PRECISION DEFAULT 0,
  final_paid           DOUBLE PRECISION DEFAULT 0,
  delivered_date       TEXT,
  created_at           TEXT,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ
);

-- 12. Purchase Entries
CREATE TABLE IF NOT EXISTS public.purchase_entries (
  sync_uuid             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_date            TEXT,
  distributor_sync_uuid UUID,
  distributor_name      TEXT,
  invoice_no            TEXT,
  total_amount          DOUBLE PRECISION NOT NULL,
  paid_amount           DOUBLE PRECISION DEFAULT 0,
  notes                 TEXT,
  created_at            TEXT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at            TIMESTAMPTZ
);

-- Attach updated_at triggers & enable RLS with open shop-sync policy
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','pos_settings','distributors','customers','products',
    'sales_invoices','imei_inventory','second_hand_purchases',
    'invoice_items','payments','repair_jobs','purchase_entries'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS pos_sync_all ON public.%I;', t);
    EXECUTE format('CREATE POLICY pos_sync_all ON public.%I FOR ALL USING (true) WITH CHECK (true);', t);
  END LOOP;
END $$;
