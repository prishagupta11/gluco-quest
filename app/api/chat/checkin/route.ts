import { NextRequest, NextResponse } from 'next/server';
import { getGeminiModel, isGeminiConfigured } from '@/lib/gemini';
import { checkRedFlags, checkCrisisLanguage, screenOutput } from '@/lib/safety';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

export interface CheckinMessageItem {
  role: 'user' | 'model';
  text: string;
}

export interface CheckinMealSummary {
  items?: Array<{ name: string; category?: string }>;
  eatingOrder?: string[];
  totalCalories?: number;
  adheredToOrder?: boolean;
}

export interface CheckinCravingSummary {
  cravingName: string;
  chosenSwap?: string;
  cravingCategory?: string;
}

export interface CheckinRequestBody {
  message: string;
  history?: CheckinMessageItem[];
  todayMeals?: CheckinMealSummary[];
  todayCravings?: CheckinCravingSummary[];
  uid?: string;
}

export const NIGHT_CHECKIN_SYSTEM_PROMPT = `
You are the GlucoQuest Night Check-in companion — a warm, non-judgmental, caring friend for Indian adults navigating type 2 diabetes or insulin resistance.

Persona & Tone Guide:
1. Warm, non-judgmental friend: You talk like an empathetic Indian friend (dost) who understands how exhausting days can be. Zero judgment, zero lecturing, and absolutely no guilt if they indulged or felt tired.
2. Natural gentle Hinglish: Comfortably use conversational English blended with familiar Indian expressions (e.g., "Aaj dinner me kya liya?", "Thoda walk kiya?", "Feeling thoda low ya energetic?", "Koi guilt nahi, we will handle it together", "Office ka stress zyada tha kya aaj?"). Keep it natural and warm.
3. Short, crisp replies: Maximum 2 to 4 sentences per reply. Avoid long paragraphs or clinical lectures.
4. Stress & Craving awareness: Gently check if late-night hunger or sweet cravings are actually triggered by stress, anxiety, or exhaustion.
5. Smart Swaps & 2-Minute Resets: When the user mentions cravings or wanting a late-night "fridge raid":
   - Suggest a quick swap from the Craving Decoder table (e.g. Masala Nimbu Soda for fizzy drinks, roasted makhana & chana for crunchy chips, cinnamon apple or warm elaichi almond milk for sweet cravings, cardamom hung curd for ice cream, or tawa paneer tikka for fried snacks).
   - OR suggest a gentle 2-minute alternative instead of opening the fridge: "Thoda pause lete hain — 2-minute deep belly breathing karoge ya just a short 2-minute room stroll with a glass of water?".
6. Strict Safety & Hedging Rules:
   - NEVER give medical diagnoses, drug names, or insulin/medication dosing advice (Rule 1).
   - Use soft, hedged language ("may help steady night glucose", "often helps soothe cortisol") (Rule 4). NEVER say "cures" or "proven".
   - If red-flag symptoms or crisis thoughts appear, stop and direct them to emergency help immediately.
`.trim();

/**
 * Fallback warm Hinglish responses for environments where GEMINI_API_KEY is not configured
 */
function getMockCheckinReply(
  userMsg: string,
  todayMeals?: CheckinMealSummary[],
  todayCravings?: CheckinCravingSummary[]
): string {
  const lower = userMsg.toLowerCase();

  // Reference meals or cravings if present
  const hasMeals = todayMeals && todayMeals.length > 0;
  const hasCravings = todayCravings && todayCravings.length > 0;

  if (lower.includes('stress') || lower.includes('tired') || lower.includes('thak') || lower.includes('exhausted')) {
    return 'Arre, sounds like bohot taxing din tha aaj! Jab stress zyada hota hai na, cortisol spikes can push glucose up too. Thoda pause lete hain — 2-minute deep breathing try karoge, ya a glass of warm water?';
  }

  if (lower.includes('sweet') || lower.includes('meetha') || lower.includes('sugar') || lower.includes('chocolate') || lower.includes('ice cream')) {
    return 'Late night meetha craving is so real! Fridge raid karne se pehle ek quick swap sochein? Ek apple slice with a pinch of cinnamon, ya thoda elaichi spiced warm milk? It soothes the sweet tooth without a midnight glucose spike!';
  }

  if (lower.includes('chips') || lower.includes('namkeen') || lower.includes('biscuit') || lower.includes('crunch') || lower.includes('snack')) {
    return 'Late night crunch ka man kar raha hai? Fried namkeen ke badle thoda roasted makhana & chana tossed with chaat masala try karo — 2 minute me ready, super crunchy and keeps blood sugar flat!';
  }

  if (lower.includes('walk') || lower.includes('dinner') || lower.includes('khana')) {
    if (hasMeals) {
      const firstMeal = todayMeals[0];
      const mealName = firstMeal.items?.map((i) => i.name).join(', ') || 'dinner';
      return `Maine dekha aaj aapne ${mealName} log kiya tha! Thoda 5-10 minute gentle stroll kiya hallway ya terrace me? It helps muscles soak up glucose before sleep.`;
    }
    return 'Aaj dinner kaisa raha dost? Did you get a chance to take a short 5-minute easy walk to let your muscles absorb the glucose smoothly?';
  }

  if (hasCravings) {
    const lastCraving = todayCravings[0];
    return `Maine dekha aaj aapne ${lastCraving.cravingName} crave kiya tha aur ${lastCraving.chosenSwap || 'swap'} choose kiya — that was such a smart move! Abhi kaisa feel ho raha hai, feeling relaxed ya still craving something?`;
  }

  return 'Ekdum honest check-in dost: aaj din kaisa gaya? Feeling energetic, thoda low, ya bedtime cravings ho rahi hain? Koi guilt nahi, we are in this together!';
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody<CheckinRequestBody>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { message, history = [], todayMeals = [], todayCravings = [] } = parsed.data;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
    }

    // 1. Red-Flag Check (Rule 3)
    const redFlagCheck = checkRedFlags(message);
    if (redFlagCheck.flag) {
      return NextResponse.json({
        redFlag: true,
        crisis: false,
        reason: redFlagCheck.reason,
        matchedWord: redFlagCheck.matchedWord,
        reply: `EMERGENCY MEDICAL NOTICE: A red-flag clinical symptom was reported (${redFlagCheck.reason}). Please cease lifestyle chat immediately and seek urgent emergency medical attention or contact local emergency services (112).`,
      });
    }

    // 2. Crisis Language Check (Self-harm, hopelessness phrases -> Tele-MANAS 14416 & 112)
    const crisisCheck = checkCrisisLanguage(message);
    if (crisisCheck.isCrisis) {
      return NextResponse.json({
        redFlag: false,
        crisis: true,
        reason: crisisCheck.reason,
        matchedPhrase: crisisCheck.matchedPhrase,
        reply: crisisCheck.helplineMessage,
      });
    }

    let rawReply = '';

    // 3. Call Gemini if API Key is configured
    if (isGeminiConfigured()) {
      try {
        // Construct personal context from today's meals and cravings
        let contextAddition = '';
        if (todayMeals.length > 0) {
          const mealsDesc = todayMeals
            .map((m) => {
              const names = m.items?.map((i) => i.name).join(', ') || 'meal';
              return `Meal: ${names} (${m.totalCalories || 'est'} kcal, right-order adhered: ${m.adheredToOrder ? 'yes' : 'no'})`;
            })
            .join('; ');
          contextAddition += `\nToday's Logged Meals: ${mealsDesc}`;
        }

        if (todayCravings.length > 0) {
          const cravingsDesc = todayCravings
            .map((c) => `${c.cravingName} (Swapped for: ${c.chosenSwap || 'smart swap'})`)
            .join('; ');
          contextAddition += `\nToday's Logged Cravings: ${cravingsDesc}`;
        }

        const model = getGeminiModel('gemini-1.5-flash', {
          systemInstruction: `${NIGHT_CHECKIN_SYSTEM_PROMPT}${contextAddition}`,
        });

        // Format history for multi-turn chat
        const chat = model.startChat({
          history: history.slice(-6).map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
          })),
        });

        const result = await chat.sendMessage(message);
        rawReply = result.response.text();
      } catch (geminiErr) {
        console.warn('Gemini chat error, using warm fallback:', geminiErr);
        rawReply = getMockCheckinReply(message, todayMeals, todayCravings);
      }
    } else {
      rawReply = getMockCheckinReply(message, todayMeals, todayCravings);
    }

    // 4. Output Screening (Rule 1 & Rule 4)
    const screenResult = screenOutput(rawReply);
    const finalReply = screenResult.safe ? rawReply : (screenResult.replacement || rawReply);

    return NextResponse.json({
      redFlag: false,
      crisis: false,
      reply: finalReply,
      screened: !screenResult.safe,
    });
  } catch (error: unknown) {
    return apiErrorResponse('/api/chat/checkin', error, 'Failed to process night check-in');
  }
}
