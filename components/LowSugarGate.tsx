'use client';

import React, { useState } from 'react';

interface LowSugarGateProps {
  onConfirm: () => void;
  onLow?: () => void;
  title?: string;
}

export function LowSugarGate({
  onConfirm,
  onLow,
  title = 'Safety First: Glucose Check',
}: LowSugarGateProps) {
  const [showLowGuidance, setShowLowGuidance] = useState(false);

  const handleLowReported = () => {
    setShowLowGuidance(true);
    if (onLow) {
      onLow();
    }
  };

  return (
    <div
      data-testid="low-sugar-gate"
      className="w-full max-w-[390px] mx-auto p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-md text-amber-950 transition-all"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl" role="img" aria-label="warning">
          ⚠️
        </span>
        <h3 className="font-bold text-base text-amber-900 tracking-tight">{title}</h3>
      </div>

      {!showLowGuidance ? (
        <div>
          <p
            data-testid="low-sugar-question"
            className="text-sm font-medium text-amber-900 leading-snug mb-3"
          >
            Could your sugar be low right now? (shaky, sweaty, dizzy)
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="low-sugar-yes-btn"
              onClick={handleLowReported}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white font-semibold text-sm shadow-sm transition-all text-center"
            >
              Yes, I feel shaky, sweaty, or dizzy
            </button>
            <button
              type="button"
              data-testid="low-sugar-no-btn"
              onClick={onConfirm}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-amber-100 active:scale-[0.98] text-amber-900 font-semibold text-sm border border-amber-300 transition-all text-center"
            >
              No, I feel fine — Continue
            </button>
          </div>
        </div>
      ) : (
        <div data-testid="low-sugar-guidance" className="space-y-3 pt-1">
          <div className="p-3 bg-red-100 border border-red-300 rounded-xl text-red-900 text-xs leading-relaxed">
            <p className="font-bold text-sm mb-1 text-red-800">Treat the low sugar first!</p>
            <p className="mb-2">
              Food swaps and calorie cuts are paused. Please take <strong>15g of fast-acting sugar</strong> immediately (e.g., 1/2 cup fruit juice, 3-4 glucose tablets, or 3 spoons of sugar).
            </p>
            <p className="font-medium">
              Rest for 15 minutes, recheck your glucose, and contact your doctor if your symptoms do not improve.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLowGuidance(false)}
            className="w-full py-2 text-xs text-amber-800 underline hover:text-amber-950 text-center"
          >
            I have treated it and feel stable now
          </button>
        </div>
      )}
    </div>
  );
}

export default LowSugarGate;
