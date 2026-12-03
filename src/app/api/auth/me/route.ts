import { getCurrentStaff } from '@/lib/auth/session';
import { handleApiError, jsonNoStore } from '@/lib/http';

export async function GET() {
  try {
    const staff = await getCurrentStaff({ allowBearer: true });
    if (!staff) {
      return jsonNoStore({ staff: null }, 401);
    }
    return jsonNoStore({ staff });
  } catch (err) {
    return handleApiError(err);
  }
}
