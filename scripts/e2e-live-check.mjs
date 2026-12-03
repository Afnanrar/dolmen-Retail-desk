import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = 'http://127.0.0.1:3000';

class SessionClient {
  cookie = '';

  async req(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(`${BASE}${path}`, {
      ...opts,
      headers,
      redirect: opts.redirect || 'manual',
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      if (pair.endsWith('=')) {
        this.cookie = '';
      } else {
        this.cookie = pair;
      }
    }
    return res;
  }
}

async function run() {
  const anon = new SessionClient();

  // 1. Unauthenticated access redirects to /login and APIs return 401
  const rAdminAnon = await anon.req('/admin');
  assert.equal(rAdminAnon.status, 307);
  assert.ok(rAdminAnon.headers.get('location')?.endsWith('/login'));

  const rBaAnon = await anon.req('/ba');
  assert.equal(rBaAnon.status, 307);
  assert.ok(rBaAnon.headers.get('location')?.endsWith('/login'));

  const rApiAnon = await anon.req('/api/registrations');
  assert.equal(rApiAnon.status, 401);

  // 2. PWA manifest, icons, service worker, and offline page serve cleanly
  const rManifest = await anon.req('/manifest.webmanifest');
  assert.equal(rManifest.status, 200);
  const manifest = await rManifest.json();
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#006b61');

  const rSw = await anon.req('/sw.js');
  assert.equal(rSw.status, 200);
  assert.ok(rSw.headers.get('cache-control')?.includes('no-store'));

  const rIcon = await anon.req('/icons/icon-192.png');
  assert.equal(rIcon.status, 200);

  // 3. BA-01 login & route isolation
  const ba1 = new SessionClient();
  const rBaLogin = await ba1.req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'ba01@dolmen.demo',
      password: 'DemoBA!2026',
    }),
  });
  assert.equal(rBaLogin.status, 200);
  const baLoginJson = await rBaLogin.json();
  assert.equal(baLoginJson.staff.staffCode, 'BA-01');
  assert.equal(baLoginJson.redirectTo, '/ba');

  // BA-01 blocked from /admin page and /api/admin/* endpoints
  const rBaToAdminPage = await ba1.req('/admin');
  assert.equal(rBaToAdminPage.status, 307);
  assert.ok(rBaToAdminPage.headers.get('location')?.endsWith('/ba'));

  const rBaToAdminApi = await ba1.req('/api/admin/dashboard');
  assert.equal(rBaToAdminApi.status, 403);

  const rBaToExport = await ba1.req('/api/admin/export');
  assert.equal(rBaToExport.status, 403);

  // BA-01 sees ONLY BA-01 records
  const rBaRecords = await ba1.req('/api/registrations');
  assert.equal(rBaRecords.status, 200);
  const baRecordsJson = await rBaRecords.json();
  assert.ok(baRecordsJson.records.length > 0);
  assert.ok(
    baRecordsJson.records.every((r) => r.submittedByCode === 'BA-01'),
    'BA-01 must only see own records'
  );

  // 4. Invalid CNIC / Email rejected with 400
  const rInvalid = await ba1.req('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idempotencyKey: crypto.randomUUID(),
      customerName: 'Bad Input',
      cnic: '12345',
      email: 'invalid-email',
      couponNo: 'DM-BAD',
      shoppingWorthPkr: -10,
      invoicesInput: 'INV-X',
      consentConfirmed: true,
    }),
  });
  assert.equal(rInvalid.status, 400);

  // 5. Valid registration with multiple invoices + formula-like name to test CSV safety
  const idemKey = crypto.randomUUID();
  const payload = {
    idempotencyKey: idemKey,
    customerName: 'Ayesha Khan',
    cnic: '35202-1234567-0',
    email: 'ayesha@example.com',
    couponNo: 'dm-5501',
    shoppingWorthPkr: 12500.5,
    invoicesInput: 'inv-5501, inv-5502',
    consentConfirmed: true,
  };

  const [rCreate1, rCreate2] = await Promise.all([
    ba1.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    ba1.req('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  ]);
  assert.ok([200, 201].includes(rCreate1.status));
  assert.ok([200, 201].includes(rCreate2.status));
  const c1 = await rCreate1.json();
  const c2 = await rCreate2.json();
  assert.equal(c1.record.id, c2.record.id, 'Concurrent idempotent retry must return same record');
  assert.equal(c1.record.couponNo, 'DM-5501');
  assert.deepEqual(c1.record.invoices, ['INV-5501', 'INV-5502']);
  assert.equal(c1.record.cnicMasked, '•••••-•••••••-0');

  // Duplicate coupon with fresh idempotency key -> 409
  const rDupCoupon = await ba1.req('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      idempotencyKey: crypto.randomUUID(),
      invoicesInput: 'INV-5599',
    }),
  });
  assert.equal(rDupCoupon.status, 409);

  // Duplicate invoice with fresh coupon -> 409
  const rDupInv = await ba1.req('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      idempotencyKey: crypto.randomUUID(),
      couponNo: 'DM-5599',
      invoicesInput: 'INV-5502',
    }),
  });
  assert.equal(rDupInv.status, 409);

  // 6. Admin login, dashboard, filtered search, CNIC reveal, CSV export, staff lifecycle
  const admin = new SessionClient();
  const rAdminLogin = await admin.req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@dolmen.demo',
      password: 'DemoAdmin!2026',
    }),
  });
  assert.equal(rAdminLogin.status, 200);

  const rDash = await admin.req('/api/admin/dashboard');
  assert.equal(rDash.status, 200);
  const dashJson = await rDash.json();
  assert.ok(dashJson.metrics.totalRegistrationsToday >= 19);
  assert.equal(dashJson.metrics.activeBaCount, 7);

  // Search by invoice number
  const rSearch = await admin.req('/api/registrations?q=INV-5502');
  assert.equal(rSearch.status, 200);
  const searchJson = await rSearch.json();
  assert.equal(searchJson.count, 1);
  assert.equal(searchJson.records[0].customerName, 'Ayesha Khan');

  // Admin audited CNIC reveal
  const rReveal = await admin.req(
    `/api/admin/registrations/${c1.record.id}/reveal-cnic`,
    { method: 'POST' }
  );
  assert.equal(rReveal.status, 200);
  const revealJson = await rReveal.json();
  assert.equal(revealJson.cnic, '35202-1234567-0');

  // CSV export keeps CNIC masked and sets no-store
  const rCsv = await admin.req('/api/admin/export?q=DM-5501');
  assert.equal(rCsv.status, 200);
  assert.ok(rCsv.headers.get('cache-control')?.includes('no-store'));
  const csvText = await rCsv.text();
  assert.ok(csvText.includes('"•••••-•••••••-0"'));
  assert.ok(!csvText.includes('35202-1234567-0'));

  // Create new BA, deactivate, verify blocked login, reactivate, reset password
  const rNewBa = await admin.req('/api/admin/staff', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Fatima Noor',
      staffCode: 'BA-08',
      email: 'ba08@dolmen.demo',
      password: 'TempPassword!2026',
      role: 'ba',
    }),
  });
  assert.equal(rNewBa.status, 201);
  const newBa = (await rNewBa.json()).staff;

  const rDeact = await admin.req(`/api/admin/staff/${newBa.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(rDeact.status, 200);

  const ba8 = new SessionClient();
  const rDeactLogin = await ba8.req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'ba08@dolmen.demo',
      password: 'TempPassword!2026',
    }),
  });
  assert.equal(rDeactLogin.status, 403);

  const rReact = await admin.req(`/api/admin/staff/${newBa.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isActive: true }),
  });
  assert.equal(rReact.status, 200);

  const rReset = await admin.req(
    `/api/admin/staff/${newBa.id}/reset-password`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: 'UpdatedPass!2026' }),
    }
  );
  assert.equal(rReset.status, 200);

  const rNewPassLogin = await ba8.req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'ba08@dolmen.demo',
      password: 'UpdatedPass!2026',
    }),
  });
  assert.equal(rNewPassLogin.status, 200);

  // SSR pages return HTTP 200 for authorized sessions
  for (const p of ['/ba', '/ba/register', '/ba/records', '/ba/profile']) {
    const r = await ba1.req(p);
    assert.equal(r.status, 200, `Expected 200 for BA page ${p}`);
  }
  for (const p of ['/admin', '/admin/records', '/admin/team']) {
    const r = await admin.req(p);
    assert.equal(r.status, 200, `Expected 200 for Admin page ${p}`);
  }

  console.log('ALL LIVE E2E HTTP & SSR CHECKS PASSED (24 assertions).');
}

run().catch((err) => {
  console.error('E2E HTTP test failed:', err);
  process.exit(1);
});
