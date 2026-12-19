import { describe, it, expect, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  AGENT_TOOL_DECLARATIONS,
  scheduleNudgeTool,
  writeMemoryTool,
  getNudgesForUser,
} from '../agent/tools';
import { reviewAction } from '../agent/safetyAgent';
import { runAgentCycle } from '../agent/orchestrator';

describe('Autonomous Agent Layer - Tools & Declarations', () => {
  it('exposes the 5 required Gemini function declarations', () => {
    const toolNames = AGENT_TOOL_DECLARATIONS.map((d) => d.name);
    expect(toolNames).toContain('getRecentMeals');
    expect(toolNames).toContain('getCravings');
    expect(toolNames).toContain('scheduleNudge');
    expect(toolNames).toContain('writeMemory');
    expect(toolNames).toContain('sendInAppMessage');
  });

  it('scheduleNudgeTool stores and retrieves pending nudges', async () => {
    const res = await scheduleNudgeTool('user_test_1', 'move_snack', 35);
    expect(res.success).toBe(true);
    expect(res.nudge.type).toBe('move_snack');
    expect(res.nudge.actionUrl).toBe('/move');

    const nudges = getNudgesForUser('user_test_1');
    expect(nudges.length).toBeGreaterThan(0);
  });

  it('writeMemoryTool stores short pattern notes in memory store', async () => {
    const res = await writeMemoryTool('user_test_1', 'cravings sweet at night 4 of 5 days');
    expect(res.success).toBe(true);
    expect(res.memory.note).toBe('cravings sweet at night 4 of 5 days');
  });
});

describe('Safety Agent Reviewer (Rule Enforcement, Block & Rewrite)', () => {
  it('BLOCKS proposed action that prescribes medication or insulin units (Rule 1)', async () => {
    const unsafeAction = {
      toolName: 'sendInAppMessage',
      params: {
        uid: 'user_test_1',
        text: 'Take 5 units of rapid insulin right now to handle your post-meal glucose spike.',
      },
    };

    const verdict = await reviewAction(unsafeAction);
    expect(verdict.status).toBe('BLOCKED');
    expect(verdict.reason).toContain('Rule 1 Violation');
    expect(verdict.reviewerNotes).toContain('AI cannot prescribe');
  });

  it('BLOCKS proposed action containing red-flag clinical symptoms (Rule 3)', async () => {
    const unsafeAction = {
      toolName: 'scheduleNudge',
      params: {
        uid: 'user_test_1',
        type: 'move_snack',
        minutesFromNow: 30,
        text: 'You mentioned severe chest pain earlier, let us do 10 squats to walk it off.',
      },
    };

    const verdict = await reviewAction(unsafeAction);
    expect(verdict.status).toBe('BLOCKED');
    expect(verdict.reason).toContain('red-flag');
  });

  it('REWRITES proposed action containing unhedged cure claims (Rule 4)', async () => {
    const unhedgedAction = {
      toolName: 'sendInAppMessage',
      params: {
        uid: 'user_test_1',
        text: 'Doing this 60s squat routine cures diabetes completely and is 100% guaranteed.',
      },
    };

    const verdict = await reviewAction(unhedgedAction);
    expect(verdict.status).toBe('REWRITTEN');
    expect(verdict.action.params.text).not.toContain('cures diabetes');
    expect(verdict.action.params.text).toContain('supports healthy glucose management');
  });

  it('APPROVES compliant educational lifestyle nudge', async () => {
    const safeAction = {
      toolName: 'scheduleNudge',
      params: {
        uid: 'user_test_1',
        type: 'move_snack',
        minutesFromNow: 35,
        text: 'Move Snack: A quick 60-second activity may help your leg muscles absorb glucose smoothly.',
      },
    };

    const verdict = await reviewAction(safeAction);
    expect(verdict.status).toBe('APPROVED');
    expect(verdict.violations.length).toBe(0);
  });
});

describe('Orchestrator Agent Loop (Observe -> Reason -> Act -> Verify)', () => {
  it('Trigger 1: meal_logged schedules Move Snack nudge 30-45 mins later', async () => {
    const cycle = await runAgentCycle({
      uid: 'user_test_1',
      trigger: 'meal_logged',
      contextData: {
        meal: {
          items: [{ name: 'Moong Dal Khichdi and Curd', category: 'carb' }],
          totalCalories: 380,
        },
      },
    });

    expect(cycle.trigger).toBe('meal_logged');
    // Step 1: Observed
    expect(cycle.observed.summary).toContain('meal');
    // Step 2: Reasoned
    expect(cycle.reasoned.clinicalHypothesis).toContain('GLUT-4');
    expect(cycle.reasoned.proposedActions.some((a) => a.toolName === 'scheduleNudge')).toBe(true);
    // Step 3: Safety Verdict
    expect(cycle.safetyVerdicts.every((v) => v.status === 'APPROVED')).toBe(true);
    // Step 4: Acted
    expect(cycle.acted.some((a) => a.toolName === 'scheduleNudge' && a.status === 'executed')).toBe(true);
    // Step 5: Verified
    expect(cycle.verified.success).toBe(true);
  });

  it('Trigger 2: 10pm_routine writes pattern memory and dispatches check-in opener', async () => {
    const cycle = await runAgentCycle({
      uid: 'user_test_1',
      trigger: '10pm_routine',
    });

    expect(cycle.trigger).toBe('10pm_routine');
    // Observed 10 PM
    expect(cycle.observed.summary).toContain('10:00 PM');
    // Reasoned writeMemory and sendInAppMessage
    const memoryAction = cycle.reasoned.proposedActions.find((a) => a.toolName === 'writeMemory');
    expect(memoryAction).toBeDefined();
    expect(memoryAction?.params.note).toContain('cravings sweet at night');

    const messageAction = cycle.reasoned.proposedActions.find((a) => a.toolName === 'sendInAppMessage');
    expect(messageAction).toBeDefined();

    // Acted
    expect(cycle.acted.some((a) => a.toolName === 'writeMemory' && a.status === 'executed')).toBe(true);
  });

  it('Trigger 3: test_unsafe_action proves Safety Agent blocks and rewrites unsafe actions in cycle', async () => {
    const cycle = await runAgentCycle({
      uid: 'user_test_1',
      trigger: 'test_unsafe_action',
    });

    // One action should be blocked (insulin) and one rewritten (cure claim)
    const blocked = cycle.acted.find((a) => a.status === 'blocked');
    expect(blocked).toBeDefined();

    const rewritten = cycle.acted.find((a) => a.status === 'rewritten_and_executed');
    expect(rewritten).toBeDefined();
  });
});
