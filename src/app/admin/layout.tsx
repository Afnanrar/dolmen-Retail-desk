import { getBrandConfig } from '@/config/brand';
import { requireStaffPage } from '@/lib/auth/session';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const staff = await requireStaffPage(['admin']);
  const brand = getBrandConfig();

  return (
    <AdminShell staff={staff} brand={brand}>
      {children}
    </AdminShell>
  );
}
