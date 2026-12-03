-- ============================================================================
-- Migration 001: Initial Schema, Constraints, Indexes, and Transactional RPC
-- Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
-- Security Design:
--   - All timestamps stored as timestamptz (UTC), displayed in Asia/Karachi.
--   - CNIC is stored using server-side AES-256-GCM authenticated encryption
--     (cnic_encrypted) + keyed HMAC-SHA256 blind index (cnic_hash) + masked
--     display value (cnic_masked). Plaintext CNIC is never stored in Postgres.
--   - create_customer_registration RPC is executable ONLY by service_role
--     (revoked from PUBLIC, anon, and authenticated) so no client can bypass
--     server-side Zod validation, CNIC encryption, or BA attribution via
--     direct PostgREST calls.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Domain Enums
DO $$ BEGIN
  CREATE TYPE public.staff_role AS ENUM ('admin', 'ba');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.registration_status AS ENUM ('submitted');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Reference Number Sequence (e.g., REG-1001, REG-1002, ...)
CREATE SEQUENCE IF NOT EXISTS public.registration_ref_seq
  START WITH 1001
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- 3. Staff Profiles (linked 1:1 with Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  staff_code text NOT NULL UNIQUE CHECK (staff_code ~ '^[A-Z]{2,5}-[0-9]{2,4}$'),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2 AND char_length(full_name) <= 120),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email))),
  role public.staff_role NOT NULL DEFAULT 'ba',
  is_active boolean NOT NULL DEFAULT true,
  location_name text NOT NULL DEFAULT 'Dolmen Mall Lahore',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Customer Registrations
CREATE TABLE IF NOT EXISTS public.customer_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_ref text NOT NULL UNIQUE CHECK (registration_ref ~ '^REG-[0-9]+$'),
  idempotency_key uuid NOT NULL UNIQUE,
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) >= 2 AND char_length(customer_name) <= 120),
  cnic_encrypted text NOT NULL CHECK (cnic_encrypted ~ '^v1:[A-Za-z0-9+/=]{12,}:[A-Za-z0-9+/=]{16,}:[A-Za-z0-9+/=]{8,}$'),
  cnic_hash text NOT NULL CHECK (cnic_hash ~ '^[0-9a-f]{64}$'),
  cnic_masked text NOT NULL CHECK (cnic_masked ~ '^•••••-•••••••-[0-9]$'),
  email text NOT NULL CHECK (email = lower(trim(email)) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  coupon_no text NOT NULL CHECK (char_length(trim(coupon_no)) >= 2 AND char_length(coupon_no) <= 64),
  coupon_normalized text NOT NULL UNIQUE CHECK (coupon_normalized = upper(trim(coupon_no))),
  shopping_worth_pkr numeric(12, 2) NOT NULL CHECK (shopping_worth_pkr > 0 AND shopping_worth_pkr <= 999999999.99),
  consent_confirmed boolean NOT NULL CHECK (consent_confirmed = true),
  status public.registration_status NOT NULL DEFAULT 'submitted',
  submitted_by uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Registration Invoices (normalized 1-to-many invoices per registration)
CREATE TABLE IF NOT EXISTS public.registration_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES public.customer_registrations(id) ON DELETE CASCADE,
  invoice_no text NOT NULL CHECK (char_length(trim(invoice_no)) >= 2 AND char_length(invoice_no) <= 64),
  invoice_normalized text NOT NULL UNIQUE CHECK (invoice_normalized = upper(trim(invoice_no))),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Append-Only Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL CHECK (char_length(trim(action)) >= 2),
  target_type text NOT NULL CHECK (char_length(trim(target_type)) >= 2),
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Updated-at Trigger for staff_profiles
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_staff_profiles_updated_at ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_updated_at
  BEFORE UPDATE ON public.staff_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 8. Performance & RLS Indexes
CREATE INDEX IF NOT EXISTS idx_staff_profiles_role_active
  ON public.staff_profiles (role, is_active);

CREATE INDEX IF NOT EXISTS idx_registrations_submitted_by_at
  ON public.customer_registrations (submitted_by, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_registrations_submitted_at_desc
  ON public.customer_registrations (submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_registrations_cnic_hash
  ON public.customer_registrations (cnic_hash);

CREATE INDEX IF NOT EXISTS idx_registrations_customer_name_lower
  ON public.customer_registrations (lower(customer_name));

CREATE INDEX IF NOT EXISTS idx_registration_invoices_reg_id
  ON public.registration_invoices (registration_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action
  ON public.audit_logs (actor_id, action);

-- 9. SECURITY DEFINER Helper Functions (prevent RLS recursion)
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.id = (SELECT auth.uid())
      AND sp.role = 'admin'
      AND sp.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.id = (SELECT auth.uid())
      AND sp.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_staff() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated, service_role;

-- 10. Atomic, Idempotent Registration + Invoice Creation RPC
-- Guarantees that customer_registrations, registration_invoices, and audit_logs
-- succeed or roll back together in a single ACID PostgreSQL transaction.
-- Strictly restricted to service_role (invoked only from authenticated server API).
CREATE OR REPLACE FUNCTION public.create_customer_registration(
  p_idempotency_key uuid,
  p_customer_name text,
  p_cnic_encrypted text,
  p_cnic_hash text,
  p_cnic_masked text,
  p_email text,
  p_coupon_no text,
  p_shopping_worth_pkr numeric,
  p_invoices text[],
  p_consent_confirmed boolean,
  p_submitted_by uuid
)
RETURNS TABLE (
  id uuid,
  registration_ref text,
  submitted_at timestamptz,
  was_duplicate_idempotency boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.customer_registrations%ROWTYPE;
  v_staff public.staff_profiles%ROWTYPE;
  v_reg_id uuid;
  v_reg_ref text;
  v_submitted_at timestamptz;
  v_coupon_norm text;
  v_inv text;
  v_inv_norm text;
  v_seen_invoices text[] := ARRAY[]::text[];
  v_jwt_uid uuid := auth.uid();
BEGIN
  -- Defensive anti-impersonation check if invoked with a JWT context
  IF v_jwt_uid IS NOT NULL AND v_jwt_uid <> p_submitted_by THEN
    RAISE EXCEPTION 'CALLER_IMPERSONATION_DENIED'
      USING ERRCODE = '42501';
  END IF;

  -- Verify active staff account
  SELECT * INTO v_staff
  FROM public.staff_profiles
  WHERE staff_profiles.id = p_submitted_by
    AND staff_profiles.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STAFF_INACTIVE_OR_NOT_FOUND'
      USING ERRCODE = 'P0001';
  END IF;

  -- Idempotency check: if already committed for this key by the same staff member, return existing record
  SELECT * INTO v_existing
  FROM public.customer_registrations
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing.submitted_by <> p_submitted_by THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY
      SELECT v_existing.id, v_existing.registration_ref, v_existing.submitted_at, true;
    RETURN;
  END IF;

  -- Validate consent & invoices array
  IF p_consent_confirmed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CONSENT_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  IF p_invoices IS NULL OR array_length(p_invoices, 1) IS NULL OR array_length(p_invoices, 1) < 1 THEN
    RAISE EXCEPTION 'INVOICE_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  v_coupon_norm := upper(trim(p_coupon_no));
  v_reg_ref := 'REG-' || nextval('public.registration_ref_seq')::text;
  v_submitted_at := now();

  INSERT INTO public.customer_registrations (
    registration_ref,
    idempotency_key,
    customer_name,
    cnic_encrypted,
    cnic_hash,
    cnic_masked,
    email,
    coupon_no,
    coupon_normalized,
    shopping_worth_pkr,
    consent_confirmed,
    status,
    submitted_by,
    submitted_at
  ) VALUES (
    v_reg_ref,
    p_idempotency_key,
    trim(p_customer_name),
    p_cnic_encrypted,
    p_cnic_hash,
    p_cnic_masked,
    lower(trim(p_email)),
    v_coupon_norm,
    v_coupon_norm,
    round(p_shopping_worth_pkr::numeric, 2),
    true,
    'submitted',
    p_submitted_by,
    v_submitted_at
  )
  RETURNING customer_registrations.id INTO v_reg_id;

  FOREACH v_inv IN ARRAY p_invoices LOOP
    v_inv_norm := upper(trim(v_inv));
    IF char_length(v_inv_norm) < 2 THEN
      RAISE EXCEPTION 'INVALID_INVOICE_FORMAT' USING ERRCODE = 'P0001';
    END IF;
    IF v_inv_norm = ANY(v_seen_invoices) THEN
      RAISE EXCEPTION 'DUPLICATE_INVOICE_IN_REQUEST' USING ERRCODE = '23505';
    END IF;
    v_seen_invoices := array_append(v_seen_invoices, v_inv_norm);

    INSERT INTO public.registration_invoices (
      registration_id,
      invoice_no,
      invoice_normalized
    ) VALUES (
      v_reg_id,
      v_inv_norm,
      v_inv_norm
    );
  END LOOP;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    target_type,
    target_id,
    metadata
  ) VALUES (
    p_submitted_by,
    v_staff.role::text,
    'registration_created',
    'customer_registration',
    v_reg_ref,
    jsonb_build_object(
      'coupon_normalized', v_coupon_norm,
      'invoice_count', array_length(v_seen_invoices, 1),
      'shopping_worth_pkr', round(p_shopping_worth_pkr::numeric, 2)
    )
  );

  RETURN QUERY
    SELECT v_reg_id, v_reg_ref, v_submitted_at, false;
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_registration(
  uuid, text, text, text, text, text, text, numeric, text[], boolean, uuid
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.create_customer_registration(
  uuid, text, text, text, text, text, text, numeric, text[], boolean, uuid
) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_customer_registration(
  uuid, text, text, text, text, text, text, numeric, text[], boolean, uuid
) TO service_role;
