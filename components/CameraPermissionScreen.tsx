'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import LowSugarGate from './LowSugarGate';

interface CameraPermissionScreenProps {
  onGrantPermission: (selectedDurationSeconds: number) => void;
  onSkipExercise: () => void;
  hasReportedLows?: boolean;
}

export function CameraPermissionScreen({
  onGrantPermission,
  onSkipExercise,
  hasReportedLows = false,
}: CameraPermissionScreenProps) {
  const [duration, setDuration] = useState<number>(60);
  const [showLowGate, setShowLowGate] = useState<boolean>(hasReportedLows);
  const [gatePassed, setGatePassed] = useState<boolean>(!hasReportedLows);
  const [exerciseBlockedDueToLow, setExerciseBlockedDueToLow] = useState<boolean>(false);

  const durationOptions = [
    { label: '60s', value: 60, desc: 'Quick 1-min boost' },
    { label: '2 min', value: 120, desc: 'Steady burn' },
    { label: '3 min', value: 180, desc: 'Post-meal reset' },
    { label: '5 min', value: 300, desc: 'Maximum +50 coins' },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-teal-900 via-slate-900 to-black text-white p-5 justify-between">
      {/* Header */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/80 hover:bg-slate-700 text-xs text-slate-300 transition-all"
          >
            ← Home
          </Link>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-400 text-amber-950 uppercase tracking-wider">
            Move Snack
          </span>
        </div>

        <div className="text-center space-y-1">
          <div className="inline-block p-3 rounded-2xl bg-teal-500/20 border border-teal-400/30 text-3xl mb-1">
            🏄‍♂️
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Webcam Surfers
          </h1>
          <p className="text-xs text-teal-200">
            Dodge obstacles &amp; collect coins with squats &amp; ducks!
          </p>
        </div>

        {/* Low Sugar Pre-Check Gate if user reported lows */}
        {showLowGate && !gatePassed && (
          <div className="pt-2 animate-fadeIn">
            <LowSugarGate
              title="Pre-Exercise Glucose Check"
              onConfirm={() => {
                setGatePassed(true);
                setShowLowGate(false);
              }}
              onLow={() => {
                setExerciseBlockedDueToLow(true);
              }}
            />
          </div>
        )}

        {exerciseBlockedDueToLow ? (
          <div className="p-4 rounded-2xl bg-red-950/80 border border-red-500 text-red-100 text-xs space-y-3">
            <p className="font-bold text-sm text-red-300">
              ⚠️ Exercise Paused for Safety
            </p>
            <p className="leading-relaxed">
              When blood sugar is low, physical exercise can cause glucose to drop further.
              Please treat the low first with 15g fast sugar, rest, and re-test.
            </p>
            <button
              onClick={onSkipExercise}
              className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-white text-xs"
            >
              Close &amp; Rest Now
            </button>
          </div>
        ) : (
          <>
            {/* Camera Privacy Card (Strict Rule 5) */}
            <div className="p-4 rounded-2xl bg-slate-800/90 border border-teal-500/40 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🔒</span>
                <h2 className="text-sm font-bold text-teal-300">
                  100% On-Device Privacy Guarantee
                </h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Webcam Surfers runs Google MediaPipe vision models <strong>completely inside your browser</strong>.
                No camera feed or video frames ever leave your device or get sent to any server.
              </p>
              <div className="flex items-center gap-2 text-[11px] text-teal-200/90 pt-1 border-t border-slate-700">
                <span>🛡️ Clinician Safety Rule 5</span>
                <span>• Zero Video Uploads</span>
              </div>
            </div>

            {/* Preparation / Distance Guide */}
            <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <span>📏</span> Stand ~2 Meters (6 ft) Back
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Place your phone on a shelf or table at waist height. Step back so your entire body from head to feet is visible on screen.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-300">
                <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/60">
                  <span className="font-bold text-teal-300 block mb-0.5">🏋️ SQUAT</span>
                  Bend knees &amp; hips to dodge low laser hurdles.
                </div>
                <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/60">
                  <span className="font-bold text-teal-300 block mb-0.5">🦆 DUCK</span>
                  Drop head &amp; shoulders to dodge overhead drones.
                </div>
              </div>
            </div>

            {/* Duration Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                <span>Session Duration:</span>
                <span className="text-amber-300 font-semibold">{duration}s</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {durationOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDuration(opt.value)}
                    className={`py-2 px-1 rounded-xl text-xs font-bold transition-all border ${
                      duration === opt.value
                        ? 'bg-teal-500 text-teal-950 border-teal-300 shadow-md scale-[1.02]'
                        : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Action Buttons */}
      {!exerciseBlockedDueToLow && (
        <div className="space-y-2.5 pt-4">
          <button
            type="button"
            onClick={() => onGrantPermission(duration)}
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 active:scale-[0.98] text-teal-950 font-black text-sm tracking-wide shadow-lg shadow-teal-500/20 flex items-center justify-center gap-2 transition-all"
          >
            <span>📷</span>
            <span>Enable Camera &amp; Start ({duration}s)</span>
          </button>

          <button
            type="button"
            onClick={onSkipExercise}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-slate-300 font-semibold text-xs border border-slate-700 transition-all text-center"
          >
            Skip, I can&apos;t exercise today
          </button>

          <div className="text-center pt-1">
            <Link
              href="/move/test"
              className="text-[11px] text-teal-400 hover:underline"
            >
              🔧 Test &amp; Tune Joint Angles
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default CameraPermissionScreen;
