import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { repository } from '@/lib/data/repository';
import { getKarachiDateKey } from '@/lib/format';
import { handleApiError } from '@/lib/http';
import { buildRegistrationsCsv } from '@/lib/security/csv';

export async function GET(request: NextRequest) {
  try {
    const admin = await requireStaffApi(['admin']);
    const sp = request.nextUrl.searchParams;

    const filter = {
      query: sp.get('q') ?? undefined,
      agentCode: sp.get('agent') ?? undefined,
      dateFrom: sp.get('dateFrom') ?? undefined,
      dateTo: sp.get('dateTo') ?? undefined,
    };

    // Decrypts CNICs strictly on the server after verifying active Admin session
    // and records a mandatory audit_logs entry (with zero plaintext CNIC logged).
    const records = await repository.exportRegistrationsForAdminCsv(
      admin,
      filter
    );

    const csv = buildRegistrationsCsv(records);
    const stamp = getKarachiDateKey(new Date());
    const filename = `retail-desk-registrations-${stamp}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        'CDN-Cache-Control': 'no-store',
        Pragma: 'no-cache',
        Expires: '0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
