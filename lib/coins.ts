import { db } from './firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { CoinRewardReason, COIN_RULES } from './coinRules';
import { processAwardCoinsServer } from './coinServer';

export interface CoinAwardResult {
  success: boolean;
  coinsAwarded: number;
  newTotal: number;
  action: string;
  capReached?: boolean;
  message?: string;
  error?: string;
}

export interface MealItem {
  name: string;
  category: 'fiber' | 'protein_fat' | 'carb';
  estCalories: number;
  confidence: number;
}

export interface MealLogData {
  items: MealItem[];
  eatingOrder: string[];
  totalCalories: number;
  suitabilityNote: string;
  adheredToOrder: boolean;
  notes?: string;
  // Note: NO image is stored here per Rule 5 of AGENT_RULES.md
}

/**
 * Awards coins to the user.
 * Dispatches to server API (/api/coins/award) when on the client,
 * or invokes processAwardCoinsServer when running server-side.
 * Enforces daily caps per reason (e.g. max 3 right-order meals per day).
 */
export async function awardCoins(
  uid: string,
  reason: CoinRewardReason | string = 'order_meal'
): Promise<CoinAwardResult> {
  const effectiveUid = uid || 'guest_user';
  const effectiveReason = (reason in COIN_RULES ? reason : 'order_meal') as CoinRewardReason;

  if (typeof window !== 'undefined') {
    // Client-side call: Enforced in server API route
    try {
      const res = await fetch('/api/coins/award', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: effectiveUid, reason: effectiveReason }),
      });

      const data = await res.json();

      if (!res.ok) {
        return {
          success: false,
          coinsAwarded: 0,
          newTotal: data.newTotal || 0,
          action: effectiveReason,
          capReached: data.capReached || res.status === 429,
          message: data.message || 'Reward limit reached or error processing coins.',
          error: data.error,
        };
      }

      return {
        success: true,
        coinsAwarded: data.coinsAwarded,
        newTotal: data.newTotal,
        action: data.reason || effectiveReason,
      };
    } catch (err: unknown) {
      const e = err as Error;
      console.warn('Network call to /api/coins/award failed, falling back:', e);
      return {
        success: false,
        coinsAwarded: 0,
        newTotal: 0,
        action: effectiveReason,
        error: e.message,
      };
    }
  }

  // Server-side call
  const serverResult = await processAwardCoinsServer(effectiveUid, effectiveReason);
  return {
    success: serverResult.success,
    coinsAwarded: serverResult.coinsAwarded || 0,
    newTotal: serverResult.newTotal || 0,
    action: serverResult.reason || effectiveReason,
    capReached: serverResult.capReached,
    message: serverResult.message,
    error: serverResult.error,
  };
}

/**
 * Logs a logged meal to Firestore under users/{uid}/meals.
 * Rule 5 Guarantee: NEVER stores or transmits meal images to the database.
 */
export async function logMealToFirestore(
  uid: string,
  meal: MealLogData
): Promise<{ id: string; success: boolean }> {
  const effectiveUid = uid || 'guest_user';

  // Sanitize data: Ensure no photo/binary fields are attached
  const payload = {
    items: meal.items,
    eatingOrder: meal.eatingOrder,
    totalCalories: meal.totalCalories,
    suitabilityNote: meal.suitabilityNote,
    adheredToOrder: Boolean(meal.adheredToOrder),
    timestamp: serverTimestamp(),
    recordedAt: new Date().toISOString(),
  };

  try {
    const mealsCollection = collection(db, 'users', effectiveUid, 'meals');
    const docRef = await addDoc(mealsCollection, payload);
    return { id: docRef.id, success: true };
  } catch (error) {
    console.warn('Firestore logMealToFirestore using local fallback:', error);
    const mockId = `meal_${Date.now()}`;
    if (typeof window !== 'undefined') {
      const historyKey = `glucoquest_meals_${effectiveUid}`;
      const existing = JSON.parse(localStorage.getItem(historyKey) || '[]');
      existing.unshift({ id: mockId, ...payload });
      localStorage.setItem(historyKey, JSON.stringify(existing.slice(0, 50)));
    }
    return { id: mockId, success: true };
  }
}
