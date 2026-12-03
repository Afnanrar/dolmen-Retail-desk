import { getBrandConfig } from '@/config/brand';
import { requireStaffPage } from '@/lib/auth/session';
import { RegistrationWizardClient } from '@/components/ba/RegistrationWizardClient';

export const dynamic = 'force-dynamic';

export default async function BaRegisterPage() {
  const staff = await requireStaffPage(['ba', 'admin']);
  const brand = getBrandConfig();

  return <RegistrationWizardClient staff={staff} isDemoMode={brand.isDemoMode} />;
}
