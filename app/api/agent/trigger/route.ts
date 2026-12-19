import { NextRequest, NextResponse } from 'next/server';
import { runAgentCycle, RunAgentCycleOptions } from '@/lib/agent/orchestrator';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

export async function POST(req: NextRequest) {
  try {
    // Enforce authorization if AGENT_TRIGGER_SECRET or CRON_SECRET is configured
    const authHeader = req.headers.get('authorization');
    const triggerSecret = process.env.AGENT_TRIGGER_SECRET || process.env.CRON_SECRET;
    if (triggerSecret && authHeader !== `Bearer ${triggerSecret}`) {
      return NextResponse.json({ error: 'Unauthorized: Invalid trigger authorization' }, { status: 401 });
    }

    const parsed = await parseJsonBody<{
      uid?: string;
      trigger?: RunAgentCycleOptions['trigger'];
      contextData?: Record<string, unknown>;
    }>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { uid = 'demo_user_101', trigger = 'manual_tick', contextData = {} } = parsed.data;

    const log = await runAgentCycle({
      uid,
      trigger,
      contextData,
    });

    return NextResponse.json({
      success: true,
      log,
    });
  } catch (error: unknown) {
    return apiErrorResponse('/api/agent/trigger', error, 'Failed to run agent cycle');
  }
}
