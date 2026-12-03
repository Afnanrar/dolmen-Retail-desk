'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import { StatusPill } from '@/components/ui/StatusPill';
import type { RegistrationRecord } from '@/types/domain';

interface RegistrationDetailModalProps {
  record: RegistrationRecord | null;
  canRevealCnic?: boolean;
  onClose: () => void;
}

export function RegistrationDetailModal({
  record,
  canRevealCnic = false,
  onClose,
}: RegistrationDetailModalProps) {
  const [revealedCnic, setRevealedCnic] = useState<string | null>(null);
  const [revealLoading, setRevealLoading] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  useEffect(() => {
    setRevealedCnic(null);
    setRevealError(null);
    setRevealLoading(false);
  }, [record?.id]);

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record) return null;

  async function handleRevealToggle() {
    if (!record) return;
    if (revealedCnic) {
      setRevealedCnic(null);
      return;
    }

    setRevealLoading(true);
    setRevealError(null);
    try {
      const res = await fetch(
        `/api/admin/registrations/${encodeURIComponent(record.id)}/reveal-cnic`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) {
        setRevealError(data.error || 'Unable to reveal CNIC.');
      } else {
        setRevealedCnic(data.cnic);
      }
    } catch {
      setRevealError('Network error while decrypting CNIC.');
    } finally {
      setRevealLoading(false);
    }
  }

  return (
    <div
      className="rd-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="rd-dialog-card">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e9efed]">
          <div>
            <div className="rd-eyebrow">Registration detail</div>
            <h2 id="reg-detail-title" className="rd-h2 mt-1">
              {record.registrationRef}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill label="Submitted" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration details"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[#f3f6f5]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="mt-2">
          <div className="rd-review-line">
            <span className="rd-muted">Customer</span>
            <b className="text-right break-words">{record.customerName}</b>
          </div>
          <div className="rd-review-line items-center">
            <span className="rd-muted">CNIC</span>
            <div className="flex items-center gap-2">
              <b className="font-mono text-[12px]">
                {revealedCnic ?? record.cnicMasked}
              </b>
              {canRevealCnic ? (
                <button
                  type="button"
                  onClick={handleRevealToggle}
                  disabled={revealLoading}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--teal)] bg-[var(--mint)] px-2 py-1 rounded-md"
                >
                  {revealedCnic ? <EyeOff size={12} /> : <Eye size={12} />}
                  {revealLoading
                    ? 'Decrypting...'
                    : revealedCnic
                      ? 'Mask'
                      : 'Reveal'}
                </button>
              ) : null}
            </div>
          </div>
          {revealError ? (
            <div className="rd-error-text py-1 text-right">{revealError}</div>
          ) : null}
          <div className="rd-review-line">
            <span className="rd-muted">Email</span>
            <b className="text-right break-all">{record.email}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Coupon no.</span>
            <b>{record.couponNo}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Invoice(s)</span>
            <b className="text-right break-words">
              {record.invoices.join(', ')}
            </b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Shopping worth</span>
            <b>{formatPkr(record.shoppingWorthPkr)}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Agent</span>
            <b>
              {record.submittedByCode} · {record.submittedByName}
            </b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Submitted at</span>
            <b>{formatKarachiDateTime(record.submittedAt)}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Consent</span>
            <b className="text-[var(--teal)]">Confirmed</b>
          </div>
        </div>

        <div className="rd-notice mt-4">
          <Lock size={14} className="shrink-0 mt-0.5" />
          <span>
            {canRevealCnic
              ? 'CNIC is encrypted at rest (AES-256-GCM). Every admin reveal event is recorded in the audit log.'
              : 'Submitted records are read-only and linked to your assigned staff account.'}
          </span>
        </div>
      </div>
    </div>
  );
}
