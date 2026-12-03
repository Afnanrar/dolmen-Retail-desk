import { formatKarachiDateTime } from '@/lib/format';
import type { AdminCsvExportRecord } from '@/lib/data/types';

/**
 * Neutralizes CSV/Excel formula injection (OWASP CSV Injection mitigation).
 * Any cell beginning with =, +, -, @, tab, or carriage return (even after
 * leading whitespace) is prefixed with a single quote so spreadsheet engines
 * treat it strictly as literal text.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedLeading = str.replace(/^[\s\u00A0]+/, '');
  const isFormulaRisk =
    /^[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(trimmedLeading);

  const safeValue = isFormulaRisk ? `'${str}` : str;
  const escapedQuotes = safeValue.replace(/"/g, '""');
  return `"${escapedQuotes}"`;
}

/**
 * Serializes authorized Admin CSV export records containing server-decrypted
 * full CNIC numbers. Callers MUST verify active Admin authentication and
 * authorization on the server before invoking this function.
 */
export function buildRegistrationsCsv(records: AdminCsvExportRecord[]): string {
  const headers = [
    'Reference',
    'Customer Name',
    'CNIC',
    'Email',
    'Coupon No.',
    'Shopping Worth (PKR)',
    'Invoice(s)',
    'Agent Code',
    'Agent Name',
    'Status',
    'Submitted At (Asia/Karachi)',
  ];

  const rows = records.map((r) => [
    r.registrationRef,
    r.customerName,
    r.cnicPlaintext,
    r.email,
    r.couponNo,
    r.shoppingWorthPkr.toFixed(2),
    r.invoices.join(', '),
    r.submittedByCode,
    r.submittedByName,
    'Submitted',
    formatKarachiDateTime(r.submittedAt),
  ]);

  const lines = [headers, ...rows].map((cols) =>
    cols.map((cell) => escapeCsvCell(cell)).join(',')
  );

  // UTF-8 BOM + CRLF ensures clean rendering in Microsoft Excel
  return '\uFEFF' + lines.join('\r\n');
}
