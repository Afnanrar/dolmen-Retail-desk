import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { createStaffSchema } from '@/lib/validation/registration';

export async function GET() {
  try {
    const admin = await requireStaffApi(['admin']);
    const dashboard = await repository.getAdminDashboard(admin);
    const allStaff = await repository.listStaff();
    return jsonNoStore({
      staff: allStaff,
      performance: dashboard.teamPerformance,
      reportDateLabel: dashboard.reportDateLabel,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireStaffApi(['admin']);
    const body = await request.json().catch(() => null);
    const parsed = createStaffSchema.parse(body);

    const created = await repository.createStaff(admin, {
      fullName: parsed.fullName,
      staffCode: parsed.staffCode,
      email: parsed.email,
      password: parsed.password,
      role: parsed.role,
    });

    return jsonNoStore({ staff: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
