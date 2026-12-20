import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, Plus, Printer, Eye, Edit2, CheckCircle, X, ChevronDown,
  Smartphone, User, Phone, Hash, Calendar, Wrench, Package, DollarSign,
  FileText, AlertCircle, Clock, Truck, XCircle
} from 'lucide-react';

// ─── Constants ────────────────────────────────────────────────────────────────
const DEVICE_BRANDS = ['Samsung', 'Apple', 'Realme', 'Redmi', 'Poco', 'Oppo', 'Vivo', 'OnePlus', 'Nokia', 'Motorola', 'Others'];

const ACCESSORIES_LIST = ['Box', 'Charger', 'Earphones', 'Back Cover', 'Memory Card', 'SIM Card'];

const STATUS_CONFIG = {
  received:      { label: 'Received',      color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  diagnosing:    { label: 'Diagnosing',    color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
  repairing:     { label: 'Repairing',     color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  waiting_parts: { label: 'Waiting Parts', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
  ready:         { label: 'Ready',         color: 'bg-green-500/20 text-green-400 border-green-500/30' },
  delivered:     { label: 'Delivered',     color: 'bg-slate-500/20 text-slate-400 border-slate-500/30' },
  cancelled:     { label: 'Cancelled',     color: 'bg-red-900/40 text-red-300 border-red-900/50' },
};

const STATUS_TABS = ['all', 'received', 'diagnosing', 'repairing', 'waiting_parts', 'ready', 'delivered', 'cancelled'];

const EMPTY_FORM = {
  job_no: '',
  customer_phone: '',
  customer_name: '',
  customer_id: null,
  device_brand: 'Samsung',
  device_model: '',
  device_imei: '',
  device_color: '',
  problem_description: '',
  unlock_code: '',
  accessories: [],
  accessories_other: '',
  estimated_cost: '',
  advance_paid: '',
  technician_name: '',
  status: 'received',
};

const EMPTY_EDIT = {
  status: 'received',
  repair_notes: '',
  parts_used: '',
  parts_cost: '',
  labour_charge: '',
  final_paid: '',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function parseJobAccessories(job) {
  const raw = job?.accessories_received ?? job?.accessories ?? '[]';
  let list = [];
  let other = job?.accessories_other || '';
  try {
    const parsed = Array.isArray(raw) ? raw : JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) {
      list = parsed.filter((x) => !String(x).startsWith('Other: '));
      if (!other) {
        const otherEntry = parsed.find((x) => String(x).startsWith('Other: '));
        if (otherEntry) other = String(otherEntry).slice(7);
      }
    }
  } catch {}
  return { list, other };
}

function fmt(n) {
  const v = parseFloat(n) || 0;
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.received;
  return (
    <span className={`badge border ${cfg.color} text-xs font-medium px-2 py-0.5 rounded-full`}>
      {cfg.label}
    </span>
  );
}

// ─── Print Job Card (hidden, only visible during print) ───────────────────────
function PrintJobCard({ job, ref: _ }) {
  if (!job) return null;
  const { list: accessories, other: accessoriesOther } = parseJobAccessories(job);
  return (
    <div id="print-job-card" className="hidden print:block p-6 text-black font-sans text-sm max-w-sm mx-auto">
      {/* Shop Header */}
      <div className="text-center border-b-2 border-black pb-3 mb-3">
        <h1 className="text-xl font-bold uppercase tracking-wider">Mobile Shop</h1>
        <p className="text-xs">Repair & Retail | Ph: 9876543210</p>
        <p className="text-xs">123, Main Market, Your City - 110001</p>
      </div>
      <h2 className="text-center font-bold text-base uppercase mb-3">Job Card / Service Receipt</h2>
      <div className="grid grid-cols-2 gap-1 mb-3 text-xs">
        <div><span className="font-semibold">Job No:</span> {job.job_no}</div>
        <div><span className="font-semibold">Date:</span> {fmtDate(job.created_at)}</div>
        <div><span className="font-semibold">Customer:</span> {job.customer_name}</div>
        <div><span className="font-semibold">Phone:</span> {job.customer_phone}</div>
        <div><span className="font-semibold">Device:</span> {job.device_brand} {job.device_model}</div>
        <div><span className="font-semibold">Color:</span> {job.device_color || '—'}</div>
        {job.device_imei && <div className="col-span-2"><span className="font-semibold">IMEI:</span> {job.device_imei}</div>}
      </div>
      <div className="mb-3 text-xs">
        <p className="font-semibold mb-1">Problem Description:</p>
        <p className="border border-gray-400 rounded p-1 min-h-[40px]">{job.problem_description}</p>
      </div>
      <div className="mb-3 text-xs">
        <p className="font-semibold mb-1">Accessories Received:</p>
        <div className="grid grid-cols-3 gap-1">
          {ACCESSORIES_LIST.map(a => (
            <div key={a} className="flex items-center gap-1">
              <span className={`w-3 h-3 border border-gray-600 inline-flex items-center justify-center text-xs ${accessories.includes(a) ? 'bg-black text-white' : ''}`}>
                {accessories.includes(a) ? '✓' : ''}
              </span>
              <span>{a}</span>
            </div>
          ))}
        </div>
        {accessoriesOther && <p className="mt-1">Other: {accessoriesOther}</p>}
      </div>
      <div className="flex justify-between text-xs mb-3 border-t border-gray-400 pt-2">
        <span className="font-semibold">Estimated Cost:</span>
        <span className="font-bold">{fmt(job.estimated_cost)}</span>
      </div>
      {job.advance_paid > 0 && (
        <div className="flex justify-between text-xs mb-3">
          <span className="font-semibold">Advance Paid:</span>
          <span>{fmt(job.advance_paid)}</span>
        </div>
      )}
      {job.technician_name && (
        <div className="text-xs mb-3"><span className="font-semibold">Technician:</span> {job.technician_name}</div>
      )}
      <div className="border border-gray-400 rounded p-2 mb-3 text-xs bg-gray-100">
        <p className="font-semibold mb-1">Terms & Conditions:</p>
        <ul className="list-disc list-inside space-y-0.5 text-gray-700">
          <li>Device will be held for <strong>30 days</strong> after repair completion.</li>
          <li>We are not responsible for data loss during repair.</li>
          <li>Warranty void if opened by another technician.</li>
          <li>Advance paid is non-refundable if repair is cancelled after diagnosis.</li>
        </ul>
      </div>
      <div className="grid grid-cols-2 gap-6 mt-6 text-xs">
        <div className="border-t border-black pt-1 text-center">Customer Signature</div>
        <div className="border-t border-black pt-1 text-center">Technician Signature</div>
      </div>
    </div>
  );
}

// ─── New Repair Job Modal ─────────────────────────────────────────────────────
function NewRepairModal({ onClose, onSave }) {
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  // Auto-generate job number on mount
  useEffect(() => {
    (async () => {
      try {
        const count = await window.electronAPI.db.get(
          "SELECT COUNT(*) as cnt FROM repair_jobs WHERE strftime('%Y', created_at) = strftime('%Y', 'now')"
        );
        const year = new Date().getFullYear();
        const seq = String((count?.cnt || 0) + 1).padStart(4, '0');
        setForm(f => ({ ...f, job_no: `JOB-${year}-${seq}` }));
      } catch {
        const year = new Date().getFullYear();
        const rand = String(Math.floor(Math.random() * 9000) + 1000);
        setForm(f => ({ ...f, job_no: `JOB-${year}-${rand}` }));
      }
    })();
  }, []);

  const searchCustomer = async (phone) => {
    if (phone.length < 3) { setCustomerSuggestions([]); setShowSuggestions(false); return; }
    try {
      const results = await window.electronAPI.db.query(
        "SELECT id, name, phone FROM customers WHERE phone LIKE ? OR name LIKE ? LIMIT 8",
        [`%${phone}%`, `%${phone}%`]
      );
      setCustomerSuggestions(results || []);
      setShowSuggestions((results || []).length > 0);
    } catch { setCustomerSuggestions([]); }
  };

  const selectCustomer = (c) => {
    setForm(f => ({ ...f, customer_id: c.id, customer_name: c.name, customer_phone: c.phone }));
    setShowSuggestions(false);
  };

  const toggleAccessory = (acc) => {
    setForm(f => ({
      ...f,
      accessories: f.accessories.includes(acc)
        ? f.accessories.filter(a => a !== acc)
        : [...f.accessories, acc]
    }));
  };

  const validate = () => {
    const e = {};
    if (!form.customer_name.trim()) e.customer_name = 'Customer name is required';
    if (!form.customer_phone.trim()) e.customer_phone = 'Phone is required';
    if (!form.device_model.trim()) e.device_model = 'Device model is required';
    if (!form.problem_description.trim()) e.problem_description = 'Problem description is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      // Ensure customer exists
      let customerId = form.customer_id;
      if (!customerId) {
        const existing = await window.electronAPI.db.get(
          "SELECT id FROM customers WHERE phone = ?", [form.customer_phone]
        );
        if (existing) {
          customerId = existing.id;
        } else {
          const res = await window.electronAPI.db.run(
            "INSERT INTO customers (name, phone, created_at) VALUES (?, ?, datetime('now'))",
            [form.customer_name, form.customer_phone]
          );
          customerId = res.lastInsertRowid;
        }
      }
      const accessoriesPayload = form.accessories_other.trim()
        ? [...form.accessories, `Other: ${form.accessories_other.trim()}`]
        : form.accessories;
      await window.electronAPI.db.run(
        `INSERT INTO repair_jobs (
          job_no, customer_id, customer_name, customer_phone,
          device_brand, device_model, device_imei, device_color,
          problem_description, unlock_code, accessories_received,
          estimated_cost, advance_paid, technician_name, status, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'received',datetime('now','localtime'))`,
        [
          form.job_no, customerId, form.customer_name, form.customer_phone,
          form.device_brand, form.device_model, form.device_imei, form.device_color,
          form.problem_description, form.unlock_code,
          JSON.stringify(accessoriesPayload),
          parseFloat(form.estimated_cost) || 0,
          parseFloat(form.advance_paid) || 0,
          form.technician_name,
        ]
      );
      onSave();
    } catch (err) {
      alert('Error saving repair job: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-shop-card border border-shop-border rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-shop-border sticky top-0 bg-shop-card z-10">
          <div className="flex items-center gap-2">
            <Wrench size={20} className="text-primary-500" />
            <h2 className="text-lg font-bold text-shop-text">New Repair Job</h2>
            <span className="text-xs font-mono text-primary-400 bg-primary-500/10 px-2 py-0.5 rounded">
              {form.job_no}
            </span>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-shop-bg rounded-lg transition-colors">
            <X size={18} className="text-shop-muted" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Customer Section */}
          <section>
            <h3 className="text-sm font-semibold text-shop-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <User size={14} /> Customer
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <label className="block text-xs text-shop-muted mb-1">Phone *</label>
                <input
                  className={`input-field w-full ${errors.customer_phone ? 'border-red-500' : ''}`}
                  placeholder="Search by phone / name"
                  value={form.customer_phone}
                  onChange={e => {
                    setForm(f => ({ ...f, customer_phone: e.target.value, customer_id: null }));
                    searchCustomer(e.target.value);
                  }}
                />
                {errors.customer_phone && <p className="text-red-400 text-xs mt-0.5">{errors.customer_phone}</p>}
                {showSuggestions && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-shop-bg border border-shop-border rounded-lg shadow-xl z-20 max-h-40 overflow-y-auto">
                    {customerSuggestions.map(c => (
                      <button key={c.id} onClick={() => selectCustomer(c)}
                        className="w-full text-left px-3 py-2 hover:bg-shop-card text-sm transition-colors">
                        <span className="font-medium text-shop-text">{c.name}</span>
                        <span className="text-shop-muted ml-2 text-xs">{c.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Customer Name *</label>
                <input
                  className={`input-field w-full ${errors.customer_name ? 'border-red-500' : ''}`}
                  placeholder="Full name"
                  value={form.customer_name}
                  onChange={e => setForm(f => ({ ...f, customer_name: e.target.value }))}
                />
                {errors.customer_name && <p className="text-red-400 text-xs mt-0.5">{errors.customer_name}</p>}
              </div>
            </div>
          </section>

          {/* Device Section */}
          <section>
            <h3 className="text-sm font-semibold text-shop-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Smartphone size={14} /> Device Details
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-shop-muted mb-1">Brand</label>
                <select className="input-field w-full" value={form.device_brand}
                  onChange={e => setForm(f => ({ ...f, device_brand: e.target.value }))}>
                  {DEVICE_BRANDS.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Model *</label>
                <input className={`input-field w-full ${errors.device_model ? 'border-red-500' : ''}`}
                  placeholder="e.g. Galaxy A54, iPhone 15"
                  value={form.device_model}
                  onChange={e => setForm(f => ({ ...f, device_model: e.target.value }))} />
                {errors.device_model && <p className="text-red-400 text-xs mt-0.5">{errors.device_model}</p>}
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">IMEI (Optional)</label>
                <input className="input-field w-full" placeholder="15-digit IMEI"
                  value={form.device_imei}
                  onChange={e => setForm(f => ({ ...f, device_imei: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Color</label>
                <input className="input-field w-full" placeholder="e.g. Black, Blue"
                  value={form.device_color}
                  onChange={e => setForm(f => ({ ...f, device_color: e.target.value }))} />
              </div>
            </div>
          </section>

          {/* Problem */}
          <section>
            <h3 className="text-sm font-semibold text-shop-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <AlertCircle size={14} /> Problem Details
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-shop-muted mb-1">Problem Description *</label>
                <textarea
                  className={`input-field w-full resize-none h-24 ${errors.problem_description ? 'border-red-500' : ''}`}
                  placeholder="Describe the issue in detail..."
                  value={form.problem_description}
                  onChange={e => setForm(f => ({ ...f, problem_description: e.target.value }))}
                />
                {errors.problem_description && <p className="text-red-400 text-xs mt-0.5">{errors.problem_description}</p>}
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Unlock Code / Pattern (Optional)</label>
                <input type="password" className="input-field w-full" placeholder="PIN / Password / Pattern"
                  value={form.unlock_code}
                  onChange={e => setForm(f => ({ ...f, unlock_code: e.target.value }))} />
              </div>
            </div>
          </section>

          {/* Accessories */}
          <section>
            <h3 className="text-sm font-semibold text-shop-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Package size={14} /> Accessories Received
            </h3>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {ACCESSORIES_LIST.map(acc => (
                <label key={acc} className="flex items-center gap-2 cursor-pointer group">
                  <input type="checkbox"
                    checked={form.accessories.includes(acc)}
                    onChange={() => toggleAccessory(acc)}
                    className="w-4 h-4 rounded border-shop-border text-primary-500 cursor-pointer" />
                  <span className="text-sm text-shop-text group-hover:text-primary-400 transition-colors">{acc}</span>
                </label>
              ))}
            </div>
            <input className="input-field w-full text-sm" placeholder="Other accessories..."
              value={form.accessories_other}
              onChange={e => setForm(f => ({ ...f, accessories_other: e.target.value }))} />
          </section>

          {/* Financials + Technician */}
          <section>
            <h3 className="text-sm font-semibold text-shop-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <DollarSign size={14} /> Charges & Technician
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-shop-muted mb-1">Estimated Cost (₹)</label>
                <input type="number" min="0" className="input-field w-full" placeholder="0.00"
                  value={form.estimated_cost}
                  onChange={e => setForm(f => ({ ...f, estimated_cost: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Advance Paid (₹)</label>
                <input type="number" min="0" className="input-field w-full" placeholder="0.00"
                  value={form.advance_paid}
                  onChange={e => setForm(f => ({ ...f, advance_paid: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs text-shop-muted mb-1">Technician</label>
                <input className="input-field w-full" placeholder="Technician name"
                  value={form.technician_name}
                  onChange={e => setForm(f => ({ ...f, technician_name: e.target.value }))} />
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-5 border-t border-shop-border sticky bottom-0 bg-shop-card">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
            {saving ? <span className="animate-spin w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> : <Plus size={16} />}
            {saving ? 'Saving...' : 'Create Repair Job'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── View/Edit Repair Job Modal ───────────────────────────────────────────────
function ViewEditModal({ job: initialJob, onClose, onUpdate }) {
  const [job, setJob] = useState(initialJob);
  const [editMode, setEditMode] = useState(false);
  const [spareProducts, setSpareProducts] = useState([]);
  const [selectedSparePartId, setSelectedSparePartId] = useState('');
  const [spareQty, setSpareQty] = useState(1);
  const [editForm, setEditForm] = useState({
    status: initialJob.status,
    repair_notes: initialJob.repair_notes || '',
    parts_used: initialJob.parts_used || '',
    parts_cost: initialJob.parts_cost || '',
    labour_charge: initialJob.labour_charge || '',
    final_paid: initialJob.final_paid ?? initialJob.final_amount_paid ?? '',
    technician_name: initialJob.technician_name || '',
    estimated_cost: initialJob.estimated_cost || '',
  });
  const [saving, setSaving] = useState(false);

  // Load available spare parts and accessories from products table
  useEffect(() => {
    async function loadSpares() {
      if (!window.electronAPI?.db) return;
      try {
        const rows = await window.electronAPI.db.query(
          "SELECT id, name, category, selling_price, stock_qty FROM products WHERE stock_qty > 0 ORDER BY name ASC"
        );
        setSpareProducts(rows || []);
      } catch (e) {}
    }
    loadSpares();
  }, []);

  const handleApplySparePart = async () => {
    if (!selectedSparePartId || !window.electronAPI?.db) return;
    const part = spareProducts.find((p) => p.id === Number(selectedSparePartId));
    if (!part) return;

    if (part.stock_qty < 1) {
      alert(`Out of stock for ${part.name}`);
      return;
    }

    try {
      // 1. Deduct stock from products inventory
      await window.electronAPI.db.run(
        "UPDATE products SET stock_qty = MAX(0, COALESCE(stock_qty, 0) - 1), updated_at = datetime('now','localtime') WHERE id = ?",
        [part.id]
      );

      // 2. Append to parts used text
      const newPartEntry = `${part.name} (₹${part.selling_price})`;
      const updatedPartsUsed = editForm.parts_used
        ? `${editForm.parts_used}\n• ${newPartEntry}`
        : `• ${newPartEntry}`;

      // 3. Increment parts cost
      const currentCost = parseFloat(editForm.parts_cost) || 0;
      const updatedCost = currentCost + (parseFloat(part.selling_price) || 0);

      setEditForm((prev) => ({
        ...prev,
        parts_used: updatedPartsUsed,
        parts_cost: updatedCost.toString(),
      }));

      // 4. Update local spare list to show decremented stock
      setSpareProducts((prev) =>
        prev.map((p) => (p.id === part.id ? { ...p, stock_qty: p.stock_qty - 1 } : p))
      );

      alert(`Deducted 1 unit of "${part.name}" from stock and added ₹${part.selling_price} to parts cost.`);
      setSelectedSparePartId('');
    } catch (err) {
      alert('Error deducting spare part: ' + err.message);
    }
  };

  const { list: accessories, other: accessoriesOther } = parseJobAccessories(job);

  const totalCharge = (parseFloat(editForm.parts_cost) || 0) + (parseFloat(editForm.labour_charge) || 0);

  const handleSave = async () => {
    setSaving(true);
    try {
      const isDelivered = editForm.status === 'delivered';
      await window.electronAPI.db.run(
        `UPDATE repair_jobs SET
          status=?, repair_notes=?, parts_used=?, parts_cost=?, labour_charge=?,
          final_paid=?, technician_name=?, estimated_cost=?,
          total_charge=?, updated_at=datetime('now','localtime')
          ${isDelivered ? ", delivered_date=datetime('now','localtime')" : ''}
        WHERE id=?`,
        [
          editForm.status, editForm.repair_notes, editForm.parts_used,
          parseFloat(editForm.parts_cost) || 0, parseFloat(editForm.labour_charge) || 0,
          parseFloat(editForm.final_paid) || 0,
          editForm.technician_name, parseFloat(editForm.estimated_cost) || 0,
          totalCharge, job.id
        ]
      );
      onUpdate();
      setEditMode(false);
      // Refresh job data
      const updated = await window.electronAPI.db.get("SELECT * FROM repair_jobs WHERE id=?", [job.id]);
      setJob(updated);
    } catch (err) {
      alert('Error updating job: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const markDelivered = async () => {
    if (!window.confirm('Mark this job as Delivered?')) return;
    setEditForm(f => ({ ...f, status: 'delivered' }));
    setSaving(true);
    try {
      await window.electronAPI.db.run(
        "UPDATE repair_jobs SET status='delivered', delivered_date=datetime('now'), updated_at=datetime('now') WHERE id=?",
        [job.id]
      );
      onUpdate();
      const updated = await window.electronAPI.db.get("SELECT * FROM repair_jobs WHERE id=?", [job.id]);
      setJob(updated);
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const printCard = () => {
    window.print();
  };

  return (
    <>
      {/* Hidden print card */}
      <div id="print-job-card" className="hidden print:block print-area p-6 text-black font-sans text-sm max-w-sm mx-auto">
        <div className="text-center border-b-2 border-black pb-3 mb-3">
          <h1 className="text-xl font-bold uppercase tracking-wider">Mobile Shop</h1>
          <p className="text-xs">Repair & Retail | Ph: 9876543210</p>
        </div>
        <h2 className="text-center font-bold text-base uppercase mb-3">Job Card</h2>
        <div className="grid grid-cols-2 gap-1 mb-3 text-xs">
          <div><strong>Job No:</strong> {job.job_no}</div>
          <div><strong>Date:</strong> {fmtDate(job.created_at)}</div>
          <div><strong>Customer:</strong> {job.customer_name}</div>
          <div><strong>Phone:</strong> {job.customer_phone}</div>
          <div><strong>Device:</strong> {job.device_brand} {job.device_model}</div>
          <div><strong>Color:</strong> {job.device_color || '—'}</div>
          {job.device_imei && <div className="col-span-2"><strong>IMEI:</strong> {job.device_imei}</div>}
        </div>
        <div className="mb-3 text-xs">
          <p className="font-semibold">Problem:</p>
          <p className="border p-1">{job.problem_description}</p>
        </div>
        <div className="mb-3 text-xs">
          <p className="font-semibold mb-1">Accessories:</p>
          <div className="grid grid-cols-3 gap-1">
            {ACCESSORIES_LIST.map(a => (
              <div key={a} className="flex items-center gap-1 text-xs">
                <span className={`w-3 h-3 border inline-flex items-center justify-center ${accessories.includes(a) ? 'bg-black text-white' : ''}`}>{accessories.includes(a) ? '✓' : ''}</span>
                <span>{a}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-between text-xs border-t pt-2 mb-3">
          <strong>Estimated Cost:</strong><span>{fmt(job.estimated_cost)}</span>
        </div>
        <div className="border p-2 mb-3 text-xs bg-gray-100">
          <p className="font-semibold">Terms:</p>
          <ul className="list-disc list-inside"><li>Device held for 30 days after repair.</li><li>Not responsible for data loss.</li></ul>
        </div>
        <div className="grid grid-cols-2 gap-6 mt-6 text-xs">
          <div className="border-t border-black pt-1 text-center">Customer Sign</div>
          <div className="border-t border-black pt-1 text-center">Technician Sign</div>
        </div>
      </div>

      {/* Modal */}
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 print:hidden">
        <div className="bg-shop-card border border-shop-border rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-shop-border sticky top-0 bg-shop-card z-10">
            <div className="flex items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold text-shop-text font-mono">{job.job_no}</span>
                  <StatusBadge status={job.status} />
                </div>
                <p className="text-xs text-shop-muted">{fmtDate(job.created_at)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={printCard} className="btn-secondary flex items-center gap-1.5 text-sm py-1.5 px-3">
                <Printer size={14} /> Print
              </button>
              {!editMode && job.status !== 'delivered' && (
                <button onClick={markDelivered} className="btn-success flex items-center gap-1.5 text-sm py-1.5 px-3">
                  <CheckCircle size={14} /> Mark Delivered
                </button>
              )}
              {!editMode && (
                <button onClick={() => setEditMode(true)} className="btn-primary flex items-center gap-1.5 text-sm py-1.5 px-3">
                  <Edit2 size={14} /> Edit
                </button>
              )}
              <button onClick={onClose} className="p-2 hover:bg-shop-bg rounded-lg transition-colors">
                <X size={18} className="text-shop-muted" />
              </button>
            </div>
          </div>

          <div className="p-5 space-y-5">
            {/* Status Update */}
            {editMode && (
              <div className="bg-primary-500/10 border border-primary-500/30 rounded-xl p-4">
                <label className="block text-sm font-semibold text-primary-400 mb-2">Status Update</label>
                <select className="input-field w-full text-base font-medium"
                  value={editForm.status}
                  onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}>
                  {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Customer & Device Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="card p-4">
                <p className="text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Customer</p>
                <p className="font-semibold text-shop-text">{job.customer_name}</p>
                <p className="text-sm text-shop-muted flex items-center gap-1 mt-1"><Phone size={12} />{job.customer_phone}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Device</p>
                <p className="font-semibold text-shop-text">{job.device_brand} {job.device_model}</p>
                {job.device_imei && <p className="text-xs text-shop-muted font-mono mt-0.5">IMEI: {job.device_imei}</p>}
                {job.device_color && <p className="text-xs text-shop-muted mt-0.5">Color: {job.device_color}</p>}
              </div>
            </div>

            {/* Problem */}
            <div className="card p-4">
              <p className="text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Problem Description</p>
              <p className="text-shop-text text-sm">{job.problem_description}</p>
            </div>

            {/* Accessories */}
            <div className="card p-4">
              <p className="text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Accessories Received</p>
              <div className="flex flex-wrap gap-2">
                {ACCESSORIES_LIST.map(a => (
                  <span key={a} className={`text-xs px-2 py-0.5 rounded-full border ${accessories.includes(a) ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-shop-bg text-shop-muted border-shop-border'}`}>
                    {accessories.includes(a) ? '✓ ' : ''}{a}
                  </span>
                ))}
              </div>
              {accessoriesOther && <p className="text-xs text-shop-muted mt-2">Other: {accessoriesOther}</p>}
            </div>

            {/* Repair Notes */}
            <div>
              <label className="block text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Repair Notes / Diagnosis</label>
              {editMode ? (
                <textarea className="input-field w-full h-24 resize-none" placeholder="Diagnosis notes..."
                  value={editForm.repair_notes}
                  onChange={e => setEditForm(f => ({ ...f, repair_notes: e.target.value }))} />
              ) : (
                <div className="card p-3 text-sm text-shop-text min-h-[60px]">
                  {job.repair_notes || <span className="text-shop-muted italic">No notes yet</span>}
                </div>
              )}
            </div>

            {/* Spare Part Inventory Deductor */}
            {editMode && (
              <div className="card p-3.5 bg-shop-bg border border-shop-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-primary-400 flex items-center gap-1.5">
                    <Package size={14} /> Deduct Spare Part from Inventory
                  </span>
                  <span className="text-[10px] text-shop-muted">Auto-deducts stock & adds to parts cost</span>
                </div>
                <div className="flex gap-2">
                  <select
                    value={selectedSparePartId}
                    onChange={(e) => setSelectedSparePartId(e.target.value)}
                    className="input-field text-xs flex-1"
                  >
                    <option value="">-- Choose Spare Part / Accessory --</option>
                    {spareProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (In Stock: {p.stock_qty}) — ₹{p.selling_price}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplySparePart}
                    disabled={!selectedSparePartId}
                    className="btn-primary py-1 px-3 text-xs bg-primary-600 hover:bg-primary-700"
                  >
                    Deduct Part
                  </button>
                </div>
              </div>
            )}

            {/* Parts Used */}
            <div>
              <label className="block text-xs text-shop-muted uppercase tracking-wider mb-2 font-semibold">Parts Used</label>
              {editMode ? (
                <textarea className="input-field w-full h-20 resize-none" placeholder="List parts used..."
                  value={editForm.parts_used}
                  onChange={e => setEditForm(f => ({ ...f, parts_used: e.target.value }))} />
              ) : (
                <div className="card p-3 text-sm text-shop-text min-h-[48px]">
                  {job.parts_used || <span className="text-shop-muted italic">No parts listed</span>}
                </div>
              )}
            </div>

            {/* Charges */}
            <div className="card p-4">
              <p className="text-xs text-shop-muted uppercase tracking-wider mb-3 font-semibold">Charges</p>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-xs text-shop-muted mb-1">Estimated Cost (₹)</label>
                  {editMode
                    ? <input type="number" min="0" className="input-field w-full"
                        value={editForm.estimated_cost}
                        onChange={e => setEditForm(f => ({ ...f, estimated_cost: e.target.value }))} />
                    : <p className="text-shop-text font-mono">{fmt(job.estimated_cost)}</p>}
                </div>
                <div>
                  <label className="block text-xs text-shop-muted mb-1">Advance Paid (₹)</label>
                  <p className="text-shop-text font-mono">{fmt(job.advance_paid)}</p>
                </div>
                <div>
                  <label className="block text-xs text-shop-muted mb-1">Parts Cost (₹)</label>
                  {editMode
                    ? <input type="number" min="0" className="input-field w-full"
                        value={editForm.parts_cost}
                        onChange={e => setEditForm(f => ({ ...f, parts_cost: e.target.value }))} />
                    : <p className="text-shop-text font-mono">{fmt(job.parts_cost)}</p>}
                </div>
                <div>
                  <label className="block text-xs text-shop-muted mb-1">Labour Charge (₹)</label>
                  {editMode
                    ? <input type="number" min="0" className="input-field w-full"
                        value={editForm.labour_charge}
                        onChange={e => setEditForm(f => ({ ...f, labour_charge: e.target.value }))} />
                    : <p className="text-shop-text font-mono">{fmt(job.labour_charge)}</p>}
                </div>
              </div>
              <div className="border-t border-shop-border pt-3 flex justify-between items-center">
                <span className="font-semibold text-shop-text">Total Charge</span>
                <span className="text-xl font-bold text-primary-400 font-mono">
                  {editMode ? fmt(totalCharge) : fmt(job.total_charge || 0)}
                </span>
              </div>
              <div className="mt-3">
                <label className="block text-xs text-shop-muted mb-1">Final Amount Paid (₹)</label>
                {editMode
                  ? <input type="number" min="0" className="input-field w-full"
                      value={editForm.final_paid}
                      onChange={e => setEditForm(f => ({ ...f, final_paid: e.target.value }))} />
                  : <p className="text-shop-text font-mono font-semibold">{fmt(job.final_paid)}</p>}
              </div>
            </div>

            {/* Technician + Dates */}
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-shop-muted mb-1">Technician</p>
                {editMode
                  ? <input className="input-field w-full" value={editForm.technician_name}
                      onChange={e => setEditForm(f => ({ ...f, technician_name: e.target.value }))} />
                  : <p className="text-shop-text">{job.technician_name || '—'}</p>}
              </div>
              <div>
                <p className="text-xs text-shop-muted mb-1">Received</p>
                <p className="text-shop-text">{fmtDate(job.created_at)}</p>
              </div>
              <div>
                <p className="text-xs text-shop-muted mb-1">Delivered</p>
                <p className="text-shop-text">{fmtDate(job.delivered_date)}</p>
              </div>
            </div>
          </div>

          {/* Footer */}
          {editMode && (
            <div className="flex gap-3 p-5 border-t border-shop-border sticky bottom-0 bg-shop-card">
              <button onClick={() => setEditMode(false)} className="btn-secondary flex-1">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
                {saving ? <span className="animate-spin w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> : null}
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function RepairsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [viewJob, setViewJob] = useState(null);
  const searchRef = useRef(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      let query = `SELECT * FROM repair_jobs WHERE 1=1`;
      const params = [];
      if (statusFilter !== 'all') { query += ` AND status=?`; params.push(statusFilter); }
      if (search.trim()) {
        query += ` AND (job_no LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR device_model LIKE ? OR device_brand LIKE ?)`;
        const s = `%${search.trim()}%`;
        params.push(s, s, s, s, s);
      }
      query += ` ORDER BY created_at DESC`;
      const rows = await window.electronAPI.db.query(query, params);
      setJobs(rows || []);
    } catch (err) {
      console.error('Error loading repair jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  // F5 shortcut
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'F5') { e.preventDefault(); setShowNewModal(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const statusCounts = jobs.reduce((acc, j) => {
    acc[j.status] = (acc[j.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full">
      {/* Top Bar */}
      <div className="flex items-center gap-3 p-4 border-b border-shop-border bg-shop-card">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
          <input
            ref={searchRef}
            className="input-field w-full pl-9 pr-3 py-2 text-sm"
            placeholder="Search job no, customer, device…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-shop-muted">New Job</span>
          <kbd className="kbd">F5</kbd>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="btn-primary flex items-center gap-2 whitespace-nowrap"
        >
          <Plus size={16} />
          New Repair Job
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex gap-1 px-4 py-2 border-b border-shop-border bg-shop-card overflow-x-auto">
        {STATUS_TABS.map(s => {
          const cfg = STATUS_CONFIG[s];
          const count = s === 'all' ? jobs.length : (statusCounts[s] || 0);
          return (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all
                ${statusFilter === s
                  ? 'bg-primary-500 text-white shadow-sm'
                  : 'text-shop-muted hover:text-shop-text hover:bg-shop-bg'}`}
            >
              {s === 'all' ? 'All' : cfg.label}
              {count > 0 && (
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold
                  ${statusFilter === s ? 'bg-white/20 text-white' : 'bg-shop-bg text-shop-muted'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-48 gap-3 text-shop-muted">
            <span className="animate-spin w-5 h-5 border-2 border-shop-border border-t-primary-500 rounded-full" />
            Loading repair jobs…
          </div>
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 gap-3 text-shop-muted">
            <Wrench size={36} className="opacity-30" />
            <p className="text-sm">No repair jobs found</p>
            <button onClick={() => setShowNewModal(true)} className="btn-primary text-sm py-1.5 px-4 flex items-center gap-1.5">
              <Plus size={14} /> Create First Job
            </button>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-shop-border bg-shop-bg/50">
                  {['Job No', 'Date', 'Customer', 'Phone', 'Device', 'Problem', 'Status', 'Est. Cost', 'Actions'].map(h => (
                    <th key={h} className="text-left text-xs font-semibold text-shop-muted uppercase tracking-wider px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {jobs.map((job, i) => (
                  <tr key={job.id}
                    className={`border-b border-shop-border/50 hover:bg-shop-bg/40 transition-colors cursor-pointer
                      ${i % 2 === 0 ? '' : 'bg-shop-bg/20'}`}
                    onClick={() => setViewJob(job)}>
                    <td className="px-4 py-3 font-mono text-xs text-primary-400 font-semibold">{job.job_no}</td>
                    <td className="px-4 py-3 text-shop-muted text-xs whitespace-nowrap">{fmtDate(job.created_at)}</td>
                    <td className="px-4 py-3 text-shop-text font-medium max-w-[120px] truncate">{job.customer_name}</td>
                    <td className="px-4 py-3 text-shop-muted font-mono text-xs">{job.customer_phone}</td>
                    <td className="px-4 py-3 text-shop-text max-w-[120px] truncate">{job.device_brand} {job.device_model}</td>
                    <td className="px-4 py-3 text-shop-muted max-w-[160px]">
                      <span className="line-clamp-1 text-xs">{job.problem_description}</span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                    <td className="px-4 py-3 font-mono text-shop-text text-right">{fmt(job.estimated_cost)}</td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setViewJob(job)}
                          className="btn-secondary p-1.5 rounded-lg" title="View / Edit">
                          <Eye size={14} />
                        </button>
                        <button
                          onClick={() => { setViewJob(job); setTimeout(() => window.print(), 100); }}
                          className="btn-secondary p-1.5 rounded-lg" title="Print Job Card">
                          <Printer size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      {showNewModal && (
        <NewRepairModal
          onClose={() => setShowNewModal(false)}
          onSave={() => { setShowNewModal(false); loadJobs(); }}
        />
      )}
      {viewJob && (
        <ViewEditModal
          job={viewJob}
          onClose={() => setViewJob(null)}
          onUpdate={() => { loadJobs(); }}
        />
      )}
    </div>
  );
}
