import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, Plus, Edit2, Trash2, ChevronLeft, ChevronRight,
  Package, Smartphone, X, AlertTriangle, Upload, RefreshCw,
  CheckCircle2, XCircle, PlusCircle, MinusCircle, Filter,
  Download, Barcode, ShieldCheck, UserCheck, Printer, FileText,
  ArrowRightLeft, Eye, Copy, Check, ShoppingBag, RotateCcw, User, Phone
} from 'lucide-react';
import HybridImeiInput from '../components/HybridImeiInput';
import { validateIMEI, generateAccessoryBarcode } from '../utils/imeiValidator';
import { formatCurrency, formatDate, getLocalDateString } from '../utils/formatters';

// ─── Constants ───────────────────────────────────────────────────────────────

const POPULAR_BRANDS = [
  'Samsung', 'Apple', 'Xiaomi', 'Realme', 'Vivo', 'Oppo',
  'OnePlus', 'Motorola', 'Poco', 'Nothing', 'Google Pixel', 'Infinix', 'Tecno', 'Other'
];

const KEYPAD_BRANDS = [
  'Nokia', 'Jio', 'Lava', 'Itel', 'Samsung', 'Micromax',
  'Karbonn', 'Kechaoda', 'Snexian', 'MTR', 'Kall', 'Other'
];

const STANDARD_VARIANTS = [
  '4GB / 64GB',
  '4GB / 128GB',
  '6GB / 128GB',
  '6GB / 256GB',
  '8GB / 128GB',
  '8GB / 256GB',
  '12GB / 256GB',
  '12GB / 512GB',
  '16GB / 512GB',
  '16GB / 1TB',
  'Custom'
];

const ACCESSORY_CATEGORIES = [
  'Chargers & Adapters',
  'Back Covers & Cases',
  'Tempered Glass & Screen Guards',
  'USB Cables & OTG',
  'Earphones & TWS Earbuds',
  'Power Banks',
  'Memory Cards & Pen Drives',
  'Holders & Stands',
  'Spare Parts & Displays',
  'Others'
];

const DEVICE_CONDITIONS = [
  { value: 'Flawless / Like New', label: 'Flawless / Like New (No scratches, 100% working)' },
  { value: 'Good', label: 'Good (Minor daily wear, all features working)' },
  { value: 'Average', label: 'Average (Visible scratches/scuffs, working)' },
  { value: 'Screen Replaced / Scratched', label: 'Screen Replaced / Scratched (Working display)' },
  { value: 'Body Dented / Heavy Wear', label: 'Body Dented / Heavy Wear' },
  { value: 'Minor Hardware Fault', label: 'Minor Hardware Fault (e.g. weak battery/speaker)' }
];

const ID_PROOF_TYPES = [
  'Aadhaar Card',
  'Voter ID Card',
  'Driving License',
  'PAN Card',
  'Passport'
];

const PAGE_SIZE = 15;

// ─── Modal Component ─────────────────────────────────────────────────────────

const Modal = ({ open, onClose, title, children, wide = false, icon: Icon = null }) => {
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`relative flex max-h-[92vh] flex-col rounded-xl border border-shop-border bg-shop-card shadow-2xl ${wide ? 'w-full max-w-4xl' : 'w-full max-w-xl'}`}>
        <div className="flex items-center justify-between border-b border-shop-border px-5 py-4 shrink-0 bg-shop-card/90 rounded-t-xl">
          <div className="flex items-center gap-2">
            {Icon && <Icon size={20} className="text-primary-400" />}
            <h2 className="text-base font-semibold text-shop-text">{title}</h2>
          </div>
          <button onClick={onClose} className="rounded p-1 text-shop-muted hover:text-shop-text hover:bg-white/5 transition-colors">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

// ─── Main Stock Page ──────────────────────────────────────────────────────────

async function deleteImeiRecord(id) {
  await window.electronAPI.db.run('UPDATE invoice_items SET imei_id = NULL WHERE imei_id = ?', [id]);
  await window.electronAPI.db.run('UPDATE second_hand_purchases SET imei_inventory_id = NULL WHERE imei_inventory_id = ?', [id]);
  await window.electronAPI.db.run('DELETE FROM imei_inventory WHERE id = ?', [id]);
}

export default function StockPage() {
  const [activeTab, setActiveTab] = useState('handsets'); // 'handsets' | 'accessories' | 'second_hand'
  const [isAdmin, setIsAdmin] = useState(true);

  // Notifications
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Check user role
  useEffect(() => {
    try {
      const userStr = localStorage.getItem('pos_user') || localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        setIsAdmin(u.role === 'admin');
      }
    } catch (e) {}
  }, []);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg border shadow-xl text-sm font-medium ${
          toast.type === 'error' ? 'bg-red-900/90 text-red-200 border-red-500/50' : 'bg-green-900/90 text-green-200 border-green-500/50'
        }`}>
          {toast.type === 'error' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
          {toast.message}
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-shop-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-shop-text flex items-center gap-2.5">
            <Package className="text-primary-400" />
            Stock & Inventory Management
          </h1>
          <p className="text-sm text-shop-muted mt-0.5">
            Manage mobile handset variants, hybrid barcode/IMEI entry, accessories stock & second-hand buybacks
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap bg-shop-card border border-shop-border rounded-xl p-1 gap-1">
          <button
            onClick={() => setActiveTab('handsets')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'handsets'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text hover:bg-white/5'
            }`}
          >
            <Smartphone size={15} />
            Mobile Handsets (IMEI)
          </button>
          <button
            onClick={() => setActiveTab('keypad')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'keypad'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text hover:bg-white/5'
            }`}
          >
            <Phone size={15} />
            Keypad Phones
          </button>
          <button
            onClick={() => setActiveTab('accessories')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'accessories'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text hover:bg-white/5'
            }`}
          >
            <Barcode size={15} />
            Accessories (Barcodes)
          </button>
          <button
            onClick={() => setActiveTab('second_hand')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'second_hand'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text hover:bg-white/5'
            }`}
          >
            <ArrowRightLeft size={15} />
            Used / Exchange Phones
          </button>
          <button
            onClick={() => setActiveTab('sold_items')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'sold_items'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text hover:bg-white/5'
            }`}
          >
            <ShoppingBag size={15} />
            Sold Items (बिके हुए आइटम)
          </button>
        </div>
      </div>

      {/* Tab Panels */}
      {activeTab === 'handsets' && <HandsetsTab isAdmin={isAdmin} showToast={showToast} />}
      {activeTab === 'keypad' && <KeypadPhonesTab isAdmin={isAdmin} showToast={showToast} />}
      {activeTab === 'accessories' && <AccessoriesTab isAdmin={isAdmin} showToast={showToast} />}
      {activeTab === 'second_hand' && <SecondHandTab isAdmin={isAdmin} showToast={showToast} />}
      {activeTab === 'sold_items' && <SoldItemsTab isAdmin={isAdmin} showToast={showToast} />}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  TAB 1: HANDSETS & IMEI INVENTORY
// ══════════════════════════════════════════════════════════════════════════════

function HandsetsTab({ isAdmin, showToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [distributors, setDistributors] = useState([]);

  // Stats
  const [stats, setStats] = useState({ total: 0, available: 0, sold: 0, totalValue: 0 });

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    brand: '',
    model: '',
    ram: '8GB',
    storage: '128GB',
    variantSelect: '8GB / 128GB',
    color: '',
    imei1: '',
    imei2: '',
    hsn_code: '8517',
    gst_percent: 18,
    purchase_rate: '',
    selling_price: '',
    distributor_id: '',
    purchase_invoice_no: '',
    purchase_date: getLocalDateString(),
    notes: '',
    status: 'available',
    source_type: 'new',
    condition: 'Brand New',
  });
  const [saving, setSaving] = useState(false);

  // Delete Confirm
  const [deleteId, setDeleteId] = useState(null);

  // Load items from database
  const loadData = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      let sql = `
        SELECT i.*, d.name as distributor_name,
               si.customer_name as buyer_name,
               si.customer_phone as buyer_phone,
               si.invoice_no as sold_invoice_no,
               si.invoice_date as sold_on_date
        FROM imei_inventory i
        LEFT JOIN distributors d ON i.distributor_id = d.id
        LEFT JOIN sales_invoices si ON i.sold_invoice_id = si.id
        WHERE 1=1
      `;
      const params = [];
      if (search.trim()) {
        const q = `%${search.trim()}%`;
        sql += ` AND (
          i.brand LIKE ? OR i.model LIKE ? OR i.imei1 LIKE ? OR i.imei2 LIKE ? 
          OR i.color LIKE ? OR i.storage LIKE ?
          OR si.customer_name LIKE ? OR si.customer_phone LIKE ? OR si.invoice_no LIKE ?
        )`;
        params.push(q, q, q, q, q, q, q, q, q);
      }
      if (statusFilter) {
        sql += ` AND i.status = ?`;
        params.push(statusFilter);
      }
      if (sourceFilter) {
        sql += ` AND i.source_type = ?`;
        params.push(sourceFilter);
      }
      sql += ' ORDER BY i.created_at DESC LIMIT 100';

      const rows = await window.electronAPI.db.query(sql, params);
      setItems(rows || []);

      // Load summary stats (Smartphones + Keypad Phones + Accessories for total valuation)
      const countRes = await window.electronAPI.db.get(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) as available,
          SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) as sold,
          COALESCE(SUM(CASE WHEN status = 'available' THEN purchase_rate ELSE 0 END), 0) as totalValue
        FROM imei_inventory
      `);
      const prodValRes = await window.electronAPI.db.get(`
        SELECT COALESCE(SUM(stock_qty * purchase_rate), 0) as prodValue
        FROM products
      `);
      setStats({
        total: countRes?.total || 0,
        available: countRes?.available || 0,
        sold: countRes?.sold || 0,
        totalValue: (countRes?.totalValue || 0) + (prodValRes?.prodValue || 0),
      });
    } catch (err) {
      showToast('Error loading handsets: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sourceFilter, showToast]);

  // Load distributors
  useEffect(() => {
    async function loadDistributors() {
      if (!window.electronAPI?.db) return;
      try {
        const rows = await window.electronAPI.db.query('SELECT id, name FROM distributors ORDER BY name');
        setDistributors(rows || []);
      } catch (e) {}
    }
    loadDistributors();
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      brand: '',
      model: '',
      ram: '8GB',
      storage: '128GB',
      variantSelect: '8GB / 128GB',
      color: '',
      imei1: '',
      imei2: '',
      hsn_code: '8517',
      gst_percent: 18,
      purchase_rate: '',
      selling_price: '',
      distributor_id: distributors[0]?.id || '',
      purchase_invoice_no: '',
      purchase_date: getLocalDateString(),
      notes: '',
      status: 'available',
      source_type: 'new',
      condition: 'Brand New',
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    const variantMatch = `${item.ram || ''} / ${item.storage || ''}`.trim();
    setFormData({
      brand: item.brand || '',
      model: item.model || '',
      ram: item.ram || '',
      storage: item.storage || '',
      variantSelect: STANDARD_VARIANTS.includes(variantMatch) ? variantMatch : 'Custom',
      color: item.color || '',
      imei1: item.imei1 || '',
      imei2: item.imei2 || '',
      hsn_code: item.hsn_code || '8517',
      gst_percent: item.gst_percent || 18,
      purchase_rate: item.purchase_rate || '',
      selling_price: item.selling_price || '',
      distributor_id: item.distributor_id || '',
      purchase_invoice_no: item.purchase_invoice_no || '',
      purchase_date: item.purchase_date || getLocalDateString(),
      notes: item.notes || '',
      status: item.status || 'available',
      source_type: item.source_type || 'new',
      condition: item.condition || 'Brand New',
    });
    setModalOpen(true);
  };

  const handleVariantSelectChange = (val) => {
    if (val === 'Custom') {
      setFormData((prev) => ({ ...prev, variantSelect: val }));
    } else {
      const [r, s] = val.split('/').map((x) => x.trim());
      setFormData((prev) => ({
        ...prev,
        variantSelect: val,
        ram: r,
        storage: s,
      }));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.brand.trim() || !formData.model.trim()) {
      showToast('Brand and Model are required', 'error');
      return;
    }
    if (!formData.selling_price || Number(formData.selling_price) <= 0) {
      showToast('Valid selling price is required', 'error');
      return;
    }

    // Validate IMEI 1 strictly
    const imei1Val = validateIMEI(formData.imei1);
    if (!imei1Val.valid) {
      showToast(`IMEI 1 Error: ${imei1Val.error}`, 'error');
      return;
    }

    // Validate IMEI 2 if present
    if (formData.imei2?.trim()) {
      const imei2Val = validateIMEI(formData.imei2);
      if (!imei2Val.valid) {
        showToast(`IMEI 2 Error: ${imei2Val.error}`, 'error');
        return;
      }
      if (formData.imei1.trim() === formData.imei2.trim()) {
        showToast('IMEI 1 and IMEI 2 cannot be identical', 'error');
        return;
      }
    }

    // Duplicate Check
    try {
      const dupQuery = `
        SELECT id, brand, model FROM imei_inventory 
        WHERE (imei1 = ? OR imei2 = ? OR (imei1 = ? AND ? != '') OR (imei2 = ? AND ? != ''))
        ${editingItem ? 'AND id != ?' : ''}
      `;
      const dupParams = [
        formData.imei1.trim(),
        formData.imei1.trim(),
        formData.imei2?.trim() || '',
        formData.imei2?.trim() || '',
        formData.imei2?.trim() || '',
        formData.imei2?.trim() || '',
      ];
      if (editingItem) dupParams.push(editingItem.id);

      const existing = await window.electronAPI.db.get(dupQuery, dupParams);
      if (existing) {
        showToast(`Cannot save: IMEI already registered to ${existing.brand} ${existing.model}`, 'error');
        return;
      }
    } catch (err) {
      showToast('Error verifying IMEI duplicate: ' + err.message, 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await window.electronAPI.db.run(
          `UPDATE imei_inventory SET 
            brand=?, model=?, ram=?, storage=?, color=?, 
            imei1=?, imei2=?, hsn_code=?, gst_percent=?, 
            purchase_rate=?, selling_price=?, status=?, 
            distributor_id=?, purchase_invoice_no=?, purchase_date=?, 
            notes=?, condition=?, updated_at=datetime('now','localtime')
           WHERE id=?`,
          [
            formData.brand.trim(),
            formData.model.trim(),
            formData.ram.trim(),
            formData.storage.trim(),
            formData.color.trim(),
            formData.imei1.trim(),
            formData.imei2?.trim() || null,
            formData.hsn_code.trim() || '8517',
            Number(formData.gst_percent) || 18,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price) || 0,
            formData.status,
            formData.distributor_id || null,
            formData.purchase_invoice_no.trim() || null,
            formData.purchase_date,
            formData.notes.trim() || null,
            formData.condition || 'Brand New',
            editingItem.id,
          ]
        );
        showToast('Handset updated successfully');
      } else {
        await window.electronAPI.db.run(
          `INSERT INTO imei_inventory (
            brand, model, ram, storage, color, 
            imei1, imei2, hsn_code, gst_percent, 
            purchase_rate, selling_price, status, source_type, condition,
            distributor_id, purchase_invoice_no, purchase_date, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            formData.brand.trim(),
            formData.model.trim(),
            formData.ram.trim(),
            formData.storage.trim(),
            formData.color.trim(),
            formData.imei1.trim(),
            formData.imei2?.trim() || null,
            formData.hsn_code.trim() || '8517',
            Number(formData.gst_percent) || 18,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price) || 0,
            formData.status,
            formData.source_type,
            formData.condition,
            formData.distributor_id || null,
            formData.purchase_invoice_no.trim() || null,
            formData.purchase_date,
            formData.notes.trim() || null,
          ]
        );
        showToast('Handset added to inventory');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!isAdmin) {
      showToast('Only Admin has permission to delete stock', 'error');
      return;
    }
    try {
      await deleteImeiRecord(id);
      showToast('Handset deleted from inventory successfully');
      setDeleteId(null);
      loadData();
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-primary-600/20 text-primary-400">
            <Smartphone size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Total Handsets</p>
            <p className="text-xl font-bold text-shop-text">{stats.total}</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-500/20 text-green-400">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Available in Stock</p>
            <p className="text-xl font-bold text-green-400">{stats.available}</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-slate-500/20 text-slate-400">
            <ShieldCheck size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Sold Handsets</p>
            <p className="text-xl font-bold text-shop-text">{stats.sold}</p>
          </div>
        </div>

        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-yellow-500/20 text-yellow-400">
              <Package size={22} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Stock Valuation</p>
              <p className="text-xl font-bold text-yellow-400">{formatCurrency(stats.totalValue)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Action and Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
            <input
              type="text"
              placeholder="Search Brand, Model, IMEI (Scan or Type)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9 py-2 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-36 text-xs py-2"
          >
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="sold">Sold</option>
            <option value="repaired">In Repair</option>
            <option value="returned">Returned</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="input-field w-36 text-xs py-2"
          >
            <option value="">All Sources</option>
            <option value="new">Brand New</option>
            <option value="second_hand">Second-Hand</option>
            <option value="exchange">Exchange</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={loadData} className="btn-secondary py-2 px-3 text-xs" title="Refresh">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={openAddModal} className="btn-primary py-2 text-xs">
            <Plus size={16} />
            Add Mobile Handset (IMEI)
          </button>
        </div>
      </div>

      {/* Handsets Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted uppercase tracking-wider text-[11px]">
                <th className="px-4 py-3">Device / Variant</th>
                <th className="px-4 py-3">IMEI 1 (Primary)</th>
                <th className="px-4 py-3">IMEI 2</th>
                <th className="px-4 py-3">Type & Condition</th>
                <th className="px-4 py-3 text-right">Selling Price</th>
                {isAdmin && <th className="px-4 py-3 text-right">Purchase Rate</th>}
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shop-border/40">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-shop-muted">
                    <RefreshCw size={20} className="animate-spin inline-block mr-2" />
                    Loading handset inventory...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-shop-muted">
                    No handsets found matching criteria. Click "+ Add Mobile Handset" to add stock.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="table-row-hover">
                    <td className="px-4 py-3 font-medium text-shop-text">
                      <div className="font-semibold text-sm">
                        {item.brand} {item.model}
                      </div>
                      <div className="text-shop-muted text-[11px] flex items-center gap-1.5 mt-0.5">
                        <span className="bg-shop-border/70 px-1.5 py-0.2 rounded font-mono text-shop-text">
                          {item.ram && `${item.ram}/`}{item.storage || 'Standard'}
                        </span>
                        {item.color && <span>• {item.color}</span>}
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-primary-300">
                      <div className="flex items-center gap-1.5">
                        <span>{item.imei1}</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(item.imei1);
                            showToast('IMEI copied');
                          }}
                          className="text-shop-muted hover:text-shop-text"
                          title="Copy IMEI"
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-shop-muted">
                      {item.imei2 || '—'}
                    </td>

                    <td className="px-4 py-3">
                      <span className={`badge ${
                        item.source_type === 'second_hand'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                          : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                      }`}>
                        {item.source_type === 'second_hand' ? '2nd Hand' : 'New'}
                      </span>
                      <p className="text-[10px] text-shop-muted mt-0.5 truncate max-w-[120px]">
                        {item.condition || 'Brand New'}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-right font-semibold text-shop-text">
                      {formatCurrency(item.selling_price)}
                    </td>

                    {isAdmin && (
                      <td className="px-4 py-3 text-right text-shop-muted">
                        {formatCurrency(item.purchase_rate)}
                      </td>
                    )}

                    <td className="px-4 py-3 text-center">
                      <span className={`badge uppercase ${
                        item.status === 'available'
                          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                          : item.status === 'sold'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-yellow-500/20 text-yellow-400'
                      }`}>
                        {item.status}
                      </span>
                      {item.status === 'sold' && item.buyer_name && (
                        <div className="text-[10px] text-primary-300 font-medium mt-1 truncate max-w-[140px]" title={`Buyer: ${item.buyer_name} (${item.buyer_phone || ''})`}>
                          👤 {item.buyer_name}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      {isAdmin ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1 rounded text-shop-muted hover:text-primary-400 hover:bg-white/5"
                            title="Edit Stock"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={() => setDeleteId(item.id)}
                            className="p-1 rounded text-shop-muted hover:text-red-400 hover:bg-white/5"
                            title="Delete Stock"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-shop-muted italic">View Only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add / Edit Handset */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Handset Variant & IMEI' : 'Add Handset with Hybrid IMEI Scan'}
        wide={true}
        icon={Smartphone}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Brand */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Brand *</label>
              <input
                type="text"
                list="brand-list"
                required
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                placeholder="e.g. Samsung, Apple, Xiaomi"
                className="input-field text-sm"
              />
              <datalist id="brand-list">
                {POPULAR_BRANDS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            {/* Model Name */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Model Name *</label>
              <input
                type="text"
                required
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                placeholder="e.g. Galaxy S24, Redmi Note 13"
                className="input-field text-sm"
              />
            </div>

            {/* Variant (RAM / Storage) */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">RAM / Storage Variant *</label>
              <select
                value={formData.variantSelect}
                onChange={(e) => handleVariantSelectChange(e.target.value)}
                className="input-field text-sm"
              >
                {STANDARD_VARIANTS.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom RAM / Storage fields if 'Custom' selected */}
          {formData.variantSelect === 'Custom' && (
            <div className="grid grid-cols-2 gap-3 bg-shop-bg p-3 rounded-lg border border-shop-border">
              <div>
                <label className="text-xs text-shop-muted block mb-1">Custom RAM (e.g. 12GB)</label>
                <input
                  type="text"
                  value={formData.ram}
                  onChange={(e) => setFormData({ ...formData, ram: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-shop-muted block mb-1">Custom Storage (e.g. 256GB)</label>
                <input
                  type="text"
                  value={formData.storage}
                  onChange={(e) => setFormData({ ...formData, storage: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Color */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Color</label>
              <input
                type="text"
                value={formData.color}
                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                placeholder="e.g. Titanium Black, Blue"
                className="input-field text-sm"
              />
            </div>

            {/* HSN Code */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">HSN Code</label>
              <input
                type="text"
                value={formData.hsn_code}
                onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                placeholder="8517 (Mobile Phone)"
                className="input-field text-sm"
              />
            </div>

            {/* GST % */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">GST Rate (%)</label>
              <select
                value={formData.gst_percent}
                onChange={(e) => setFormData({ ...formData, gst_percent: e.target.value })}
                className="input-field text-sm"
              >
                <option value={18}>18% (Standard Mobile GST)</option>
                <option value={12}>12%</option>
                <option value={5}>5%</option>
                <option value={0}>0% (Exempt)</option>
              </select>
            </div>
          </div>

          {/* Hybrid Barcode / IMEI Section */}
          <div className="p-4 rounded-xl bg-shop-bg border border-shop-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-primary-300 uppercase tracking-wider flex items-center gap-1.5">
                <Barcode size={16} />
                Hybrid 2D Barcode Scanner & Manual IMEI Entry
              </span>
              <span className="text-[11px] text-shop-muted">
                Point USB scanner at box barcode or type manually
              </span>
            </div>

            {/* Primary IMEI */}
            <HybridImeiInput
              label="IMEI 1 (Primary) - 15 Digits"
              value={formData.imei1}
              onChange={(val) => setFormData((prev) => ({ ...prev, imei1: val }))}
              onScanComplete={(val) => {
                showToast('IMEI 1 scanned successfully');
              }}
              required={true}
              excludeId={editingItem?.id}
              autoFocus={!editingItem}
            />

            {/* Optional IMEI 2 */}
            <HybridImeiInput
              label="IMEI 2 (Optional - Dual SIM)"
              placeholder="Scan or type second IMEI if dual-SIM..."
              value={formData.imei2}
              onChange={(val) => setFormData((prev) => ({ ...prev, imei2: val }))}
              required={false}
              excludeId={editingItem?.id}
            />
          </div>

          {/* Pricing & Commercials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Purchase Price (Admin Only or disabled) */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">
                Purchase Price (₹) {isAdmin ? '*' : '(Admin Only)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={!isAdmin}
                value={formData.purchase_rate}
                onChange={(e) => setFormData({ ...formData, purchase_rate: e.target.value })}
                placeholder={isAdmin ? '0.00' : 'Hidden for Staff'}
                className="input-field text-sm font-semibold"
              />
            </div>

            {/* Selling Price */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.selling_price}
                onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })}
                placeholder="0.00"
                className="input-field text-sm font-bold text-green-400"
              />
            </div>
          </div>

          {/* Distributor / Source details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Distributor / Supplier</label>
              <select
                value={formData.distributor_id}
                onChange={(e) => setFormData({ ...formData, distributor_id: e.target.value })}
                className="input-field text-sm"
              >
                <option value="">-- Direct / Walk-in --</option>
                {distributors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Purchase Invoice No</label>
              <input
                type="text"
                value={formData.purchase_invoice_no}
                onChange={(e) => setFormData({ ...formData, purchase_invoice_no: e.target.value })}
                placeholder="e.g. DST-2024-884"
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="input-field text-sm"
              >
                <option value="available">Available in Stock</option>
                <option value="sold">Sold</option>
                <option value="repaired">In Repair</option>
                <option value="returned">Returned to Distributor</option>
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-shop-border">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary"
            >
              {saving ? 'Saving...' : editingItem ? 'Update Handset' : 'Save Handset to Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      {deleteId && (
        <Modal
          open={true}
          onClose={() => setDeleteId(null)}
          title="Confirm Deletion"
        >
          <div className="space-y-4">
            <p className="text-sm text-shop-text">
              Are you sure you want to permanently delete this handset from inventory? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteId(null)} className="btn-secondary">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="btn-danger">
                Delete Permanently
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  TAB 2: ACCESSORIES & NON-IMEI STOCK (WITH BARCODES)
// ══════════════════════════════════════════════════════════════════════════════

function AccessoriesTab({ isAdmin, showToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    brand: '',
    category: ACCESSORY_CATEGORIES[0],
    barcode: '',
    purchase_rate: '',
    selling_price: '',
    stock_qty: 10,
    min_stock_alert: 5,
    unit: 'PCS',
    gst_percent: 18,
    hsn_code: '8504',
  });
  const [saving, setSaving] = useState(false);

  // Barcode Print Modal State
  const [printBarcodeItem, setPrintBarcodeItem] = useState(null);
  const [deleteAccessoryId, setDeleteAccessoryId] = useState(null);
  const [stats, setStats] = useState({ models: 0, units: 0, accValue: 0, totalValue: 0 });

  const loadData = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      let sql = "SELECT * FROM products WHERE COALESCE(category, '') != 'Keypad Phones'";
      const params = [];
      if (search.trim()) {
        const q = `%${search.trim()}%`;
        sql += ' AND (name LIKE ? OR barcode LIKE ? OR brand LIKE ?)';
        params.push(q, q, q);
      }
      if (categoryFilter) {
        sql += ' AND category = ?';
        params.push(categoryFilter);
      }
      sql += ' ORDER BY created_at DESC';

      const rows = await window.electronAPI.db.query(sql, params);
      setItems(rows || []);

      // Load unfiltered summary stats (Accessories value + Total Shop Stock Value)
      const [accRes, prodRes, imeiRes] = await Promise.all([
        window.electronAPI.db.get(`
          SELECT
            COUNT(*) as models,
            COALESCE(SUM(COALESCE(stock_qty, 0)), 0) as units,
            COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as accValue
          FROM products
          WHERE COALESCE(category, '') != 'Keypad Phones'
        `),
        window.electronAPI.db.get(`
          SELECT COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as prodValue
          FROM products
        `),
        window.electronAPI.db.get(`
          SELECT COALESCE(SUM(COALESCE(purchase_rate, 0)), 0) as imeiValue
          FROM imei_inventory
          WHERE status = 'available'
        `),
      ]);
      setStats({
        models: accRes?.models || 0,
        units: accRes?.units || 0,
        accValue: accRes?.accValue || 0,
        totalValue: (prodRes?.prodValue || 0) + (imeiRes?.imeiValue || 0),
      });
    } catch (err) {
      showToast('Error loading accessories: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      brand: '',
      category: ACCESSORY_CATEGORIES[0],
      barcode: generateAccessoryBarcode('ACC'),
      purchase_rate: '',
      selling_price: '',
      stock_qty: 10,
      min_stock_alert: 5,
      unit: 'PCS',
      gst_percent: 18,
      hsn_code: '8504',
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      brand: item.brand || '',
      category: item.category,
      barcode: item.barcode || '',
      purchase_rate: item.purchase_rate,
      selling_price: item.selling_price,
      stock_qty: item.stock_qty,
      min_stock_alert: item.min_stock_alert,
      unit: item.unit || 'PCS',
      gst_percent: item.gst_percent || 18,
      hsn_code: item.hsn_code || '8504',
    });
    setModalOpen(true);
  };

  const handleGenerateBarcode = () => {
    const code = generateAccessoryBarcode('ACC');
    setFormData((prev) => ({ ...prev, barcode: code }));
    showToast('New unique barcode generated');
  };

  const handleStockDelta = async (item, delta) => {
    const newQty = Math.max(0, (item.stock_qty || 0) + delta);
    try {
      await window.electronAPI.db.run(
        "UPDATE products SET stock_qty = ?, updated_at = datetime('now','localtime') WHERE id = ?",
        [newQty, item.id]
      );
      showToast(`Stock updated: ${item.name} (${newQty} units)`);
      loadData();
    } catch (err) {
      showToast('Stock update failed: ' + err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast('Product name is required', 'error');
      return;
    }
    if (!formData.selling_price || Number(formData.selling_price) <= 0) {
      showToast('Valid selling price is required', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await window.electronAPI.db.run(
          `UPDATE products SET 
            name=?, brand=?, category=?, barcode=?, purchase_rate=?, 
            selling_price=?, stock_qty=?, min_stock_alert=?, unit=?, 
            gst_percent=?, hsn_code=?, updated_at=datetime('now','localtime')
           WHERE id=?`,
          [
            formData.name.trim(),
            formData.brand.trim() || null,
            formData.category,
            formData.barcode.trim() || null,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price) || 0,
            Number(formData.stock_qty) || 0,
            Number(formData.min_stock_alert) || 5,
            formData.unit || 'PCS',
            Number(formData.gst_percent) || 18,
            formData.hsn_code.trim() || '8504',
            editingItem.id,
          ]
        );
        showToast('Product updated');
      } else {
        await window.electronAPI.db.run(
          `INSERT INTO products (
            name, brand, category, barcode, purchase_rate, 
            selling_price, stock_qty, min_stock_alert, unit, 
            gst_percent, hsn_code
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            formData.name.trim(),
            formData.brand.trim() || null,
            formData.category,
            formData.barcode.trim() || null,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price) || 0,
            Number(formData.stock_qty) || 0,
            Number(formData.min_stock_alert) || 5,
            formData.unit || 'PCS',
            Number(formData.gst_percent) || 18,
            formData.hsn_code.trim() || '8504',
          ]
        );
        showToast('New accessory added to stock');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccessory = async (id) => {
    if (!isAdmin) {
      showToast('Only Admin has permission to delete accessories', 'error');
      return;
    }
    try {
      await window.electronAPI.db.run('UPDATE invoice_items SET product_id = NULL WHERE product_id = ?', [id]);
      await window.electronAPI.db.run('DELETE FROM products WHERE id = ?', [id]);
      showToast('Accessory deleted from stock successfully');
      setDeleteAccessoryId(null);
      loadData();
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Accessories Summary Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-4`}>
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-primary-600/20 text-primary-400">
            <Barcode size={20} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Accessory Items</p>
            <p className="text-xl font-bold text-shop-text">{stats.models}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-500/20 text-green-400">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Total Units in Stock</p>
            <p className="text-xl font-bold text-green-400">{stats.units}</p>
          </div>
        </div>
        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-yellow-500/20 text-yellow-400">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Accessories Stock Value</p>
              <p className="text-xl font-bold text-yellow-400">{formatCurrency(stats.accValue)}</p>
            </div>
          </div>
        )}
        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-400">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Total Shop Stock Value</p>
              <p className="text-xl font-bold text-emerald-400">{formatCurrency(stats.totalValue)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Search and Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
            <input
              type="text"
              placeholder="Search accessories by name, brand, or barcode..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9 py-2 text-sm"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-field w-44 text-xs py-2"
          >
            <option value="">All Categories</option>
            {ACCESSORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <button onClick={openAddModal} className="btn-primary py-2 text-xs">
          <Plus size={16} />
          Add Accessory / Item
        </button>
      </div>

      {/* Accessories Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted uppercase tracking-wider text-[11px]">
                <th className="px-4 py-3">Item & Category</th>
                <th className="px-4 py-3">Barcode</th>
                <th className="px-4 py-3 text-center">Stock Quantity</th>
                <th className="px-4 py-3 text-right">Selling Price</th>
                {isAdmin && <th className="px-4 py-3 text-right">Purchase Rate</th>}
                <th className="px-4 py-3 text-center">Stock Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shop-border/40">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-8 text-center text-shop-muted">
                    <RefreshCw size={20} className="animate-spin inline-block mr-2" />
                    Loading accessories...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-8 text-center text-shop-muted">
                    No accessories found. Click "+ Add Accessory" to add products.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isLow = item.stock_qty <= item.min_stock_alert && item.stock_qty > 0;
                  const isOut = item.stock_qty <= 0;

                  return (
                    <tr key={item.id} className="table-row-hover">
                      <td className="px-4 py-3 font-medium text-shop-text">
                        <div className="font-semibold text-sm">{item.name}</div>
                        <div className="text-shop-muted text-[11px] flex items-center gap-1.5 mt-0.5">
                          <span className="badge bg-shop-border/50 text-shop-text">{item.category}</span>
                          {item.brand && <span>• {item.brand}</span>}
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-shop-muted">
                        {item.barcode ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-primary-300 font-semibold">{item.barcode}</span>
                            <button
                              onClick={() => setPrintBarcodeItem(item)}
                              className="text-shop-muted hover:text-primary-400 p-0.5"
                              title="Print Barcode Label"
                            >
                              <Printer size={13} />
                            </button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleStockDelta(item, -1)}
                            className="p-1 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                            title="Decrease Stock"
                          >
                            <MinusCircle size={14} />
                          </button>
                          <span className="font-bold text-sm min-w-[32px] text-center">
                            {item.stock_qty}
                          </span>
                          <button
                            onClick={() => handleStockDelta(item, 1)}
                            className="p-1 rounded bg-green-500/10 text-green-400 hover:bg-green-500/20"
                            title="Increase Stock"
                          >
                            <PlusCircle size={14} />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-semibold text-shop-text">
                        {formatCurrency(item.selling_price)}
                      </td>

                      {isAdmin && (
                        <td className="px-4 py-3 text-right text-shop-muted">
                          {formatCurrency(item.purchase_rate)}
                        </td>
                      )}

                      <td className="px-4 py-3 text-center">
                        <span className={`badge ${
                          isOut
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : isLow
                            ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                            : 'bg-green-500/20 text-green-400 border border-green-500/30'
                        }`}>
                          {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        {isAdmin ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1 rounded text-shop-muted hover:text-primary-400 hover:bg-white/5"
                              title="Edit Accessory"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => setDeleteAccessoryId(item.id)}
                              className="p-1 rounded text-shop-muted hover:text-red-400 hover:bg-white/5"
                              title="Delete Accessory"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-shop-muted italic">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add/Edit Accessory */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Product / Accessory' : 'Add New Accessory (Quantity-Based)'}
        icon={Barcode}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-shop-text block mb-1">Product Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. 65W Fast Charger Type-C"
              className="input-field text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Brand</label>
              <input
                type="text"
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                placeholder="e.g. Boat, Portronics"
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Category *</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="input-field text-sm"
              >
                {ACCESSORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Barcode with Generator */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-shop-text flex items-center gap-1.5">
                <Barcode size={14} className="text-primary-400" />
                Barcode (Scan or Generate)
              </label>
              <button
                type="button"
                onClick={handleGenerateBarcode}
                className="text-[11px] text-primary-400 hover:underline flex items-center gap-1"
              >
                <RefreshCw size={11} />
                Generate Custom Barcode
              </button>
            </div>
            <input
              type="text"
              value={formData.barcode}
              onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
              placeholder="Scan item barcode or click generate..."
              className="input-field text-sm font-mono tracking-wider"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Purchase Rate */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">
                Purchase Price (₹) {isAdmin ? '*' : '(Admin Only)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={!isAdmin}
                value={formData.purchase_rate}
                onChange={(e) => setFormData({ ...formData, purchase_rate: e.target.value })}
                placeholder={isAdmin ? '0.00' : 'Staff Locked'}
                className="input-field text-sm font-semibold"
              />
            </div>

            {/* Selling Price */}
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.selling_price}
                onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })}
                placeholder="0.00"
                className="input-field text-sm font-bold text-green-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Initial Stock Qty</label>
              <input
                type="number"
                min="0"
                required
                value={formData.stock_qty}
                onChange={(e) => setFormData({ ...formData, stock_qty: e.target.value })}
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Low Stock Alert</label>
              <input
                type="number"
                min="1"
                value={formData.min_stock_alert}
                onChange={(e) => setFormData({ ...formData, min_stock_alert: e.target.value })}
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">HSN Code</label>
              <input
                type="text"
                value={formData.hsn_code}
                onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                placeholder="8504"
                className="input-field text-sm"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="px-3 py-2 rounded-lg bg-shop-bg/70 border border-shop-border flex items-center justify-between text-xs">
              <span className="text-shop-muted">Stock Valuation (Qty × Purchase Price):</span>
              <span className="font-bold font-mono text-yellow-400">
                {formatCurrency((Number(formData.stock_qty) || 0) * (Number(formData.purchase_rate) || 0))}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingItem ? 'Update Accessory' : 'Save to Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Barcode Print Label Modal */}
      {printBarcodeItem && (
        <Modal
          open={true}
          onClose={() => setPrintBarcodeItem(null)}
          title="Print Barcode Label"
          icon={Printer}
        >
          <div className="space-y-4 text-center">
            <div className="print-area p-6 bg-white text-black rounded-lg border max-w-xs mx-auto text-center font-mono">
              <p className="text-xs font-bold uppercase truncate">{printBarcodeItem.name}</p>
              <p className="text-xl font-bold my-2 tracking-widest">{printBarcodeItem.barcode}</p>
              <div className="h-10 bg-black/90 mx-auto w-48 flex items-center justify-center text-white text-[10px] tracking-widest">
                ||| | |||| | |||||| || | |||
              </div>
              <p className="text-sm font-bold mt-2">MRP: {formatCurrency(printBarcodeItem.selling_price)}</p>
              <p className="text-[10px] text-gray-500">Incl. of all taxes</p>
            </div>

            <div className="flex justify-center gap-3">
              <button onClick={() => setPrintBarcodeItem(null)} className="btn-secondary">
                Close
              </button>
              <button
                onClick={() => {
                  window.print();
                  showToast('Sent to printer');
                }}
                className="btn-primary"
              >
                <Printer size={16} />
                Print Sticker Label
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Accessory Confirm Modal */}
      {deleteAccessoryId && (
        <Modal
          open={!!deleteAccessoryId}
          onClose={() => setDeleteAccessoryId(null)}
          title="Confirm Delete Accessory"
          icon={AlertTriangle}
        >
          <div className="space-y-4">
            <p className="text-sm text-shop-muted">
              Are you sure you want to permanently delete this product/accessory from your inventory?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDeleteAccessoryId(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={() => handleDeleteAccessory(deleteAccessoryId)}
                className="btn-danger bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-lg text-sm"
              >
                Delete Forever
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  TAB 3: SECOND-HAND & EXCHANGE PHONE PURCHASE (BUYBACK MODULE)
// ══════════════════════════════════════════════════════════════════════════════

function SecondHandTab({ isAdmin, showToast }) {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Buyback Form State
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    id_proof_type: ID_PROOF_TYPES[0],
    id_proof_number: '',
    brand: '',
    model: '',
    ram: '8GB',
    storage: '128GB',
    variantSelect: '8GB / 128GB',
    color: '',
    device_condition: DEVICE_CONDITIONS[1].value,
    imei1: '',
    imei2: '',
    purchase_price: '',
    expected_selling_price: '',
    notes: '',
    declaration_accepted: false,
  });
  const [submitting, setSubmitting] = useState(false);

  const loadPurchases = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      let sql = 'SELECT * FROM second_hand_purchases WHERE 1=1';
      const params = [];
      if (search.trim()) {
        const q = `%${search.trim()}%`;
        sql += ' AND (customer_name LIKE ? OR customer_phone LIKE ? OR brand LIKE ? OR model LIKE ? OR imei1 LIKE ?)';
        params.push(q, q, q, q, q);
      }
      sql += ' ORDER BY created_at DESC';

      const rows = await window.electronAPI.db.query(sql, params);
      setPurchases(rows || []);
    } catch (err) {
      showToast('Error loading second-hand records: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const openBuyModal = () => {
    setForm({
      customer_name: '',
      customer_phone: '',
      id_proof_type: ID_PROOF_TYPES[0],
      id_proof_number: '',
      brand: '',
      model: '',
      ram: '8GB',
      storage: '128GB',
      variantSelect: '8GB / 128GB',
      color: '',
      device_condition: DEVICE_CONDITIONS[1].value,
      imei1: '',
      imei2: '',
      purchase_price: '',
      expected_selling_price: '',
      notes: '',
      declaration_accepted: false,
    });
    setModalOpen(true);
  };

  const handleVariantChange = (val) => {
    if (val === 'Custom') {
      setForm((prev) => ({ ...prev, variantSelect: val }));
    } else {
      const [r, s] = val.split('/').map((x) => x.trim());
      setForm((prev) => ({
        ...prev,
        variantSelect: val,
        ram: r,
        storage: s,
      }));
    }
  };

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    if (!form.customer_name.trim() || !form.customer_phone.trim()) {
      showToast('Customer name and phone number are required', 'error');
      return;
    }
    if (!form.id_proof_number.trim()) {
      showToast('ID Proof number is strictly required for legal compliance', 'error');
      return;
    }
    if (!form.brand.trim() || !form.model.trim()) {
      showToast('Device Brand and Model are required', 'error');
      return;
    }
    if (!form.purchase_price || Number(form.purchase_price) <= 0) {
      showToast('Valid buying price is required', 'error');
      return;
    }
    if (!form.declaration_accepted) {
      showToast('Please accept the legal declaration confirming phone ownership', 'error');
      return;
    }

    // Validate IMEI 1 strictly with Luhn
    const imeiVal = validateIMEI(form.imei1);
    if (!imeiVal.valid) {
      showToast(`IMEI Error: ${imeiVal.error}`, 'error');
      return;
    }

    // Check duplicate IMEI in database
    try {
      const existing = await window.electronAPI.db.get(
        'SELECT id, brand, model, status FROM imei_inventory WHERE (imei1 = ? OR imei2 = ?)',
        [form.imei1.trim(), form.imei1.trim()]
      );
      if (existing) {
        showToast(`IMEI already registered in inventory under ${existing.brand} ${existing.model} (${existing.status})`, 'error');
        return;
      }
    } catch (err) {
      showToast('Error checking IMEI: ' + err.message, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const purchaseNo = `SHP-${Date.now().toString().slice(-6)}`;
      const expectedSelling = form.expected_selling_price ? Number(form.expected_selling_price) : Number(form.purchase_price) * 1.25;

      // 1. Insert into imei_inventory first so it can be re-sold
      const imeiInsertResult = await window.electronAPI.db.run(
        `INSERT INTO imei_inventory (
          brand, model, ram, storage, color, 
          imei1, imei2, purchase_rate, selling_price, 
          status, source_type, condition, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', 'second_hand', ?, ?)`,
        [
          form.brand.trim(),
          form.model.trim(),
          form.ram.trim(),
          form.storage.trim(),
          form.color.trim() || null,
          form.imei1.trim(),
          form.imei2.trim() || null,
          Number(form.purchase_price),
          expectedSelling,
          form.device_condition,
          `Customer Buyback from ${form.customer_name} (${form.customer_phone})`
        ]
      );

      const imeiInventoryId = imeiInsertResult.lastInsertRowid;

      // 2. Insert into second_hand_purchases table
      await window.electronAPI.db.run(
        `INSERT INTO second_hand_purchases (
          purchase_no, customer_name, customer_phone, id_proof_type, id_proof_number,
          brand, model, ram, storage, color, imei1, imei2,
          device_condition, purchase_price, expected_selling_price, imei_inventory_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          purchaseNo,
          form.customer_name.trim(),
          form.customer_phone.trim(),
          form.id_proof_type,
          form.id_proof_number.trim(),
          form.brand.trim(),
          form.model.trim(),
          form.ram.trim(),
          form.storage.trim(),
          form.color.trim() || null,
          form.imei1.trim(),
          form.imei2.trim() || null,
          form.device_condition,
          Number(form.purchase_price),
          expectedSelling,
          imeiInventoryId,
          form.notes.trim() || null,
        ]
      );

      // 3. Auto-register customer in customers table if not exists
      const existingCustomer = await window.electronAPI.db.get(
        'SELECT id FROM customers WHERE phone = ?',
        [form.customer_phone.trim()]
      );
      if (!existingCustomer) {
        await window.electronAPI.db.run(
          `INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)`,
          [form.customer_name.trim(), form.customer_phone.trim(), `ID: ${form.id_proof_type} - ${form.id_proof_number}`]
        );
      }

      showToast('Used phone purchased and added to stock!');
      setModalOpen(false);
      loadPurchases();

      // Show receipt view
      setSelectedReceipt({
        purchase_no: purchaseNo,
        date: new Date().toLocaleDateString('en-IN'),
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        id_proof: `${form.id_proof_type} (${form.id_proof_number})`,
        device: `${form.brand} ${form.model} (${form.ram}/${form.storage})`,
        imei1: form.imei1,
        condition: form.device_condition,
        price: form.purchase_price,
      });
    } catch (err) {
      showToast('Buyback transaction failed: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="card bg-gradient-to-r from-purple-900/30 to-shop-card border-purple-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-shop-text flex items-center gap-2">
            <ArrowRightLeft className="text-purple-400" />
            Customer Used Phone Buyback & Exchange Register
          </h2>
          <p className="text-xs text-shop-muted">
            Record customer identity proofs, verified 15-digit IMEIs, device condition and purchase contract.
            Auto-adds device into stock for immediate retail resale.
          </p>
        </div>

        <button onClick={openBuyModal} className="btn-primary bg-purple-600 hover:bg-purple-700 whitespace-nowrap">
          <Plus size={16} />
          Buy Used Phone from Customer
        </button>
      </div>

      {/* Filter and Search */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
          <input
            type="text"
            placeholder="Search by customer name, phone, device, or IMEI..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 py-2 text-sm"
          />
        </div>
      </div>

      {/* Purchases Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted uppercase tracking-wider text-[11px]">
                <th className="px-4 py-3">Receipt / Date</th>
                <th className="px-4 py-3">Seller (Customer)</th>
                <th className="px-4 py-3">KYC ID Proof</th>
                <th className="px-4 py-3">Device & Variant</th>
                <th className="px-4 py-3">Verified IMEI</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3 text-right">Buying Price</th>
                <th className="px-4 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shop-border/40">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-shop-muted">
                    <RefreshCw size={20} className="animate-spin inline-block mr-2" />
                    Loading second-hand records...
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-shop-muted">
                    No second-hand purchase records found. Click "Buy Used Phone" above to start an intake.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p.id} className="table-row-hover">
                    <td className="px-4 py-3 font-mono font-medium text-shop-text">
                      <div>{p.purchase_no}</div>
                      <div className="text-[10px] text-shop-muted">{formatDate(p.purchase_date)}</div>
                    </td>

                    <td className="px-4 py-3 font-semibold text-shop-text">
                      <div>{p.customer_name}</div>
                      <div className="text-[11px] text-shop-muted font-normal">{p.customer_phone}</div>
                    </td>

                    <td className="px-4 py-3 text-shop-muted">
                      <div className="font-medium text-shop-text">{p.id_proof_type}</div>
                      <div className="text-[11px] font-mono">{p.id_proof_number}</div>
                    </td>

                    <td className="px-4 py-3 font-medium text-shop-text">
                      <div>{p.brand} {p.model}</div>
                      <div className="text-[11px] text-shop-muted">
                        {p.ram && `${p.ram}/`}{p.storage} {p.color && `• ${p.color}`}
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-primary-300">
                      {p.imei1}
                    </td>

                    <td className="px-4 py-3">
                      <span className="badge bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        {p.device_condition}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right font-bold text-shop-text">
                      {formatCurrency(p.purchase_price)}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedReceipt({
                          purchase_no: p.purchase_no,
                          date: formatDate(p.purchase_date),
                          customer_name: p.customer_name,
                          customer_phone: p.customer_phone,
                          id_proof: `${p.id_proof_type} (${p.id_proof_number})`,
                          device: `${p.brand} ${p.model} (${p.ram}/${p.storage})`,
                          imei1: p.imei1,
                          condition: p.device_condition,
                          price: p.purchase_price,
                        })}
                        className="p-1 rounded text-shop-muted hover:text-primary-400 hover:bg-white/5"
                        title="View / Print Agreement"
                      >
                        <FileText size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Buy Used Phone */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buy Used Phone from Customer (Intake Form)"
        wide={true}
        icon={ArrowRightLeft}
      >
        <form onSubmit={handleSavePurchase} className="space-y-4">
          {/* Customer KYC Details */}
          <div className="p-3.5 rounded-lg bg-shop-bg border border-shop-border space-y-3">
            <h3 className="text-xs font-bold text-primary-300 uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck size={15} />
              1. Customer Identity & KYC Verification
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Customer Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="e.g. Ramesh Kumar"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  placeholder="10-digit mobile number"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Govt ID Proof Type *</label>
                <select
                  value={form.id_proof_type}
                  onChange={(e) => setForm({ ...form, id_proof_type: e.target.value })}
                  className="input-field text-sm"
                >
                  {ID_PROOF_TYPES.map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">ID Proof Number *</label>
                <input
                  type="text"
                  required
                  value={form.id_proof_number}
                  onChange={(e) => setForm({ ...form, id_proof_number: e.target.value })}
                  placeholder="e.g. XXXX-XXXX-1234 or Voter ID No"
                  className="input-field text-sm"
                />
              </div>
            </div>
          </div>

          {/* Device Model & Variant */}
          <div className="p-3.5 rounded-lg bg-shop-bg border border-shop-border space-y-3">
            <h3 className="text-xs font-bold text-primary-300 uppercase tracking-wider flex items-center gap-1.5">
              <Smartphone size={15} />
              2. Phone Specifications & Condition
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Brand *</label>
                <input
                  type="text"
                  list="second-hand-brands"
                  required
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g. Apple, OnePlus"
                  className="input-field text-sm"
                />
                <datalist id="second-hand-brands">
                  {POPULAR_BRANDS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Model Name *</label>
                <input
                  type="text"
                  required
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="e.g. iPhone 13, Nord CE 3"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">RAM / Storage Variant *</label>
                <select
                  value={form.variantSelect}
                  onChange={(e) => handleVariantChange(e.target.value)}
                  className="input-field text-sm"
                >
                  {STANDARD_VARIANTS.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Color</label>
                <input
                  type="text"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="e.g. Blue"
                  className="input-field text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-shop-text block mb-1">Device Physical Condition *</label>
                <select
                  value={form.device_condition}
                  onChange={(e) => setForm({ ...form, device_condition: e.target.value })}
                  className="input-field text-sm"
                >
                  {DEVICE_CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Hybrid Barcode / IMEI Input */}
          <div className="p-3.5 rounded-lg bg-shop-bg border border-shop-border space-y-3">
            <h3 className="text-xs font-bold text-primary-300 uppercase tracking-wider flex items-center gap-1.5">
              <Barcode size={15} />
              3. Device IMEI Verification (Luhn Check & Duplicate Prevention)
            </h3>
            <HybridImeiInput
              label="Device IMEI 1 (Mandatory) *"
              placeholder="Scan IMEI from phone settings (*#06#) or type..."
              value={form.imei1}
              onChange={(val) => setForm((prev) => ({ ...prev, imei1: val }))}
              required={true}
            />
            <HybridImeiInput
              label="Device IMEI 2 (Optional)"
              placeholder="Optional second IMEI for dual SIM..."
              value={form.imei2}
              onChange={(val) => setForm((prev) => ({ ...prev, imei2: val }))}
              required={false}
            />
          </div>

          {/* Pricing & Legal Declaration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">
                Buying Price / Paid to Customer (₹) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={form.purchase_price}
                onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
                placeholder="Amount given to customer"
                className="input-field text-sm font-bold text-yellow-400"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">
                Target Resale / Selling Price (₹)
              </label>
              <input
                type="number"
                min="0"
                value={form.expected_selling_price}
                onChange={(e) => setForm({ ...form, expected_selling_price: e.target.value })}
                placeholder="Estimated selling price"
                className="input-field text-sm font-semibold text-green-400"
              />
            </div>
          </div>

          {/* Legal Undertaking Checkbox */}
          <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30">
            <label className="flex items-start gap-2.5 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={form.declaration_accepted}
                onChange={(e) => setForm({ ...form, declaration_accepted: e.target.checked })}
                className="mt-0.5 rounded border-shop-border bg-shop-card text-primary-600 focus:ring-0"
              />
              <span>
                <strong>Legal Ownership Declaration:</strong> I confirm that I have verified the seller's valid identity card, matched the IMEI with the physical phone, and the seller has signed an undertaking affirming legitimate ownership with zero dispute or theft report.
              </span>
            </label>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary bg-purple-600 hover:bg-purple-700">
              {submitting ? 'Processing...' : 'Complete Buyback & Add to Stock'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Buyback Agreement / Receipt Preview Modal */}
      {selectedReceipt && (
        <Modal
          open={true}
          onClose={() => setSelectedReceipt(null)}
          title="Customer Device Purchase Agreement / Sale Deed"
          icon={FileText}
        >
          <div className="space-y-4">
            <div className="print-area p-5 bg-white text-black rounded-lg border font-sans text-xs space-y-3">
              <div className="border-b pb-2 text-center">
                <h3 className="text-base font-bold uppercase tracking-wider">Used Mobile Purchase Agreement</h3>
                <p className="text-[10px] text-gray-500">Legal Bill of Sale & Ownership Transfer Deed</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <p><strong>Deed No:</strong> {selectedReceipt.purchase_no}</p>
                <p className="text-right"><strong>Date:</strong> {selectedReceipt.date}</p>
                <p><strong>Customer (Seller):</strong> {selectedReceipt.customer_name}</p>
                <p className="text-right"><strong>Phone:</strong> {selectedReceipt.customer_phone}</p>
                <p className="col-span-2"><strong>ID Verification:</strong> {selectedReceipt.id_proof}</p>
              </div>

              <div className="border-t border-b py-2 space-y-1 text-[11px]">
                <p><strong>Device Sold:</strong> {selectedReceipt.device}</p>
                <p><strong>IMEI Number:</strong> <span className="font-mono font-bold">{selectedReceipt.imei1}</span></p>
                <p><strong>Physical Condition:</strong> {selectedReceipt.condition}</p>
                <p className="text-sm font-bold mt-1 text-green-700">
                  Amount Paid to Seller: {formatCurrency(selectedReceipt.price)}
                </p>
              </div>

              <p className="text-[10px] text-gray-600 leading-tight">
                <strong>Declaration:</strong> I, {selectedReceipt.customer_name}, solemnly declare that I am the sole, legitimate owner of the above device. I have received the agreed consideration in full. The device is free of any financing liens, theft claims, or police disputes.
              </p>

              <div className="pt-6 flex justify-between text-[11px]">
                <div className="text-center border-t border-black pt-1 w-36">
                  Customer Signature
                </div>
                <div className="text-center border-t border-black pt-1 w-36">
                  Store Representative
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedReceipt(null)} className="btn-secondary">
                Close
              </button>
              <button
                onClick={() => {
                  window.print();
                }}
                className="btn-primary"
              >
                <Printer size={16} />
                Print Agreement
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  TAB 4: SOLD ITEMS & SALES REGISTER (CUSTOMER & IMEI LOOKUP)
// ══════════════════════════════════════════════════════════════════════════════

function SoldItemsTab({ isAdmin, showToast }) {
  const [soldList, setSoldList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'month'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'imei' | 'product'

  // Modal State for Admin Edit / Revert / Delete
  const [revertItem, setRevertItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [editFormData, setEditFormData] = useState({
    brand: '',
    model: '',
    color: '',
    imei1: '',
    imei2: '',
    selling_price: '',
    notes: '',
  });

  const loadSoldItems = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      const q = search.trim() ? `%${search.trim()}%` : null;
      let imeiRows = [];
      let prodRows = [];

      if (typeFilter === 'all' || typeFilter === 'imei') {
        let sql = `
          SELECT 
            i.id, i.brand, i.model, i.ram, i.storage, i.color,
            i.imei1, i.imei2, i.purchase_rate, i.selling_price, i.status,
            i.source_type, i.condition, i.sold_date, i.sold_invoice_id, i.notes,
            i.created_at,
            si.invoice_no, si.invoice_date, si.customer_name, si.customer_phone,
            si.payment_mode, si.total_amount as invoice_total
          FROM imei_inventory i
          LEFT JOIN sales_invoices si ON i.sold_invoice_id = si.id
          WHERE i.status = 'sold'
            AND (si.is_cancelled IS NULL OR si.is_cancelled = 0)
        `;
        const params = [];

        if (dateFilter === 'today') {
          sql += ` AND (
            substr(COALESCE(NULLIF(i.sold_date, ''), ''), 1, 10) = date('now','localtime')
            OR substr(COALESCE(NULLIF(si.invoice_date, ''), ''), 1, 10) = date('now','localtime')
          )`;
        } else if (dateFilter === 'month') {
          sql += ` AND (
            substr(COALESCE(NULLIF(i.sold_date, ''), ''), 1, 7) = strftime('%Y-%m', 'now','localtime')
            OR substr(COALESCE(NULLIF(si.invoice_date, ''), ''), 1, 7) = strftime('%Y-%m', 'now','localtime')
          )`;
        }

        if (q) {
          sql += ` AND (
            i.brand LIKE ? OR i.model LIKE ? OR i.imei1 LIKE ? OR i.imei2 LIKE ? 
            OR i.color LIKE ? OR i.storage LIKE ?
            OR si.customer_name LIKE ? OR si.customer_phone LIKE ? OR si.invoice_no LIKE ?
          )`;
          params.push(q, q, q, q, q, q, q, q, q);
        }

        sql += ' ORDER BY COALESCE(NULLIF(i.sold_date, \'\'), si.invoice_date, i.created_at) DESC, i.id DESC LIMIT 150';
        const rows = await window.electronAPI.db.query(sql, params);
        imeiRows = (rows || []).map((r) => ({
          ...r,
          rowType: 'imei',
          rowKey: `imei-${r.id}`,
          displayDate: (r.sold_date || r.invoice_date || r.created_at || '').slice(0, 10),
          salePrice: Number(r.selling_price) || 0,
          costTotal: Number(r.purchase_rate) || 0,
        }));
      }

      if (typeFilter === 'all' || typeFilter === 'product') {
        let pSql = `
          SELECT
            ii.id as item_row_id, ii.invoice_id, ii.product_id, ii.item_name,
            ii.quantity, ii.unit_price, ii.total_price, ii.purchase_rate as item_cost,
            p.brand, p.category, p.barcode, p.purchase_rate as prod_cost,
            si.invoice_no, si.invoice_date, si.customer_name, si.customer_phone,
            si.payment_mode, si.created_at
          FROM invoice_items ii
          JOIN sales_invoices si ON ii.invoice_id = si.id
          LEFT JOIN products p ON ii.product_id = p.id
          WHERE ii.item_type = 'product'
            AND si.is_cancelled = 0
        `;
        const pParams = [];

        if (dateFilter === 'today') {
          pSql += ` AND substr(COALESCE(NULLIF(si.invoice_date, ''), si.created_at), 1, 10) = date('now','localtime')`;
        } else if (dateFilter === 'month') {
          pSql += ` AND substr(COALESCE(NULLIF(si.invoice_date, ''), si.created_at), 1, 7) = strftime('%Y-%m', 'now','localtime')`;
        }

        if (q) {
          pSql += ` AND (
            ii.item_name LIKE ? OR p.brand LIKE ? OR p.category LIKE ? OR p.barcode LIKE ?
            OR si.customer_name LIKE ? OR si.customer_phone LIKE ? OR si.invoice_no LIKE ?
          )`;
          pParams.push(q, q, q, q, q, q, q);
        }

        pSql += ' ORDER BY COALESCE(NULLIF(si.invoice_date, \'\'), si.created_at) DESC, ii.id DESC LIMIT 150';
        const pRows = await window.electronAPI.db.query(pSql, pParams);
        prodRows = (pRows || []).map((r) => {
          const qty = Number(r.quantity) || 1;
          const unitCost = Number(r.item_cost) || Number(r.prod_cost) || 0;
          return {
            ...r,
            rowType: 'product',
            rowKey: `prod-${r.item_row_id}`,
            displayDate: (r.invoice_date || r.created_at || '').slice(0, 10),
            salePrice: Number(r.total_price) || 0,
            costTotal: unitCost * qty,
          };
        });
      }

      const merged = [...imeiRows, ...prodRows]
        .sort((a, b) => {
          const da = a.displayDate || '';
          const db = b.displayDate || '';
          if (db !== da) return db.localeCompare(da);
          return (b.sold_invoice_id || b.invoice_id || b.id || 0) - (a.sold_invoice_id || a.invoice_id || a.id || 0);
        })
        .slice(0, 150);

      setSoldList(merged);
    } catch (err) {
      showToast('Error loading sold items: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, dateFilter, typeFilter, showToast]);

  useEffect(() => {
    loadSoldItems();
  }, [loadSoldItems]);

  // 1. Admin: Revert Sold Phone back to Available Stock
  const handleConfirmRevert = async () => {
    if (!isAdmin || !revertItem) return;
    try {
      await window.electronAPI.db.run(
        `UPDATE imei_inventory 
         SET status = 'available', sold_invoice_id = NULL, sold_date = NULL, updated_at = datetime('now','localtime') 
         WHERE id = ?`,
        [revertItem.id]
      );
      showToast(`${revertItem.brand} ${revertItem.model} returned to Available Stock!`, 'success');
      setRevertItem(null);
      loadSoldItems();
    } catch (err) {
      showToast('Revert failed: ' + err.message, 'error');
    }
  };

  // 2. Admin: Permanently Delete Sold Phone Record
  const handleConfirmDelete = async () => {
    if (!isAdmin || !deleteItem) return;
    try {
      await deleteImeiRecord(deleteItem.id);
      showToast('Sold handset record deleted permanently from system', 'success');
      setDeleteItem(null);
      loadSoldItems();
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  };

  // 3. Admin: Edit Sold Phone Details
  const openEditModal = (item) => {
    setEditingItem(item);
    setEditFormData({
      brand: item.brand || '',
      model: item.model || '',
      color: item.color || '',
      imei1: item.imei1 || '',
      imei2: item.imei2 || '',
      selling_price: item.selling_price || '',
      notes: item.notes || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!isAdmin || !editingItem) return;
    try {
      await window.electronAPI.db.run(
        `UPDATE imei_inventory 
         SET brand=?, model=?, color=?, imei1=?, imei2=?, selling_price=?, notes=?, updated_at=datetime('now','localtime') 
         WHERE id=?`,
        [
          editFormData.brand.trim(),
          editFormData.model.trim(),
          editFormData.color.trim(),
          editFormData.imei1.trim(),
          editFormData.imei2.trim() || null,
          Number(editFormData.selling_price) || 0,
          editFormData.notes.trim() || null,
          editingItem.id
        ]
      );
      showToast('Sold phone details updated successfully', 'success');
      setEditingItem(null);
      loadSoldItems();
    } catch (err) {
      showToast('Update failed: ' + err.message, 'error');
    }
  };

  // Stats calculation
  const totalCount = soldList.length;
  const smartphoneCount = soldList.filter((it) => it.rowType === 'imei').length;
  const productUnits = soldList.filter((it) => it.rowType === 'product').reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
  const totalRevenue = soldList.reduce((acc, item) => acc + (Number(item.salePrice) || 0), 0);
  const totalCost = soldList.reduce((acc, item) => acc + (Number(item.costTotal) || 0), 0);
  const totalProfit = Math.max(0, totalRevenue - totalCost);

  return (
    <div className="space-y-5">
      {/* Top Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-amber-600/20 text-amber-400">
            <ShoppingBag size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Sold Entries</p>
            <p className="text-xl font-bold text-shop-text">{totalCount}</p>
            <p className="text-[10px] text-shop-muted">Phones: {smartphoneCount} | Acc/Keypad Qty: {productUnits}</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-500/20 text-green-400">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Total Sales Value</p>
            <p className="text-xl font-bold text-green-400">{formatCurrency(totalRevenue)}</p>
          </div>
        </div>

        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-500/20 text-blue-400">
              <Smartphone size={22} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Total Gross Profit</p>
              <p className="text-xl font-bold text-blue-400">{formatCurrency(totalProfit)}</p>
            </div>
          </div>
        )}

        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-purple-500/20 text-purple-400">
            <User size={22} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Search Lookup</p>
            <p className="text-xs font-semibold text-shop-text">Customer, IMEI &amp; Item</p>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap flex-1 items-center gap-2">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Customer, Mobile, Product, Bill No, or IMEI..."
              className="input-field pl-9 text-sm w-full"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-shop-muted hover:text-shop-text"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex rounded-lg border border-shop-border bg-shop-card p-1 text-xs">
            <button
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                dateFilter === 'all' ? 'bg-primary-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                dateFilter === 'today' ? 'bg-primary-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDateFilter('month')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                dateFilter === 'month' ? 'bg-primary-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              This Month
            </button>
          </div>

          <div className="flex rounded-lg border border-shop-border bg-shop-card p-1 text-xs">
            <button
              onClick={() => setTypeFilter('all')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                typeFilter === 'all' ? 'bg-amber-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              All Items
            </button>
            <button
              onClick={() => setTypeFilter('imei')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                typeFilter === 'imei' ? 'bg-amber-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              Smartphones
            </button>
            <button
              onClick={() => setTypeFilter('product')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                typeFilter === 'product' ? 'bg-amber-600 text-white' : 'text-shop-muted hover:text-shop-text'
              }`}
            >
              Keypad &amp; Acc
            </button>
          </div>
        </div>

        <button onClick={loadSoldItems} className="btn-secondary text-xs flex items-center gap-1.5 self-end">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Sold Items Table */}
      <div className="card p-0 overflow-hidden border border-shop-border">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-shop-card border-b border-shop-border text-shop-muted uppercase font-semibold text-[11px]">
              <tr>
                <th className="px-4 py-3">Item / Device</th>
                <th className="px-4 py-3">IMEI / Barcode</th>
                <th className="px-4 py-3">Customer (खरीदार)</th>
                <th className="px-4 py-3">Bill / Date</th>
                <th className="px-4 py-3 text-right">Sold Price</th>
                {isAdmin && <th className="px-4 py-3 text-right">Profit</th>}
                <th className="px-4 py-3 text-center">Status</th>
                {isAdmin && <th className="px-4 py-3 text-right">Admin Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-shop-border">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-shop-muted">
                    Loading sold items...
                  </td>
                </tr>
              ) : soldList.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-shop-muted">
                    No sold items found matching criteria.
                  </td>
                </tr>
              ) : (
                soldList.map((item) => (
                  <tr key={item.rowKey} className="table-row-hover">
                    {/* Item / Device */}
                    <td className="px-4 py-3 font-medium text-shop-text">
                      <div className="font-semibold text-sm">
                        {item.rowType === 'imei'
                          ? `${item.brand} ${item.model}`
                          : `${item.item_name}`}
                      </div>
                      {item.rowType === 'imei' ? (
                        <div className="text-shop-muted text-[11px] flex items-center gap-1.5 mt-0.5">
                          <span className="bg-shop-border/70 px-1.5 py-0.2 rounded font-mono text-shop-text">
                            {item.ram && `${item.ram}/`}{item.storage || 'Standard'}
                          </span>
                          {item.color && <span>• {item.color}</span>}
                          <span className={`badge text-[10px] ${
                            item.source_type === 'second_hand'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-blue-500/20 text-blue-300'
                          }`}>
                            {item.source_type === 'second_hand' ? '2nd Hand' : 'Smartphone'}
                          </span>
                        </div>
                      ) : (
                        <div className="text-shop-muted text-[11px] flex items-center gap-1.5 mt-0.5">
                          <span className="bg-shop-border/70 px-1.5 py-0.2 rounded font-mono text-shop-text">
                            Qty: {item.quantity || 1}
                          </span>
                          {item.brand && <span>• {item.brand}</span>}
                          <span className={`badge text-[10px] ${
                            item.category === 'Keypad Phones'
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : 'bg-green-500/20 text-green-300'
                          }`}>
                            {item.category === 'Keypad Phones' ? 'Keypad Phone' : (item.category || 'Accessory')}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* IMEI / Barcode */}
                    <td className="px-4 py-3 font-mono">
                      {item.rowType === 'imei' ? (
                        <>
                          <div className="flex items-center gap-1 text-primary-300">
                            <span>{item.imei1}</span>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(item.imei1);
                                showToast('IMEI 1 copied');
                              }}
                              className="text-shop-muted hover:text-shop-text"
                              title="Copy IMEI 1"
                            >
                              <Copy size={11} />
                            </button>
                          </div>
                          {item.imei2 && (
                            <div className="text-[11px] text-shop-muted mt-0.5">
                              2: {item.imei2}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-shop-muted text-[11px]">{item.barcode || '—'}</span>
                      )}
                    </td>

                    {/* Buyer Details */}
                    <td className="px-4 py-3">
                      {item.customer_name ? (
                        <div>
                          <div className="font-semibold text-shop-text text-sm flex items-center gap-1">
                            <User size={13} className="text-primary-400" />
                            {item.customer_name}
                          </div>
                          {item.customer_phone && (
                            <div className="text-shop-muted font-mono text-[11px] flex items-center gap-1 mt-0.5">
                              <Phone size={11} />
                              {item.customer_phone}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-shop-muted italic">Walk-in Sale</span>
                      )}
                    </td>

                    {/* Bill Info */}
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-shop-text">
                        {item.invoice_no || 'Manual/Walk-in'}
                      </div>
                      <div className="text-[11px] text-shop-muted mt-0.5">
                        {item.displayDate || '—'}
                      </div>
                    </td>

                    {/* Selling Price */}
                    <td className="px-4 py-3 text-right font-semibold text-green-400">
                      {formatCurrency(item.salePrice)}
                    </td>

                    {/* Admin Profit */}
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <span className="font-mono font-semibold text-blue-400">
                          {formatCurrency(Math.max(0, (item.salePrice || 0) - (item.costTotal || 0)))}
                        </span>
                      </td>
                    )}

                    {/* Status Badge */}
                    <td className="px-4 py-3 text-center">
                      <span className="badge uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">
                        SOLD
                      </span>
                    </td>

                    {/* Admin Actions */}
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {item.rowType === 'imei' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setRevertItem(item)}
                              className="p-1 rounded text-shop-muted hover:text-green-400 hover:bg-white/5"
                              title="Return / Revert back to Available Stock"
                            >
                              <RotateCcw size={14} />
                            </button>
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1 rounded text-shop-muted hover:text-primary-400 hover:bg-white/5"
                              title="Edit Record"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => setDeleteItem(item)}
                              className="p-1 rounded text-shop-muted hover:text-red-400 hover:bg-white/5"
                              title="Delete Sold Phone Permanently"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-shop-muted" title="Delete bill in Reports to revert item stock">Bill Item</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Revert Sold Phone to Available Stock */}
      {revertItem && (
        <Modal
          open={!!revertItem}
          onClose={() => setRevertItem(null)}
          title="Return Device to Available Stock"
          icon={RotateCcw}
        >
          <div className="space-y-4">
            <p className="text-sm text-shop-text">
              क्या आप <strong>{revertItem.brand} {revertItem.model}</strong> (IMEI: <span className="font-mono text-primary-300">{revertItem.imei1}</span>) को दोबारा <strong className="text-green-400">Available Stock</strong> में जोड़ना चाहते हैं?
            </p>
            <p className="text-xs text-shop-muted">
              (यह फोन इन्वेंट्री में उपलब्ध हो जाएगा और इसका सोल्ड स्टेटस हट जाएगा।)
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-shop-border">
              <button onClick={() => setRevertItem(null)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                onClick={handleConfirmRevert}
                className="btn-primary bg-green-600 hover:bg-green-700 text-white font-semibold text-xs"
              >
                Confirm Return to Stock
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Confirm Delete Sold Phone Permanently */}
      {deleteItem && (
        <Modal
          open={!!deleteItem}
          onClose={() => setDeleteItem(null)}
          title="Delete Sold Handset Record"
          icon={AlertTriangle}
        >
          <div className="space-y-4">
            <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-lg text-red-200 text-xs">
              ⚠️ <strong>चेतावनी:</strong> यह फोन <strong>{deleteItem.customer_name || 'Customer'}</strong> को बेचा जा चुका है। 
              यदि आप इसे डिलीट करते हैं, तो यह हैंडसेट और इसका IMEI सिस्टम डेटाबेस से हमेशा के लिए हट जाएगा।
            </div>
            <p className="text-xs text-shop-muted">
              Device: <strong>{deleteItem.brand} {deleteItem.model}</strong> | IMEI: <span className="font-mono">{deleteItem.imei1}</span>
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-shop-border">
              <button onClick={() => setDeleteItem(null)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="btn-danger bg-red-600 hover:bg-red-700 text-white font-semibold text-xs px-4 py-2 rounded-lg"
              >
                Delete Forever
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Edit Sold Phone Details */}
      {editingItem && (
        <Modal
          open={!!editingItem}
          onClose={() => setEditingItem(null)}
          title="Edit Sold Handset Record"
          icon={Edit2}
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Brand</label>
                <input
                  type="text"
                  required
                  value={editFormData.brand}
                  onChange={(e) => setEditFormData({ ...editFormData, brand: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Model</label>
                <input
                  type="text"
                  required
                  value={editFormData.model}
                  onChange={(e) => setEditFormData({ ...editFormData, model: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Color</label>
                <input
                  type="text"
                  value={editFormData.color}
                  onChange={(e) => setEditFormData({ ...editFormData, color: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editFormData.selling_price}
                  onChange={(e) => setEditFormData({ ...editFormData, selling_price: e.target.value })}
                  className="input-field text-xs font-mono font-bold text-green-400"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">IMEI 1 (15 Digits)</label>
              <input
                type="text"
                required
                maxLength={15}
                value={editFormData.imei1}
                onChange={(e) => setEditFormData({ ...editFormData, imei1: e.target.value })}
                className="input-field text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">IMEI 2 (Optional)</label>
              <input
                type="text"
                maxLength={15}
                value={editFormData.imei2}
                onChange={(e) => setEditFormData({ ...editFormData, imei2: e.target.value })}
                className="input-field text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-shop-text block mb-1">Notes</label>
              <input
                type="text"
                value={editFormData.notes}
                onChange={(e) => setEditFormData({ ...editFormData, notes: e.target.value })}
                className="input-field text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
              <button type="button" onClick={() => setEditingItem(null)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs">
                Update Record
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  TAB 5: KEYPAD PHONES INVENTORY (BRAND DROPDOWN + MANUAL ENTRY)
// ══════════════════════════════════════════════════════════════════════════════

function KeypadPhonesTab({ isAdmin, showToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteKeypadId, setDeleteKeypadId] = useState(null);
  const [stats, setStats] = useState({ models: 0, units: 0, keypadValue: 0, totalValue: 0 });

  const [formData, setFormData] = useState({
    brandSelect: KEYPAD_BRANDS[0],
    customBrand: '',
    name: '',
    barcode: '',
    purchase_rate: '',
    selling_price: '',
    stock_qty: '1',
    min_stock_alert: '5',
    gst_percent: '18',
    hsn_code: '8517',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (!window.electronAPI?.db) {
        setItems([]);
        return;
      }
      let sql = "SELECT * FROM products WHERE category = 'Keypad Phones'";
      const params = [];
      if (search.trim()) {
        const q = `%${search.trim()}%`;
        sql += ' AND (name LIKE ? OR barcode LIKE ? OR brand LIKE ?)';
        params.push(q, q, q);
      }
      sql += ' ORDER BY id DESC';
      const rows = await window.electronAPI.db.query(sql, params);
      setItems(rows || []);

      // Load unfiltered summary stats (Keypad value + Total Shop Stock Value)
      const [keypadRes, prodRes, imeiRes] = await Promise.all([
        window.electronAPI.db.get(`
          SELECT
            COUNT(*) as models,
            COALESCE(SUM(COALESCE(stock_qty, 0)), 0) as units,
            COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as keypadValue
          FROM products
          WHERE category = 'Keypad Phones'
        `),
        window.electronAPI.db.get(`
          SELECT COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as prodValue
          FROM products
        `),
        window.electronAPI.db.get(`
          SELECT COALESCE(SUM(COALESCE(purchase_rate, 0)), 0) as imeiValue
          FROM imei_inventory
          WHERE status = 'available'
        `),
      ]);
      setStats({
        models: keypadRes?.models || 0,
        units: keypadRes?.units || 0,
        keypadValue: keypadRes?.keypadValue || 0,
        totalValue: (prodRes?.prodValue || 0) + (imeiRes?.imeiValue || 0),
      });
    } catch (err) {
      console.error(err);
      showToast('Failed to load keypad phones', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      brandSelect: KEYPAD_BRANDS[0],
      customBrand: '',
      name: '',
      barcode: generateAccessoryBarcode ? generateAccessoryBarcode('KEY') : '',
      purchase_rate: '',
      selling_price: '',
      stock_qty: '1',
      min_stock_alert: '5',
      gst_percent: '18',
      hsn_code: '8517',
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    const knownBrand = KEYPAD_BRANDS.find((b) => b !== 'Other' && b.toLowerCase() === (item.brand || '').toLowerCase());
    setFormData({
      brandSelect: knownBrand || 'Other',
      customBrand: knownBrand ? '' : (item.brand || ''),
      name: item.name || '',
      barcode: item.barcode || '',
      purchase_rate: item.purchase_rate?.toString() || '0',
      selling_price: item.selling_price?.toString() || '',
      stock_qty: item.stock_qty?.toString() || '0',
      min_stock_alert: item.min_stock_alert?.toString() || '5',
      gst_percent: item.gst_percent?.toString() || '18',
      hsn_code: item.hsn_code || '8517',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const finalBrand = formData.brandSelect === 'Other'
      ? formData.customBrand.trim()
      : formData.brandSelect;

    if (!finalBrand) {
      showToast('Please select or enter a brand name', 'error');
      return;
    }
    if (!formData.name.trim() || !formData.selling_price) {
      showToast('Model name and selling price are required', 'error');
      return;
    }

    try {
      if (editingItem) {
        await window.electronAPI.db.run(
          `UPDATE products SET
            name = ?, brand = ?, category = 'Keypad Phones', barcode = ?,
            purchase_rate = ?, selling_price = ?, stock_qty = ?,
            min_stock_alert = ?, gst_percent = ?, hsn_code = ?,
            updated_at = datetime('now','localtime')
          WHERE id = ?`,
          [
            formData.name.trim(),
            finalBrand,
            formData.barcode.trim() || null,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price),
            parseInt(formData.stock_qty, 10) || 0,
            parseInt(formData.min_stock_alert, 10) || 5,
            Number(formData.gst_percent) || 18,
            formData.hsn_code.trim() || '8517',
            editingItem.id,
          ]
        );
        showToast('Keypad phone updated successfully');
      } else {
        await window.electronAPI.db.run(
          `INSERT INTO products (
            name, brand, category, barcode,
            purchase_rate, selling_price, stock_qty, min_stock_alert,
            unit, gst_percent, hsn_code
          ) VALUES (?, ?, 'Keypad Phones', ?, ?, ?, ?, ?, 'PCS', ?, ?)`,
          [
            formData.name.trim(),
            finalBrand,
            formData.barcode.trim() || null,
            Number(formData.purchase_rate) || 0,
            Number(formData.selling_price),
            parseInt(formData.stock_qty, 10) || 0,
            parseInt(formData.min_stock_alert, 10) || 5,
            Number(formData.gst_percent) || 18,
            formData.hsn_code.trim() || '8517',
          ]
        );
        showToast('Keypad phone added to stock');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    }
  };

  const handleAdjustStock = async (item, delta) => {
    const newQty = Math.max(0, (item.stock_qty || 0) + delta);
    try {
      await window.electronAPI.db.run(
        `UPDATE products SET stock_qty = ?, updated_at = datetime('now','localtime') WHERE id = ?`,
        [newQty, item.id]
      );
      showToast(`Stock updated: ${item.brand ? `${item.brand} ` : ''}${item.name} (${newQty} units)`);
      loadData();
    } catch (err) {
      showToast('Stock update failed: ' + err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!isAdmin) {
      showToast('Only Admin has permission to delete keypad phones', 'error');
      return;
    }
    try {
      await window.electronAPI.db.run('UPDATE invoice_items SET product_id = NULL WHERE product_id = ?', [id]);
      await window.electronAPI.db.run('DELETE FROM products WHERE id = ?', [id]);
      showToast('Keypad phone deleted from stock');
      setDeleteKeypadId(null);
      loadData();
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Keypad Stock Summary Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-4`}>
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-primary-600/20 text-primary-400">
            <Phone size={20} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Keypad Models</p>
            <p className="text-xl font-bold text-shop-text">{stats.models}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-500/20 text-green-400">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="text-xs text-shop-muted">Total Units in Stock</p>
            <p className="text-xl font-bold text-green-400">{stats.units}</p>
          </div>
        </div>
        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-yellow-500/20 text-yellow-400">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Keypad Stock Value</p>
              <p className="text-xl font-bold text-yellow-400">
                {formatCurrency(stats.keypadValue)}
              </p>
            </div>
          </div>
        )}
        {isAdmin && (
          <div className="card flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-400">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted">Total Shop Stock Value</p>
              <p className="text-xl font-bold text-emerald-400">
                {formatCurrency(stats.totalValue)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
          <input
            type="text"
            placeholder="Search keypad phone by brand, model or barcode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 py-2 text-xs"
          />
        </div>

        <button onClick={openAddModal} className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5">
          <Plus size={15} />
          Add Keypad Phone
        </button>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted uppercase text-[11px]">
                <th className="py-3 px-4">Brand & Model</th>
                <th className="py-3 px-4">Barcode / Code</th>
                {isAdmin && <th className="py-3 px-4 text-right">Purchase (₹)</th>}
                <th className="py-3 px-4 text-right">Selling (₹)</th>
                <th className="py-3 px-4 text-center">Stock Qty</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shop-border/50">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-shop-muted">Loading keypad phones...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-shop-muted">
                    No keypad phones in stock yet. Click "Add Keypad Phone" to add!
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isLow = (item.stock_qty || 0) <= (item.min_stock_alert || 5);
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-shop-text">{item.brand} {item.name}</div>
                        <div className="text-[10px] text-shop-muted">HSN: {item.hsn_code || '8517'} | GST: {item.gst_percent || 18}%</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-shop-muted">{item.barcode || '—'}</td>
                      {isAdmin && <td className="py-3 px-4 text-right font-mono">{formatCurrency(item.purchase_rate)}</td>}
                      <td className="py-3 px-4 text-right font-mono font-bold text-green-400">{formatCurrency(item.selling_price)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleAdjustStock(item, -1)}
                            className="p-1 text-shop-muted hover:text-red-400"
                            title="Decrease Stock"
                          >
                            <MinusCircle size={15} />
                          </button>
                          <span className={`font-bold font-mono min-w-[24px] text-center ${isLow ? 'text-red-400' : 'text-shop-text'}`}>
                            {item.stock_qty || 0}
                          </span>
                          <button
                            onClick={() => handleAdjustStock(item, 1)}
                            className="p-1 text-shop-muted hover:text-green-400"
                            title="Increase Stock"
                          >
                            <PlusCircle size={15} />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAdmin && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1.5 rounded bg-shop-bg hover:bg-primary-600/20 text-shop-muted hover:text-primary-400"
                              title="Edit Keypad Phone"
                            >
                              <Edit2 size={14} />
                            </button>
                            {deleteKeypadId === item.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleDelete(item.id)}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() => setDeleteKeypadId(null)}
                                  className="px-2 py-1 rounded bg-shop-border text-shop-text text-[10px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeleteKeypadId(item.id)}
                                className="p-1.5 rounded bg-shop-bg hover:bg-red-600/20 text-shop-muted hover:text-red-400"
                                title="Delete Keypad Phone"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Keypad Phone Modal */}
      {modalOpen && (
        <Modal
          open={modalOpen}
          title={editingItem ? 'Edit Keypad Phone' : 'Add Keypad Phone to Stock'}
          onClose={() => setModalOpen(false)}
          icon={Phone}
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Brand *</label>
                <select
                  value={formData.brandSelect}
                  onChange={(e) => setFormData({ ...formData, brandSelect: e.target.value })}
                  className="input-field text-xs"
                >
                  {KEYPAD_BRANDS.map((b) => (
                    <option key={b} value={b}>{b === 'Other' ? 'Other (Manual Entry)' : b}</option>
                  ))}
                </select>
              </div>

              {formData.brandSelect === 'Other' ? (
                <div>
                  <label className="text-xs font-semibold text-amber-300 block mb-1">Enter Brand Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Gfive, Zen, Peace..."
                    value={formData.customBrand}
                    onChange={(e) => setFormData({ ...formData, customBrand: e.target.value })}
                    className="input-field text-xs"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Model Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nokia 105, Lava A1..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input-field text-xs"
                  />
                </div>
              )}

              {formData.brandSelect === 'Other' && (
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-shop-text block mb-1">Model Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Model name..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input-field text-xs"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Barcode / IMEI (Optional)</label>
                <input
                  type="text"
                  value={formData.barcode}
                  onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                  placeholder="Optional barcode or IMEI"
                  className="input-field text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Stock Quantity *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={formData.stock_qty}
                  onChange={(e) => setFormData({ ...formData, stock_qty: e.target.value })}
                  className="input-field text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Purchase Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={formData.purchase_rate}
                  onChange={(e) => setFormData({ ...formData, purchase_rate: e.target.value })}
                  placeholder="0"
                  className="input-field text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Selling Price (₹) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.selling_price}
                  onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })}
                  placeholder="e.g. 1299"
                  className="input-field text-xs font-mono font-bold text-green-400"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">GST %</label>
                <input
                  type="number"
                  min="0"
                  value={formData.gst_percent}
                  onChange={(e) => setFormData({ ...formData, gst_percent: e.target.value })}
                  className="input-field text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">HSN Code</label>
                <input
                  type="text"
                  value={formData.hsn_code}
                  onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                  className="input-field text-xs font-mono"
                />
              </div>
            </div>

            {isAdmin && (
              <div className="px-3 py-2 rounded-lg bg-shop-bg/70 border border-shop-border flex items-center justify-between text-xs">
                <span className="text-shop-muted">Stock Valuation (Qty × Purchase Price):</span>
                <span className="font-bold font-mono text-yellow-400">
                  {formatCurrency((Number(formData.stock_qty) || 0) * (Number(formData.purchase_rate) || 0))}
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs">
                {editingItem ? 'Update Keypad Phone' : 'Save Keypad Phone'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
