import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import {
  MobileApiError,
  mobileApi,
  setApiUnauthorizedHandler,
} from '@/lib/api';
import { chunkedSecureStore } from '@/lib/secure-storage';
import { getSupabaseAuthClient } from '@/lib/supabase';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import type { StaffProfile } from '@/types/domain';

export type AuthStatus =
  | 'booting'
  | 'authenticated'
  | 'unauthenticated'
  | 'session_expired';

interface AuthContextValue {
  status: AuthStatus;
  staff: StaffProfile | null;
  expiredReason: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  revalidateSession: () => Promise<boolean>;
  acknowledgeSessionExpired: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { clearAllSensitiveState } = useRegistrationDraft();
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [expiredReason, setExpiredReason] = useState<string | null>(null);
  const statusRef = useRef<AuthStatus>('booting');
  const appStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null | undefined) ?? 'active'
  );

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const purgeLocalAuthAndSensitiveData = useCallback(async () => {
    clearAllSensitiveState();
    setStaff(null);
    try {
      const supabase = getSupabaseAuthClient();
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Ignore if client not initialized
    }
    await chunkedSecureStore.clearAll();
  }, [clearAllSensitiveState]);

  const triggerSessionExpired = useCallback(
    async (reason: string) => {
      if (statusRef.current === 'session_expired') return;
      await purgeLocalAuthAndSensitiveData();
      setExpiredReason(reason);
      setStatus('session_expired');
    },
    [purgeLocalAuthAndSensitiveData]
  );

  // Register global 401 handler so any revoked/deactivated token immediately invalidates the app
  useEffect(() => {
    setApiUnauthorizedHandler((reason) => {
      if (statusRef.current === 'authenticated') {
        void triggerSessionExpired(reason);
      }
    });
    return () => setApiUnauthorizedHandler(null);
  }, [triggerSessionExpired]);

  const revalidateSession = useCallback(async (): Promise<boolean> => {
    try {
      const supabase = getSupabaseAuthClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        if (statusRef.current === 'authenticated') {
          await triggerSessionExpired(
            'Your session has ended. Please sign in again.'
          );
        } else {
          setStaff(null);
          setStatus('unauthenticated');
        }
        return false;
      }

      const verifiedStaff = await mobileApi.verifySession(session.access_token);
      if (verifiedStaff.role !== 'ba' || !verifiedStaff.isActive) {
        await triggerSessionExpired(
          'Your Brand Ambassador access is no longer active. Contact your administrator.'
        );
        return false;
      }

      setStaff(verifiedStaff);
      setExpiredReason(null);
      setStatus('authenticated');
      return true;
    } catch (err) {
      if (err instanceof MobileApiError) {
        if (err.kind === 'UNAUTHORIZED' || err.kind === 'FORBIDDEN') {
          if (statusRef.current === 'authenticated') {
            await triggerSessionExpired(err.message);
          } else {
            await purgeLocalAuthAndSensitiveData();
            setStatus('unauthenticated');
          }
          return false;
        }
        // Network error during foreground resume while already authenticated:
        // keep user session state until online verification runs, do NOT allow offline submits.
        if (err.kind === 'NETWORK' && statusRef.current === 'authenticated') {
          return true;
        }
      }
      if (statusRef.current === 'booting') {
        setStatus('unauthenticated');
      }
      return false;
    }
  }, [purgeLocalAuthAndSensitiveData, triggerSessionExpired]);

  // Cold startup session verification
  useEffect(() => {
    void revalidateSession();
  }, [revalidateSession]);

  // Revalidate live session whenever app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const wasBackground =
        appStateRef.current === 'background' ||
        appStateRef.current === 'inactive';
      appStateRef.current = nextState;
      if (
        wasBackground &&
        nextState === 'active' &&
        statusRef.current === 'authenticated'
      ) {
        void revalidateSession();
      }
    });
    return () => sub.remove();
  }, [revalidateSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const supabase = getSupabaseAuthClient();
      const normalizedEmail = email.trim().toLowerCase();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data.session?.access_token) {
        const isBanned =
          error?.message?.toLowerCase().includes('banned') ||
          error?.message?.toLowerCase().includes('disabled');
        throw new MobileApiError(
          isBanned ? 'FORBIDDEN' : 'UNAUTHORIZED',
          isBanned
            ? 'Your staff account has been deactivated. Contact your administrator.'
            : 'Invalid email or password. Please check your assigned BA credentials.',
          isBanned ? 403 : 401
        );
      }

      try {
        const verifiedStaff = await mobileApi.verifySession(
          data.session.access_token
        );
        if (verifiedStaff.role !== 'ba') {
          await mobileApi.logoutServer(data.session.access_token);
          await purgeLocalAuthAndSensitiveData();
          throw new MobileApiError(
            'FORBIDDEN',
            'This mobile app is restricted to active Brand Ambassador accounts. Administrators must use the web dashboard.',
            403
          );
        }
        if (!verifiedStaff.isActive) {
          await mobileApi.logoutServer(data.session.access_token);
          await purgeLocalAuthAndSensitiveData();
          throw new MobileApiError(
            'FORBIDDEN',
            'Your staff account has been deactivated. Contact your administrator.',
            403
          );
        }

        clearAllSensitiveState();
        setStaff(verifiedStaff);
        setExpiredReason(null);
        setStatus('authenticated');
      } catch (err) {
        await mobileApi.logoutServer(data.session.access_token);
        await purgeLocalAuthAndSensitiveData();
        throw err;
      }
    },
    [clearAllSensitiveState, purgeLocalAuthAndSensitiveData]
  );

  const signOut = useCallback(async () => {
    try {
      const supabase = getSupabaseAuthClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        // Server-side global session revocation (immediately invalidates access + refresh tokens)
        await mobileApi.logoutServer(session.access_token);
      }
    } catch {
      // Proceed to guaranteed local purge even if offline
    } finally {
      await purgeLocalAuthAndSensitiveData();
      setExpiredReason(null);
      setStatus('unauthenticated');
    }
  }, [purgeLocalAuthAndSensitiveData]);

  const acknowledgeSessionExpired = useCallback(() => {
    setExpiredReason(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      staff,
      expiredReason,
      signIn,
      signOut,
      revalidateSession,
      acknowledgeSessionExpired,
    }),
    [
      status,
      staff,
      expiredReason,
      signIn,
      signOut,
      revalidateSession,
      acknowledgeSessionExpired,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
