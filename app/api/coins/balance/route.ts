import { NextRequest, NextResponse } from 'next/server';
import { getUserCoinsServer } from '@/lib/coinServer';
import { apiErrorResponse } from '@/lib/apiUtils';

export async function GET(req: NextRequest) {
  try {
    const uid = req.nextUrl.searchParams.get('uid') || 'guest_user';

    const data = await getUserCoinsServer(uid);
    return NextResponse.json(data, { status: 200 });
  } catch (error: unknown) {
    return apiErrorResponse('/api/coins/balance', error, 'Failed to retrieve coin balance');
  }
}
