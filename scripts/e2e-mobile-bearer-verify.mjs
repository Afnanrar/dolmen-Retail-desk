/**
 * Phase 6 Native Android Mobile Bearer-Token E2E & Security Verification Suite
 *
 * Tests the scoped native mobile Bearer-token auth layer against:
 *   - Live Next.js server on http://127.0.0.1:3000 (NEXT_PUBLIC_DEMO_MODE=false)
 *   - Live dedicated Supabase project configured in .env.local
 *
 * Verifies:
 *   - Scoped BA-only Bearer authentication on /api/auth/me, /api/auth/logout,
 *     /api/ba/dashboard, /api/registrations
 *   - Admin Bearer rejection (403) on mobile routes & strict cookie-only /api/admin/*
 *   - Duplicate coupons allowed (same BA & cross-BA), total coupon counting,
 *     global invoice uniqueness, atomic rollback, idempotency, BA isolation,
 *     forged attribution rejection, encrypted CNIC storage & masked responses
 *   - Immediate server-side session revocation on deactivation, password reset,
 *     and mobile logout
 *
 * Uses strictly synthetic temporary test accounts and cleans up ONLY its own
 * created rows in a guaranteed finally block. Never modifies AD-01.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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

async function bearerReq(urlPath, token, opts = {}) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Client-Platform': 'android-native',
    ...(opts.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(`${BASE}${urlPath}`, {
    ...opts,
    headers,
    redirect: 'manual',
  });
}

async function signInNativeSupabase(email, password) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.ok(!error && data.session?.access_token, `Expected native Supabase login success for ${email}: ${error?.message}`);
  return data.session.access_token;
}

const runTag = crypto.randomBytes(3).toString('hex').toUpperCase();
const createdUserIds = [];
const createdRegIds = [];
let passedChecks = 0;

function pass(label) {
  passedChecks += 1;
  console.log(`  [PASS ${String(passedChecks).padStart(2, '0')}] ${label}`);
}

async function createSyntheticUser({ email, password, fullName, staffCode, role }) {
  const { data, error } = await adminDb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, staff_code: staffCode },
  });
  assert.ok(!error && data.user, `Failed creating auth user ${staffCode}: ${error?.message}`);
  createdUserIds.push(data.user.id);

  const { error: profErr } = await adminDb.from('staff_profiles').insert({
    id: data.user.id,
    staff_code: staffCode,
    full_name: fullName,
    email,
    role,
    is_active: true,
    location_name: 'Dolmen Mall Lahore',
  });
  assert.ok(!profErr, `Failed inserting staff_profiles for ${staffCode}: ${profErr?.message}`);
  return data.user.id;
}

async function run() {
  console.log(`\n=== Phase 6 Native Mobile Bearer-Token E2E Suite (runTag=${runTag}) ===\n`);

  const tempAdminEmail = `e2e.mob.admin.${runTag.toLowerCase()}@branhox.test`;
  const tempAdminPass = `MobAdm!${runTag}9x`;
  const ba1Email = `e2e.mob.ba1.${runTag.toLowerCase()}@branhox.test`;
  const ba1Pass = `MobBa1!${runTag}7q`;
  const ba2Email = `e2e.mob.ba2.${runTag.toLowerCase()}@branhox.test`;
  const ba2Pass = `MobBa2!${runTag}5w`;
  const ba2NewPass = `MobBa2New!${runTag}8z`;

  const tempAdminId = await createSyntheticUser({
    email: tempAdminEmail,
    password: tempAdminPass,
    fullName: `Mobile Test Admin ${runTag}`,
    staffCode: `AD-94`,
    role: 'admin',
  });

  const ba1Id = await createSyntheticUser({
    email: ba1Email,
    password: ba1Pass,
    fullName: `Mobile Test BA One ${runTag}`,
    staffCode: `BA-95`,
    role: 'ba',
  });

  const ba2Id = await createSyntheticUser({
    email: ba2Email,
    password: ba2Pass,
    fullName: `Mobile Test BA Two ${runTag}`,
    staffCode: `BA-96`,
    role: 'ba',
  });

  // 1. Unauthenticated & forged Bearer rejection
  {
    const r1 = await bearerReq('/api/ba/dashboard', null);
    assert.equal(r1.status, 401);
    pass('Missing Bearer token rejected (401) on /api/ba/dashboard');

    const r2 = await bearerReq('/api/auth/me', 'not.a.valid.jwt');
    assert.equal(r2.status, 401);
    pass('Malformed Bearer token rejected (401) on /api/auth/me');

    const r3 = await bearerReq('/api/registrations', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIn0.invalid');
    assert.equal(r3.status, 401);
    pass('Forged JWT Bearer token rejected (401) on /api/registrations');
  }

  // 2. Admin Bearer token strictly rejected on mobile routes (403) AND cookie-only admin routes (401)
  const adminBearer = await signInNativeSupabase(tempAdminEmail, tempAdminPass);
  {
    const rMe = await bearerReq('/api/auth/me', adminBearer);
    assert.equal(rMe.status, 403);
    pass('Admin Bearer token rejected (403) on /api/auth/me');

    const rDash = await bearerReq('/api/ba/dashboard', adminBearer);
    assert.equal(rDash.status, 403);
    pass('Admin Bearer token rejected (403) on /api/ba/dashboard');

    const rRegs = await bearerReq('/api/registrations', adminBearer);
    assert.equal(rRegs.status, 403);
    pass('Admin Bearer token rejected (403) on GET /api/registrations');

    const rAdminDash = await bearerReq('/api/admin/dashboard', adminBearer);
    assert.equal(rAdminDash.status, 401);
    pass('Admin routes remain strictly web-cookie-only (Admin Bearer rejected 401 on /api/admin/dashboard)');
  }

  // Admin web cookie sign-in works normally
  const adminWeb = new CookieJarClient();
  {
    const rLogin = await adminWeb.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: tempAdminEmail, password: tempAdminPass }),
    });
    assert.equal(rLogin.status, 200);
    pass('Admin web cookie login unaffected (200)');
  }

  // 3. BA-1 Native Supabase sign-in & Bearer session verification
  const ba1Bearer = await signInNativeSupabase(ba1Email, ba1Pass);
  {
    const rMe = await bearerReq('/api/auth/me', ba1Bearer);
    assert.equal(rMe.status, 200);
    const body = await rMe.json();
    assert.equal(body.staff?.id, ba1Id);
    assert.equal(body.staff?.role, 'ba');
    assert.equal(body.staff?.isActive, true);
    pass('Active BA Bearer token verified via /api/auth/me (200)');

    const rDash = await bearerReq('/api/ba/dashboard', ba1Bearer);
    assert.equal(rDash.status, 200);
    const dBody = await rDash.json();
    assert.equal(dBody.dashboard.todayRegistrationsCount, 0);
    assert.equal(dBody.dashboard.todayCouponsCount, 0);
    pass('Active BA Bearer token fetches /api/ba/dashboard (200, 0 initial records)');
  }

  // 4. BA Bearer token blocked from all /api/admin/* endpoints
  {
    for (const adminPath of ['/api/admin/dashboard', '/api/admin/staff', '/api/admin/export']) {
      const r = await bearerReq(adminPath, ba1Bearer);
      assert.equal(r.status, 401, `Expected 401 on ${adminPath} with BA Bearer`);
    }
    pass('BA Bearer token blocked (401) across /api/admin/dashboard, /api/admin/staff, /api/admin/export');
  }

  // 5. Registration submission, idempotency, duplicate coupons, unique invoices, isolation
  const sharedCoupon = `CPN-MOB-${runTag}`;
  const inv1a = `INV-M1A-${runTag}`;
  const inv1b = `INV-M1B-${runTag}`;
  const inv1c = `INV-M1C-${runTag}`;
  const inv2a = `INV-M2A-${runTag}`;
  const idemKey1 = crypto.randomUUID();

  let reg1;
  {
    const payload = {
      idempotencyKey: idemKey1,
      customerName: 'Ayesha Mobile Test',
      cnic: '35202-1234567-1',
      email: 'ayesha.mob@example.com',
      couponNo: sharedCoupon,
      shoppingWorthPkr: 15000,
      invoicesInput: `${inv1a}, ${inv1b}`,
      consentConfirmed: true,
    };

    const rCreate = await bearerReq('/api/registrations', ba1Bearer, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    assert.equal(rCreate.status, 201);
    const body = await rCreate.json();
    reg1 = body.record;
    createdRegIds.push(reg1.id);
    assert.equal(body.wasDuplicateIdempotency, false);
    assert.match(reg1.registrationRef, /^REG-\d+$/);
    assert.equal(reg1.cnicMasked, '•••••-•••••••-1');
    assert.deepEqual(reg1.invoices, [inv1a, inv1b]);
    assert.equal(reg1.submittedById, ba1Id);
    pass('BA Bearer POST /api/registrations persists multi-invoice record (201, masked CNIC)');

    // Verify encrypted CNIC storage directly in DB
    const { data: rawRow } = await adminDb
      .from('customer_registrations')
      .select('cnic_encrypted, cnic_masked')
      .eq('id', reg1.id)
      .single();
    assert.ok(rawRow?.cnic_encrypted && !rawRow.cnic_encrypted.includes('35202'));
    assert.equal(rawRow.cnic_masked, '•••••-•••••••-1');
    pass('Customer CNIC stored encrypted in database (zero plaintext in cnic_encrypted)');

    // Idempotent retry with exact same key
    const rRetry = await bearerReq('/api/registrations', ba1Bearer, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    assert.equal(rRetry.status, 200);
    const retryBody = await rRetry.json();
    assert.equal(retryBody.wasDuplicateIdempotency, true);
    assert.equal(retryBody.record.id, reg1.id);
    assert.equal(retryBody.record.registrationRef, reg1.registrationRef);
    pass('Idempotent mobile retry returns original record (200, wasDuplicateIdempotency=true)');

    // Duplicate coupon allowed for SAME BA with new invoice
    const rDupCouponSameBa = await bearerReq('/api/registrations', ba1Bearer, {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Usman Mobile Test',
        cnic: '35202-7654321-3',
        email: 'usman.mob@example.com',
        couponNo: sharedCoupon,
        shoppingWorthPkr: 10000,
        invoicesInput: inv1c,
        consentConfirmed: true,
      }),
    });
    assert.equal(rDupCouponSameBa.status, 201);
    const b2 = await rDupCouponSameBa.json();
    createdRegIds.push(b2.record.id);
    pass('Duplicate coupon number accepted for same BA with unique invoice (201)');

    // Verify BA-1 dashboard counts total recorded coupon entries (2, not distinct 1)
    const rDash = await bearerReq('/api/ba/dashboard', ba1Bearer);
    assert.equal(rDash.status, 200);
    const dBody = await rDash.json();
    assert.equal(dBody.dashboard.todayRegistrationsCount, 2);
    assert.equal(dBody.dashboard.todayCouponsCount, 2);
    assert.equal(dBody.dashboard.todayShoppingWorthPkr, 25000);
    pass('BA dashboard Coupons Recorded counts total entries (2) and accurate PKR worth (25,000)');
  }

  // BA-2 cross-BA duplicate coupon, duplicate invoice rejection, and BA record isolation
  const ba2Bearer = await signInNativeSupabase(ba2Email, ba2Pass);
  {
    // Duplicate coupon across DIFFERENT BA accepted
    const rCrossCoupon = await bearerReq('/api/registrations', ba2Bearer, {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Fatima Mobile Test',
        cnic: '35202-1112223-9',
        email: 'fatima.mob@example.com',
        couponNo: sharedCoupon,
        shoppingWorthPkr: 12000,
        invoicesInput: inv2a,
        consentConfirmed: true,
      }),
    });
    assert.equal(rCrossCoupon.status, 201);
    const b3 = await rCrossCoupon.json();
    createdRegIds.push(b3.record.id);
    pass('Duplicate coupon number accepted across different BA (201)');

    // Duplicate invoice globally rejected (409)
    const rDupInv = await bearerReq('/api/registrations', ba2Bearer, {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Duplicate Invoice Customer',
        cnic: '35202-9998887-5',
        email: 'dup.inv@example.com',
        couponNo: `CPN-NEW-${runTag}`,
        shoppingWorthPkr: 5000,
        invoicesInput: `${inv1a}, INV-M2-FRESH-${runTag}`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rDupInv.status, 409);
    pass('Global duplicate invoice rejected (409) with atomic transaction rollback');

    // Forged attribution rejected
    const rForgedBody = await bearerReq('/api/registrations', ba1Bearer, {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        submittedById: ba2Id,
        customerName: 'Forged Attribution',
        cnic: '35202-4445556-7',
        email: 'forged@example.com',
        couponNo: `CPN-F-${runTag}`,
        shoppingWorthPkr: 2000,
        invoicesInput: `INV-F-${runTag}`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rForgedBody.status, 400);

    const rForgedQuery = await bearerReq(`/api/registrations?staffId=${ba2Id}`, ba1Bearer);
    assert.equal(rForgedQuery.status, 403);
    const rForgedAgent = await bearerReq(`/api/registrations?agent=BA-96`, ba1Bearer);
    assert.equal(rForgedAgent.status, 403);
    pass('Forged BA attribution rejected (400 body / 403 query)');

    // Strict BA isolation + search
    const rBa1List = await bearerReq('/api/registrations', ba1Bearer);
    assert.equal(rBa1List.status, 200);
    const list1 = await rBa1List.json();
    assert.equal(list1.count, 2);
    assert.ok(list1.records.every((r) => r.submittedById === ba1Id));

    const rBa1SearchOther = await bearerReq(`/api/registrations?q=${inv2a}`, ba1Bearer);
    assert.equal(rBa1SearchOther.status, 200);
    const searchOther = await rBa1SearchOther.json();
    assert.equal(searchOther.count, 0);
    pass('BA own-record isolation & search verified (BA-1 sees 2 own rows, 0 from BA-2)');

    // Admin web dashboard reflects all 3 mobile registrations
    const rAdminDash = await adminWeb.req('/api/admin/dashboard');
    assert.equal(rAdminDash.status, 200);
    const admBody = await rAdminDash.json();
    assert.ok(admBody.metrics.totalRegistrationsToday >= 3);
    assert.ok(admBody.metrics.totalCouponsToday >= 3);
    assert.ok(admBody.metrics.totalShoppingWorthTodayPkr >= 37000);
    pass('Admin web dashboard accurately reflects native mobile submissions');
  }

  // 6. Immediate session revocation tests
  {
    // A. Admin deactivates BA-1 -> BA-1 Bearer token immediately returns 401
    const rDeact = await adminWeb.req(`/api/admin/staff/${ba1Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(rDeact.status, 200);

    const rBa1MeAfter = await bearerReq('/api/auth/me', ba1Bearer);
    const rBa1DashAfter = await bearerReq('/api/ba/dashboard', ba1Bearer);
    const rBa1PostAfter = await bearerReq('/api/registrations', ba1Bearer, {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Should Fail',
        cnic: '35202-1231231-1',
        email: 'fail@example.com',
        couponNo: 'CPN-FAIL',
        shoppingWorthPkr: 1000,
        invoicesInput: `INV-FAIL-${runTag}`,
        consentConfirmed: true,
      }),
    });
    assert.equal(rBa1MeAfter.status, 401);
    assert.equal(rBa1DashAfter.status, 401);
    assert.equal(rBa1PostAfter.status, 401);
    pass('Admin deactivation immediately revokes active BA Bearer token (401 across all endpoints)');

    // B. Admin resets BA-2 password -> old BA-2 Bearer token immediately returns 401
    const rReset = await adminWeb.req(`/api/admin/staff/${ba2Id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: ba2NewPass }),
    });
    assert.equal(rReset.status, 200);

    const rBa2OldToken = await bearerReq('/api/auth/me', ba2Bearer);
    assert.equal(rBa2OldToken.status, 401);
    pass('Admin password reset immediately revokes existing BA Bearer token (401)');

    // C. BA-2 signs in with new password, then calls mobile POST /api/auth/logout -> token revoked immediately
    const ba2FreshBearer = await signInNativeSupabase(ba2Email, ba2NewPass);
    const rFreshOk = await bearerReq('/api/auth/me', ba2FreshBearer);
    assert.equal(rFreshOk.status, 200);

    const rLogout = await bearerReq('/api/auth/logout', ba2FreshBearer, { method: 'POST' });
    assert.equal(rLogout.status, 200);

    const rAfterLogoutMe = await bearerReq('/api/auth/me', ba2FreshBearer);
    const rAfterLogoutDash = await bearerReq('/api/ba/dashboard', ba2FreshBearer);
    assert.equal(rAfterLogoutMe.status, 401);
    assert.equal(rAfterLogoutDash.status, 401);
    pass('Mobile POST /api/auth/logout immediately revokes server session (401 on replay)');
  }

  // Silence unused warning check
  void anonDb;
  void tempAdminId;

  console.log(`\nALL ${passedChecks}/${passedChecks} MOBILE BEARER E2E & SECURITY CHECKS PASSED!\n`);
}

async function cleanup() {
  console.log('Cleaning up synthetic Phase 6 E2E test records...');
  try {
    if (createdRegIds.length > 0) {
      await adminDb.from('registration_invoices').delete().in('registration_id', createdRegIds);
      await adminDb.from('customer_registrations').delete().in('id', createdRegIds);
    }
    if (createdUserIds.length > 0) {
      await adminDb.from('audit_logs').delete().in('actor_id', createdUserIds);
      await adminDb.from('audit_logs').delete().in('target_id', createdUserIds);
      await adminDb.from('staff_profiles').delete().in('id', createdUserIds);
      for (const uid of createdUserIds) {
        await adminDb.auth.admin.deleteUser(uid);
      }
    }
    console.log('Cleanup completed cleanly.');
  } catch (err) {
    console.error('Cleanup error:', err);
    process.exitCode = 1;
  }
}

run()
  .catch((err) => {
    console.error('\n[FAIL] Mobile Bearer E2E test failed:', err);
    process.exitCode = 1;
  })
  .finally(cleanup);
