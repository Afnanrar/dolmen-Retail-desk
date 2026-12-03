'use client';

import { Download, ShieldAlert, X } from 'lucide-react';

interface CsvExportConfirmModalProps {
  open: boolean;
  exportUrl: string;
  scopeSummary: string;
  onClose: () => void;
}

export function CsvExportConfirmModal({
  open,
  exportUrl,
  scopeSummary,
  onClose,
}: CsvExportConfirmModalProps) {
  if (!open) return null;

  function handleConfirmDownload() {
    onClose();
    window.location.assign(exportUrl);
  }

  return (
    <div
      className="rd-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-export-warning-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="rd-dialog-card">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e9efed]">
          <div>
            <div className="rd-eyebrow">Confidential export</div>
            <h2 id="csv-export-warning-title" className="rd-h2 mt-1">
              Download customer CSV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export warning"
            className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[#f3f6f5]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="rd-notice rd-notice-danger mt-4" role="note">
          <ShieldAlert size={16} className="shrink-0 mt-0.5" />
          <span>
            This CSV file contains <b>full, unmasked customer CNIC numbers</b>.
            Store it securely, share only with authorized campaign management,
            and delete local copies when no longer needed.
          </span>
        </div>

        <p className="rd-muted text-[12px] mt-3 leading-relaxed">
          Scope: <b className="text-[var(--ink)]">{scopeSummary}</b>. This
          download is not cached and is recorded in the audit log with your
          Administrator identity, timestamp, filters, and record count.
        </p>

        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            type="button"
            className="rd-btn rd-btn-secondary rd-btn-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="rd-btn rd-btn-sm"
            onClick={handleConfirmDownload}
          >
            <Download size={15} />
            Confirm &amp; download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
