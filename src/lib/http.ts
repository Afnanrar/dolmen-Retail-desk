import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { RepositoryError } from '@/lib/data/demo-store';

export function jsonNoStore(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'CDN-Cache-Control': 'no-store',
      Pragma: 'no-cache',
    },
  });
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof RepositoryError) {
    return jsonNoStore(
      { error: err.message, code: err.code },
      err.status
    );
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return jsonNoStore(
      {
        error: firstIssue?.message || 'Validation failed.',
        code: 'VALIDATION_ERROR',
        fieldErrors: err.flatten().fieldErrors,
      },
      400
    );
  }

  // Never log raw request bodies or sensitive customer PII
  return jsonNoStore(
    {
      error: 'An unexpected server error occurred. Please try again.',
      code: 'INTERNAL_ERROR',
    },
    500
  );
}
