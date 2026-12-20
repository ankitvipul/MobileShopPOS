import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart2, TrendingUp, Package, Wrench, Users,
  Download, Printer, RefreshCw, AlertTriangle,
  ShoppingCart, IndianRupee, Calendar, ChevronDown,
  Lock, Loader2, FileText, ArrowUpRight, ArrowDownRight,
  Smartphone, Clock, CheckCircle, XCircle, PauseCircle, Trash2, X, FolderOpen
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getLocalDateString } from '../utils/formatters';

// ─── Helpers ────────────────────────────────────────────────────────────────

const fmtCurrency = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n || 0);

const fmtDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const fmtPct = (n) => `${(n || 0).toFixed(1)}%`;

function getDateRange(preset) {
  const now = new Date();
  const today = getLocalDateString(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - d.getDay());
    return { from: getLocalDateString(d), to: today };
  }
  if (preset === 'month') {
    return { from: today.slice(0, 7) + '-01', to: today };
  }
  return null; // custom
}

function downloadCSV(filename, rows, headers) {
  const escape = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Shared sub-components ───────────────────────────────────────────────────

const Spinner = () => (
  <div className="flex flex-col items-center justify-center py-20 text-shop-muted gap-3">
    <Loader2 size={32} className="animate-spin text-primary-400" />
    <p className="text-sm">Loading…</p>
  </div>
);

const EmptyState = ({ icon: Icon, message }) => (
  <div className="flex flex-col items-center justify-center py-16 text-shop-muted gap-3">
    <Icon size={36} className="opacity-25" />
    <p className="text-sm">{message}</p>
  </div>
);

const SummaryCard = ({ label, value, icon: Icon, color = 'primary', sub }) => {
  const colorMap = {
    primary: { bg: 'bg-primary-500/10', text: 'text-primary-400' },
    green: { bg: 'bg-green-500/10', text: 'text-green-400' },
    yellow: { bg: 'bg-yellow-500/10', text: 'text-yellow-400' },
    red: { bg: 'bg-red-500/10', text: 'text-red-400' },
    purple: { bg: 'bg-purple-500/10', text: 'text-purple-400' },
  };
  const c = colorMap[color] || colorMap.primary;
  return (
    <div className="card flex items-center gap-4">
      <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${c.bg}`}>
        <Icon size={22} className={c.text} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-shop-muted">{label}</p>
        <p className="mt-0.5 text-xl font-bold text-shop-text truncate">{value}</p>
        {sub && <p className="text-xs text-shop-muted mt-0.5">{sub}</p>}
      </div>
    </div>
  );
};

const AccessDenied = ({ message = 'You do not have permission to view this report.' }) => (
  <div className="flex flex-col items-center justify-center py-20 gap-4">
    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
      <Lock size={28} className="text-red-400" />
    </div>
    <p className="text-sm font-medium text-shop-text">Access Denied</p>
    <p className="text-xs text-shop-muted max-w-xs text-center">{message}</p>
  </div>
);

const DateRangeFilter = ({ preset, setPreset, from, setFrom, to, setTo, onApply }) => (
  <div className="flex flex-wrap items-center gap-2">
    {['today', 'week', 'month', 'custom'].map((p) => (
      <button
        key={p}
        onClick={() => setPreset(p)}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
          preset === p
            ? 'bg-primary-600 border-primary-500 text-white'
            : 'bg-shop-card border-shop-border text-shop-muted hover:text-shop-text'
        }`}
      >
        {p === 'today' ? 'Today' : p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : 'Custom'}
      </button>
    ))}
    {preset === 'custom' && (
      <>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="input-field text-xs py-1.5"
        />
        <span className="text-shop-muted text-xs">to</span>
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="input-field text-xs py-1.5"
        />
        <button onClick={onApply} className="btn-primary text-xs py-1.5">Apply</button>
      </>
    )}
  </div>
);

// ─── TAB 1: Sales Report ─────────────────────────────────────────────────────

function SalesReport({ hasPermission }) {
  const [preset, setPreset] = useState('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [reprintData, setReprintData] = useState(null);
  const [reprintModalOpen, setReprintModalOpen] = useState(false);
  const [reprintLayout, setReprintLayout] = useState('thermal');
  const printRef = useRef(null);

  const getRange = useCallback(() => {
    if (preset !== 'custom') return getDateRange(preset);
    return { from, to };
  }, [preset, from, to]);

  const load = useCallback(async () => {
    const range = getRange();
    if (!range?.from || !range?.to) return;
    setLoading(true);
    try {
      const [summary, byMode, sales] = await Promise.all([
        window.electronAPI.db.get(
          `SELECT
            COUNT(*) as total_sales,
            COALESCE(SUM(total_amount),0) as total_revenue,
            COALESCE(AVG(total_amount),0) as avg_bill,
            COALESCE(SUM(CASE WHEN items_count IS NOT NULL THEN items_count ELSE 0 END),0) as total_items
           FROM (
             SELECT i.id, i.total_amount,
               (SELECT SUM(quantity) FROM invoice_items ii WHERE ii.invoice_id = i.id) as items_count
             FROM sales_invoices i
             WHERE i.is_cancelled = 0 AND i.invoice_date BETWEEN ? AND ?
           )`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT payment_mode, COUNT(*) as count, COALESCE(SUM(total_amount),0) as amount
           FROM sales_invoices
           WHERE is_cancelled = 0 AND invoice_date BETWEEN ? AND ?
           GROUP BY payment_mode`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT i.id, i.customer_id, i.balance_due, i.invoice_date as created_at, i.invoice_no, i.customer_name as customer,
                  (SELECT SUM(quantity) FROM invoice_items ii WHERE ii.invoice_id = i.id) as items,
                  i.total_amount as grand_total, i.payment_mode
           FROM sales_invoices i
           WHERE i.is_cancelled = 0 AND i.invoice_date BETWEEN ? AND ?
           ORDER BY i.id DESC`, [range.from, range.to]
        ),
      ]);
      setData({ summary, byMode: byMode || [], sales: sales || [] });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [getRange]);

  useEffect(() => { if (preset !== 'custom') load(); }, [preset, load]);

  const handleExport = () => {
    if (!data?.sales?.length) return;
    const rows = data.sales.map((r) => ({
      Date: fmtDate(r.created_at),
      'Invoice No': r.invoice_no,
      Customer: r.customer || 'Walk-in',
      Items: r.items || 0,
      Total: r.grand_total,
      'Payment Mode': r.payment_mode || '—',
    }));
    downloadCSV('sales_report.csv', rows, ['Date', 'Invoice No', 'Customer', 'Items', 'Total', 'Payment Mode']);
  };

  const handlePrint = () => window.print();

  const handleReprintInvoice = async (inv) => {
    try {
      const fullInv = await window.electronAPI.db.get(
        'SELECT * FROM sales_invoices WHERE id = ?',
        [inv.id]
      );
      if (!fullInv) return;
      const items = await window.electronAPI.db.query(
        'SELECT * FROM invoice_items WHERE invoice_id = ?',
        [inv.id]
      );
      let store = { shop_name: 'Mobile Shop' };
      if (window.electronAPI?.settings?.getStore) {
        const s = await window.electronAPI.settings.getStore();
        if (s) store = s;
      }
      setReprintData({
        ...fullInv,
        items: items || [],
        store,
      });
      setReprintModalOpen(true);
    } catch (err) {
      alert('Error loading invoice: ' + err.message);
    }
  };

  const handleDeleteInvoice = async (inv) => {
    if (!window.confirm(`क्या आप वाकई इनवॉइस #${inv.invoice_no} डिलीट करना चाहते हैं? इससे बेचा गया फोन/सामान वापस स्टॉक में रीस्टोर हो जाएगा।`)) {
      return;
    }
    try {
      // 1. Revert sold IMEIs
      await window.electronAPI.db.run(
        `UPDATE imei_inventory SET status = 'available', sold_invoice_id = NULL, sold_date = NULL, updated_at = datetime('now','localtime') WHERE sold_invoice_id = ?`,
        [inv.id]
      );
      // 2. Revert accessory stock
      const items = await window.electronAPI.db.query(
        `SELECT product_id, quantity FROM invoice_items WHERE invoice_id = ? AND item_type = 'product' AND product_id IS NOT NULL`,
        [inv.id]
      );
      if (items && items.length > 0) {
        for (const it of items) {
          await window.electronAPI.db.run(
            `UPDATE products SET stock_qty = COALESCE(stock_qty, 0) + ?, updated_at = datetime('now','localtime') WHERE id = ?`,
            [it.quantity, it.product_id]
          );
        }
      }
      // 3. Delete payments
      await window.electronAPI.db.run(`DELETE FROM payments WHERE invoice_id = ?`, [inv.id]);
      // 4. Delete invoice_items and sales_invoices
      await window.electronAPI.db.run(`DELETE FROM invoice_items WHERE invoice_id = ?`, [inv.id]);
      await window.electronAPI.db.run(`DELETE FROM sales_invoices WHERE id = ?`, [inv.id]);

      load();
    } catch (err) {
      alert('Error deleting invoice: ' + err.message);
    }
  };

  const modeColors = {
    cash: 'text-green-400', upi: 'text-blue-400', card: 'text-purple-400', finance: 'text-amber-400', split: 'text-cyan-400', credit: 'text-yellow-400',
  };

  return (
    <div className="flex flex-col gap-5" ref={printRef}>
      {/* Filters + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter
          preset={preset} setPreset={setPreset}
          from={from} setFrom={setFrom}
          to={to} setTo={setTo}
          onApply={load}
        />
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={handleExport} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Download size={13} /> Export CSV
          </button>
          <button onClick={handlePrint} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Printer size={13} /> Print
          </button>
          <button
            onClick={() => window.electronAPI?.invoice?.openPdfFolder?.()}
            className="btn-secondary flex items-center gap-1.5 text-xs"
            title="सभी सेव किए गए बिल PDF फोल्डर खोलें"
          >
            <FolderOpen size={13} /> PDF Folder
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : !data ? (
        <EmptyState icon={ShoppingCart} message="Select a date range to view sales report." />
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <SummaryCard label="Total Sales" value={data.summary?.total_sales || 0}
              icon={ShoppingCart} color="primary" />
            <SummaryCard label="Total Revenue" value={fmtCurrency(data.summary?.total_revenue)}
              icon={IndianRupee} color="green" />
            <SummaryCard label="Avg Bill Value" value={fmtCurrency(data.summary?.avg_bill)}
              icon={BarChart2} color="yellow" />
            <SummaryCard label="Items Sold" value={data.summary?.total_items || 0}
              icon={Package} color="purple" />
          </div>

          {/* Payment mode breakdown */}
          {data.byMode.length > 0 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-shop-text mb-4">Sales by Payment Mode</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {['cash', 'upi', 'card', 'finance', 'split', 'credit'].map((mode) => {
                  const row = data.byMode.find((r) => r.payment_mode?.toLowerCase() === mode);
                  return (
                    <div key={mode} className="rounded-xl border border-shop-border bg-shop-bg/40 p-4">
                      <p className={`text-xs font-semibold uppercase tracking-wide ${modeColors[mode] || 'text-shop-muted'}`}>
                        {mode}
                      </p>
                      <p className="mt-1 text-lg font-bold text-shop-text">
                        {fmtCurrency(row?.amount || 0)}
                      </p>
                      <p className="text-xs text-shop-muted">{row?.count || 0} bills</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sales table */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4">
              Sales ({data.sales.length} invoices)
            </h3>
            {data.sales.length === 0 ? (
              <EmptyState icon={FileText} message="No sales found for this period." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Date', 'Invoice No', 'Customer', 'Items', 'Total', 'Payment Mode', 'Action'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4 last:text-right">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.sales.map((r) => (
                      <tr key={r.invoice_no} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 text-shop-muted">{fmtDate(r.created_at)}</td>
                        <td className="py-2.5 pr-4 font-mono text-primary-400">{r.invoice_no}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{r.customer || 'Walk-in'}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{r.items || 0}</td>
                        <td className="py-2.5 pr-4 font-semibold text-shop-text">{fmtCurrency(r.grand_total)}</td>
                        <td className="py-2.5 pr-4">
                          <span className="badge capitalize">{r.payment_mode || '—'}</span>
                        </td>
                        <td className="py-2.5 text-right flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReprintInvoice(r)}
                            className="p-1 text-shop-muted hover:text-primary-400 hover:bg-primary-500/10 rounded transition-colors"
                            title="बिल रीप्रिंट करें (Re-print Invoice)"
                          >
                            <Printer size={14} />
                          </button>
                          {hasPermission('delete_invoice') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(r)}
                              className="p-1 text-shop-muted hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                              title="बिल डिलीट करें (Delete Bill & Restore Stock)"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ─── REPRINT INVOICE MODAL ─── */}
      {reprintModalOpen && reprintData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
          <div className="relative flex max-h-[95vh] flex-col rounded-xl border border-shop-border bg-shop-card shadow-2xl w-full max-w-4xl text-shop-text">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-shop-border p-4">
              <div>
                <h3 className="font-bold text-lg">Re-print Invoice {reprintData.invoice_no}</h3>
                <p className="text-xs text-shop-muted">Preview and re-print historical invoice</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setReprintLayout('thermal')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    reprintLayout === 'thermal' ? 'bg-primary-600 text-white' : 'bg-shop-bg text-shop-muted hover:text-shop-text'
                  }`}
                >
                  Thermal Receipt
                </button>
                <button
                  onClick={() => setReprintLayout('a4')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    reprintLayout === 'a4' ? 'bg-primary-600 text-white' : 'bg-shop-bg text-shop-muted hover:text-shop-text'
                  }`}
                >
                  A4 Tax Invoice
                </button>
                <button
                  onClick={() => setReprintModalOpen(false)}
                  className="p-1 text-shop-muted hover:text-shop-text rounded ml-2"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="overflow-y-auto p-5 flex-1 bg-neutral-900 flex justify-center">
              {reprintLayout === 'thermal' ? (
                <div className="print-area w-[340px] bg-white text-black p-4 font-mono text-[11px] shadow-2xl space-y-2 border">
                  <div className="text-center space-y-0.5 border-b pb-2 border-black/40">
                    <h2 className="text-sm font-black uppercase">{reprintData.store?.shop_name || 'Mobile Shop'}</h2>
                    {reprintData.store?.shop_address && (
                      <p className="text-[10px] text-gray-700">{reprintData.store.shop_address}</p>
                    )}
                    {reprintData.store?.shop_phone && (
                      <p className="text-[10px]">Ph: {reprintData.store.shop_phone}</p>
                    )}
                    <p className="text-[10px] font-bold mt-1 uppercase border-t border-dashed pt-1">RETAIL INVOICE (DUPLICATE COPY)</p>
                  </div>
                  <div className="text-[10px] space-y-0.5 border-b border-dashed pb-1 border-black/40">
                    <div className="flex justify-between">
                      <span>Inv: <strong>{reprintData.invoice_no}</strong></span>
                      <span>Date: {reprintData.invoice_date}</span>
                    </div>
                    <p>Cust: <strong>{reprintData.customer_name}</strong></p>
                    {reprintData.customer_phone && <p>Ph: {reprintData.customer_phone}</p>}
                  </div>
                  <div className="space-y-1 border-b border-dashed pb-1.5 border-black/40 text-[10px]">
                    {reprintData.items.map((it, i) => (
                      <div key={i} className="flex justify-between font-bold">
                        <span>{it.item_name} {it.imei_no ? `(IMEI: ${it.imei_no})` : ''}</span>
                        <span>₹{Number(it.total_price || 0).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-[10px] space-y-0.5 border-b border-dashed pb-1 border-black/40">
                    <div className="flex justify-between text-xs font-black pt-1 border-t border-black">
                      <span>NET AMOUNT:</span>
                      <span>₹{Number(reprintData.total_amount || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[10px] font-bold text-gray-800 pt-0.5">
                      <span>AMOUNT RECEIVED:</span>
                      <span>₹{Number(reprintData.paid_amount || 0).toLocaleString('en-IN')}</span>
                    </div>
                    {Number(reprintData.balance_due || 0) > 0 && (
                      <div className="flex justify-between text-[11px] font-bold pt-0.5 text-black border-t border-dotted border-black/40">
                        <span>BALANCE DUE:</span>
                        <span>₹{Number(reprintData.balance_due || 0).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                  </div>
                  <p className="text-[9px] text-center text-gray-600 pt-1">*** Duplicate Bill Copy ***</p>
                </div>
              ) : (
                <div className="print-area w-full max-w-[760px] bg-white text-black p-6 font-sans text-xs shadow-2xl space-y-3 border">
                  <div className="flex justify-between items-start border-b-2 border-black pb-2">
                    <div>
                      <h1 className="text-lg font-black uppercase text-gray-900">{reprintData.store?.shop_name || 'Mobile Shop'}</h1>
                      <p className="text-xs text-gray-600">{reprintData.store?.shop_address}</p>
                      <p className="text-xs text-gray-700">Phone: {reprintData.store?.shop_phone}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold uppercase bg-black text-white px-2 py-0.5 inline-block mb-1">TAX INVOICE</span>
                      <p className="text-sm font-bold font-mono">Invoice: {reprintData.invoice_no}</p>
                      <p className="text-xs text-gray-600">Date: {reprintData.invoice_date}</p>
                    </div>
                  </div>
                  <div className="border border-gray-300 p-2 rounded bg-gray-50 text-xs">
                    <p className="text-[10px] font-bold text-gray-500 uppercase">Billed To:</p>
                    <p className="font-bold text-gray-900">{reprintData.customer_name} {reprintData.customer_phone ? `(${reprintData.customer_phone})` : ''}</p>
                  </div>
                  <table className="w-full text-left border-collapse border border-gray-300 text-[11px]">
                    <thead className="bg-gray-100 font-bold uppercase">
                      <tr className="border-b border-gray-300">
                        <th className="p-2 border-r border-gray-300">#</th>
                        <th className="p-2 border-r border-gray-300">Item</th>
                        <th className="p-2 border-r border-gray-300 text-center">Qty</th>
                        <th className="p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-300">
                      {reprintData.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2 border-r border-gray-300">{idx + 1}</td>
                          <td className="p-2 border-r border-gray-300 font-bold">{it.item_name} {it.imei_no ? `(IMEI: ${it.imei_no})` : ''}</td>
                          <td className="p-2 border-r border-gray-300 text-center">{it.quantity}</td>
                          <td className="p-2 text-right font-bold">₹{Number(it.total_price || 0).toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex justify-end pt-2">
                    <div className="w-64 space-y-1 text-xs border border-gray-300 p-2.5 rounded bg-gray-50">
                      <div className="flex justify-between font-bold text-sm">
                        <span>Grand Total:</span>
                        <span>₹{Number(reprintData.total_amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-xs pt-1 border-t border-gray-200">
                        <span>Amount Received:</span>
                        <span className="font-bold">₹{Number(reprintData.paid_amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                      {Number(reprintData.balance_due || 0) > 0 && (
                        <div className="flex justify-between text-xs pt-1 font-bold text-red-600 border-t border-gray-200">
                          <span>Balance Due:</span>
                          <span>₹{Number(reprintData.balance_due || 0).toLocaleString('en-IN')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-shop-border p-4 bg-shop-card">
              <button
                onClick={() => setReprintModalOpen(false)}
                className="btn-secondary text-xs"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                <Printer size={15} />
                Print Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TAB 2: Profit & Loss ────────────────────────────────────────────────────

function ProfitLossReport({ hasPermission }) {
  const [preset, setPreset] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  if (!hasPermission('view_profit')) {
    return <AccessDenied message="Profit & Loss report is restricted to administrators only." />;
  }

  const getRange = () => {
    if (preset !== 'custom') return getDateRange(preset);
    return { from, to };
  };

  const load = async () => {
    const range = getRange();
    if (!range?.from || !range?.to) return;
    setLoading(true);
    try {
      const [invoiceRows, productProfits] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT i.id, i.invoice_no, i.invoice_date as created_at, i.total_amount as revenue,
                  COALESCE(
                    (SELECT SUM(ii.quantity * COALESCE(NULLIF(ii.purchase_rate, 0), im.purchase_rate, p.purchase_rate, 0))
                     FROM invoice_items ii
                     LEFT JOIN imei_inventory im ON ii.imei_id = im.id
                     LEFT JOIN products p ON ii.product_id = p.id
                     WHERE ii.invoice_id = i.id), 0
                  ) as cost
           FROM sales_invoices i
           WHERE i.is_cancelled = 0 AND i.invoice_date BETWEEN ? AND ?
           ORDER BY i.id DESC`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT ii.item_name as name, COALESCE(im.brand, p.brand, 'Device') as brand,
                  SUM(ii.quantity) as qty_sold,
                  SUM(ii.total_price) as revenue,
                  SUM(ii.quantity * COALESCE(NULLIF(ii.purchase_rate, 0), im.purchase_rate, p.purchase_rate, 0)) as cost
           FROM invoice_items ii
           LEFT JOIN imei_inventory im ON ii.imei_id = im.id
           LEFT JOIN products p ON ii.product_id = p.id
           JOIN sales_invoices i ON ii.invoice_id = i.id
           WHERE i.is_cancelled = 0 AND i.invoice_date BETWEEN ? AND ?
           GROUP BY ii.item_name
           ORDER BY (SUM(ii.total_price) - SUM(ii.quantity * COALESCE(NULLIF(ii.purchase_rate, 0), im.purchase_rate, p.purchase_rate, 0))) DESC
           LIMIT 50`, [range.from, range.to]
        ),
      ]);

      const rows = (invoiceRows || []).map((r) => ({
        ...r,
        profit: r.revenue - r.cost,
        margin: r.revenue > 0 ? ((r.revenue - r.cost) / r.revenue) * 100 : 0,
      }));
      const totRevenue = rows.reduce((s, r) => s + r.revenue, 0);
      const totCost = rows.reduce((s, r) => s + r.cost, 0);
      const totProfit = totRevenue - totCost;
      const avgMargin = totRevenue > 0 ? (totProfit / totRevenue) * 100 : 0;

      const products = (productProfits || []).map((p) => ({
        ...p,
        profit: p.revenue - p.cost,
        margin: p.revenue > 0 ? ((p.revenue - p.cost) / p.revenue) * 100 : 0,
      }));

      setData({ rows, summary: { totRevenue, totCost, totProfit, avgMargin }, products });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (preset !== 'custom') load(); }, [preset]);

  const handleExport = () => {
    if (!data?.rows?.length) return;
    const rows = data.rows.map((r) => ({
      Date: fmtDate(r.created_at),
      'Invoice No': r.invoice_no,
      Revenue: r.revenue,
      Cost: r.cost,
      Profit: r.profit,
      'Margin %': r.margin.toFixed(1),
    }));
    downloadCSV('profit_loss.csv', rows, ['Date', 'Invoice No', 'Revenue', 'Cost', 'Profit', 'Margin %']);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter preset={preset} setPreset={setPreset}
          from={from} setFrom={setFrom} to={to} setTo={setTo} onApply={load} />
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={handleExport} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Download size={13} /> Export CSV
          </button>
          <button onClick={() => window.print()} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : !data ? (
        <EmptyState icon={TrendingUp} message="Select a date range to view Profit & Loss." />
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <SummaryCard label="Gross Revenue" value={fmtCurrency(data.summary.totRevenue)} icon={IndianRupee} color="green" />
            <SummaryCard label="Total Cost" value={fmtCurrency(data.summary.totCost)} icon={ArrowDownRight} color="red" />
            <SummaryCard label="Gross Profit" value={fmtCurrency(data.summary.totProfit)}
              icon={ArrowUpRight} color={data.summary.totProfit >= 0 ? 'green' : 'red'} />
            <SummaryCard label="Avg Margin %" value={fmtPct(data.summary.avgMargin)} icon={BarChart2} color="primary" />
          </div>

          {/* Invoice-level P&L */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4">Invoice-wise Profit ({data.rows.length})</h3>
            {data.rows.length === 0 ? (
              <EmptyState icon={FileText} message="No invoices found for this period." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Date', 'Invoice No', 'Revenue', 'Cost', 'Profit', 'Margin %'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 text-shop-muted">{fmtDate(r.created_at)}</td>
                        <td className="py-2.5 pr-4 font-mono text-primary-400">{r.invoice_no}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{fmtCurrency(r.revenue)}</td>
                        <td className="py-2.5 pr-4 text-red-400">{fmtCurrency(r.cost)}</td>
                        <td className={`py-2.5 pr-4 font-semibold ${r.profit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {fmtCurrency(r.profit)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className={`font-medium ${r.margin >= 20 ? 'text-green-400' : r.margin >= 10 ? 'text-yellow-400' : 'text-red-400'}`}>
                            {fmtPct(r.margin)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Product-wise breakdown */}
          {data.products.length > 0 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-shop-text mb-4">Product-wise Profit Breakdown</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Product', 'Brand', 'Qty Sold', 'Revenue', 'Cost', 'Profit', 'Margin %'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.products.map((p, i) => (
                      <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{p.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{p.brand || '—'}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{p.qty_sold}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{fmtCurrency(p.revenue)}</td>
                        <td className="py-2.5 pr-4 text-red-400">{fmtCurrency(p.cost)}</td>
                        <td className={`py-2.5 pr-4 font-semibold ${p.profit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {fmtCurrency(p.profit)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className={`font-medium ${p.margin >= 20 ? 'text-green-400' : p.margin >= 10 ? 'text-yellow-400' : 'text-red-400'}`}>
                            {fmtPct(p.margin)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── TAB 3: Stock Report ─────────────────────────────────────────────────────

function StockReport() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [preset, setPreset] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async () => {
    const range = preset !== 'custom' ? getDateRange(preset) : { from, to };
    if (!range?.from || !range?.to) return;
    setLoading(true);
    try {
      const [inventoryVal, lowStock, imeiStats, stockMovement] = await Promise.all([
        window.electronAPI.db.get(
          `SELECT
            COALESCE(SUM(COALESCE(p.stock_qty, 0) * COALESCE(p.purchase_rate, 0)), 0) as product_value,
            COUNT(p.id) as product_count
           FROM products p`
        ),
        window.electronAPI.db.query(
          `SELECT id, name, brand, category, stock_qty, min_stock_alert, selling_price
           FROM products
           WHERE stock_qty <= min_stock_alert AND min_stock_alert > 0
           ORDER BY (min_stock_alert - stock_qty) DESC`
        ),
        window.electronAPI.db.get(
          `SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status='available' THEN 1 ELSE 0 END) as available,
            SUM(CASE WHEN status='sold' THEN 1 ELSE 0 END) as sold,
            COALESCE(SUM(CASE WHEN status='available' THEN purchase_rate ELSE 0 END), 0) as available_value
           FROM imei_inventory`
        ),
        window.electronAPI.db.query(
          `SELECT ii.item_name as name, COALESCE(p.brand, 'Item') as brand,
                  SUM(ii.quantity) as qty_sold
           FROM invoice_items ii
           LEFT JOIN products p ON ii.product_id = p.id
           JOIN sales_invoices i ON ii.invoice_id = i.id
           WHERE i.is_cancelled = 0 AND i.invoice_date BETWEEN ? AND ?
           GROUP BY ii.item_name
           ORDER BY qty_sold DESC
           LIMIT 20`, [range.from, range.to]
        ),
      ]);
      setData({
        inventoryVal: inventoryVal || {},
        lowStock: lowStock || [],
        imeiStats: imeiStats || {},
        stockMovement: stockMovement || [],
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [preset, from, to]);

  useEffect(() => { if (preset !== 'custom') load(); }, [preset, load]);

  const handleExport = () => {
    if (!data?.lowStock?.length) return;
    const rows = data.lowStock.map((p) => ({
      Name: p.name, Brand: p.brand, Category: p.category,
      'Stock Qty': p.stock_qty, 'Min Alert': p.min_stock_alert,
      'Selling Price': p.selling_price,
    }));
    downloadCSV('low_stock.csv', rows, ['Name', 'Brand', 'Category', 'Stock Qty', 'Min Alert', 'Selling Price']);
  };

  const totalInventoryValue = (data?.inventoryVal?.product_value || 0) + (data?.imeiStats?.available_value || 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter preset={preset} setPreset={setPreset}
          from={from} setFrom={setFrom} to={to} setTo={setTo} onApply={load} />
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={handleExport} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Download size={13} /> Export Low Stock
          </button>
          <button onClick={() => window.print()} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : !data ? (
        <EmptyState icon={Package} message="Loading stock data…" />
      ) : (
        <>
          {/* Inventory value cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <SummaryCard label="Total Inventory Value" value={fmtCurrency(totalInventoryValue)} icon={IndianRupee} color="green" />
            <SummaryCard label="Products in Stock" value={data.inventoryVal.product_count || 0} icon={Package} color="primary" />
            <SummaryCard label="IMEI Units Available" value={data.imeiStats.available || 0} icon={Smartphone} color="yellow" />
            <SummaryCard label="Low Stock Items" value={data.lowStock.length} icon={AlertTriangle} color="red" />
          </div>

          {/* IMEI stats */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4">IMEI Inventory Summary</h3>
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: 'Total IMEI Units', value: data.imeiStats.total || 0, color: 'text-primary-400' },
                { label: 'Available', value: data.imeiStats.available || 0, color: 'text-green-400' },
                { label: 'Sold', value: data.imeiStats.sold || 0, color: 'text-shop-muted' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-xl border border-shop-border bg-shop-bg/40 p-4 text-center">
                  <p className={`text-2xl font-bold ${color}`}>{value}</p>
                  <p className="text-xs text-shop-muted mt-1">{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Low stock alerts */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4 flex items-center gap-2">
              <AlertTriangle size={15} className="text-red-400" />
              Low Stock Alerts ({data.lowStock.length})
            </h3>
            {data.lowStock.length === 0 ? (
              <EmptyState icon={Package} message="All stock levels are healthy." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Product', 'Brand', 'Category', 'Stock Qty', 'Min Alert', 'Deficit'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.lowStock.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{p.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{p.brand || '—'}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{p.category || '—'}</td>
                        <td className="py-2.5 pr-4 font-bold text-red-400">{p.stock_qty}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{p.min_stock_alert}</td>
                        <td className="py-2.5 pr-4 font-semibold text-orange-400">
                          {Math.max(0, p.min_stock_alert - p.stock_qty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Stock movement */}
          {data.stockMovement.length > 0 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-shop-text mb-4">Top Sold Products (Period)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Product', 'Brand', 'Qty Sold'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.stockMovement.map((p, i) => (
                      <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{p.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{p.brand || '—'}</td>
                        <td className="py-2.5 pr-4 text-primary-400 font-bold">{p.qty_sold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── TAB 4: Repair Jobs Report ───────────────────────────────────────────────

function RepairReport() {
  const [preset, setPreset] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    const range = preset !== 'custom' ? getDateRange(preset) : { from, to };
    if (!range?.from || !range?.to) return;
    setLoading(true);
    try {
      const [summary, byStatus, jobs] = await Promise.all([
        window.electronAPI.db.get(
          `SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status='delivered' THEN 1 ELSE 0 END) as completed,
            SUM(CASE WHEN status IN ('received','diagnosing','repairing','waiting_parts','ready') THEN 1 ELSE 0 END) as pending,
            SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) as cancelled,
            COALESCE(SUM(total_charge), 0) as revenue,
            AVG(
              CASE WHEN status='delivered' AND delivered_date IS NOT NULL
              THEN (julianday(delivered_date) - julianday(created_at))
              ELSE NULL END
            ) as avg_days
           FROM repair_jobs
           WHERE DATE(created_at) BETWEEN ? AND ?`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT status, COUNT(*) as count
           FROM repair_jobs
           WHERE DATE(created_at) BETWEEN ? AND ?
           GROUP BY status`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT r.job_no, r.customer_name as customer, (r.device_brand || ' ' || r.device_model) as device_name,
                  r.problem_description as issue,
                  r.status, r.total_charge as repair_cost, r.created_at, r.delivered_date as delivered_at
           FROM repair_jobs r
           WHERE DATE(r.created_at) BETWEEN ? AND ?
           ORDER BY r.id DESC`, [range.from, range.to]
        ),
      ]);
      setData({ summary: summary || {}, byStatus: byStatus || [], jobs: jobs || [] });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [preset, from, to]);

  useEffect(() => { if (preset !== 'custom') load(); }, [preset, load]);

  const handleExport = () => {
    if (!data?.jobs?.length) return;
    const rows = data.jobs.map((r) => ({
      'Job No': r.job_no, Customer: r.customer || '—', Device: r.device_name,
      Issue: r.issue, Status: r.status, Cost: r.repair_cost,
      Created: fmtDate(r.created_at), Delivered: fmtDate(r.delivered_at),
    }));
    downloadCSV('repair_report.csv', rows,
      ['Job No', 'Customer', 'Device', 'Issue', 'Status', 'Cost', 'Created', 'Delivered']);
  };

  const statusIcons = {
    received: <Clock size={13} className="text-blue-400" />,
    diagnosed: <FileText size={13} className="text-purple-400" />,
    repairing: <Wrench size={13} className="text-yellow-400" />,
    repaired: <CheckCircle size={13} className="text-teal-400" />,
    delivered: <CheckCircle size={13} className="text-green-400" />,
    cancelled: <XCircle size={13} className="text-red-400" />,
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter preset={preset} setPreset={setPreset}
          from={from} setFrom={setFrom} to={to} setTo={setTo} onApply={load} />
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={handleExport} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Download size={13} /> Export CSV
          </button>
          <button onClick={() => window.print()} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : !data ? (
        <EmptyState icon={Wrench} message="Select a date range to view repair report." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <SummaryCard label="Total Jobs" value={data.summary.total || 0} icon={Wrench} color="primary" />
            <SummaryCard label="Completed" value={data.summary.completed || 0} icon={CheckCircle} color="green" />
            <SummaryCard label="Pending" value={data.summary.pending || 0} icon={PauseCircle} color="yellow" />
            <SummaryCard label="Repair Revenue" value={fmtCurrency(data.summary.revenue)} icon={IndianRupee} color="purple" />
          </div>

          {/* Avg time + cancelled */}
          <div className="grid grid-cols-2 gap-4">
            <div className="card flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10">
                <Clock size={22} className="text-blue-400" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-shop-muted">Avg Repair Time</p>
                <p className="text-xl font-bold text-shop-text">
                  {data.summary.avg_days != null ? `${Number(data.summary.avg_days).toFixed(1)} days` : '—'}
                </p>
              </div>
            </div>
            <div className="card flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10">
                <XCircle size={22} className="text-red-400" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-shop-muted">Cancelled</p>
                <p className="text-xl font-bold text-shop-text">{data.summary.cancelled || 0}</p>
              </div>
            </div>
          </div>

          {/* By status */}
          {data.byStatus.length > 0 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-shop-text mb-4">Jobs by Status</h3>
              <div className="flex flex-wrap gap-3">
                {data.byStatus.map((s) => (
                  <div key={s.status} className="flex items-center gap-2 rounded-xl border border-shop-border bg-shop-bg/40 px-4 py-3">
                    {statusIcons[s.status] || <FileText size={13} />}
                    <span className="text-xs capitalize text-shop-text">{s.status}</span>
                    <span className="text-sm font-bold text-shop-text">{s.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Jobs table */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4">All Jobs ({data.jobs.length})</h3>
            {data.jobs.length === 0 ? (
              <EmptyState icon={Wrench} message="No repair jobs found for this period." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Job No', 'Customer', 'Device', 'Issue', 'Status', 'Cost', 'Created'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.jobs.map((r) => (
                      <tr key={r.job_no} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-mono text-primary-400">{r.job_no}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{r.customer || 'Walk-in'}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{r.device_name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted max-w-[150px] truncate">{r.issue}</td>
                        <td className="py-2.5 pr-4">
                          <span className="badge capitalize">{r.status}</span>
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-shop-text">{fmtCurrency(r.repair_cost)}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{fmtDate(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── TAB 5: Customer Report ───────────────────────────────────────────────────

function CustomerReport() {
  const [preset, setPreset] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    const range = preset !== 'custom' ? getDateRange(preset) : { from, to };
    if (!range?.from || !range?.to) return;
    setLoading(true);
    try {
      const [topCustomers, pendingBalance, newCustomers] = await Promise.all([
        window.electronAPI.db.query(
          `SELECT c.id, c.name, c.phone,
                  COUNT(i.id) as invoice_count,
                  COALESCE(SUM(i.total_amount), 0) as total_purchase
           FROM customers c
           JOIN sales_invoices i ON i.customer_id = c.id
             AND i.is_cancelled = 0
             AND i.invoice_date BETWEEN ? AND ?
           GROUP BY c.id
           HAVING total_purchase > 0
           ORDER BY total_purchase DESC
           LIMIT 20`, [range.from, range.to]
        ),
        window.electronAPI.db.query(
          `SELECT c.id, c.name, c.phone,
                  COALESCE((SELECT SUM(balance_due) FROM sales_invoices WHERE customer_id = c.id AND is_cancelled = 0), 0) as balance
           FROM customers c
           WHERE balance > 0
           ORDER BY balance DESC
           LIMIT 20`
        ),
        window.electronAPI.db.query(
          `SELECT id, name, phone, created_at
           FROM customers
           WHERE DATE(created_at) BETWEEN ? AND ?
           ORDER BY id DESC`, [range.from, range.to]
        ),
      ]);
      setData({
        topCustomers: topCustomers || [],
        pendingBalance: pendingBalance || [],
        newCustomers: newCustomers || [],
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [preset, from, to]);

  useEffect(() => { if (preset !== 'custom') load(); }, [preset, load]);

  const handleExport = () => {
    if (!data?.topCustomers?.length) return;
    const rows = data.topCustomers.map((c) => ({
      Name: c.name, Phone: c.phone, 'Invoice Count': c.invoice_count,
      'Total Purchase': c.total_purchase,
    }));
    downloadCSV('customer_report.csv', rows, ['Name', 'Phone', 'Invoice Count', 'Total Purchase']);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter preset={preset} setPreset={setPreset}
          from={from} setFrom={setFrom} to={to} setTo={setTo} onApply={load} />
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1.5 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={handleExport} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Download size={13} /> Export CSV
          </button>
          <button onClick={() => window.print()} className="btn-secondary flex items-center gap-1.5 text-xs">
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : !data ? (
        <EmptyState icon={Users} message="Select a date range to view customer report." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <SummaryCard label="Top Customers" value={data.topCustomers.length} icon={Users} color="primary" />
            <SummaryCard label="With Pending Balance" value={data.pendingBalance.length} icon={AlertTriangle} color="red" />
            <SummaryCard label="New Customers" value={data.newCustomers.length} icon={Users} color="green" />
          </div>

          {/* Top customers */}
          <div className="card">
            <h3 className="text-sm font-semibold text-shop-text mb-4">Top Customers by Purchase</h3>
            {data.topCustomers.length === 0 ? (
              <EmptyState icon={Users} message="No customer data for this period." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['#', 'Name', 'Phone', 'Invoices', 'Total Purchase'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.topCustomers.map((c, i) => (
                      <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 text-shop-muted">{i + 1}</td>
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{c.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{c.phone || '—'}</td>
                        <td className="py-2.5 pr-4 text-shop-text">{c.invoice_count}</td>
                        <td className="py-2.5 pr-4 font-semibold text-green-400">{fmtCurrency(c.total_purchase)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending balances */}
          {data.pendingBalance.length > 0 && (
            <div className="card border-red-500/20">
              <h3 className="text-sm font-semibold text-shop-text mb-4 flex items-center gap-2">
                <AlertTriangle size={15} className="text-red-400" />
                Customers with Pending Balances
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Name', 'Phone', 'Balance Due'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.pendingBalance.map((c) => (
                      <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{c.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{c.phone || '—'}</td>
                        <td className="py-2.5 pr-4 font-bold text-red-400">
                          {fmtCurrency(Math.abs(c.balance))} Due
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* New customers */}
          {data.newCustomers.length > 0 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-shop-text mb-4">New Customers This Period ({data.newCustomers.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-shop-border">
                      {['Name', 'Phone', 'Joined'].map((h) => (
                        <th key={h} className="pb-2 text-left font-medium text-shop-muted pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/50">
                    {data.newCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-shop-text">{c.name}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{c.phone || '—'}</td>
                        <td className="py-2.5 pr-4 text-shop-muted">{fmtDate(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Main Reports Page ────────────────────────────────────────────────────────

const TABS = [
  { id: 'sales', label: 'Sales', icon: ShoppingCart },
  { id: 'pl', label: 'Profit & Loss', icon: TrendingUp },
  { id: 'stock', label: 'Stock', icon: Package },
  { id: 'repairs', label: 'Repair Jobs', icon: Wrench },
  { id: 'customers', label: 'Customers', icon: Users },
];

export default function ReportsPage() {
  const { user, hasPermission } = useAuth();
  const [activeTab, setActiveTab] = useState('sales');

  // Admin-only page
  if (!user || user.role !== 'admin') {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="card max-w-sm w-full text-center py-12">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10 mx-auto mb-4">
            <Lock size={28} className="text-red-400" />
          </div>
          <h2 className="text-lg font-bold text-shop-text mb-2">Access Denied</h2>
          <p className="text-sm text-shop-muted">
            Reports are available to administrators only. Please contact your admin.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-shop-text flex items-center gap-2">
          <BarChart2 size={22} className="text-primary-400" />
          Reports
        </h1>
        <p className="text-xs text-shop-muted mt-0.5">Business analytics and insights</p>
      </div>

      {/* Tab nav */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-shop-border pb-0 scrollbar-none">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap -mb-px ${
              activeTab === id
                ? 'border-primary-500 text-primary-400'
                : 'border-transparent text-shop-muted hover:text-shop-text'
            }`}
          >
            <Icon size={14} />
            {label}
            {id === 'pl' && (
              <Lock size={11} className="text-yellow-500 opacity-80" />
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1">
        {activeTab === 'sales' && <SalesReport hasPermission={hasPermission} />}
        {activeTab === 'pl' && <ProfitLossReport hasPermission={hasPermission} />}
        {activeTab === 'stock' && <StockReport />}
        {activeTab === 'repairs' && <RepairReport />}
        {activeTab === 'customers' && <CustomerReport />}
      </div>
    </div>
  );
}
