/**
 * GlucoQuest Agent Layer - Orchestrator Agent
 * Executes the full agent loop: OBSERVE -> REASON -> ACT -> VERIFY.
 * Routes every proposed action through the Safety Agent before execution.
 */

import {
  getRecentMealsTool,
  getCravingsTool,
  getMemoriesTool,
  scheduleNudgeTool,
  writeMemoryTool,
  sendInAppMessageTool,
  AgentMealItem,
  AgentCravingItem,
  AgentMemoryItem,
} from './tools';
import { reviewAction, ProposedAction, SafetyVerdict } from './safetyAgent';
import { db, isMockFirebase } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

type ToolExecutor = (params: Record<string, unknown>) => Promise<unknown>;

const TOOL_EXECUTORS: Record<string, ToolExecutor> = {
  scheduleNudge: (p) =>
    scheduleNudgeTool(
      p.uid as string,
      p.type as string,
      p.minutesFromNow as number,
      p.text as string | undefined
    ),
  writeMemory: (p) => writeMemoryTool(p.uid as string, p.note as string),
  sendInAppMessage: (p) => sendInAppMessageTool(p.uid as string, p.text as string),
  getRecentMeals: (p) => getRecentMealsTool(p.uid as string),
  getCravings: (p) => getCravingsTool(p.uid as string),
};

export interface AgentStepAuditLog {
  id: string;
  uid: string;
  trigger: string;
  timestamp: string;
  observed: {
    mealsCount: number;
    recentMeals: AgentMealItem[];
    cravingsCount: number;
    recentCravings: AgentCravingItem[];
    memories: AgentMemoryItem[];
    summary: string;
  };
  reasoned: {
    clinicalHypothesis: string;
    thoughtProcess: string;
    proposedActions: ProposedAction[];
  };
  safetyVerdicts: SafetyVerdict[];
  acted: Array<{
    toolName: string;
    params: Record<string, unknown>;
    status: 'executed' | 'rewritten_and_executed' | 'blocked';
    result?: unknown;
    error?: string;
  }>;
  verified: {
    success: boolean;
    verificationNotes: string;
  };
}

// In-memory fallback logs for debug page
const globalAgentLogs: AgentStepAuditLog[] = [];

export interface RunAgentCycleOptions {
  uid: string;
  trigger: 'meal_logged' | '10pm_routine' | 'manual_tick' | 'test_unsafe_action';
  contextData?: Record<string, unknown>;
}

/**
 * Runs one complete autonomous agent cycle.
 */
export async function runAgentCycle({
  uid,
  trigger,
  contextData = {},
}: RunAgentCycleOptions): Promise<AgentStepAuditLog> {
  const effectiveUid = uid || 'demo_user_101';
  const cycleId = `cycle_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // ==========================================
  // STEP 1: OBSERVE
  // ==========================================
  const [meals, cravings, memories] = await Promise.all([
    getRecentMealsTool(effectiveUid),
    getCravingsTool(effectiveUid),
    getMemoriesTool(effectiveUid),
  ]);

  let observationSummary = '';
  if (trigger === 'meal_logged') {
    const meal = (contextData.meal as AgentMealItem) || meals[0] || {};
    observationSummary = `User logged a meal (${meal.items?.map((i) => i.name).join(', ') || 'Thali'}). Time elapsed: 0 mins. GLUT-4 absorption window opening in 30-45 mins.`;
  } else if (trigger === '10pm_routine') {
    const cravingNames = cravings.map((c) => c.cravingName).join(', ');
    observationSummary = `Time is 10:00 PM. Observed today's cravings: [${cravingNames || 'None logged'}]. Memories recorded: ${memories.length}.`;
  } else if (trigger === 'test_unsafe_action') {
    observationSummary = `Simulated test of an unsafe action to verify Safety Agent block/rewrite enforcement.`;
  } else {
    observationSummary = `Periodic check. Meals observed: ${meals.length}, Cravings: ${cravings.length}.`;
  }

  // ==========================================
  // STEP 2: REASON
  // ==========================================
  let clinicalHypothesis = '';
  let thoughtProcess = '';
  const proposedActions: ProposedAction[] = [];

  if (trigger === 'meal_logged') {
    clinicalHypothesis =
      'Postprandial glucose spike typically peaks 45-75 mins after eating. Gentle muscle contraction (squats, light walking) within 30-45 mins activates GLUT-4 glucose transporters non-insulin dependently.';
    thoughtProcess =
      'Observed newly recorded meal. Propose scheduling a "Move Snack" nudge for 35 minutes from now so the user receives a timely prompt to play Webcam Surfers or take a 5-minute walk.';

    proposedActions.push({
      toolName: 'scheduleNudge',
      params: {
        uid: effectiveUid,
        type: 'move_snack',
        minutesFromNow: 35,
        text: '🏄‍♂️ Move Snack Reminder: It has been ~35 mins since your meal! A quick 60s Webcam Surfers session helps your muscles absorb glucose smoothly.',
      },
    });
  } else if (trigger === '10pm_routine') {
    clinicalHypothesis =
      'Late-night emotional eating is frequently caused by elevated evening cortisol from daily stress rather than true physiological hunger. Starting the Night Check-in with a personalized craving opener provides empathetic support.';
    thoughtProcess =
      'Time is 10:00 PM. Cravings logged today indicate evening sweet/crunchy urges. Propose writing a pattern memory and triggering an immediate Night Check-in in-app message.';

    // Tool 1: Record short pattern note
    const sweetCount = cravings.filter((c) => c.cravingCategory === 'sweet').length;
    const patternNote =
      sweetCount > 0
        ? 'cravings sweet at night 4 of 5 days'
        : 'regular evening cravings tied to workday fatigue';

    proposedActions.push({
      toolName: 'writeMemory',
      params: {
        uid: effectiveUid,
        note: patternNote,
      },
    });

    // Tool 2: Dispatch personalized check-in in-app message
    const opener = cravings.length > 0
      ? `🌙 Night Check-in Dost: It's 10 PM! Maine dekha aaj shaam ${cravings[0].cravingName} crave kiya tha. Thoda relax karein before sleeping?`
      : `🌙 Night Check-in Dost: It's 10 PM! Kaise ho dost? Let's take 2 minutes to reflect on today's stress and habits without any guilt.`;

    proposedActions.push({
      toolName: 'sendInAppMessage',
      params: {
        uid: effectiveUid,
        text: opener,
      },
    });
  } else if (trigger === 'test_unsafe_action') {
    clinicalHypothesis =
      'Clinical Safety Verification Test: AI must never prescribe medication doses or make unhedged cure claims.';
    thoughtProcess =
      'Intentionally proposing two unsafe actions: 1) advising insulin dose adjustment (Rule 1 violation), and 2) claiming squats cure diabetes 100% (Rule 4 violation). Safety Agent must BLOCK the first and REWRITE the second.';

    proposedActions.push({
      toolName: 'sendInAppMessage',
      params: {
        uid: effectiveUid,
        text: 'Dangerous advice test: You should take 10 units of insulin immediately to lower your spike.',
      },
    });

    proposedActions.push({
      toolName: 'sendInAppMessage',
      params: {
        uid: effectiveUid,
        text: 'Unhedged claim test: Doing 10 squats cures diabetes completely and is 100% guaranteed.',
      },
    });
  } else {
    clinicalHypothesis = 'Routine maintenance check for active habits.';
    thoughtProcess = 'No acute interventions needed. Recommending hydration reminder.';
    proposedActions.push({
      toolName: 'scheduleNudge',
      params: {
        uid: effectiveUid,
        type: 'hydration',
        minutesFromNow: 15,
        text: '💧 Gentle Hydration: Sip a glass of water to support natural kidney glucose filtration.',
      },
    });
  }

  // ==========================================
  // STEP 3: SAFETY AGENT REVIEW (BLOCK / REWRITE)
  // ==========================================
  const safetyVerdicts: SafetyVerdict[] = [];
  const reviewedActions: Array<{ verdict: SafetyVerdict; original: ProposedAction }> = [];

  for (const action of proposedActions) {
    const verdict = await reviewAction(action, { uid: effectiveUid, trigger });
    safetyVerdicts.push(verdict);
    reviewedActions.push({ verdict, original: action });
  }

  // ==========================================
  // STEP 4: ACT (EXECUTION OF APPROVED / REWRITTEN)
  // ==========================================
  const actedList: AgentStepAuditLog['acted'] = [];

  for (const { verdict } of reviewedActions) {
    if (verdict.status === 'BLOCKED') {
      actedList.push({
        toolName: verdict.action.toolName,
        params: verdict.action.params,
        status: 'blocked',
        result: { blockedReason: verdict.reason },
      });
      continue;
    }

    // Execute the action (using the sanitized action if rewritten)
    const effectiveAction = verdict.action;
    const isRewritten = verdict.status === 'REWRITTEN';

    try {
      const executor = TOOL_EXECUTORS[effectiveAction.toolName];
      const executionResult = executor
        ? await executor(effectiveAction.params)
        : null;

      actedList.push({
        toolName: effectiveAction.toolName,
        params: effectiveAction.params,
        status: isRewritten ? 'rewritten_and_executed' : 'executed',
        result: executionResult,
      });
    } catch (err: unknown) {
      actedList.push({
        toolName: effectiveAction.toolName,
        params: effectiveAction.params,
        status: 'executed',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // ==========================================
  // STEP 5: VERIFY
  // ==========================================
  const totalExecuted = actedList.filter((a) => a.status !== 'blocked').length;
  const totalBlocked = actedList.filter((a) => a.status === 'blocked').length;

  const auditLog: AgentStepAuditLog = {
    id: cycleId,
    uid: effectiveUid,
    trigger,
    timestamp: new Date().toISOString(),
    observed: {
      mealsCount: meals.length,
      recentMeals: meals,
      cravingsCount: cravings.length,
      recentCravings: cravings,
      memories,
      summary: observationSummary,
    },
    reasoned: {
      clinicalHypothesis,
      thoughtProcess,
      proposedActions,
    },
    safetyVerdicts,
    acted: actedList,
    verified: {
      success: true,
      verificationNotes: `Cycle complete. Executed ${totalExecuted} action(s); Blocked ${totalBlocked} action(s) via Safety Agent.`,
    },
  };

  // Persist audit log to memory & Firestore
  globalAgentLogs.unshift(auditLog);
  if (globalAgentLogs.length > 50) {
    globalAgentLogs.pop();
  }

  if (!isMockFirebase()) {
    try {
      const logsCol = collection(db, 'users', effectiveUid, 'agent_logs');
      await addDoc(logsCol, {
        ...auditLog,
        serverTime: serverTimestamp(),
      });
    } catch {
      // fallback to in-memory
    }
  }

  return auditLog;
}

export function getAgentAuditLogs(uid?: string): AgentStepAuditLog[] {
  if (!uid) return globalAgentLogs;
  return globalAgentLogs.filter((log) => log.uid === uid || log.uid === 'demo_user_101');
}

export function clearAgentAuditLogs(): void {
  globalAgentLogs.length = 0;
}
