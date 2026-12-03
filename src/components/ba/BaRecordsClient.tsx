'use client';

import { useMemo, useState } from 'react';
import { Search, Ticket } from 'lucide-react';
import { MobileShell } from '@/components/ba/MobileShell';
import { RegistrationDetailModal } from '@/components/ui/RegistrationDetailModal';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import type { RegistrationRecord, StaffProfile } from '@/types/domain';

interface BaRecordsClientProps {
  staff: StaffProfile;
  initialRecords: RegistrationRecord[];
}

export function BaRecordsClient({
  staff,
  initialRecords,
}: BaRecordsClientProps) {
  const [query, setQuery] = useState('');
  const [selectedRecord, setSelectedRecord] =
    useState<RegistrationRecord | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialRecords;
    return initialRecords.filter((r) =>
      [r.customerName, r.couponNo, r.registrationRef, r.invoices.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [initialRecords, query]);

  return (
    <MobileShell staff={staff} showNav>
      <h1 className="rd-h1">My registrations</h1>
      <p className="rd-muted text-[12px] mt-1 mb-4">
        Your own submitted customer records ({filtered.length}).
      </p>

      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, coupon or invoice"
          aria-label="Search your registrations"
          className="rd-input pl-9"
        />
      </div>

      <div className="rd-card mt-3.5 py-1.5 px-3.5 pb-3">
        {filtered.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-[13px] font-semibold text-[var(--ink)]">
              No matching registrations
            </p>
            <p className="rd-muted text-[11px] mt-1">
              {query
                ? 'Try a different customer name, coupon, or invoice number.'
                : 'Your submitted customer registrations will appear here.'}
            </p>
          </div>
        ) : (
          filtered.map((rec) => (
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
                  {rec.couponNo} · {formatKarachiDateTime(rec.submittedAt)}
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

      <RegistrationDetailModal
        record={selectedRecord}
        canRevealCnic={false}
        onClose={() => setSelectedRecord(null)}
      />
    </MobileShell>
  );
}
