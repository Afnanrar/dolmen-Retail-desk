'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  KeyRound,
  Lock,
  Plus,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatPkr, getInitials } from '@/lib/format';
import { createStaffSchema } from '@/lib/validation/registration';
import type { BaPerformanceSummary, StaffProfile } from '@/types/domain';
import type { z } from 'zod';

type CreateStaffFormInput = z.input<typeof createStaffSchema>;
type CreateStaffFormOutput = z.output<typeof createStaffSchema>;

interface AdminTeamClientProps {
  currentAdminId: string;
  initialPerformance: BaPerformanceSummary[];
  initialAllStaff: StaffProfile[];
}

export function AdminTeamClient({
  currentAdminId,
  initialPerformance,
  initialAllStaff,
}: AdminTeamClientProps) {
  const [performance, setPerformance] =
    useState<BaPerformanceSummary[]>(initialPerformance);
  const [allStaff, setAllStaff] = useState<StaffProfile[]>(initialAllStaff);
  const [showAddModal, setShowAddModal] = useState(false);
  const [resetTarget, setResetTarget] = useState<BaPerformanceSummary | null>(
    null
  );
  const [tempPassword, setTempPassword] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'teal' | 'danger';
    message: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateStaffFormInput, unknown, CreateStaffFormOutput>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: {
      fullName: '',
      staffCode: '',
      email: '',
      password: '',
      role: 'ba',
    },
  });

  async function refreshTeam() {
    const res = await fetch('/api/admin/staff');
    if (res.ok) {
      const data = await res.json();
      setPerformance(data.performance as BaPerformanceSummary[]);
      setAllStaff(data.staff as StaffProfile[]);
    }
  }

  async function onCreateStaff(values: CreateStaffFormOutput) {
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data.error || 'Could not create staff account.',
        });
        return;
      }

      await refreshTeam();
      reset();
      setShowAddModal(false);
      setFeedback({
        tone: 'teal',
        message: `Staff account ${data.staff.staffCode} (${data.staff.fullName}) created and activated.`,
      });
    } catch {
      setFeedback({
        tone: 'danger',
        message: 'Network error while creating staff account.',
      });
    }
  }

  async function handleToggleActive(member: BaPerformanceSummary) {
    setActionBusyId(member.staffId);
    setFeedback(null);
    try {
      const nextActive = !member.isActive;
      const res = await fetch(
        `/api/admin/staff/${encodeURIComponent(member.staffId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: nextActive }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data.error || 'Could not update staff status.',
        });
        return;
      }

      await refreshTeam();
      setFeedback({
        tone: 'teal',
        message: `${member.staffCode} (${member.fullName}) is now ${nextActive ? 'Active' : 'Inactive'}.`,
      });
    } catch {
      setFeedback({
        tone: 'danger',
        message: 'Network error while updating account status.',
      });
    } finally {
      setActionBusyId(null);
    }
  }

  async function handlePasswordReset(mode: 'temp' | 'email') {
    if (!resetTarget) return;
    setActionBusyId(resetTarget.staffId);
    setFeedback(null);
    try {
      const payload =
        mode === 'temp'
          ? { newPassword: tempPassword }
          : { sendResetEmail: true };
      const res = await fetch(
        `/api/admin/staff/${encodeURIComponent(resetTarget.staffId)}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data.error || 'Could not process password reset.',
        });
        return;
      }

      setFeedback({
        tone: 'teal',
        message:
          data.mode === 'password_updated'
            ? `Temporary password updated for ${resetTarget.staffCode} (${data.email}).`
            : `Password reset email queued for ${resetTarget.staffCode} (${data.email}).`,
      });
      setTempPassword('');
      setResetTarget(null);
    } catch {
      setFeedback({
        tone: 'danger',
        message: 'Network error while resetting staff password.',
      });
    } finally {
      setActionBusyId(null);
    }
  }

  const activeCount = performance.filter((p) => p.isActive).length;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="rd-eyebrow">Staff management</div>
          <h1 className="rd-h1 mt-1">Brand ambassadors</h1>
          <p className="rd-muted mt-1 text-[12px]">
            {performance.length} assigned accounts ({activeCount} active) at
            this location.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <StatusPill
            label={`${performance.length} assigned`}
            showDot={false}
          />
          <button
            type="button"
            className="rd-btn rd-btn-sm"
            onClick={() => {
              setFeedback(null);
              setShowAddModal(true);
            }}
          >
            <Plus size={15} />
            Add BA account
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`rd-notice ${feedback.tone === 'danger' ? 'rd-notice-danger' : ''}`}
          role="status"
        >
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="rd-card p-0 overflow-hidden">
        <div className="rd-tablewrap">
          <table className="rd-table">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Staff ID</th>
                <th>Role</th>
                <th>Registrations today</th>
                <th>Shopping value (today)</th>
                <th>Account</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {performance.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center rd-muted py-8">
                    No Brand Ambassadors assigned yet. Add a BA account to get
                    started.
                  </td>
                </tr>
              ) : (
                performance.map((member) => {
                  const busy = actionBusyId === member.staffId;
                  return (
                    <tr key={member.staffId}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div className="rd-avatar">
                            {getInitials(member.fullName)}
                          </div>
                          <div>
                            <b className="block">{member.fullName}</b>
                            <div className="rd-muted text-[10px]">
                              {member.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <b>{member.staffCode}</b>
                      </td>
                      <td>Brand Ambassador</td>
                      <td>
                        <b>{member.registrationsToday}</b>{' '}
                        <span className="rd-muted text-[10px]">
                          ({member.registrationsTotal} total)
                        </span>
                      </td>
                      <td>
                        <b>{formatPkr(member.shoppingWorthTodayPkr)}</b>
                      </td>
                      <td>
                        <StatusPill
                          label={member.isActive ? 'Active' : 'Inactive'}
                          tone={member.isActive ? 'teal' : 'muted'}
                        />
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/admin/records?agent=${encodeURIComponent(member.staffCode)}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--teal)] no-underline px-2 py-1 rounded-md hover:bg-[var(--mint)]"
                          >
                            Records
                            <ArrowRight size={12} />
                          </Link>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setTempPassword('');
                              setResetTarget(member);
                            }}
                            className="rd-btn rd-btn-secondary rd-btn-sm min-h-[30px] px-2.5 text-[11px]"
                            title="Reset staff password"
                          >
                            <KeyRound size={12} />
                            Reset
                          </button>

                          {member.staffId !== currentAdminId ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleActive(member)}
                              className={`rd-btn rd-btn-sm min-h-[30px] px-2.5 text-[11px] ${
                                member.isActive
                                  ? 'rd-btn-danger'
                                  : 'rd-btn-secondary'
                              }`}
                            >
                              {member.isActive ? (
                                <>
                                  <UserX size={12} />
                                  Deactivate
                                </>
                              ) : (
                                <>
                                  <UserCheck size={12} />
                                  Activate
                                </>
                              )}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rd-notice">
        <Lock size={15} className="shrink-0 mt-0.5" />
        <span>
          BAs only access their own entries. Administrators ({allStaff.filter((s) => s.role === 'admin').length})
          provision, activate/deactivate, and reset staff accounts with full
          audit logging. Public self-signup is disabled.
        </span>
      </div>

      {/* Add BA Account Modal */}
      {showAddModal ? (
        <div
          className="rd-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-staff-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <div className="rd-dialog-card">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e9efed]">
              <div>
                <div className="rd-eyebrow">Staff provisioning</div>
                <h2 id="add-staff-title" className="rd-h2 mt-1">
                  Add staff account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[#f3f6f5]"
              >
                <X size={18} />
              </button>
            </div>

            <form
              className="grid gap-3 mt-4"
              onSubmit={handleSubmit(onCreateStaff)}
              noValidate
            >
              <label className="rd-field">
                <span className="rd-field-label">Full name *</span>
                <input
                  type="text"
                  placeholder="e.g. Fatima N."
                  className={`rd-input ${errors.fullName ? 'rd-input-error' : ''}`}
                  {...register('fullName')}
                />
                {errors.fullName ? (
                  <span className="rd-error-text">
                    {errors.fullName.message}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="rd-field">
                  <span className="rd-field-label">Staff ID *</span>
                  <input
                    type="text"
                    placeholder="BA-08"
                    className={`rd-input uppercase ${errors.staffCode ? 'rd-input-error' : ''}`}
                    {...register('staffCode')}
                  />
                  {errors.staffCode ? (
                    <span className="rd-error-text">
                      {errors.staffCode.message}
                    </span>
                  ) : null}
                </label>

                <label className="rd-field">
                  <span className="rd-field-label">Role *</span>
                  <select className="rd-select" {...register('role')}>
                    <option value="ba">Brand Ambassador</option>
                    <option value="admin">Administrator</option>
                  </select>
                </label>
              </div>

              <label className="rd-field">
                <span className="rd-field-label">Staff email *</span>
                <input
                  type="email"
                  placeholder="ba08@dolmen.demo"
                  className={`rd-input ${errors.email ? 'rd-input-error' : ''}`}
                  {...register('email')}
                />
                {errors.email ? (
                  <span className="rd-error-text">{errors.email.message}</span>
                ) : null}
              </label>

              <label className="rd-field">
                <span className="rd-field-label">Initial password *</span>
                <input
                  type="password"
                  placeholder="Minimum 8 characters"
                  className={`rd-input ${errors.password ? 'rd-input-error' : ''}`}
                  {...register('password')}
                />
                {errors.password ? (
                  <span className="rd-error-text">
                    {errors.password.message}
                  </span>
                ) : null}
              </label>

              <div className="flex items-center justify-end gap-2 mt-2">
                <button
                  type="button"
                  className="rd-btn rd-btn-secondary rd-btn-sm"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rd-btn rd-btn-sm"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Creating...' : 'Create account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Password Reset Modal */}
      {resetTarget ? (
        <div
          className="rd-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pw-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResetTarget(null);
          }}
        >
          <div className="rd-dialog-card">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e9efed]">
              <div>
                <div className="rd-eyebrow">Credential recovery</div>
                <h2 id="reset-pw-title" className="rd-h2 mt-1">
                  Reset password · {resetTarget.staffCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[#f3f6f5]"
              >
                <X size={18} />
              </button>
            </div>

            <p className="rd-muted text-[12px] mt-3">
              Assign a new temporary password for <b>{resetTarget.fullName}</b> (
              {resetTarget.email}) or send a password recovery email.
            </p>

            <label className="rd-field mt-4">
              <span className="rd-field-label">
                New temporary password (min. 8 characters)
              </span>
              <input
                type="password"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                placeholder="Enter temporary password"
                className="rd-input"
              />
            </label>

            <div className="grid gap-2.5 mt-4">
              <button
                type="button"
                disabled={
                  tempPassword.length < 8 ||
                  actionBusyId === resetTarget.staffId
                }
                onClick={() => handlePasswordReset('temp')}
                className="rd-btn rd-btn-full"
              >
                Set temporary password
              </button>
              <button
                type="button"
                disabled={actionBusyId === resetTarget.staffId}
                onClick={() => handlePasswordReset('email')}
                className="rd-btn rd-btn-secondary rd-btn-full"
              >
                Send password reset email
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
