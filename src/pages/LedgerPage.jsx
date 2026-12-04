import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen, Search, Plus, Filter, Download, Printer,
  User, Building2, ArrowDownLeft, ArrowUpRight, CheckCircle2,
  AlertTriangle, RefreshCw, Share2, FileText, Check, Phone,
  IndianRupee, X, Trash2
} from 'lucide-react';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function LedgerPage() {
  const [activeTab, setActiveTab] = useState('customers'); // 'customers' | 'distributors'
  const [parties, setParties] = useState([]);
  const [selectedParty, setSelectedParty] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [search, setSearch] = useState('');
  const [onlyDueFilter, setOnlyDueFilter] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [isAdmin, setIsAdmin] = useState(true);

  // Check user role
  useEffect(() => {
    try {
      const stored = localStorage.getItem('mobileshop_user');
      if (stored) {
        const u = JSON.parse(stored);
        setIsAdmin(u.role === 'admin');
      }
    } catch (e) {}
  }, []);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Modals State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [purchaseBillModalOpen, setPurchaseBillModalOpen] = useState(false);
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [addPartyModalOpen, setAddPartyModalOpen] = useState(false);

  // Forms State
  const [newPayment, setNewPayment] = useState({
    amount: '',
    payment_mode: 'cash',
    reference_no: '',
    notes: '',
    payment_date: new Date().toISOString().slice(0, 10),
  });

  const [newPurchaseBill, setNewPurchaseBill] = useState({
    invoice_no: '',
    entry_date: new Date().toISOString().slice(0, 10),
    total_amount: '',
    paid_amount: '',
    notes: '',
  });

  const [newParty, setNewParty] = useState({
    name: '',
    phone: '',
    company: '',
    address: '',
    gstin: '',
  });

  const [reminderLanguage, setReminderLanguage] = useState('hindi'); // 'english' | 'hindi'
  const [reminderTemplate, setReminderTemplate] = useState('gentle'); // 'gentle' | 'standard' | 'urgent'

  // Load Store Settings for WhatsApp reminder
  const [shopName, setShopName] = useState('Mobile Shop');
  useEffect(() => {
    if (window.electronAPI?.settings) {
      window.electronAPI.settings.get('shop_name').then((val) => {
        if (val) setShopName(val);
      });
    }
  }, []);

  // ─── Load Parties (Customers or Distributors) ─────────────────────────────
  const loadParties = useCallback(async () => {
    if (!window.electronAPI?.db) return;
    setLoading(true);
    try {
      if (activeTab === 'customers') {
        const rows = await window.electronAPI.db.query(`
          SELECT c.*, 
            COALESCE((
              SELECT SUM(balance_due) 
              FROM sales_invoices 
              WHERE customer_id = c.id AND is_cancelled = 0
            ), 0) as current_due
          FROM customers c
          ORDER BY current_due DESC, c.name ASC
        `);
        setParties(rows || []);
        if (rows?.length > 0 && !selectedParty) {
          setSelectedParty(rows[0]);
        }
      } else {
        const rows = await window.electronAPI.db.query(`
          SELECT d.*, 
            COALESCE((
              SELECT SUM(total_amount - paid_amount) 
              FROM purchase_entries 
              WHERE distributor_id = d.id
            ), 0) as current_due
          FROM distributors d
          ORDER BY current_due DESC, d.name ASC
        `);
        setParties(rows || []);
        if (rows?.length > 0 && !selectedParty) {
          setSelectedParty(rows[0]);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedParty]);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  // ─── Load Transactions for Selected Party ─────────────────────────────────
  const loadTransactions = useCallback(async () => {
    if (!selectedParty || !window.electronAPI?.db) {
      setTransactions([]);
      return;
    }
    try {
      if (activeTab === 'customers') {
        // Sales Invoices
        const invoices = await window.electronAPI.db.query(
          `SELECT id, invoice_no as ref, invoice_date as date, 'INVOICE' as type, 
                  total_amount as debit, paid_amount as credit, balance_due as balance, notes 
           FROM sales_invoices 
           WHERE customer_id = ? AND is_cancelled = 0`,
          [selectedParty.id]
        );
        // Payments Received
        const payments = await window.electronAPI.db.query(
          `SELECT id, reference_no as ref, payment_date as date, 'PAYMENT' as type, 
                  0 as debit, amount as credit, 0 as balance, notes 
           FROM payments 
           WHERE party_type = 'customer' AND party_id = ?`,
          [selectedParty.id]
        );

        const combined = [...(invoices || []), ...(payments || [])].sort(
          (a, b) => new Date(b.date) - new Date(a.date)
        );
        setTransactions(combined);
      } else {
        // Distributor Purchases
        const purchases = await window.electronAPI.db.query(
          `SELECT id, invoice_no as ref, entry_date as date, 'PURCHASE' as type, 
                  total_amount as credit, paid_amount as debit, (total_amount - paid_amount) as balance, notes 
           FROM purchase_entries 
           WHERE distributor_id = ?`,
          [selectedParty.id]
        );
        // Payments Made
        const payments = await window.electronAPI.db.query(
          `SELECT id, reference_no as ref, payment_date as date, 'PAYMENT' as type, 
                  amount as debit, 0 as credit, 0 as balance, notes 
           FROM payments 
           WHERE party_type = 'distributor' AND party_id = ?`,
          [selectedParty.id]
        );

        const combined = [...(purchases || []), ...(payments || [])].sort(
          (a, b) => new Date(b.date) - new Date(a.date)
        );
        setTransactions(combined);
      }
    } catch (e) {
      console.error(e);
    }
  }, [selectedParty, activeTab]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // ─── Record Customer/Distributor Payment ──────────────────────────────────
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedParty || !newPayment.amount || Number(newPayment.amount) <= 0) return;

    try {
      const amt = Number(newPayment.amount);
      await window.electronAPI.db.run(
        `INSERT INTO payments (
          payment_date, party_type, party_id, party_name, amount, payment_mode, reference_no, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newPayment.payment_date,
          activeTab === 'customers' ? 'customer' : 'distributor',
          selectedParty.id,
          selectedParty.name,
          amt,
          newPayment.payment_mode,
          newPayment.reference_no || null,
          newPayment.notes || null,
        ]
      );

      // If customer payment, also decrement balance_due on oldest unpaid invoices
      if (activeTab === 'customers') {
        const unpaidInvoices = await window.electronAPI.db.query(
          `SELECT id, balance_due FROM sales_invoices 
           WHERE customer_id = ? AND balance_due > 0 AND is_cancelled = 0 
           ORDER BY id ASC`,
          [selectedParty.id]
        );

        let rem = amt;
        for (const inv of unpaidInvoices) {
          if (rem <= 0) break;
          const toDeduct = Math.min(rem, inv.balance_due);
          await window.electronAPI.db.run(
            `UPDATE sales_invoices SET balance_due = balance_due - ? WHERE id = ?`,
            [toDeduct, inv.id]
          );
          rem -= toDeduct;
        }
      }

      showToast(`Payment of ${formatCurrency(amt)} recorded`);
      setPaymentModalOpen(false);
      setNewPayment({
        amount: '',
        payment_mode: 'cash',
        reference_no: '',
        notes: '',
        payment_date: new Date().toISOString().slice(0, 10),
      });
      loadParties();
      loadTransactions();
    } catch (err) {
      showToast('Error recording payment: ' + err.message, 'error');
    }
  };

  // ─── Delete Customer / Party (Admin Only) ─────────────────────────────────
  const handleDeleteParty = async () => {
    if (!selectedParty) return;
    if (!isAdmin) {
      showToast('केवल एडमिन को खाता डिलीट करने का अधिकार है', 'error');
      return;
    }
    const isCust = activeTab === 'customers';
    const label = isCust ? 'कस्टमर' : 'सप्लायर';
    if (!window.confirm(`क्या आप वाकई ${label} "${selectedParty.name}" और इनका पूरा खाता/लेजर रिकॉर्ड हटाना चाहते हैं?`)) {
      return;
    }
    try {
      if (isCust) {
        await window.electronAPI.db.run('UPDATE sales_invoices SET customer_id = NULL WHERE customer_id = ?', [selectedParty.id]);
        await window.electronAPI.db.run("DELETE FROM payments WHERE party_type = 'customer' AND party_id = ?", [selectedParty.id]);
        await window.electronAPI.db.run('DELETE FROM customers WHERE id = ?', [selectedParty.id]);
      } else {
        await window.electronAPI.db.run("DELETE FROM payments WHERE party_type = 'distributor' AND party_id = ?", [selectedParty.id]);
        await window.electronAPI.db.run('DELETE FROM purchase_entries WHERE distributor_id = ?', [selectedParty.id]);
        await window.electronAPI.db.run('DELETE FROM distributors WHERE id = ?', [selectedParty.id]);
      }
      showToast(`${label} का खाता सफलतापूर्वक हटा दिया गया`, 'success');
      setSelectedParty(null);
      await loadParties();
    } catch (err) {
      showToast('खाता हटाने में त्रुटि: ' + (err.message || err), 'error');
    }
  };

  // ─── Record Distributor Purchase Bill ─────────────────────────────────────
  const handleRecordPurchaseBill = async (e) => {
    e.preventDefault();
    if (!selectedParty || !newPurchaseBill.total_amount || Number(newPurchaseBill.total_amount) <= 0) return;

    try {
      const tot = Number(newPurchaseBill.total_amount);
      const paid = Number(newPurchaseBill.paid_amount) || 0;

      await window.electronAPI.db.run(
        `INSERT INTO purchase_entries (
          distributor_id, distributor_name, invoice_no, entry_date, total_amount, paid_amount, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          selectedParty.id,
          selectedParty.name,
          newPurchaseBill.invoice_no.trim() || `PUR-${Date.now().toString().slice(-4)}`,
          newPurchaseBill.entry_date,
          tot,
          paid,
          newPurchaseBill.notes.trim() || null,
        ]
      );

      showToast('Supplier purchase bill recorded');
      setPurchaseBillModalOpen(false);
      setNewPurchaseBill({
        invoice_no: '',
        entry_date: new Date().toISOString().slice(0, 10),
        total_amount: '',
        paid_amount: '',
        notes: '',
      });
      loadParties();
      loadTransactions();
    } catch (err) {
      showToast('Failed to record purchase: ' + err.message, 'error');
    }
  };

  // ─── WhatsApp Payment Reminder Text Generator ─────────────────────────────
  const reminderMessage = useMemo(() => {
    if (!selectedParty) return '';
    const dueAmount = selectedParty.current_due || 0;
    const dateStr = new Date().toLocaleDateString('en-IN');

    if (reminderLanguage === 'hindi') {
      if (reminderTemplate === 'urgent') {
        return (
          `*⚠️ अति आवश्यक सूचना (Urgent Due Notice)*\n\n` +
          `प्रिय ग्राहक *${selectedParty.name} जी*,\n` +
          `*${shopName}* पर आपके खाते में कुल बकाया *${formatCurrency(dueAmount)}* काफी समय से ओवरड्यू (Overdue) चल रहा है (दिनांक: ${dateStr})।\n\n` +
          `कृपया आज ही बकाया राशि जमा करवाएं अन्यथा नियमानुसार आपका खाता ब्लॉक किया जा सकता है।\n\n` +
          `संपर्क करें:\n*${shopName}*`
        );
      } else if (reminderTemplate === 'standard') {
        return (
          `*भुगतान अनुस्मारक (Payment Follow-up)*\n\n` +
          `प्रिय *${selectedParty.name} जी*,\n` +
          `*${shopName}* से मोबाइल/सामान खरीद का बकाया बिल *${formatCurrency(dueAmount)}* पेंडिंग है (दिनांक: ${dateStr})।\n\n` +
          `कृपया इस सप्ताह में UPI या दुकान पर आकर नकद भुगतान कर अपना खाता क्लियर करने में सहयोग करें।\n\n` +
          `धन्यवाद!\n*${shopName}*`
        );
      } else {
        return (
          `*नमस्ते ${selectedParty.name} जी,*\n\n` +
          `यह संदेश *${shopName}* की ओर से एक विनम्र अनुस्मारक (Payment Reminder) है।\n\n` +
          `आपके खाते का कुल बकाया (Pending Udhaar): *${formatCurrency(dueAmount)}* है (दिनांक: ${dateStr})।\n\n` +
          `कृपया अपनी सुविधानुसार UPI अथवा नकद द्वारा बकाया राशि का भुगतान करने का कष्ट करें।\n\n` +
          `धन्यवाद!\n*${shopName}*`
        );
      }
    } else {
      if (reminderTemplate === 'urgent') {
        return (
          `*⚠️ Urgent Payment Notice*\n\n` +
          `Dear *${selectedParty.name}*,\n` +
          `Your outstanding balance of *${formatCurrency(dueAmount)}* with *${shopName}* is overdue as of ${dateStr}.\n\n` +
          `Please arrange immediate payment today to avoid any inconvenience or account suspension.\n\n` +
          `Regards,\n*${shopName}*`
        );
      } else if (reminderTemplate === 'standard') {
        return (
          `*Payment Follow-up Notice*\n\n` +
          `Dear *${selectedParty.name}*,\n` +
          `This is a follow-up regarding your pending balance of *${formatCurrency(dueAmount)}* with *${shopName}* (Date: ${dateStr}).\n\n` +
          `We kindly request you to clear the outstanding dues within this week.\n\n` +
          `Thank you!\n*${shopName}*`
        );
      } else {
        return (
          `*Dear ${selectedParty.name},*\n\n` +
          `This is a gentle payment reminder from *${shopName}*.\n\n` +
          `Your outstanding balance as of ${dateStr} is *${formatCurrency(dueAmount)}*.\n\n` +
          `Kindly settle the pending dues via UPI or cash at your convenience.\n\n` +
          `Thank you for your business!\n*${shopName}*`
        );
      }
    }
  }, [selectedParty, shopName, reminderLanguage, reminderTemplate]);

  const handleSendWhatsAppReminder = () => {
    if (!selectedParty?.phone) {
      showToast('No phone number saved for this customer', 'error');
      return;
    }
    const cleanPhone = selectedParty.phone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(reminderMessage)}`;

    if (window.electronAPI?.shell?.openExternal) {
      window.electronAPI.shell.openExternal(url);
    } else {
      window.open(url, '_blank');
    }
    setWhatsAppModalOpen(false);
    showToast('Opening WhatsApp with payment reminder...');
  };

  // ─── Filtered Parties List ────────────────────────────────────────────────
  const filteredParties = useMemo(() => {
    return parties.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.phone && p.phone.includes(search));
      const matchDue = onlyDueFilter ? (p.current_due || 0) > 0 : true;
      return matchSearch && matchDue;
    });
  }, [parties, search, onlyDueFilter]);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-shop-text">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg border shadow-xl text-sm font-medium ${
          toast.type === 'error' ? 'bg-red-900/90 text-red-200 border-red-500/50' : 'bg-green-900/90 text-green-200 border-green-500/50'
        }`}>
          {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-shop-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-shop-text flex items-center gap-2.5">
            <BookOpen className="text-primary-400" />
            Khata & Ledger Management
          </h1>
          <p className="text-sm text-shop-muted mt-0.5">
            Customer Udhaar ledger with WhatsApp reminders & Distributor purchase bills tracking
          </p>
        </div>

        {/* Actions & Tab Switcher */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              loadParties();
              if (selectedParty) loadTransactions();
              showToast('लेजर डेटा रिफ्रेश हो गया');
            }}
            className="btn-secondary py-2 px-3 text-xs flex items-center gap-1.5"
            title="रिफ्रेश करें"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            रिफ्रेश
          </button>

          <div className="flex bg-shop-card border border-shop-border rounded-xl p-1 gap-1">
          <button
            onClick={() => {
              setActiveTab('customers');
              setSelectedParty(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'customers'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text'
            }`}
          >
            <User size={15} />
            Customer Udhaar (Khata)
          </button>
          <button
            onClick={() => {
              setActiveTab('distributors');
              setSelectedParty(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'distributors'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-shop-muted hover:text-shop-text'
            }`}
          >
            <Building2 size={15} />
            Distributor Purchases
          </button>
        </div>
      </div>
    </div>

      {/* 2-Column Split: Party Master on Left | Statement Ledger on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Party Master List (4 Cols) */}
        <div className="card lg:col-span-4 p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-shop-muted">
              {activeTab === 'customers' ? 'Customer Accounts' : 'Distributors'} ({filteredParties.length})
            </span>
            <label className="flex items-center gap-1.5 text-xs text-shop-muted cursor-pointer">
              <input
                type="checkbox"
                checked={onlyDueFilter}
                onChange={(e) => setOnlyDueFilter(e.target.checked)}
                className="rounded border-shop-border text-primary-600 focus:ring-0"
              />
              <span className={onlyDueFilter ? 'text-red-400 font-bold' : ''}>Only Due</span>
            </label>
          </div>

          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-shop-muted" />
            <input
              type="text"
              placeholder={`Search ${activeTab === 'customers' ? 'customer or phone...' : 'distributor...'}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9 py-2 text-xs"
            />
          </div>

          <div className="divide-y divide-shop-border/40 max-h-[620px] overflow-y-auto pr-1">
            {filteredParties.length === 0 ? (
              <p className="text-xs text-shop-muted text-center py-10">No records found matching search</p>
            ) : (
              filteredParties.map((p) => {
                const isSelected = selectedParty?.id === p.id;
                const due = p.current_due || 0;

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedParty(p)}
                    className={`p-3 rounded-lg cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-primary-600/20 border border-primary-500/40 text-shop-text'
                        : 'hover:bg-white/5 text-shop-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-shop-text">{p.name}</span>
                      <span className={`text-xs font-bold ${due > 0 ? 'text-red-400' : 'text-green-400'}`}>
                        {formatCurrency(due)}
                      </span>
                    </div>

                    <div className="text-xs text-shop-muted flex items-center justify-between mt-1">
                      <span>{p.phone || 'No phone'}</span>
                      <div className="flex items-center gap-1.5">
                        <span className={`badge text-[10px] uppercase ${due > 0 ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'}`}>
                          {due > 0 ? (activeTab === 'customers' ? 'Pending Due' : 'Payable') : 'Settled'}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`क्या आप वाकई ${p.name} का खाता डिलीट करना चाहते हैं?`)) {
                                window.electronAPI.db.run('UPDATE sales_invoices SET customer_id = NULL WHERE customer_id = ?', [p.id])
                                  .then(() => window.electronAPI.db.run("DELETE FROM payments WHERE party_type = 'customer' AND party_id = ?", [p.id]))
                                  .then(() => window.electronAPI.db.run('DELETE FROM customers WHERE id = ?', [p.id]))
                                  .then(() => {
                                    showToast('खाता हटा दिया गया');
                                    if (selectedParty?.id === p.id) setSelectedParty(null);
                                    loadParties();
                                  })
                                  .catch((err) => showToast('खाता हटाने में त्रुटि: ' + err.message, 'error'));
                              }
                            }}
                            className="p-1 hover:text-red-400 text-shop-muted/60 transition-colors"
                            title="खाता डिलीट करें"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Statement & Action Console (8 Cols) */}
        <div className="card lg:col-span-8 p-5 space-y-4">
          {selectedParty ? (
            <>
              {/* Account Banner */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-shop-border pb-4 bg-shop-card/90">
                <div>
                  <h2 className="text-xl font-bold text-shop-text flex items-center gap-2">
                    {activeTab === 'customers' ? <User size={20} className="text-primary-400" /> : <Building2 size={20} className="text-purple-400" />}
                    {selectedParty.name}
                  </h2>
                  <p className="text-xs text-shop-muted mt-0.5">
                    Phone: <span className="font-mono text-shop-text">{selectedParty.phone || 'N/A'}</span>
                    {selectedParty.gstin && ` | GSTIN: ${selectedParty.gstin}`}
                    {selectedParty.address && ` | ${selectedParty.address}`}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="text-right pr-3">
                    <p className="text-[11px] text-shop-muted uppercase">
                      {activeTab === 'customers' ? 'Pending Balance' : 'Payable Balance'}
                    </p>
                    <p className={`text-xl font-black font-mono ${
                      (selectedParty.current_due || 0) > 0 ? 'text-red-400' : 'text-green-400'
                    }`}>
                      {formatCurrency(selectedParty.current_due || 0)}
                    </p>
                  </div>

                  {/* Actions for Customers: WhatsApp Reminder + Record Payment */}
                  {activeTab === 'customers' ? (
                    <>
                      {(selectedParty.current_due || 0) > 0 && (
                        <button
                          onClick={() => setWhatsAppModalOpen(true)}
                          className="btn-primary py-2 px-3 text-xs bg-[#25D366] hover:bg-[#20ba5a] text-black font-bold"
                          title="Generate WhatsApp Reminder"
                        >
                          <Share2 size={15} />
                          WhatsApp Reminder
                        </button>
                      )}

                      <button
                        onClick={() => setPaymentModalOpen(true)}
                        className="btn-primary py-2 px-3 text-xs bg-green-600 hover:bg-green-700"
                      >
                        <Plus size={15} />
                        Record Payment
                      </button>
                    </>
                  ) : (
                    /* Actions for Distributors: Record Bill + Record Payment */
                    <>
                      <button
                        onClick={() => setPurchaseBillModalOpen(true)}
                        className="btn-secondary py-2 px-3 text-xs"
                      >
                        <Plus size={15} />
                        Add Purchase Bill
                      </button>

                      <button
                        onClick={() => setPaymentModalOpen(true)}
                        className="btn-primary py-2 px-3 text-xs bg-purple-600 hover:bg-purple-700"
                      >
                        <Plus size={15} />
                        Pay Supplier
                      </button>
                    </>
                  )}

                  {isAdmin && (
                    <button
                      onClick={handleDeleteParty}
                      className="py-2 px-3 text-xs bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-white font-medium rounded-lg flex items-center gap-1.5 transition-colors"
                      title={activeTab === 'customers' ? 'कस्टमर खाता डिलीट करें' : 'सप्लायर खाता डिलीट करें'}
                    >
                      <Trash2 size={15} />
                      खाता हटाएं
                    </button>
                  )}
                </div>
              </div>

              {/* Transactions Ledger Table */}
              <div className="overflow-x-auto min-h-[360px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-shop-border bg-shop-card/80 text-shop-muted uppercase text-[11px]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Bill / Ref #</th>
                      <th className="py-2.5 px-3 text-right">Debit (Dr)</th>
                      <th className="py-2.5 px-3 text-right">Credit (Cr)</th>
                      <th className="py-2.5 px-3 text-right">Balance Due</th>
                      <th className="py-2.5 px-3">Remarks / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shop-border/40">
                    {transactions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center text-shop-muted">
                          No transactions recorded for this account.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx, idx) => (
                        <tr key={idx} className="table-row-hover">
                          <td className="py-2.5 px-3 text-shop-muted">{formatDate(tx.date)}</td>
                          <td className="py-2.5 px-3">
                            <span className={`badge ${
                              tx.type === 'INVOICE' || tx.type === 'PURCHASE'
                                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                : 'bg-green-500/20 text-green-300 border border-green-500/30'
                            }`}>
                              {tx.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-medium text-shop-text">
                            {tx.ref || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-shop-text">
                            {tx.debit > 0 ? formatCurrency(tx.debit) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-green-400">
                            {tx.credit > 0 ? formatCurrency(tx.credit) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-red-400">
                            {tx.balance > 0 ? formatCurrency(tx.balance) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-shop-muted max-w-xs truncate">
                            {tx.notes || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="py-32 text-center text-shop-muted">
              Select an account from the left to view statement ledger
            </div>
          )}
        </div>
      </div>

      {/* ─── MODAL 1: WHATSAPP PAYMENT REMINDER GENERATOR ────────────────── */}
      {whatsAppModalOpen && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="card w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-shop-border pb-3">
              <h3 className="text-base font-bold text-shop-text flex items-center gap-2">
                <Share2 size={18} className="text-[#25D366]" />
                WhatsApp Udhaar Reminder Generator
              </h3>
              <button onClick={() => setWhatsAppModalOpen(false)} className="text-shop-muted hover:text-shop-text">
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2 text-xs">
              <button
                onClick={() => setReminderLanguage('hindi')}
                className={`flex-1 py-1.5 rounded font-semibold border ${
                  reminderLanguage === 'hindi' ? 'bg-primary-600 text-white border-primary-500' : 'border-shop-border text-shop-muted'
                }`}
              >
                हिंदी Template
              </button>
              <button
                onClick={() => setReminderLanguage('english')}
                className={`flex-1 py-1.5 rounded font-semibold border ${
                  reminderLanguage === 'english' ? 'bg-primary-600 text-white border-primary-500' : 'border-shop-border text-shop-muted'
                }`}
              >
                English Template
              </button>
            </div>

            {/* Tone / Preset Selector */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-shop-muted uppercase">Reminder Tone / टेम्पलेट चुनें:</label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setReminderTemplate('gentle')}
                  className={`py-1.5 px-2 rounded-lg font-medium text-center border transition-all ${
                    reminderTemplate === 'gentle'
                      ? 'bg-green-600/20 text-green-300 border-green-500 font-bold'
                      : 'border-shop-border text-shop-muted hover:text-shop-text'
                  }`}
                >
                  🟢 Polite (विनम्र)
                </button>
                <button
                  type="button"
                  onClick={() => setReminderTemplate('standard')}
                  className={`py-1.5 px-2 rounded-lg font-medium text-center border transition-all ${
                    reminderTemplate === 'standard'
                      ? 'bg-amber-600/20 text-amber-300 border-amber-500 font-bold'
                      : 'border-shop-border text-shop-muted hover:text-shop-text'
                  }`}
                >
                  🟡 Standard (सामान्य)
                </button>
                <button
                  type="button"
                  onClick={() => setReminderTemplate('urgent')}
                  className={`py-1.5 px-2 rounded-lg font-medium text-center border transition-all ${
                    reminderTemplate === 'urgent'
                      ? 'bg-red-600/20 text-red-300 border-red-500 font-bold'
                      : 'border-shop-border text-shop-muted hover:text-shop-text'
                  }`}
                >
                  🔴 Urgent (अति आवश्यक)
                </button>
              </div>
            </div>

            {/* Message Preview Box */}
            <div className="bg-neutral-900 border border-shop-border p-3.5 rounded-lg text-xs font-sans whitespace-pre-line text-neutral-200">
              {reminderMessage}
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-xs text-shop-muted">
                To: <strong className="text-shop-text">{selectedParty.name} ({selectedParty.phone})</strong>
              </span>

              <div className="flex gap-2">
                <button onClick={() => setWhatsAppModalOpen(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  onClick={handleSendWhatsAppReminder}
                  className="btn-primary bg-[#25D366] hover:bg-[#20ba5a] text-black font-bold text-xs"
                >
                  <Share2 size={14} />
                  Send on WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: RECORD PAYMENT ─────────────────────────────────────── */}
      {paymentModalOpen && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="card w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-shop-border pb-3">
              <h3 className="text-base font-bold text-shop-text">
                Record Payment — {selectedParty.name}
              </h3>
              <button onClick={() => setPaymentModalOpen(false)} className="text-shop-muted hover:text-shop-text">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={newPayment.amount}
                  onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
                  placeholder="0.00"
                  className="input-field text-lg font-bold text-green-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Payment Mode</label>
                  <select
                    value={newPayment.payment_mode}
                    onChange={(e) => setNewPayment({ ...newPayment, payment_mode: e.target.value })}
                    className="input-field text-xs py-2"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI / GPay / PhonePe</option>
                    <option value="card">Card / POS</option>
                    <option value="bank">Bank Transfer / NEFT</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={newPayment.payment_date}
                    onChange={(e) => setNewPayment({ ...newPayment, payment_date: e.target.value })}
                    className="input-field text-xs py-2"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">UTR / Reference No</label>
                <input
                  type="text"
                  value={newPayment.reference_no}
                  onChange={(e) => setNewPayment({ ...newPayment, reference_no: e.target.value })}
                  placeholder="Optional UPI Ref or Cheque No"
                  className="input-field text-xs py-2 font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={newPayment.notes}
                  onChange={(e) => setNewPayment({ ...newPayment, notes: e.target.value })}
                  placeholder="e.g. Cleared bill INV-002"
                  className="input-field text-xs py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
                <button type="button" onClick={() => setPaymentModalOpen(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="btn-primary text-xs bg-green-600 hover:bg-green-700">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: ADD SUPPLIER PURCHASE BILL ─────────────────────────── */}
      {purchaseBillModalOpen && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="card w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-shop-border pb-3">
              <h3 className="text-base font-bold text-shop-text">
                Add Purchase Bill — {selectedParty.name}
              </h3>
              <button onClick={() => setPurchaseBillModalOpen(false)} className="text-shop-muted hover:text-shop-text">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPurchaseBill} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Supplier Invoice / Bill No *</label>
                <input
                  type="text"
                  required
                  value={newPurchaseBill.invoice_no}
                  onChange={(e) => setNewPurchaseBill({ ...newPurchaseBill, invoice_no: e.target.value })}
                  placeholder="e.g. DST-2024-884"
                  className="input-field text-sm font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Total Bill Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={newPurchaseBill.total_amount}
                    onChange={(e) => setNewPurchaseBill({ ...newPurchaseBill, total_amount: e.target.value })}
                    placeholder="0.00"
                    className="input-field text-sm font-bold text-green-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-shop-text block mb-1">Paid Now (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newPurchaseBill.paid_amount}
                    onChange={(e) => setNewPurchaseBill({ ...newPurchaseBill, paid_amount: e.target.value })}
                    placeholder="0.00"
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Bill Date</label>
                <input
                  type="date"
                  required
                  value={newPurchaseBill.entry_date}
                  onChange={(e) => setNewPurchaseBill({ ...newPurchaseBill, entry_date: e.target.value })}
                  className="input-field text-xs py-2"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-shop-text block mb-1">Notes / Description</label>
                <input
                  type="text"
                  value={newPurchaseBill.notes}
                  onChange={(e) => setNewPurchaseBill({ ...newPurchaseBill, notes: e.target.value })}
                  placeholder="Items or terms"
                  className="input-field text-xs py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-shop-border">
                <button type="button" onClick={() => setPurchaseBillModalOpen(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="btn-primary text-xs">
                  Save Purchase Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
