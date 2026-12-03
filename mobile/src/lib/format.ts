const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function toKarachiDate(input: Date | string): Date {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Date(d.getTime() + PKT_OFFSET_MS);
}

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;
  const fixed = isWhole ? Math.round(safe).toString() : safe.toFixed(2);
  const parts = fixed.split('.');
  const intPart = (parts[0] ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts[1] ? `PKR ${intPart}.${parts[1]}` : `PKR ${intPart}`;
}

export function formatKarachiTime(input: Date | string): string {
  const d = toKarachiDate(input);
  const h24 = d.getUTCHours();
  const mins = String(d.getUTCMinutes()).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${period}`;
}

export function formatKarachiDateTime(input: Date | string): string {
  const d = toKarachiDate(input);
  const day = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTHS[d.getUTCMonth()] ?? 'Jan';
  return `${day} ${mon}, ${formatKarachiTime(input)}`;
}

export function formatKarachiWeekdayDate(input: Date | string): string {
  const d = toKarachiDate(input);
  const weekday = WEEKDAYS[d.getUTCDay()] ?? 'Monday';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTHS[d.getUTCMonth()] ?? 'Jan';
  return `${weekday}, ${day} ${mon}`;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BA';
  if (parts.length === 1) return (parts[0] ?? 'BA').slice(0, 2).toUpperCase();
  const first = parts[0]?.[0] ?? 'B';
  const last = parts[parts.length - 1]?.[0] ?? 'A';
  return `${first}${last}`.toUpperCase();
}
