import { redirect } from 'next/navigation';
import { getCurrentStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function RootPage() {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect('/login');
  }
  redirect(staff.role === 'admin' ? '/admin' : '/ba');
}
