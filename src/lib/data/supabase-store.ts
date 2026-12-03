import 'server-only';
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
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  createSupabaseServerClient,
  getAuthenticatedSupabaseUser,
  type SupabaseAuthOptions,
} from '@/lib/supabase/server';
import {
  maskCnic,
  normalizeCoupon,
  parseAndNormalizeInvoices,
} from '@/lib/validation/registration';
import { RepositoryError } from '@/lib/data/demo-store';
import type {
  AdminCsvExportRecord,
  CreateRegistrationParams,
  CreateRegistrationResult,
  CreateStaffParams,
  ListRegistrationsFilter,
} from '@/lib/data/types';
import type {
  AdminDashboardMetrics,
  BaDashboardMetrics,
  BaPerformanceSummary,
  HourlyBucket,
  RegistrationRecord,
  StaffProfile,
  StaffRole,
} from '@/types/domain';

interface DbStaffRow {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  role: 'admin' | 'ba';
  is_active: boolean;
  location_name: string;
  created_at: string;
  updated_at: string;
}

interface DbRegistrationRow {
  id: string;
  registration_ref: string;
  customer_name: string;
  cnic_masked: string;
  email: string;
  coupon_no: string;
  coupon_normalized: string;
  shopping_worth_pkr: string | number;
  consent_confirmed: boolean;
  status: 'submitted';
  submitted_by: string;
  submitted_at: string;
  registration_invoices?: Array<{ invoice_no: string }>;
  staff_profiles?: { staff_code: string; full_name: string } | null;
}

interface DbRegistrationWithEncryptedCnicRow extends DbRegistrationRow {
  cnic_encrypted: string;
}

function mapStaffRow(row: DbStaffRow): StaffProfile {
  return {
    id: row.id,
    staffCode: row.staff_code,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    isActive: row.is_active,
    locationName: row.location_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRegistrationRow(row: DbRegistrationRow): RegistrationRecord {
  return {
    id: row.id,
    registrationRef: row.registration_ref,
    customerName: row.customer_name,
    cnicMasked: row.cnic_masked,
    email: row.email,
    couponNo: row.coupon_no,
    couponNormalized: row.coupon_normalized,
    shoppingWorthPkr: Number(row.shopping_worth_pkr),
    invoices: (row.registration_invoices ?? []).map((inv) => inv.invoice_no),
    consentConfirmed: row.consent_confirmed,
    status: row.status,
    submittedById: row.submitted_by,
    submittedByCode: row.staff_profiles?.staff_code ?? 'STAFF',
    submittedByName: row.staff_profiles?.full_name ?? 'Staff Member',
    submittedAt: row.submitted_at,
  };
}

/**
 * Enforces server-side authenticated caller identity before ANY `service_role`
 * database or Auth Admin operation. Because `auth.uid()` is NULL under
 * `service_role`, we never assume database JWT context protects privileged
 * calls: every privileged store method re-verifies the live Supabase Auth
 * session via `getUser()` and asserts it matches `actor.id`, active status,
 * and allowed role.
 */
async function verifyAuthenticatedSessionActor(
  actor: StaffProfile,
  allowedRoles: StaffRole[],
  authOptions: SupabaseAuthOptions = {}
): Promise<string> {
  if (!actor.isActive) {
    throw new RepositoryError(
      'STAFF_INACTIVE',
      'Your staff account is inactive and cannot perform this operation.',
      403
    );
  }

  if (!allowedRoles.includes(actor.role)) {
    throw new RepositoryError(
      'FORBIDDEN',
      'You do not have permission to perform this operation.',
      403
    );
  }

  const { user, authMode } = await getAuthenticatedSupabaseUser(authOptions);

  if (!user) {
    throw new RepositoryError(
      'UNAUTHORIZED',
      'Authentication required. Please sign in again.',
      401
    );
  }

  if (authMode === 'bearer' && actor.role !== 'ba') {
    throw new RepositoryError(
      'FORBIDDEN',
      'Mobile app access is restricted to active Brand Ambassador accounts.',
      403
    );
  }

  const bannedUntil = (user as { banned_until?: string | null }).banned_until;
  if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) {
    throw new RepositoryError(
      'UNAUTHORIZED',
      'Your staff account has been deactivated. Please sign in again.',
      401
    );
  }

  if (user.id !== actor.id) {
    throw new RepositoryError(
      'FORBIDDEN',
      'Authenticated session identity does not match the requested staff actor.',
      403
    );
  }

  return user.id;
}

export const supabaseStore = {
  async getStaffById(
    id: string,
    authOptions: SupabaseAuthOptions = {}
  ): Promise<StaffProfile | null> {
    const supabase = await createSupabaseServerClient(authOptions);
    const { data, error } = await supabase
      .from('staff_profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !data) return null;
    return mapStaffRow(data as DbStaffRow);
  },

  async listStaff(): Promise<StaffProfile[]> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('staff_profiles')
      .select('*')
      .order('staff_code', { ascending: true });

    if (error) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Unable to load staff accounts.',
        500
      );
    }

    return (data as DbStaffRow[]).map(mapStaffRow);
  },

  async createStaff(
    actor: StaffProfile,
    params: CreateStaffParams
  ): Promise<StaffProfile> {
    const verifiedActorId = await verifyAuthenticatedSessionActor(actor, [
      'admin',
    ]);
    const adminClient = createSupabaseAdminClient();
    const normalizedEmail = params.email.trim().toLowerCase();
    const normalizedCode = params.staffCode.trim().toUpperCase();

    const { data: existingCode } = await adminClient
      .from('staff_profiles')
      .select('id')
      .eq('staff_code', normalizedCode)
      .maybeSingle();

    if (existingCode) {
      throw new RepositoryError(
        'DUPLICATE_STAFF_CODE',
        `Staff ID ${normalizedCode} is already assigned.`,
        409
      );
    }

    const { data: createdAuth, error: authError } =
      await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: params.password,
        email_confirm: true,
        app_metadata: { role: params.role },
        user_metadata: {
          full_name: params.fullName.trim(),
          staff_code: normalizedCode,
        },
      });

    if (authError || !createdAuth.user) {
      const isDup =
        authError?.message.toLowerCase().includes('already') ||
        authError?.status === 422;
      throw new RepositoryError(
        isDup ? 'DUPLICATE_STAFF_EMAIL' : 'DATABASE_ERROR',
        isDup
          ? 'A staff account with this email already exists.'
          : 'Failed to provision authentication account.',
        isDup ? 409 : 500
      );
    }

    const { data: profile, error: profileError } = await adminClient
      .from('staff_profiles')
      .insert({
        id: createdAuth.user.id,
        staff_code: normalizedCode,
        full_name: params.fullName.trim(),
        email: normalizedEmail,
        role: params.role,
        is_active: true,
        location_name:
          process.env.NEXT_PUBLIC_LOCATION_NAME?.trim() || 'Dolmen Mall Lahore',
      })
      .select('*')
      .single();

    if (profileError || !profile) {
      // Roll back auth user to prevent orphaned auth identity
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Failed to create staff profile.',
        500
      );
    }

    await adminClient.from('audit_logs').insert({
      actor_id: verifiedActorId,
      actor_role: actor.role,
      action: 'staff_created',
      target_type: 'staff_profile',
      target_id: normalizedCode,
      metadata: { role: params.role, email: normalizedEmail },
    });

    return mapStaffRow(profile as DbStaffRow);
  },

  async setStaffActive(
    actor: StaffProfile,
    staffId: string,
    isActive: boolean
  ): Promise<StaffProfile> {
    const verifiedActorId = await verifyAuthenticatedSessionActor(actor, [
      'admin',
    ]);
    if (staffId === verifiedActorId && !isActive) {
      throw new RepositoryError(
        'CANNOT_DEACTIVATE_SELF',
        'You cannot deactivate your own active admin account.',
        400
      );
    }

    const adminClient = createSupabaseAdminClient();
    const { data, error } = await adminClient
      .from('staff_profiles')
      .update({ is_active: isActive })
      .eq('id', staffId)
      .select('*')
      .single();

    if (error || !data) {
      throw new RepositoryError('NOT_FOUND', 'Staff account not found.', 404);
    }

    // Ban / unban auth user so deactivated accounts cannot refresh JWTs
    // (Note: DB trigger trg_staff_profiles_revoke_sessions also immediately
    // deletes active auth.sessions rows when is_active becomes false.)
    await adminClient.auth.admin.updateUserById(staffId, {
      ban_duration: isActive ? 'none' : '876000h',
    });

    const mapped = mapStaffRow(data as DbStaffRow);
    await adminClient.from('audit_logs').insert({
      actor_id: verifiedActorId,
      actor_role: actor.role,
      action: isActive ? 'staff_activated' : 'staff_deactivated',
      target_type: 'staff_profile',
      target_id: mapped.staffCode,
      metadata: { isActive },
    });

    return mapped;
  },

  async resetStaffPassword(
    actor: StaffProfile,
    staffId: string,
    newPassword?: string
  ): Promise<{ mode: 'password_updated' | 'reset_link_queued'; email: string }> {
    const verifiedActorId = await verifyAuthenticatedSessionActor(actor, [
      'admin',
    ]);
    const adminClient = createSupabaseAdminClient();
    const { data: staffRow, error: staffError } = await adminClient
      .from('staff_profiles')
      .select('staff_code, email')
      .eq('id', staffId)
      .single();

    if (staffError || !staffRow) {
      throw new RepositoryError('NOT_FOUND', 'Staff account not found.', 404);
    }

    if (newPassword) {
      const { error } = await adminClient.auth.admin.updateUserById(staffId, {
        password: newPassword,
      });
      if (error) {
        throw new RepositoryError(
          'DATABASE_ERROR',
          'Failed to update staff password.',
          500
        );
      }

      // Immediately revoke any existing sessions for this staff account
      await adminClient.rpc('revoke_staff_sessions', {
        p_staff_id: staffId,
      });

      await adminClient.from('audit_logs').insert({
        actor_id: verifiedActorId,
        actor_role: actor.role,
        action: 'staff_password_reset_temp',
        target_type: 'staff_profile',
        target_id: staffRow.staff_code,
        metadata: { email: staffRow.email },
      });

      return { mode: 'password_updated', email: staffRow.email };
    }

    const { error } = await adminClient.auth.resetPasswordForEmail(
      staffRow.email,
      {
        redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/login`,
      }
    );
    if (error) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Failed to dispatch password reset email.',
        500
      );
    }

    await adminClient.from('audit_logs').insert({
      actor_id: verifiedActorId,
      actor_role: actor.role,
      action: 'staff_password_reset_requested',
      target_type: 'staff_profile',
      target_id: staffRow.staff_code,
      metadata: { email: staffRow.email },
    });

    return { mode: 'reset_link_queued', email: staffRow.email };
  },

  async createRegistration(
    actor: StaffProfile,
    params: CreateRegistrationParams,
    authOptions: SupabaseAuthOptions = {}
  ): Promise<CreateRegistrationResult> {
    // Server-side identity verification is mandatory before invoking the
    // service_role RPC because auth.uid() is NULL under service_role.
    const verifiedActorId = await verifyAuthenticatedSessionActor(
      actor,
      ['ba', 'admin'],
      authOptions
    );
    const adminClient = createSupabaseAdminClient();
    const couponNorm = normalizeCoupon(params.couponNo);
    const invoicesNorm = parseAndNormalizeInvoices(params.invoicesInput);

    const { data, error } = await adminClient.rpc(
      'create_customer_registration',
      {
        p_idempotency_key: params.idempotencyKey,
        p_customer_name: params.customerName.trim(),
        p_cnic_encrypted: encryptCnic(params.cnic),
        p_cnic_hash: hashCnicForLookup(params.cnic),
        p_cnic_masked: maskCnic(params.cnic),
        p_email: params.email.trim().toLowerCase(),
        p_coupon_no: couponNorm,
        p_shopping_worth_pkr: Number(params.shoppingWorthPkr.toFixed(2)),
        p_invoices: invoicesNorm,
        p_consent_confirmed: params.consentConfirmed,
        p_submitted_by: verifiedActorId,
      }
    );

    if (error) {
      const msg = error.message || '';
      if (
        error.code === '23505' ||
        msg.includes('invoice_normalized') ||
        msg.includes('DUPLICATE_INVOICE')
      ) {
        throw new RepositoryError(
          'DUPLICATE_INVOICE',
          'One or more invoice numbers have already been recorded in an existing registration.',
          409
        );
      }
      if (
        msg.includes('STAFF_INACTIVE') ||
        msg.includes('STAFF_AUTH_BANNED')
      ) {
        throw new RepositoryError(
          'STAFF_INACTIVE',
          'Your staff account is inactive and cannot submit registrations.',
          403
        );
      }
      if (msg.includes('STAFF_SESSION_INACTIVE')) {
        throw new RepositoryError(
          'UNAUTHORIZED',
          'Your session is no longer active. Please sign in again.',
          401
        );
      }
      if (
        msg.includes('STAFF_ROLE_NOT_AUTHORIZED') ||
        msg.includes('CALLER_IMPERSONATION_DENIED') ||
        msg.includes('STAFF_IDENTITY_REQUIRED')
      ) {
        throw new RepositoryError(
          'FORBIDDEN',
          'You are not authorized to submit this registration.',
          403
        );
      }
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Could not save the registration. Please check your connection and try again.',
        500
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.id) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Registration confirmation was not returned by the database.',
        500
      );
    }

    const fetched = await this.getRegistrationById(
      actor,
      row.id as string,
      authOptions
    );
    if (!fetched) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Saved registration could not be reloaded.',
        500
      );
    }

    return {
      record: fetched,
      wasDuplicateIdempotency: Boolean(row.was_duplicate_idempotency),
    };
  },

  async listRegistrations(
    actor: StaffProfile,
    filter: ListRegistrationsFilter = {},
    authOptions: SupabaseAuthOptions = {}
  ): Promise<RegistrationRecord[]> {
    const supabase = await createSupabaseServerClient(authOptions);

    let query = supabase
      .from('customer_registrations')
      .select(
        `
        id,
        registration_ref,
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
        registration_invoices ( invoice_no ),
        staff_profiles ( staff_code, full_name )
      `
      )
      .order('submitted_at', { ascending: false });

    // Belt-and-suspenders alongside PostgreSQL RLS
    if (actor.role === 'ba') {
      query = query.eq('submitted_by', actor.id);
    }

    if (filter.dateFrom) {
      query = query.gte('submitted_at', `${filter.dateFrom}T00:00:00+05:00`);
    }
    if (filter.dateTo) {
      query = query.lte('submitted_at', `${filter.dateTo}T23:59:59.999+05:00`);
    }

    const { data, error } = await query;
    if (error) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Unable to fetch registrations.',
        500
      );
    }

    const records = (data as unknown as DbRegistrationRow[]).map(
      mapRegistrationRow
    );
    const q = (filter.query ?? '').trim().toLowerCase();

    return records.filter((r) => {
      if (
        actor.role === 'admin' &&
        filter.agentCode &&
        r.submittedByCode !== filter.agentCode
      ) {
        return false;
      }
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
  },

  async getRegistrationById(
    actor: StaffProfile,
    registrationId: string,
    authOptions: SupabaseAuthOptions = {}
  ): Promise<RegistrationRecord | null> {
    const supabase = await createSupabaseServerClient(authOptions);
    let query = supabase
      .from('customer_registrations')
      .select(
        `
        id,
        registration_ref,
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
        registration_invoices ( invoice_no ),
        staff_profiles ( staff_code, full_name )
      `
      )
      .eq('id', registrationId);

    if (actor.role === 'ba') {
      query = query.eq('submitted_by', actor.id);
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) return null;
    return mapRegistrationRow(data as unknown as DbRegistrationRow);
  },

  async revealCnicForAdmin(
    actor: StaffProfile,
    registrationId: string
  ): Promise<{ cnic: string; registrationRef: string }> {
    const verifiedActorId = await verifyAuthenticatedSessionActor(actor, [
      'admin',
    ]);
    const adminClient = createSupabaseAdminClient();
    const { data, error } = await adminClient
      .from('customer_registrations')
      .select('id, registration_ref, cnic_encrypted')
      .eq('id', registrationId)
      .maybeSingle();

    if (error || !data) {
      throw new RepositoryError('NOT_FOUND', 'Registration not found.', 404);
    }

    const plaintext = decryptCnic(data.cnic_encrypted as string);
    await adminClient.from('audit_logs').insert({
      actor_id: verifiedActorId,
      actor_role: actor.role,
      action: 'cnic_revealed',
      target_type: 'customer_registration',
      target_id: data.registration_ref,
      metadata: { registrationId: data.id },
    });

    return {
      cnic: plaintext,
      registrationRef: data.registration_ref as string,
    };
  },

  async exportRegistrationsForAdminCsv(
    actor: StaffProfile,
    filter: ListRegistrationsFilter = {}
  ): Promise<AdminCsvExportRecord[]> {
    const verifiedActorId = await verifyAuthenticatedSessionActor(actor, [
      'admin',
    ]);
    const adminClient = createSupabaseAdminClient();

    let query = adminClient
      .from('customer_registrations')
      .select(
        `
        id,
        registration_ref,
        customer_name,
        cnic_encrypted,
        cnic_masked,
        email,
        coupon_no,
        coupon_normalized,
        shopping_worth_pkr,
        consent_confirmed,
        status,
        submitted_by,
        submitted_at,
        registration_invoices ( invoice_no ),
        staff_profiles ( staff_code, full_name )
      `
      )
      .order('submitted_at', { ascending: false });

    if (filter.dateFrom) {
      query = query.gte('submitted_at', `${filter.dateFrom}T00:00:00+05:00`);
    }
    if (filter.dateTo) {
      query = query.lte('submitted_at', `${filter.dateTo}T23:59:59.999+05:00`);
    }

    const { data, error } = await query;
    if (error) {
      throw new RepositoryError(
        'DATABASE_ERROR',
        'Unable to prepare CSV export.',
        500
      );
    }

    const q = (filter.query ?? '').trim().toLowerCase();
    const matchedRows = (
      data as unknown as DbRegistrationWithEncryptedCnicRow[]
    )
      .map((row) => ({
        mapped: mapRegistrationRow(row),
        cnicEncrypted: row.cnic_encrypted,
      }))
      .filter(({ mapped: r }) => {
        if (filter.agentCode && r.submittedByCode !== filter.agentCode) {
          return false;
        }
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

    // Decrypt CNIC values strictly in server memory for authorized Admin CSV download
    const exportRecords: AdminCsvExportRecord[] = matchedRows.map(
      ({ mapped, cnicEncrypted }) => ({
        ...mapped,
        cnicPlaintext: decryptCnic(cnicEncrypted),
      })
    );

    // Mandatory audit log entry (NEVER stores plaintext CNIC values)
    await adminClient.from('audit_logs').insert({
      actor_id: verifiedActorId,
      actor_role: actor.role,
      action: 'csv_exported',
      target_type: 'customer_registration',
      target_id: null,
      metadata: {
        rowCount: exportRecords.length,
        agentCode: filter.agentCode ?? 'ALL',
        dateFrom: filter.dateFrom ?? null,
        dateTo: filter.dateTo ?? null,
        hasSearchQuery: Boolean(filter.query?.trim()),
        includesUnmaskedCnic: true,
      },
    });

    return exportRecords;
  },

  async getBaDashboard(
    actor: StaffProfile,
    authOptions: SupabaseAuthOptions = {}
  ): Promise<BaDashboardMetrics> {
    const todayKey = getKarachiDateKey(new Date());
    const ownAll = await this.listRegistrations(actor, {}, authOptions);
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

  async getAdminDashboard(
    actor: StaffProfile,
    reportDate?: string
  ): Promise<AdminDashboardMetrics> {
    const targetDate = reportDate || getKarachiDateKey(new Date());
    const currentKarachiDate = getKarachiDateKey(new Date());
    const currentKarachiHour = getKarachiHour24(new Date());

    const [allRegs, allStaff] = await Promise.all([
      this.listRegistrations(actor),
      this.listStaff(),
    ]);

    const dayRegs = allRegs.filter(
      (r) => getKarachiDateKey(r.submittedAt) === targetDate
    );

    const totalShoppingWorthTodayPkr = Number(
      dayRegs.reduce((sum, r) => sum + r.shoppingWorthPkr, 0).toFixed(2)
    );
    const totalShoppingWorthAllPkr = Number(
      allRegs.reduce((sum, r) => sum + r.shoppingWorthPkr, 0).toFixed(2)
    );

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

    const baStaff = allStaff.filter((s) => s.role === 'ba');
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
};
