import { describe, it, expect } from 'vitest';
import { COIN_RULES, MOCK_SNACK_CATALOG } from '../coinRules';
import {
  processAwardCoinsServer,
  processRedeemCoinsServer,
  getUserCoinsServer,
  resetMockUserCoins,
} from '../coinServer';

describe('Coin System - Rules, Server-Enforced Daily Caps, and Redemptions', () => {

  describe('Coin Reward Rules', () => {
    it('1. right-order meal awards +20 coins with daily cap of 3', () => {
      expect(COIN_RULES.order_meal.amount).toBe(20);
      expect(COIN_RULES.order_meal.maxDaily).toBe(3);
    });

    it('2. Move Snack (5+ min) awards +50 coins with daily cap of 2', () => {
      expect(COIN_RULES.move_snack.amount).toBe(50);
      expect(COIN_RULES.move_snack.maxDaily).toBe(2);
    });

    it('3. craving swap accepted awards +10 coins with daily cap of 3', () => {
      expect(COIN_RULES.craving_swap.amount).toBe(10);
      expect(COIN_RULES.craving_swap.maxDaily).toBe(3);
    });

    it('4. night check-in awards +10 coins with daily cap of 1', () => {
      expect(COIN_RULES.night_checkin.amount).toBe(10);
      expect(COIN_RULES.night_checkin.maxDaily).toBe(1);
    });
  });

  describe('Server-Enforced Anti-Farming Daily Caps', () => {
    const dailyCapUid = 'cap_test_user_' + Date.now();

    it('5. awards right-order meal for attempts 1, 2, and 3', async () => {
      const res1 = await processAwardCoinsServer(dailyCapUid, 'order_meal');
      expect(res1.success).toBe(true);
      expect(res1.coinsAwarded).toBe(20);
      expect(res1.currentCount).toBe(1);

      const res2 = await processAwardCoinsServer(dailyCapUid, 'order_meal');
      expect(res2.success).toBe(true);
      expect(res2.currentCount).toBe(2);

      const res3 = await processAwardCoinsServer(dailyCapUid, 'order_meal');
      expect(res3.success).toBe(true);
      expect(res3.currentCount).toBe(3);
    });

    it('6. strictly rejects 4th right-order meal on the same day (daily cap = 3)', async () => {
      const res4 = await processAwardCoinsServer(dailyCapUid, 'order_meal');
      expect(res4.success).toBe(false);
      expect(res4.capReached).toBe(true);
      expect(res4.message).toContain('Daily limit reached');
      expect(res4.coinsAwarded).toBeUndefined();
    });

    it('7. strictly limits night check-in to exactly 1 per day', async () => {
      const nightUid = 'night_test_user_' + Date.now();
      const res1 = await processAwardCoinsServer(nightUid, 'night_checkin');
      expect(res1.success).toBe(true);
      expect(res1.coinsAwarded).toBe(10);

      const res2 = await processAwardCoinsServer(nightUid, 'night_checkin');
      expect(res2.success).toBe(false);
      expect(res2.capReached).toBe(true);
    });

    it('8. rejects invalid reward reasons', async () => {
      // @ts-expect-error testing invalid reason
      const res = await processAwardCoinsServer(dailyCapUid, 'arbitrary_hack');
      expect(res.success).toBe(false);
      expect(res.error).toContain('Invalid reward reason');
    });
  });

  describe('Snack Catalog & Mock Voucher Redemption', () => {
    it('9. provides exactly 6 healthy ready-to-eat Indian snacks', () => {
      expect(MOCK_SNACK_CATALOG.length).toBe(6);
      const snackIds = MOCK_SNACK_CATALOG.map((s) => s.id);
      expect(snackIds).toContain('snack_makhana');
      expect(snackIds).toContain('snack_chana');
      expect(snackIds).toContain('snack_seeds');
      expect(snackIds).toContain('snack_methi_crisps');
      expect(snackIds).toContain('snack_nuts');
      expect(snackIds).toContain('snack_jamun_shot');
    });

    it('10. allows redemption when user has sufficient coins and creates voucher', async () => {
      const richUid = 'rich_user_' + Date.now();
      // Earn enough coins for Roasted Makhana (120 coins)
      await processAwardCoinsServer(richUid, 'move_snack'); // +50
      await processAwardCoinsServer(richUid, 'move_snack'); // +50
      // Initial demo bonus = 100, plus 100 = 200 coins

      const redeemRes = await processRedeemCoinsServer(richUid, 'snack_makhana');
      expect(redeemRes.success).toBe(true);
      expect(redeemRes.coinsDeducted).toBe(120);
      expect(redeemRes.voucherCode).toMatch(/^GQ-MAKHANA-[A-Z0-9]+$/);
      expect(redeemRes.snackName).toContain('Makhana');

      // Check balance and ledger
      const userState = await getUserCoinsServer(richUid);
      expect(userState.balance).toBe(200 - 120);
      const lastEntry = userState.history[0];
      expect(lastEntry.type).toBe('redeem');
      expect(lastEntry.amount).toBe(-120);
      expect(lastEntry.voucherCode).toBe(redeemRes.voucherCode);
    });

    it('11. rejects redemption when user has insufficient coins', async () => {
      const poorUid = 'poor_user_' + Date.now();
      // Drain coins by spending or requesting expensive snack (Almonds: 200 coins)
      const redeemRes = await processRedeemCoinsServer(poorUid, 'snack_nuts'); // Costs 200, user starts with 100
      expect(redeemRes.success).toBe(false);
      expect(redeemRes.error).toContain('Insufficient coins');
      expect(redeemRes.voucherCode).toBeUndefined();
    });

    it('12. rejects non-existent snack id', async () => {
      const res = await processRedeemCoinsServer('any_user', 'non_existent_snack');
      expect(res.success).toBe(false);
      expect(res.error).toContain('not found');
    });
  });

  describe('Anti-Tamper & Concurrent Double-Spending Stress Tests', () => {
    it('13. blocks double-spending under rapid concurrent redemption attempts', async () => {
      const attackerUid = 'concurrency_victim_' + Date.now();
      // Roasted Makhana costs 120 coins. Set balance to exactly 120 coins.
      resetMockUserCoins(attackerUid, 120);

      const beforeState = await getUserCoinsServer(attackerUid);
      expect(beforeState.balance).toBe(120);

      // Launch 15 concurrent redemption requests simultaneously
      const concurrentRequests = Array.from({ length: 15 }, () =>
        processRedeemCoinsServer(attackerUid, 'snack_makhana')
      );

      const results = await Promise.all(concurrentRequests);

      const successfulRedemptions = results.filter((r) => r.success);
      const rejectedRedemptions = results.filter((r) => !r.success);

      // Strictly 1 redemption must succeed and exactly 14 must be rejected
      expect(successfulRedemptions.length).toBe(1);
      expect(rejectedRedemptions.length).toBe(14);

      // All 14 rejections must cite insufficient coins
      for (const rej of rejectedRedemptions) {
        expect(rej.error).toContain('Insufficient coins');
      }

      // Final balance must be 0, never negative
      const afterState = await getUserCoinsServer(attackerUid);
      expect(afterState.balance).toBe(0);
    });

    it('14. prevents negative balance deductions', async () => {
      const zeroBalanceUid = 'zero_user_' + Date.now();
      resetMockUserCoins(zeroBalanceUid, 0);

      const res = await processRedeemCoinsServer(zeroBalanceUid, 'snack_makhana');
      expect(res.success).toBe(false);
      expect(res.error).toContain('Insufficient coins');

      const state = await getUserCoinsServer(zeroBalanceUid);
      expect(state.balance).toBe(0);
    });

    it('15. enforces daily caps under rapid concurrent award attempts', async () => {
      const capStressUid = 'cap_stress_user_' + Date.now();
      resetMockUserCoins(capStressUid, 0);

      // move_snack has maxDaily = 2 (+50 coins each)
      // Fire 12 concurrent award requests simultaneously
      const concurrentAwards = Array.from({ length: 12 }, () =>
        processAwardCoinsServer(capStressUid, 'move_snack')
      );

      const results = await Promise.all(concurrentAwards);

      const successfulAwards = results.filter((r) => r.success);
      const cappedAwards = results.filter((r) => !r.success && r.capReached);

      // Exactly 2 must succeed, and 10 must be blocked by daily cap
      expect(successfulAwards.length).toBe(2);
      expect(cappedAwards.length).toBe(10);

      // Total balance must be exactly 100 (2 * 50), not 600!
      const afterState = await getUserCoinsServer(capStressUid);
      expect(afterState.balance).toBe(100);
    });
  });
});
