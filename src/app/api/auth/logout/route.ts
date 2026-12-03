import { isDemoModeEnabled } from '@/config/brand';
import { clearDemoSessionCookie } from '@/lib/auth/session';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST() {
  try {
    if (isDemoModeEnabled()) {
      await clearDemoSessionCookie();
      return jsonNoStore({ ok: true });
    }

    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: 'global' });
    return jsonNoStore({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
