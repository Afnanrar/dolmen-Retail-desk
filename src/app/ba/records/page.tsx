import { requireStaffPage } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { BaRecordsClient } from '@/components/ba/BaRecordsClient';

export const dynamic = 'force-dynamic';

export default async function BaRecordsPage() {
  const staff = await requireStaffPage(['ba', 'admin']);
  const records = await repository.listRegistrations(staff);

  return <BaRecordsClient staff={staff} initialRecords={records} />;
}
