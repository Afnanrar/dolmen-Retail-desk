import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';

export interface SupabaseAuthOptions {
  allowBearer?: boolean;
}

export async function getRequestBearerToken(): Promise<string | null> {
  try {
    const headerStore = await headers();
    const raw = headerStore.get('authorization')?.trim();
    if (!raw) return null;
    const match = /^Bearer\s+(\S+)$/i.exec(raw);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function createSupabaseBearerClient(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Supabase server credentials are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function createSupabaseServerClient(
  options: SupabaseAuthOptions = {}
) {
  if (options.allowBearer) {
    const bearer = await getRequestBearerToken();
    if (bearer) {
      return createSupabaseBearerClient(bearer);
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Supabase server credentials are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options?: CookieOptions;
        }>
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options: cookieOpts }) => {
            cookieStore.set(name, value, cookieOpts);
          });
        } catch {
          // Called from a Server Component render where cookies are read-only;
          // src/middleware.ts refreshes the session cookie on every request.
        }
      },
    },
  });
}

export async function getAuthenticatedSupabaseUser(
  options: SupabaseAuthOptions = {}
): Promise<{
  user: User | null;
  authMode: 'bearer' | 'cookie';
  bearerToken: string | null;
}> {
  if (options.allowBearer) {
    const bearer = await getRequestBearerToken();
    if (bearer) {
      const bearerClient = createSupabaseBearerClient(bearer);
      const {
        data: { user },
        error,
      } = await bearerClient.auth.getUser(bearer);
      return {
        user: error || !user ? null : user,
        authMode: 'bearer',
        bearerToken: bearer,
      };
    }
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  return {
    user: error || !user ? null : user,
    authMode: 'cookie',
    bearerToken: null,
  };
}
