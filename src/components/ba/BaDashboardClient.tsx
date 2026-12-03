'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Lock,
  Plus,
  Ticket,
  TrendingUp,
} from 'lucide-react';
import { MobileShell } from '@/components/ba/MobileShell';
import { StatusPill } from '@/components/ui/StatusPill';
import { RegistrationDetailModal } from '@/components/ui/RegistrationDetailModal';
import { formatKarachiTime, formatPkr } from '@/lib/format';
import type {
  BaDashboardMetrics,
  RegistrationRecord,
  StaffProfile,
} from '@/types/domain';

interface BaDashboardClientProps {
  staff: StaffProfile;
  initialDashboard: BaDashboardMetrics;
}

export function BaDashboardClient({
  staff,
  initialDashboard,
}: BaDashboardClientProps) {
  const [selectedRecord, setSelectedRecord] =
    useState<RegistrationRecord | null>(null);
  const firstName = staff.fullName.split(' ')[0] || staff.fullName;

  return (
    <MobileShell staff={staff} showNav>
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <div className="rd-eyebrow">{initialDashboard.todayDateLabel}</div>
          <h1 className="rd-h1 mt-1">Hello, {firstName}.</h1>
          <p className="rd-muted text-[12px] mt-1">
            {staff.staffCode} · {staff.locationName}
          </p>
        </div>
        <StatusPill label="On duty" />
      </div>

      <div className="rd-hero">
        <small className="text-[#bdcece] text-[12px] block">
          Today&apos;s shopping value
        </small>
        <div className="text-[29px] font-bold tracking-[-1px] mt-0.5 leading-tight">
          {formatPkr(initialDashboard.todayShoppingWorthPkr)}
        </div>
        <div className="flex items-center gap-2 mt-2 text-[11px] text-[#c3d8d4]">
          <TrendingUp size={15} />
          <span>Your submitted registrations</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 my-3">
        <div className="rd-metric">
          <small className="rd-muted text-[11px] block">Registrations</small>
          <strong className="block text-[24px] tracking-[-0.8px] leading-[1.35] font-bold">
            {initialDashboard.todayRegistrationsCount}
          </strong>
          <small className="rd-muted text-[11px]">Today</small>
        </div>
        <div className="rd-metric">
          <small className="rd-muted text-[11px] block">Coupons recorded</small>
          <strong className="block text-[24px] tracking-[-0.8px] leading-[1.35] font-bold">
            {initialDashboard.todayCouponsCount}
          </strong>
          <small className="rd-muted text-[11px]">Today</small>
        </div>
      </div>

      <Link href="/ba/register" className="rd-btn rd-btn-full">
        <Plus size={18} />
        New registration
      </Link>

      <div className="flex items-center justify-between mt-6 mb-2">
        <h2 className="rd-h2">Recent activity</h2>
        <Link
          href="/ba/records"
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--teal)] no-underline"
        >
          View all
          <ArrowRight size={14} />
        </Link>
      </div>

      <div className="rd-card py-1 px-3.5 pb-3">
        {initialDashboard.recentRegistrations.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-[13px] font-semibold text-[var(--ink)]">
              No registrations yet today
            </p>
            <p className="rd-muted text-[11px] mt-1">
              Tap &ldquo;New registration&rdquo; above to record your first
              customer.
            </p>
          </div>
        ) : (
          initialDashboard.recentRegistrations.slice(0, 3).map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => setSelectedRecord(rec)}
              className="rd-record-row hover:opacity-90"
            >
              <div className="rd-record-glyph">
                <Ticket size={17} />
              </div>
              <div className="flex-1 min-w-0">
                <b className="text-[12px] block truncate text-[var(--ink)]">
                  {rec.customerName}
                </b>
                <small className="rd-muted text-[10px] block truncate">
                  {rec.couponNo} · {formatKarachiTime(rec.submittedAt)}
                </small>
              </div>
              <div className="text-right text-[12px] font-bold text-[var(--ink)]">
                <div>{formatPkr(rec.shoppingWorthPkr)}</div>
                <small className="text-[10px] font-semibold text-[var(--teal)] block">
                  Submitted
                </small>
              </div>
            </button>
          ))
        )}
      </div>

      <div className="rd-notice mt-4">
        <Lock size={15} className="shrink-0 mt-0.5" />
        <span>Only enter customer information with their permission.</span>
      </div>

      <RegistrationDetailModal
        record={selectedRecord}
        canRevealCnic={false}
        onClose={() => setSelectedRecord(null)}
      />
    </MobileShell>
  );
}
