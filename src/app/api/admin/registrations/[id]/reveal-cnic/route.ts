import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireStaffApi(['admin']);
    const { id } = await context.params;
    const result = await repository.revealCnicForAdmin(admin, id);
    return jsonNoStore(result);
  } catch (err) {
    return handleApiError(err);
  }
}
