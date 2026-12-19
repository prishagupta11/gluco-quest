import { NextRequest, NextResponse } from 'next/server';
import { runAgentCycle } from '@/lib/agent/orchestrator';
import { apiErrorResponse } from '@/lib/apiUtils';

export async function GET(req: NextRequest) {
  try {
    // Enforce authorization if CRON_SECRET is configured
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized: Invalid cron secret' }, { status: 401 });
    }

    const currentHour = new Date().getHours();
    const isNightCheckinTime = currentHour === 22 || req.nextUrl.searchParams.get('force') === '10pm';

    const trigger = isNightCheckinTime ? '10pm_routine' : 'manual_tick';
    const log = await runAgentCycle({
      uid: 'demo_user_101',
      trigger,
    });

    return NextResponse.json({
      success: true,
      trigger,
      logSummary: log.verified.verificationNotes,
    });
  } catch (error: unknown) {
    return apiErrorResponse('/api/cron/agent-tick', error, 'Cron agent-tick failed');
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
