import { beforeAll, describe, expect, it } from 'vitest';
import {
  decryptCnic,
  encryptCnic,
  hashCnicForLookup,
  signToken,
  verifyTokenSignature,
} from '@/lib/security/crypto';
import { buildRegistrationsCsv, escapeCsvCell } from '@/lib/security/csv';
import type { AdminCsvExportRecord } from '@/lib/data/types';

beforeAll(() => {
  process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
  process.env.CNIC_ENCRYPTION_KEY =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.APP_HMAC_SECRET =
    'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';
});

describe('Security & Privacy primitives', () => {
  it('encrypts CNIC with authenticated AES-256-GCM using unique IVs and detects tampering', () => {
    const plain = '35202-7654321-3';
    const enc1 = encryptCnic(plain);
    const enc2 = encryptCnic(plain);

    expect(enc1).toMatch(/^v1:/);
    expect(enc1).not.toBe(enc2); // fresh random IV every time
    expect(enc1).not.toContain('35202');
    expect(decryptCnic(enc1)).toBe(plain);
    expect(decryptCnic(enc2)).toBe(plain);

    // Tamper with ciphertext
    const parts = enc1.split(':');
    parts[3] = Buffer.from('tampered-data').toString('base64');
    expect(() => decryptCnic(parts.join(':'))).toThrow();
  });

  it('produces consistent keyed HMAC blind index for CNIC lookups', () => {
    const h1 = hashCnicForLookup('35202-1234567-1');
    const h2 = hashCnicForLookup('3520212345671');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it('signs and verifies session tokens with constant-time check', () => {
    const payload = 'test-session-payload';
    const sig = signToken(payload);
    expect(verifyTokenSignature(payload, sig)).toBe(true);
    expect(verifyTokenSignature(payload + 'x', sig)).toBe(false);
    expect(verifyTokenSignature(payload, 'invalid-sig')).toBe(false);
  });

  it('prevents CSV formula injection and exports full decrypted CNIC for authorized Admin CSV downloads', () => {
    expect(escapeCsvCell('=CMD|\' /C calc\'!A0')).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(escapeCsvCell('+2+3')).toBe('"\'+2+3"');
    expect(escapeCsvCell('-100')).toBe('"\'-100"');
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(escapeCsvCell('  =HYPERLINK("http://evil")')).toBe(
      '"\'  =HYPERLINK(""http://evil"")"'
    );

    const sample: AdminCsvExportRecord = {
      id: 'id-1',
      registrationRef: 'REG-9001',
      customerName: '=HYPERLINK("https://bad.example")',
      cnicMasked: '•••••-•••••••-7',
      cnicPlaintext: '35202-7654321-7',
      email: 'test@example.com',
      couponNo: 'DM-9001',
      couponNormalized: 'DM-9001',
      shoppingWorthPkr: 15000,
      invoices: ['INV-9001', 'INV-9002'],
      consentConfirmed: true,
      status: 'submitted',
      submittedById: 'staff-1',
      submittedByCode: 'BA-01',
      submittedByName: 'Amina R.',
      submittedAt: '2026-12-02T09:14:00.000Z',
    };

    const csv = buildRegistrationsCsv([sample]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"CNIC"');
    expect(csv).toContain('"\'=HYPERLINK(""https://bad.example"")"');
    expect(csv).toContain('"35202-7654321-7"');
    expect(csv).not.toContain('•••••-•••••••-7');
  });
});
