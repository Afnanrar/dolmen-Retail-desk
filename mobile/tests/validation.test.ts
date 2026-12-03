import { describe, expect, it } from 'vitest';
import {
  findDuplicateInvoices,
  formatCnicInput,
  isValidCnicFormat,
  loginSchema,
  maskCnic,
  normalizeCoupon,
  parseAndNormalizeInvoices,
  registrationFormSchema,
} from '@/lib/validation';

describe('Mobile Registration & Login Validation', () => {
  it('formats 13-digit Pakistani CNIC incrementally and masks securely', () => {
    expect(formatCnicInput('3520212345671')).toBe('35202-1234567-1');
    expect(formatCnicInput('35202-1234567-1-999')).toBe('35202-1234567-1');
    expect(isValidCnicFormat('35202-1234567-1')).toBe(true);
    expect(isValidCnicFormat('35202-123456-1')).toBe(false);
    expect(maskCnic('35202-1234567-1')).toBe('•••••-•••••••-1');
    expect(maskCnic('invalid')).toBe('Not provided');
  });

  it('parses comma/semicolon/newline separated invoices and detects within-entry duplicates', () => {
    const parsed = parseAndNormalizeInvoices(' inv-101, INV-102 ; inv-101 \n inv-103 ');
    expect(parsed).toEqual(['INV-101', 'INV-102', 'INV-101', 'INV-103']);
    expect(findDuplicateInvoices(parsed)).toEqual(['INV-101']);
  });

  it('normalizes manual coupons to uppercase and permits duplicate coupon usage across entries', () => {
    expect(normalizeCoupon('  cpn-404  ')).toBe('CPN-404');

    const payload = {
      customerName: 'Ayesha Tariq',
      cnic: '3520212345671',
      email: 'AYESHA@Example.COM',
      couponNo: 'cpn-shared-01',
      shoppingWorthPkr: '18500.50',
      invoicesInput: 'inv-5001, inv-5002',
      consentConfirmed: true,
    };

    const first = registrationFormSchema.safeParse(payload);
    const second = registrationFormSchema.safeParse({
      ...payload,
      customerName: 'Bilal Ahmed',
      invoicesInput: 'inv-5003',
    });

    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    if (first.success) {
      expect(first.data.cnic).toBe('35202-1234567-1');
      expect(first.data.email).toBe('ayesha@example.com');
      expect(first.data.couponNo).toBe('CPN-SHARED-01');
      expect(first.data.shoppingWorthPkr).toBe(18500.5);
    }
  });

  it('rejects missing consent, duplicate invoices in one entry, zero worth, and invalid CNIC', () => {
    const bad = registrationFormSchema.safeParse({
      customerName: 'A',
      cnic: '12345',
      email: 'not-an-email',
      couponNo: '',
      shoppingWorthPkr: '0',
      invoicesInput: 'INV-1, INV-1',
      consentConfirmed: false,
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const fields = new Set(bad.error.issues.map((i) => i.path[0]));
      expect(fields.has('customerName')).toBe(true);
      expect(fields.has('cnic')).toBe(true);
      expect(fields.has('email')).toBe(true);
      expect(fields.has('couponNo')).toBe(true);
      expect(fields.has('shoppingWorthPkr')).toBe(true);
      expect(fields.has('invoicesInput')).toBe(true);
      expect(fields.has('consentConfirmed')).toBe(true);
    }
  });

  it('validates BA login credentials', () => {
    expect(
      loginSchema.safeParse({ email: 'ba01@branhox.com', password: 'Password123!' }).success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: 'invalid', password: '123' }).success
    ).toBe(false);
  });
});
