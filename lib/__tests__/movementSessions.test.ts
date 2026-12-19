import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logMovementSession } from '../movementSessions';
import * as coinsModule from '../coins';

vi.mock('../firebase', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  addDoc: vi.fn().mockResolvedValue({ id: 'mock_firestore_session_id' }),
  serverTimestamp: vi.fn().mockReturnValue('mock_timestamp'),
}));

describe('logMovementSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('logs session data and triggers awardCoins for move_snack', async () => {
    const awardSpy = vi.spyOn(coinsModule, 'awardCoins').mockResolvedValue({
      success: true,
      coinsAwarded: 50,
      newTotal: 150,
      action: 'move_snack',
    });

    const result = await logMovementSession('user_abc', {
      reps: 12,
      ducks: 8,
      durationSeconds: 60,
      score: 340,
      coinsCollected: 14,
    });

    expect(awardSpy).toHaveBeenCalledWith('user_abc', 'move_snack');
    expect(result.success).toBe(true);
    expect(result.coinResult.coinsAwarded).toBe(50);
  });
});
