import { redirect } from 'next/navigation';
import { getBrandConfig } from '@/config/brand';
import { getCurrentStaff } from '@/lib/auth/session';
import { LoginClient } from '@/components/auth/LoginClient';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const staff = await getCurrentStaff();
  if (staff) {
    redirect(staff.role === 'admin' ? '/admin' : '/ba');
  }

  const brand = getBrandConfig();
  return <LoginClient brand={brand} />;
}
