'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Download,
  FileText,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { RegistrationDetailModal } from '@/components/ui/RegistrationDetailModal';
import { CsvExportConfirmModal } from '@/components/admin/CsvExportConfirmModal';
import { formatPkr } from '@/lib/format';
import type { AdminDashboardMetrics, RegistrationRecord } from '@/types/domain';

interface AdminDashboardClientProps {
  initialMetrics: AdminDashboardMetrics;
}

export function AdminDashboardClient({
  initialMetrics,
}: AdminDashboardClientProps) {
  const [metrics, setMetrics] = useState<AdminDashboardMetrics>(initialMetrics);
  const [loadingDate, setLoadingDate] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] =
    useState<RegistrationRecord | null>(null);
  const [showExportConfirm, setShowExportConfirm] = useState(false);

  const exportUrl = `/api/admin/export?dateFrom=${encodeURIComponent(metrics.reportDate)}&dateTo=${encodeURIComponent(metrics.reportDate)}`;

  const maxHourly = Math.max(
    1,
    ...metrics.hourlyActivity.map((bucket) => bucket.count)
  );
  const topTeam = metrics.teamPerformance.slice(0, 4);
  const maxAgentRegs = Math.max(
    1,
    ...topTeam.map((member) => member.registrationsToday)
  );

  async function handleDateChange(newDate: string) {
    if (!newDate) return;
    setLoadingDate(true);
    setDateError(null);
    try {
      const res = await fetch(
        `/api/admin/dashboard?date=${encodeURIComponent(newDate)}`
      );
      const data = await res.json();
      if (!res.ok || !data.metrics) {
        setDateError(data.error || 'Could not load dashboard metrics.');
      } else {
        setMetrics(data.metrics as AdminDashboardMetrics);
      }
    } catch {
      setDateError('Network error while loading reporting date.');
    } finally {
      setLoadingDate(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="rd-eyebrow">Campaign overview</div>
          <h1 className="rd-h1 mt-1">Performance dashboard</h1>
          <p className="rd-muted mt-1 text-[12px]">
            Monitor registrations, shopping value and team activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="rd-btn rd-btn-secondary rd-btn-sm cursor-pointer">
            <Clock size={15} className="text-[var(--muted)]" />
            <span>{metrics.reportDateLabel}</span>
            <input
              type="date"
              aria-label="Select reporting date (Asia/Karachi)"
              value={metrics.reportDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowExportConfirm(true)}
            className="rd-btn rd-btn-sm"
          >
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>

      {dateError ? (
        <div className="rd-notice rd-notice-danger" role="alert">
          <span>{dateError}</span>
        </div>
      ) : null}

      <div
        className={`rd-metrics4 transition-opacity ${loadingDate ? 'opacity-60' : 'opacity-100'}`}
      >
        <div className="rd-metric">
          <div className="flex items-center justify-between gap-2">
            <small className="rd-muted text-[11px]">Registrations</small>
            <div className="rd-metric-icon">
              <FileText size={16} />
            </div>
          </div>
          <strong className="block text-[25px] tracking-[-0.8px] leading-[1.35] font-bold mt-1">
            {metrics.totalRegistrationsToday}
          </strong>
          <div className="text-[10px] text-[var(--muted)] mt-1.5">
            {metrics.reportDateLabel} · all agents
          </div>
        </div>

        <div className="rd-metric">
          <div className="flex items-center justify-between gap-2">
            <small className="rd-muted text-[11px]">Shopping value</small>
            <div className="rd-metric-icon">
              <Wallet size={16} />
            </div>
          </div>
          <strong className="block text-[25px] tracking-[-0.8px] leading-[1.35] font-bold mt-1">
            {formatPkr(metrics.totalShoppingWorthTodayPkr)}
          </strong>
          <div className="text-[10px] text-[var(--muted)] mt-1.5">
            Reported purchase value
          </div>
        </div>

        <div className="rd-metric">
          <div className="flex items-center justify-between gap-2">
            <small className="rd-muted text-[11px]">Coupons recorded</small>
            <div className="rd-metric-icon">
              <Ticket size={16} />
            </div>
          </div>
          <strong className="block text-[25px] tracking-[-0.8px] leading-[1.35] font-bold mt-1">
            {metrics.totalCouponsToday}
          </strong>
          <div className="text-[10px] text-[var(--muted)] mt-1.5">
            Recorded coupon entries
          </div>
        </div>

        <div className="rd-metric">
          <div className="flex items-center justify-between gap-2">
            <small className="rd-muted text-[11px]">Active accounts</small>
            <div className="rd-metric-icon">
              <Users size={16} />
            </div>
          </div>
          <strong className="block text-[25px] tracking-[-0.8px] leading-[1.35] font-bold mt-1">
            {metrics.activeBaCount} / {metrics.totalBaCount}
          </strong>
          <div className="text-[10px] text-[var(--muted)] mt-1.5">
            Assigned BA accounts
          </div>
        </div>
      </div>

      <div className="rd-split">
        <div className="rd-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="rd-h2">Registration activity</h2>
              <small className="rd-muted text-[11px]">
                Hourly totals (Asia/Karachi)
              </small>
            </div>
            <StatusPill label={metrics.reportDateLabel} showDot={false} />
          </div>

          <div
            className="rd-chart mt-2"
            role="img"
            aria-label="Hourly registration activity bar chart"
          >
            {metrics.hourlyActivity.map((bucket) => {
              const pct =
                bucket.count === 0
                  ? 4
                  : Math.max(14, Math.round((bucket.count / maxHourly) * 100));
              const highlight = bucket.isCurrentHour || bucket.isPeak;
              return (
                <div
                  key={bucket.hour24}
                  className="rd-barwrap"
                  title={`${bucket.label}: ${bucket.count} registration(s) · ${formatPkr(bucket.shoppingWorthPkr)}`}
                >
                  {bucket.count > 0 ? (
                    <span className="text-[10px] font-semibold text-[var(--muted)] mb-1">
                      {bucket.count}
                    </span>
                  ) : null}
                  <div
                    className={`rd-bar ${highlight ? 'rd-bar-current' : ''}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="rd-axis">
            {metrics.hourlyActivity.map((bucket) => (
              <span key={bucket.hour24}>{bucket.label}</span>
            ))}
          </div>
        </div>

        <div className="rd-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="rd-h2">Team performance</h2>
              <small className="rd-muted text-[11px]">Registrations by BA</small>
            </div>
            <Link
              href="/admin/team"
              className="rd-btn rd-btn-ghost rd-btn-sm no-underline"
            >
              View team
            </Link>
          </div>

          {topTeam.length === 0 ? (
            <p className="rd-muted text-[12px] mt-5">
              No Brand Ambassador accounts assigned yet.
            </p>
          ) : (
            <div className="mt-2">
              {topTeam.map((member) => {
                const widthPct = Math.round(
                  (member.registrationsToday / maxAgentRegs) * 100
                );
                return (
                  <div key={member.staffId} className="rd-agentline">
                    <b className="truncate">{member.fullName}</b>
                    <div className="rd-track">
                      <span
                        className="rd-track-fill"
                        style={{
                          width: `${Math.max(widthPct, member.registrationsToday > 0 ? 8 : 0)}%`,
                        }}
                      />
                    </div>
                    <b className="text-right">{member.registrationsToday}</b>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rd-card p-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5">
          <div>
            <h2 className="rd-h2">Latest registrations</h2>
            <small className="rd-muted text-[11px]">
              Recently submitted by your team
            </small>
          </div>
          <Link
            href="/admin/records"
            className="rd-btn rd-btn-secondary rd-btn-sm no-underline"
          >
            View all
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="rd-tablewrap">
          <table className="rd-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Coupon no.</th>
                <th>Shopping worth</th>
                <th>Agent</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {metrics.latestRegistrations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center rd-muted py-6">
                    No registrations recorded yet.
                  </td>
                </tr>
              ) : (
                metrics.latestRegistrations.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <b className="block">{rec.customerName}</b>
                      <div className="rd-muted text-[10px]">
                        {rec.registrationRef}
                      </div>
                    </td>
                    <td>{rec.couponNo}</td>
                    <td>
                      <b>{formatPkr(rec.shoppingWorthPkr)}</b>
                    </td>
                    <td>{rec.submittedByCode}</td>
                    <td>
                      <StatusPill label="Submitted" />
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(rec)}
                        className="inline-flex items-center gap-1 bg-transparent text-[var(--teal)] font-bold text-[12px]"
                      >
                        View
                        <ArrowRight size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <RegistrationDetailModal
        record={selectedRecord}
        canRevealCnic
        onClose={() => setSelectedRecord(null)}
      />

      <CsvExportConfirmModal
        open={showExportConfirm}
        exportUrl={exportUrl}
        scopeSummary={`${metrics.reportDateLabel} (${metrics.totalRegistrationsToday} ${metrics.totalRegistrationsToday === 1 ? 'record' : 'records'})`}
        onClose={() => setShowExportConfirm(false)}
      />
    </>
  );
}
