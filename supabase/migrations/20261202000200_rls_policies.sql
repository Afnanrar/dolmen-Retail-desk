-- ============================================================================
-- Migration 002: Row Level Security (RLS), Column-Level Privileges & Hardening
-- Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
-- Security Design:
--   - RLS is enabled and forced on every table in public schema.
--   - Public (anon) has ZERO access to any table, sequence, or helper function.
--   - Authenticated users have READ-ONLY (SELECT) privileges governed by RLS.
--   - Direct PostgREST INSERT/UPDATE/DELETE by authenticated users is DENIED on
--     all tables so no client can bypass server-side Zod validation, AES-256-GCM
--     CNIC encryption, idempotency, role checks, or audit logging.
--   - Column-level SELECT grants on customer_registrations EXCLUDE
--     cnic_encrypted and cnic_hash so sensitive cryptographic CNIC fields are
--     inaccessible via any authenticated or anon query.
--   - All auth.uid() calls are wrapped in (SELECT auth.uid()) for initPlan caching.
-- ============================================================================

-- 1. Revoke all broad defaults from PUBLIC, anon, and authenticated
REVOKE ALL ON public.staff_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.customer_registrations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.registration_invoices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.registration_ref_seq FROM PUBLIC, anon, authenticated;

-- 2. Grant strictly minimal READ privileges to authenticated role (RLS governs rows)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.staff_profiles TO authenticated;
GRANT SELECT (
  id,
  registration_ref,
  idempotency_key,
  customer_name,
  cnic_masked,
  email,
  coupon_no,
  coupon_normalized,
  shopping_worth_pkr,
  consent_confirmed,
  status,
  submitted_by,
  submitted_at,
  created_at
) ON public.customer_registrations TO authenticated;
GRANT SELECT ON public.registration_invoices TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

-- 3. Enable & force RLS on all tables
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.customer_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_registrations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.registration_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_invoices FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 4. staff_profiles policies (READ-ONLY for authenticated; writes via Admin API)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "staff_select_own_or_admin_all" ON public.staff_profiles;
DROP POLICY IF EXISTS "admin_insert_staff_profiles" ON public.staff_profiles;
DROP POLICY IF EXISTS "admin_update_staff_profiles" ON public.staff_profiles;

CREATE POLICY "staff_select_own_or_admin_all"
  ON public.staff_profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR public.is_active_admin()
  );

-- ----------------------------------------------------------------------------
-- 5. customer_registrations policies (READ-ONLY for authenticated; writes via RPC)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "registrations_select_own_or_admin" ON public.customer_registrations;
DROP POLICY IF EXISTS "registrations_insert_active_staff_own" ON public.customer_registrations;

CREATE POLICY "registrations_select_own_or_admin"
  ON public.customer_registrations
  FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_staff()
      AND submitted_by = (SELECT auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 6. registration_invoices policies (READ-ONLY for authenticated; writes via RPC)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "invoices_select_own_or_admin" ON public.registration_invoices;
DROP POLICY IF EXISTS "invoices_insert_own_registration" ON public.registration_invoices;

CREATE POLICY "invoices_select_own_or_admin"
  ON public.registration_invoices
  FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR EXISTS (
      SELECT 1
      FROM public.customer_registrations cr
      WHERE cr.id = registration_invoices.registration_id
        AND cr.submitted_by = (SELECT auth.uid())
        AND public.is_active_staff()
    )
  );

-- ----------------------------------------------------------------------------
-- 7. audit_logs policies (Admin READ-ONLY; append-only writes via server/RPC)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_active_staff_insert" ON public.audit_logs;

CREATE POLICY "audit_logs_admin_select"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_active_admin());
