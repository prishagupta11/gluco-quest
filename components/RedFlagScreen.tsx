'use client';

import React from 'react';

interface RedFlagScreenProps {
  reason?: string;
  matchedWord?: string;
  onAcknowledge?: () => void;
  showEmergencyButtons?: boolean;
}

export function RedFlagScreen({
  reason = 'Critical symptom reported',
  matchedWord,
  onAcknowledge,
  showEmergencyButtons = true,
}: RedFlagScreenProps) {
  return (
    <div
      data-testid="red-flag-screen"
      role="alert"
      aria-live="assertive"
      className="fixed inset-0 z-50 bg-red-950/95 flex items-center justify-center p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[390px] bg-white rounded-3xl p-6 shadow-2xl border-4 border-red-500 text-slate-900 flex flex-col gap-4 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto text-3xl font-bold shadow-inner">
          🚨
        </div>

        <div className="space-y-1">
          <span className="text-xs uppercase tracking-wider font-extrabold text-red-600">
            Emergency Health Notice
          </span>
          <h2 className="text-xl font-extrabold text-red-700 tracking-tight leading-tight">
            See a Doctor Now
          </h2>
        </div>

        <div className="p-3.5 bg-red-50 rounded-2xl border border-red-200 text-left space-y-1 text-xs text-red-900">
          <p className="font-semibold text-red-950">Reason for safety stop:</p>
          <p className="text-red-800">{reason}</p>
          {matchedWord && (
            <p className="text-[11px] text-red-700 italic">
              Trigger detected: &ldquo;{matchedWord}&rdquo;
            </p>
          )}
        </div>

        <p className="text-xs text-slate-700 leading-relaxed text-left">
          GlucoQuest has halted all diet, lifestyle, and exercise advice. These symptoms may signal an acute complication requiring urgent evaluation by a qualified doctor or emergency room.
        </p>

        {showEmergencyButtons && (
          <div className="flex flex-col gap-2 pt-1">
            <a
              href="tel:112"
              className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <span>📞</span> Call National Emergency (112)
            </a>
            <a
              href="tel:108"
              className="w-full py-2.5 px-4 rounded-xl bg-red-100 hover:bg-red-200 active:scale-[0.98] text-red-900 font-bold text-xs border border-red-300 transition-all flex items-center justify-center gap-2"
            >
              <span>🚑</span> Call Ambulance (108)
            </a>
          </div>
        )}

        {onAcknowledge && (
          <button
            type="button"
            onClick={onAcknowledge}
            className="text-xs text-slate-500 hover:text-slate-800 underline mt-1"
          >
            I understand — Close warning
          </button>
        )}
      </div>
    </div>
  );
}

export default RedFlagScreen;
