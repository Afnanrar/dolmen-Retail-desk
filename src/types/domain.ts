export type StaffRole = 'admin' | 'ba';

export type RegistrationStatus = 'submitted';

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
  status: RegistrationStatus;
  submittedById: string;
  submittedByCode: string;
  submittedByName: string;
  submittedAt: string; // ISO-8601 UTC timestamp
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface HourlyBucket {
  hour24: number;
  label: string;
  count: number;
  shoppingWorthPkr: number;
  isPeak: boolean;
  isCurrentHour: boolean;
}

export interface BaPerformanceSummary {
  staffId: string;
  staffCode: string;
  fullName: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  registrationsToday: number;
  registrationsTotal: number;
  shoppingWorthTodayPkr: number;
  shoppingWorthTotalPkr: number;
}

export interface AdminDashboardMetrics {
  reportDate: string; // YYYY-MM-DD in Asia/Karachi
  reportDateLabel: string; // e.g. "02 Dec 2026"
  totalRegistrationsToday: number;
  totalRegistrationsAll: number;
  totalShoppingWorthTodayPkr: number;
  totalShoppingWorthAllPkr: number;
  totalCouponsToday: number;
  activeBaCount: number;
  totalBaCount: number;
  hourlyActivity: HourlyBucket[];
  teamPerformance: BaPerformanceSummary[];
  latestRegistrations: RegistrationRecord[];
}

export interface BaDashboardMetrics {
  todayDateLabel: string; // e.g. "Wednesday, 02 Dec"
  todayShoppingWorthPkr: number;
  todayRegistrationsCount: number;
  todayCouponsCount: number;
  recentRegistrations: RegistrationRecord[];
}
