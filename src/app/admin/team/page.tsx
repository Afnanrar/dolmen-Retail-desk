import { requireStaffPage } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { AdminTeamClient } from '@/components/admin/AdminTeamClient';

export const dynamic = 'force-dynamic';

export default async function AdminTeamPage() {
  const admin = await requireStaffPage(['admin']);
  const [dashboard, allStaff] = await Promise.all([
    repository.getAdminDashboard(admin),
    repository.listStaff(),
  ]);

  return (
    <AdminTeamClient
      currentAdminId={admin.id}
      initialPerformance={dashboard.teamPerformance}
      initialAllStaff={allStaff}
    />
  );
}
