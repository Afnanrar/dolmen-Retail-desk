import { requireStaffPage } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { BaDashboardClient } from '@/components/ba/BaDashboardClient';

export const dynamic = 'force-dynamic';

export default async function BaDashboardPage() {
  const staff = await requireStaffPage(['ba', 'admin']);
  const dashboard = await repository.getBaDashboard(staff);

  return <BaDashboardClient staff={staff} initialDashboard={dashboard} />;
}
