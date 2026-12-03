import 'server-only';
import { isDemoModeEnabled } from '@/config/brand';
import { demoStore } from '@/lib/data/demo-store';
import { supabaseStore } from '@/lib/data/supabase-store';
import type { SupabaseAuthOptions } from '@/lib/supabase/server';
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
  RegistrationRecord,
  StaffProfile,
} from '@/types/domain';

export const repository = {
  async getStaffById(
    id: string,
    authOptions?: SupabaseAuthOptions
  ): Promise<StaffProfile | null> {
    if (isDemoModeEnabled()) return demoStore.getStaffById(id);
    return supabaseStore.getStaffById(id, authOptions);
  },

  async listStaff(): Promise<StaffProfile[]> {
    if (isDemoModeEnabled()) return demoStore.listStaff();
    return supabaseStore.listStaff();
  },

  async createStaff(
    actor: StaffProfile,
    params: CreateStaffParams
  ): Promise<StaffProfile> {
    if (isDemoModeEnabled()) return demoStore.createStaff(actor, params);
    return supabaseStore.createStaff(actor, params);
  },

  async setStaffActive(
    actor: StaffProfile,
    staffId: string,
    isActive: boolean
  ): Promise<StaffProfile> {
    if (isDemoModeEnabled()) {
      return demoStore.setStaffActive(actor, staffId, isActive);
    }
    return supabaseStore.setStaffActive(actor, staffId, isActive);
  },

  async resetStaffPassword(
    actor: StaffProfile,
    staffId: string,
    newPassword?: string
  ): Promise<{ mode: 'password_updated' | 'reset_link_queued'; email: string }> {
    if (isDemoModeEnabled()) {
      return demoStore.resetStaffPassword(actor, staffId, newPassword);
    }
    return supabaseStore.resetStaffPassword(actor, staffId, newPassword);
  },

  async createRegistration(
    actor: StaffProfile,
    params: CreateRegistrationParams,
    authOptions?: SupabaseAuthOptions
  ): Promise<CreateRegistrationResult> {
    if (isDemoModeEnabled()) {
      return demoStore.createRegistration(actor, params);
    }
    return supabaseStore.createRegistration(actor, params, authOptions);
  },

  async listRegistrations(
    actor: StaffProfile,
    filter?: ListRegistrationsFilter,
    authOptions?: SupabaseAuthOptions
  ): Promise<RegistrationRecord[]> {
    if (isDemoModeEnabled()) {
      return demoStore.listRegistrations(actor, filter);
    }
    return supabaseStore.listRegistrations(actor, filter, authOptions);
  },

  async getRegistrationById(
    actor: StaffProfile,
    registrationId: string,
    authOptions?: SupabaseAuthOptions
  ): Promise<RegistrationRecord | null> {
    if (isDemoModeEnabled()) {
      return demoStore.getRegistrationById(actor, registrationId);
    }
    return supabaseStore.getRegistrationById(actor, registrationId, authOptions);
  },

  async revealCnicForAdmin(
    actor: StaffProfile,
    registrationId: string
  ): Promise<{ cnic: string; registrationRef: string }> {
    if (isDemoModeEnabled()) {
      return demoStore.revealCnicForAdmin(actor, registrationId);
    }
    return supabaseStore.revealCnicForAdmin(actor, registrationId);
  },

  async exportRegistrationsForAdminCsv(
    actor: StaffProfile,
    filter: ListRegistrationsFilter = {}
  ): Promise<AdminCsvExportRecord[]> {
    if (isDemoModeEnabled()) {
      return demoStore.exportRegistrationsForAdminCsv(actor, filter);
    }
    return supabaseStore.exportRegistrationsForAdminCsv(actor, filter);
  },

  async getBaDashboard(
    actor: StaffProfile,
    authOptions?: SupabaseAuthOptions
  ): Promise<BaDashboardMetrics> {
    if (isDemoModeEnabled()) return demoStore.getBaDashboard(actor);
    return supabaseStore.getBaDashboard(actor, authOptions);
  },

  async getAdminDashboard(
    actor: StaffProfile,
    reportDate?: string
  ): Promise<AdminDashboardMetrics> {
    if (isDemoModeEnabled()) return demoStore.getAdminDashboard(reportDate);
    return supabaseStore.getAdminDashboard(actor, reportDate);
  },
};
