import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Search, Plus, Trash2, Printer, Save, RefreshCw,
  CreditCard, Smartphone, CheckCircle2, AlertTriangle, X,
  Share2, ChevronDown, Check, User, Phone, Building,
  Receipt, ArrowRight, DollarSign, Calculator, HelpCircle,
  FileText, FolderOpen
} from 'lucide-react';
import { formatCurrency, formatDate, getLocalDateString } from '../utils/formatters';
import {
  INDIAN_STATES,
  getStateFromGSTIN,
  isInterstateTransaction,
  calculateItemTaxes,
  numberToIndianWords,
  generateWhatsAppMessage
} from '../utils/gstHelper';

// Popular Consumer Finance Companies in India
const FINANCE_PROVIDERS = [
  'Bajaj Finserv',
  'IDFC First Bank',
  'HDB Financial Services',
  'TVS Credit Services',
  'Home Credit India',
  'Samsung Finance+',
  'DMI Finance',
  'Pinelabs EMI',
  'Other Consumer Loan'
];

// Bilingual Terms & Conditions (Line 1: Hindi, Line 2: English)
const BILL_TERMS = [
  {
    hi: '1. बिका हुआ सामान न वापस होगा न बदला जायेगा।',
    en: 'Goods once sold will neither be returned nor exchanged.',
  },
  {
    hi: '2. वारण्टी कम्पनी की विषय वस्तु है, इसके लिए विक्रेता उत्तरदायी नहीं है।',
    en: 'Warranty is the responsibility of the company; the seller is not liable for it.',
  },
  {
    hi: '3. पानी से भीगा, गिरकर टूटा एवं आग से जले हुए सामान वारण्टी के अन्तर्गत मान्य नहीं होगा।',
    en: 'Water-damaged, dropped/broken, or fire-damaged goods will not be covered under warranty.',
  },
  {
    hi: '4. बैट्री एवं चार्जर की गारण्टी व वारण्टी 6 माह है।',
    en: 'Battery and charger carry a 6-month guarantee/warranty.',
  },
  {
    hi: '5. फूली हुई या खुरची हुई बैट्री की कोई गारण्टी व वारण्टी मान्य नहीं है।',
    en: 'Swollen or scratched batteries will not be eligible for any guarantee or warranty.',
  },
  {
    hi: '6. किसी भी कम्पनी का मोबाईल, बैट्री व चार्जर की वारण्टी निर्धारित कम्पनी के सर्विस सेन्टर से मान्य होगा, जिसे ग्राहक को स्वयं सर्विस सेन्टर ले जाकर ठीक कराना होगा।',
    en: 'Warranty for mobile, battery, and charger is valid only at the authorized company service center, where the customer must visit personally.',
  },
  {
    hi: '7. किसी भी वाद-विवाद बलिया न्यायालय के अन्तर्गत होगा।',
    en: 'All disputes are subject to Ballia Court jurisdiction only.',
  },
];

export default function BillingPage() {
  // ─── Store & Configuration State ──────────────────────────────────────────
  const [storeSettings, setStoreSettings] = useState({
    shop_name: 'Mobile Hub & Retail',
    shop_phone: '',
    shop_address: '',
    gst_no: '',
    invoice_prefix: 'INV',
    currency_symbol: '₹',
  });
  const [currentUser, setCurrentUser] = useState({ id: 1, full_name: 'Administrator', role: 'admin' });

  // ─── Customer Details State ───────────────────────────────────────────────
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [isB2B, setIsB2B] = useState(false);
  const [isNonGst, setIsNonGst] = useState(false);
  const [customerId, setCustomerId] = useState(null);
  const [placeOfSupply, setPlaceOfSupply] = useState('27'); // Default to Maharashtra/State
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // ─── Cart & Items State ───────────────────────────────────────────────────
  const [cartItems, setCartItems] = useState([]);
  const [invoiceNo, setInvoiceNo] = useState('INV-0001');
  const [invoiceDate, setInvoiceDate] = useState(() => getLocalDateString());

  // ─── Search & Smart IMEI Auto-Suggest ──────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef(null);

  // ─── Split Payment & Finance State ────────────────────────────────────────
  const [paymentMode, setPaymentMode] = useState('cash'); // 'cash' | 'upi' | 'card' | 'finance' | 'split'
  const [splitPayments, setSplitPayments] = useState({
    cash: 0,
    upi: 0,
    card: 0,
    financeAmount: 0,
    financeDownPayment: 0,
    credit: 0,
  });
  const [cashTendered, setCashTendered] = useState('');
  const [upiRefNo, setUpiRefNo] = useState('');
  const [cardRefNo, setCardRefNo] = useState('');
  const [financeCompany, setFinanceCompany] = useState(FINANCE_PROVIDERS[0]);
  const [financeRefNo, setFinanceRefNo] = useState('');
  const [billDiscount, setBillDiscount] = useState(0);
  const [billNotes, setBillNotes] = useState('');
  const [markAsSold, setMarkAsSold] = useState(true);

  // ─── Modals State ─────────────────────────────────────────────────────────
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [savedInvoiceData, setSavedInvoiceData] = useState(null);
  const [savedPdfPath, setSavedPdfPath] = useState('');
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printLayout, setPrintLayout] = useState('thermal'); // 'thermal' | 'a4'
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ─── 1. Load Settings, User & Next Invoice Number ─────────────────────────
  useEffect(() => {
    async function init() {
      // Load current user
      try {
        const u = localStorage.getItem('pos_user') || localStorage.getItem('user');
        if (u) setCurrentUser(JSON.parse(u));
      } catch (e) {}

      // Load Settings
      if (window.electronAPI?.settings) {
        try {
          const s = await window.electronAPI.settings.getAll();
          if (s && typeof s === 'object') {
            setStoreSettings((prev) => ({ ...prev, ...s }));
            if (s.gst_no && s.gst_no.length >= 2) {
              setPlaceOfSupply(s.gst_no.slice(0, 2));
            }
          }
        } catch (e) {}
      }

      // Load Next Invoice Number
      if (window.electronAPI?.invoice?.getNextNumber) {
        try {
          const nextInv = await window.electronAPI.invoice.getNextNumber();
          if (nextInv) setInvoiceNo(nextInv);
        } catch (e) {}
      }
    }
    init();
  }, []);

  // ─── 2. Global POS Keyboard Shortcuts (F2, F3, F4, F7, Escape) ────────────
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleResetBill();
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleSaveInvoice(false);
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleSaveInvoice(true);
      } else if (e.key === 'F7' || (e.key === '/' && document.activeElement?.tagName !== 'INPUT')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // ─── 3. Customer Auto-Search by Phone ─────────────────────────────────────
  useEffect(() => {
    if (customerPhone.trim().length >= 3 && window.electronAPI?.db) {
      const timer = setTimeout(async () => {
        try {
          const rows = await window.electronAPI.db.query(
            'SELECT id, name, phone, address, gstin FROM customers WHERE phone LIKE ? LIMIT 5',
            [`%${customerPhone.trim()}%`]
          );
          setCustomerSuggestions(rows || []);
          setShowCustomerDropdown((rows || []).length > 0);
        } catch (e) {}
      }, 200);
      return () => clearTimeout(timer);
    } else {
      setCustomerSuggestions([]);
      setShowCustomerDropdown(false);
    }
  }, [customerPhone]);

  const selectCustomer = (cust) => {
    setCustomerId(cust.id);
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone);
    setCustomerAddress(cust.address || '');
    if (cust.gstin) {
      setCustomerGstin(cust.gstin);
      setIsB2B(true);
      const st = getStateFromGSTIN(cust.gstin);
      if (st) setPlaceOfSupply(st.code);
    }
    setShowCustomerDropdown(false);
  };

  // ─── 4. Smart IMEI & Product Auto-Suggest Search ──────────────────────────
  const queryInventoryItems = useCallback(async (rawQuery) => {
    const query = rawQuery.trim();
    if (!query || query.length < 2 || !window.electronAPI?.db) return [];
    const q = `%${query}%`;
    const handsets = await window.electronAPI.db.query(
      `SELECT 
        id, brand, model, ram, storage, color, 
        imei1, imei2, selling_price, gst_percent, hsn_code,
        'imei' as item_type, status
       FROM imei_inventory
       WHERE status = 'available'
         AND (
           imei1 LIKE ? 
           OR (imei2 IS NOT NULL AND imei2 LIKE ?) 
           OR model LIKE ? 
           OR brand LIKE ?
           OR (brand || ' ' || model) LIKE ?
         )
       ORDER BY created_at DESC LIMIT 12`,
      [q, q, q, q, q]
    );

    const products = await window.electronAPI.db.query(
      `SELECT 
        id, name, brand, category, barcode, 
        selling_price, stock_qty, gst_percent, hsn_code,
        'product' as item_type
       FROM products
       WHERE (
         name LIKE ?
         OR barcode LIKE ?
         OR brand LIKE ?
         OR (COALESCE(brand, '') || ' ' || name) LIKE ?
       )
         AND COALESCE(stock_qty, 0) > 0
       ORDER BY id DESC LIMIT 12`,
      [q, q, q, q]
    );

    return [...(handsets || []), ...(products || [])];
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query || query.length < 2 || !window.electronAPI?.db) {
      setSearchResults([]);
      setSearchOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const combined = await queryInventoryItems(query);
        setSearchResults(combined);
        setSearchOpen(combined.length > 0);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setSearchLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [searchQuery, queryInventoryItems]);

  // Handle Barcode Scanner / Enter key in Item Search
  const handleSearchKeyDown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = searchQuery.trim();
      let results = searchResults;
      if (trimmed.length >= 2) {
        try {
          results = await queryInventoryItems(trimmed);
        } catch {}
      }
      if (results.length > 0) {
        addItemToCart(results[0]);
        setSearchQuery('');
        setSearchResults([]);
        setSearchOpen(false);
      }
    }
  };

  // ─── 5. Cart Management ───────────────────────────────────────────────────
  const addItemToCart = (item) => {
    if (item.item_type === 'imei') {
      // Check if this specific IMEI is already in cart
      const exists = cartItems.some((c) => c.imeiId === item.id || c.imeiNo === item.imei1);
      if (exists) {
        showToast('This IMEI handset is already in the cart', 'error');
        return;
      }

      const cartItem = {
        cartId: `imei-${item.id}`,
        itemType: 'imei',
        imeiId: item.id,
        productId: null,
        name: `${item.brand} ${item.model} (${item.ram ? item.ram + '/' : ''}${item.storage || ''})`,
        variant: `${item.color || ''}`,
        imeiNo: item.imei1,
        imei2No: item.imei2 || null,
        hsnCode: item.hsn_code || '8517',
        gstPercent: Number(item.gst_percent) || 18,
        qty: 1,
        unitPrice: Number(item.selling_price) || 0,
        discount: 0,
        totalPrice: Number(item.selling_price) || 0,
      };

      setCartItems((prev) => [cartItem, ...prev]);
      showToast(`Added: ${cartItem.name} [IMEI: ${item.imei1.slice(-4)}]`);
    } else {
      // Accessory Product
      const existingIndex = cartItems.findIndex((c) => c.productId === item.id);
      if (existingIndex >= 0) {
        // Increase qty
        const updated = [...cartItems];
        if (updated[existingIndex].qty >= item.stock_qty) {
          showToast(`Max available stock reached (${item.stock_qty})`, 'error');
          return;
        }
        updated[existingIndex].qty += 1;
        updated[existingIndex].totalPrice =
          (updated[existingIndex].qty * updated[existingIndex].unitPrice) - updated[existingIndex].discount;
        setCartItems(updated);
        showToast(`Increased qty for ${item.name}`);
      } else {
        const cartItem = {
          cartId: `prod-${item.id}`,
          itemType: 'product',
          imeiId: null,
          productId: item.id,
          name: item.name,
          variant: item.brand || item.category,
          imeiNo: null,
          imei2No: null,
          hsnCode: item.hsn_code || '8504',
          gstPercent: Number(item.gst_percent) || 18,
          qty: 1,
          unitPrice: Number(item.selling_price) || 0,
          discount: 0,
          totalPrice: Number(item.selling_price) || 0,
          maxStock: item.stock_qty,
        };
        setCartItems((prev) => [cartItem, ...prev]);
        showToast(`Added: ${item.name}`);
      }
    }
    setSearchQuery('');
    setSearchOpen(false);
  };

  const updateCartQty = (cartId, newQty) => {
    setCartItems((prev) =>
      prev.map((c) => {
        if (c.cartId === cartId) {
          if (c.itemType === 'imei') return c; // IMEI qty is strictly 1
          const q = Math.max(1, Math.min(newQty, c.maxStock || 999));
          const total = (q * c.unitPrice) - c.discount;
          return { ...c, qty: q, totalPrice: total };
        }
        return c;
      })
    );
  };

  const updateItemDiscount = (cartId, discountAmount) => {
    const disc = Math.max(0, Number(discountAmount) || 0);
    setCartItems((prev) =>
      prev.map((c) => {
        if (c.cartId === cartId) {
          const total = Math.max(0, (c.qty * c.unitPrice) - disc);
          return { ...c, discount: disc, totalPrice: total };
        }
        return c;
      })
    );
  };

  const removeFromCart = (cartId) => {
    setCartItems((prev) => prev.filter((c) => c.cartId !== cartId));
  };

  // ─── 6. GST Calculation & Inter-State Determination ───────────────────────
  const isInterstate = useMemo(() => {
    return isInterstateTransaction(storeSettings.gst_no, customerGstin, placeOfSupply);
  }, [storeSettings.gst_no, customerGstin, placeOfSupply]);

  const { subtotalTaxable, totalCgst, totalSgst, totalIgst, totalTax, grandTotal } = useMemo(() => {
    let subtotal = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let grossTotal = 0;

    cartItems.forEach((item) => {
      grossTotal += item.totalPrice;
      const taxes = calculateItemTaxes(item.totalPrice, item.gstPercent, isInterstate);
      subtotal += taxes.taxableValue;
      cgst += taxes.cgstAmount;
      sgst += taxes.sgstAmount;
      igst += taxes.igstAmount;
    });

    const netGrand = Math.max(0, grossTotal - (Number(billDiscount) || 0));
    const fullTax = isNonGst ? 0 : (isInterstate ? igst : (cgst + sgst));

    return {
      subtotalTaxable: isNonGst ? netGrand : subtotal,
      totalCgst: isNonGst ? 0 : cgst,
      totalSgst: isNonGst ? 0 : sgst,
      totalIgst: isNonGst ? 0 : igst,
      totalTax: fullTax,
      grandTotal: Math.round(netGrand),
    };
  }, [cartItems, isInterstate, billDiscount, isNonGst]);

  // Keep split payment cash/upi in sync if not in multi-split mode
  useEffect(() => {
    if (paymentMode === 'cash') {
      setSplitPayments({ cash: grandTotal, upi: 0, card: 0, financeAmount: 0, financeDownPayment: 0, credit: 0 });
    } else if (paymentMode === 'upi') {
      setSplitPayments({ cash: 0, upi: grandTotal, card: 0, financeAmount: 0, financeDownPayment: 0, credit: 0 });
    } else if (paymentMode === 'card') {
      setSplitPayments({ cash: 0, upi: 0, card: grandTotal, financeAmount: 0, financeDownPayment: 0, credit: 0 });
    } else if (paymentMode === 'finance') {
      const down = Math.round(grandTotal * 0.2); // Suggest 20% down payment
      const loan = grandTotal - down;
      setSplitPayments({ cash: 0, upi: 0, card: 0, financeAmount: loan, financeDownPayment: down, credit: 0 });
    }
  }, [grandTotal, paymentMode]);

  // Split Payment totals
  const totalAllocatedPayment =
    Number(splitPayments.cash || 0) +
    Number(splitPayments.upi || 0) +
    Number(splitPayments.card || 0) +
    Number(splitPayments.financeAmount || 0) +
    Number(splitPayments.financeDownPayment || 0) +
    Number(splitPayments.credit || 0);

  const balanceDifference = grandTotal - totalAllocatedPayment;
  const cashChange = Number(cashTendered) > splitPayments.cash ? Number(cashTendered) - splitPayments.cash : 0;

  // ─── 7. Save Invoice & Mark Sold In SQLite ─────────────────────────────────
  const handleSaveInvoice = async (openPrint = true) => {
    if (cartItems.length === 0) {
      showToast('Cart is empty. Add items or scan IMEI first.', 'error');
      return;
    }
    if (Math.abs(balanceDifference) > 1 && paymentMode === 'split') {
      showToast(`Payment mismatch! Remaining ₹${balanceDifference} to allocate.`, 'error');
      return;
    }
    if (!window.electronAPI?.db) {
      showToast('Database connection unavailable', 'error');
      return;
    }

    setSavingInvoice(true);
    try {
      // 1. Create or ensure customer exists if phone provided
      let finalCustId = customerId;
      if (customerPhone.trim() && !finalCustId) {
        const exist = await window.electronAPI.db.get(
          'SELECT id FROM customers WHERE phone = ?',
          [customerPhone.trim()]
        );
        if (exist) {
          finalCustId = exist.id;
        } else {
          const insertCust = await window.electronAPI.db.run(
            'INSERT INTO customers (name, phone, address, gstin) VALUES (?, ?, ?, ?)',
            [customerName.trim(), customerPhone.trim(), customerAddress.trim() || null, customerGstin.trim() || null]
          );
          finalCustId = insertCust.lastInsertRowid;
        }
      }

      // Calculate effective payments based on mode and cash tendered
      const tendered = cashTendered !== '' && !isNaN(Number(cashTendered)) ? Number(cashTendered) : null;
      let effectivePaid = grandTotal;
      let effectiveDue = 0;
      let effectiveCash = 0;
      let effectiveUpi = 0;
      let effectiveCard = 0;

      if (paymentMode === 'cash') {
        if (tendered !== null && tendered < grandTotal) {
          effectivePaid = tendered;
          effectiveDue = grandTotal - tendered;
          effectiveCash = tendered;
        } else {
          effectivePaid = grandTotal;
          effectiveDue = 0;
          effectiveCash = grandTotal;
        }
      } else if (paymentMode === 'upi') {
        effectivePaid = grandTotal;
        effectiveDue = 0;
        effectiveUpi = grandTotal;
      } else if (paymentMode === 'card') {
        effectivePaid = grandTotal;
        effectiveDue = 0;
        effectiveCard = grandTotal;
      } else if (paymentMode === 'credit') {
        effectivePaid = 0;
        effectiveDue = grandTotal;
      } else if (paymentMode === 'finance') {
        effectivePaid = Number(splitPayments.financeDownPayment) || 0;
        effectiveDue = 0;
      } else if (paymentMode === 'split') {
        effectiveDue = Number(splitPayments.credit) || 0;
        effectivePaid = Math.max(0, grandTotal - effectiveDue);
        effectiveCash = Number(splitPayments.cash) || 0;
        effectiveUpi = Number(splitPayments.upi) || 0;
        effectiveCard = Number(splitPayments.card) || 0;
      }

      // 2. Ensure unique and fresh invoice number before insert
      let finalInvoiceNo = invoiceNo;
      try {
        if (window.electronAPI?.invoice?.getNextNumber) {
          const fresh = await window.electronAPI.invoice.getNextNumber();
          if (fresh) finalInvoiceNo = fresh;
        }
        const existing = await window.electronAPI.db.get(
          'SELECT id FROM sales_invoices WHERE invoice_no = ?',
          [finalInvoiceNo]
        );
        if (existing) {
          const allInvs = await window.electronAPI.db.query('SELECT invoice_no FROM sales_invoices');
          let maxN = 0;
          let pfx = 'INV';
          for (const row of (allInvs || [])) {
            if (row.invoice_no) {
              const match = row.invoice_no.match(/^(.*?)-?(\d+)$/);
              if (match) {
                pfx = match[1] || 'INV';
                const n = parseInt(match[2], 10);
                if (n > maxN) maxN = n;
              }
            }
          }
          finalInvoiceNo = `${pfx}-${String(maxN + 1).padStart(4, '0')}`;
        }
      } catch (e) {
        console.error('Invoice num generation check:', e);
      }
      setInvoiceNo(finalInvoiceNo);

      // 3. Insert into sales_invoices
      const invoiceInsert = await window.electronAPI.db.run(
        `INSERT INTO sales_invoices (
          invoice_no, invoice_date, customer_id, customer_name, customer_phone,
          customer_gstin, customer_address, place_of_supply, is_interstate,
          subtotal, discount_amount, gst_amount, cgst_amount, sgst_amount, igst_amount,
          total_amount, paid_amount, balance_due, payment_mode,
          cash_paid, upi_paid, card_paid, finance_amount, finance_company,
          finance_downpayment, finance_ref_no, credit_amount, upi_ref_no, card_ref_no,
          notes, created_by
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?
        )`,
        [
          finalInvoiceNo,
          invoiceDate,
          finalCustId,
          customerName.trim(),
          customerPhone.trim() || null,
          customerGstin.trim() || null,
          customerAddress.trim() || null,
          placeOfSupply,
          isInterstate ? 1 : 0,
          subtotalTaxable,
          Number(billDiscount) || 0,
          totalTax,
          totalCgst,
          totalSgst,
          totalIgst,
          grandTotal,
          effectivePaid,
          effectiveDue,
          paymentMode === 'cash' && effectiveDue > 0 ? 'mixed' : paymentMode,
          effectiveCash,
          effectiveUpi,
          effectiveCard,
          splitPayments.financeAmount || 0,
          paymentMode === 'finance' || splitPayments.financeAmount > 0 ? financeCompany : null,
          splitPayments.financeDownPayment || 0,
          financeRefNo.trim() || null,
          effectiveDue,
          upiRefNo.trim() || null,
          cardRefNo.trim() || null,
          billNotes.trim() || null,
          currentUser.id || 1,
        ]
      );

      const invoiceId = invoiceInsert.lastInsertRowid;

      // 3. Insert invoice_items and update IMEI/Product stock
      for (const item of cartItems) {
        const itemTax = calculateItemTaxes(item.totalPrice, item.gstPercent, isInterstate);

        await window.electronAPI.db.run(
          `INSERT INTO invoice_items (
            invoice_id, item_type, product_id, imei_id,
            item_name, imei_no, imei2_no, quantity,
            unit_price, discount, gst_percent, total_price,
            hsn_code, taxable_value, cgst_amount, sgst_amount, igst_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId,
            item.itemType,
            item.productId || null,
            item.imeiId || null,
            item.name,
            item.imeiNo || null,
            item.imei2No || null,
            item.qty,
            item.unitPrice,
            item.discount,
            item.gstPercent,
            item.totalPrice,
            item.hsnCode || (item.itemType === 'imei' ? '8517' : '8504'),
            itemTax.taxableValue,
            itemTax.cgstAmount,
            itemTax.sgstAmount,
            itemTax.igstAmount,
          ]
        );

        // Mark Handset as SOLD in imei_inventory if markAsSold enabled
        if (markAsSold && item.itemType === 'imei' && item.imeiId) {
          await window.electronAPI.db.run(
            `UPDATE imei_inventory 
             SET status = 'sold', sold_invoice_id = ?, sold_date = ?, updated_at = datetime('now','localtime') 
             WHERE id = ?`,
            [invoiceId, invoiceDate, item.imeiId]
          );
        }

        // Decrement Product stock if markAsSold enabled
        if (markAsSold && item.itemType === 'product' && item.productId) {
          await window.electronAPI.db.run(
            `UPDATE products 
             SET stock_qty = MAX(0, COALESCE(stock_qty, 0) - ?), updated_at = datetime('now','localtime') 
             WHERE id = ?`,
            [item.qty, item.productId]
          );
        }
      }

      // 4. Record Payment in payments table if any paid
      if (effectivePaid > 0) {
        await window.electronAPI.db.run(
          `INSERT INTO payments (
            payment_date, party_type, party_id, party_name,
            amount, payment_mode, reference_no, invoice_id, notes
          ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceDate,
            finalCustId || 0,
            customerName,
            effectivePaid,
            paymentMode === 'cash' ? 'cash' : paymentMode,
            upiRefNo || cardRefNo || financeRefNo || finalInvoiceNo,
            invoiceId,
            `POS Sale: ${finalInvoiceNo}`
          ]
        );
      }

      // Store data for Print and WhatsApp share
      const invoicePayload = {
        invoiceId,
        invoiceNo: finalInvoiceNo,
        invoiceDate: formatDate(invoiceDate),
        store: storeSettings,
        customer: {
          name: customerName,
          phone: customerPhone,
          address: customerAddress,
          gstin: customerGstin,
          isB2B,
          state: INDIAN_STATES.find((s) => s.code === placeOfSupply)?.name || placeOfSupply,
        },
        items: cartItems,
        isInterstate,
        isNonGst,
        subtotalTaxable,
        totalCgst,
        totalSgst,
        totalIgst,
        totalTax,
        billDiscount,
        grandTotal,
        paymentMode,
        paidAmount: effectivePaid,
        balanceDue: effectiveDue,
        effectiveCash,
        effectiveUpi,
        effectiveCard,
        splitPayments: {
          ...splitPayments,
          cash: effectiveCash,
          credit: effectiveDue,
        },
        cashTendered,
        cashChange,
        financeCompany,
        financeRefNo,
        upiRefNo,
        cardRefNo,
      };

      setSavedInvoiceData(invoicePayload);
      setSavedPdfPath('');
      // Automatically archive PDF locally in Documents\MobileShopPOS\Invoices
      saveInvoicePdf(invoicePayload, false);
      showToast(`Invoice ${finalInvoiceNo} saved successfully!`);

      // Immediately prepare next invoice number for state
      if (window.electronAPI?.invoice?.getNextNumber) {
        window.electronAPI.invoice.getNextNumber().then((n) => {
          if (n) setInvoiceNo(n);
        });
      }

      if (openPrint) {
        setPrintModalOpen(true);
      } else {
        handleResetBill();
      }
    } catch (err) {
      console.error(err);
      showToast('Error saving invoice: ' + err.message, 'error');
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleResetBill = () => {
    setCartItems([]);
    setCustomerPhone('');
    setCustomerName('Walk-in Customer');
    setCustomerAddress('');
    setCustomerGstin('');
    setIsB2B(false);
    setIsNonGst(false);
    setCustomerId(null);
    setBillDiscount(0);
    setBillNotes('');
    setCashTendered('');
    setUpiRefNo('');
    setCardRefNo('');
    setFinanceRefNo('');
    setPaymentMode('cash');
    setMarkAsSold(true);
    setInvoiceDate(getLocalDateString());

    // Fetch next invoice number
    if (window.electronAPI?.invoice?.getNextNumber) {
      window.electronAPI.invoice.getNextNumber().then((num) => {
        if (num) setInvoiceNo(num);
      });
    }
  };

  // ─── 8. Local PDF Archiving & WhatsApp Sharing ────────────────────────────
  const buildInvoicePdfHtml = (inv) => {
    const nonGst = !!inv.isNonGst;
    const itemsRows = (inv.items || []).map((it, idx) => {
      const tax = calculateItemTaxes(it.totalPrice, it.gstPercent, inv.isInterstate);
      const imeiText = it.imeiNo ? `<div style="font-size:10px;color:#000;font-weight:700;font-family:monospace;margin-top:2px;">IMEI 1: ${it.imeiNo}${it.imei2No ? ` | IMEI 2: ${it.imei2No}` : ''}</div>` : '';
      return `
        <tr>
          <td style="padding:6px;border:1px solid #000;font-weight:700;">${idx + 1}</td>
          <td style="padding:6px;border:1px solid #000;"><strong style="color:#000;">${it.name}</strong>${imeiText}</td>
          ${!nonGst ? `<td style="padding:6px;border:1px solid #000;font-family:monospace;font-weight:600;">${it.hsnCode || '8517'}</td>` : ''}
          <td style="padding:6px;border:1px solid #000;text-align:center;font-weight:700;">${it.qty}</td>
          <td style="padding:6px;border:1px solid #000;text-align:right;font-weight:600;">₹${Number(it.unitPrice || 0).toLocaleString('en-IN')}</td>
          ${!nonGst ? `
            <td style="padding:6px;border:1px solid #000;text-align:right;font-weight:600;">₹${tax.taxableValue.toFixed(2)}</td>
            ${!inv.isInterstate
              ? `<td style="padding:6px;border:1px solid #000;text-align:right;font-weight:600;">₹${tax.cgstAmount.toFixed(2)}</td>
                 <td style="padding:6px;border:1px solid #000;text-align:right;font-weight:600;">₹${tax.sgstAmount.toFixed(2)}</td>`
              : `<td style="padding:6px;border:1px solid #000;text-align:right;font-weight:600;">₹${tax.igstAmount.toFixed(2)}</td>`
            }
          ` : ''}
          <td style="padding:6px;border:1px solid #000;text-align:right;font-weight:800;">₹${Number(it.totalPrice || 0).toLocaleString('en-IN')}</td>
        </tr>`;
    }).join('');

    const termsHtml = BILL_TERMS.map((t) => `
      <div style="margin-bottom:4px;">
        <div style="font-weight:700;color:#000;">${t.hi}</div>
        <div style="font-weight:600;color:#111;padding-left:10px;">${t.en}</div>
      </div>
    `).join('');

    const paidAmt = inv.paidAmount ?? (inv.grandTotal - (inv.splitPayments?.credit || 0));
    const dueAmt = inv.balanceDue ?? (inv.splitPayments?.credit || 0);

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"><title>${inv.invoiceNo}</title>
<style>
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #000; }
  .page-wrap { width: 100%; min-height: 277mm; padding: 4px; margin: 0 auto; background: #fff; display: flex; flex-direction: column; }
  .outer-border { width: 100%; flex: 1; border: 2.5px solid #000; padding: 4px; display: flex; flex-direction: column; }
  .inner-border { width: 100%; flex: 1; border: 1px solid #000; padding: 14px 18px; display: flex; flex-direction: column; }
  .items-box { flex: 1; min-height: 240px; border: 1.5px solid #000; margin-bottom: 10px; display: flex; flex-direction: column; }
  .items-table { width: 100%; height: 100%; border-collapse: collapse; font-size: 11px; }
  .items-table th { background: #f0f0f0; border-bottom: 1.5px solid #000; border-right: 1px solid #000; padding: 6px; text-transform: uppercase; font-size: 10px; color: #000; }
  .items-table th:last-child, .items-table td:last-child { border-right: none; }
  .items-table td { border-right: 1px solid #000; padding: 6px; vertical-align: top; }
  .items-table tr.filler-row { height: 100%; }
</style>
</head>
<body>
<div class="page-wrap">
<div class="outer-border">
<div class="inner-border">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px;">
    <div>
      <h1 style="margin:0;font-size:21px;font-weight:900;text-transform:uppercase;color:#000;">${inv.store?.shop_name || 'Mobile Shop'}</h1>
      ${inv.store?.shop_address ? `<p style="margin:2px 0;font-weight:600;color:#000;">${inv.store.shop_address}</p>` : ''}
      ${inv.store?.shop_phone ? `<p style="margin:2px 0;font-weight:700;color:#000;">Phone: ${inv.store.shop_phone}</p>` : ''}
      ${!nonGst && inv.store?.gst_no ? `<p style="margin:2px 0;font-weight:800;color:#000;">GSTIN: ${inv.store.gst_no}</p>` : ''}
    </div>
    <div style="text-align:right;">
      <span style="background:#000;color:#fff;padding:4px 10px;font-weight:800;font-size:11px;display:inline-block;margin-bottom:5px;">
        ${nonGst ? 'RETAIL BILL / CASH MEMO' : 'TAX INVOICE'}
      </span>
      <p style="margin:2px 0;font-weight:800;font-family:monospace;font-size:13.5px;color:#000;">Invoice No: ${inv.invoiceNo}</p>
      <p style="margin:2px 0;font-weight:700;color:#000;">Date: ${inv.invoiceDate}</p>
      ${!nonGst ? `<p style="margin:2px 0;font-weight:700;color:#000;">Place of Supply: ${inv.customer?.state || ''}</p>` : ''}
    </div>
  </div>

  <div style="display:flex;justify-content:space-between;border:1.5px solid #000;padding:8px 10px;margin-bottom:10px;">
    <div>
      <div style="font-size:10px;font-weight:800;color:#000;text-transform:uppercase;">Billed To (Customer):</div>
      <div style="font-size:13.5px;font-weight:800;margin-top:2px;color:#000;">${inv.customer?.name || 'Walk-in Customer'}</div>
      <div style="font-weight:700;color:#000;">Phone: ${inv.customer?.phone || 'N/A'}</div>
      ${inv.customer?.address ? `<div style="font-weight:700;color:#000;">Address: ${inv.customer.address}</div>` : ''}
    </div>
    ${!nonGst ? `
    <div style="text-align:right;">
      <div style="font-size:10px;font-weight:800;color:#000;text-transform:uppercase;">Customer GSTIN / Type:</div>
      <div style="font-weight:800;font-family:monospace;margin-top:2px;color:#000;">${inv.customer?.gstin || 'Unregistered Consumer (B2C)'}</div>
      <div style="font-weight:700;color:#000;">Invoice Type: ${inv.customer?.isB2B ? 'B2B Commercial' : 'B2C Retail'}</div>
    </div>` : ''}
  </div>

  <div class="items-box">
  <table class="items-table">
    <thead>
      <tr>
        <th style="text-align:left;width:28px;">#</th>
        <th style="text-align:left;">Item &amp; IMEI Details</th>
        ${!nonGst ? `<th style="text-align:left;width:52px;">HSN</th>` : ''}
        <th style="text-align:center;width:36px;">Qty</th>
        <th style="text-align:right;width:68px;">Rate</th>
        ${!nonGst ? `
          <th style="text-align:right;width:72px;">Taxable</th>
          ${!inv.isInterstate
            ? `<th style="text-align:right;width:66px;">CGST</th>
               <th style="text-align:right;width:66px;">SGST</th>`
            : `<th style="text-align:right;width:68px;">IGST</th>`
          }
        ` : ''}
        <th style="text-align:right;width:72px;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemsRows}
      <tr class="filler-row">
        <td></td><td></td>${!nonGst ? '<td></td>' : ''}<td></td><td></td>${!nonGst ? (!inv.isInterstate ? '<td></td><td></td><td></td>' : '<td></td><td></td>') : ''}<td></td>
      </tr>
    </tbody>
  </table>
  </div>

  <div style="display:flex;justify-content:space-between;gap:14px;align-items:flex-start;">
    <div style="flex:1;">
      <p style="margin:0 0 2px;font-weight:800;color:#000;">Amount in Words:</p>
      <p style="margin:0 0 7px;padding:6px 8px;border:1px solid #000;font-weight:800;color:#000;">${numberToIndianWords(inv.grandTotal)}</p>
      <div style="font-size:9.5px;color:#000;line-height:1.3;border:1px solid #000;padding:7px 8px;">
        <p style="margin:0 0 3px;font-weight:800;text-decoration:underline;">नियम व शर्तें / Terms &amp; Conditions:</p>
        ${termsHtml}
        <p style="margin:5px 0 0;font-weight:800;">उपरोक्त बातें मुझे मान्य है - / I agree to the above terms -</p>
      </div>
    </div>
    <div style="width:255px;border:1.5px solid #000;padding:9px 10px;color:#000;">
      ${!nonGst ? `
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:600;"><span>Total Taxable Amount:</span><span>₹${Number(inv.subtotalTaxable || 0).toFixed(2)}</span></div>
        ${!inv.isInterstate
          ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:600;"><span>Central Tax (CGST):</span><span>₹${Number(inv.totalCgst || 0).toFixed(2)}</span></div>
             <div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:600;"><span>State Tax (SGST):</span><span>₹${Number(inv.totalSgst || 0).toFixed(2)}</span></div>`
          : `<div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:600;"><span>Integrated Tax (IGST):</span><span>₹${Number(inv.totalIgst || 0).toFixed(2)}</span></div>`
        }
      ` : ''}
      ${inv.billDiscount > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:700;"><span>Discount:</span><span>-₹${inv.billDiscount}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:900;border-top:1.5px solid #000;padding-top:5px;margin-top:5px;">
        <span>Grand Total:</span><span>₹${Number(inv.grandTotal || 0).toLocaleString('en-IN')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;border-top:1px solid #000;padding-top:5px;margin-top:5px;font-weight:800;">
        <span>Amount Received:</span><span>₹${Number(paidAmt || 0).toLocaleString('en-IN')}</span>
      </div>
      ${dueAmt > 0 ? `
        <div style="display:flex;justify-content:space-between;border-top:1px solid #000;padding-top:5px;margin-top:5px;font-weight:900;">
          <span>Balance Due:</span><span>₹${Number(dueAmt || 0).toLocaleString('en-IN')}</span>
        </div>` : ''
      }
    </div>
  </div>

  <div style="display:flex;justify-content:space-between;margin-top:44px;margin-bottom:14px;font-size:11px;font-weight:800;color:#000;">
    <div style="width:190px;text-align:center;border-top:1.5px solid #000;padding-top:5px;">हस्ताक्षर क्रेता / Customer Signature</div>
    <div style="width:220px;text-align:center;border-top:1.5px solid #000;padding-top:5px;">For <strong>${inv.store?.shop_name || 'Mobile Shop'}</strong><br><span style="font-size:10px;font-weight:700;">(Authorized Signatory)</span></div>
  </div>
</div>
</div>
</div>
</body>
</html>`;
  };

  const saveInvoicePdf = async (inv, copyToClipboard = false) => {
    if (!inv || !window.electronAPI?.invoice?.savePdf) return null;
    try {
      const htmlContent = buildInvoicePdfHtml(inv);
      const res = await window.electronAPI.invoice.savePdf({
        invoiceNo: inv.invoiceNo,
        customerName: inv.customer?.name || 'Customer',
        htmlContent,
        copyToClipboard,
      });
      if (res?.filePath) setSavedPdfPath(res.filePath);
      return res;
    } catch (e) {
      console.error('PDF Save Error:', e);
      return null;
    }
  };

  const handleWhatsAppShare = async () => {
    if (!savedInvoiceData) return;
    const phone = (savedInvoiceData.customer.phone || '').replace(/\D/g, '');
    if (!phone || phone.length < 10) {
      showToast('Valid customer phone number required to send WhatsApp', 'error');
      return;
    }

    // 1. Save PDF locally and copy PDF file to Windows Clipboard for instant Ctrl+V
    const pdfRes = await saveInvoicePdf(savedInvoiceData, true);

    const cleanPhone = phone.length === 10 ? `91${phone}` : phone;
    const paymentModeSummary =
      savedInvoiceData.paymentMode === 'cash'
        ? 'Cash'
        : savedInvoiceData.paymentMode === 'upi'
        ? `UPI (${savedInvoiceData.upiRefNo || 'Online'})`
        : savedInvoiceData.paymentMode === 'card'
        ? 'Card'
        : savedInvoiceData.paymentMode === 'finance'
        ? `${savedInvoiceData.financeCompany} Loan`
        : 'Split Payment';

    const message = generateWhatsAppMessage({
      shopName: savedInvoiceData.store.shop_name,
      shopPhone: savedInvoiceData.store.shop_phone,
      invoiceNo: savedInvoiceData.invoiceNo,
      invoiceDate: savedInvoiceData.invoiceDate,
      customerName: savedInvoiceData.customer.name,
      items: savedInvoiceData.items,
      subtotal: savedInvoiceData.subtotalTaxable,
      discount: savedInvoiceData.billDiscount,
      grandTotal: savedInvoiceData.grandTotal,
      paymentModes: paymentModeSummary,
    });

    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

    if (window.electronAPI?.shell?.openExternal) {
      window.electronAPI.shell.openExternal(url);
    } else {
      window.open(url, '_blank');
    }
    if (pdfRes?.copiedToClipboard) {
      showToast('PDF सेव और कॉपी हो गया! WhatsApp में Ctrl+V दबाकर भेजें।');
    } else if (pdfRes?.filePath) {
      showToast('PDF सेव हो गया और WhatsApp खुल रहा है।');
    } else {
      showToast('Opening WhatsApp with invoice message...');
    }
  };

  return (
    <div className="p-4 space-y-4 max-w-[1600px] mx-auto text-shop-text">
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg border shadow-xl text-sm font-medium ${
          toast.type === 'error' ? 'bg-red-900/90 text-red-200 border-red-500/50' : 'bg-green-900/90 text-green-200 border-green-500/50'
        }`}>
          {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          {toast.message}
        </div>
      )}

      {/* POS Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-shop-card border border-shop-border p-3.5 rounded-xl">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Receipt className="text-primary-400" size={24} />
            <div>
              <span className="text-xs text-shop-muted">Tax Invoice</span>
              <p className="text-base font-bold font-mono text-primary-300">{invoiceNo}</p>
            </div>
          </div>

          <div className="h-8 w-px bg-shop-border hidden sm:block" />

          <div>
            <span className="text-xs text-shop-muted">Billing Date</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="bg-transparent text-sm font-semibold text-shop-text focus:outline-none block"
            />
          </div>

          <div className="h-8 w-px bg-shop-border hidden sm:block" />

          {/* Tax Classification & Bill Type Switch */}
          <div className="flex items-center gap-3">
            <div className="flex bg-shop-bg border border-shop-border rounded-lg p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setIsNonGst(false)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  !isNonGst ? 'bg-primary-600 text-white' : 'text-shop-muted hover:text-shop-text'
                }`}
              >
                GST Bill
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsNonGst(true);
                  setIsB2B(false);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  isNonGst ? 'bg-amber-600 text-white' : 'text-shop-muted hover:text-shop-text'
                }`}
              >
                Without GST
              </button>
            </div>
            {!isNonGst && (
              <div className="hidden md:block">
                <span className="text-xs text-shop-muted">Tax Regime</span>
                <p className="text-xs font-semibold text-amber-300">
                  {isInterstate ? 'Inter-State (IGST 18%)' : 'Intra-State (CGST 9% + SGST 9%)'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Keyboard Shortcut Hints */}
        <div className="flex items-center gap-2 text-xs">
          <span className="kbd">F2 New Bill</span>
          <span className="kbd">F3 Quick Save</span>
          <span className="kbd bg-primary-600 text-white font-bold">F4 Save & Print</span>
          <span className="kbd">F7 Search</span>
        </div>
      </div>

      {/* Main Billing Grid: 60% Left (Items & Cart) | 40% Right (GST & Payment) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* ─── LEFT PANEL (7 Cols): Search, Customer, Cart ─────────────────── */}
        <div className="lg:col-span-7 space-y-4">
          {/* Customer Intake & B2B GSTIN */}
          <div className="card p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-primary-400 flex items-center gap-1.5">
                <User size={14} />
                Customer & GST Details
              </span>

              <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isB2B}
                  onChange={(e) => setIsB2B(e.target.checked)}
                  className="rounded border-shop-border text-primary-600 focus:ring-0"
                />
                <span className={isB2B ? 'font-bold text-amber-400' : 'text-shop-muted'}>
                  B2B Tax Invoice (With GSTIN)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 relative">
              {/* Phone with Auto-search */}
              <div>
                <label className="text-[11px] text-shop-muted block mb-0.5">Mobile Number</label>
                <input
                  type="tel"
                  placeholder="10-digit phone..."
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="input-field text-xs py-1.5 font-mono"
                />
                {/* Auto Suggestions */}
                {showCustomerDropdown && (
                  <div className="absolute left-0 top-14 z-30 w-72 bg-shop-card border border-shop-border rounded-lg shadow-2xl divide-y divide-shop-border/40">
                    {customerSuggestions.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => selectCustomer(c)}
                        className="p-2 text-xs hover:bg-primary-600/20 cursor-pointer"
                      >
                        <p className="font-semibold text-shop-text">{c.name}</p>
                        <p className="text-[10px] text-shop-muted font-mono">{c.phone} {c.gstin && `• GST: ${c.gstin}`}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Customer Name */}
              <div>
                <label className="text-[11px] text-shop-muted block mb-0.5">Customer / Firm Name</label>
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="input-field text-xs py-1.5 font-medium"
                />
              </div>

              {/* Place of Supply */}
              <div>
                <label className="text-[11px] text-shop-muted block mb-0.5">Place of Supply (State)</label>
                <select
                  value={placeOfSupply}
                  onChange={(e) => setPlaceOfSupply(e.target.value)}
                  className="input-field text-xs py-1.5"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                  ))}
                </select>
              </div>

              {/* Customer Address (Always visible for Retail & B2B) */}
              <div className="md:col-span-3">
                <label className="text-[11px] text-shop-muted block mb-0.5">Customer Address (ग्राहक का पता)</label>
                <input
                  type="text"
                  placeholder="Enter customer address / village / city..."
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  className="input-field text-xs py-1.5"
                />
              </div>

              {/* Customer GSTIN if B2B */}
              {isB2B && !isNonGst && (
                <div className="md:col-span-3 pt-1.5 border-t border-shop-border/40">
                  <div>
                    <label className="text-[11px] font-semibold text-amber-300 block mb-0.5">
                      Customer GSTIN (15 Alphanumeric) *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 27ABCDE1234F1Z5"
                      value={customerGstin}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCustomerGstin(val);
                        const state = getStateFromGSTIN(val);
                        if (state) setPlaceOfSupply(state.code);
                      }}
                      className="input-field text-xs py-1.5 font-mono uppercase tracking-wider"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Smart IMEI & Product Search Input */}
          <div className="relative">
            <div className="relative">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary-400" />
              <input
                ref={searchInputRef}
                type="text"
                autoComplete="off"
                placeholder="Scan 15-digit IMEI, type last 4-5 digits (e.g. 9061), or product name... [F7]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                className="input-field pl-11 pr-24 py-3 text-sm font-medium bg-shop-card border-primary-500/40 focus:border-primary-500 shadow-lg"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-shop-muted">
                {searchLoading ? 'Searching…' : 'Enter to Add'}
              </span>
            </div>

            {/* Auto-Suggest Dropdown */}
            {searchOpen && (
              <div className="absolute left-0 right-0 top-14 z-40 bg-shop-card border border-shop-border rounded-xl shadow-2xl max-h-80 overflow-y-auto divide-y divide-shop-border/40">
                {searchResults.map((res) => (
                  <div
                    key={res.item_type === 'imei' ? `imei-${res.id}` : `prod-${res.id}`}
                    onClick={() => addItemToCart(res)}
                    className="p-3 hover:bg-primary-600/20 cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-shop-text">
                          {res.item_type === 'imei' ? `${res.brand} ${res.model}` : res.name}
                        </span>
                        <span className={`badge text-[10px] ${
                          res.item_type === 'imei' ? 'bg-primary-500/20 text-primary-300' : 'bg-green-500/20 text-green-300'
                        }`}>
                          {res.item_type === 'imei' ? 'IMEI Handset' : 'Accessory'}
                        </span>
                      </div>

                      {res.item_type === 'imei' ? (
                        <div className="text-xs font-mono text-primary-300 mt-0.5 flex items-center gap-2">
                          <span>IMEI 1: <strong>{res.imei1}</strong></span>
                          {res.imei2 && <span className="text-shop-muted">IMEI 2: {res.imei2}</span>}
                          {res.color && <span className="text-shop-muted">• {res.color}</span>}
                        </div>
                      ) : (
                        <div className="text-xs text-shop-muted mt-0.5 flex items-center gap-2">
                          <span>Stock: {res.stock_qty}</span>
                          {res.barcode && <span className="font-mono">• Barcode: {res.barcode}</span>}
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-bold text-green-400">{formatCurrency(res.selling_price)}</p>
                      <p className="text-[10px] text-shop-muted">GST {res.gst_percent || 18}% Incl.</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cart Table */}
          <div className="card p-0 overflow-hidden">
            <div className="p-3 border-b border-shop-border bg-shop-card/80 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-shop-muted">
                Cart Items ({cartItems.length})
              </span>
              <button
                onClick={() => setCartItems([])}
                disabled={cartItems.length === 0}
                className="text-xs text-red-400 hover:underline disabled:opacity-30"
              >
                Clear Cart
              </button>
            </div>

            <div className="overflow-x-auto min-h-[280px] max-h-[440px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-shop-border text-shop-muted text-[11px] uppercase">
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-2">HSN</th>
                    <th className="py-2.5 px-2 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Price (₹)</th>
                    <th className="py-2.5 px-2 text-right">Disc</th>
                    <th className="py-2.5 px-3 text-right">Net Total</th>
                    <th className="py-2.5 px-2 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-shop-border/40">
                  {cartItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-shop-muted">
                        <Smartphone size={32} className="mx-auto mb-2 opacity-30" />
                        Cart is empty. Scan an IMEI barcode or search products above to start billing.
                      </td>
                    </tr>
                  ) : (
                    cartItems.map((item) => (
                      <tr key={item.cartId} className="table-row-hover">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-shop-text">{item.name}</p>
                          {item.imeiNo && (
                            <div className="font-mono text-[11px] text-primary-300 mt-0.5 space-x-1.5">
                              <span className="bg-primary-950/40 px-1 py-0.5 rounded border border-primary-500/30">
                                IMEI 1: {item.imeiNo}
                              </span>
                              {item.imei2No && (
                                <span className="bg-shop-bg px-1 py-0.5 rounded text-shop-muted">
                                  IMEI 2: {item.imei2No}
                                </span>
                              )}
                            </div>
                          )}
                          <p className="text-[10px] text-shop-muted">
                            Tax Rate: {item.gstPercent}% ({isInterstate ? 'IGST' : 'CGST+SGST'})
                          </p>
                        </td>

                        <td className="py-2.5 px-2 font-mono text-shop-muted">{item.hsnCode}</td>

                        <td className="py-2.5 px-2 text-center">
                          {item.itemType === 'imei' ? (
                            <span className="font-bold">1</span>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => updateCartQty(item.cartId, item.qty - 1)}
                                className="w-5 h-5 rounded bg-shop-bg hover:bg-shop-border flex items-center justify-center font-bold"
                              >
                                -
                              </button>
                              <span className="font-bold min-w-[20px] text-center">{item.qty}</span>
                              <button
                                onClick={() => updateCartQty(item.cartId, item.qty + 1)}
                                className="w-5 h-5 rounded bg-shop-bg hover:bg-shop-border flex items-center justify-center font-bold"
                              >
                                +
                              </button>
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right font-medium text-shop-text">
                          {formatCurrency(item.unitPrice)}
                        </td>

                        <td className="py-2.5 px-2 text-right">
                          <input
                            type="number"
                            min="0"
                            value={item.discount || ''}
                            onChange={(e) => updateItemDiscount(item.cartId, e.target.value)}
                            placeholder="0"
                            className="input-field text-right w-16 py-0.5 text-xs font-mono"
                          />
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold text-shop-text">
                          {formatCurrency(item.totalPrice)}
                        </td>

                        <td className="py-2.5 px-2 text-center">
                          <button
                            onClick={() => removeFromCart(item.cartId)}
                            className="text-shop-muted hover:text-red-400 p-1"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ─── RIGHT PANEL (5 Cols): GST Summary, Split Payment & Tender ─── */}
        <div className="lg:col-span-5 space-y-4">
          {/* Bill Calculation & Tax Summary */}
          <div className="card p-4 space-y-3 bg-shop-card">
            <h3 className="text-xs font-bold uppercase tracking-wider text-shop-muted border-b border-shop-border pb-2">
              GST Calculation & Bill Summary
            </h3>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-shop-muted">
                <span>Taxable Value (Subtotal):</span>
                <span className="font-mono text-shop-text">{formatCurrency(subtotalTaxable)}</span>
              </div>

              {!isInterstate ? (
                <>
                  <div className="flex justify-between text-shop-muted">
                    <span>Central GST (CGST):</span>
                    <span className="font-mono text-shop-text">{formatCurrency(totalCgst)}</span>
                  </div>
                  <div className="flex justify-between text-shop-muted">
                    <span>State GST (SGST):</span>
                    <span className="font-mono text-shop-text">{formatCurrency(totalSgst)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-shop-muted">
                  <span>Integrated GST (IGST 18%):</span>
                  <span className="font-mono text-amber-300">{formatCurrency(totalIgst)}</span>
                </div>
              )}

              <div className="flex justify-between text-shop-muted">
                <span>Total Tax Included:</span>
                <span className="font-mono font-medium text-shop-text">{formatCurrency(totalTax)}</span>
              </div>

              {/* Special Bill Discount */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-shop-muted">Extra Discount (₹):</span>
                <input
                  type="number"
                  min="0"
                  value={billDiscount || ''}
                  onChange={(e) => setBillDiscount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="input-field text-right w-24 py-0.5 text-xs font-mono text-red-300"
                />
              </div>

              {/* Big Grand Total */}
              <div className="pt-2 border-t border-shop-border flex items-center justify-between">
                <span className="text-sm font-bold text-shop-text">Grand Total (Net):</span>
                <span className="text-2xl font-black text-green-400 font-mono">
                  {formatCurrency(grandTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Payment & Split Tender Section */}
          <div className="card p-4 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary-400 border-b border-shop-border pb-2 flex items-center justify-between">
              <span>Payment Mode & Finance</span>
              <span className="text-[10px] text-shop-muted font-normal">Choose mode or split</span>
            </h3>

            {/* Payment Mode Selector Tabs */}
            <div className="grid grid-cols-5 gap-1 bg-shop-bg p-1 rounded-lg border border-shop-border text-[11px] font-semibold text-center">
              {[
                { id: 'cash', label: 'Cash' },
                { id: 'upi', label: 'UPI / QR' },
                { id: 'card', label: 'Card' },
                { id: 'finance', label: 'Finance' },
                { id: 'split', label: 'Split' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setPaymentMode(m.id)}
                  className={`py-1.5 rounded transition-all ${
                    paymentMode === m.id
                      ? 'bg-primary-600 text-white shadow'
                      : 'text-shop-muted hover:text-shop-text'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Single Cash Tender Box */}
            {paymentMode === 'cash' && (
              <div className="space-y-2 bg-shop-bg p-3 rounded-lg border border-shop-border">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-shop-muted">Cash Received from Customer:</label>
                  <input
                    type="number"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={grandTotal.toString()}
                    className="input-field text-right w-32 py-1 text-sm font-bold text-green-400"
                  />
                </div>
                {cashTendered !== '' && Number(cashTendered) < grandTotal && (
                  <div className="flex justify-between items-center text-xs font-semibold text-amber-300 pt-1 border-t border-shop-border/40">
                    <span>Balance Due (खाते में जुड़ेगा):</span>
                    <span className="text-base font-bold text-red-400">
                      {formatCurrency(grandTotal - Number(cashTendered))}
                    </span>
                  </div>
                )}
                {Number(cashTendered) > grandTotal && (
                  <div className="flex justify-between items-center text-xs font-semibold text-primary-300 pt-1 border-t border-shop-border/40">
                    <span>Change Due to Customer:</span>
                    <span className="text-base font-bold text-amber-300">
                      {formatCurrency(cashChange)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* UPI Ref Box */}
            {paymentMode === 'upi' && (
              <div className="space-y-2 bg-shop-bg p-3 rounded-lg border border-shop-border">
                <label className="text-xs text-shop-muted block">UPI / GPay / PhonePe UTR / Reference No:</label>
                <input
                  type="text"
                  value={upiRefNo}
                  onChange={(e) => setUpiRefNo(e.target.value)}
                  placeholder="e.g. 403847291823"
                  className="input-field text-xs font-mono"
                />
              </div>
            )}

            {/* Card Ref Box */}
            {paymentMode === 'card' && (
              <div className="space-y-2 bg-shop-bg p-3 rounded-lg border border-shop-border">
                <label className="text-xs text-shop-muted block">Card Last 4 Digits / Approval Code:</label>
                <input
                  type="text"
                  value={cardRefNo}
                  onChange={(e) => setCardRefNo(e.target.value)}
                  placeholder="e.g. 4829 or AUTH-9921"
                  className="input-field text-xs font-mono"
                />
              </div>
            )}

            {/* Consumer Loan / Finance Section */}
            {(paymentMode === 'finance' || paymentMode === 'split') && (
              <div className="space-y-2.5 bg-shop-bg p-3 rounded-lg border border-shop-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-400">Finance / EMI Details</span>
                  {paymentMode === 'finance' && (
                    <span className="text-[10px] text-shop-muted">Auto-calculated loan</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-shop-muted block">Finance Provider</label>
                    <select
                      value={financeCompany}
                      onChange={(e) => setFinanceCompany(e.target.value)}
                      className="input-field text-xs py-1"
                    >
                      {FINANCE_PROVIDERS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-shop-muted block">Loan / DO Ref No</label>
                    <input
                      type="text"
                      value={financeRefNo}
                      onChange={(e) => setFinanceRefNo(e.target.value)}
                      placeholder="e.g. BFL-993821"
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-shop-muted block">Down Payment (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.financeDownPayment || ''}
                      onChange={(e) => {
                        const down = Number(e.target.value) || 0;
                        setSplitPayments((prev) => ({
                          ...prev,
                          financeDownPayment: down,
                          financeAmount: Math.max(0, grandTotal - down),
                        }));
                      }}
                      className="input-field text-xs py-1 font-mono text-yellow-400"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-shop-muted block">Loan Amount (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.financeAmount || ''}
                      onChange={(e) => {
                        const loan = Number(e.target.value) || 0;
                        setSplitPayments((prev) => ({ ...prev, financeAmount: loan }));
                      }}
                      className="input-field text-xs py-1 font-mono font-bold text-green-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Split Multi-Tender Inputs */}
            {paymentMode === 'split' && (
              <div className="space-y-2 bg-shop-bg p-3 rounded-lg border border-shop-border text-xs">
                <span className="font-bold text-shop-muted block mb-1">Split Payment Allocation:</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-shop-muted block">Cash (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.cash || ''}
                      onChange={(e) => setSplitPayments({ ...splitPayments, cash: Number(e.target.value) || 0 })}
                      className="input-field py-1 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-shop-muted block">UPI (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.upi || ''}
                      onChange={(e) => setSplitPayments({ ...splitPayments, upi: Number(e.target.value) || 0 })}
                      className="input-field py-1 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-shop-muted block">Card (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.card || ''}
                      onChange={(e) => setSplitPayments({ ...splitPayments, card: Number(e.target.value) || 0 })}
                      className="input-field py-1 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="text-[10px] text-amber-300 block">Customer Udhaar / Khata Credit (₹)</label>
                    <input
                      type="number"
                      value={splitPayments.credit || ''}
                      onChange={(e) => setSplitPayments({ ...splitPayments, credit: Number(e.target.value) || 0 })}
                      className="input-field py-1 text-xs font-mono text-red-400"
                    />
                  </div>
                </div>

                {/* Status validation */}
                <div className={`p-2 rounded mt-2 text-xs font-semibold flex justify-between ${
                  Math.abs(balanceDifference) < 1
                    ? 'bg-green-950/40 text-green-300 border border-green-500/30'
                    : 'bg-red-950/40 text-red-300 border border-red-500/30'
                }`}>
                  <span>Total Allocated: ₹{totalAllocatedPayment}</span>
                  <span>{balanceDifference === 0 ? '✓ Exact Match' : `Remaining: ₹${balanceDifference}`}</span>
                </div>
              </div>
            )}

            {/* Mark as Sold Toggle */}
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-shop-bg/60 border border-shop-border/60 my-1">
              <label htmlFor="markAsSoldCheck" className="text-xs text-shop-text flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  id="markAsSoldCheck"
                  checked={markAsSold}
                  onChange={(e) => setMarkAsSold(e.target.checked)}
                  className="rounded border-shop-border text-primary-600 focus:ring-primary-500 h-4 w-4"
                />
                <span>स्टॉक से <strong className="text-green-400">Mark as SOLD</strong> करें</span>
              </label>
              <span className="text-[10px] text-shop-muted">
                {markAsSold ? '✓ Handset & Stock will be updated' : '✕ Keep in Stock'}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => handleSaveInvoice(false)}
                disabled={savingInvoice || cartItems.length === 0}
                className="btn-secondary py-2.5 text-xs justify-center font-bold"
              >
                <Save size={16} />
                Quick Save [F3]
              </button>

              <button
                onClick={() => handleSaveInvoice(true)}
                disabled={savingInvoice || cartItems.length === 0}
                className="btn-primary py-2.5 text-xs justify-center font-bold bg-green-600 hover:bg-green-700 text-white"
              >
                <Printer size={16} />
                Save & Print [F4]
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── DUAL PRINTING & WHATSAPP MODAL ────────────────────────────────── */}
      {printModalOpen && savedInvoiceData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
          <div className="relative flex max-h-[95vh] flex-col rounded-xl border border-shop-border bg-shop-card shadow-2xl w-full max-w-5xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-shop-border px-5 py-3.5 bg-shop-card/90">
              <div className="flex items-center gap-3">
                <Receipt className="text-primary-400" size={20} />
                <div>
                  <h2 className="text-base font-bold text-shop-text">
                    Invoice {savedInvoiceData.invoiceNo} Generated
                  </h2>
                  <p className="text-[11px] text-shop-muted">Choose thermal receipt or A4 tax invoice layout</p>
                </div>
              </div>

              {/* Print Layout Switcher */}
              <div className="flex items-center gap-2">
                <div className="flex bg-shop-bg p-1 rounded-lg border border-shop-border text-xs">
                  <button
                    onClick={() => setPrintLayout('thermal')}
                    className={`px-3 py-1 rounded font-semibold ${
                      printLayout === 'thermal' ? 'bg-primary-600 text-white' : 'text-shop-muted'
                    }`}
                  >
                    80mm Thermal Receipt
                  </button>
                  <button
                    onClick={() => setPrintLayout('a4')}
                    className={`px-3 py-1 rounded font-semibold ${
                      printLayout === 'a4' ? 'bg-primary-600 text-white' : 'text-shop-muted'
                    }`}
                  >
                    A4 Full GST Invoice
                  </button>
                </div>

                <button
                  onClick={() => {
                    setPrintModalOpen(false);
                    handleResetBill();
                  }}
                  className="rounded p-1 text-shop-muted hover:text-shop-text hover:bg-white/5"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body: Print Preview View */}
            <div className="overflow-y-auto p-5 flex-1 bg-neutral-900 flex justify-center">
              {printLayout === 'thermal' ? (
                /* ── 80mm Thermal POS Receipt Layout (Monochromatic Dark + Box Border) ── */
                <div id="print-thermal" className="print-area w-[340px] bg-white text-black p-1.5 font-mono text-[11px] shadow-2xl border-2 border-black">
                  <div className="border border-black p-3 space-y-2">
                  <div className="text-center space-y-0.5 border-b-2 pb-2 border-black">
                    <h2 className="text-sm font-black uppercase tracking-wider text-black">{savedInvoiceData.store.shop_name}</h2>
                    {savedInvoiceData.store.shop_address && (
                      <p className="text-[10px] leading-tight font-semibold text-black">{savedInvoiceData.store.shop_address}</p>
                    )}
                    {savedInvoiceData.store.shop_phone && (
                      <p className="text-[10px] font-bold text-black">Ph: {savedInvoiceData.store.shop_phone}</p>
                    )}
                    {!savedInvoiceData.isNonGst && savedInvoiceData.store.gst_no && (
                      <p className="text-[10px] font-extrabold text-black">GSTIN: {savedInvoiceData.store.gst_no}</p>
                    )}
                    <p className="text-[11px] font-black mt-1 uppercase border-t border-black pt-1 text-black">
                      {savedInvoiceData.isNonGst ? 'RETAIL BILL / CASH MEMO' : (savedInvoiceData.customer.isB2B ? 'TAX INVOICE (B2B)' : 'RETAIL INVOICE')}
                    </p>
                  </div>

                  <div className="text-[10px] space-y-0.5 border-b pb-1.5 border-black font-semibold text-black">
                    <div className="flex justify-between">
                      <span>Inv: <strong>{savedInvoiceData.invoiceNo}</strong></span>
                      <span>Date: <strong>{savedInvoiceData.invoiceDate}</strong></span>
                    </div>
                    <p>Cust: <strong>{savedInvoiceData.customer.name}</strong></p>
                    {savedInvoiceData.customer.phone && <p>Ph: <strong>{savedInvoiceData.customer.phone}</strong></p>}
                    {savedInvoiceData.customer.address && <p>Addr: <strong>{savedInvoiceData.customer.address}</strong></p>}
                    {!savedInvoiceData.isNonGst && savedInvoiceData.customer.gstin && (
                      <p className="font-bold">Cust GST: {savedInvoiceData.customer.gstin}</p>
                    )}
                  </div>

                  {/* Items List */}
                  <div className="space-y-1.5 border-b pb-2 border-black text-black">
                    <div className="flex justify-between font-black border-b border-black pb-0.5 text-[10px]">
                      <span>Item</span>
                      <span className="text-right">Qty/Amount</span>
                    </div>
                    {savedInvoiceData.items.map((item, i) => (
                      <div key={i} className="text-[10px] leading-tight">
                        <div className="flex justify-between font-black">
                          <span>{item.name} (x{item.qty})</span>
                          <span>₹{item.totalPrice.toLocaleString('en-IN')}</span>
                        </div>
                        {item.imeiNo && (
                          <div className="text-[9px] text-black font-bold">
                            IMEI 1: {item.imeiNo}
                            {item.imei2No && ` | IMEI 2: ${item.imei2No}`}
                          </div>
                        )}
                        {!savedInvoiceData.isNonGst && (
                          <div className="text-[9px] text-black font-semibold">
                            HSN: {item.hsnCode} | GST: {item.gstPercent}%
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Tax & Total Summary */}
                  <div className="text-[10px] space-y-0.5 border-b pb-1.5 border-black text-black font-semibold">
                    {!savedInvoiceData.isNonGst && (
                      <>
                        <div className="flex justify-between">
                          <span>Taxable Value:</span>
                          <span>₹{savedInvoiceData.subtotalTaxable.toFixed(2)}</span>
                        </div>
                        {!savedInvoiceData.isInterstate ? (
                          <>
                            <div className="flex justify-between">
                              <span>CGST Total:</span>
                              <span>₹{savedInvoiceData.totalCgst.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>SGST Total:</span>
                              <span>₹{savedInvoiceData.totalSgst.toFixed(2)}</span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between font-bold">
                            <span>IGST Total:</span>
                            <span>₹{savedInvoiceData.totalIgst.toFixed(2)}</span>
                          </div>
                        )}
                      </>
                    )}
                    {savedInvoiceData.billDiscount > 0 && (
                      <div className="flex justify-between font-bold">
                        <span>Discount:</span>
                        <span>-₹{savedInvoiceData.billDiscount}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-xs font-black pt-1 border-t border-black">
                      <span>NET AMOUNT:</span>
                      <span>₹{savedInvoiceData.grandTotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[10px] font-extrabold pt-0.5">
                      <span>AMOUNT RECEIVED:</span>
                      <span>₹{(savedInvoiceData.paidAmount ?? (savedInvoiceData.grandTotal - (savedInvoiceData.splitPayments?.credit || 0))).toLocaleString('en-IN')}</span>
                    </div>
                    {(savedInvoiceData.balanceDue > 0 || (savedInvoiceData.splitPayments?.credit || 0) > 0) && (
                      <div className="flex justify-between text-[11px] font-black pt-0.5 border-t border-black text-black">
                        <span>BALANCE DUE:</span>
                        <span>
                          ₹{(savedInvoiceData.balanceDue ?? (savedInvoiceData.splitPayments?.credit || 0)).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Payment Details */}
                  <div className="text-[9px] space-y-0.5 border-b pb-1.5 border-black text-black font-semibold">
                    <p className="font-black uppercase">Payment Breakdown:</p>
                    {savedInvoiceData.splitPayments.cash > 0 && (
                      <div className="flex justify-between">
                        <span>Cash:</span>
                        <span>₹{savedInvoiceData.splitPayments.cash}</span>
                      </div>
                    )}
                    {savedInvoiceData.splitPayments.upi > 0 && (
                      <div className="flex justify-between">
                        <span>UPI ({savedInvoiceData.upiRefNo || 'Online'}):</span>
                        <span>₹{savedInvoiceData.splitPayments.upi}</span>
                      </div>
                    )}
                    {savedInvoiceData.splitPayments.card > 0 && (
                      <div className="flex justify-between">
                        <span>Card:</span>
                        <span>₹{savedInvoiceData.splitPayments.card}</span>
                      </div>
                    )}
                    {savedInvoiceData.splitPayments.financeAmount > 0 && (
                      <div className="flex justify-between font-bold">
                        <span>{savedInvoiceData.financeCompany} Loan:</span>
                        <span>₹{savedInvoiceData.splitPayments.financeAmount}</span>
                      </div>
                    )}
                    {savedInvoiceData.splitPayments.credit > 0 && (
                      <div className="flex justify-between font-bold">
                        <span>Balance Due:</span>
                        <span>₹{savedInvoiceData.splitPayments.credit}</span>
                      </div>
                    )}
                  </div>

                  {/* Bilingual Terms & Conditions */}
                  <div className="text-[8.5px] pt-1 text-black leading-tight space-y-1 font-semibold">
                    <p className="font-black underline">नियम व शर्तें / Terms & Conditions:</p>
                    {BILL_TERMS.map((t, idx) => (
                      <div key={idx}>
                        <p className="font-bold">{t.hi}</p>
                        <p className="pl-2">{t.en}</p>
                      </div>
                    ))}
                    <p className="font-black pt-1">उपरोक्त बातें मुझे मान्य है - / I agree to the above terms -</p>
                  </div>
                  </div>
                </div>
              ) : (
                /* ── A4 Invoice Layout (Full-Page A4 Portrait Classic Double Border) ── */
                <div id="print-a4" className="print-area w-full max-w-[800px] min-h-[1060px] bg-white text-black p-1.5 font-sans text-xs shadow-2xl border-2 border-black my-2 flex flex-col">
                  <div className="border border-black p-5 flex-1 flex flex-col">
                  {/* Top Header */}
                  <div className="flex justify-between items-start border-b-2 border-black pb-3">
                    <div>
                      <h1 className="text-xl font-black uppercase text-black tracking-wider">
                        {savedInvoiceData.store.shop_name}
                      </h1>
                      <p className="text-xs font-semibold text-black mt-0.5">{savedInvoiceData.store.shop_address}</p>
                      <p className="text-xs font-bold text-black">Phone: <strong>{savedInvoiceData.store.shop_phone}</strong></p>
                      {!savedInvoiceData.isNonGst && savedInvoiceData.store.gst_no && (
                        <p className="text-xs font-extrabold text-black">GSTIN: {savedInvoiceData.store.gst_no}</p>
                      )}
                    </div>

                    <div className="text-right text-black">
                      <span className="text-xs font-black uppercase bg-black text-white px-2.5 py-1 inline-block mb-1">
                        {savedInvoiceData.isNonGst ? 'RETAIL BILL / CASH MEMO' : 'TAX INVOICE'}
                      </span>
                      <p className="text-sm font-extrabold font-mono">Invoice No: {savedInvoiceData.invoiceNo}</p>
                      <p className="text-xs font-bold">Date: {savedInvoiceData.invoiceDate}</p>
                      {!savedInvoiceData.isNonGst && (
                        <p className="text-xs font-bold">
                          Place of Supply: <strong>{savedInvoiceData.customer.state}</strong>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Customer Billing Details */}
                  <div className="grid grid-cols-2 gap-4 border-2 border-black p-3 my-3">
                    <div className="text-black">
                      <p className="text-[10px] font-black uppercase">Billed To (Customer):</p>
                      <p className="font-extrabold text-sm">{savedInvoiceData.customer.name}</p>
                      <p className="text-xs font-bold">Phone: {savedInvoiceData.customer.phone || 'N/A'}</p>
                      {savedInvoiceData.customer.address && (
                        <p className="text-xs font-bold">Address: {savedInvoiceData.customer.address}</p>
                      )}
                    </div>
                    {!savedInvoiceData.isNonGst && (
                      <div className="text-right text-black">
                        <p className="text-[10px] font-black uppercase">Customer GSTIN / Type:</p>
                        <p className="font-mono font-extrabold text-sm">
                          {savedInvoiceData.customer.gstin || 'Unregistered Consumer (B2C)'}
                        </p>
                        <p className="text-xs font-bold">
                          Invoice Type: <strong>{savedInvoiceData.customer.isB2B ? 'B2B Commercial' : 'B2C Retail'}</strong>
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Items Table (Expands cleanly to fill middle A4 space) */}
                  <div className="flex-1 min-h-[240px] border-2 border-black mb-3 flex flex-col">
                  <table className="w-full h-full text-left border-collapse text-[11px] text-black">
                    <thead className="bg-gray-100 font-black uppercase text-[10px]">
                      <tr className="border-b-2 border-black">
                        <th className="p-2 border-r border-black">#</th>
                        <th className="p-2 border-r border-black">Item & IMEI Details</th>
                        {!savedInvoiceData.isNonGst && <th className="p-2 border-r border-black">HSN</th>}
                        <th className="p-2 border-r border-black text-center">Qty</th>
                        <th className="p-2 border-r border-black text-right">Rate</th>
                        {!savedInvoiceData.isNonGst && (
                          <>
                            <th className="p-2 border-r border-black text-right">Taxable</th>
                            {!savedInvoiceData.isInterstate ? (
                              <>
                                <th className="p-2 border-r border-black text-right">CGST</th>
                                <th className="p-2 border-r border-black text-right">SGST</th>
                              </>
                            ) : (
                              <th className="p-2 border-r border-black text-right">IGST</th>
                            )}
                          </>
                        )}
                        <th className="p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {savedInvoiceData.items.map((it, idx) => {
                        const tax = calculateItemTaxes(it.totalPrice, it.gstPercent, savedInvoiceData.isInterstate);
                        return (
                          <tr key={idx} className="border-b border-gray-300">
                            <td className="p-2 border-r border-black font-bold align-top">{idx + 1}</td>
                            <td className="p-2 border-r border-black align-top">
                              <p className="font-extrabold text-black">{it.name}</p>
                              {it.imeiNo && (
                                <p className="font-mono text-[10px] text-black font-bold mt-0.5">
                                  IMEI 1: {it.imeiNo} {it.imei2No && `| IMEI 2: ${it.imei2No}`}
                                </p>
                              )}
                            </td>
                            {!savedInvoiceData.isNonGst && <td className="p-2 border-r border-black font-mono font-bold align-top">{it.hsnCode}</td>}
                            <td className="p-2 border-r border-black text-center font-extrabold align-top">{it.qty}</td>
                            <td className="p-2 border-r border-black text-right font-bold align-top">₹{it.unitPrice.toLocaleString('en-IN')}</td>
                            {!savedInvoiceData.isNonGst && (
                              <>
                                <td className="p-2 border-r border-black text-right font-semibold align-top">₹{tax.taxableValue.toFixed(2)}</td>
                                {!savedInvoiceData.isInterstate ? (
                                  <>
                                    <td className="p-2 border-r border-black text-right font-semibold align-top">₹{tax.cgstAmount.toFixed(2)}</td>
                                    <td className="p-2 border-r border-black text-right font-semibold align-top">₹{tax.sgstAmount.toFixed(2)}</td>
                                  </>
                                ) : (
                                  <td className="p-2 border-r border-black text-right font-semibold align-top">₹{tax.igstAmount.toFixed(2)}</td>
                                )}
                              </>
                            )}
                            <td className="p-2 text-right font-black align-top">₹{it.totalPrice.toLocaleString('en-IN')}</td>
                          </tr>
                        );
                      })}
                      <tr className="h-full">
                        <td className="border-r border-black"></td>
                        <td className="border-r border-black"></td>
                        {!savedInvoiceData.isNonGst && <td className="border-r border-black"></td>}
                        <td className="border-r border-black"></td>
                        <td className="border-r border-black"></td>
                        {!savedInvoiceData.isNonGst && (
                          <>
                            <td className="border-r border-black"></td>
                            {!savedInvoiceData.isInterstate ? (
                              <>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                              </>
                            ) : (
                              <td className="border-r border-black"></td>
                            )}
                          </>
                        )}
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                  </div>

                  {/* Calculations & Words */}
                  <div className="grid grid-cols-12 gap-4 pt-1 items-start">
                    <div className="col-span-7 space-y-2 text-xs text-black">
                      <div>
                        <p className="font-extrabold">Amount in Words:</p>
                        <p className="font-extrabold text-black p-2 border border-black mt-0.5">
                          {numberToIndianWords(savedInvoiceData.grandTotal)}
                        </p>
                      </div>
                      <div className="p-2.5 text-[10px] text-black space-y-1 border border-black leading-snug">
                        <p className="font-black underline">नियम व शर्तें / Terms & Conditions:</p>
                        {BILL_TERMS.map((t, idx) => (
                          <div key={idx}>
                            <p className="font-bold">{t.hi}</p>
                            <p className="font-semibold pl-2">{t.en}</p>
                          </div>
                        ))}
                        <p className="font-black pt-1">उपरोक्त बातें मुझे मान्य है - / I agree to the above terms -</p>
                      </div>
                    </div>

                    <div className="col-span-5 space-y-1 text-xs border-2 border-black p-3 text-black">
                      {!savedInvoiceData.isNonGst && (
                        <>
                          <div className="flex justify-between font-semibold">
                            <span>Total Taxable Amount:</span>
                            <span className="font-mono">₹{savedInvoiceData.subtotalTaxable.toFixed(2)}</span>
                          </div>
                          {!savedInvoiceData.isInterstate ? (
                            <>
                              <div className="flex justify-between font-semibold">
                                <span>Central Tax (CGST):</span>
                                <span className="font-mono">₹{savedInvoiceData.totalCgst.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between font-semibold">
                                <span>State Tax (SGST):</span>
                                <span className="font-mono">₹{savedInvoiceData.totalSgst.toFixed(2)}</span>
                              </div>
                            </>
                          ) : (
                            <div className="flex justify-between font-bold">
                              <span>Integrated Tax (IGST):</span>
                              <span className="font-mono">₹{savedInvoiceData.totalIgst.toFixed(2)}</span>
                            </div>
                          )}
                        </>
                      )}
                      {savedInvoiceData.billDiscount > 0 && (
                        <div className="flex justify-between font-bold">
                          <span>Discount:</span>
                          <span>-₹{savedInvoiceData.billDiscount}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-base font-black pt-2 border-t-2 border-black text-black">
                        <span>Grand Total (कुल राशि):</span>
                        <span>₹{savedInvoiceData.grandTotal.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-xs pt-1.5 border-t border-black font-extrabold">
                        <span>Amount Received (प्राप्त राशि):</span>
                        <span>₹{(savedInvoiceData.paidAmount ?? (savedInvoiceData.grandTotal - (savedInvoiceData.splitPayments?.credit || 0))).toLocaleString('en-IN')}</span>
                      </div>
                      {(savedInvoiceData.splitPayments?.financeAmount || 0) > 0 && (
                        <div className="flex justify-between text-xs pt-1 font-bold">
                          <span>Finance ({savedInvoiceData.financeCompany || 'Loan'}):</span>
                          <span className="font-mono">₹{Number(savedInvoiceData.splitPayments.financeAmount).toLocaleString('en-IN')}</span>
                        </div>
                      )}
                      {(savedInvoiceData.balanceDue > 0 || (savedInvoiceData.splitPayments?.credit || 0) > 0) && (
                        <div className="flex justify-between text-xs pt-1 font-black border-t border-black text-black">
                          <span>Balance Due (शेष बकाया):</span>
                          <span className="font-mono text-sm">
                            ₹{(savedInvoiceData.balanceDue ?? (savedInvoiceData.splitPayments?.credit || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Signature Section */}
                  <div className="pt-10 flex justify-between items-end text-xs font-extrabold text-black">
                    <div className="w-52 text-center border-t-2 border-black pt-1">
                      हस्ताक्षर क्रेता / Customer Signature
                    </div>
                    <div className="w-56 text-center border-t-2 border-black pt-1">
                      For <strong>{savedInvoiceData.store.shop_name}</strong>
                      <p className="text-[10px] font-bold mt-0.5">(Authorized Signatory)</p>
                    </div>
                  </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-shop-border p-4 bg-shop-card">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleWhatsAppShare}
                  className="btn-primary bg-[#25D366] hover:bg-[#20ba5a] text-black font-bold flex items-center gap-2"
                >
                  <Share2 size={16} />
                  WhatsApp (PDF + Text)
                </button>

                <button
                  onClick={async () => {
                    let pathToOpen = savedPdfPath;
                    if (!pathToOpen) {
                      const res = await saveInvoicePdf(savedInvoiceData, false);
                      pathToOpen = res?.filePath;
                    }
                    if (pathToOpen && window.electronAPI?.invoice?.openPdf) {
                      await window.electronAPI.invoice.openPdf(pathToOpen);
                    } else {
                      showToast('PDF सेव नहीं हो सका', 'error');
                    }
                  }}
                  className="btn-secondary text-xs flex items-center gap-1.5"
                  title="सेव की गई PDF खोलें"
                >
                  <FileText size={15} />
                  Open PDF
                </button>

                <button
                  onClick={() => window.electronAPI?.invoice?.openPdfFolder?.()}
                  className="btn-secondary text-xs flex items-center gap-1.5"
                  title="सभी सेव किए गए बिल PDF फोल्डर खोलें"
                >
                  <FolderOpen size={15} />
                  PDF Folder
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setPrintModalOpen(false);
                    handleResetBill();
                  }}
                  className="btn-secondary text-xs"
                >
                  Done / Next Bill [F2]
                </button>

                <button
                  onClick={() => {
                    window.print();
                  }}
                  className="btn-primary text-xs"
                >
                  <Printer size={16} />
                  Print Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
