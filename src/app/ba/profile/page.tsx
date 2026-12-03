import { requireStaffPage } from '@/lib/auth/session';
import { BaProfileClient } from '@/components/ba/BaProfileClient';

export const dynamic = 'force-dynamic';

export default async function BaProfilePage() {
  const staff = await requireStaffPage(['ba', 'admin']);
  return <BaProfileClient staff={staff} />;
}
