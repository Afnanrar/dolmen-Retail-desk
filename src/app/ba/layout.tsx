import { requireStaffPage } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function BaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStaffPage(['ba', 'admin']);
  return <>{children}</>;
}
