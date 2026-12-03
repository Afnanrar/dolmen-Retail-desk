'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  FileText,
  LayoutGrid,
  LogOut,
  MapPin,
  Users,
} from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { StatusPill } from '@/components/ui/StatusPill';
import { getInitials } from '@/lib/format';
import type { BrandConfig } from '@/config/brand';
import type { StaffProfile } from '@/types/domain';

interface AdminShellProps {
  staff: StaffProfile;
  brand: BrandConfig;
  children: React.ReactNode;
}

const navItems = [
  { href: '/admin', label: 'Overview', icon: LayoutGrid },
  { href: '/admin/records', label: 'Registrations', icon: FileText },
  { href: '/admin/team', label: 'Team', icon: Users },
] as const;

export function AdminShell({ staff, brand, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <div className="rd-desktop">
      <aside className="rd-side" aria-label="Management sidebar">
        <div className="pl-1">
          <Link href="/admin" className="no-underline">
            <BrandMark inverted />
          </Link>
        </div>

        <div>
          <div className="rd-side-eyebrow">Workspace</div>
          <nav className="rd-snav">
            {navItems.map(({ href, label, icon: Icon }) => {
              const isActive =
                href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`rd-snav-item ${isActive ? 'rd-snav-item-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={18} strokeWidth={1.85} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="rd-side-eyebrow">Session</div>
          <div className="rd-snav">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="rd-snav-item"
            >
              <LogOut size={18} strokeWidth={1.85} />
              <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        </div>

        <div className="rd-side-foot">
          <div className="font-bold text-white">{brand.locationName}</div>
          <div>
            {brand.campaignLabel} ·{' '}
            {brand.isDemoMode ? 'Demo workspace' : 'Live'}
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="rd-desk-head">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin size={17} className="text-[var(--ink)] shrink-0" />
            <b className="truncate">{brand.locationName}</b>
            <StatusPill
              label={brand.isDemoMode ? 'Demo workspace' : 'Live workspace'}
              showDot={false}
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {brand.isDemoMode ? (
              <span className="rd-hide-sm text-[10px] tracking-[0.2px] text-[var(--muted)]">
                Sample data only
              </span>
            ) : null}
            <div className="rd-avatar">{getInitials(staff.fullName)}</div>
            <b className="text-[12px] rd-hide-sm">Admin</b>
          </div>
        </header>

        <main className="rd-desk-main">{children}</main>
      </div>
    </div>
  );
}
