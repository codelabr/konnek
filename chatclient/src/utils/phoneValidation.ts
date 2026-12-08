/**
 * Vietnam phone number validation
 * Valid prefixes: 03x, 05x, 07x, 08x, 09x
 * Length: 10 digits total
 */

// Vietnam mobile phone prefixes
const VIETNAM_PREFIXES = ['03', '05', '07', '08', '09'];

/**
 * Check if a phone number is a valid Vietnam mobile number
 */
export function isValidVietnamPhoneNumber(phoneNumber: string): boolean {
  // Remove all non-digit characters
  const digits = phoneNumber.replace(/\D/g, '');

  // Handle +84 prefix
  let normalizedDigits = digits;
  if (digits.startsWith('84') && digits.length === 11) {
    normalizedDigits = '0' + digits.slice(2);
  }

  // Must be exactly 10 digits
  if (normalizedDigits.length !== 10) {
    return false;
  }

  // Must start with valid prefix
  const prefix = normalizedDigits.slice(0, 2);
  return VIETNAM_PREFIXES.includes(prefix);
}

/**
 * Format a phone number for display
 * e.g., 0912345678 -> 0912 345 678
 */
export function formatPhoneNumber(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, '');

  // Handle +84 prefix
  let normalizedDigits = digits;
  if (digits.startsWith('84') && digits.length === 11) {
    normalizedDigits = '0' + digits.slice(2);
  }

  if (normalizedDigits.length === 10) {
    return `${normalizedDigits.slice(0, 4)} ${normalizedDigits.slice(4, 7)} ${normalizedDigits.slice(7)}`;
  }

  return phoneNumber;
}

/**
 * Normalize phone number to standard format (no spaces, no +84)
 * e.g., +84912345678 -> 0912345678
 */
export function normalizePhoneNumber(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, '');

  // Handle +84 prefix
  if (digits.startsWith('84') && digits.length === 11) {
    return '0' + digits.slice(2);
  }

  return digits;
}

