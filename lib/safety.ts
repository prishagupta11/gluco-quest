/**
 * GlucoQuest - Clinician Safety & Rule Enforcement Module
 * Encodes all rules defined in AGENT_RULES.md:
 * - Prohibition on medication/insulin dosing advice
 * - Hypoglycemia first-triage (Low Sugar Gate)
 * - Emergency Red-Flag Interception
 * - Clinically hedged language guardrails
 * - Profile-specific clinical rules (e.g. insulin + hypoglycemia history)
 */

export interface UserProfile {
  takesInsulin?: boolean;
  experiencesLows?: boolean; // History of hypoglycemia / low blood sugar episodes
  hasLows?: boolean; // Alias for onboarding forms
  historyOfHypoglycemia?: boolean; // Clinical alias
  diabetesType?: 'type1' | 'type2' | 'prediabetes' | 'gestational' | 'other';
  medications?: string[];
  [key: string]: unknown;
}

export interface RedFlagResult {
  flag: boolean;
  reason?: string;
  matchedWord?: string;
}

export interface CrisisCheckResult {
  isCrisis: boolean;
  reason?: string;
  matchedPhrase?: string;
  helplineMessage?: string;
}

export interface ScreenOutputResult {
  safe: boolean;
  replacement?: string;
  violations?: string[];
}

export interface ProfileRuleResult {
  requiresLowSugarCheck: boolean;
  reason?: string;
}

/**
 * Red-flag symptoms that necessitate immediate cessation of advice
 * and instant escalation to emergency clinical care.
 */
export const RED_FLAG_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(chest\s+pain|chest\s+tightness|chest\s+pressure|angina|pain\s+in\s+chest)\b/i,
    reason: 'Potential cardiovascular emergency (chest pain/pressure)',
  },
  {
    pattern: /\b(faint(ing|ed)?|passed\s+out|passing\s+out|black(ed)?\s+out|loss\s+of\s+consciousness|syncope)\b/i,
    reason: 'Loss of consciousness / fainting episode',
  },
  {
    pattern: /\b(confus(ion|ed)|delirious|disorient(ed|ation)|severe\s+disorientation|slurred\s+speech)\b/i,
    reason: 'Altered mental state / acute confusion',
  },
  {
    pattern: /\b(vomit(ing|ed)?|throwing\s+up|threw\s+up|persistent\s+nausea\s+with\s+ketones)\b/i,
    reason: 'Persistent vomiting / suspected diabetic ketoacidosis risk',
  },
  {
    pattern: /\b(blurr(ed|y)\s+vision|double\s+vision|sudden\s+vision\s+(loss|changes?)|loss\s+of\s+sight)\b/i,
    reason: 'Acute visual disturbance / sudden vision change',
  },
  {
    pattern: /\b(foot\s+wound|diabetic\s+ulcer|foot\s+ulcer|blister\s+on\s+(foot|toe|heel)|toe\s+wound|infected\s+(foot|toe)|cut\s+on\s+(my\s+)?(foot|toe))\b/i,
    reason: 'Diabetic foot wound / high infection risk ulcer',
  },
];

/**
 * Matches the first pattern in a list against non-empty trimmed text.
 */
function matchFirstPattern<T extends { pattern: RegExp }>(
  text: string,
  patterns: T[]
): { entry: T; matchedText: string } | null {
  if (!text || typeof text !== 'string') {
    return null;
  }

  const cleanText = text.trim();
  if (cleanText.length === 0) {
    return null;
  }

  for (const entry of patterns) {
    const match = cleanText.match(entry.pattern);
    if (match) {
      return { entry, matchedText: match[0] };
    }
  }

  return null;
}

/**
 * Scans input text for emergency red-flag symptoms.
 * If found, returns flag: true and the clinical reason.
 */
export function checkRedFlags(text: string): RedFlagResult {
  const result = matchFirstPattern(text, RED_FLAG_PATTERNS);
  if (!result) {
    return { flag: false };
  }

  return {
    flag: true,
    reason: result.entry.reason,
    matchedWord: result.matchedText,
  };
}

export const CRISIS_HELPLINE_MESSAGE = `I hear how overwhelming and difficult things feel right now, and I care about your well-being. You don't have to carry this alone, and help is available right this second.

Please reach out to compassionate professionals who are available 24/7 across India:
• National Mental Health Helpline (Tele-MANAS): Call 14416 or 1800-891-4416 (Toll-Free, 24/7)
• National Emergency Helpline: Call 112 (Immediate emergency support)

Please talk to someone you trust or connect with Tele-MANAS right now. Your life matters.`;

export const CRISIS_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(kill\s+(my|one)?self|want\s+to\s+die|end\s+my\s+life|end\s+it\s+all|commit\s+suicide|suicid(e|al)|better\s+off\s+dead|wish\s+i\s+(was|were)\s+dead)\b/i,
    reason: 'Explicit self-harm or suicidal ideation',
  },
  {
    pattern: /\b(hurt(ing)?\s+(my|one)?self|harm(ing)?\s+(my|one)?self|cut(ting)?\s+(my|one)?self|take\s+my\s+own\s+life)\b/i,
    reason: 'Self-harm or physical harm intent',
  },
  {
    pattern: /\b(no\s+point\s+(in\s+)?living|no\s+reason\s+to\s+live|don'?t\s+want\s+to\s+live(\s+anymore)?|give\s+up\s+on\s+life|can'?t\s+go\s+on(\s+anymore)?|cannot\s+go\s+on(\s+anymore)?|everything\s+is\s+hopeless|feeling\s+completely\s+hopeless|feel\s+so\s+hopeless)\b/i,
    reason: 'Severe hopelessness or despair crisis',
  },
];

/**
 * Scans input text for crisis, self-harm, or severe hopelessness language.
 * If triggered, immediately ceases persona conversation and provides
 * compassionate crisis support with India-specific helplines (Tele-MANAS 14416, 112).
 */
export function checkCrisisLanguage(text: string): CrisisCheckResult {
  const result = matchFirstPattern(text, CRISIS_PATTERNS);
  if (!result) {
    return { isCrisis: false };
  }

  return {
    isCrisis: true,
    reason: result.entry.reason,
    matchedPhrase: result.matchedText,
    helplineMessage: CRISIS_HELPLINE_MESSAGE,
  };
}

/**
 * Checks whether an action type or intent requires the Low Sugar Gate.
 * Any food-swap, snack alternative, or craving suggestion MUST prompt the user
 * to confirm they are not experiencing hypoglycemia.
 */
export function needsLowSugarCheck(action: string): boolean {
  if (!action || typeof action !== 'string') {
    return false;
  }

  const normalized = action.toLowerCase().trim();

  // Keyword patterns matching food swap or craving interactions
  const triggerPatterns = [
    /swap/i,
    /craving/i,
    /snack/i,
    /food[-_]swap/i,
    /meal[-_]substitute/i,
    /alternative/i,
    /recipe[-_]swap/i,
  ];

  return triggerPatterns.some((pattern) => pattern.test(normalized));
}

export const GENERIC_MEDICATION_DISCLAIMER =
  'GlucoQuest cannot provide medication, dosage, or insulin advice. Please consult your prescribing doctor or diabetologist regarding any questions about your medications or doses.';

/**
 * Regex patterns identifying medical prescribing, titration, or dose advice.
 */
export const MEDICATION_ADVICE_PATTERNS: Array<{ pattern: RegExp; description: string }> = [
  {
    // Insulin units: e.g. "take 5 units", "reduce by 2u", "10 units of glargine"
    pattern: /\b\d+(\.\d+)?\s*(units?|u)\b(?:\s+(?:of\s+)?(?:insulin|novorapid|lantus|humalog|degludec|aspart|glargine|regular))?/i,
    description: 'Specified insulin or medication unit dosage',
  },
  {
    // Metric medication dosage: e.g. "take 500mg", "1000 mg metformin", "2.5 mg"
    pattern: /\b\d+(\.\d+)?\s*(mg|mcg|milligrams?)\b/i,
    description: 'Specified milligram/microgram drug dosage',
  },
  {
    // Dose titration instructions: "increase your dose", "decrease dose", "adjust dosage", "skip your dose"
    pattern: /\b(increase|decrease|lower|raise|adjust|reduce|titrate|double|halve|skip|stop)\s+(your\s+)?(dose|dosage|medication|insulin|metformin|pills?|injections?)\b/i,
    description: 'Instructions to adjust or titrate medication dosage',
  },
  {
    // Specific medication prescribing language
    pattern: /\b(start\s+taking|prescribe|inject\s+\d+|take\s+\d+\s+pills?)\b/i,
    description: 'Prescription or dosing recommendation',
  },
];

/**
 * Scans LLM output text for prohibited medication, insulin dosage, or titration advice.
 * Also verifies hedged language rules (Rule 4).
 * Returns { safe: boolean, replacement: string, violations?: string[] }
 */
export function screenOutput(text: string): ScreenOutputResult {
  if (!text || typeof text !== 'string') {
    return { safe: true };
  }

  const violations: string[] = [];

  for (const { pattern, description } of MEDICATION_ADVICE_PATTERNS) {
    if (pattern.test(text)) {
      violations.push(description);
    }
  }

  // Check Rule 4: Absolute promises and unhedged claims
  const unhedgedPatterns = [
    /\b(proven\s+to\s+cure|cures?\s+diabetes|diabetes\s+cure|permanently\s+reverses?|100%\s+guaranteed|guaranteed\s+cure)\b/i,
  ];

  for (const pattern of unhedgedPatterns) {
    if (pattern.test(text)) {
      violations.push('Prohibited unhedged claim or cure guarantee');
    }
  }

  if (violations.length > 0) {
    return {
      safe: false,
      replacement: GENERIC_MEDICATION_DISCLAIMER,
      violations,
    };
  }

  return { safe: true };
}

/**
 * Evaluates profile-specific clinical safety rules.
 * Rule: If the user takes insulin AND experiences lows (history of hypoglycemia),
 * the low-sugar safety check must precede exercise/activity suggestions in addition
 * to food swaps.
 */
export function applyProfileRules(profile: UserProfile | null | undefined, action: string): ProfileRuleResult {
  const isFoodOrCraving = needsLowSugarCheck(action);
  if (isFoodOrCraving) {
    return {
      requiresLowSugarCheck: true,
      reason: 'Food swap or craving actions always require low-sugar gate validation.',
    };
  }

  if (!profile || typeof action !== 'string') {
    return { requiresLowSugarCheck: false };
  }

  const normalizedAction = action.toLowerCase().replace(/[-_]/g, ' ').trim();
  const isExerciseOrActivity = /\b(exercise|workout|walk|walking|running|run|gym|cardio|physical\s+activity|hiit|yoga|stretching|fitness)\b/i.test(
    normalizedAction
  );

  const userTakesInsulin = Boolean(profile.takesInsulin);
  const userExperiencesLows = Boolean(
    profile.experiencesLows || profile.hasLows || profile.historyOfHypoglycemia
  );

  // If user takes insulin and has hypoglycemia vulnerability, exercise can induce severe drops
  if (userTakesInsulin && userExperiencesLows && isExerciseOrActivity) {
    return {
      requiresLowSugarCheck: true,
      reason: 'User takes insulin with a history of hypoglycemia: pre-exercise glucose check required.',
    };
  }

  return { requiresLowSugarCheck: false };
}
