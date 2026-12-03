import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';

export async function GET() {
  try {
    const staff = await requireStaffApi(['ba', 'admin'], { allowBearer: true });
    const dashboard = await repository.getBaDashboard(staff, {
      allowBearer: true,
    });
    return jsonNoStore({ staff, dashboard });
  } catch (err) {
    return handleApiError(err);
  }
}
