import { z } from 'zod';

/**
 * Formats a raw string into Pakistani CNIC display format: XXXXX-XXXXXXX-X
 * Note: Format validation does NOT verify customer identity (NADRA check is out of scope).
 */
export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function normalizeCnicDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isValidCnicFormat(raw: string): boolean {
  const digits = normalizeCnicDigits(raw);
  return /^\d{13}$/.test(digits);
}

export function maskCnic(raw: string): string {
  const digits = normalizeCnicDigits(raw);
  if (digits.length !== 13) return 'Not provided';
  return `•••••-•••••••-${digits.slice(-1)}`;
}

export function normalizeCoupon(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function parseAndNormalizeInvoices(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((item) => item.trim().replace(/\s+/g, ' ').toUpperCase())
    .filter(Boolean);
}

export function findDuplicateInvoices(invoices: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const inv of invoices) {
    if (seen.has(inv)) {
      duplicates.add(inv);
    } else {
      seen.add(inv);
    }
  }
  return Array.from(duplicates);
}

const SAFE_REF_REGEX = /^[A-Z0-9][A-Z0-9\-/_]{1,63}$/;

export const registrationFormSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, 'Enter the customer full name (at least 2 characters).')
    .max(120, 'Customer name must be 120 characters or fewer.'),
  cnic: z
    .string()
    .trim()
    .refine(isValidCnicFormat, {
      message: 'Enter a valid 13-digit Pakistani CNIC (00000-0000000-0).',
    })
    .transform((val) => formatCnicInput(val)),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid customer email address.'),
  couponNo: z
    .string()
    .trim()
    .transform(normalizeCoupon)
    .refine((val) => SAFE_REF_REGEX.test(val), {
      message:
        'Enter a valid coupon number (letters, numbers, hyphens, at least 2 characters).',
    }),
  shoppingWorthPkr: z
    .union([z.string(), z.number()])
    .transform((val) => {
      if (typeof val === 'number') return val;
      const trimmed = val.trim();
      return trimmed === '' ? Number.NaN : Number(trimmed);
    })
    .refine((val) => Number.isFinite(val), {
      message: 'Enter a valid positive PKR amount.',
    })
    .refine((val) => val > 0, {
      message: 'Shopping worth must be greater than PKR 0.',
    })
    .refine((val) => val <= 999_999_999.99, {
      message: 'Shopping worth exceeds maximum allowed limit.',
    })
    .refine((val) => Math.abs(Math.round(val * 100) - val * 100) < 0.001, {
      message: 'Shopping worth may have at most 2 decimal places.',
    }),
  invoicesInput: z
    .string()
    .trim()
    .superRefine((val, ctx) => {
      const parsed = parseAndNormalizeInvoices(val);
      if (parsed.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter at least one invoice number.',
        });
        return;
      }
      if (parsed.length > 25) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At most 25 invoice numbers may be entered per registration.',
        });
        return;
      }
      const invalid = parsed.find((inv) => !SAFE_REF_REGEX.test(inv));
      if (invalid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Invoice "${invalid}" has an invalid format. Use letters, numbers, or hyphens.`,
        });
        return;
      }
      const dups = findDuplicateInvoices(parsed);
      if (dups.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate invoice number in entry: ${dups.join(', ')}.`,
        });
      }
    }),
  consentConfirmed: z.boolean().refine((val) => val === true, {
    message: 'Customer consent is required before saving this registration.',
  }),
});

export type RegistrationFormValues = z.input<typeof registrationFormSchema>;
export type ParsedRegistrationForm = z.output<typeof registrationFormSchema>;

export const createRegistrationApiSchema = registrationFormSchema
  .extend({
    idempotencyKey: z
      .string()
      .uuid('Missing or invalid submission idempotency key.'),
  })
  .strict();

export type CreateRegistrationApiInput = z.output<
  typeof createRegistrationApiSchema
>;

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid staff email.'),
    password: z
      .string()
      .min(6, 'Enter your password (at least 6 characters).'),
  })
  .strict();

export const createStaffSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter the staff member full name.')
      .max(120, 'Name must be 120 characters or fewer.'),
    staffCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z]{2,5}-[0-9]{2,4}$/,
        'Staff ID must follow a format like BA-08 or AD-02.'
      ),
    email: z.string().trim().toLowerCase().email('Enter a valid staff email.'),
    password: z
      .string()
      .min(8, 'Initial password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    role: z.enum(['ba', 'admin']).default('ba'),
  })
  .strict();

export const updateStaffStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const resetStaffPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'Temporary password must be at least 8 characters.')
      .max(128)
      .optional(),
    sendResetEmail: z.boolean().optional(),
  })
  .strict();
