import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart, IndianRupee, Wrench, AlertTriangle,
  TrendingUp, Package, FileText, Clock, RefreshCw,
  ChevronRight, Smartphone, Plus, Lock, Eye, EyeOff,
  Banknote, QrCode, ArrowUpRight, CheckCircle2, ShieldAlert
} from 'lucide-react';
import { formatCurrency, formatDate, getLocalDateString } from '../utils/formatters';

const statusColors = {
  received:      'bg-blue-500/20 text-blue-400 border-blue-500/30',
  diagnosing:    'bg-purple-500/20 text-purple-400 border-purple-500/30',
  repairing:     'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  waiting_parts: 'bg-red-500/20 text-red-400 border-red-500/30',
  ready:         'bg-green-500/20 text-green-400 border-green-500/30',
  delivered:     'bg-slate-500/20 text-slate-400 border-slate-500/30',
  cancelled:     'bg-red-900/40 text-red-300 border-red-900/50',
};

export default function DashboardPage() {
  const navigate = useNavigate();

  const [isAdmin, setIsAdmin] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  // Data state
  const [stats, setStats] = useState({
    todayInvoicesCount: 0,
    todaySalesTotal: 0,
    todayCashInHand: 0,
    todayUpiCollection: 0,
    totalPendingUdhaar: 0,
    todayNetProfit: 0,
    todayCost: 0,
    profitMarginPercent: 0,
    pendingRepairsCount: 0,
    lowStockCount: 0,
    totalStockValue: 0,
    smartphonesAvailable: 0,
    keypadQty: 0,
    accessoryQty: 0,
  });

  const [recentInvoices, setRecentInvoices] = useState([]);
  const [activeRepairs, setActiveRepairs] = useState([]);
  const [lowStockProducts, setLowStockProducts] = useState([]);

  // Check user role
  useEffect(() => {
    try {
      const userStr = localStorage.getItem('pos_user') || localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        setCurrentUser(u);
        setIsAdmin(u.role === 'admin');
      }
    } catch (e) {}
  }, []);

  // Load Dashboard Data
  const loadData = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      const today = getLocalDateString(); // YYYY-MM-DD (local time)

      // 1. Today's Invoices & Payment Collections
      const salesRow = await window.electronAPI.db.get(`
        SELECT 
          COUNT(*) as cnt,
          COALESCE(SUM(total_amount), 0) as total_sales,
          COALESCE(SUM(cash_paid), 0) as cash_from_sales,
          COALESCE(SUM(upi_paid + card_paid), 0) as upi_from_sales,
          COALESCE(SUM(credit_amount), 0) as credit_from_sales
        FROM sales_invoices
        WHERE invoice_date = ? AND is_cancelled = 0
      `, [today]);

      // 2. Extra Payments recorded today (standalone Khata payments without linked invoice, avoiding double-count with salesRow)
      const paymentsRow = await window.electronAPI.db.get(`
        SELECT 
          COALESCE(SUM(CASE WHEN payment_mode = 'cash' THEN amount ELSE 0 END), 0) as cash_payments,
          COALESCE(SUM(CASE WHEN payment_mode != 'cash' THEN amount ELSE 0 END), 0) as upi_payments
        FROM payments
        WHERE payment_date = ? AND party_type = 'customer' AND invoice_id IS NULL
      `, [today]);

      // 3. Total Outstanding Customer Udhaar across all customers
      const udhaarRow = await window.electronAPI.db.get(`
        SELECT COALESCE(SUM(balance_due), 0) as total_due
        FROM sales_invoices
        WHERE is_cancelled = 0 AND balance_due > 0
      `);

      // 4. Admin-Only Profit Calculation for Today's Sales
      let todayProfit = 0;
      let todayCost = 0;
      let marginPct = 0;

      const profitRow = await window.electronAPI.db.get(`
        SELECT 
          COALESCE(SUM(ii.total_price), 0) as revenue,
          COALESCE(SUM(COALESCE(NULLIF(ii.purchase_rate, 0), im.purchase_rate, p.purchase_rate, 0) * ii.quantity), 0) as cost
        FROM invoice_items ii
        LEFT JOIN imei_inventory im ON ii.imei_id = im.id
        LEFT JOIN products p ON ii.product_id = p.id
        JOIN sales_invoices si ON ii.invoice_id = si.id
        WHERE si.invoice_date = ? AND si.is_cancelled = 0
      `, [today]);

      if (profitRow) {
        todayCost = profitRow.cost;
        todayProfit = Math.max(0, profitRow.revenue - profitRow.cost);
        marginPct = profitRow.revenue > 0 ? ((todayProfit / profitRow.revenue) * 100).toFixed(1) : 0;
      }

      // 5. Active Repairs
      const repairsCountRow = await window.electronAPI.db.get(`
        SELECT COUNT(*) as cnt 
        FROM repair_jobs 
        WHERE status NOT IN ('delivered', 'cancelled')
      `);

      // 6. Low stock products
      const lowStockCountRow = await window.electronAPI.db.get(`
        SELECT COUNT(*) as cnt 
        FROM products 
        WHERE stock_qty <= min_stock_alert AND min_stock_alert > 0
      `);

      // 7. Recent Invoices
      const recentInvList = await window.electronAPI.db.query(`
        SELECT id, invoice_no, customer_name, customer_phone, total_amount, payment_mode, invoice_date, created_at
        FROM sales_invoices
        WHERE is_cancelled = 0
        ORDER BY id DESC LIMIT 8
      `);

      // 8. Active Repair Jobs
      const activeRepairsList = await window.electronAPI.db.query(`
        SELECT id, job_no, customer_name, customer_phone, device_brand, device_model, problem_description, status, estimated_cost
        FROM repair_jobs
        WHERE status NOT IN ('delivered', 'cancelled')
        ORDER BY id DESC LIMIT 5
      `);

      // 9. Low Stock Items
      const lowStockList = await window.electronAPI.db.query(`
        SELECT id, name, brand, category, stock_qty, min_stock_alert, selling_price
        FROM products
        WHERE stock_qty <= min_stock_alert AND min_stock_alert > 0
        ORDER BY stock_qty ASC LIMIT 5
      `);

      // 10. Stock Valuation (Smartphones + Keypad Phones + Accessories)
      const imeiStockRow = await window.electronAPI.db.get(`
        SELECT COUNT(*) as cnt, COALESCE(SUM(COALESCE(purchase_rate, 0)), 0) as val
        FROM imei_inventory
        WHERE status = 'available'
      `);
      const keypadStockRow = await window.electronAPI.db.get(`
        SELECT COALESCE(SUM(COALESCE(stock_qty, 0)), 0) as qty, COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as val
        FROM products
        WHERE category = 'Keypad Phones'
      `);
      const accStockRow = await window.electronAPI.db.get(`
        SELECT COALESCE(SUM(COALESCE(stock_qty, 0)), 0) as qty, COALESCE(SUM(COALESCE(stock_qty, 0) * COALESCE(purchase_rate, 0)), 0) as val
        FROM products
        WHERE COALESCE(category, '') != 'Keypad Phones'
      `);

      const totalStockValue = (imeiStockRow?.val || 0) + (keypadStockRow?.val || 0) + (accStockRow?.val || 0);

      const cashInHand = (salesRow?.cash_from_sales || 0) + (paymentsRow?.cash_payments || 0);
      const upiCollection = (salesRow?.upi_from_sales || 0) + (paymentsRow?.upi_payments || 0);

      setStats({
        todayInvoicesCount: salesRow?.cnt || 0,
        todaySalesTotal: salesRow?.total_sales || 0,
        todayCashInHand: cashInHand,
        todayUpiCollection: upiCollection,
        totalPendingUdhaar: udhaarRow?.total_due || 0,
        todayNetProfit: todayProfit,
        todayCost: todayCost,
        profitMarginPercent: marginPct,
        pendingRepairsCount: repairsCountRow?.cnt || 0,
        lowStockCount: lowStockCountRow?.cnt || 0,
        totalStockValue,
        smartphonesAvailable: imeiStockRow?.cnt || 0,
        keypadQty: keypadStockRow?.qty || 0,
        accessoryQty: accStockRow?.qty || 0,
      });

      setRecentInvoices(recentInvList || []);
      setActiveRepairs(activeRepairsList || []);
      setLowStockProducts(lowStockList || []);
      setLastRefresh(new Date());
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 30000); // 30 sec auto-refresh
    return () => clearInterval(interval);
  }, [loadData]);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-shop-text">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-shop-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-shop-text flex items-center gap-2.5">
            <TrendingUp className="text-primary-400" />
            Daily Business & P&L Dashboard
          </h1>
          <p className="text-xs text-shop-muted mt-0.5">
            Real-time shop financial summary, daily cash in hand, digital collections & repair queue
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-shop-muted hidden sm:inline">
            Updated {lastRefresh.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
          </span>

          <button
            onClick={loadData}
            className="btn-secondary py-1.5 px-3 text-xs"
            title="Refresh Data"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          <button
            onClick={() => navigate('/billing')}
            className="btn-primary py-1.5 text-xs bg-green-600 hover:bg-green-700"
          >
            <Plus size={15} />
            New Bill [F2]
          </button>
        </div>
      </div>

      {/* ─── PRIMARY STATS CARDS (P&L & CASH IN HAND) ─────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Today's Total Sales */}
        <div className="card bg-shop-card border-shop-border p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-shop-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Today's Sales</span>
            <div className="p-2 rounded-lg bg-primary-600/20 text-primary-400">
              <ShoppingCart size={18} />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-shop-text font-mono">
              {formatCurrency(stats.todaySalesTotal)}
            </p>
            <p className="text-[11px] text-shop-muted mt-1">
              {stats.todayInvoicesCount} invoices generated today
            </p>
          </div>
        </div>

        {/* Card 2: Cash in Hand */}
        <div className="card bg-shop-card border-shop-border p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-shop-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Cash in Hand</span>
            <div className="p-2 rounded-lg bg-green-500/20 text-green-400">
              <Banknote size={18} />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-green-400 font-mono">
              {formatCurrency(stats.todayCashInHand)}
            </p>
            <p className="text-[11px] text-shop-muted mt-1">
              Cash register physical tender
            </p>
          </div>
        </div>

        {/* Card 3: UPI / Digital Collection */}
        <div className="card bg-shop-card border-shop-border p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-shop-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">UPI / Card / Bank</span>
            <div className="p-2 rounded-lg bg-purple-500/20 text-purple-400">
              <QrCode size={18} />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-purple-300 font-mono">
              {formatCurrency(stats.todayUpiCollection)}
            </p>
            <p className="text-[11px] text-shop-muted mt-1">
              GPay, PhonePe, Paytm & Card
            </p>
          </div>
        </div>

        {/* Card 4: Customer Udhaar (Pending) */}
        <div
          onClick={() => navigate('/ledger')}
          className="card bg-shop-card border-shop-border p-4 flex flex-col justify-between cursor-pointer hover:border-red-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-shop-muted mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Customer Udhaar</span>
            <div className="p-2 rounded-lg bg-red-500/20 text-red-400">
              <IndianRupee size={18} />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-red-400 font-mono">
              {formatCurrency(stats.totalPendingUdhaar)}
            </p>
            <p className="text-[11px] text-shop-muted mt-1 flex items-center gap-1">
              <span>View Khata details</span>
              <ChevronRight size={12} />
            </p>
          </div>
        </div>

        {/* Card 5: Net Profit (Admin Only) */}
        <div className={`card p-4 flex flex-col justify-between ${
          isAdmin
            ? 'bg-gradient-to-br from-amber-950/30 via-shop-card to-shop-card border-amber-500/40'
            : 'bg-shop-card/50 border-shop-border opacity-70'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
              {!isAdmin && <Lock size={12} />}
              Today's Net Profit
            </span>
            <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400">
              <TrendingUp size={18} />
            </div>
          </div>

          <div>
            {isAdmin ? (
              <>
                <p className="text-2xl font-black text-amber-400 font-mono">
                  {formatCurrency(stats.todayNetProfit)}
                </p>
                <div className="flex items-center justify-between text-[11px] text-shop-muted mt-1">
                  <span>Margin: <strong className="text-amber-300">{stats.profitMarginPercent}%</strong></span>
                  <span>Cost: {formatCurrency(stats.todayCost)}</span>
                </div>
              </>
            ) : (
              <div className="py-1">
                <p className="text-sm font-semibold text-shop-muted flex items-center gap-1.5">
                  <Lock size={14} className="text-amber-400" />
                  Hidden for Staff
                </p>
                <p className="text-[10px] text-shop-muted mt-1">
                  Admin login required to view cost & profit margins
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── SECOND ROW: REPAIR STATUS, LOW STOCK & TOTAL STOCK VALUATION ──── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => navigate('/repairs')}
          className="card p-3.5 bg-blue-950/20 border-blue-500/30 flex items-center justify-between cursor-pointer hover:bg-blue-950/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-600/20 text-blue-400">
              <Wrench size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted uppercase font-semibold">Active Repair Jobs</p>
              <p className="text-lg font-bold text-blue-300">{stats.pendingRepairsCount} Phones in Service</p>
            </div>
          </div>
          <span className="text-xs text-blue-400 flex items-center gap-1">
            Open Queue <ChevronRight size={14} />
          </span>
        </div>

        <div
          onClick={() => navigate('/stock')}
          className="card p-3.5 bg-amber-950/20 border-amber-500/30 flex items-center justify-between cursor-pointer hover:bg-amber-950/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-600/20 text-amber-400">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted uppercase font-semibold">Stock Reorder Alert</p>
              <p className="text-lg font-bold text-amber-300">{stats.lowStockCount} Items Low in Stock</p>
            </div>
          </div>
          <span className="text-xs text-amber-400 flex items-center gap-1">
            Check Stock <ChevronRight size={14} />
          </span>
        </div>

        <div
          onClick={() => navigate('/stock')}
          className="card p-3.5 bg-emerald-950/20 border-emerald-500/30 flex items-center justify-between cursor-pointer hover:bg-emerald-950/30 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-600/20 text-emerald-400">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs text-shop-muted uppercase font-semibold">Total Stock Value</p>
              <p className="text-lg font-bold text-emerald-300 font-mono">
                {isAdmin ? formatCurrency(stats.totalStockValue) : '—'}
              </p>
              <p className="text-[11px] text-shop-muted">
                Smart: {stats.smartphonesAvailable} | Keypad: {stats.keypadQty} | Acc: {stats.accessoryQty}
              </p>
            </div>
          </div>
          <span className="text-xs text-emerald-400 flex items-center gap-1">
            View Stock <ChevronRight size={14} />
          </span>
        </div>
      </div>

      {/* ─── LOWER SECTION: RECENT INVOICES & REPAIR QUEUE ────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Invoices Table (7 cols) */}
        <div className="card lg:col-span-7 p-0 overflow-hidden">
          <div className="p-4 border-b border-shop-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-shop-text flex items-center gap-2">
              <FileText size={16} className="text-primary-400" />
              Recent Sales Invoices
            </h2>
            <button
              onClick={() => navigate('/reports')}
              className="text-xs text-primary-400 hover:underline"
            >
              View Full Sales Report →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted text-[11px] uppercase">
                  <th className="py-2.5 px-4">Invoice #</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-shop-border/40">
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-shop-muted">
                      No invoices recorded yet today.
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((inv) => (
                    <tr key={inv.id} className="table-row-hover">
                      <td className="py-2.5 px-4 font-mono font-bold text-primary-300">
                        {inv.invoice_no}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-shop-text">
                        <div>{inv.customer_name}</div>
                        {inv.customer_phone && (
                          <div className="text-[10px] text-shop-muted font-mono">{inv.customer_phone}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="badge uppercase bg-shop-border/50 text-shop-text">
                          {inv.payment_mode}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-shop-text">
                        {formatCurrency(inv.total_amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-shop-muted text-[11px]">
                        {inv.created_at ? inv.created_at.slice(11, 16) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Repairs Queue (5 cols) */}
        <div className="card lg:col-span-5 p-0 overflow-hidden">
          <div className="p-4 border-b border-shop-border flex items-center justify-between">
            <h2 className="text-sm font-bold text-shop-text flex items-center gap-2">
              <Wrench size={16} className="text-blue-400" />
              Active Repair Queue
            </h2>
            <button
              onClick={() => navigate('/repairs')}
              className="text-xs text-primary-400 hover:underline"
            >
              All Jobs →
            </button>
          </div>

          <div className="divide-y divide-shop-border/40 max-h-[380px] overflow-y-auto">
            {activeRepairs.length === 0 ? (
              <p className="py-12 text-center text-xs text-shop-muted">
                No active repair jobs in service right now.
              </p>
            ) : (
              activeRepairs.map((r) => (
                <div
                  key={r.id}
                  onClick={() => navigate('/repairs')}
                  className="p-3.5 hover:bg-white/5 cursor-pointer transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs font-mono text-primary-300">{r.job_no}</span>
                    <span className={`badge uppercase ${statusColors[r.status] || 'bg-shop-border'}`}>
                      {r.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-shop-text">{r.device_brand} {r.device_model}</span>
                    <span className="font-bold text-green-400">{formatCurrency(r.estimated_cost)}</span>
                  </div>
                  <p className="text-[11px] text-shop-muted truncate">
                    {r.customer_name} • {r.problem_description}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
