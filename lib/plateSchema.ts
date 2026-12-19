import { z } from 'zod';

export const PlateItemSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['fiber', 'protein_fat', 'carb']),
  estCalories: z.coerce.number().min(0),
  confidence: z.coerce.number().min(0).max(1),
});

export const PlateAnalysisSchema = z.object({
  hasFood: z.boolean(),
  items: z.array(PlateItemSchema),
  eatingOrder: z.array(z.string()),
  totalCalories: z.coerce.number().min(0),
  suitabilityNote: z.string(),
});

export type PlateItem = z.infer<typeof PlateItemSchema>;
export type PlateAnalysisResult = z.infer<typeof PlateAnalysisSchema>;

/**
 * Robustly extracts and sanitizes JSON strings from LLM outputs.
 * Handles markdown code fences (```json ... ```), conversational text,
 * preambles/postambles, and trailing commas.
 */
export function extractAndSanitizeJson(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw.trim();

  // 1. Extract block between ```json ... ``` or ``` ... ```
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  } else {
    // 2. If no fence, find outermost { and }
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      text = text.substring(firstBrace, lastBrace + 1);
    }
  }

  // 3. Remove trailing commas before closing braces or brackets (common LLM syntax issue)
  text = text.replace(/,\s*([}\]])/g, '$1');

  return text.trim();
}

export interface ParsePlateResult {
  success: boolean;
  data?: PlateAnalysisResult;
  error?: string;
}

/**
 * Parses and validates raw LLM output against PlateAnalysisSchema with defensive normalization.
 * Guarantees zero 500 runtime exceptions on malformed model outputs.
 */
export function parsePlateAnalysis(raw: string): ParsePlateResult {
  try {
    const cleaned = extractAndSanitizeJson(raw);
    if (!cleaned) {
      return { success: false, error: 'Empty or invalid JSON extracted from model output.' };
    }

    const parsed: unknown = JSON.parse(cleaned);

    // Defensive normalization of items if model outputs minor anomalies
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;

      if (Array.isArray(record.items)) {
        record.items = record.items.map((item: unknown) => {
          if (!item || typeof item !== 'object') return item;
          const itemRecord = item as Record<string, unknown>;

          // Clamp confidence to [0, 1]
          let conf = typeof itemRecord.confidence === 'number' ? itemRecord.confidence : 0.85;
          if (conf > 1) conf = 1;
          if (conf < 0) conf = 0;

          // Ensure non-negative calories
          const cals = Math.max(0, Number(itemRecord.estCalories) || 0);

          return {
            ...itemRecord,
            confidence: conf,
            estCalories: cals,
          };
        });
      }

      // If totalCalories is missing or invalid, compute from items
      if (Array.isArray(record.items)) {
        const calculatedCals = (record.items as Array<{ estCalories?: number }>).reduce(
          (sum, it) => sum + (it?.estCalories || 0),
          0
        );
        if (typeof record.totalCalories !== 'number' || record.totalCalories < 0) {
          record.totalCalories = calculatedCals;
        }
      }

      // Default suitability note if missing
      if (!record.suitabilityNote || typeof record.suitabilityNote !== 'string') {
        record.suitabilityNote =
          'Meal analyzed. Starting with fiber and protein first may help smooth post-meal glucose response.';
      }
    }

    const validation = PlateAnalysisSchema.safeParse(parsed);
    if (validation.success) {
      return { success: true, data: validation.data };
    } else {
      return { success: false, error: validation.error.message };
    }
  } catch (err: unknown) {
    const e = err as Error;
    return { success: false, error: `JSON parsing error: ${e.message}` };
  }
}
