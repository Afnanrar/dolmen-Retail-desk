import 'server-only';
import crypto from 'node:crypto';
import {
  formatHourLabel,
  formatKarachiShortDate,
  formatKarachiWeekdayDate,
  getKarachiDateKey,
  getKarachiHour24,
} from '@/lib/format';
import {
  decryptCnic,
  encryptCnic,
  hashCnicForLookup,
} from '@/lib/security/crypto';
import {
  maskCnic,
  normalizeCoupon,
  parseAndNormalizeInvoices,
} from '@/lib/validation/registration';
import type {
  AdminDashboardMetrics,
  AuditLogEntry,
  BaDashboardMetrics,
  BaPerformanceSummary,
  HourlyBucket,
  RegistrationRecord,
  StaffProfile,
  StaffRole,
} from '@/types/domain';
import type {
  AdminCsvExportRecord,
  CreateRegistrationParams,
  CreateRegistrationResult,
  CreateStaffParams,
  ListRegistrationsFilter,
  RepositoryErrorCode,
} from '@/lib/data/types';

export class RepositoryError extends Error {
  code: RepositoryErrorCode;
  status: number;

  constructor(code: RepositoryErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'RepositoryError';
    this.code = code;
    this.status = status;
  }
}

interface InternalStaff extends StaffProfile {
  passwordHash: string;
}

interface InternalRegistration extends RegistrationRecord {
  idempotencyKey: string;
  cnicEncrypted: string;
  cnicHash: string;
}

interface DemoState {
  staff: Map<string, InternalStaff>;
  registrations: InternalRegistration[];
  invoiceIndex: Set<string>;
  idempotencyIndex: Map<string, InternalRegistration>;
  auditLogs: AuditLogEntry[];
  refCounter: number;
}

function hashDemoPassword(password: string): string {
  return crypto.createHash('sha256').update(`demo-pw:${password}`).digest('hex');
}

function buildTodayKarachiIso(hour24: number, minute: number): string {
  // Build an ISO timestamp matching today's Asia/Karachi (UTC+05:00) date at hour24:minute
  const todayKey = getKarachiDateKey(new Date());
  const hh = String(hour24).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${todayKey}T${hh}:${mm}:00+05:00`).toISOString();
}

function createSeededDemoState(): DemoState {
  const nowIso = new Date().toISOString();
  const staffList: Array<{
    id: string;
    staffCode: string;
    fullName: string;
    email: string;
    role: StaffRole;
    password: string;
  }> = [
    {
      id: '00000000-0000-4000-8000-000000000000',
      staffCode: 'AD-01',
      fullName: 'Campaign Admin',
      email: 'admin@dolmen.demo',
      role: 'admin',
      password: 'DemoAdmin!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000001',
      staffCode: 'BA-01',
      fullName: 'Amina R.',
      email: 'ba01@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000002',
      staffCode: 'BA-02',
      fullName: 'Bilal S.',
      email: 'ba02@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000003',
      staffCode: 'BA-03',
      fullName: 'Hira M.',
      email: 'ba03@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000004',
      staffCode: 'BA-04',
      fullName: 'Zain K.',
      email: 'ba04@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000005',
      staffCode: 'BA-05',
      fullName: 'Maha A.',
      email: 'ba05@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000006',
      staffCode: 'BA-06',
      fullName: 'Omar N.',
      email: 'ba06@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
    {
      id: '00000000-0000-4000-8000-000000000007',
      staffCode: 'BA-07',
      fullName: 'Sana F.',
      email: 'ba07@dolmen.demo',
      role: 'ba',
      password: 'DemoBA!2026',
    },
  ];

  const staff = new Map<string, InternalStaff>();
  for (const s of staffList) {
    staff.set(s.id, {
      id: s.id,
      staffCode: s.staffCode,
      fullName: s.fullName,
      email: s.email,
      role: s.role,
      isActive: true,
      locationName: 'Dolmen Mall Lahore',
      createdAt: nowIso,
      updatedAt: nowIso,
      passwordHash: hashDemoPassword(s.password),
    });
  }

  // Realistic synthetic registrations matching the prototype names, coupons, and hourly spread
  const seedEntries: Array<{
    refNum: number;
    name: string;
    cnic: string;
    email: string;
    coupon: string;
    worth: number;
    invoices: string[];
    agentId: string;
    hour24: number;
    minute: number;
  }> = [
    {
      refNum: 1048,
      name: 'Sara Ali',
      cnic: '35202-1234567-1',
      email: 'sara@example.com',
      coupon: 'DM-1048',
      worth: 8500,
      invoices: ['INV-2080'],
      agentId: '00000000-0000-4000-8000-000000000001',
      hour24: 17,
      minute: 14,
    },
    {
      refNum: 1047,
      name: 'Hamza Malik',
      cnic: '35202-2345678-2',
      email: 'hamza@example.com',
      coupon: 'DM-1047',
      worth: 15400,
      invoices: ['INV-2079'],
      agentId: '00000000-0000-4000-8000-000000000003',
      hour24: 17,
      minute: 5,
    },
    {
      refNum: 1046,
      name: 'Mariam Shah',
      cnic: '35202-3456789-3',
      email: 'mariam@example.com',
      coupon: 'DM-1046',
      worth: 6200,
      invoices: ['INV-2078'],
      agentId: '00000000-0000-4000-8000-000000000001',
      hour24: 16,
      minute: 36,
    },
    {
      refNum: 1045,
      name: 'Usman Ahmed',
      cnic: '35202-4567890-4',
      email: 'usman@example.com',
      coupon: 'DM-1045',
      worth: 22000,
      invoices: ['INV-2076', 'INV-2077'],
      agentId: '00000000-0000-4000-8000-000000000002',
      hour24: 16,
      minute: 5,
    },
    {
      refNum: 1044,
      name: 'Noor Fatima',
      cnic: '35202-5678901-5',
      email: 'noor@example.com',
      coupon: 'DM-1044',
      worth: 9800,
      invoices: ['INV-2075'],
      agentId: '00000000-0000-4000-8000-000000000004',
      hour24: 15,
      minute: 40,
    },
    {
      refNum: 1043,
      name: 'Farhan Siddiqui',
      cnic: '35202-6789012-6',
      email: 'farhan@example.com',
      coupon: 'DM-1043',
      worth: 14250,
      invoices: ['INV-2074'],
      agentId: '00000000-0000-4000-8000-000000000001',
      hour24: 15,
      minute: 22,
    },
    {
      refNum: 1042,
      name: 'Zoya Tariq',
      cnic: '35202-7890123-7',
      email: 'zoya@example.com',
      coupon: 'DM-1042',
      worth: 19600,
      invoices: ['INV-2072', 'INV-2073'],
      agentId: '00000000-0000-4000-8000-000000000002',
      hour24: 15,
      minute: 10,
    },
    {
      refNum: 1041,
      name: 'Salman Raza',
      cnic: '35202-8901234-8',
      email: 'salman@example.com',
      coupon: 'DM-1041',
      worth: 11300,
      invoices: ['INV-2071'],
      agentId: '00000000-0000-4000-8000-000000000003',
      hour24: 14,
      minute: 48,
    },
    {
      refNum: 1040,
      name: 'Khadija Nawaz',
      cnic: '35202-9012345-9',
      email: 'khadija@example.com',
      coupon: 'DM-1040',
      worth: 7400,
      invoices: ['INV-2070'],
      agentId: '00000000-0000-4000-8000-000000000005',
      hour24: 14,
      minute: 18,
    },
    {
      refNum: 1039,
      name: 'Danish Qureshi',
      cnic: '35201-1122334-1',
      email: 'danish@example.com',
      coupon: 'DM-1039',
      worth: 28500,
      invoices: ['INV-2068', 'INV-2069'],
      agentId: '00000000-0000-4000-8000-000000000001',
      hour24: 13,
      minute: 50,
    },
    {
      refNum: 1038,
      name: 'Areeba Kamran',
      cnic: '35201-2233445-2',
      email: 'areeba@example.com',
      coupon: 'DM-1038',
      worth: 12900,
      invoices: ['INV-2067'],
      agentId: '00000000-0000-4000-8000-000000000002',
      hour24: 13,
      minute: 25,
    },
    {
      refNum: 1037,
      name: 'Imran Yousaf',
      cnic: '35201-3344556-3',
      email: 'imran@example.com',
      coupon: 'DM-1037',
      worth: 16800,
      invoices: ['INV-2066'],
      agentId: '00000000-0000-4000-8000-000000000006',
      hour24: 13,
      minute: 5,
    },
    {
      refNum: 1036,
      name: 'Hafsa Nadeem',
      cnic: '35201-4455667-4',
      email: 'hafsa@example.com',
      coupon: 'DM-1036',
      worth: 9200,
      invoices: ['INV-2065'],
      agentId: '00000000-0000-4000-8000-000000000004',
      hour24: 12,
      minute: 42,
    },
    {
      refNum: 1035,
      name: 'Taimoor Hassan',
      cnic: '35201-5566778-5',
      email: 'taimoor@example.com',
      coupon: 'DM-1035',
      worth: 21400,
      invoices: ['INV-2064'],
      agentId: '00000000-0000-4000-8000-000000000003',
      hour24: 11,
      minute: 52,
    },
    {
      refNum: 1034,
      name: 'Sadia Mehmood',
      cnic: '35201-6677889-6',
      email: 'sadia@example.com',
      coupon: 'DM-1034',
      worth: 13500,
      invoices: ['INV-2063'],
      agentId: '00000000-0000-4000-8000-000000000001',
      hour24: 11,
      minute: 18,
    },
    {
      refNum: 1033,
      name: 'Hassan Javed',
      cnic: '35201-7788990-7',
      email: 'hassan@example.com',
      coupon: 'DM-1033',
      worth: 17900,
      invoices: ['INV-2062'],
      agentId: '00000000-0000-4000-8000-000000000007',
      hour24: 10,
      minute: 35,
    },
    {
      refNum: 1032,
      name: 'Maham Sohail',
      cnic: '35201-8899001-8',
      email: 'maham@example.com',
      coupon: 'DM-1032',
      worth: 10600,
      invoices: ['INV-2061'],
      agentId: '00000000-0000-4000-8000-000000000005',
      hour24: 17,
      minute: 28,
    },
    {
      refNum: 1031,
      name: 'Raza Gillani',
      cnic: '35201-9900112-9',
      email: 'raza@example.com',
      coupon: 'DM-1031',
      worth: 24500,
      invoices: ['INV-2059', 'INV-2060'],
      agentId: '00000000-0000-4000-8000-000000000002',
      hour24: 17,
      minute: 39,
    },
  ];

  const registrations: InternalRegistration[] = [];
  const invoiceIndex = new Set<string>();
  const idempotencyIndex = new Map<string, InternalRegistration>();

  for (const item of seedEntries) {
    const agent = staff.get(item.agentId);
    if (!agent) continue;

    const id = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const couponNorm = normalizeCoupon(item.coupon);
    const invs = item.invoices.map((x) => x.toUpperCase());

    const rec: InternalRegistration = {
      id,
      registrationRef: `REG-${item.refNum}`,
      idempotencyKey,
      customerName: item.name,
      cnicEncrypted: encryptCnic(item.cnic),
      cnicHash: hashCnicForLookup(item.cnic),
      cnicMasked: maskCnic(item.cnic),
      email: item.email,
      couponNo: couponNorm,
      couponNormalized: couponNorm,
      shoppingWorthPkr: item.worth,
      invoices: invs,
      consentConfirmed: true,
      status: 'submitted',
      submittedById: agent.id,
      submittedByCode: agent.staffCode,
      submittedByName: agent.fullName,
      submittedAt: buildTodayKarachiIso(item.hour24, item.minute),
    };

    registrations.push(rec);
    for (const inv of invs) {
      invoiceIndex.add(inv);
    }
    idempotencyIndex.set(idempotencyKey, rec);
  }

  registrations.sort(
    (a, b) =>
      new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  );

  return {
    staff,
    registrations,
    invoiceIndex,
    idempotencyIndex,
    auditLogs: [],
    refCounter: 1049,
  };
}

const globalStore = globalThis as unknown as {
  __dolmenDemoState?: DemoState;
};

function getState(): DemoState {
  if (!globalStore.__dolmenDemoState) {
    globalStore.__dolmenDemoState = createSeededDemoState();
  }
  return globalStore.__dolmenDemoState;
}

export function resetDemoStoreForTests(): void {
  globalStore.__dolmenDemoState = createSeededDemoState();
}

function toPublicStaff(s: InternalStaff): StaffProfile {
  return {
    id: s.id,
    staffCode: s.staffCode,
    fullName: s.fullName,
    email: s.email,
    role: s.role,
    isActive: s.isActive,
    locationName: s.locationName,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function toPublicRegistration(r: InternalRegistration): RegistrationRecord {
  return {
    id: r.id,
    registrationRef: r.registrationRef,
    customerName: r.customerName,
    cnicMasked: r.cnicMasked,
    email: r.email,
    couponNo: r.couponNo,
    couponNormalized: r.couponNormalized,
    shoppingWorthPkr: r.shoppingWorthPkr,
    invoices: [...r.invoices],
    consentConfirmed: r.consentConfirmed,
    status: r.status,
    submittedById: r.submittedById,
    submittedByCode: r.submittedByCode,
    submittedByName: r.submittedByName,
    submittedAt: r.submittedAt,
  };
}

function appendAudit(
  actor: StaffProfile | null,
  action: string,
  targetType: string,
  targetId: string | null,
  metadata: Record<string, unknown> = {}
) {
  const state = getState();
  state.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor?.id ?? null,
    actorRole: actor?.role ?? null,
    action,
    targetType,
    targetId,
    metadata,
    createdAt: new Date().toISOString(),
  });
}

export const demoStore = {
  authenticate(email: string, password: string): StaffProfile | null {
    const state = getState();
    const normalizedEmail = email.trim().toLowerCase();
    const pwHash = hashDemoPassword(password);

    for (const staff of state.staff.values()) {
      if (staff.email === normalizedEmail && staff.passwordHash === pwHash) {
        if (!staff.isActive) {
          throw new RepositoryError(
            'STAFF_INACTIVE',
            'Your staff account has been deactivated. Contact your administrator.',
            403
          );
        }
        return toPublicStaff(staff);
      }
    }
    return null;
  },

  getStaffById(id: string): StaffProfile | null {
    const staff = getState().staff.get(id);
    return staff ? toPublicStaff(staff) : null;
  },

  listStaff(): StaffProfile[] {
    return Array.from(getState().staff.values())
      .map(toPublicStaff)
      .sort((a, b) => a.staffCode.localeCompare(b.staffCode));
  },

  createStaff(actor: StaffProfile, params: CreateStaffParams): StaffProfile {
    const state = getState();
    const normalizedEmail = params.email.trim().toLowerCase();
    const normalizedCode = params.staffCode.trim().toUpperCase();

    for (const existing of state.staff.values()) {
      if (existing.email === normalizedEmail) {
        throw new RepositoryError(
          'DUPLICATE_STAFF_EMAIL',
          'A staff account with this email already exists.',
          409
        );
      }
      if (existing.staffCode === normalizedCode) {
        throw new RepositoryError(
          'DUPLICATE_STAFF_CODE',
          `Staff ID ${normalizedCode} is already assigned.`,
          409
        );
      }
    }

    const now = new Date().toISOString();
    const newStaff: InternalStaff = {
      id: crypto.randomUUID(),
      staffCode: normalizedCode,
      fullName: params.fullName.trim(),
      email: normalizedEmail,
      role: params.role,
      isActive: true,
      locationName: 'Dolmen Mall Lahore',
      createdAt: now,
      updatedAt: now,
      passwordHash: hashDemoPassword(params.password),
    };

    state.staff.set(newStaff.id, newStaff);
    appendAudit(actor, 'staff_created', 'staff_profile', newStaff.staffCode, {
      role: newStaff.role,
      email: newStaff.email,
    });

    return toPublicStaff(newStaff);
  },

  setStaffActive(
    actor: StaffProfile,
    staffId: string,
    isActive: boolean
  ): StaffProfile {
    const state = getState();
    const target = state.staff.get(staffId);
    if (!target) {
      throw new RepositoryError('NOT_FOUND', 'Staff account not found.', 404);
    }
    if (target.id === actor.id && !isActive) {
      throw new RepositoryError(
        'CANNOT_DEACTIVATE_SELF',
        'You cannot deactivate your own active admin account.',
        400
      );
    }

    target.isActive = isActive;
    target.updatedAt = new Date().toISOString();
    appendAudit(
      actor,
      isActive ? 'staff_activated' : 'staff_deactivated',
      'staff_profile',
      target.staffCode,
      { isActive }
    );

    return toPublicStaff(target);
  },

  resetStaffPassword(
    actor: StaffProfile,
    staffId: string,
    newPassword?: string
  ): { mode: 'password_updated' | 'reset_link_queued'; email: string } {
    const state = getState();
    const target = state.staff.get(staffId);
    if (!target) {
      throw new RepositoryError('NOT_FOUND', 'Staff account not found.', 404);
    }

    if (newPassword) {
      target.passwordHash = hashDemoPassword(newPassword);
      target.updatedAt = new Date().toISOString();
      appendAudit(
        actor,
        'staff_password_reset_temp',
        'staff_profile',
        target.staffCode,
        { email: target.email }
      );
      return { mode: 'password_updated', email: target.email };
    }

    appendAudit(
      actor,
      'staff_password_reset_requested',
      'staff_profile',
      target.staffCode,
      { email: target.email }
    );
    return { mode: 'reset_link_queued', email: target.email };
  },

  createRegistration(
    actor: StaffProfile,
    params: CreateRegistrationParams
  ): CreateRegistrationResult {
    const state = getState();

    // Check active staff status dynamically
    const currentStaff = state.staff.get(actor.id);
    if (!currentStaff || !currentStaff.isActive) {
      throw new RepositoryError(
        'STAFF_INACTIVE',
        'Your staff account is inactive and cannot submit registrations.',
        403
      );
    }

    // Idempotent replay check
    const existingByIdem = state.idempotencyIndex.get(params.idempotencyKey);
    if (existingByIdem) {
      if (existingByIdem.submittedById !== actor.id) {
        throw new RepositoryError(
          'IDEMPOTENCY_CONFLICT',
          'Submission key conflict detected. Start a new registration.',
          409
        );
      }
      return {
        record: toPublicRegistration(existingByIdem),
        wasDuplicateIdempotency: true,
      };
    }

    const couponNorm = normalizeCoupon(params.couponNo);
    const invoicesNorm = parseAndNormalizeInvoices(params.invoicesInput);

    const dupInvoice = invoicesNorm.find((inv) => state.invoiceIndex.has(inv));
    if (dupInvoice) {
      throw new RepositoryError(
        'DUPLICATE_INVOICE',
        `Invoice "${dupInvoice}" has already been recorded in an existing registration.`,
        409
      );
    }

    const regRef = `REG-${state.refCounter}`;
    state.refCounter += 1;

    const record: InternalRegistration = {
      id: crypto.randomUUID(),
      registrationRef: regRef,
      idempotencyKey: params.idempotencyKey,
      customerName: params.customerName.trim(),
      cnicEncrypted: encryptCnic(params.cnic),
      cnicHash: hashCnicForLookup(params.cnic),
      cnicMasked: maskCnic(params.cnic),
      email: params.email.trim().toLowerCase(),
      couponNo: couponNorm,
      couponNormalized: couponNorm,
      shoppingWorthPkr: Number(params.shoppingWorthPkr.toFixed(2)),
      invoices: invoicesNorm,
      consentConfirmed: true,
      status: 'submitted',
      submittedById: currentStaff.id,
      submittedByCode: currentStaff.staffCode,
      submittedByName: currentStaff.fullName,
      submittedAt: new Date().toISOString(),
    };

    state.registrations.unshift(record);
    for (const inv of invoicesNorm) {
      state.invoiceIndex.add(inv);
    }
    state.idempotencyIndex.set(params.idempotencyKey, record);

    appendAudit(
      actor,
      'registration_created',
      'customer_registration',
      record.registrationRef,
      {
        coupon: couponNorm,
        invoiceCount: invoicesNorm.length,
        shoppingWorthPkr: record.shoppingWorthPkr,
      }
    );

    return {
      record: toPublicRegistration(record),
      wasDuplicateIdempotency: false,
    };
  },

  listRegistrations(
    actor: StaffProfile,
    filter: ListRegistrationsFilter = {}
  ): RegistrationRecord[] {
    const state = getState();
    const q = (filter.query ?? '').trim().toLowerCase();

    return state.registrations
      .filter((r) => {
        // Strict role isolation: BA can ONLY read their own submissions
        if (actor.role === 'ba' && r.submittedById !== actor.id) {
          return false;
        }
        if (
          actor.role === 'admin' &&
          filter.agentCode &&
          r.submittedByCode !== filter.agentCode
        ) {
          return false;
        }
        const dateKey = getKarachiDateKey(r.submittedAt);
        if (filter.dateFrom && dateKey < filter.dateFrom) return false;
        if (filter.dateTo && dateKey > filter.dateTo) return false;

        if (q) {
          const hay = [
            r.customerName,
            r.registrationRef,
            r.couponNo,
            r.invoices.join(' '),
            r.submittedByCode,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .map(toPublicRegistration);
  },

  getRegistrationById(
    actor: StaffProfile,
    registrationId: string
  ): RegistrationRecord | null {
    const found = getState().registrations.find((r) => r.id === registrationId);
    if (!found) return null;
    if (actor.role === 'ba' && found.submittedById !== actor.id) {
      return null;
    }
    return toPublicRegistration(found);
  },

  revealCnicForAdmin(
    actor: StaffProfile,
    registrationId: string
  ): { cnic: string; registrationRef: string } {
    if (actor.role !== 'admin') {
      throw new RepositoryError(
        'FORBIDDEN',
        'Only administrators may reveal encrypted CNIC values.',
        403
      );
    }
    const found = getState().registrations.find((r) => r.id === registrationId);
    if (!found) {
      throw new RepositoryError('NOT_FOUND', 'Registration not found.', 404);
    }
    const plaintext = decryptCnic(found.cnicEncrypted);
    appendAudit(
      actor,
      'cnic_revealed',
      'customer_registration',
      found.registrationRef,
      { registrationId: found.id }
    );
    return { cnic: plaintext, registrationRef: found.registrationRef };
  },

  exportRegistrationsForAdminCsv(
    actor: StaffProfile,
    filter: ListRegistrationsFilter = {}
  ): AdminCsvExportRecord[] {
    if (actor.role !== 'admin' || !actor.isActive) {
      throw new RepositoryError(
        'FORBIDDEN',
        'Only active administrators may export customer CSV reports.',
        403
      );
    }
    const state = getState();
    const q = (filter.query ?? '').trim().toLowerCase();

    const matched = state.registrations.filter((r) => {
      if (filter.agentCode && r.submittedByCode !== filter.agentCode) {
        return false;
      }
      const dateKey = getKarachiDateKey(r.submittedAt);
      if (filter.dateFrom && dateKey < filter.dateFrom) return false;
      if (filter.dateTo && dateKey > filter.dateTo) return false;
      if (q) {
        const hay = [
          r.customerName,
          r.registrationRef,
          r.couponNo,
          r.invoices.join(' '),
          r.submittedByCode,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const exportRecords: AdminCsvExportRecord[] = matched.map((r) => ({
      ...toPublicRegistration(r),
      cnicPlaintext: decryptCnic(r.cnicEncrypted),
    }));

    appendAudit(actor, 'csv_exported', 'customer_registration', null, {
      rowCount: exportRecords.length,
      agentCode: filter.agentCode ?? 'ALL',
      dateFrom: filter.dateFrom ?? null,
      dateTo: filter.dateTo ?? null,
      hasSearchQuery: Boolean(filter.query?.trim()),
      includesUnmaskedCnic: true,
    });

    return exportRecords;
  },

  getBaDashboard(actor: StaffProfile): BaDashboardMetrics {
    const todayKey = getKarachiDateKey(new Date());
    const ownAll = this.listRegistrations(actor);
    const ownToday = ownAll.filter(
      (r) => getKarachiDateKey(r.submittedAt) === todayKey
    );

    const todayShoppingWorthPkr = ownToday.reduce(
      (sum, r) => sum + r.shoppingWorthPkr,
      0
    );

    return {
      todayDateLabel: formatKarachiWeekdayDate(new Date()),
      todayShoppingWorthPkr: Number(todayShoppingWorthPkr.toFixed(2)),
      todayRegistrationsCount: ownToday.length,
      todayCouponsCount: ownToday.length,
      recentRegistrations: ownAll.slice(0, 5),
    };
  },

  getAdminDashboard(reportDate?: string): AdminDashboardMetrics {
    const state = getState();
    const targetDate = reportDate || getKarachiDateKey(new Date());
    const currentKarachiDate = getKarachiDateKey(new Date());
    const currentKarachiHour = getKarachiHour24(new Date());

    const allRegs = state.registrations.map(toPublicRegistration);
    const dayRegs = allRegs.filter(
      (r) => getKarachiDateKey(r.submittedAt) === targetDate
    );

    const totalShoppingWorthTodayPkr = Number(
      dayRegs.reduce((sum, r) => sum + r.shoppingWorthPkr, 0).toFixed(2)
    );
    const totalShoppingWorthAllPkr = Number(
      allRegs.reduce((sum, r) => sum + r.shoppingWorthPkr, 0).toFixed(2)
    );

    // Hourly activity across retail hours 10 AM – 9 PM (or dynamically expanded if outside)
    const hours = [10, 11, 12, 13, 14, 15, 16, 17];
    for (const reg of dayRegs) {
      const h = getKarachiHour24(reg.submittedAt);
      if (h > 17 && h <= 23 && !hours.includes(h)) {
        hours.push(h);
      }
    }
    hours.sort((a, b) => a - b);

    const countsByHour = new Map<number, { count: number; worth: number }>();
    for (const h of hours) {
      countsByHour.set(h, { count: 0, worth: 0 });
    }
    for (const reg of dayRegs) {
      const h = getKarachiHour24(reg.submittedAt);
      const bucket = countsByHour.get(h) ?? { count: 0, worth: 0 };
      bucket.count += 1;
      bucket.worth = Number((bucket.worth + reg.shoppingWorthPkr).toFixed(2));
      countsByHour.set(h, bucket);
    }

    let maxCount = 0;
    for (const b of countsByHour.values()) {
      if (b.count > maxCount) maxCount = b.count;
    }

    const hourlyActivity: HourlyBucket[] = hours.map((h) => {
      const b = countsByHour.get(h) ?? { count: 0, worth: 0 };
      return {
        hour24: h,
        label: formatHourLabel(h),
        count: b.count,
        shoppingWorthPkr: b.worth,
        isPeak: maxCount > 0 && b.count === maxCount,
        isCurrentHour:
          targetDate === currentKarachiDate && h === currentKarachiHour,
      };
    });

    const baStaff = Array.from(state.staff.values())
      .filter((s) => s.role === 'ba')
      .map(toPublicStaff);

    const teamPerformance: BaPerformanceSummary[] = baStaff
      .map((s) => {
        const todayForBa = dayRegs.filter((r) => r.submittedById === s.id);
        const allForBa = allRegs.filter((r) => r.submittedById === s.id);
        return {
          staffId: s.id,
          staffCode: s.staffCode,
          fullName: s.fullName,
          email: s.email,
          role: s.role,
          isActive: s.isActive,
          registrationsToday: todayForBa.length,
          registrationsTotal: allForBa.length,
          shoppingWorthTodayPkr: Number(
            todayForBa.reduce((a, r) => a + r.shoppingWorthPkr, 0).toFixed(2)
          ),
          shoppingWorthTotalPkr: Number(
            allForBa.reduce((a, r) => a + r.shoppingWorthPkr, 0).toFixed(2)
          ),
        };
      })
      .sort(
        (a, b) =>
          b.registrationsToday - a.registrationsToday ||
          a.staffCode.localeCompare(b.staffCode)
      );

    const parsedReportDate = new Date(`${targetDate}T12:00:00+05:00`);

    return {
      reportDate: targetDate,
      reportDateLabel: formatKarachiShortDate(parsedReportDate),
      totalRegistrationsToday: dayRegs.length,
      totalRegistrationsAll: allRegs.length,
      totalShoppingWorthTodayPkr,
      totalShoppingWorthAllPkr,
      totalCouponsToday: dayRegs.length,
      activeBaCount: baStaff.filter((s) => s.isActive).length,
      totalBaCount: baStaff.length,
      hourlyActivity,
      teamPerformance,
      latestRegistrations: allRegs.slice(0, 5),
    };
  },

  listAuditLogs(): AuditLogEntry[] {
    return [...getState().auditLogs];
  },
};
