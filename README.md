# 📱 MobileShop POS — Offline Desktop Application for Indian Retail & Repair Shops

A complete, offline-first Windows Desktop POS application designed specifically for **Indian Mobile Phone Retail & Repair Shops**. Built with **Electron.js**, **React 18**, **Tailwind CSS**, and **SQLite (better-sqlite3)**.

---

## 🚀 Key Features

### 1. 📦 Stock & IMEI Management (Built & Enhanced)
- **Product & Handset Variants:**
  - Add mobile handsets with Brand, Model Name, RAM/Storage variants (e.g., 4GB/64GB, 6GB/128GB, 8GB/128GB, 12GB/256GB, Custom), Color, HSN Code (`8517` standard for mobiles), GST %, Purchase Rate, and Selling Price.
- **Accessories & Non-IMEI Stock:**
  - Quantity-based stock tracking for Chargers, Cases/Covers, Tempered Glass, Cables, and Earphones.
  - Built-in **Custom Barcode Generator** (`ACC-XXXXXX`) with one-click sticker label generation and printing.
  - Quick stock increment/decrement buttons (`+` / `-`).
- **Hybrid IMEI Entry (USB 2D Scanner + Manual):**
  - **Single Unified Input Box** engineered for USB 2D Barcode Scanners as well as manual keyboard typing.
  - Intercepts and sanitizes scanner carriage returns (`\r\n` / Enter key), preventing accidental premature form submission.
  - Triggers a scan confirmation audio tone (Web Audio API 880Hz beep).
  - **Strict 15-Digit Luhn Checksum Validation:** Enforces exact 15-digit numeric length and validates the 15th Luhn check digit with immediate color-coded visual alerts (green check for valid, red for checksum failure with expected check digit calculation).
  - **Real-Time Duplicate IMEI Prevention:** Asynchronously queries the local SQLite database to prevent any duplicate IMEI registration before saving.
  - Dual-SIM support (IMEI 1 mandatory + optional IMEI 2).
- **Second-Hand / Exchange Phone Intake:**
  - Dedicated tab for buying used/exchange phones from walk-in customers.
  - Captures Customer Name, Mobile Number, Government ID Proof (Aadhaar Card, Voter ID, Driving License, PAN, Passport) & ID Number.
  - Captures device condition rating (Flawless, Good, Average, Screen Replaced, Dented/Heavy Wear).
  - Validates IMEI via Luhn check and checks duplicate records.
  - Auto-inserts handset into inventory with `source_type = 'second_hand'`, making it instantly available for resale on the POS screen.
  - Auto-records seller in the Khata/Customers directory.
  - **Generates a legal "Customer Buyback Agreement & Sale Deed"** with customer declaration of legitimate ownership and signature blocks.

---

### 2. ⚡ POS Billing & Invoicing (Indian GST Compliant)
- **Smart IMEI Search:**
  - Barcode scanner support + typing last 4-5 digits (e.g., `9061`) to instantly auto-suggest available matching handsets from `imei_inventory`.
  - Also search by brand, model, or accessory barcode.
  - Automatically updates handset status to `'sold'` in SQLite upon billing.
- **Indian GST Calculation:**
  - Full B2C and B2B support (captures Customer GSTIN & Place of Supply).
  - Automatically detects intra-state (**CGST + SGST**) vs inter-state (**IGST**) using state code matching.
  - Tax-inclusive MRP calculation with HSN Codes (`8517` for Mobiles, `8504` for Chargers).
  - Prints IMEI 1 & IMEI 2 on every line item for warranty traceability.
- **Split Payment & Consumer Finance:**
  - Support splitting a single bill across **Cash** (with change calculator), **UPI** (UTR ref), **Card**, **Consumer Finance / EMI** (Bajaj Finserv, IDFC First Bank, HDB, TVS, Samsung Finance+ with Down Payment and Loan Amount), and **Customer Udhaar (Credit)**.
  - Real-time payment reconciliation.
- **Dual Printing & WhatsApp Share:**
  - **80mm Thermal POS Receipt:** Compact receipt format for thermal roll printers.
  - **A4 Full GST Tax Invoice:** Government-standard tax invoice with terms, bank details, and amount in Indian Rupees words.
  - **Send on WhatsApp:** One-click button to open WhatsApp Web/Desktop with a pre-filled customer invoice summary and IMEI details.

---

### 3. 📒 Khata / Ledger Management
- **Customer Udhaar (Credit):**
  - Instant filter for "Only Due" accounts.
  - Full running ledger tracking sales invoices, payments, and remaining balance.
  - **WhatsApp Payment Reminder Generator:** Formats polite bilingual (English/Hindi) payment reminder notices with store name, total pending amount, and date.
- **Distributor Purchases:**
  - Track supplier purchase bills (`purchase_entries`), payments, and credit/debit balances.
  - Single-click to add supplier purchase bills and record outward payments.

### 4. 🔧 Repair & Service Module
- **Job Sheet Intake:** Captures Customer info, Phone Model, IMEI, Problem Description, Lock Pattern / PIN, Estimated Cost, and Advance Paid.
- **Spare Part Stock Deduction:** Built-in spare parts picker that automatically deducts screen/battery/IC stock from `products` inventory and adds cost to `parts_cost`.
- **Print Job Card:** Printable service slip with accessories checklist, terms, and customer signature line.

### 5. 📊 Daily Business & P&L Dashboard
- **Real-Time Daily Metrics:**
  - Today's Total Sales (Count & Revenue)
  - Physical Cash in Hand
  - UPI / QR & Card Collections
  - Total Outstanding Customer Udhaar
  - **Daily Net Profit (Admin-Only):** Revenue minus Purchase Cost of items sold + Repair charges. Automatically locked/hidden for Staff users.
- Active repair jobs queue and low-stock reorder alerts.

### 6. 💿 Offline Windows .exe Installer
- Fully configured **electron-builder** setup with NSIS installer.
- Unpacks native `better-sqlite3` libraries cleanly for 100% offline installation on Windows laptops.
- One-click build script: `build-installer.bat` creates a standalone `.exe` in `dist/`.

---

## 📁 Project Structure

```
MobileShopPOS/
├── electron/
│   ├── main.js           # Electron window, daily auto-backup scheduler
│   ├── preload.js        # contextBridge IPC API (db, backup, dialog, settings)
│   ├── database.js       # better-sqlite3 schema, tables, seeds & migrations
│   └── ipc-handlers.js   # IPC communication handlers
├── src/
│   ├── components/
│   │   ├── HybridImeiInput.jsx  # Unified USB 2D scanner + Luhn validation input
│   │   ├── Layout.jsx           # Dark collapsible sidebar, top bar & clock
│   │   ├── Modal.jsx            # Reusable accessible modal dialog
│   │   ├── Toast.jsx            # Toast notifications
│   │   ├── NumericKeypad.jsx    # POS touch/numeric keypad
│   │   └── SearchableSelect.jsx # Autocomplete dropdown
│   ├── contexts/
│   │   ├── AuthContext.jsx      # Roles, permissions, login/logout
│   │   └── DatabaseContext.jsx  # React wrapper for window.electronAPI
│   ├── hooks/
│   │   ├── useKeyboardShortcuts.js
│   │   └── useLocalStorage.js
│   ├── pages/
│   │   ├── DashboardPage.jsx    # Stat cards, quick links, daily summary
│   │   ├── StockPage.jsx        # Handsets, Accessories, 2nd-Hand Buyback
│   │   ├── BillingPage.jsx      # Keyboard-first POS billing
│   │   ├── RepairsPage.jsx      # Job cards, status, repair intake
│   │   ├── LedgerPage.jsx       # Customer & Distributor Khata book
│   │   ├── ReportsPage.jsx      # P&L, sales, and stock reports (Admin)
│   │   ├── SettingsPage.jsx     # Shop profile, backup sync, user management
│   │   └── LoginPage.jsx        # Dark theme login card
│   ├── utils/
│   │   ├── imeiValidator.js     # Strict 15-digit Luhn algorithm & barcode generator
│   │   └── formatters.js        # INR currency, dates, GST calculations
│   ├── App.jsx                  # Main router, auth guards, global F2/F5/F6 shortcuts
│   ├── index.css                # Tailwind CSS custom themes
│   └── index.js                 # React 18 bootstrap
├── package.json
├── tailwind.config.js
└── postcss.config.js
```

---

## 🛠️ How to Install and Run

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm** or **yarn**

### 2. Install Dependencies
Open PowerShell or Terminal in the project root:
```powershell
cd C:\Users\HP\.gemini\antigravity\scratch\MobileShopPOS
npm install
```

### 3. Run in Development Mode
Starts both the React development server and Electron window simultaneously:
```powershell
npm run dev
```

### 4. Build Windows Installer (.exe)
```powershell
npm run electron-build
```
Creates a standalone Windows installer in the `dist/` directory.

---

## 🔑 Default Credentials
- **Username:** `admin`
- **Password:** `admin123`
*(Staff accounts can be added from the Settings -> Users & Roles tab)*
