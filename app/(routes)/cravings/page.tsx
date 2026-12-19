'use client';

import React from 'react';
import Link from 'next/link';
import CravingDecoder from '@/components/CravingDecoder';

export default function CravingDecoderPage() {
  return (
    <main className="flex flex-col flex-1 pb-24">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-gradient-to-b from-teal-700 to-teal-800 text-white shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="w-8 h-8 rounded-full bg-teal-900/60 flex items-center justify-center text-teal-100 hover:bg-teal-900 transition-colors"
          >
            ←
          </Link>
          <div>
            <h1 className="text-base font-bold tracking-tight">Craving Decoder</h1>
            <p className="text-[11px] text-teal-100/80">Clinician Swap Table + Gemini Recipes</p>
          </div>
        </div>
        <Link
          href="/rewards"
          className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-teal-900/60 text-amber-300 border border-teal-500/30 flex items-center gap-1"
        >
          <span>🪙 Rewards</span>
        </Link>
      </header>

      {/* Main CravingDecoder Feature */}
      <CravingDecoder uid="demo_user_101" />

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
          className="flex flex-col items-center gap-0.5 text-teal-800 font-bold text-[10px]"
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
