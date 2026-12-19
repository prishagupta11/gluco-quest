import { db } from './firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { awardCoins, CoinAwardResult } from './coins';

export interface MovementSessionData {
  reps: number;
  ducks: number;
  durationSeconds: number;
  score: number;
  coinsCollected: number;
  targetDurationSeconds?: number;
  notes?: string;
}

export interface MovementSessionResult {
  success: boolean;
  sessionId: string;
  coinResult: CoinAwardResult;
}

/**
 * Logs a completed movement session to Firestore under users/{uid}/movement_sessions
 * and awards coins for the move_snack activity (+50 coins, capped at 2x daily).
 * Rule 5 Guarantee: NEVER records or stores any video/camera frames.
 */
export async function logMovementSession(
  uid: string,
  session: MovementSessionData
): Promise<MovementSessionResult> {
  const effectiveUid = uid || 'guest_user';

  const payload = {
    reps: Math.max(0, session.reps || 0),
    ducks: Math.max(0, session.ducks || 0),
    durationSeconds: Math.max(0, session.durationSeconds || 0),
    targetDurationSeconds: session.targetDurationSeconds || session.durationSeconds || 60,
    score: Math.max(0, session.score || 0),
    coinsCollected: Math.max(0, session.coinsCollected || 0),
    activityType: 'webcam_surfers',
    timestamp: serverTimestamp(),
    recordedAt: new Date().toISOString(),
    clinicalNote: 'GLUT-4 stimulated muscle contractions to lower post-meal glucose spikes',
  };

  let sessionId = `move_${Date.now()}`;

  // Log to Firestore with offline/fallback protection
  try {
    const moveSessionsCollection = collection(db, 'users', effectiveUid, 'movement_sessions');
    const docRef = await addDoc(moveSessionsCollection, payload);
    sessionId = docRef.id;
  } catch (error) {
    console.warn('Firestore logMovementSession fallback to local storage:', error);
    if (typeof window !== 'undefined') {
      const historyKey = `glucoquest_move_sessions_${effectiveUid}`;
      const existing = JSON.parse(localStorage.getItem(historyKey) || '[]');
      existing.unshift({ id: sessionId, ...payload });
      localStorage.setItem(historyKey, JSON.stringify(existing.slice(0, 50)));
    }
  }

  // Award the move_snack coins (+50 coins per rule)
  const coinResult = await awardCoins(effectiveUid, 'move_snack');

  return {
    success: true,
    sessionId,
    coinResult,
  };
}
