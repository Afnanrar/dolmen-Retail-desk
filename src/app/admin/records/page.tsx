import { requireStaffPage } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { AdminRecordsClient } from '@/components/admin/AdminRecordsClient';

export const dynamic = 'force-dynamic';

export default async function AdminRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ agent?: string; q?: string }>;
}) {
  const admin = await requireStaffPage(['admin']);
  const params = await searchParams;

  const [records, staff] = await Promise.all([
    repository.listRegistrations(admin, {
      agentCode: params.agent || undefined,
      query: params.q || undefined,
    }),
    repository.listStaff(),
  ]);

  const baList = staff.filter((s) => s.role === 'ba');

  return (
    <AdminRecordsClient
      initialRecords={records}
      agents={baList}
      initialAgentFilter={params.agent ?? ''}
      initialQuery={params.q ?? ''}
    />
  );
}
