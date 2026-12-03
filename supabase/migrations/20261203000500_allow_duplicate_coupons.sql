-- ============================================================================
-- Migration 005: Allow Duplicate Coupon Numbers Across Registrations
-- Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
--
-- Owner-Approved Final Business Rule Change:
--   - Manual coupon number entry remains mandatory (NOT NULL + CHECK).
--   - Duplicate coupon numbers are now permitted across registrations,
--     including registrations submitted by different Brand Ambassadors.
--   - Drops ONLY the UNIQUE constraint on `customer_registrations.coupon_normalized`
--     and adds a non-unique B-tree index to preserve fast coupon search.
--   - Preserves ALL other constraints and protections unchanged:
--       * `registration_ref` UNIQUE
--       * `idempotency_key` UNIQUE (accidental double-submit protection)
--       * `registration_invoices.invoice_normalized` UNIQUE (globally unique invoices)
--       * `public.create_customer_registration` ACID transaction, FOR SHARE lock,
--         active staff/role/session checks, RLS policies, and audit logging.
-- ============================================================================

ALTER TABLE public.customer_registrations
  DROP CONSTRAINT IF EXISTS customer_registrations_coupon_normalized_key;

CREATE INDEX IF NOT EXISTS idx_registrations_coupon_normalized
  ON public.customer_registrations (coupon_normalized);
