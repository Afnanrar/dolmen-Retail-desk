import { describe, expect, it } from 'vitest';
import {
  createRegistrationApiSchema,
  formatCnicInput,
  isValidCnicFormat,
  maskCnic,
  normalizeCoupon,
  parseAndNormalizeInvoices,
  registrationFormSchema,
} from '@/lib/validation/registration';

describe('Customer registration validation & normalization', () => {
  it('formats and validates Pakistani 13-digit CNICs', () => {
    expect(formatCnicInput('3520212345671')).toBe('35202-1234567-1');
    expect(formatCnicInput('35202-1234567-1999')).toBe('35202-1234567-1');
    expect(isValidCnicFormat('35202-1234567-1')).toBe(true);
    expect(isValidCnicFormat('35202-123456-1')).toBe(false);
    expect(isValidCnicFormat('abcde-1234567-1')).toBe(false);
    expect(maskCnic('35202-1234567-9')).toBe('•••••-•••••••-9');
  });

  it('normalizes coupons and multiple invoices cleanly', () => {
    expect(normalizeCoupon('  dm-1099  ')).toBe('DM-1099');
    expect(parseAndNormalizeInvoices(' inv-101, inv-102 ; inv-103 ')).toEqual([
      'INV-101',
      'INV-102',
      'INV-103',
    ]);
  });

  it('accepts valid registration data with multiple invoices and 2-decimal PKR value', () => {
    const parsed = registrationFormSchema.safeParse({
      customerName: 'Ayesha Khan',
      cnic: '3520212345670',
      email: 'Ayesha@Example.com',
      couponNo: ' dm-2050 ',
      shoppingWorthPkr: '12500.75',
      invoicesInput: 'inv-5001, inv-5002',
      consentConfirmed: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.cnic).toBe('35202-1234567-0');
      expect(parsed.data.email).toBe('ayesha@example.com');
      expect(parsed.data.couponNo).toBe('DM-2050');
      expect(parsed.data.shoppingWorthPkr).toBe(12500.75);
    }
  });

  it('rejects invalid CNIC, invalid email, zero/negative worth, >2 decimals, duplicate invoices, and missing consent', () => {
    const invalid = registrationFormSchema.safeParse({
      customerName: 'A',
      cnic: '12345',
      email: 'not-an-email',
      couponNo: '!',
      shoppingWorthPkr: -50,
      invoicesInput: 'INV-100, inv-100',
      consentConfirmed: false,
    });

    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const fields = invalid.error.flatten().fieldErrors;
      expect(fields.customerName).toBeDefined();
      expect(fields.cnic).toBeDefined();
      expect(fields.email).toBeDefined();
      expect(fields.couponNo).toBeDefined();
      expect(fields.shoppingWorthPkr).toBeDefined();
      expect(fields.invoicesInput).toBeDefined();
      expect(fields.consentConfirmed).toBeDefined();
    }

    const tooManyDecimals = registrationFormSchema.safeParse({
      customerName: 'Ayesha Khan',
      cnic: '35202-1234567-0',
      email: 'ayesha@example.com',
      couponNo: 'DM-2051',
      shoppingWorthPkr: '100.123',
      invoicesInput: 'INV-5003',
      consentConfirmed: true,
    });
    expect(tooManyDecimals.success).toBe(false);
  });

  it('strictly rejects forged BA attribution fields in registration API payloads', () => {
    const basePayload = {
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      customerName: 'Ayesha Khan',
      cnic: '35202-1234567-0',
      email: 'ayesha@example.com',
      couponNo: 'DM-2052',
      shoppingWorthPkr: 2500,
      invoicesInput: 'INV-5004',
      consentConfirmed: true,
    };

    expect(createRegistrationApiSchema.safeParse(basePayload).success).toBe(
      true
    );

    for (const forged of [
      { submittedBy: '22222222-2222-4222-8222-222222222222' },
      { submitted_by: '22222222-2222-4222-8222-222222222222' },
      { submittedByCode: 'BA-92' },
      { staffId: '22222222-2222-4222-8222-222222222222' },
      { role: 'admin' },
    ]) {
      const res = createRegistrationApiSchema.safeParse({
        ...basePayload,
        ...forged,
      });
      expect(res.success).toBe(false);
    }
  });
});
