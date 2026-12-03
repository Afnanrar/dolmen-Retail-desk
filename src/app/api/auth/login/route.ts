import { NextRequest } from 'next/server';
import { isDemoModeEnabled } from '@/config/brand';
import { setDemoSessionCookie } from '@/lib/auth/session';
import { demoStore, RepositoryError } from '@/lib/data/demo-store';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { loginSchema } from '@/lib/validation/registration';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.parse(body);

    if (isDemoModeEnabled()) {
      const staff = demoStore.authenticate(parsed.email, parsed.password);
      if (!staff) {
        throw new RepositoryError(
          'UNAUTHORIZED',
          'Invalid email or password. Please check your assigned staff credentials.',
          401
        );
      }

      await setDemoSessionCookie(staff);
      return jsonNoStore({
        staff,
        redirectTo: staff.role === 'admin' ? '/admin' : '/ba',
      });
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.email,
      password: parsed.password,
    });

    if (error || !data.user) {
      throw new RepositoryError(
        'UNAUTHORIZED',
        'Invalid email or password. Please check your assigned staff credentials.',
        401
      );
    }

    const staff = await repository.getStaffById(data.user.id);
    if (!staff) {
      await supabase.auth.signOut({ scope: 'global' });
      throw new RepositoryError(
        'FORBIDDEN',
        'No active staff profile is assigned to this account. Contact your administrator.',
        403
      );
    }

    if (!staff.isActive) {
      await supabase.auth.signOut({ scope: 'global' });
      throw new RepositoryError(
        'STAFF_INACTIVE',
        'Your staff account has been deactivated. Contact your administrator.',
        403
      );
    }

    return jsonNoStore({
      staff,
      redirectTo: staff.role === 'admin' ? '/admin' : '/ba',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
