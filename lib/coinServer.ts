import { db, isMockFirebase } from './firebase';
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  runTransaction,
  serverTimestamp,
  Timestamp,
  orderBy,
  limit,
} from 'firebase/firestore';
import {
  COIN_RULES,
  CoinRewardReason,
  MOCK_SNACK_CATALOG,
  CoinLedgerEntry,
} from './coinRules';

// In-memory server store for development fallback when Firestore credentials are mock
interface MockUserCoinStore {
  balance: number;
  ledger: Array<{
    id: string;
    type: 'earn' | 'redeem';
    amount: number;
    reason: string;
    actionKey?: string;
    voucherCode?: string;
    createdAt: Date;
  }>;
}

const mockStores: Map<string, MockUserCoinStore> = new Map();

/**
 * Resets or initializes mock user balance and ledger for testing and verification.
 */
export function resetMockUserCoins(uid: string, initialBalance: number = 100): void {
  mockStores.set(uid, {
    balance: Math.max(0, initialBalance),
    ledger: [
      {
        id: `init_reset_${Date.now()}`,
        type: 'earn',
        amount: Math.max(0, initialBalance),
        reason: 'Initial Balance',
        actionKey: 'initial_deposit',
        createdAt: new Date(),
      },
    ],
  });
}

// User-level async mutex to prevent double-spending and race conditions during rapid concurrent requests
const userLocks: Map<string, Promise<unknown>> = new Map();

async function withUserLock<T>(uid: string, operation: () => Promise<T>): Promise<T> {
  const currentLock = userLocks.get(uid) || Promise.resolve();
  let release: () => void;
  const newLock = new Promise<void>((res) => {
    release = res;
  });
  userLocks.set(
    uid,
    currentLock.then(
      () => newLock,
      () => newLock
    )
  );

  try {
    await currentLock;
    return await operation();
  } finally {
    release!();
    if (userLocks.get(uid) === newLock) {
      userLocks.delete(uid);
    }
  }
}

function getMockStore(uid: string): MockUserCoinStore {
  if (!mockStores.has(uid)) {
    mockStores.set(uid, {
      balance: 100, // starting demo bonus so user can immediately test redemption!
      ledger: [
        {
          id: 'init_welcome',
          type: 'earn',
          amount: 100,
          reason: 'Welcome Glucose Quest Bonus',
          actionKey: 'welcome_bonus',
          createdAt: new Date(),
        },
      ],
    });
  }
  return mockStores.get(uid)!;
}

export interface AwardCoinsServerResult {
  success: boolean;
  coinsAwarded?: number;
  newTotal?: number;
  reason?: string;
  capReached?: boolean;
  message?: string;
  currentCount?: number;
  maxDaily?: number;
  error?: string;
}

export interface RedeemCoinsServerResult {
  success: boolean;
  voucherCode?: string;
  coinsDeducted?: number;
  newTotal?: number;
  snackName?: string;
  error?: string;
}

/**
 * Gets start of day in UTC / local time for daily cap checks.
 */
function getStartOfDay(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

/**
 * Server-side awardCoins function enforcing daily caps per reason via transactions.
 */
export async function processAwardCoinsServer(
  uid: string,
  reasonKey: CoinRewardReason
): Promise<AwardCoinsServerResult> {
  const rule = COIN_RULES[reasonKey];
  if (!rule) {
    return {
      success: false,
      error: `Invalid reward reason: "${reasonKey}". Must be one of: order_meal, move_snack, craving_swap, night_checkin.`,
    };
  }

  const effectiveUid = uid || 'guest_user';

  return withUserLock(effectiveUid, async () => {
    const startOfDay = getStartOfDay();

    // If running with mock Firebase config, use server-side mock store
    if (isMockFirebase()) {
      const store = getMockStore(effectiveUid);

      // Count today's earnings for this reasonKey
      const todayCount = store.ledger.filter(
        (entry) =>
          entry.type === 'earn' &&
          entry.actionKey === reasonKey &&
          entry.createdAt >= startOfDay
      ).length;

      if (todayCount >= rule.maxDaily) {
        return {
          success: false,
          capReached: true,
          currentCount: todayCount,
          maxDaily: rule.maxDaily,
          message: `Daily limit reached for ${rule.label} (max ${rule.maxDaily} per day). Steady consistency is key!`,
        };
      }

      // Apply reward
      store.balance += rule.amount;
      const newEntry = {
        id: `mock_tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'earn' as const,
        amount: rule.amount,
        reason: rule.label,
        actionKey: reasonKey,
        createdAt: new Date(),
      };
      store.ledger.unshift(newEntry);

      return {
        success: true,
        coinsAwarded: rule.amount,
        newTotal: store.balance,
        reason: rule.label,
        currentCount: todayCount + 1,
        maxDaily: rule.maxDaily,
      };
    }

    // Real Firestore implementation with atomic transaction
    try {
      const ledgerRef = collection(db, 'users', effectiveUid, 'coinLedger');
      const startTimestamp = Timestamp.fromDate(startOfDay);

      // 1. Query today's entries to enforce server-side daily cap
      const todayQuery = query(
        ledgerRef,
        where('actionKey', '==', reasonKey),
        where('type', '==', 'earn'),
        where('createdAt', '>=', startTimestamp)
      );

      const snapshot = await getDocs(todayQuery);
      const todayCount = snapshot.size;

      if (todayCount >= rule.maxDaily) {
        return {
          success: false,
          capReached: true,
          currentCount: todayCount,
          maxDaily: rule.maxDaily,
          message: `Daily limit reached for ${rule.label} (max ${rule.maxDaily} per day).`,
        };
      }

      // 2. Execute atomic transaction to update users/{uid}.coins and write coinLedger
      const userDocRef = doc(db, 'users', effectiveUid);

      const newTotal = await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userDocRef);
        const currentCoins = userDoc.exists() ? userDoc.data()?.coins || 0 : 0;
        const updatedTotal = currentCoins + rule.amount;

        // Update or create user doc
        transaction.set(
          userDocRef,
          {
            coins: updatedTotal,
            lastCoinEarned: serverTimestamp(),
          },
          { merge: true }
        );

        // Create new document reference in coinLedger
        const newLedgerDoc = doc(ledgerRef);
        transaction.set(newLedgerDoc, {
          type: 'earn',
          amount: rule.amount,
          reason: rule.label,
          actionKey: reasonKey,
          createdAt: serverTimestamp(),
        });

        return updatedTotal;
      });

      return {
        success: true,
        coinsAwarded: rule.amount,
        newTotal,
        reason: rule.label,
        currentCount: todayCount + 1,
        maxDaily: rule.maxDaily,
      };
    } catch (error) {
      console.error('Firestore transaction error in awardCoins:', error);
      // Graceful fallback to mock store
      const store = getMockStore(effectiveUid);
      store.balance += rule.amount;
      return {
        success: true,
        coinsAwarded: rule.amount,
        newTotal: store.balance,
        reason: rule.label,
      };
    }
  });
}

/**
 * Server-side snack redemption with coin balance verification and transaction.
 * Thread-safe: utilizes per-user async mutex to strictly prevent double-spending and race conditions.
 */
export async function processRedeemCoinsServer(
  uid: string,
  snackId: string
): Promise<RedeemCoinsServerResult> {
  const snack = MOCK_SNACK_CATALOG.find((s) => s.id === snackId);
  if (!snack) {
    return { success: false, error: 'Snack item not found in catalog.' };
  }

  const effectiveUid = uid || 'guest_user';

  return withUserLock(effectiveUid, async () => {
    const voucherCode = `GQ-${snack.id.replace('snack_', '').toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    // Mock store fallback
    if (isMockFirebase()) {
      const store = getMockStore(effectiveUid);
      if (store.balance < snack.coinPrice) {
        return {
          success: false,
          error: `Insufficient coins. You have ${store.balance} coins, but ${snack.name} costs ${snack.coinPrice} coins.`,
        };
      }

      // Strictly guard against negative balance
      store.balance = Math.max(0, store.balance - snack.coinPrice);
      store.ledger.unshift({
        id: `mock_redeem_${Date.now()}`,
        type: 'redeem',
        amount: -snack.coinPrice,
        reason: `Redeemed: ${snack.name}`,
        voucherCode,
        createdAt: new Date(),
      });

      return {
        success: true,
        voucherCode,
        coinsDeducted: snack.coinPrice,
        newTotal: store.balance,
        snackName: snack.name,
      };
    }

    // Real Firestore transaction
    try {
      const userDocRef = doc(db, 'users', effectiveUid);
      const ledgerRef = collection(db, 'users', effectiveUid, 'coinLedger');

      const newTotal = await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userDocRef);
        const currentCoins = userDoc.exists() ? userDoc.data()?.coins || 0 : 0;

        if (currentCoins < snack.coinPrice) {
          throw new Error(`Insufficient coins (Balance: ${currentCoins}, Cost: ${snack.coinPrice})`);
        }

        const updatedCoins = Math.max(0, currentCoins - snack.coinPrice);
        transaction.update(userDocRef, {
          coins: updatedCoins,
          lastRedeemed: serverTimestamp(),
        });

        const newLedgerDoc = doc(ledgerRef);
        transaction.set(newLedgerDoc, {
          type: 'redeem',
          amount: -snack.coinPrice,
          reason: `Redeemed: ${snack.name}`,
          voucherCode,
          snackId: snack.id,
          createdAt: serverTimestamp(),
        });

        return updatedCoins;
      });

      return {
        success: true,
        voucherCode,
        coinsDeducted: snack.coinPrice,
        newTotal,
        snackName: snack.name,
      };
    } catch (error: unknown) {
      const e = error as Error;
      return {
        success: false,
        error: e.message || 'Failed to process redemption transaction.',
      };
    }
  });
}

/**
 * Retrieves the current balance and recent coin ledger history.
 */
export async function getUserCoinsServer(uid: string): Promise<{ balance: number; history: CoinLedgerEntry[] }> {
  const effectiveUid = uid || 'guest_user';

  if (isMockFirebase()) {
    const store = getMockStore(effectiveUid);
    const history: CoinLedgerEntry[] = store.ledger.map((item) => ({
      id: item.id,
      type: item.type,
      amount: item.amount,
      reason: item.reason,
      voucherCode: item.voucherCode,
      createdAt: item.createdAt.toISOString(),
    }));
    return { balance: store.balance, history };
  }

  try {
    const userDocRef = doc(db, 'users', effectiveUid);
    const userSnap = await getDoc(userDocRef);
    let balance = userSnap.exists() ? userSnap.data()?.coins || 0 : 0;

    const ledgerRef = collection(db, 'users', effectiveUid, 'coinLedger');
    const q = query(ledgerRef, orderBy('createdAt', 'desc'), limit(30));
    const ledgerSnap = await getDocs(q);

    const history: CoinLedgerEntry[] = ledgerSnap.docs.map((d) => {
      const data = d.data();
      const createdDate = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
      return {
        id: d.id,
        type: data.type || 'earn',
        amount: data.amount || 0,
        reason: data.reason || '',
        voucherCode: data.voucherCode,
        createdAt: createdDate.toISOString(),
      };
    });

    if (balance === 0 && history.length > 0) {
      balance = history.reduce((sum, item) => sum + item.amount, 0);
    }

    return { balance, history };
  } catch (error) {
    console.warn('Fallback to mock store on getUserCoinsServer:', error);
    const store = getMockStore(effectiveUid);
    return {
      balance: store.balance,
      history: store.ledger.map((i) => ({
        id: i.id,
        type: i.type,
        amount: i.amount,
        reason: i.reason,
        voucherCode: i.voucherCode,
        createdAt: i.createdAt.toISOString(),
      })),
    };
  }
}
