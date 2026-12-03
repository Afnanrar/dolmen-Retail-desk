import { NextRequest } from 'next/server';
import { requireStaffApi } from '@/lib/auth/session';
import { RepositoryError } from '@/lib/data/demo-store';
import { repository } from '@/lib/data/repository';
import { handleApiError, jsonNoStore } from '@/lib/http';
import { createRegistrationApiSchema } from '@/lib/validation/registration';

export async function GET(request: NextRequest) {
  try {
    const staff = await requireStaffApi(['admin', 'ba'], { allowBearer: true });
    const sp = request.nextUrl.searchParams;

    if (staff.role === 'ba') {
      const requestedAgent = sp.get('agent')?.trim();
      const hasForgedScopeParam =
        Boolean(sp.get('submittedBy')) ||
        Boolean(sp.get('submitted_by')) ||
        Boolean(sp.get('staffId')) ||
        Boolean(sp.get('actorId')) ||
        (typeof requestedAgent === 'string' &&
          requestedAgent.length > 0 &&
          requestedAgent.toUpperCase() !== staff.staffCode.toUpperCase());

      if (hasForgedScopeParam) {
        throw new RepositoryError(
          'FORBIDDEN',
          'Brand Ambassadors may only access their own registration records.',
          403
        );
      }
    }

    const records = await repository.listRegistrations(
      staff,
      {
        query: sp.get('q') ?? undefined,
        agentCode:
          staff.role === 'admin' ? (sp.get('agent') ?? undefined) : undefined,
        dateFrom: sp.get('dateFrom') ?? undefined,
        dateTo: sp.get('dateTo') ?? undefined,
      },
      { allowBearer: true }
    );

    return jsonNoStore({ records, count: records.length });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const staff = await requireStaffApi(['ba', 'admin'], { allowBearer: true });
    const body = await request.json().catch(() => null);
    const parsed = createRegistrationApiSchema.parse(body);

    const result = await repository.createRegistration(
      staff,
      {
        idempotencyKey: parsed.idempotencyKey,
        customerName: parsed.customerName,
        cnic: parsed.cnic,
        email: parsed.email,
        couponNo: parsed.couponNo,
        shoppingWorthPkr: parsed.shoppingWorthPkr,
        invoicesInput: parsed.invoicesInput,
        consentConfirmed: parsed.consentConfirmed,
      },
      { allowBearer: true }
    );

    return jsonNoStore(
      {
        record: result.record,
        wasDuplicateIdempotency: result.wasDuplicateIdempotency,
      },
      result.wasDuplicateIdempotency ? 200 : 201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
