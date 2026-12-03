export type StaffRole = 'ba' | 'admin';

export interface StaffProfile {
  id: string;
  staffCode: string;
  fullName: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  locationName: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationRecord {
  id: string;
  registrationRef: string;
  customerName: string;
  cnicMasked: string;
  email: string;
  couponNo: string;
  couponNormalized: string;
  shoppingWorthPkr: number;
  invoices: string[];
  consentConfirmed: boolean;
  status: 'submitted';
  submittedById: string;
  submittedByCode: string;
  submittedByName: string;
  submittedAt: string;
}

export interface BaDashboardMetrics {
  todayDateLabel: string;
  todayShoppingWorthPkr: number;
  todayRegistrationsCount: number;
  todayCouponsCount: number;
  recentRegistrations: RegistrationRecord[];
}

export interface RegistrationDraft {
  customerName: string;
  cnic: string;
  email: string;
  couponNo: string;
  shoppingWorthPkr: number;
  invoicesInput: string;
  consentConfirmed: boolean;
}
