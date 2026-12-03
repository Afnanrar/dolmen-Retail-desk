/**
 * Phase 2 + Phase 3 Real Supabase Integration, Concurrency & Security Audit Suite
 * Runs against:
 *   - Live Next.js server on http://127.0.0.1:3000 (NEXT_PUBLIC_DEMO_MODE=false)
 *   - Live dedicated Supabase project configured in .env.local
 *
 * Uses strictly synthetic temporary test accounts and cleans up ONLY its own
 * created records and accounts in a guaranteed finally block.
 * Never logs passwords, secrets, tokens, or sensitive customer PII.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

assert.ok(SUPABASE_URL && ANON_KEY && SERVICE_KEY, 'Supabase env vars required');
assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE, 'false', 'Must run with NEXT_PUBLIC_DEMO_MODE=false');

const adminDb = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const anonDb = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function createTokenClient(accessToken) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

function getJwtRemainingSeconds(jwt) {
  const parts = jwt.split('.');
  assert.equal(parts.length, 3, 'Expected valid JWT structure');
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  return payload.exp - Math.floor(Date.now() / 1000);
}

function extractAccessTokenFromCookies(cookieMap) {
  // @supabase/ssr stores either `sb-<ref>-auth-token` or chunked `.0`, `.1`, ...
  const entries = Array.from(cookieMap.entries())
    .filter(([k]) => k.includes('-auth-token'))
    .sort(([a], [b]) => a.localeCompare(b));
  assert.ok(entries.length > 0, 'Expected Supabase auth cookie');
  let raw = entries.map(([, v]) => decodeURIComponent(v)).join('');
  if (raw.startsWith('base64-')) {
    raw = Buffer.from(raw.slice('base64-'.length), 'base64url').toString('utf8');
  }
  const parsed = JSON.parse(raw);
  assert.ok(parsed.access_token, 'Expected access_token in Supabase auth cookie');
  return parsed.access_token;
}

class CookieJarClient {
  cookies = new Map();

  setFromResponse(res) {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];
    for (const raw of setCookies) {
      if (!raw) continue;
      const first = raw.split(';')[0];
      const eq = first.indexOf('=');
      if (eq === -1) continue;
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (!v || raw.toLowerCase().includes('max-age=0')) {
        this.cookies.delete(k);
      } else {
        this.cookies.set(k, v);
      }
    }
  }

  cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async req(urlPath, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    const ch = this.cookieHeader();
    if (ch && !headers.Cookie) headers.Cookie = ch;
    const res = await fetch(`${BASE}${urlPath}`, {
      ...opts,
      headers,
      redirect: opts.redirect || 'manual',
    });
    this.setFromResponse(res);
    return res;
  }
}

const runTag = crypto.randomBytes(3).toString('hex').toUpperCase();
const createdUserIds = [];
const createdRegIds = [];
const stats = {
  authTests: 0,
  registrationTests: 0,
  adminDashboardTests: 0,
  securityRlsTests: 0,
  concurrencyTests: 0,
  phase3SecurityTests: 0,
};
const phase3Audit = {
  ba93ReactivatedBeforeConcurrency: false,
  jwtRemainingSecondsAtInactiveCheck: null,
  jwtRemainingSecondsAtBaLogoutCheck: null,
  jwtRemainingSecondsAtAdminLogoutCheck: null,
};

function genPassword() {
  return `Tst!${crypto.randomBytes(12).toString('base64url')}9A`;
}

async function run() {
  const adminEmail = `qa-admin-${runTag.toLowerCase()}@dolmen-qa.test`;
  const adminPw = genPassword();
  const ba1Email = `qa-ba91-${runTag.toLowerCase()}@dolmen-qa.test`;
  const ba1Pw = genPassword();
  const ba2Email = `qa-ba92-${runTag.toLowerCase()}@dolmen-qa.test`;
  const ba2Pw = genPassword();
  const ba3Email = `qa-ba93-${runTag.toLowerCase()}@dolmen-qa.test`;
  const ba3Pw = genPassword();

  try {
    // =========================================================================
    // 1. REAL AUTHENTICATION & ANTI-BYPASS TESTS
    // =========================================================================

    // 1a. Public signup must be disabled in Supabase Auth
    const pubSignup = await anonDb.auth.signUp({
      email: `public-attempt-${runTag.toLowerCase()}@dolmen-qa.test`,
      password: genPassword(),
    });
    assert.ok(pubSignup.error, 'Public signup must be denied by Supabase Auth');
    stats.authTests += 1;

    // 1b. Forged demo session cookie must NOT grant access in Supabase mode
    const forgedDemo = new CookieJarClient();
    const rForged = await forgedDemo.req('/api/auth/me', {
      headers: { Cookie: 'rd_demo_session=forged.signature' },
    });
    assert.equal(rForged.status, 401, 'Demo cookie must be ignored in Supabase mode');

    // Demo credentials must NOT work in Supabase mode
    const rDemoCreds = await forgedDemo.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@dolmen.demo', password: 'DemoAdmin!2026' }),
    });
    assert.equal(rDemoCreds.status, 401, 'Demo credentials must fail in Supabase mode');
    stats.authTests += 1;

    // 1c. Unauthenticated route & API denials
    const anonHttp = new CookieJarClient();
    assert.equal((await anonHttp.req('/admin')).status, 307);
    assert.equal((await anonHttp.req('/ba')).status, 307);
    assert.equal((await anonHttp.req('/api/registrations')).status, 401);
    assert.equal((await anonHttp.req('/api/admin/dashboard')).status, 401);
    stats.authTests += 1;

    // 1d. Provision temporary initial Admin via Auth Admin + staff_profiles
    const { data: createdAdminAuth, error: adminAuthErr } =
      await adminDb.auth.admin.createUser({
        email: adminEmail,
        password: adminPw,
        email_confirm: true,
        app_metadata: { role: 'admin' },
      });
    assert.ifError(adminAuthErr);
    assert.ok(createdAdminAuth.user?.id);
    const adminId = createdAdminAuth.user.id;
    createdUserIds.push(adminId);

    const { error: adminProfErr } = await adminDb.from('staff_profiles').insert({
      id: adminId,
      staff_code: 'AD-99',
      full_name: 'QA Temporary Admin',
      email: adminEmail,
      role: 'admin',
      is_active: true,
      location_name: 'Dolmen Mall Lahore',
    });
    assert.ifError(adminProfErr);

    // 1e. Admin logs in via Next.js /api/auth/login
    const adminHttp = new CookieJarClient();
    const rAdminLogin = await adminHttp.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPw }),
    });
    assert.equal(rAdminLogin.status, 200);
    const adminLoginJson = await rAdminLogin.json();
    assert.equal(adminLoginJson.staff.role, 'admin');
    assert.equal(adminLoginJson.redirectTo, '/admin');
    stats.authTests += 1;

    // Capture baseline dashboard metrics (handles any pre-existing records cleanly via exact deltas)
    const rBaseDash = await adminHttp.req('/api/admin/dashboard');
    assert.equal(rBaseDash.status, 200);
    const baselineDash = (await rBaseDash.json()).metrics;

    // 1f. Admin provisions 3 temporary BA accounts via /api/admin/staff
    const createBa = async (fullName, staffCode, email, password) => {
      const r = await adminHttp.req('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, staffCode, email, password, role: 'ba' }),
      });
      assert.equal(r.status, 201, `Creating ${staffCode} should return 201`);
      const json = await r.json();
      createdUserIds.push(json.staff.id);
      return json.staff;
    };

    const ba1 = await createBa('QA Amina', 'BA-91', ba1Email, ba1Pw);
    const ba2 = await createBa('QA Bilal', 'BA-92', ba2Email, ba2Pw);
    const ba3 = await createBa('QA Hira', 'BA-93', ba3Email, ba3Pw);
    stats.authTests += 1;

    // 1g. All 3 BAs sign in via /api/auth/login
    const signInBa = async (email, password) => {
      const client = new CookieJarClient();
      const r = await client.req('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.redirectTo, '/ba');
      return client;
    };

    const ba1Http = await signInBa(ba1Email, ba1Pw);
    const ba2Http = await signInBa(ba2Email, ba2Pw);
    const ba3Http = await signInBa(ba3Email, ba3Pw);

    // Role redirect check: BA-91 accessing /admin -> redirected to /ba
    const rBaAdminRedirect = await ba1Http.req('/admin');
    assert.equal(rBaAdminRedirect.status, 307);
    assert.ok(rBaAdminRedirect.headers.get('location')?.endsWith('/ba'));
    assert.equal((await ba1Http.req('/api/admin/dashboard')).status, 403);
    assert.equal((await ba1Http.req('/api/admin/staff')).status, 403);
    assert.equal((await ba1Http.req('/api/admin/export')).status, 403);
    stats.authTests += 1;

    // 1h. Immediate denial of EXISTING active session AND direct PostgREST access upon Admin deactivation
    assert.equal((await ba3Http.req('/api/ba/dashboard')).status, 200);

    // Capture BA-93's live, unexpired direct JWT access token BEFORE deactivation
    const ba3DirectPreDeact = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: ba3DirectSignIn, error: ba3DirectErr } =
      await ba3DirectPreDeact.auth.signInWithPassword({
        email: ba3Email,
        password: ba3Pw,
      });
    assert.ifError(ba3DirectErr);
    const ba3PreDeactJwt = ba3DirectSignIn.session.access_token;
    const ba3PreDeactClient = createTokenClient(ba3PreDeactJwt);

    // Confirm BA-93 CAN read own staff_profiles row via direct PostgREST BEFORE deactivation
    const { data: ba3SelfBefore } = await ba3PreDeactClient
      .from('staff_profiles')
      .select('id, staff_code, is_active');
    assert.equal((ba3SelfBefore || []).length, 1, 'Active BA-93 should read own staff_profiles row');

    // Admin deactivates BA-93
    const rDeact = await adminHttp.req(`/api/admin/staff/${ba3.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(rDeact.status, 200);

    // Verify BA-93's pre-deactivation JWT is STILL far from exp (distinguishes immediate revocation from token expiration)
    const inactiveRemSec = getJwtRemainingSeconds(ba3PreDeactJwt);
    assert.ok(inactiveRemSec > 3000, `Expected unexpired JWT (>3000s left), got ${inactiveRemSec}s`);
    phase3Audit.jwtRemainingSecondsAtInactiveCheck = inactiveRemSec;

    // Direct PostgREST queries using inactive BA-93's EXISTING UNEXPIRED access token MUST return 0 rows on ALL 4 tables
    for (const tbl of ['staff_profiles', 'customer_registrations', 'registration_invoices', 'audit_logs']) {
      const { data: rowsAfterDeact, error: errAfterDeact } = await ba3PreDeactClient
        .from(tbl)
        .select('id');
      assert.ifError(errAfterDeact);
      assert.equal(
        (rowsAfterDeact || []).length,
        0,
        `Inactive BA-93 unexpired JWT must receive 0 rows from ${tbl}`
      );
    }
    stats.phase3SecurityTests += 4;

    // Database-level RPC check: even a service_role RPC call for inactive BA-93 MUST fail inside the transaction
    const { error: rpcInactiveErr } = await adminDb.rpc('create_customer_registration', {
      p_idempotency_key: crypto.randomUUID(),
      p_customer_name: 'DB Inactive Check',
      p_cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      p_cnic_hash: 'c'.repeat(64),
      p_cnic_masked: '•••••-•••••••-3',
      p_email: 'db-inact@example.test',
      p_coupon_no: `CP-${runTag}-DBINACT`,
      p_shopping_worth_pkr: 500,
      p_invoices: [`INV-${runTag}-DBINACT`],
      p_consent_confirmed: true,
      p_submitted_by: ba3.id,
    });
    assert.ok(
      rpcInactiveErr && rpcInactiveErr.message.includes('STAFF_INACTIVE_OR_NOT_FOUND'),
      'DB registration RPC must reject inactive staff inside transaction'
    );
    stats.phase3SecurityTests += 1;

    // BA-93's existing cookie session is IMMEDIATELY rejected on dashboard, list, and submit!
    assert.equal((await ba3Http.req('/api/ba/dashboard')).status, 401);
    assert.equal((await ba3Http.req('/api/registrations')).status, 401);
    const rInactiveSubmit = await ba3Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Inactive Attempt',
        cnic: '35202-1111111-1',
        email: 'inactive@example.test',
        couponNo: `CP-${runTag}-INACT`,
        shoppingWorthPkr: 5000,
        invoicesInput: `INV-${runTag}-INACT`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rInactiveSubmit.status, 401);

    // Deactivated BA-93 fresh login is also rejected
    const rDeactLogin = await new CookieJarClient().req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ba3Email, password: ba3Pw }),
    });
    assert.ok([401, 403].includes(rDeactLogin.status));

    // Reactivate BA-93 explicitly BEFORE password reset, logout tests, and multi-agent concurrency test
    assert.equal(
      (
        await adminHttp.req(`/api/admin/staff/${ba3.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: true }),
        })
      ).status,
      200
    );
    phase3Audit.ba93ReactivatedBeforeConcurrency = true;

    // Sign BA-93 in to capture a live session BEFORE Admin resets BA-93's password
    const ba3PreResetClient = await signInBa(ba3Email, ba3Pw);
    const ba3PreResetCookie = ba3PreResetClient.cookieHeader();
    const ba3PreResetJwt = extractAccessTokenFromCookies(ba3PreResetClient.cookies);

    const ba3NewPw = genPassword();
    const rPwReset = await adminHttp.req(`/api/admin/staff/${ba3.id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: ba3NewPw }),
    });
    assert.equal(rPwReset.status, 200);

    // Pre-reset cookie and unexpired JWT MUST be immediately revoked by password reset
    const rPreResetReplay = await fetch(`${BASE}/api/ba/dashboard`, {
      headers: { Cookie: ba3PreResetCookie },
    });
    assert.equal(rPreResetReplay.status, 401, 'Pre-reset cookie must be rejected immediately');
    const { data: postResetDirectRows } = await createTokenClient(ba3PreResetJwt)
      .from('staff_profiles')
      .select('id');
    assert.equal((postResetDirectRows || []).length, 0, 'Pre-reset unexpired JWT must return 0 rows on PostgREST');
    stats.phase3SecurityTests += 2;

    assert.equal(
      (
        await new CookieJarClient().req('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: ba3Email, password: ba3Pw }),
        })
      ).status,
      401,
      'Old password must fail after reset'
    );

    // Logout verification (immediate session revocation vs access-token expiration)
    // Capture BOTH pre-logout Cookie header AND raw unexpired JWT access token BEFORE logout
    const tempLogoutClient = await signInBa(ba3Email, ba3NewPw);
    assert.equal((await tempLogoutClient.req('/api/auth/me')).status, 200);
    const ba3PreLogoutCookie = tempLogoutClient.cookieHeader();
    const ba3PreLogoutJwt = extractAccessTokenFromCookies(tempLogoutClient.cookies);
    const ba3PreLogoutPostgrest = createTokenClient(ba3PreLogoutJwt);

    // Confirm pre-logout token reads own profile before logout
    const { data: ba3PreLogoutRows } = await ba3PreLogoutPostgrest
      .from('staff_profiles')
      .select('id');
    assert.equal((ba3PreLogoutRows || []).length, 1);

    // Perform global logout
    assert.equal((await tempLogoutClient.req('/api/auth/logout', { method: 'POST' })).status, 200);
    assert.equal((await tempLogoutClient.req('/api/auth/me')).status, 401);

    // Confirm captured JWT is STILL far from exp (>3000s left), proving denial is immediate revocation, not exp
    const baLogoutRemSec = getJwtRemainingSeconds(ba3PreLogoutJwt);
    assert.ok(baLogoutRemSec > 3000, `Expected unexpired BA JWT after logout, got ${baLogoutRemSec}s`);
    phase3Audit.jwtRemainingSecondsAtBaLogoutCheck = baLogoutRemSec;

    // Replay pre-logout Cookie header to sensitive BA endpoints -> MUST be 401 immediately
    assert.equal(
      (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: ba3PreLogoutCookie } })).status,
      401,
      'Replayed pre-logout cookie on /api/auth/me must return 401'
    );
    assert.equal(
      (await fetch(`${BASE}/api/ba/dashboard`, { headers: { Cookie: ba3PreLogoutCookie } })).status,
      401,
      'Replayed pre-logout cookie on /api/ba/dashboard must return 401'
    );
    assert.equal(
      (
        await fetch(`${BASE}/api/registrations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ba3PreLogoutCookie },
          body: JSON.stringify({
            idempotencyKey: crypto.randomUUID(),
            customerName: 'Post Logout Attempt',
            cnic: '35202-1111111-2',
            email: 'postlogout@example.test',
            couponNo: `CP-${runTag}-PLOGOUT`,
            shoppingWorthPkr: 1500,
            invoicesInput: `INV-${runTag}-PLOGOUT`,
            consentConfirmed: true,
          }),
        })
      ).status,
      401,
      'Replayed pre-logout cookie on POST /api/registrations must return 401'
    );
    // Bearer header alone to Next.js API must also be 401
    assert.equal(
      (
        await fetch(`${BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${ba3PreLogoutJwt}` },
        })
      ).status,
      401
    );

    // Replay pre-logout unexpired JWT directly to PostgREST -> MUST return 0 rows on ALL 4 tables immediately
    for (const tbl of ['staff_profiles', 'customer_registrations', 'registration_invoices', 'audit_logs']) {
      const { data: postLogoutRows, error: postLogoutErr } = await ba3PreLogoutPostgrest
        .from(tbl)
        .select('id');
      assert.ifError(postLogoutErr);
      assert.equal(
        (postLogoutRows || []).length,
        0,
        `Logged-out BA unexpired JWT must receive 0 rows from ${tbl}`
      );
    }

    // DB-level transaction check: service_role RPC call for an ACTIVE but LOGGED-OUT BA (0 auth.sessions) MUST fail
    const { error: rpcLoggedOutErr } = await adminDb.rpc('create_customer_registration', {
      p_idempotency_key: crypto.randomUUID(),
      p_customer_name: 'DB LoggedOut Check',
      p_cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      p_cnic_hash: 'd'.repeat(64),
      p_cnic_masked: '•••••-•••••••-4',
      p_email: 'db-loggedout@example.test',
      p_coupon_no: `CP-${runTag}-DBLOGOUT`,
      p_shopping_worth_pkr: 500,
      p_invoices: [`INV-${runTag}-DBLOGOUT`],
      p_consent_confirmed: true,
      p_submitted_by: ba3.id,
    });
    assert.ok(
      rpcLoggedOutErr && rpcLoggedOutErr.message.includes('STAFF_SESSION_INACTIVE'),
      'DB registration RPC must reject active staff with no live auth.sessions row'
    );
    stats.phase3SecurityTests += 9;

    // Fresh sign-in for reactivated BA-93 after logout test (used in concurrency phase)
    const ba3FreshHttp = await signInBa(ba3Email, ba3NewPw);
    stats.authTests += 2;

    // =========================================================================
    // 2. REAL CUSTOMER REGISTRATION, VALIDATION, ROLLBACK & IDEMPOTENCY
    // =========================================================================

    // 2a. Invalid inputs rejected with 400
    for (const badBody of [
      { customerName: 'Bad CNIC', cnic: '12345', email: 'ok@example.test', couponNo: `CP-${runTag}-B1`, shoppingWorthPkr: 1000, invoicesInput: `INV-${runTag}-B1`, consentConfirmed: true },
      { customerName: 'Bad Email', cnic: '35202-1234567-1', email: 'bad-email', couponNo: `CP-${runTag}-B2`, shoppingWorthPkr: 1000, invoicesInput: `INV-${runTag}-B2`, consentConfirmed: true },
      { customerName: 'Bad Worth', cnic: '35202-1234567-1', email: 'ok@example.test', couponNo: `CP-${runTag}-B3`, shoppingWorthPkr: -10, invoicesInput: `INV-${runTag}-B3`, consentConfirmed: true },
      { customerName: 'No Consent', cnic: '35202-1234567-1', email: 'ok@example.test', couponNo: `CP-${runTag}-B4`, shoppingWorthPkr: 1000, invoicesInput: `INV-${runTag}-B4`, consentConfirmed: false },
    ]) {
      const rBad = await ba1Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), ...badBody }),
      });
      assert.equal(rBad.status, 400);
    }
    stats.registrationTests += 4;

    // 2a-bis. Forged BA attribution through application requests MUST be actively rejected
    const baseValidReg = {
      customerName: 'Forged Attribution Check',
      cnic: '35202-1234567-1',
      email: 'forge@example.test',
      couponNo: `CP-${runTag}-FORGE`,
      shoppingWorthPkr: 2500,
      invoicesInput: `INV-${runTag}-FORGE`,
      consentConfirmed: true,
    };
    for (const forgedExtra of [
      { submittedBy: ba2.id },
      { submitted_by: ba2.id },
      { submittedById: ba2.id },
      { submittedByCode: 'BA-92' },
      { staffId: ba2.id },
      { actorId: ba2.id },
      { p_submitted_by: ba2.id },
      { role: 'admin' },
    ]) {
      const rForgedAttr = await ba1Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          ...baseValidReg,
          ...forgedExtra,
        }),
      });
      assert.equal(
        rForgedAttr.status,
        400,
        `Forged attribution payload ${Object.keys(forgedExtra)[0]} must be rejected with 400`
      );
    }
    // Verify zero rows were inserted from forged attribution attempts
    const { data: forgedCheckRows } = await adminDb
      .from('customer_registrations')
      .select('id')
      .eq('coupon_normalized', `CP-${runTag}-FORGE`);
    assert.equal((forgedCheckRows || []).length, 0, 'Forged attribution requests must insert 0 rows');

    // Forged BA attribution on GET /api/registrations query params -> 403 FORBIDDEN
    assert.equal((await ba1Http.req('/api/registrations?agent=BA-92')).status, 403);
    assert.equal((await ba1Http.req(`/api/registrations?submittedBy=${ba2.id}`)).status, 403);
    assert.equal((await ba1Http.req(`/api/registrations?submitted_by=${ba2.id}`)).status, 403);
    stats.phase3SecurityTests += 11;

    // 2b. Successful registration with multiple invoices + CSV formula-injection name test
    const testCnic1 = '35202-9876543-1';
    const idem1 = crypto.randomUUID();
    const regPayload1 = {
      idempotencyKey: idem1,
      customerName: '=HYPERLINK("https://evil.test","QA Customer")',
      cnic: testCnic1,
      email: 'qa.cust1@example.test',
      couponNo: `cp-${runTag.toLowerCase()}-001`,
      shoppingWorthPkr: 12500.75,
      invoicesInput: `inv-${runTag.toLowerCase()}-101, inv-${runTag.toLowerCase()}-102`,
      consentConfirmed: true,
    };
    const rReg1 = await ba1Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regPayload1),
    });
    assert.equal(rReg1.status, 201);
    const reg1 = (await rReg1.json()).record;
    createdRegIds.push(reg1.id);
    assert.equal(reg1.couponNo, `CP-${runTag}-001`);
    assert.deepEqual(reg1.invoices.sort(), [`INV-${runTag}-101`, `INV-${runTag}-102`]);
    assert.equal(reg1.cnicMasked, '•••••-•••••••-1');
    assert.equal(reg1.submittedByCode, 'BA-91');
    stats.registrationTests += 1;

    // 2c. Idempotent retry / double-click returns exact same record without creating duplicate
    const rIdemRetry = await ba1Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regPayload1),
    });
    assert.equal(rIdemRetry.status, 200);
    const retryJson = await rIdemRetry.json();
    assert.equal(retryJson.record.id, reg1.id);
    assert.equal(retryJson.wasDuplicateIdempotency, true);
    stats.registrationTests += 1;

    // 2d. Duplicate coupon with different invoice by SAME BA MUST SUCCEED (owner rule update)
    const rSameBaDupCoupon = await ba1Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'QA Same BA Shared Coupon',
        cnic: '35202-5555551-7',
        email: 'qa.dup1@example.test',
        couponNo: `CP-${runTag}-001`,
        shoppingWorthPkr: 3200,
        invoicesInput: `INV-${runTag}-103`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rSameBaDupCoupon.status, 201, 'Same coupon with different invoice by same BA must succeed');
    const regSameBaDup = (await rSameBaDupCoupon.json()).record;
    createdRegIds.push(regSameBaDup.id);
    assert.equal(regSameBaDup.couponNo, `CP-${runTag}-001`);
    assert.equal(regSameBaDup.submittedByCode, 'BA-91');
    stats.registrationTests += 1;

    // 2d-bis. Same coupon submitted by a DIFFERENT BA with a different invoice MUST SUCCEED
    const rOtherBaDupCoupon = await ba2Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'QA Different BA Shared Coupon',
        cnic: '35202-6666662-8',
        email: 'qa.dup2@example.test',
        couponNo: `cp-${runTag.toLowerCase()}-001`,
        shoppingWorthPkr: 4100,
        invoicesInput: `INV-${runTag}-202`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rOtherBaDupCoupon.status, 201, 'Same coupon submitted by a different BA must succeed');
    const regOtherBaDup = (await rOtherBaDupCoupon.json()).record;
    createdRegIds.push(regOtherBaDup.id);
    assert.equal(regOtherBaDup.couponNo, `CP-${runTag}-001`);
    assert.equal(regOtherBaDup.submittedByCode, 'BA-92');
    stats.registrationTests += 1;

    // 2e. Duplicate invoice + TRANSACTION ROLLBACK verification:
    // First invoice (INV-ROLLBACK-OK) is unique, second (INV-102) collides ->
    // PostgreSQL MUST roll back the entire transaction so NEITHER registration NOR INV-ROLLBACK-OK exists!
    const rollbackCoupon = `CP-${runTag}-ROLLBACK`;
    const rollbackUniqueInv = `INV-${runTag}-RBOK`;
    const rRollback = await ba1Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Rollback Check',
        cnic: '35202-1111222-3',
        email: 'rb@example.test',
        couponNo: rollbackCoupon,
        shoppingWorthPkr: 9999,
        invoicesInput: `${rollbackUniqueInv}, INV-${runTag}-102`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rRollback.status, 409);
    const { data: rbRegCheck } = await adminDb
      .from('customer_registrations')
      .select('id')
      .eq('coupon_normalized', rollbackCoupon);
    assert.equal(rbRegCheck.length, 0, 'Rolled-back registration must NOT exist in DB');
    const { data: rbInvCheck } = await adminDb
      .from('registration_invoices')
      .select('id')
      .eq('invoice_normalized', rollbackUniqueInv);
    assert.equal(rbInvCheck.length, 0, 'Rolled-back first invoice must NOT exist in DB');
    stats.registrationTests += 1;

    // 2f. Repeat customer (same CNIC & email) with new invoice SUCCEEDS
    const rRepeat = await ba2Http.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'QA Customer Repeat',
        cnic: testCnic1,
        email: 'qa.cust1@example.test',
        couponNo: `CP-${runTag}-002`,
        shoppingWorthPkr: 7500,
        invoicesInput: `INV-${runTag}-201`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rRepeat.status, 201);
    const reg2 = (await rRepeat.json()).record;
    createdRegIds.push(reg2.id);
    assert.equal(reg2.submittedByCode, 'BA-92');

    // Verify encrypted CNIC at rest (unique IV, same blind hash, no plaintext digits)
    const { data: encRows } = await adminDb
      .from('customer_registrations')
      .select('id, cnic_encrypted, cnic_hash')
      .in('id', [reg1.id, reg2.id]);
    assert.equal(encRows.length, 2);
    assert.ok(encRows[0].cnic_encrypted.startsWith('v1:'));
    assert.notEqual(encRows[0].cnic_encrypted, encRows[1].cnic_encrypted, 'Each encryption must use a fresh random IV');
    assert.equal(encRows[0].cnic_hash, encRows[1].cnic_hash, 'Same CNIC produces same HMAC blind index');
    assert.ok(!encRows[0].cnic_encrypted.includes('35202'), 'Plaintext CNIC must never appear in DB');
    stats.registrationTests += 1;

    // 2g. Concurrent same-coupon submissions with distinct invoices MUST BOTH SUCCEED (201, 201)
    const sharedRaceCoupon = `CP-${runTag}-RACE`;
    const [sharedA, sharedB] = await Promise.all([
      ba1Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          customerName: 'Shared Coupon Race A',
          cnic: '35202-2222222-4',
          email: 'racea@example.test',
          couponNo: sharedRaceCoupon,
          shoppingWorthPkr: 4000,
          invoicesInput: `INV-${runTag}-RACEA`,
          consentConfirmed: true,
        }),
      }),
      ba2Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          customerName: 'Shared Coupon Race B',
          cnic: '35202-3333333-5',
          email: 'raceb@example.test',
          couponNo: sharedRaceCoupon,
          shoppingWorthPkr: 4500,
          invoicesInput: `INV-${runTag}-RACEB`,
          consentConfirmed: true,
        }),
      }),
    ]);
    assert.deepEqual([sharedA.status, sharedB.status], [201, 201], 'Concurrent same-coupon submissions with distinct invoices must both succeed');
    const sharedARec = (await sharedA.json()).record;
    const sharedBRec = (await sharedB.json()).record;
    createdRegIds.push(sharedARec.id, sharedBRec.id);
    stats.registrationTests += 1;

    // 2h. Concurrent DUPLICATE INVOICE race (different coupons, same invoice) MUST yield exact [201, 409]
    const dupRaceInvoice = `INV-${runTag}-INVRACE`;
    const [invRaceA, invRaceB] = await Promise.all([
      ba1Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          customerName: 'Invoice Race A',
          cnic: '35202-2222223-4',
          email: 'invracea@example.test',
          couponNo: `CP-${runTag}-IRA`,
          shoppingWorthPkr: 2000,
          invoicesInput: dupRaceInvoice,
          consentConfirmed: true,
        }),
      }),
      ba2Http.req('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          customerName: 'Invoice Race B',
          cnic: '35202-3333334-5',
          email: 'invraceb@example.test',
          couponNo: `CP-${runTag}-IRB`,
          shoppingWorthPkr: 2500,
          invoicesInput: dupRaceInvoice,
          consentConfirmed: true,
        }),
      }),
    ]);
    const invRaceStatuses = [invRaceA.status, invRaceB.status].sort();
    assert.deepEqual(invRaceStatuses, [201, 409], 'Concurrent duplicate invoice must yield exactly one 201 and one 409');
    const invRaceWinner = invRaceA.status === 201 ? await invRaceA.json() : await invRaceB.json();
    createdRegIds.push(invRaceWinner.record.id);
    stats.registrationTests += 1;

    // =========================================================================
    // 3. MULTI-AGENT CONCURRENCY TEST (3 BAs x 4 Concurrent Submissions = 12)
    // =========================================================================
    const concurrentJobs = [];
    const baClients = [
      { code: 'BA-91', http: ba1Http },
      { code: 'BA-92', http: ba2Http },
      { code: 'BA-93', http: ba3FreshHttp },
    ];
    for (const agent of baClients) {
      for (let i = 1; i <= 4; i++) {
        concurrentJobs.push(
          agent.http
            .req('/api/registrations', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                idempotencyKey: crypto.randomUUID(),
                customerName: `Concurrent ${agent.code} #${i}`,
                cnic: `35202-44444${i}${agent.code.slice(-1)}-${i}`,
                email: `conc.${agent.code.toLowerCase()}.${i}@example.test`,
                couponNo: `CP-${runTag}-${agent.code}-${i}`,
                shoppingWorthPkr: 1000 * i,
                invoicesInput: `INV-${runTag}-${agent.code}-${i}`,
                consentConfirmed: true,
              }),
            })
            .then(async (r) => ({ status: r.status, body: await r.json(), expectedCode: agent.code }))
        );
      }
    }

    const concResults = await Promise.all(concurrentJobs);
    assert.equal(concResults.length, 12);
    for (const res of concResults) {
      assert.equal(res.status, 201, `Expected 201 for ${res.expectedCode}, got ${res.status}`);
      assert.equal(res.body.record.submittedByCode, res.expectedCode);
      createdRegIds.push(res.body.record.id);
    }
    stats.concurrencyTests += 12;

    // =========================================================================
    // 4. ADMIN DASHBOARD, SEARCH, FILTERED CSV EXPORT & AUDITED CNIC REVEAL
    // =========================================================================
    const rAdminDash = await adminHttp.req('/api/admin/dashboard');
    assert.equal(rAdminDash.status, 200);
    const dash = (await rAdminDash.json()).metrics;
    // Expected added registrations = reg1 + regSameBaDup + regOtherBaDup + reg2 + sharedA + sharedB + invRaceWinner + 12 concurrent = 19
    // Note: 3 entries share CP-<tag>-001 and 2 entries share CP-<tag>-RACE, so distinct coupons = 16 while recorded coupon entries = 19!
    assert.equal(dash.totalRegistrationsToday - baselineDash.totalRegistrationsToday, 19);
    assert.equal(
      dash.totalCouponsToday - baselineDash.totalCouponsToday,
      19,
      'Coupons Recorded must count all recorded coupon entries (19), not distinct coupon numbers (16)'
    );
    assert.equal(dash.activeBaCount - baselineDash.activeBaCount, 3);
    const expectedAddedWorth =
      12500.75 + 3200 + 4100 + 7500 + 4000 + 4500 + invRaceWinner.record.shoppingWorthPkr + 3 * (1000 + 2000 + 3000 + 4000);
    assert.ok(Math.abs((dash.totalShoppingWorthTodayPkr - baselineDash.totalShoppingWorthTodayPkr) - expectedAddedWorth) < 0.01);

    // BA-91 dashboard metric must also count all recorded coupon entries (including duplicate coupon submissions)
    const rBa1Dash = await ba1Http.req('/api/ba/dashboard');
    assert.equal(rBa1Dash.status, 200);
    const ba1Dash = (await rBa1Dash.json()).dashboard;
    const expectedBa1Count = 7 + (invRaceWinner.record.submittedByCode === 'BA-91' ? 1 : 0);
    assert.equal(ba1Dash.todayRegistrationsCount, expectedBa1Count);
    assert.equal(ba1Dash.todayCouponsCount, expectedBa1Count, 'BA Coupons Recorded must equal total entries submitted by BA-91');
    stats.adminDashboardTests += 3;

    // Search by invoice number + BA filter (verifies masked CNIC remains default in API/UI responses)
    const rSearchInv = await adminHttp.req(`/api/registrations?q=INV-${runTag}-102&agent=BA-91`);
    assert.equal(rSearchInv.status, 200);
    const searchJson = await rSearchInv.json();
    assert.equal(searchJson.count, 1);
    assert.equal(searchJson.records[0].id, reg1.id);
    assert.equal(searchJson.records[0].cnicMasked, '•••••-•••••••-1');
    assert.ok(!JSON.stringify(searchJson).includes(testCnic1), 'UI/list API must keep CNIC masked by default');

    // Coupon search returns all 3 registrations sharing CP-<tag>-001 across BA-91 and BA-92
    const rSearchCoupon = await adminHttp.req(`/api/registrations?q=CP-${runTag}-001`);
    assert.equal(rSearchCoupon.status, 200);
    const couponSearchJson = await rSearchCoupon.json();
    assert.equal(couponSearchJson.count, 3, 'Coupon search must return all registrations sharing the duplicate coupon');
    stats.adminDashboardTests += 2;

    // Filtered Admin CSV export: formula neutralization + FULL UNMASKED CNIC + non-cached + audit log
    const rCsv = await adminHttp.req(`/api/admin/export?q=INV-${runTag}-102`);
    assert.equal(rCsv.status, 200);
    assert.ok(rCsv.headers.get('cache-control')?.includes('no-store'), 'CSV export must set Cache-Control: no-store');
    assert.equal(rCsv.headers.get('pragma'), 'no-cache', 'CSV export must set Pragma: no-cache');
    const csvText = await rCsv.text();
    assert.ok(csvText.includes('"CNIC"'), 'Admin CSV header must be CNIC');
    assert.ok(csvText.includes('"\'=HYPERLINK(""https://evil.test"",""QA Customer"")"'), 'Formula injection must be neutralized');
    assert.ok(csvText.includes(`"${testCnic1}"`), 'Authorized Admin CSV must export complete unmasked CNIC');
    assert.ok(!csvText.includes('"•••••-•••••••-1"'), 'Admin CSV must not mask CNIC');

    // Unauthorized CSV export checks: BA -> 403, unauthenticated -> 401
    assert.equal((await ba1Http.req(`/api/admin/export?q=INV-${runTag}-102`)).status, 403);
    assert.equal((await fetch(`${BASE}/api/admin/export?q=INV-${runTag}-102`)).status, 401);
    stats.adminDashboardTests += 2;

    // Audited Admin CNIC Reveal
    const rReveal = await adminHttp.req(`/api/admin/registrations/${reg1.id}/reveal-cnic`, {
      method: 'POST',
    });
    assert.equal(rReveal.status, 200);
    assert.equal((await rReveal.json()).cnic, testCnic1);

    // BA attempting CNIC reveal -> 403
    assert.equal(
      (await ba1Http.req(`/api/admin/registrations/${reg1.id}/reveal-cnic`, { method: 'POST' })).status,
      403
    );

    // Verify audit logs recorded registration_created, csv_exported, cnic_revealed, staff_created, staff_deactivated
    // AND verify ZERO plaintext CNIC appears anywhere in audit_logs!
    const { data: audits } = await adminDb
      .from('audit_logs')
      .select('action, actor_id, metadata')
      .in('actor_id', createdUserIds);
    const auditActions = new Set(audits.map((a) => a.action));
    for (const reqAction of ['registration_created', 'csv_exported', 'cnic_revealed', 'staff_created', 'staff_deactivated']) {
      assert.ok(auditActions.has(reqAction), `Audit log must contain ${reqAction}`);
    }
    const csvAuditEntry = audits.find((a) => a.action === 'csv_exported');
    assert.ok(csvAuditEntry && csvAuditEntry.metadata?.includesUnmaskedCnic === true && csvAuditEntry.metadata?.rowCount === 1);
    assert.ok(!JSON.stringify(audits).includes(testCnic1), 'Plaintext CNIC must NEVER appear in audit_logs');
    stats.adminDashboardTests += 2;

    // =========================================================================
    // 5. MANDATORY DATABASE-LEVEL RLS & DIRECT POSTREST SECURITY AUDIT
    // =========================================================================

    // 5a. Direct PostgREST as anon -> denied on all 4 tables
    for (const tbl of ['staff_profiles', 'customer_registrations', 'registration_invoices', 'audit_logs']) {
      const { error } = await anonDb.from(tbl).select('id').limit(1);
      assert.ok(error, `Anon direct SELECT on ${tbl} must be denied`);
    }
    stats.securityRlsTests += 4;

    // 5b. Direct PostgREST with real BA-91 JWT
    const ba1Direct = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: ba1SignErr } = await ba1Direct.auth.signInWithPassword({
      email: ba1Email,
      password: ba1Pw,
    });
    assert.ifError(ba1SignErr);

    // BA-91 can read ONLY BA-91's rows (0 rows from BA-92/BA-93)
    const { data: ba1DirectRows, error: ba1DirectErr } = await ba1Direct
      .from('customer_registrations')
      .select('id, submitted_by, cnic_masked');
    assert.ifError(ba1DirectErr);
    assert.ok(ba1DirectRows.length >= 5);
    assert.ok(ba1DirectRows.every((r) => r.submitted_by === ba1.id), 'RLS must isolate BA-91 rows');
    assert.ok(!ba1DirectRows.some((r) => r.id === reg2.id), 'BA-91 must NOT see BA-92 reg2');
    stats.securityRlsTests += 1;

    // Column-level security: BA-91 CANNOT select cnic_encrypted or cnic_hash
    const { error: encColErr } = await ba1Direct
      .from('customer_registrations')
      .select('id, cnic_encrypted')
      .limit(1);
    assert.ok(encColErr, 'Direct SELECT of cnic_encrypted must be denied by PostgreSQL column grants');

    const { error: hashColErr } = await ba1Direct
      .from('customer_registrations')
      .select('id, cnic_hash')
      .limit(1);
    assert.ok(hashColErr, 'Direct SELECT of cnic_hash must be denied by PostgreSQL column grants');
    stats.securityRlsTests += 2;

    // Direct INSERT into customer_registrations by BA-91 must be DENIED
    const { error: directInsErr } = await ba1Direct.from('customer_registrations').insert({
      registration_ref: 'REG-999999',
      idempotency_key: crypto.randomUUID(),
      customer_name: 'Bypass Attempt',
      cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      cnic_hash: 'a'.repeat(64),
      cnic_masked: '•••••-•••••••-1',
      email: 'bypass@example.test',
      coupon_no: 'CP-BYPASS',
      coupon_normalized: 'CP-BYPASS',
      shopping_worth_pkr: 100,
      consent_confirmed: true,
      submitted_by: ba1.id,
    });
    assert.ok(directInsErr, 'Direct PostgREST INSERT into customer_registrations must be denied');
    stats.securityRlsTests += 1;

    // Direct RPC call create_customer_registration by BA-91 (spoofing BA-92) must be DENIED
    const { error: directRpcErr } = await ba1Direct.rpc('create_customer_registration', {
      p_idempotency_key: crypto.randomUUID(),
      p_customer_name: 'RPC Spoof',
      p_cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      p_cnic_hash: 'b'.repeat(64),
      p_cnic_masked: '•••••-•••••••-2',
      p_email: 'spoof@example.test',
      p_coupon_no: 'CP-SPOOF',
      p_shopping_worth_pkr: 100,
      p_invoices: ['INV-SPOOF'],
      p_consent_confirmed: true,
      p_submitted_by: ba2.id,
    });
    assert.ok(directRpcErr, 'Direct RPC execution of create_customer_registration must be denied for authenticated role');
    stats.securityRlsTests += 1;

    // Direct role escalation attempt on staff_profiles must be DENIED
    const { error: roleEscErr } = await ba1Direct
      .from('staff_profiles')
      .update({ role: 'admin', is_active: true })
      .eq('id', ba1.id);
    assert.ok(roleEscErr, 'BA role escalation via direct UPDATE must be denied');

    // BA-91 reading audit_logs directly returns 0 rows
    const { data: baAuditRows } = await ba1Direct.from('audit_logs').select('id');
    assert.equal((baAuditRows || []).length, 0, 'BA must not read audit_logs');
    stats.securityRlsTests += 2;

    // 5c. Phase 3: Admin logout immediate revocation + DB-level RPC guard checks
    // Capture Admin pre-logout Cookie header & unexpired JWT access token
    const adminPreLogoutCookie = adminHttp.cookieHeader();
    const adminPreLogoutJwt = extractAccessTokenFromCookies(adminHttp.cookies);
    const adminPreLogoutPostgrest = createTokenClient(adminPreLogoutJwt);

    // Confirm Admin unexpired token CAN read audit_logs & customer_registrations BEFORE logout
    const { data: adminAuditBefore } = await adminPreLogoutPostgrest
      .from('audit_logs')
      .select('id')
      .limit(1);
    assert.ok((adminAuditBefore || []).length >= 1, 'Active Admin JWT should read audit_logs before logout');

    // Admin signs out via /api/auth/logout (scope: global)
    assert.equal((await adminHttp.req('/api/auth/logout', { method: 'POST' })).status, 200);

    // Verify captured Admin JWT still has >3000s until exp (immediate revocation vs token expiration)
    const adminLogoutRemSec = getJwtRemainingSeconds(adminPreLogoutJwt);
    assert.ok(adminLogoutRemSec > 3000, `Expected unexpired Admin JWT after logout, got ${adminLogoutRemSec}s`);
    phase3Audit.jwtRemainingSecondsAtAdminLogoutCheck = adminLogoutRemSec;

    // Replay Admin pre-logout cookie to sensitive Admin endpoints -> ALL MUST return 401 immediately
    assert.equal(
      (await fetch(`${BASE}/api/admin/dashboard`, { headers: { Cookie: adminPreLogoutCookie } })).status,
      401,
      'Replayed Admin pre-logout cookie on /api/admin/dashboard must return 401'
    );
    assert.equal(
      (await fetch(`${BASE}/api/admin/export`, { headers: { Cookie: adminPreLogoutCookie } })).status,
      401,
      'Replayed Admin pre-logout cookie on /api/admin/export must return 401'
    );
    assert.equal(
      (
        await fetch(`${BASE}/api/admin/registrations/${reg1.id}/reveal-cnic`, {
          method: 'POST',
          headers: { Cookie: adminPreLogoutCookie },
        })
      ).status,
      401,
      'Replayed Admin pre-logout cookie on reveal-cnic must return 401'
    );
    assert.equal(
      (
        await fetch(`${BASE}/api/admin/staff`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminPreLogoutCookie },
          body: JSON.stringify({
            fullName: 'Post Logout Admin Attempt',
            staffCode: 'BA-98',
            email: `pl-ba98-${runTag.toLowerCase()}@dolmen-qa.test`,
            password: genPassword(),
            role: 'ba',
          }),
        })
      ).status,
      401,
      'Replayed Admin pre-logout cookie on POST /api/admin/staff must return 401'
    );

    // Replay Admin pre-logout unexpired JWT directly to PostgREST -> MUST return 0 rows on ALL 4 tables
    for (const tbl of ['staff_profiles', 'customer_registrations', 'registration_invoices', 'audit_logs']) {
      const { data: adminPostLogoutRows, error: adminPostLogoutErr } = await adminPreLogoutPostgrest
        .from(tbl)
        .select('id');
      assert.ifError(adminPostLogoutErr);
      assert.equal(
        (adminPostLogoutRows || []).length,
        0,
        `Logged-out Admin unexpired JWT must receive 0 rows from ${tbl}`
      );
    }

    // DB-level RPC guard: null p_submitted_by and nonexistent staff UUID rejected inside transaction
    const { error: rpcNullStaffErr } = await adminDb.rpc('create_customer_registration', {
      p_idempotency_key: crypto.randomUUID(),
      p_customer_name: 'DB Null Staff',
      p_cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      p_cnic_hash: 'e'.repeat(64),
      p_cnic_masked: '•••••-•••••••-5',
      p_email: 'db-null@example.test',
      p_coupon_no: `CP-${runTag}-DBNULL`,
      p_shopping_worth_pkr: 500,
      p_invoices: [`INV-${runTag}-DBNULL`],
      p_consent_confirmed: true,
      p_submitted_by: null,
    });
    assert.ok(rpcNullStaffErr && rpcNullStaffErr.message.includes('STAFF_IDENTITY_REQUIRED'));

    const { error: rpcMissingStaffErr } = await adminDb.rpc('create_customer_registration', {
      p_idempotency_key: crypto.randomUUID(),
      p_customer_name: 'DB Missing Staff',
      p_cnic_encrypted: 'v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAA',
      p_cnic_hash: 'f'.repeat(64),
      p_cnic_masked: '•••••-•••••••-6',
      p_email: 'db-missing@example.test',
      p_coupon_no: `CP-${runTag}-DBMISS`,
      p_shopping_worth_pkr: 500,
      p_invoices: [`INV-${runTag}-DBMISS`],
      p_consent_confirmed: true,
      p_submitted_by: crypto.randomUUID(),
    });
    assert.ok(rpcMissingStaffErr && rpcMissingStaffErr.message.includes('STAFF_INACTIVE_OR_NOT_FOUND'));

    // Direct RPC call revoke_staff_sessions by BA-91 JWT MUST be denied (service_role only)
    const { error: revokeRpcErr } = await ba1Direct.rpc('revoke_staff_sessions', {
      p_staff_id: ba2.id,
    });
    assert.ok(revokeRpcErr, 'Authenticated role must NOT be able to execute revoke_staff_sessions');
    stats.phase3SecurityTests += 11;

    // 5d. Verify zero server secrets exist in browser bundles (.next/static and .open-next/assets if present)
    const bundleDirs = [
      path.resolve(process.cwd(), '.next/static'),
      path.resolve(process.cwd(), '.open-next/assets'),
    ].filter((d) => fs.existsSync(d));
    const secretValues = [
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      process.env.CNIC_ENCRYPTION_KEY,
      process.env.APP_HMAC_SECRET,
      process.env.SUPABASE_ACCESS_TOKEN,
      process.env.SUPABASE_DB_PASSWORD,
    ].filter((v) => v && v.length >= 8);

    const walk = (dir) => {
      let files = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files = files.concat(walk(full));
        else if (/\.(js|css|json|map)$/.test(entry.name)) files.push(full);
      }
      return files;
    };
    const bundleFiles = bundleDirs.flatMap((d) => walk(d));
    assert.ok(bundleFiles.length > 0, 'Expected compiled static chunks');
    for (const file of bundleFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const secret of secretValues) {
        assert.ok(!content.includes(secret), `Secret leaked in browser bundle: ${path.basename(file)}`);
      }
    }
    stats.securityRlsTests += 1;

    const totalPassed =
      stats.authTests +
      stats.registrationTests +
      stats.adminDashboardTests +
      stats.securityRlsTests +
      stats.concurrencyTests +
      stats.phase3SecurityTests;

    console.log(
      'PHASE3_E2E_SUCCESS:',
      JSON.stringify({
        runTag,
        totalPassed,
        stats,
        phase3Audit,
        createdRegistrations: createdRegIds.length,
        createdUsers: createdUserIds.length,
      })
    );
  } finally {
    // =========================================================================
    // 6. TARGETED CLEANUP (ONLY temporary test records & accounts)
    // =========================================================================
    if (createdRegIds.length > 0) {
      await adminDb.from('customer_registrations').delete().in('id', createdRegIds);
    }
    if (createdUserIds.length > 0) {
      await adminDb.from('audit_logs').delete().in('actor_id', createdUserIds);
      await adminDb.from('staff_profiles').delete().in('id', createdUserIds);
      for (const uid of createdUserIds) {
        await adminDb.auth.admin.deleteUser(uid);
      }
    }

    // Verify targeted cleanup left zero test rows
    const { data: leftRegs } = createdRegIds.length
      ? await adminDb.from('customer_registrations').select('id').in('id', createdRegIds)
      : { data: [] };
    const { data: leftStaff } = createdUserIds.length
      ? await adminDb.from('staff_profiles').select('id').in('id', createdUserIds)
      : { data: [] };
    const { data: leftAudits } = createdUserIds.length
      ? await adminDb.from('audit_logs').select('id').in('actor_id', createdUserIds)
      : { data: [] };

    console.log('TARGETED_CLEANUP_VERIFIED:', JSON.stringify({
      remainingTestRegistrations: (leftRegs || []).length,
      remainingTestStaff: (leftStaff || []).length,
      remainingTestAuditLogs: (leftAudits || []).length,
    }));
  }
}

run().catch((err) => {
  console.error('PHASE2_E2E_FAILED:', err.message || err);
  process.exit(1);
});
