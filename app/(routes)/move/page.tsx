'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import CameraPermissionScreen from '@/components/CameraPermissionScreen';
import WebcamSurfersGame from '@/components/WebcamSurfersGame';

export default function MoveSnackPage() {
  const [gameState, setGameState] = useState<'permission' | 'playing' | 'skipped'>('permission');
  const [durationSeconds, setDurationSeconds] = useState<number>(60);
  const [hasReportedLows] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const reportedLows = localStorage.getItem('glucoquest_reported_lows');
      return reportedLows === 'true' || reportedLows === '1';
    }
    return false;
  });

  const handleGrantPermission = (selectedDuration: number) => {
    setDurationSeconds(selectedDuration);
    setGameState('playing');
  };

  const handleSkipExercise = () => {
    setGameState('skipped');
  };

  const handleExitGame = () => {
    setGameState('permission');
  };

  if (gameState === 'skipped') {
    return (
      <div className="flex flex-col min-h-screen bg-slate-900 text-white p-6 justify-between animate-fadeIn">
        <div className="space-y-6 pt-10 text-center">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-4xl shadow-lg">
            🧘‍♀️
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-black text-white">Rest is Healthy Too</h1>
            <p className="text-xs text-teal-200 leading-relaxed max-w-[280px] mx-auto">
              You chose to rest today, and that is completely okay! Listening to your body and managing stress is just as vital for healthy glucose metabolism.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700 text-left space-y-2 text-xs">
            <p className="font-bold text-teal-300 flex items-center gap-1.5">
              <span>💧</span> Gentle Hydration Tip
            </p>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Drink a glass of warm water or cinnamon-infused herbal tea. Gentle hydration helps kidneys flush excess circulating glucose gently.
            </p>
          </div>
        </div>

        <div className="space-y-3 pb-8">
          <Link
            href="/"
            className="block w-full py-3.5 rounded-2xl bg-teal-500 hover:bg-teal-400 active:scale-[0.98] text-slate-950 font-black text-xs text-center shadow-lg transition-all uppercase tracking-wider"
          >
            Back to Home Dashboard
          </Link>

          <button
            type="button"
            onClick={() => setGameState('permission')}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            I feel ready to try now
          </button>
        </div>
      </div>
    );
  }

  if (gameState === 'playing') {
    return (
      <WebcamSurfersGame
        durationSeconds={durationSeconds}
        onExit={handleExitGame}
        uid="demo_user_101"
      />
    );
  }

  return (
    <CameraPermissionScreen
      onGrantPermission={handleGrantPermission}
      onSkipExercise={handleSkipExercise}
      hasReportedLows={hasReportedLows}
    />
  );
}
