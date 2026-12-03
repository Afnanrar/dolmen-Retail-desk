import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { updateStaffStatusSchema } from '@/lib/validation/registration';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireStaffApi(['admin']);
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateStaffStatusSchema.parse(body);

    const updated = await repository.setStaffActive(admin, id, parsed.isActive);
    return jsonNoStore({ staff: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
