import { NextRequest, NextResponse } from 'next/server';
import { getAgentAuditLogs, clearAgentAuditLogs } from '@/lib/agent/orchestrator';
import { apiErrorResponse } from '@/lib/apiUtils';

export async function GET(req: NextRequest) {
  try {
    const uid = req.nextUrl.searchParams.get('uid') || undefined;
    const logs = getAgentAuditLogs(uid);
    return NextResponse.json({ success: true, logs });
  } catch (error: unknown) {
    return apiErrorResponse('/api/agent/logs', error, 'Failed to retrieve agent logs');
  }
}

export async function DELETE() {
  try {
    clearAgentAuditLogs();
    return NextResponse.json({ success: true, message: 'Agent logs cleared' });
  } catch (error: unknown) {
    return apiErrorResponse('/api/agent/logs', error, 'Failed to clear logs');
  }
}
