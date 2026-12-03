import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isDemoModeEnabled } from '@/config/brand';
import { demoStore, RepositoryError } from '@/lib/data/demo-store';
import { repository } from '@/lib/data/repository';
import { signToken, verifyTokenSignature } from '@/lib/security/crypto';
import {
  getAuthenticatedSupabaseUser,
  type SupabaseAuthOptions,
} from '@/lib/supabase/server';
import type { StaffProfile, StaffRole } from '@/types/domain';

export const DEMO_SESSION_COOKIE = 'rd_demo_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

interface DemoTokenPayload {
  sub: string;
  role: StaffRole;
  exp: number;
}

export function createDemoSessionToken(staff: StaffProfile): string {
  const payloadObj: DemoTokenPayload = {
    sub: staff.id,
    role: staff.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString(
    'base64url'
  );
  const sig = signToken(encoded);
  return `${encoded}.${sig}`;
}

export function parseDemoSessionToken(token: string): DemoTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  if (!verifyTokenSignature(encoded, sig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as DemoTokenPayload;
    if (
      !parsed?.sub ||
      (parsed.role !== 'admin' && parsed.role !== 'ba') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setDemoSessionCookie(staff: StaffProfile): Promise<void> {
  const cookieStore = await cookies();
  const token = createDemoSessionToken(staff);
  cookieStore.set(DEMO_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearDemoSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(DEMO_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getCurrentStaff(
  options: SupabaseAuthOptions = {}
): Promise<StaffProfile | null> {
  if (isDemoModeEnabled()) {
    const cookieStore = await cookies();
    const raw = cookieStore.get(DEMO_SESSION_COOKIE)?.value;
    if (!raw) return null;
    const payload = parseDemoSessionToken(raw);
    if (!payload) return null;
    const staff = demoStore.getStaffById(payload.sub);
    if (!staff || !staff.isActive) return null;
    return staff;
  }

  const { user, authMode } = await getAuthenticatedSupabaseUser(options);
  if (!user) return null;

  const bannedUntil = (user as { banned_until?: string | null }).banned_until;
  if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) {
    return null;
  }

  const staff = await repository.getStaffById(user.id, {
    allowBearer: authMode === 'bearer',
  });
  if (!staff || !staff.isActive) return null;
  if (authMode === 'bearer' && staff.role !== 'ba') {
    throw new RepositoryError(
      'FORBIDDEN',
      'Mobile app access is restricted to active Brand Ambassador accounts. Administrators must use the web dashboard.',
      403
    );
  }
  return staff;
}

export async function requireStaffPage(
  allowedRoles?: StaffRole[]
): Promise<StaffProfile> {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect('/login');
  }
  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    redirect(staff.role === 'admin' ? '/admin' : '/ba');
  }
  return staff;
}

export async function requireStaffApi(
  allowedRoles?: StaffRole[],
  options: SupabaseAuthOptions = {}
): Promise<StaffProfile> {
  const staff = await getCurrentStaff(options);
  if (!staff) {
    throw new RepositoryError(
      'UNAUTHORIZED',
      'Authentication required. Please sign in again.',
      401
    );
  }
  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    throw new RepositoryError(
      'FORBIDDEN',
      'You do not have permission to access this resource.',
      403
    );
  }
  return staff;
}
