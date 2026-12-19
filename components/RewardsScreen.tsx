'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  MOCK_SNACK_CATALOG,
  COIN_RULES,
  SnackCatalogItem,
  CoinLedgerEntry,
  CoinRewardReason,
} from '@/lib/coinRules';
import CoinEarnAnimation from './CoinEarnAnimation';

interface RewardsScreenProps {
  uid?: string;
}

export function RewardsScreen({ uid = 'demo_user_101' }: RewardsScreenProps) {
  const [balance, setBalance] = useState<number>(0);
  const [history, setHistory] = useState<CoinLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [awardingReason, setAwardingReason] = useState<string | null>(null);
  const [lastVoucher, setLastVoucher] = useState<{
    code: string;
    snackName: string;
    coinsDeducted: number;
  } | null>(null);
  const [statusNotification, setStatusNotification] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  // Coin animation trigger
  const [animationData, setAnimationData] = useState<{
    amount: number;
    reason: string;
    show: boolean;
  }>({ amount: 0, reason: '', show: false });

  // Fetch balance and ledger history
  const fetchCoinsData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/coins/balance?uid=${encodeURIComponent(uid)}`);
      if (res.ok) {
        const data = await res.json();
        setBalance(data.balance || 0);
        setHistory(data.history || []);
      }
    } catch (err) {
      console.warn('Failed to fetch coins data:', err);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    let isMounted = true;
    async function init() {
      try {
        const res = await fetch(`/api/coins/balance?uid=${encodeURIComponent(uid)}`);
        if (res.ok && isMounted) {
          const data = await res.json();
          setBalance(data.balance || 0);
          setHistory(data.history || []);
        }
      } catch (err) {
        console.warn('Failed to fetch coins data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    init();
    return () => {
      isMounted = false;
    };
  }, [uid]);

  // Handle Awarding Coins (Client dispatches to server API)
  const handleAwardTest = async (reasonKey: CoinRewardReason) => {
    setAwardingReason(reasonKey);
    setStatusNotification(null);

    try {
      const res = await fetch('/api/coins/award', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, reason: reasonKey }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatusNotification({
          type: 'warning',
          message: data.message || data.error || 'Daily reward cap reached.',
        });
      } else {
        setBalance(data.newTotal);
        setAnimationData({
          amount: data.coinsAwarded,
          reason: data.reason,
          show: true,
        });
        setStatusNotification({
          type: 'success',
          message: `+${data.coinsAwarded} Coins added for ${data.reason}! (${data.currentCount}/${data.maxDaily} used today)`,
        });
        fetchCoinsData();
      }
    } catch (err: unknown) {
      const e = err as Error;
      setStatusNotification({ type: 'error', message: e.message || 'Network error awarding coins.' });
    } finally {
      setAwardingReason(null);
    }
  };

  // Handle Snack Redemption
  const handleRedeemSnack = async (snack: SnackCatalogItem) => {
    if (balance < snack.coinPrice) {
      setStatusNotification({
        type: 'warning',
        message: `You need ${snack.coinPrice - balance} more coins to redeem ${snack.name}.`,
      });
      return;
    }

    setRedeemingId(snack.id);
    setStatusNotification(null);

    try {
      const res = await fetch('/api/coins/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, snackId: snack.id }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatusNotification({
          type: 'error',
          message: data.error || 'Failed to redeem snack.',
        });
      } else {
        setBalance(data.newTotal);
        setLastVoucher({
          code: data.voucherCode,
          snackName: data.snackName,
          coinsDeducted: data.coinsDeducted,
        });
        setStatusNotification({
          type: 'success',
          message: `Successfully redeemed ${data.snackName}! Voucher generated.`,
        });
        fetchCoinsData();
      }
    } catch (err: unknown) {
      const e = err as Error;
      setStatusNotification({ type: 'error', message: e.message || 'Network error during redemption.' });
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div className="w-full max-w-[390px] mx-auto p-4 space-y-4">
      {/* Coin Animation Popup */}
      <CoinEarnAnimation
        amount={animationData.amount}
        reason={animationData.reason}
        show={animationData.show}
        onComplete={() => setAnimationData((prev) => ({ ...prev, show: false }))}
      />

      {/* Hero Balance Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-500 via-amber-400 to-yellow-400 text-amber-950 shadow-lg border border-amber-300 relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900/80">
              GlucoQuest Balance
            </span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-4xl font-black tracking-tight">{balance}</span>
              <span className="text-base font-bold text-amber-900">Coins</span>
            </div>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-amber-100/80 flex items-center justify-center text-3xl shadow-inner border border-amber-200 animate-pulse">
            🪙
          </div>
        </div>

        <p className="relative z-10 text-[11px] text-amber-900 font-medium mt-2 leading-snug">
          Earn coins by protecting steady glucose levels. Redeem for healthy ready-to-eat Indian snacks!
        </p>
      </div>

      {/* Notification Toast */}
      {statusNotification && (
        <div
          className={`p-3.5 rounded-2xl text-xs flex justify-between items-start gap-2 border ${
            statusNotification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : statusNotification.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-red-50 border-red-300 text-red-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>
              {statusNotification.type === 'success'
                ? '✅'
                : statusNotification.type === 'warning'
                ? '⚠️'
                : '❌'}
            </span>
            <span className="leading-snug">{statusNotification.message}</span>
          </div>
          <button
            onClick={() => setStatusNotification(null)}
            className="text-xs font-bold opacity-60 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Voucher Celebration Modal/Banner */}
      {lastVoucher && (
        <div className="p-4 rounded-3xl bg-teal-50 border-2 border-teal-400 shadow-md space-y-2 text-center animate-in zoom-in-95 duration-200">
          <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center mx-auto text-xl">
            🎟️
          </div>
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-teal-700">
            Mock Voucher Generated
          </span>
          <h4 className="font-bold text-sm text-teal-950">{lastVoucher.snackName}</h4>
          <div className="p-2.5 bg-white rounded-xl border border-teal-300 font-mono font-bold text-sm text-teal-900 tracking-wider">
            {lastVoucher.code}
          </div>
          <p className="text-[11px] text-teal-800 leading-snug">
            -{lastVoucher.coinsDeducted} coins deducted. Present this code at partner health stores or online checkout for 100% off.
          </p>
          <button
            type="button"
            onClick={() => setLastVoucher(null)}
            className="text-[11px] font-semibold text-teal-800 underline hover:text-teal-950 pt-1"
          >
            Dismiss Voucher
          </button>
        </div>
      )}

      {/* Quick Test / Earning Triggers Section (with Daily Cap Indicators) */}
      <section className="bg-slate-50 border border-slate-200 rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Earn Coins (Server-Enforced Caps)
          </h3>
          <span className="text-[10px] text-slate-500 font-medium">Anti-Farming</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Right-order meal */}
          <button
            type="button"
            disabled={awardingReason !== null}
            onClick={() => handleAwardTest('order_meal')}
            className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-teal-400 active:scale-[0.98] transition-all text-left space-y-1 shadow-sm disabled:opacity-50"
          >
            <div className="flex justify-between items-center">
              <span className="text-base">🥗</span>
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                +{COIN_RULES.order_meal.amount}
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 leading-tight">Right-Order Meal</p>
            <p className="text-[10px] text-slate-500">Max {COIN_RULES.order_meal.maxDaily}/day</p>
          </button>

          {/* Move Snack */}
          <button
            type="button"
            disabled={awardingReason !== null}
            onClick={() => handleAwardTest('move_snack')}
            className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-teal-400 active:scale-[0.98] transition-all text-left space-y-1 shadow-sm disabled:opacity-50"
          >
            <div className="flex justify-between items-center">
              <span className="text-base">🚶‍♂️</span>
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                +{COIN_RULES.move_snack.amount}
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 leading-tight">Move Snack (5m+)</p>
            <p className="text-[10px] text-slate-500">Max {COIN_RULES.move_snack.maxDaily}/day</p>
          </button>

          {/* Craving swap */}
          <button
            type="button"
            disabled={awardingReason !== null}
            onClick={() => handleAwardTest('craving_swap')}
            className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-teal-400 active:scale-[0.98] transition-all text-left space-y-1 shadow-sm disabled:opacity-50"
          >
            <div className="flex justify-between items-center">
              <span className="text-base">🍏</span>
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                +{COIN_RULES.craving_swap.amount}
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 leading-tight">Craving Swap</p>
            <p className="text-[10px] text-slate-500">Max {COIN_RULES.craving_swap.maxDaily}/day</p>
          </button>

          {/* Night check-in */}
          <button
            type="button"
            disabled={awardingReason !== null}
            onClick={() => handleAwardTest('night_checkin')}
            className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-teal-400 active:scale-[0.98] transition-all text-left space-y-1 shadow-sm disabled:opacity-50"
          >
            <div className="flex justify-between items-center">
              <span className="text-base">🌙</span>
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                +{COIN_RULES.night_checkin.amount}
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 leading-tight">Night Check-in</p>
            <p className="text-[10px] text-slate-500">Max {COIN_RULES.night_checkin.maxDaily}/day</p>
          </button>
        </div>
      </section>

      {/* Mock Snack Catalog (6 Items) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Healthy Snack Catalog
            </h3>
            <p className="text-[11px] text-slate-500">Diabetic-friendly Indian snacks</p>
          </div>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
            6 Ready to Eat
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {MOCK_SNACK_CATALOG.map((snack) => {
            const canAfford = balance >= snack.coinPrice;
            const isRedeeming = redeemingId === snack.id;

            return (
              <div
                key={snack.id}
                className="p-4 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-2 hover:border-amber-300 transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-2xl border border-amber-200 shrink-0">
                    {snack.imageEmoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <h4 className="font-bold text-xs text-slate-900 leading-tight">
                          {snack.name}
                        </h4>
                        <span className="text-[10px] font-medium text-slate-500">
                          {snack.hindiName}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300 shrink-0">
                        🪙 {snack.coinPrice}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug mt-1">
                      {snack.description}
                    </p>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-slate-50 text-[10px] text-slate-600 leading-relaxed border border-slate-100 flex items-center gap-1.5">
                  <span>💡</span>
                  <span>{snack.benefits}</span>
                </div>

                <button
                  type="button"
                  disabled={!canAfford || isRedeeming}
                  onClick={() => handleRedeemSnack(snack)}
                  className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 ${
                    canAfford
                      ? 'bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white shadow-md'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                >
                  {isRedeeming
                    ? 'Generating Voucher...'
                    : canAfford
                    ? `Redeem for ${snack.coinPrice} Coins`
                    : `Need ${snack.coinPrice - balance} More Coins`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Coin Ledger History List */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Coin History ({history.length})
          </h3>
          <span className="text-[10px] text-slate-500">users/{uid}/coinLedger</span>
        </div>

        {loading ? (
          <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500 animate-pulse">
            Loading ledger...
          </div>
        ) : history.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            No coin transactions yet. Earn your first coins above!
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((entry, idx) => {
              const isEarn = entry.type === 'earn';
              const formattedDate = new Date(entry.createdAt).toLocaleDateString('en-IN', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={entry.id || idx}
                  className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between text-xs shadow-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center text-sm ${
                        isEarn ? 'bg-emerald-100 text-emerald-700' : 'bg-purple-100 text-purple-700'
                      }`}
                    >
                      {isEarn ? '🪙' : '🎟️'}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 leading-tight">{entry.reason}</p>
                      <p className="text-[10px] text-slate-400">
                        {formattedDate}
                        {entry.voucherCode && (
                          <span className="ml-1 font-mono text-purple-700 font-semibold">
                            [{entry.voucherCode}]
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-black text-xs ${
                      isEarn ? 'text-emerald-700' : 'text-purple-700'
                    }`}
                  >
                    {isEarn ? `+${entry.amount}` : `${entry.amount}`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default RewardsScreen;
