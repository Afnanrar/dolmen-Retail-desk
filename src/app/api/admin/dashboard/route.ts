import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';

export async function GET(request: NextRequest) {
  try {
    const admin = await requireStaffApi(['admin']);
    const dateParam = request.nextUrl.searchParams.get('date') ?? undefined;
    const validDate =
      dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        ? dateParam
        : undefined;

    const metrics = await repository.getAdminDashboard(admin, validDate);
    return jsonNoStore({ staff: admin, metrics });
  } catch (err) {
    return handleApiError(err);
  }
}
