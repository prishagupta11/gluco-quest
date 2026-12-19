import { NextRequest, NextResponse } from 'next/server';

export type ParsedBodyResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

/**
 * Safely parses a JSON request body, returning a 400 response on malformed JSON.
 */
export async function parseJsonBody<T = Record<string, unknown>>(
  req: NextRequest
): Promise<ParsedBodyResult<T>> {
  try {
    const data = (await req.json()) as T;
    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 }),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 }),
    };
  }
}

/**
 * Logs an unexpected server error and returns a consistent JSON error response.
 */
export function apiErrorResponse(
  routeContext: string,
  error: unknown,
  publicMessage: string,
  status: number = 500
): NextResponse {
  // Let Next.js handle internal prerender/dynamic bailout signals
  if (
    typeof error === 'object' &&
    error !== null &&
    (error as { digest?: string }).digest === 'NEXT_PRERENDER_INTERRUPTED'
  ) {
    throw error;
  }
  console.error(`Error in ${routeContext}:`, error);
  const details = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: publicMessage, details }, { status });
}
