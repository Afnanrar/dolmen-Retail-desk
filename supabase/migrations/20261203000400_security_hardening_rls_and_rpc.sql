-- ============================================================================
-- Migration 004: Phase 3 Security Hardening (Session-Bound RLS, Inactive Staff
-- Isolation, Automatic Session Revocation, and Hardened Registration RPC)
-- Project: Dolmen Mall Lahore – Retail Desk (BranHox Private Limited)
--
-- Security Design:
--   1. Distinguishes stateless JWT access-token expiration (jwt_exp = 3600s)
--      from immediate session revocation by checking `auth.sessions` and
--      `auth.users` inside `private.has_active_auth_session()`.
--   2. Closes inactive-BA direct PostgREST read on `public.staff_profiles` by
--      requiring `private.is_active_staff()` (which checks `is_active = true`,
--      non-banned/non-deleted `auth.users`, and an active `auth.sessions` row).
--   3. Revokes `auth.sessions` automatically when `staff_profiles.is_active`
--      transitions to `false`, and exposes a `service_role`-only session
--      revocation helper for admin password resets.
--   4. Hardens `public.create_customer_registration` inside the ACID
--      transaction with `FOR SHARE` row locking, explicit active-staff and
--      role checks (`ba`, `admin`), `auth.users` ban/deletion verification,
--      and live `auth.sessions` check. Notes explicitly that `auth.uid()` is
--      NULL under `service_role`, so server-side authenticated identity
--      verification (`supabase.auth.getUser()`) is mandatory before calling
--      this RPC.
-- ============================================================================

-- 1. Live Auth Session Verification Helper (in unexposed `private` schema)
CREATE OR REPLACE FUNCTION private.has_active_auth_session()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sid_text text := (SELECT auth.jwt() ->> 'session_id');
  v_sid uuid;
BEGIN
  IF v_uid IS NULL OR v_sid_text IS NULL OR btrim(v_sid_text) = '' THEN
    RETURN false;
  END IF;

  BEGIN
    v_sid := v_sid_text::uuid;
  EXCEPTION
    WHEN invalid_text_representation THEN
      RETURN false;
  END;

  RETURN EXISTS (
    SELECT 1
    FROM auth.sessions s
    JOIN auth.users u ON u.id = s.user_id
    WHERE s.id = v_sid
      AND s.user_id = v_uid
      AND (s.not_after IS NULL OR s.not_after > now())
      AND (u.banned_until IS NULL OR u.banned_until <= now())
      AND u.deleted_at IS NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION private.has_active_auth_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_active_auth_session() TO authenticated, service_role;

-- 2. Upgrade `private.is_active_admin()` and `private.is_active_staff()`
--    to enforce live session validity (immediate revocation on logout/ban).
CREATE OR REPLACE FUNCTION private.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT private.has_active_auth_session()
    AND EXISTS (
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
SET search_path = public, private, pg_temp
AS $$
  SELECT private.has_active_auth_session()
    AND EXISTS (
      SELECT 1
      FROM public.staff_profiles sp
      WHERE sp.id = (SELECT auth.uid())
        AND sp.role IN ('ba'::public.staff_role, 'admin'::public.staff_role)
        AND sp.is_active = true
    );
$$;

REVOKE ALL ON FUNCTION private.is_active_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_staff() TO authenticated, service_role;

-- 3. Harden `staff_profiles` SELECT policy so inactive or logged-out staff
--    cannot read even their own profile row via direct PostgREST access.
DROP POLICY IF EXISTS "staff_select_own_or_admin_all" ON public.staff_profiles;
CREATE POLICY "staff_select_own_or_admin_all"
  ON public.staff_profiles
  FOR SELECT
  TO authenticated
  USING (
    private.is_active_admin()
    OR (
      private.is_active_staff()
      AND id = (SELECT auth.uid())
    )
  );

-- 4. Automatic Session Revocation on Staff Deactivation (DB-level guarantee)
CREATE OR REPLACE FUNCTION private.revoke_sessions_on_staff_deactivation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF OLD.is_active IS DISTINCT FROM false AND NEW.is_active = false THEN
    DELETE FROM auth.sessions WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.revoke_sessions_on_staff_deactivation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_staff_profiles_revoke_sessions ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_revoke_sessions
  AFTER UPDATE OF is_active ON public.staff_profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.revoke_sessions_on_staff_deactivation();

-- 5. Service-role-only Session Revocation RPC (used during Admin password resets)
CREATE OR REPLACE FUNCTION public.revoke_staff_sessions(p_staff_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  IF p_staff_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_STAFF_ID' USING ERRCODE = '22023';
  END IF;

  DELETE FROM auth.sessions WHERE user_id = p_staff_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_staff_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_staff_sessions(uuid) TO service_role;

-- 6. Harden `public.create_customer_registration` Transaction Checks
--    IMPORTANT: Under `service_role`, `auth.uid()` is NULL and cannot alone
--    prove caller identity. Server routes MUST verify the live authenticated
--    user via `supabase.auth.getUser()` before invoking this RPC. Inside the
--    database transaction, we lock the staff profile row (`FOR SHARE`) and
--    enforce active staff status, allowed staff role (`ba` or `admin`),
--    non-banned/non-deleted `auth.users` state, and an active `auth.sessions`
--    record so inactive, banned, or logged-out accounts cannot register.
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
SET search_path = public, auth, pg_temp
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
  v_auth_active boolean := false;
  v_has_session boolean := false;
BEGIN
  IF p_submitted_by IS NULL THEN
    RAISE EXCEPTION 'STAFF_IDENTITY_REQUIRED'
      USING ERRCODE = '42501';
  END IF;

  -- Defensive anti-impersonation check when a user JWT claim is present.
  -- Note: under service_role, auth.uid() is NULL; caller identity must be
  -- enforced server-side via supabase.auth.getUser() prior to RPC invocation.
  IF v_jwt_uid IS NOT NULL AND v_jwt_uid <> p_submitted_by THEN
    RAISE EXCEPTION 'CALLER_IMPERSONATION_DENIED'
      USING ERRCODE = '42501';
  END IF;

  -- Lock staff profile row for the duration of the transaction to prevent
  -- concurrent deactivation races, and enforce active status + allowed role.
  SELECT * INTO v_staff
  FROM public.staff_profiles
  WHERE staff_profiles.id = p_submitted_by
  FOR SHARE;

  IF NOT FOUND OR v_staff.is_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'STAFF_INACTIVE_OR_NOT_FOUND'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_staff.role NOT IN ('ba'::public.staff_role, 'admin'::public.staff_role) THEN
    RAISE EXCEPTION 'STAFF_ROLE_NOT_AUTHORIZED'
      USING ERRCODE = '42501';
  END IF;

  -- Verify linked Supabase Auth account is neither deleted nor banned
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = p_submitted_by
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= now())
  ) INTO v_auth_active;

  IF NOT v_auth_active THEN
    RAISE EXCEPTION 'STAFF_AUTH_BANNED_OR_MISSING'
      USING ERRCODE = '42501';
  END IF;

  -- Verify the staff account currently holds at least one non-expired session
  SELECT EXISTS (
    SELECT 1
    FROM auth.sessions s
    WHERE s.user_id = p_submitted_by
      AND (s.not_after IS NULL OR s.not_after > now())
  ) INTO v_has_session;

  IF NOT v_has_session THEN
    RAISE EXCEPTION 'STAFF_SESSION_INACTIVE'
      USING ERRCODE = '42501';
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
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_customer_registration(
  uuid, text, text, text, text, text, text, numeric, text[], boolean, uuid
) TO service_role;
