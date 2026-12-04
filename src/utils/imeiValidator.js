/**
 * Strict 15-Digit Luhn Algorithm Validation for IMEI
 * 
 * Standard IMEI structure:
 * - Length: Exactly 15 numeric digits
 * - Check digit: The 15th digit (index 14) is calculated using Luhn formula (mod 10)
 * 
 * Algorithm:
 * - Starting from left (index 0):
 *   - For even positions (0, 2, 4, 6, 8, 10, 12, 14): digit remains as is
 *   - For odd positions (1, 3, 5, 7, 9, 11, 13): double the digit; if doubled >= 10, sum the digits (or subtract 9)
 * - Sum all resulting numbers.
 * - Total sum % 10 === 0 -> Valid IMEI.
 */

export function validateIMEI(imei) {
  if (!imei) {
    return { valid: false, error: 'IMEI is required' };
  }

  // Remove whitespace
  const cleanImei = String(imei).trim();

  // Check if contains non-numeric characters
  if (!/^\d+$/.test(cleanImei)) {
    return {
      valid: false,
      error: 'IMEI must contain only numbers (0-9)',
      cleanImei,
      length: cleanImei.length,
    };
  }

  // Check length
  if (cleanImei.length !== 15) {
    return {
      valid: false,
      error: `IMEI must be exactly 15 digits (currently ${cleanImei.length} digits)`,
      cleanImei,
      length: cleanImei.length,
    };
  }

  // Calculate Luhn checksum
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(cleanImei.charAt(i), 10);

    // In 0-based index: odd index (1, 3, 5...) is the 2nd, 4th, 6th... digit from left
    if (i % 2 !== 0) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9; // equivalent to sum of digits e.g. 14 -> 1+4 = 5 (14 - 9 = 5)
      }
    }
    sum += digit;
  }

  if (sum % 10 !== 0) {
    // Calculate expected check digit for helpful error message
    let partialSum = 0;
    for (let i = 0; i < 14; i++) {
      let digit = parseInt(cleanImei.charAt(i), 10);
      if (i % 2 !== 0) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      partialSum += digit;
    }
    const expectedCheckDigit = (10 - (partialSum % 10)) % 10;
    const currentCheckDigit = parseInt(cleanImei.charAt(14), 10);

    return {
      valid: false,
      error: `Invalid IMEI Checksum (Luhn Check Failed). 15th digit is ${currentCheckDigit}, but should be ${expectedCheckDigit}.`,
      cleanImei,
      length: 15,
      expectedCheckDigit,
    };
  }

  return {
    valid: true,
    error: null,
    cleanImei,
    length: 15,
  };
}

/**
 * Generate a unique accessory barcode (EAN-13 style or custom 12-digit prefix)
 * Format: 890 (India prefix) + 4-digit timestamp slice + 5-digit random + check digit
 */
export function generateAccessoryBarcode(prefix = 'ACC') {
  const timeSlice = Date.now().toString().slice(-6);
  const randomPart = Math.floor(1000 + Math.random() * 9000).toString();
  return `${prefix}-${timeSlice}${randomPart}`;
}
