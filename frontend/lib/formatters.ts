import type { Worker } from '@/types/worker';

/**
 * Normalizes any raw phone/WhatsApp input string into strict E.164 format.
 * Example: "98765 43210" -> "+919876543210"
 * Example: "+91 98765-43210" -> "+919876543210"
 */
export const normalizeWhatsAppNumber = (input: string): string => {
  if (!input) return '';
  
  // Strip all non-numeric characters except leading '+'
  const cleaned = input.trim().replace(/[^\d+]/g, '');

  if (cleaned.startsWith('+')) {
    return cleaned;
  }

  // If 10-digit Indian number without country code
  if (cleaned.length === 10) {
    return `+91${cleaned}`;
  }

  // If starts with country code numbers without '+'
  return `+${cleaned}`;
};

/**
 * Normalizes any worker code into standard uppercase format (e.g. '0035' -> 'WRK-0035', '35' -> 'WRK-0035', 'wrk-0035' -> 'WRK-0035')
 */
export const normalizeWorkerCode = (code?: string): string => {
  if (!code) return '';
  const trimmed = code.trim().toUpperCase();
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    return `WRK-${String(num).padStart(4, '0')}`;
  }
  const match = trimmed.match(/^WRK[-_\s]*0*(\d+)$/i);
  if (match && match[1]) {
    const num = parseInt(match[1], 10);
    return `WRK-${String(num).padStart(4, '0')}`;
  }
  return trimmed;
};

/**
 * Cleans a worker code or search term to bare numeric token for flexible comparison.
 * e.g. "WRK-0035", "wrk-35", "0035", "35" all become "35".
 */
export const cleanWorkerCodeForComparison = (code?: string): string => {
  if (!code) return '';
  const cleaned = code.trim().toLowerCase().replace(/^wrk[-_\s]*/i, '').replace(/^0+/, '');
  return cleaned || code.trim().toLowerCase();
};

/**
 * Compares two workers or objects containing worker name in strict alphabetical order (A to Z, 'a' at top).
 * If names are identical, falls back to workerCode.
 */
export const compareWorkerNames = (
  a?: { workerCode?: string; name?: string; workerName?: string } | string | null,
  b?: { workerCode?: string; name?: string; workerName?: string } | string | null
): number => {
  const getName = (item: any): string => {
    if (!item) return '';
    if (typeof item === 'string') return item.trim().toLowerCase();
    return (item.name || item.workerName || '').trim().toLowerCase();
  };

  const nameA = getName(a);
  const nameB = getName(b);

  if (!nameA && !nameB) return 0;
  if (!nameA) return 1;
  if (!nameB) return -1;

  const nameCmp = nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
  if (nameCmp !== 0) return nameCmp;

  const codeA = (typeof a === 'object' && a?.workerCode) ? a.workerCode : '';
  const codeB = (typeof b === 'object' && b?.workerCode) ? b.workerCode : '';
  return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
};

/**
 * Alias for worker sorting: sorts workers alphabetically by name (A to Z).
 */
export const compareWorkerCodes = compareWorkerNames;

/**
 * Generates a unambiguous display name for a worker to handle duplicate/same names.
 * Example: "Ramesh Kumar (#WRK-002)" or "Ramesh Kumar (+919876543210)"
 */
export const getWorkerDisplayName = (worker: Worker): string => {
  let name = worker.name || 'Worker';
  if (name.startsWith('org_')) {
    const phone = worker.phone ? normalizeWhatsAppNumber(worker.phone) : '';
    const last4 = phone ? phone.slice(-4) : worker.id.slice(-4);
    name = `Worker (${last4})`;
  }
  if (worker.workerCode) {
    return `${name} (#${worker.workerCode})`;
  }
  if (worker.phone) {
    return `${name} (${worker.phone})`;
  }
  const shortId = worker.id.slice(-4).toUpperCase();
  return `${name} (#${shortId})`;
};

/**
 * Formats a Date object, ISO string, timestamp number, Firestore Timestamp,
 * or 12h/24h time string to clean 12-hour HH:MM AM/PM format.
 */
export const formatTime = (val: any, fallback = '-'): string => {
  if (!val || val === '-') return fallback;

  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '-' || !trimmed) return fallback;

    // Direct match for 12-hour AM/PM format e.g. "10:00 AM" or "6:30 pm"
    const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match12 && match12[1] && match12[2] && match12[3]) {
      const hh = match12[1].padStart(2, '0');
      const mm = match12[2];
      const ampm = match12[3].toUpperCase();
      return `${hh}:${mm} ${ampm}`;
    }

    // Direct match for 24-hour time format e.g. "18:30" or "09:00"
    const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
    if (match24 && match24[1] && match24[2]) {
      let h = parseInt(match24[1], 10);
      const mm = match24[2];
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      const hh = String(h).padStart(2, '0');
      return `${hh}:${mm} ${ampm}`;
    }
  }

  try {
    let d: Date;
    if (typeof val === 'object' && 'toDate' in val && typeof val.toDate === 'function') {
      d = val.toDate();
    } else if (typeof val === 'object' && 'seconds' in val) {
      d = new Date(val.seconds * 1000);
    } else {
      d = new Date(val);
    }
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return fallback;
  }
};

/**
 * Converts a user time string (e.g. "06:30 PM", "18:30", "10:00 AM") and base date ("YYYY-MM-DD")
 * into a valid ISO 8601 string. Returns null if empty/invalid.
 */
export const convertTimeToIsoString = (timeStr: string | null | undefined, baseDateStr: string): string | null => {
  if (!timeStr || !timeStr.trim() || timeStr.trim() === '-') return null;
  const str = timeStr.trim();

  let hours = -1;
  let minutes = -1;

  const match12 = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12 && match12[1] && match12[2] && match12[3]) {
    let h = parseInt(match12[1], 10);
    minutes = parseInt(match12[2], 10);
    const ampm = match12[3].toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    hours = h;
  } else {
    const match24 = str.match(/^(\d{1,2}):(\d{2})$/);
    if (match24 && match24[1] && match24[2]) {
      hours = parseInt(match24[1], 10);
      minutes = parseInt(match24[2], 10);
    } else {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        return d.toISOString();
      }
      return null;
    }
  }

  if (hours < 0 || minutes < 0 || hours > 23 || minutes > 59) return null;

  const dateParts = baseDateStr.split('-').map((v) => parseInt(v, 10));
  const yyyy = dateParts[0] || new Date().getFullYear();
  const mm = dateParts[1] || (new Date().getMonth() + 1);
  const dd = dateParts[2] || new Date().getDate();

  const resultDate = new Date(yyyy, mm - 1, dd, hours, minutes, 0, 0);
  return resultDate.toISOString();
};

/**
 * Formats a Date object or current date to YYYY-MM-DD string.
 */
export const getTodayDateString = (date?: Date): string => {
  const d = date ? new Date(date) : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns the ledger wage amount for an attendance record.
 * If the accountant overrode the ledger amount (e.g. Dedhi/Double proof or out-of-pocket expense),
 * returns ledgerAmountOverride without altering the underlying attendance Hajri count.
 */
export const getAttendanceRecordWage = (
  record: { hajri?: number | null; isLedgerOverwritten?: boolean; ledgerAmountOverride?: number | null },
  dailyRate: number
): number => {
  if (
    record.isLedgerOverwritten &&
    typeof record.ledgerAmountOverride === 'number' &&
    !isNaN(record.ledgerAmountOverride) &&
    record.ledgerAmountOverride >= 0
  ) {
    return Math.round(record.ledgerAmountOverride);
  }
  const hajri = typeof record.hajri === 'number' && !isNaN(record.hajri) ? record.hajri : 0;
  return Math.round(hajri * (dailyRate > 0 ? dailyRate : 0));
};

export type UnifiedPaymentMethod = 'upi' | 'bank_transfer' | 'cash';

export const UNIFIED_PAYMENT_METHOD_OPTIONS: Array<{ value: UnifiedPaymentMethod; label: string }> = [
  { value: 'upi', label: 'GPay / PhonePe / Paytm / UPI' },
  { value: 'bank_transfer', label: 'Bank' },
  { value: 'cash', label: 'Cash' },
];

/**
 * Maps legacy/WhatsApp OCR payment methods (gpay, phonepe, paytm, upi, bank, bank_transfer, cash)
 * into the 3 unified dropdown options: 'upi' | 'bank_transfer' | 'cash'.
 */
export const normalizePaymentMethodForSelect = (method?: string | null): UnifiedPaymentMethod => {
  const m = (method || '').trim().toLowerCase();
  if (m === 'cash') return 'cash';
  if (m === 'bank_transfer' || m === 'bank' || m === 'neft' || m === 'imps' || m === 'rtgs' || m === 'razorpayx') {
    return 'bank_transfer';
  }
  return 'upi';
};

/**
 * Formats any stored paymentMethod into a clean display label.
 */
export const formatPaymentMethodLabel = (method?: string | null): string => {
  const normalized = normalizePaymentMethodForSelect(method);
  if (normalized === 'cash') return 'Cash';
  if (normalized === 'bank_transfer') return 'Bank';
  return 'UPI (GPay/PhonePe/Paytm)';
};
