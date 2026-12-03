import { getMobileConfig } from '@/config/env';
import { getSupabaseAuthClient } from '@/lib/supabase';
import type {
  BaDashboardMetrics,
  RegistrationDraft,
  RegistrationRecord,
  StaffProfile,
} from '@/types/domain';

export type ApiErrorKind =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'NETWORK'
  | 'SERVER';

export class MobileApiError extends Error {
  kind: ApiErrorKind;
  status: number;
  code?: string;

  constructor(
    kind: ApiErrorKind,
    message: string,
    status = 0,
    code?: string
  ) {
    super(message);
    this.name = 'MobileApiError';
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

type UnauthorizedHandler = (reason: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setApiUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

const REQUEST_TIMEOUT_MS = 20_000;

async function resolveFreshAccessToken(
  explicitToken?: string
): Promise<string | null> {
  if (explicitToken) return explicitToken;

  const supabase = getSupabaseAuthClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) return null;

  // Proactively refresh if token expires within 90 seconds
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expires_at && session.expires_at - nowSec < 90) {
    const { data: refreshed, error } = await supabase.auth.refreshSession();
    if (error || !refreshed.session?.access_token) {
      return null;
    }
    return refreshed.session.access_token;
  }

  return session.access_token;
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    accessToken?: string;
    suppressUnauthorizedHook?: boolean;
  } = {}
): Promise<T> {
  const { apiBaseUrl } = getMobileConfig();
  const token = await resolveFreshAccessToken(options.accessToken);
  if (!token) {
    if (!options.suppressUnauthorizedHook) {
      unauthorizedHandler?.('Your session has expired. Please sign in again.');
    }
    throw new MobileApiError(
      'UNAUTHORIZED',
      'Your session has expired. Please sign in again.',
      401
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Client-Platform': 'android-native',
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (res.status === 401) {
      const msg =
        typeof data.error === 'string'
          ? data.error
          : 'Your session is no longer active. Please sign in again.';
      if (!options.suppressUnauthorizedHook) {
        unauthorizedHandler?.(msg);
      }
      throw new MobileApiError('UNAUTHORIZED', msg, 401, String(data.code ?? ''));
    }

    if (res.status === 403) {
      throw new MobileApiError(
        'FORBIDDEN',
        typeof data.error === 'string'
          ? data.error
          : 'You do not have permission to access this resource.',
        403,
        typeof data.code === 'string' ? data.code : undefined
      );
    }

    if (res.status === 409) {
      throw new MobileApiError(
        'CONFLICT',
        typeof data.error === 'string'
          ? data.error
          : 'This entry conflicts with an existing record.',
        409,
        typeof data.code === 'string' ? data.code : undefined
      );
    }

    if (res.status === 400) {
      throw new MobileApiError(
        'VALIDATION',
        typeof data.error === 'string'
          ? data.error
          : 'Please check the entered information and try again.',
        400,
        typeof data.code === 'string' ? data.code : undefined
      );
    }

    if (!res.ok) {
      throw new MobileApiError(
        'SERVER',
        typeof data.error === 'string'
          ? data.error
          : 'Server could not complete the request. Please try again.',
        res.status
      );
    }

    return data as T;
  } catch (err) {
    if (err instanceof MobileApiError) {
      throw err;
    }
    throw new MobileApiError(
      'NETWORK',
      'Unable to reach the Retail Desk server. Check your internet connection and tap Retry — no duplicate will be created.',
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

export const mobileApi = {
  async verifySession(accessToken?: string): Promise<StaffProfile> {
    const data = await apiRequest<{ staff: StaffProfile }>('/api/auth/me', {
      accessToken,
      suppressUnauthorizedHook: Boolean(accessToken),
    });
    if (!data.staff) {
      throw new MobileApiError(
        'UNAUTHORIZED',
        'No active Brand Ambassador session found.',
        401
      );
    }
    return data.staff;
  },

  async logoutServer(accessToken?: string): Promise<void> {
    try {
      await apiRequest<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
        accessToken,
        suppressUnauthorizedHook: true,
      });
    } catch {
      // Best-effort server revocation; client still clears SecureStore & local state
    }
  },

  async fetchBaDashboard(): Promise<{
    staff: StaffProfile;
    dashboard: BaDashboardMetrics;
  }> {
    return apiRequest<{ staff: StaffProfile; dashboard: BaDashboardMetrics }>(
      '/api/ba/dashboard'
    );
  },

  async fetchOwnRegistrations(query?: string): Promise<RegistrationRecord[]> {
    const qs = query?.trim()
      ? `?q=${encodeURIComponent(query.trim())}`
      : '';
    const data = await apiRequest<{
      records: RegistrationRecord[];
      count: number;
    }>(`/api/registrations${qs}`);
    return data.records ?? [];
  },

  async submitRegistration(
    idempotencyKey: string,
    draft: RegistrationDraft
  ): Promise<{
    record: RegistrationRecord;
    wasDuplicateIdempotency: boolean;
  }> {
    return apiRequest<{
      record: RegistrationRecord;
      wasDuplicateIdempotency: boolean;
    }>('/api/registrations', {
      method: 'POST',
      body: {
        idempotencyKey,
        customerName: draft.customerName,
        cnic: draft.cnic,
        email: draft.email,
        couponNo: draft.couponNo,
        shoppingWorthPkr: draft.shoppingWorthPkr,
        invoicesInput: draft.invoicesInput,
        consentConfirmed: draft.consentConfirmed,
      },
    });
  },
};
