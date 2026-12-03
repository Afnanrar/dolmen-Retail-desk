import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { resetStaffPasswordSchema } from '@/lib/validation/registration';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireStaffApi(['admin']);
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = resetStaffPasswordSchema.parse(body);

    const result = await repository.resetStaffPassword(
      admin,
      id,
      parsed.newPassword
    );
    return jsonNoStore(result);
  } catch (err) {
    return handleApiError(err);
  }
}
