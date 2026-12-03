import { describe, expect, it } from 'vitest';
import {
  formatKarachiDateTime,
  formatKarachiTime,
  formatKarachiWeekdayDate,
  formatPkr,
  getInitials,
} from '@/lib/format';

describe('PKR and Asia/Karachi (PKT) Formatters', () => {
  it('formats PKR currency cleanly for whole and decimal amounts', () => {
    expect(formatPkr(0)).toBe('PKR 0');
    expect(formatPkr(25000)).toBe('PKR 25,000');
    expect(formatPkr(1250000.5)).toBe('PKR 1,250,000.50');
  });

  it('formats timestamps deterministically in UTC+05:00 (PKT)', () => {
    const iso = '2026-05-15T09:30:00.000Z'; // 2:30 PM PKT
    expect(formatKarachiTime(iso)).toBe('2:30 PM');
    expect(formatKarachiDateTime(iso)).toBe('15 May, 2:30 PM');
    expect(formatKarachiWeekdayDate(iso)).toBe('Friday, 15 May');
  });

  it('computes staff initials cleanly', () => {
    expect(getInitials('Ayesha Khan')).toBe('AK');
    expect(getInitials('Zainab')).toBe('ZA');
    expect(getInitials('')).toBe('BA');
  });
});
