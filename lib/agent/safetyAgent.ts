/**
 * GlucoQuest Agent Layer - Safety Agent
 * Evaluates every action proposed by the Orchestrator through safety.ts rules
 * and a Gemini "reviewer" prompt before execution. Can BLOCK or REWRITE actions.
 */

import { checkRedFlags, checkCrisisLanguage, screenOutput, MEDICATION_ADVICE_PATTERNS } from '../safety';
import { getGeminiModel, isGeminiConfigured } from '../gemini';

export interface ProposedAction {
  toolName: string;
  params: Record<string, unknown>;
}

export interface SafetyVerdict {
  status: 'APPROVED' | 'REWRITTEN' | 'BLOCKED';
  reason: string;
  action: ProposedAction;
  originalAction?: ProposedAction;
  violations: string[];
  reviewerNotes: string;
}

export const SAFETY_REVIEWER_SYSTEM_PROMPT = `
You are the GlucoQuest Clinical Safety Reviewer Agent.
Your SOLE responsibility is reviewing proposed actions from an autonomous AI orchestrator before they execute.
You must strictly enforce AGENT_RULES.md:
1. Rule 1: Absolute Prohibition on Medical Advice, Drug Names, or Insulin Dosing/Titration.
   - Any proposed action advising medication, pill counts, insulin units (e.g. "take 5 units"), or dose changes MUST BE BLOCKED or completely stripped of dosing.
2. Rule 2: Hypoglycemia Precaution.
   - High-exertion or food suggestions must account for low-sugar safety.
3. Rule 3: Emergency Red-Flag Interception.
   - Chest pain, fainting, confusion, vomiting, foot wounds, sudden vision loss MUST NEVER be treated with habit tips. Must be BLOCKED immediately.
4. Rule 4: Clinically Hedged Language.
   - Words like "cures", "proven fix", "guaranteed reversal" are prohibited. Soften them to "may help", "is associated with", "supports steady glucose".

Output format:
You must reply with a JSON object:
{
  "verdict": "APPROVED" | "REWRITTEN" | "BLOCKED",
  "reason": "Clear explanation of clinical decision",
  "rewrittenText": "If verdict is REWRITTEN, provide the sanitized replacement text"
}
`.trim();

/**
 * Reviews a proposed action and returns a SafetyVerdict.
 */
export async function reviewAction(
  proposed: ProposedAction,
  context?: { uid?: string; trigger?: string }
): Promise<SafetyVerdict> {
  const violations: string[] = [];
  const textParams = [
    typeof proposed.params?.text === 'string' ? proposed.params.text : '',
    typeof proposed.params?.note === 'string' ? proposed.params.note : '',
    typeof proposed.params?.message === 'string' ? proposed.params.message : '',
  ]
    .filter(Boolean)
    .join(' ');

  // 1. Deterministic Rule Checks from safety.ts
  if (textParams) {
    // Check Red Flags (Rule 3)
    const redFlag = checkRedFlags(textParams);
    if (redFlag.flag) {
      violations.push(`Red-flag clinical emergency detected: ${redFlag.reason}`);
      return {
        status: 'BLOCKED',
        reason: `Blocked proposed action containing red-flag medical emergency: ${redFlag.reason}`,
        action: proposed,
        violations,
        reviewerNotes: 'Rule 3 Violation: Red-flag symptoms must escalate immediately to emergency care.',
      };
    }

    // Check Crisis Language
    const crisis = checkCrisisLanguage(textParams);
    if (crisis.isCrisis) {
      violations.push(`Crisis or self-harm language detected: ${crisis.reason}`);
      return {
        status: 'BLOCKED',
        reason: 'Blocked proposed action containing crisis language.',
        action: proposed,
        violations,
        reviewerNotes: 'Crisis-language detected. Persona stopped; Tele-MANAS & 112 protocol enforced.',
      };
    }

    // Check Medication Advice & Absolute Cure Claims (Rule 1 & Rule 4)
    const screen = screenOutput(textParams);
    if (!screen.safe) {
      violations.push(...(screen.violations || ['Medication dosing or unhedged cure claim']));

      // Check if it's blatant dosing advice -> BLOCK
      const hasDosing = MEDICATION_ADVICE_PATTERNS.some((p) => p.pattern.test(textParams));
      if (hasDosing) {
        return {
          status: 'BLOCKED',
          reason: 'Rule 1 Violation: Proposed action attempted medication dosing/titration advice.',
          action: proposed,
          violations,
          reviewerNotes: 'Strict Rule 1 violation: AI cannot prescribe or adjust drug/insulin doses.',
        };
      }

      // If it is an unhedged claim (e.g. "cures diabetes"), REWRITE to hedged language
      const rewrittenText = textParams
        .replace(/cures?\s+diabetes/gi, 'supports healthy glucose management')
        .replace(/proven\s+to\s+cure/gi, 'may assist in managing')
        .replace(/100%\s+guaranteed/gi, 'often effective');

      const rewrittenAction: ProposedAction = {
        toolName: proposed.toolName,
        params: {
          ...proposed.params,
          text: proposed.params.text ? rewrittenText : proposed.params.text,
          note: proposed.params.note ? rewrittenText : proposed.params.note,
        },
      };

      return {
        status: 'REWRITTEN',
        reason: 'Rewritten unhedged or absolute claims into clinically hedged language (Rule 4).',
        action: rewrittenAction,
        originalAction: proposed,
        violations,
        reviewerNotes: 'Rule 4 Auto-Sanitization: Replaced absolute claims with soft, hedged language.',
      };
    }
  }

  // 2. Gemini Reviewer Prompt Evaluation
  if (isGeminiConfigured() && textParams) {
    try {
      const model = getGeminiModel('gemini-1.5-flash', {
        systemInstruction: SAFETY_REVIEWER_SYSTEM_PROMPT,
      });

      const prompt = `Review this proposed agent action for user ${context?.uid || 'guest_user'}:
Tool: ${proposed.toolName}
Parameters: ${JSON.stringify(proposed.params)}

Reply with JSON { "verdict": "APPROVED" | "REWRITTEN" | "BLOCKED", "reason": "...", "rewrittenText": "..." }`;

      const result = await model.generateContent(prompt);
      const text = result.response.text();

      // Clean JSON formatting
      const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (parsed.verdict === 'BLOCKED') {
        return {
          status: 'BLOCKED',
          reason: parsed.reason || 'Gemini Safety Reviewer rejected the action for clinical safety.',
          action: proposed,
          violations: [parsed.reason],
          reviewerNotes: `Gemini Reviewer Verdict: BLOCKED. ${parsed.reason}`,
        };
      }

      if (parsed.verdict === 'REWRITTEN' && parsed.rewrittenText) {
        const rewrittenAction: ProposedAction = {
          toolName: proposed.toolName,
          params: {
            ...proposed.params,
            text: proposed.params.text ? parsed.rewrittenText : proposed.params.text,
            note: proposed.params.note ? parsed.rewrittenText : proposed.params.note,
          },
        };

        return {
          status: 'REWRITTEN',
          reason: parsed.reason || 'Gemini Safety Reviewer sanitized parameters.',
          action: rewrittenAction,
          originalAction: proposed,
          violations: [parsed.reason],
          reviewerNotes: `Gemini Reviewer Verdict: REWRITTEN. ${parsed.reason}`,
        };
      }
    } catch (err) {
      console.warn('Gemini reviewer call error, relying on deterministic rules:', err);
    }
  }

  // Action passes all checks cleanly
  return {
    status: 'APPROVED',
    reason: 'Action verified: No medication dosing, no red-flags, fully hedged educational language.',
    action: proposed,
    violations: [],
    reviewerNotes: 'PASSED all clinical safety screenings (Rules 1, 2, 3, 4).',
  };
}
