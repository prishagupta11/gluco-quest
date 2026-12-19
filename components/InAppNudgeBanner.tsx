'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface AgentNudge {
  id: string;
  type: string;
  text: string;
  actionUrl: string;
  actionLabel: string;
  scheduledFor: string;
}

export function InAppNudgeBanner({ uid = 'demo_user_101' }: { uid?: string }) {
  const [activeNudge, setActiveNudge] = useState<AgentNudge | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchNudges() {
      try {
        const res = await fetch(`/api/agent/nudges?uid=${encodeURIComponent(uid)}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.nudges && data.nudges.length > 0) {
            setActiveNudge(data.nudges[0]);
          }
        }
      } catch {
        // silent fallback
      }
    }

    fetchNudges();
    const interval = setInterval(fetchNudges, 10000); // Poll every 10s

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [uid]);

  const handleDismiss = async () => {
    if (!activeNudge) return;
    const currentId = activeNudge.id;
    setActiveNudge(null);

    try {
      await fetch('/api/agent/nudges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, nudgeId: currentId }),
      });
    } catch {
      // ignore
    }
  };

  if (!activeNudge) return null;

  const isMoveSnack = activeNudge.type === 'move_snack';
  const isNightCheckin = activeNudge.type === 'night_checkin';

  return (
    <div
      role="alert"
      className={`mx-4 mt-3 p-3.5 rounded-2xl text-white shadow-lg border transition-all animate-fadeIn ${
        isMoveSnack
          ? 'bg-gradient-to-r from-teal-900 via-cyan-950 to-slate-900 border-cyan-400/50 shadow-cyan-900/30'
          : isNightCheckin
          ? 'bg-gradient-to-r from-indigo-950 via-purple-950 to-slate-900 border-indigo-400/50 shadow-indigo-900/30'
          : 'bg-gradient-to-r from-emerald-950 to-slate-900 border-emerald-400/50'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-lg">
            {isMoveSnack ? '🏄‍♂️' : isNightCheckin ? '🌙' : '💡'}
          </span>
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white">
            Agent Proactive Nudge
          </span>
        </div>
        <button
          onClick={handleDismiss}
          className="text-xs text-white/70 hover:text-white px-1.5 py-0.5 rounded"
          aria-label="Dismiss notification"
        >
          ✕
        </button>
      </div>

      <p className="text-xs text-slate-100 leading-snug mb-2.5 font-medium">
        {activeNudge.text}
      </p>

      <div className="flex items-center justify-between pt-1 border-t border-white/10">
        <span className="text-[10px] text-teal-200">Autonomous Orchestrator</span>
        <Link
          href={activeNudge.actionUrl}
          className="px-3 py-1 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-black shadow transition-all active:scale-95"
        >
          {activeNudge.actionLabel || 'Action →'}
        </Link>
      </div>
    </div>
  );
}

export default InAppNudgeBanner;
