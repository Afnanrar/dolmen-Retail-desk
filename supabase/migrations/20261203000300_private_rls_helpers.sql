-- ============================================================================
-- Migration 003: Move RLS SECURITY DEFINER Helpers to Unexposed `private` Schema
-- Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
-- Resolves Supabase Security Advisor lint 0029
-- (`authenticated_security_definer_function_executable`) by removing helper
-- functions from PostgREST's exposed `public` schema while keeping RLS
-- policies recursion-free and fast.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_active_admin()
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

REVOKE ALL ON FUNCTION private.is_active_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_active_staff()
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

REVOKE ALL ON FUNCTION private.is_active_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_staff() TO authenticated, service_role;

-- Update RLS policies to reference private.* helpers
DROP POLICY IF EXISTS "staff_select_own_or_admin_all" ON public.staff_profiles;
CREATE POLICY "staff_select_own_or_admin_all"
  ON public.staff_profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR private.is_active_admin()
  );

DROP POLICY IF EXISTS "registrations_select_own_or_admin" ON public.customer_registrations;
CREATE POLICY "registrations_select_own_or_admin"
  ON public.customer_registrations
  FOR SELECT
  TO authenticated
  USING (
    private.is_active_admin()
    OR (
      private.is_active_staff()
      AND submitted_by = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "invoices_select_own_or_admin" ON public.registration_invoices;
CREATE POLICY "invoices_select_own_or_admin"
  ON public.registration_invoices
  FOR SELECT
  TO authenticated
  USING (
    private.is_active_admin()
    OR EXISTS (
      SELECT 1
      FROM public.customer_registrations cr
      WHERE cr.id = registration_invoices.registration_id
        AND cr.submitted_by = (SELECT auth.uid())
        AND private.is_active_staff()
    )
  );

DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (private.is_active_admin());

-- Remove exposed public.* copies now that policies reference private.*
DROP FUNCTION IF EXISTS public.is_active_admin();
DROP FUNCTION IF EXISTS public.is_active_staff();

