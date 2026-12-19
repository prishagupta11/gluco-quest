import { NextRequest, NextResponse } from 'next/server';
import { processRedeemCoinsServer } from '@/lib/coinServer';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody<{ uid?: string; snackId?: string }>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { uid = 'guest_user', snackId } = parsed.data;

    if (!snackId || typeof snackId !== 'string') {
      return NextResponse.json(
        { error: 'Field "snackId" is required.' },
        { status: 400 }
      );
    }

    const result = await processRedeemCoinsServer(uid, snackId);

    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    return apiErrorResponse('/api/coins/redeem', error, 'Server failed to process snack redemption');
  }
}
