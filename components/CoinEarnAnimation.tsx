'use client';

import React, { useEffect, useState } from 'react';

interface CoinEarnAnimationProps {
  amount: number;
  reason?: string;
  show: boolean;
  onComplete?: () => void;
}

export function CoinEarnAnimation({
  amount,
  reason = 'Glucose Habit Reward',
  show,
  onComplete,
}: CoinEarnAnimationProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (show) {
      const timer = setTimeout(() => {
        setDismissed(true);
        if (onComplete) onComplete();
      }, 2600);
      return () => clearTimeout(timer);
    }
  }, [show, onComplete]);

  if (!show || dismissed || amount <= 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-16 z-50 flex justify-center items-center pointer-events-none px-4 animate-in fade-in zoom-in-95 duration-300"
    >
      <div className="w-full max-w-[340px] bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-amber-950 p-4 rounded-3xl shadow-2xl border-2 border-yellow-200 flex items-center gap-3.5 pointer-events-auto">
        {/* Animated Coin Icon */}
        <div className="relative w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center text-2xl shadow-inner shrink-0 animate-bounce">
          🪙
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-500"></span>
          </span>
        </div>

        {/* Amount & Reason */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-amber-950 tracking-tight">
              +{amount}
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Coins Earned!
            </span>
          </div>
          <p className="text-xs font-semibold text-amber-900/90 truncate">
            {reason}
          </p>
        </div>

        {/* Small dismiss button */}
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            if (onComplete) onComplete();
          }}
          className="w-6 h-6 rounded-full bg-amber-600/20 text-amber-900 text-xs font-bold flex items-center justify-center hover:bg-amber-600/30"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export default CoinEarnAnimation;
