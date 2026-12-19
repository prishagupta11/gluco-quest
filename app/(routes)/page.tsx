'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import LowSugarGate from '@/components/LowSugarGate';
import RedFlagScreen from '@/components/RedFlagScreen';
import InAppNudgeBanner from '@/components/InAppNudgeBanner';
import { checkRedFlags } from '@/lib/safety';

export default function MobileDashboard() {
  const [showLowSugarGate, setShowLowSugarGate] = useState(false);
  const [activeRedFlag, setActiveRedFlag] = useState<{
    flag: boolean;
    reason?: string;
    matchedWord?: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [coinsBalance, setCoinsBalance] = useState<number>(0);

  useEffect(() => {
    fetch('/api/coins/balance?uid=demo_user_101')
      .then((res) => res.json())
      .then((data) => setCoinsBalance(data.balance || 0))
      .catch(() => {});
  }, []);

  const testRedFlag = (symptom: string) => {
    const result = checkRedFlags(symptom);
    if (result.flag) {
      setActiveRedFlag(result);
    }
  };

  return (
    <main className="flex flex-col flex-1 pb-24">
      {/* Red Flag Screen Interception Modal */}
      {activeRedFlag && (
        <RedFlagScreen
          reason={activeRedFlag.reason}
          matchedWord={activeRedFlag.matchedWord}
          onAcknowledge={() => setActiveRedFlag(null)}
        />
      )}

      {/* Mobile Top Header (390px width) */}
      <header className="px-5 pt-6 pb-4 bg-gradient-to-b from-teal-700 to-teal-800 text-white shadow-sm">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🌱</span>
            <h1 className="text-xl font-bold tracking-tight">GlucoQuest</h1>
          </div>
          <Link
            href="/rewards"
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-900/70 hover:bg-teal-900 text-amber-300 border border-teal-500/40 text-xs font-bold transition-all"
          >
            <span>🪙</span>
            <span>{coinsBalance}</span>
          </Link>
        </div>
        <p className="text-xs text-teal-100/90 font-medium">
          Health Education &amp; Glucose Awareness (India)
        </p>
      </header>

      {/* Autonomous Agent Proactive Delivery Nudge Banner */}
      <InAppNudgeBanner uid="demo_user_101" />

      <div className="p-4 space-y-4">
        {/* Craving Decoder Feature Banner */}
        <Link
          href="/cravings"
          className="block p-4 rounded-3xl bg-gradient-to-br from-emerald-800 via-teal-900 to-teal-950 text-white shadow-lg active:scale-[0.98] transition-all border border-emerald-500/40"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/30 flex items-center justify-center text-2xl border border-emerald-400/40">
              🍏
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-300 text-teal-950">
              Craving Decoder
            </span>
          </div>
          <h2 className="text-base font-bold tracking-tight mb-1">
            Craving Decoder &amp; Swaps →
          </h2>
          <p className="text-xs text-emerald-100/90 leading-relaxed mb-3">
            Fizzy, crunchy, sweet, or salty cravings? Low-Sugar Gate check first, then clinician swaps + Gemini 2-min recipes!
          </p>
          <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold pt-1 border-t border-emerald-800/80">
            <span>🛡️ Rule 2: Low-Sugar Gate</span>
            <span>🪙 +10 Coins per Swap</span>
          </div>
        </Link>

        {/* Webcam Surfers Camera Mini-Game Banner */}
        <Link
          href="/move"
          className="block p-4 rounded-3xl bg-gradient-to-br from-cyan-900 via-teal-900 to-slate-950 text-white shadow-xl active:scale-[0.98] transition-all border border-cyan-400/50"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/30 flex items-center justify-center text-2xl border border-cyan-400/40">
              🏄‍♂️
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-cyan-300 text-teal-950">
              Webcam Surfers
            </span>
          </div>
          <h2 className="text-base font-bold tracking-tight mb-1">
            Webcam Surfers (Move Snack) →
          </h2>
          <p className="text-xs text-cyan-100/90 leading-relaxed mb-3">
            Camera mini-game with MediaPipe! Squat and duck to dodge obstacles &amp; collect coins. 100% on-device vision.
          </p>
          <div className="flex items-center justify-between text-[11px] text-cyan-300 font-semibold pt-1 border-t border-cyan-800/80">
            <span>🔒 Zero video leaves phone</span>
            <span>🪙 +50 Coins for Move Snack</span>
          </div>
        </Link>

        {/* Snap Your Plate Feature Banner */}
        <Link
          href="/snap-plate"
          className="block p-4 rounded-3xl bg-gradient-to-br from-teal-800 to-teal-950 text-white shadow-md active:scale-[0.98] transition-all border border-teal-700/50"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 rounded-2xl bg-teal-600/40 flex items-center justify-center text-2xl border border-teal-400/30">
              📸
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-teal-300 text-teal-950">
              Snap Plate
            </span>
          </div>
          <h2 className="text-base font-bold tracking-tight mb-1">
            Snap Your Plate →
          </h2>
          <p className="text-xs text-teal-200/90 leading-relaxed mb-3">
            Photograph your thali, dal, roti, or chaat. Get glucose eating order (Fiber → Protein → Carbs) + earn +20 coins!
          </p>
          <div className="flex items-center justify-between text-[11px] text-teal-300 font-semibold pt-1 border-t border-teal-800/80">
            <span>⚡ Under 1 MB compression</span>
            <span>🔒 No photos stored</span>
          </div>
        </Link>

        {/* Night Check-in Feature Banner */}
        <Link
          href="/checkin"
          className="block p-4 rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 text-white shadow-md active:scale-[0.98] transition-all border border-indigo-500/40"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/30 flex items-center justify-center text-2xl border border-indigo-400/40">
              🌙
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-indigo-300 text-indigo-950">
              Night Check-in
            </span>
          </div>
          <h2 className="text-base font-bold tracking-tight mb-1">
            Night Check-in &amp; Reflection →
          </h2>
          <p className="text-xs text-indigo-100/90 leading-relaxed mb-3">
            Warm, non-judgmental Dost chat in Hinglish. Talk stress, late-night cravings, 2-minute resets &amp; earn +10 coins!
          </p>
          <div className="flex items-center justify-between text-[11px] text-indigo-300 font-semibold pt-1 border-t border-indigo-800/80">
            <span>🛡️ Tele-MANAS 14416 &amp; 112 Guard</span>
            <span>🪙 +10 Coins Daily</span>
          </div>
        </Link>

        {/* Rewards & Snack Catalog Banner */}
        <Link
          href="/rewards"
          className="block p-4 rounded-3xl bg-gradient-to-br from-amber-500 via-amber-600 to-amber-700 text-white shadow-md active:scale-[0.98] transition-all border border-amber-400/40"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/30 flex items-center justify-center text-2xl border border-amber-300/40">
              🍿
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-yellow-300 text-amber-950">
              Coin Rewards
            </span>
          </div>
          <div className="flex justify-between items-baseline mb-1">
            <h2 className="text-base font-bold tracking-tight">
              Snack Catalog &amp; Coins →
            </h2>
            <span className="font-black text-sm text-yellow-200">
              🪙 {coinsBalance} Coins
            </span>
          </div>
          <p className="text-xs text-amber-100 leading-relaxed mb-3">
            Redeem coins for roasted makhana, chana, and sprouted crisps. Daily caps enforced server-side.
          </p>
          <div className="flex items-center justify-between text-[11px] text-amber-200 font-semibold pt-1 border-t border-amber-500/80">
            <span>🎟️ Mock Voucher Codes</span>
            <span>🛡️ Anti-Farming Caps</span>
          </div>
        </Link>

        {/* Clinician Rules Badge */}
        <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-950 text-xs space-y-1">
          <p className="font-bold flex items-center gap-1.5 text-emerald-800">
            <span>🛡️</span> AGENT_RULES.md Active
          </p>
          <p className="text-emerald-900 leading-relaxed">
            Strict safety boundaries loaded: No insulin/dose advice, red-flag triage, and hypoglycemia pre-checks enforced.
          </p>
        </div>

        {/* Status notification */}
        {statusMessage && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex justify-between items-center">
            <span>{statusMessage}</span>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-xs font-bold text-blue-700 hover:text-blue-900"
            >
              ✕
            </button>
          </div>
        )}

        {/* Interactive Safety Verification Section */}
        <section className="bg-slate-50 border border-slate-200 rounded-3xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Safety Guardrail Verification
          </h2>

          {/* Test Low Sugar Gate */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowLowSugarGate(true)}
              className="w-full py-2.5 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white text-xs font-semibold shadow-sm transition-all text-center flex items-center justify-center gap-2"
            >
              <span>🍎</span> Test Low-Sugar Gate (Food Swap)
            </button>
            <div className="flex gap-2">
              <Link
                href="/move/test"
                className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold shadow-sm transition-all text-center flex items-center justify-center gap-1.5"
              >
                <span>🔧</span> Live Joint Angle Tuning
              </Link>
              <Link
                href="/agent-log"
                className="flex-1 py-2 px-3 rounded-xl bg-purple-900/90 hover:bg-purple-800 text-purple-200 text-xs font-semibold shadow-sm transition-all text-center flex items-center justify-center gap-1.5"
              >
                <span>🤖</span> Agent Loop Log
              </Link>
              <button
                type="button"
                onClick={() => {
                  const current = localStorage.getItem('glucoquest_reported_lows') === 'true';
                  const nextVal = !current;
                  localStorage.setItem('glucoquest_reported_lows', String(nextVal));
                  setStatusMessage(
                    nextVal
                      ? 'Simulated: User has reported lows in profile (Pre-exercise check activated).'
                      : 'Simulated: User profile cleared of low-sugar reports.'
                  );
                }}
                className="py-2 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold border border-amber-300 transition-all text-center"
              >
                Toggle &quot;Reported Lows&quot;
              </button>
            </div>
          </div>

          {showLowSugarGate && (
            <div className="pt-1">
              <LowSugarGate
                onConfirm={() => {
                  setShowLowSugarGate(false);
                  setStatusMessage('Confirmed safe: User reported no hypoglycemia symptoms.');
                }}
                onLow={() => {
                  setStatusMessage('Hypoglycemia alert: Emergency protocol displayed to user.');
                }}
              />
            </div>
          )}

          {/* Test Red Flag Interception */}
          <div className="pt-2 border-t border-slate-200">
            <p className="text-[11px] text-slate-500 mb-2">
              Test Red-Flag Emergency Interception:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => testRedFlag('chest pain')}
                className="py-2 px-2.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-[11px] border border-red-200 transition-all text-center"
              >
                🚨 Chest Pain
              </button>
              <button
                type="button"
                onClick={() => testRedFlag('fainting in hallway')}
                className="py-2 px-2.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-[11px] border border-red-200 transition-all text-center"
              >
                🚨 Fainting
              </button>
              <button
                type="button"
                onClick={() => testRedFlag('foot wound on big toe')}
                className="py-2 px-2.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-[11px] border border-red-200 transition-all text-center"
              >
                🚨 Foot Wound
              </button>
              <button
                type="button"
                onClick={() => testRedFlag('blurred vision')}
                className="py-2 px-2.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-[11px] border border-red-200 transition-all text-center"
              >
                🚨 Blurred Vision
              </button>
            </div>
          </div>
        </section>

        {/* Mobile Viewport Specs Card */}
        <div className="p-4 rounded-3xl bg-slate-50 border border-slate-200 text-slate-600 text-xs space-y-1">
          <p className="font-semibold text-slate-800">Mobile-First Viewport</p>
          <p>Frame width: <strong>390px</strong> (iPhone 13/14/15/16 Pro form factor).</p>
          <p>
            Craving Logs: <code className="bg-slate-200 px-1 py-0.5 rounded text-[11px]">users/{'{uid}'}/cravings</code>
          </p>
        </div>

        {/* Clinician Medical Disclaimer */}
        <footer className="pt-2 text-[11px] text-slate-400 text-center leading-normal">
          <p>
            GlucoQuest is for educational awareness only. Never diagnose or adjust medication or insulin doses without consulting your doctor.
          </p>
        </footer>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (390px width) */}
      <nav className="fixed bottom-0 w-full max-w-[390px] bg-white border-t border-slate-200 px-4 py-2.5 flex justify-between items-center z-40 shadow-lg">
        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-teal-800 font-bold text-[10px]"
        >
          <span className="text-lg">🌱</span>
          <span>Home</span>
        </Link>
        <Link
          href="/snap-plate"
          className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-800 font-medium text-[10px]"
        >
          <span className="text-lg">📸</span>
          <span>Plate</span>
        </Link>
        <Link
          href="/cravings"
          className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-800 font-medium text-[10px]"
        >
          <span className="text-lg">🍏</span>
          <span>Craving</span>
        </Link>
        <Link
          href="/rewards"
          className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-amber-600 font-medium text-[10px]"
        >
          <span className="text-lg">🪙</span>
          <span>Rewards</span>
        </Link>
      </nav>
    </main>
  );
}
