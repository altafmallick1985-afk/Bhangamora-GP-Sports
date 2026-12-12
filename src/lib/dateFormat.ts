/**
 * Utilities for consistent DD/MM/YYYY Date of Birth input, validation, and display.
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/**
 * Converts stored ISO YYYY-MM-DD dates (from older records) to DD/MM/YYYY.
 * Leaves already-formatted DD/MM/YYYY values untouched.
 */
export function formatDobDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}

/**
 * Formats user typing into DD/MM/YYYY with immediate automatic '/' insertion
 * after DD (2 digits) and MM (4 digits), while allowing natural backspacing.
 * Also converts pasted YYYY-MM-DD strings automatically.
 */
export function formatDobInput(raw: string, previousValue = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  const isDeleting = raw.length < previousValue.length;
  const digits = raw.replace(/\D/g, '').slice(0, 8);

  if (digits.length === 0) return '';

  if (digits.length < 2) {
    return digits;
  }
  if (digits.length === 2) {
    return isDeleting ? digits : `${digits}/`;
  }
  if (digits.length < 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  if (digits.length === 4) {
    const formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return isDeleting ? formatted : `${formatted}/`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

/**
 * Validates that a non-empty D.O.B string is a real calendar date in DD/MM/YYYY format.
 * Empty values are allowed when D.O.B is optional.
 */
export function isValidDob(raw: string): boolean {
  const normalized = formatDobDisplay(raw);
  if (!normalized) return true;

  const match = DMY_DATE_RE.exec(normalized);
  if (!match) return false;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2035) {
    return false;
  }

  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}
