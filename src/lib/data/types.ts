import type { RegistrationRecord } from '@/types/domain';

export type RepositoryErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'STAFF_INACTIVE'
  | 'DUPLICATE_INVOICE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'DUPLICATE_STAFF_EMAIL'
  | 'DUPLICATE_STAFF_CODE'
  | 'CANNOT_DEACTIVATE_SELF'
  | 'DATABASE_ERROR'
  | 'VALIDATION_ERROR';

export interface CreateRegistrationParams {
  idempotencyKey: string;
  customerName: string;
  cnic: string;
  email: string;
  couponNo: string;
  shoppingWorthPkr: number;
  invoicesInput: string;
  consentConfirmed: boolean;
}

export interface CreateRegistrationResult {
  record: RegistrationRecord;
  wasDuplicateIdempotency: boolean;
}

export interface ListRegistrationsFilter {
  query?: string;
  agentCode?: string;
  dateFrom?: string; // YYYY-MM-DD in Asia/Karachi
  dateTo?: string; // YYYY-MM-DD in Asia/Karachi
}

export interface AdminCsvExportRecord extends RegistrationRecord {
  cnicPlaintext: string;
}

export interface CreateStaffParams {
  fullName: string;
  staffCode: string;
  email: string;
  password: string;
  role: 'ba' | 'admin';
}
