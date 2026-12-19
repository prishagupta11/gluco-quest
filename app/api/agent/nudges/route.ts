import { NextRequest, NextResponse } from 'next/server';
import { getNudgesForUser, dismissNudge } from '@/lib/agent/tools';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

export async function GET(req: NextRequest) {
  try {
    const uid = req.nextUrl.searchParams.get('uid') || 'demo_user_101';
    const allNudges = getNudgesForUser(uid);
    // Return active, non-dismissed nudges
    const activeNudges = allNudges.filter((n) => !n.dismissed);
    return NextResponse.json({ success: true, nudges: activeNudges });
  } catch (error: unknown) {
    return apiErrorResponse('/api/agent/nudges', error, 'Failed to retrieve nudges');
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody<{ uid?: string; nudgeId?: string }>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { uid = 'demo_user_101', nudgeId } = parsed.data;
    if (nudgeId) {
      dismissNudge(uid, nudgeId);
    }
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return apiErrorResponse('/api/agent/nudges', error, 'Failed to dismiss nudge');
  }
}
