import { NextRequest, NextResponse } from 'next/server';
import { processAwardCoinsServer } from '@/lib/coinServer';
import { CoinRewardReason } from '@/lib/coinRules';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody<{ uid?: string; reason?: string }>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { uid = 'guest_user', reason } = parsed.data;

    if (!reason || typeof reason !== 'string') {
      return NextResponse.json(
        { error: 'Field "reason" is required (order_meal, move_snack, craving_swap, night_checkin).' },
        { status: 400 }
      );
    }

    const result = await processAwardCoinsServer(uid, reason as CoinRewardReason);

    if (!result.success) {
      if (result.capReached) {
        return NextResponse.json(result, { status: 429 }); // Rate limited / daily cap
      }
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    return apiErrorResponse('/api/coins/award', error, 'Server failed to process coin award');
  }
}
