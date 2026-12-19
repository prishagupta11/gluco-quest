'use client';

import React from 'react';
import Link from 'next/link';
import RewardsScreen from '@/components/RewardsScreen';

export default function RewardsPage() {
  return (
    <main className="flex flex-col flex-1 pb-24">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-gradient-to-b from-amber-600 to-amber-700 text-white shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="w-8 h-8 rounded-full bg-amber-800/60 flex items-center justify-center text-amber-100 hover:bg-amber-900 transition-colors"
          >
            ←
          </Link>
          <div>
            <h1 className="text-base font-bold tracking-tight">Rewards &amp; Snacks</h1>
            <p className="text-[11px] text-amber-100/80">Glucose Habit Coins</p>
          </div>
        </div>
        <Link
          href="/snap-plate"
          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-900/60 text-amber-200 border border-amber-500/30 flex items-center gap-1"
        >
          <span>📸 Snap Plate</span>
        </Link>
      </header>

      {/* Rewards Screen Component */}
      <RewardsScreen uid="demo_user_101" />

      {/* Mobile Sticky Bottom Navigation Bar (390px width) */}
      <nav className="fixed bottom-0 w-full max-w-[390px] bg-white border-t border-slate-200 px-4 py-2.5 flex justify-between items-center z-40 shadow-lg">
        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-800 font-medium text-[10px]"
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
          className="flex flex-col items-center gap-0.5 text-amber-600 font-bold text-[10px]"
        >
          <span className="text-lg">🪙</span>
          <span>Rewards</span>
        </Link>
      </nav>
    </main>
  );
}
