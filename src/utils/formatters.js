export function getLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatCurrency(amount, symbol = '₹') {
  const num = Number(amount) || 0;
  return `${symbol}${num.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  })}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch (e) {
    return dateStr;
  }
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return `${d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })} ${d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;
  } catch (e) {
    return dateStr;
  }
}

export function calculateGST(amount, percent = 18) {
  const total = Number(amount) || 0;
  const gstRate = Number(percent) || 0;
  // If amount is inclusive of GST: base = total / (1 + rate/100)
  const gstAmount = (total * gstRate) / (100 + gstRate);
  const baseAmount = total - gstAmount;
  const cgst = gstAmount / 2;
  const sgst = gstAmount / 2;
  return { baseAmount, gstAmount, cgst, sgst, total };
}
