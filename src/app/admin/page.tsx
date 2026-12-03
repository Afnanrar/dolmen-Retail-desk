import { requireStaffPage } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const admin = await requireStaffPage(['admin']);
  const metrics = await repository.getAdminDashboard(admin);

  return <AdminDashboardClient initialMetrics={metrics} />;
}
