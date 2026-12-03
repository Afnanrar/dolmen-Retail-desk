import 'server-only';
import crypto from 'node:crypto';
import { formatCnicInput, normalizeCnicDigits } from '@/lib/validation/registration';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_BYTES = 32;
const CIPHER_VERSION = 'v1';

// Deterministic development-only fallback used ONLY when NEXT_PUBLIC_DEMO_MODE=true
// and no key is supplied. Production mode strictly requires explicit 32-byte env keys.
const DEMO_FALLBACK_ENC_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const DEMO_FALLBACK_HMAC_KEY =
  'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

function resolveHexKey(
  envName: 'CNIC_ENCRYPTION_KEY' | 'APP_HMAC_SECRET',
  demoFallback: string
): Buffer {
  const raw = process.env[envName]?.trim();
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

  const hex = raw || (isDemo ? demoFallback : '');
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      `Server configuration error: ${envName} must be set to a 64-character hex string (32 bytes).`
    );
  }
  const buf = Buffer.from(hex, 'hex');
  if (buf.length !== KEY_BYTES) {
    throw new Error(`Invalid key length for ${envName}.`);
  }
  return buf;
}

export function encryptCnic(rawCnic: string): string {
  const normalized = formatCnicInput(rawCnic);
  const digits = normalizeCnicDigits(normalized);
  if (digits.length !== 13) {
    throw new Error('Cannot encrypt an invalid CNIC value.');
  }

  const key = resolveHexKey('CNIC_ENCRYPTION_KEY', DEMO_FALLBACK_ENC_KEY);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from('retail-desk:cnic:v1', 'utf8'));

  const ciphertext = Buffer.concat([
    cipher.update(normalized, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    CIPHER_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

export function decryptCnic(encryptedPayload: string): string {
  const parts = encryptedPayload.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
    throw new Error('Unsupported or malformed encrypted CNIC payload.');
  }

  const [, ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Incomplete encrypted CNIC payload.');
  }

  const key = resolveHexKey('CNIC_ENCRYPTION_KEY', DEMO_FALLBACK_ENC_KEY);
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(Buffer.from('retail-desk:cnic:v1', 'utf8'));
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return plaintext.toString('utf8');
}

export function hashCnicForLookup(rawCnic: string): string {
  const digits = normalizeCnicDigits(rawCnic);
  if (digits.length !== 13) {
    throw new Error('Cannot hash an invalid CNIC value.');
  }
  const hmacKey = resolveHexKey('APP_HMAC_SECRET', DEMO_FALLBACK_HMAC_KEY);
  return crypto
    .createHmac('sha256', hmacKey)
    .update(`cnic:v1:${digits}`)
    .digest('hex');
}

export function signToken(payload: string): string {
  const hmacKey = resolveHexKey('APP_HMAC_SECRET', DEMO_FALLBACK_HMAC_KEY);
  return crypto.createHmac('sha256', hmacKey).update(payload).digest('base64url');
}

export function verifyTokenSignature(payload: string, signature: string): boolean {
  const expected = signToken(payload);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
