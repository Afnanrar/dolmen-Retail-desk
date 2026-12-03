import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getMobileConfig } from '@/config/env';
import { chunkedSecureStore } from '@/lib/secure-storage';

let cachedClient: SupabaseClient | null = null;

/**
 * Native Supabase Auth client backed strictly by Expo SecureStore.
 *
 * Security rule: This client is used ONLY for Supabase Auth sign-in, token
 * refresh, and sign-out. Direct database writes are NEVER performed from the
 * mobile app — all registrations and reads flow through the authenticated
 * Retail Desk HTTPS backend.
 */
export function getSupabaseAuthClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const { supabaseUrl, supabaseAnonKey } = getMobileConfig();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'App configuration incomplete: missing public Supabase URL or anon key.'
    );
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: chunkedSecureStore,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}
