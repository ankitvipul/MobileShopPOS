/**
 * Indian GST Helper & Tax Computation Utilities
 */

export const INDIAN_STATES = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli & Daman & Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh (New)' },
  { code: '38', name: 'Ladakh' },
];

/**
 * Extract 2-digit state code from GSTIN
 */
export function getStateFromGSTIN(gstin) {
  if (!gstin || typeof gstin !== 'string' || gstin.trim().length < 2) return null;
  const prefix = gstin.trim().slice(0, 2);
  const found = INDIAN_STATES.find((s) => s.code === prefix);
  return found || { code: prefix, name: `State (${prefix})` };
}

/**
 * Determine if transaction is Inter-State (IGST) or Intra-State (CGST + SGST)
 */
export function isInterstateTransaction(shopGstin, customerGstin, manualPlaceOfSupplyCode) {
  if (manualPlaceOfSupplyCode && shopGstin && shopGstin.length >= 2) {
    const shopState = shopGstin.trim().slice(0, 2);
    return shopState !== manualPlaceOfSupplyCode;
  }
  if (!customerGstin || customerGstin.trim().length < 2 || !shopGstin || shopGstin.trim().length < 2) {
    return false; // Default to Intra-State (CGST + SGST) for B2C walk-in customers
  }
  const shopState = shopGstin.trim().slice(0, 2);
  const customerState = customerGstin.trim().slice(0, 2);
  return shopState !== customerState;
}

/**
 * Compute Taxable Value, CGST, SGST, IGST from Gross Amount (tax inclusive retail price)
 */
export function calculateItemTaxes(grossTotal, gstPercent = 18, isInterstate = false) {
  const gross = Number(grossTotal) || 0;
  const rate = Number(gstPercent) || 0;

  if (rate === 0) {
    return {
      taxableValue: gross,
      totalGst: 0,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 0,
      igstAmount: 0,
    };
  }

  // Taxable Value formula for Inclusive Price: Taxable = Gross / (1 + Rate / 100)
  const taxableValue = Number((gross / (1 + rate / 100)).toFixed(2));
  const totalGst = Number((gross - taxableValue).toFixed(2));

  if (isInterstate) {
    return {
      taxableValue,
      totalGst,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: rate,
      igstAmount: totalGst,
    };
  } else {
    const halfRate = rate / 2;
    const halfAmount = Number((totalGst / 2).toFixed(2));
    // Correct minor rounding penny if necessary
    const sgstAmount = Number((totalGst - halfAmount).toFixed(2));
    return {
      taxableValue,
      totalGst,
      cgstRate: halfRate,
      cgstAmount: halfAmount,
      sgstRate: halfRate,
      sgstAmount,
      igstRate: 0,
      igstAmount: 0,
    };
  }
}

/**
 * Convert number to Indian English Currency Words
 * Example: 18499 -> "Eighteen Thousand Four Hundred Ninety-Nine Rupees Only"
 */
export function numberToIndianWords(amount) {
  const num = Math.round(Number(amount) || 0);
  if (num === 0) return 'Zero Rupees Only';

  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function inWords(n) {
    if (n < 20) return a[n];
    const digit = n % 10;
    return b[Math.floor(n / 10)] + (digit ? ' ' + a[digit] : ' ');
  }

  let str = '';
  let crore = Math.floor(num / 10000000);
  let rem = num % 10000000;
  let lakh = Math.floor(rem / 100000);
  rem = rem % 100000;
  let thousand = Math.floor(rem / 1000);
  rem = rem % 1000;
  let hundred = Math.floor(rem / 100);
  rem = rem % 100;

  if (crore > 0) str += inWords(crore) + 'Crore ';
  if (lakh > 0) str += inWords(lakh) + 'Lakh ';
  if (thousand > 0) str += inWords(thousand) + 'Thousand ';
  if (hundred > 0) str += inWords(hundred) + 'Hundred ';
  if (rem > 0) str += (str ? 'and ' : '') + inWords(rem);

  return str.trim() + ' Rupees Only';
}

/**
 * Generate formatted WhatsApp message text
 */
export function generateWhatsAppMessage({
  shopName,
  shopPhone,
  invoiceNo,
  invoiceDate,
  customerName,
  items,
  subtotal,
  discount,
  grandTotal,
  paymentModes,
}) {
  let text = `*${shopName || 'MOBILE SHOP'}*\n`;
  if (shopPhone) text += `📞 Helpline: ${shopPhone}\n`;
  text += `--------------------------------\n`;
  text += `🧾 *TAX INVOICE: ${invoiceNo}*\n`;
  text += `📅 Date: ${invoiceDate}\n`;
  text += `👤 Customer: ${customerName}\n`;
  text += `--------------------------------\n`;
  text += `*ITEMS PURCHASED:*\n`;

  items.forEach((item, idx) => {
    text += `${idx + 1}. *${item.name}* (Qty: ${item.qty})\n`;
    if (item.imeiNo) {
      text += `   📱 IMEI 1: ${item.imeiNo}\n`;
      if (item.imei2No) {
        text += `   📱 IMEI 2: ${item.imei2No}\n`;
      }
      text += `   🛡️ (Keep this bill for Brand Warranty)\n`;
    }
    text += `   Price: ₹${item.totalPrice.toLocaleString('en-IN')}\n`;
  });

  text += `--------------------------------\n`;
  if (discount > 0) {
    text += `Discount: -₹${discount.toLocaleString('en-IN')}\n`;
  }
  text += `💰 *TOTAL AMOUNT: ₹${grandTotal.toLocaleString('en-IN')}*\n`;

  if (paymentModes) {
    text += `💳 Paid Via: ${paymentModes}\n`;
  }

  text += `--------------------------------\n`;
  text += `🙏 *Thank you for your purchase!* Visit again.\n`;
  text += `_For brand warranty, kindly present this invoice at authorized service centers._`;

  return text;
}
