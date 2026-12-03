'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, Lock, Search } from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { RegistrationDetailModal } from '@/components/ui/RegistrationDetailModal';
import { CsvExportConfirmModal } from '@/components/admin/CsvExportConfirmModal';
import { TableSkeleton } from '@/components/ui/Skeletons';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import type { RegistrationRecord, StaffProfile } from '@/types/domain';

interface AdminRecordsClientProps {
  initialRecords: RegistrationRecord[];
  agents: StaffProfile[];
  initialAgentFilter?: string;
  initialQuery?: string;
}

export function AdminRecordsClient({
  initialRecords,
  agents,
  initialAgentFilter = '',
  initialQuery = '',
}: AdminRecordsClientProps) {
  const [records, setRecords] = useState<RegistrationRecord[]>(initialRecords);
  const [query, setQuery] = useState(initialQuery);
  const [agent, setAgent] = useState(initialAgentFilter);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] =
    useState<RegistrationRecord | null>(null);
  const [showExportConfirm, setShowExportConfirm] = useState(false);
  const isFirstRender = useRef(true);

  const buildFilterQueryString = useCallback(() => {
    const sp = new URLSearchParams();
    if (query.trim()) sp.set('q', query.trim());
    if (agent) sp.set('agent', agent);
    if (dateFrom) sp.set('dateFrom', dateFrom);
    if (dateTo) sp.set('dateTo', dateTo);
    return sp.toString();
  }, [agent, dateFrom, dateTo, query]);

  const fetchFiltered = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildFilterQueryString();
      const res = await fetch(`/api/registrations${qs ? `?${qs}` : ''}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load registration records.');
      } else {
        setRecords(data.records as RegistrationRecord[]);
      }
    } catch {
      setError('Network error while searching registrations.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQueryString]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchFiltered();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchFiltered]);

  const exportUrl = `/api/admin/export${buildFilterQueryString() ? `?${buildFilterQueryString()}` : ''}`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="rd-eyebrow">Customer management</div>
          <h1 className="rd-h1 mt-1">Registrations</h1>
          <p className="rd-muted mt-1 text-[12px]">
            Search, review and export campaign records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowExportConfirm(true)}
          className="rd-btn rd-btn-sm"
        >
          <Download size={15} />
          Export filtered CSV
        </button>
      </div>

      <div className="rd-card">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-[250px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, coupon or invoice"
              aria-label="Search customer name, coupon or invoice"
              className="rd-input h-[36px] text-[12px] pl-8"
            />
          </div>

          <select
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            aria-label="Filter by Brand Ambassador"
            className="rd-select h-[36px] w-auto min-w-[130px] text-[12px]"
          >
            <option value="">All agents</option>
            {agents.map((a) => (
              <option key={a.id} value={a.staffCode}>
                {a.staffCode} · {a.fullName}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter from date (Asia/Karachi)"
              className="rd-input h-[36px] w-[138px] text-[12px]"
            />
            <span className="rd-muted text-[11px]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter to date (Asia/Karachi)"
              className="rd-input h-[36px] w-[138px] text-[12px]"
            />
          </div>

          {query || agent || dateFrom || dateTo ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setAgent('');
                setDateFrom('');
                setDateTo('');
              }}
              className="rd-btn rd-btn-ghost rd-btn-sm"
            >
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 mt-5 mb-2.5">
          <b className="text-[13px]">
            {records.length} {records.length === 1 ? 'record' : 'records'}
          </b>
          <span className="text-[10px] tracking-[0.2px] text-[var(--muted)]">
            CNIC masked by default
          </span>
        </div>

        {error ? (
          <div className="rd-notice rd-notice-danger my-3" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : (
          <div className="rd-tablewrap">
            <table className="rd-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>CNIC (masked)</th>
                  <th>Coupon no.</th>
                  <th>Invoice(s)</th>
                  <th>Shopping worth</th>
                  <th>Agent</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center rd-muted py-8">
                      No matching registration records found.
                    </td>
                  </tr>
                ) : (
                  records.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <b className="block">{rec.customerName}</b>
                        <div className="rd-muted text-[10px]">
                          {rec.registrationRef} ·{' '}
                          {formatKarachiDateTime(rec.submittedAt)}
                        </div>
                      </td>
                      <td className="font-mono text-[11px]">
                        {rec.cnicMasked}
                      </td>
                      <td>{rec.couponNo}</td>
                      <td>{rec.invoices.join(', ')}</td>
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
        )}
      </div>

      <div className="rd-notice">
        <Lock size={15} className="shrink-0 mt-0.5" />
        <span>
          CNIC stays masked in the interface by default. Authorized Admin CSV
          exports include full decrypted CNIC numbers, neutralize spreadsheet
          formulas, and record a mandatory audit log entry.
        </span>
      </div>

      <RegistrationDetailModal
        record={selectedRecord}
        canRevealCnic
        onClose={() => setSelectedRecord(null)}
      />

      <CsvExportConfirmModal
        open={showExportConfirm}
        exportUrl={exportUrl}
        scopeSummary={`${records.length} filtered ${records.length === 1 ? 'record' : 'records'}`}
        onClose={() => setShowExportConfirm(false)}
      />
    </>
  );
}
