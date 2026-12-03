'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Download, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { MobileShell } from '@/components/ba/MobileShell';
import { StatusPill } from '@/components/ui/StatusPill';
import { getInitials } from '@/lib/format';
import type { StaffProfile } from '@/types/domain';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface BaProfileClientProps {
  staff: StaffProfile;
}

export function BaProfileClient({ staff }: BaProfileClientProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  async function handleInstallPwa() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }

  return (
    <MobileShell staff={staff} showNav>
      <h1 className="rd-h1">My profile</h1>

      <div className="rd-card grid gap-3 mt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="rd-avatar">{getInitials(staff.fullName)}</div>
            <div>
              <b className="block text-[14px] text-[var(--ink)]">
                {staff.fullName}
              </b>
              <p className="rd-muted text-[12px]">
                {staff.role === 'admin' ? 'Administrator' : 'Brand Ambassador'}{' '}
                · {staff.staffCode}
              </p>
            </div>
          </div>
          <StatusPill label={staff.isActive ? 'Active' : 'Inactive'} />
        </div>

        <div className="border-t border-[#e9efed] pt-1">
          <div className="rd-review-line">
            <span className="rd-muted">Location</span>
            <b>{staff.locationName}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Staff email</span>
            <b className="break-all text-right">{staff.email}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Access scope</span>
            <b>Own submissions only</b>
          </div>
        </div>

        {staff.role === 'admin' ? (
          <Link href="/admin" className="rd-btn rd-btn-full">
            <ShieldCheck size={17} />
            Open admin dashboard
          </Link>
        ) : null}

        {installEvent ? (
          <button
            type="button"
            className="rd-btn rd-btn-full"
            onClick={handleInstallPwa}
          >
            <Download size={16} />
            Install Retail Desk app
          </button>
        ) : null}

        <button
          type="button"
          className="rd-btn rd-btn-secondary rd-btn-full"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          <LogOut size={16} />
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>

      <div className="rd-notice mt-4">
        <Lock size={15} className="shrink-0 mt-0.5" />
        <span>
          Customer records are stored securely on the server and are never
          cached in browser storage on this device.
        </span>
      </div>
    </MobileShell>
  );
}
