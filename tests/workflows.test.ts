import crypto from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  demoStore,
  RepositoryError,
  resetDemoStoreForTests,
} from '@/lib/data/demo-store';

describe('End-to-end Retail Desk business workflows & isolation', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
    resetDemoStoreForTests();
  });

  it('authenticates Admin and BA accounts and rejects invalid credentials', () => {
    const admin = demoStore.authenticate('admin@dolmen.demo', 'DemoAdmin!2026');
    expect(admin?.role).toBe('admin');

    const ba1 = demoStore.authenticate('ba01@dolmen.demo', 'DemoBA!2026');
    expect(ba1?.role).toBe('ba');
    expect(ba1?.staffCode).toBe('BA-01');

    const bad = demoStore.authenticate('ba01@dolmen.demo', 'wrong-password');
    expect(bad).toBeNull();
  });

  it('enforces strict cross-account data isolation between BAs and restricts CNIC reveal to Admin', () => {
    const admin = demoStore.authenticate('admin@dolmen.demo', 'DemoAdmin!2026')!;
    const ba1 = demoStore.authenticate('ba01@dolmen.demo', 'DemoBA!2026')!;
    const ba2 = demoStore.authenticate('ba02@dolmen.demo', 'DemoBA!2026')!;

    const ba1Records = demoStore.listRegistrations(ba1);
    const ba2Records = demoStore.listRegistrations(ba2);
    const adminRecords = demoStore.listRegistrations(admin);

    expect(ba1Records.length).toBeGreaterThan(0);
    expect(ba2Records.length).toBeGreaterThan(0);
    expect(ba1Records.every((r) => r.submittedByCode === 'BA-01')).toBe(true);
    expect(ba2Records.every((r) => r.submittedByCode === 'BA-02')).toBe(true);
    expect(adminRecords.length).toBeGreaterThan(ba1Records.length);

    // BA-01 attempting to fetch BA-02's record directly gets null
    const ba2FirstId = ba2Records[0]!.id;
    expect(demoStore.getRegistrationById(ba1, ba2FirstId)).toBeNull();

    // BA attempting to reveal CNIC is rejected with FORBIDDEN
    expect(() => demoStore.revealCnicForAdmin(ba1, ba1Records[0]!.id)).toThrow(
      RepositoryError
    );

    // Admin revealing CNIC succeeds and writes an audit log entry
    const revealed = demoStore.revealCnicForAdmin(admin, ba2FirstId);
    expect(revealed.cnic).toMatch(/^\d{5}-\d{7}-\d$/);
    const audits = demoStore.listAuditLogs();
    expect(audits[0]?.action).toBe('cnic_revealed');
  });

  it('allows duplicate coupons across registrations and BAs, counts recorded coupon entries, blocks duplicate invoices, handles idempotent retries, and restricts unmasked CSV export to Admin', () => {
    const admin = demoStore.authenticate('admin@dolmen.demo', 'DemoAdmin!2026')!;
    const ba1 = demoStore.authenticate('ba01@dolmen.demo', 'DemoBA!2026')!;
    const ba2 = demoStore.authenticate('ba02@dolmen.demo', 'DemoBA!2026')!;

    const beforeAdmin = demoStore.getAdminDashboard();
    const beforeBa = demoStore.getBaDashboard(ba1);

    const idemKey = crypto.randomUUID();
    const first = demoStore.createRegistration(ba1, {
      idempotencyKey: idemKey,
      customerName: 'Ayesha Khan',
      cnic: '35202-5555555-9',
      email: 'ayesha@example.com',
      couponNo: 'dm-9991',
      shoppingWorthPkr: 12500.5,
      invoicesInput: 'inv-9001, inv-9002',
      consentConfirmed: true,
    });

    expect(first.wasDuplicateIdempotency).toBe(false);
    expect(first.record.couponNo).toBe('DM-9991');
    expect(first.record.invoices).toEqual(['INV-9001', 'INV-9002']);
    expect(first.record.cnicMasked).toBe('•••••-•••••••-9');
    expect(first.record.submittedByCode).toBe('BA-01');

    // Simulate double-click / concurrent retry with same idempotency key
    const replay = demoStore.createRegistration(ba1, {
      idempotencyKey: idemKey,
      customerName: 'Ayesha Khan',
      cnic: '35202-5555555-9',
      email: 'ayesha@example.com',
      couponNo: 'dm-9991',
      shoppingWorthPkr: 12500.5,
      invoicesInput: 'inv-9001, inv-9002',
      consentConfirmed: true,
    });

    expect(replay.wasDuplicateIdempotency).toBe(true);
    expect(replay.record.id).toBe(first.record.id);

    // Same coupon with different invoice by the SAME BA is ALLOWED
    const sameBaDupCoupon = demoStore.createRegistration(ba1, {
      idempotencyKey: crypto.randomUUID(),
      customerName: 'Another Customer',
      cnic: '35202-6666666-8',
      email: 'other@example.com',
      couponNo: 'DM-9991',
      shoppingWorthPkr: 5000,
      invoicesInput: 'INV-9003',
      consentConfirmed: true,
    });
    expect(sameBaDupCoupon.wasDuplicateIdempotency).toBe(false);
    expect(sameBaDupCoupon.record.couponNo).toBe('DM-9991');

    // Same coupon with different invoice by a DIFFERENT BA is ALLOWED
    const otherBaDupCoupon = demoStore.createRegistration(ba2, {
      idempotencyKey: crypto.randomUUID(),
      customerName: 'Third Customer',
      cnic: '35202-7777777-3',
      email: 'third@example.com',
      couponNo: 'dm-9991',
      shoppingWorthPkr: 4000,
      invoicesInput: 'INV-9004',
      consentConfirmed: true,
    });
    expect(otherBaDupCoupon.wasDuplicateIdempotency).toBe(false);
    expect(otherBaDupCoupon.record.submittedByCode).toBe('BA-02');

    // Dashboard metrics: Coupons Recorded counts ALL recorded entries (+3 total, +2 for BA-01), NOT distinct coupons
    const afterAdmin = demoStore.getAdminDashboard();
    const afterBa = demoStore.getBaDashboard(ba1);
    expect(afterAdmin.totalRegistrationsToday).toBe(
      beforeAdmin.totalRegistrationsToday + 3
    );
    expect(afterAdmin.totalCouponsToday).toBe(
      beforeAdmin.totalCouponsToday + 3
    );
    expect(afterAdmin.totalShoppingWorthTodayPkr).toBeCloseTo(
      beforeAdmin.totalShoppingWorthTodayPkr + 12500.5 + 5000 + 4000,
      2
    );
    expect(afterBa.todayRegistrationsCount).toBe(
      beforeBa.todayRegistrationsCount + 2
    );
    expect(afterBa.todayCouponsCount).toBe(beforeBa.todayCouponsCount + 2);

    // Coupon search returns all 3 registrations sharing DM-9991
    const couponMatches = demoStore.listRegistrations(admin, {
      query: 'DM-9991',
    });
    expect(couponMatches).toHaveLength(3);

    // Duplicate invoice across registrations is STILL rejected
    expect(() =>
      demoStore.createRegistration(ba1, {
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Dup Invoice Customer',
        cnic: '35202-8888888-2',
        email: 'dupinv@example.com',
        couponNo: 'DM-9992',
        shoppingWorthPkr: 5000,
        invoicesInput: 'inv-9002',
        consentConfirmed: true,
      })
    ).toThrow(/Invoice "INV-9002" has already been recorded/);

    // Authorized Admin CSV export returns full decrypted CNIC and logs audit entry with zero plaintext CNIC
    const exported = demoStore.exportRegistrationsForAdminCsv(admin, {
      query: 'INV-9001',
    });
    expect(exported).toHaveLength(1);
    expect(exported[0]?.cnicPlaintext).toBe('35202-5555555-9');
    expect(exported[0]?.cnicMasked).toBe('•••••-•••••••-9');

    const latestAudit = demoStore.listAuditLogs()[0];
    expect(latestAudit?.action).toBe('csv_exported');
    expect(JSON.stringify(latestAudit)).not.toContain('35202-5555555-9');

    // Unauthorized BA CSV export is strictly rejected
    expect(() => demoStore.exportRegistrationsForAdminCsv(ba1)).toThrow(
      RepositoryError
    );
  });

  it('supports Admin BA creation, deactivation, password reset, and search filtering', () => {
    const admin = demoStore.authenticate('admin@dolmen.demo', 'DemoAdmin!2026')!;

    const created = demoStore.createStaff(admin, {
      fullName: 'Fatima Noor',
      staffCode: 'BA-08',
      email: 'ba08@dolmen.demo',
      password: 'NewPassword!2026',
      role: 'ba',
    });
    expect(created.staffCode).toBe('BA-08');
    expect(created.isActive).toBe(true);

    // Newly created BA can authenticate right away without code changes
    const signedIn = demoStore.authenticate(
      'ba08@dolmen.demo',
      'NewPassword!2026'
    );
    expect(signedIn?.id).toBe(created.id);

    // Admin deactivates BA-08 -> login and submission both rejected
    demoStore.setStaffActive(admin, created.id, false);
    expect(() =>
      demoStore.authenticate('ba08@dolmen.demo', 'NewPassword!2026')
    ).toThrow(/deactivated/);

    // Admin reactivates and resets password
    demoStore.setStaffActive(admin, created.id, true);
    demoStore.resetStaffPassword(admin, created.id, 'ResetPass!2026');
    expect(
      demoStore.authenticate('ba08@dolmen.demo', 'NewPassword!2026')
    ).toBeNull();
    expect(
      demoStore.authenticate('ba08@dolmen.demo', 'ResetPass!2026')?.staffCode
    ).toBe('BA-08');

    // Search by invoice number works for Admin
    const invMatches = demoStore.listRegistrations(admin, {
      query: 'INV-2077',
    });
    expect(invMatches).toHaveLength(1);
    expect(invMatches[0]?.customerName).toBe('Usman Ahmed');
  });
});
