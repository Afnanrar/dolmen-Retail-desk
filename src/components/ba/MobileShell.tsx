'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText, Home, Plus, User } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { getInitials } from '@/lib/format';
import type { StaffProfile } from '@/types/domain';

interface MobileShellProps {
  staff: StaffProfile;
  showNav?: boolean;
  children: React.ReactNode;
}

const navItems = [
  { href: '/ba', label: 'Home', icon: Home },
  { href: '/ba/register', label: 'New', icon: Plus },
  { href: '/ba/records', label: 'Records', icon: FileText },
  { href: '/ba/profile', label: 'Profile', icon: User },
] as const;

export function MobileShell({
  staff,
  showNav = true,
  children,
}: MobileShellProps) {
  const pathname = usePathname();
  const initials = getInitials(staff.fullName);

  return (
    <div className="rd-mobile">
      <header className="rd-mobile-top">
        <Link href="/ba" className="no-underline">
          <BrandMark />
        </Link>
        <Link
          href="/ba/profile"
          className="rd-avatar no-underline"
          aria-label={`Profile for ${staff.fullName}`}
          title={`${staff.fullName} (${staff.staffCode})`}
        >
          {initials}
        </Link>
      </header>

      <main className="rd-mobile-main">{children}</main>

      {showNav ? (
        <nav className="rd-bottom-nav" aria-label="Primary staff navigation">
          {navItems.map(({ href, label, icon: Icon }) => {
            const isActive =
              href === '/ba'
                ? pathname === '/ba'
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rd-navbtn ${isActive ? 'rd-navbtn-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="rd-navicon p-0.5 inline-flex">
                  <Icon size={19} strokeWidth={1.9} />
                </span>
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
