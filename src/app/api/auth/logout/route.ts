import { isDemoModeEnabled } from '@/config/brand';
import { clearDemoSessionCookie } from '@/lib/auth/session';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  createSupabaseBearerClient,
  createSupabaseServerClient,
  getRequestBearerToken,
} from '@/lib/supabase/server';

export async function POST() {
  try {
    if (isDemoModeEnabled()) {
      await clearDemoSessionCookie();
      return jsonNoStore({ ok: true });
    }

    const bearer = await getRequestBearerToken();
    if (bearer) {
      const bearerClient = createSupabaseBearerClient(bearer);
      const {
        data: { user },
        error,
      } = await bearerClient.auth.getUser(bearer);
      if (!error && user) {
        const adminClient = createSupabaseAdminClient();
        await adminClient.rpc('revoke_staff_sessions', {
          p_staff_id: user.id,
        });
      }
      return jsonNoStore({ ok: true });
    }

    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: 'global' });
    return jsonNoStore({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
