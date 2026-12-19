'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AgentStepAuditLog } from '@/lib/agent/orchestrator';

export default function AgentLogPage() {
  const [logs, setLogs] = useState<AgentStepAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isTriggering, setIsTriggering] = useState<boolean>(false);
  const [triggerStatus, setTriggerStatus] = useState<string | null>(null);

  const uid = 'demo_user_101';

  const fetchLogs = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`/api/agent/logs?uid=${encodeURIComponent(uid)}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.warn('Failed to fetch agent logs:', err);
    } finally {
      setIsLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      try {
        const res = await fetch(`/api/agent/logs?uid=${encodeURIComponent(uid)}`);
        if (res.ok && isMounted) {
          const data = await res.json();
          setLogs(data.logs || []);
        }
      } catch (err) {
        console.warn('Failed to fetch agent logs:', err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [uid]);

  const triggerAgent = async (trigger: string, contextData: Record<string, unknown> = {}) => {
    setIsTriggering(true);
    setTriggerStatus(`Running autonomous cycle for: ${trigger}...`);
    try {
      const res = await fetch('/api/agent/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, trigger, contextData }),
      });
      const data = await res.json();
      if (data.success && data.log) {
        setLogs((prev) => [data.log, ...prev]);
        setTriggerStatus(`✓ Cycle complete: ${data.log.verified?.verificationNotes || 'Success'}`);
      } else {
        setTriggerStatus(`Failed: ${data.error || 'Unknown error'}`);
      }
    } catch (err: unknown) {
      const e = err as Error;
      setTriggerStatus(`Error: ${e?.message}`);
    } finally {
      setIsTriggering(false);
      setTimeout(() => setTriggerStatus(null), 4000);
    }
  };

  const handleClearLogs = async () => {
    try {
      await fetch('/api/agent/logs', { method: 'DELETE' });
      setLogs([]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-white p-4 pb-24 space-y-4 max-w-[390px] mx-auto select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <Link
          href="/"
          className="text-xs px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-purple-300 font-semibold"
        >
          ← Dashboard
        </Link>
        <div className="text-right">
          <h1 className="text-sm font-black text-white flex items-center gap-1.5 justify-end">
            <span>🤖</span> Agent Decision Log
          </h1>
          <p className="text-[10px] text-purple-300">Observe • Reason • Act • Verify</p>
        </div>
      </div>

      {/* Interactive Trigger Panel for Demos */}
      <div className="p-3.5 bg-slate-900 border border-purple-500/30 rounded-2xl space-y-2.5 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
            <span>⚡</span> Interactive Demo Triggers
          </h2>
          {logs.length > 0 && (
            <button
              onClick={handleClearLogs}
              className="text-[10px] text-slate-400 hover:text-red-400 underline"
            >
              Clear Logs
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          {/* Trigger 1: Meal Logged */}
          <button
            type="button"
            disabled={isTriggering}
            onClick={() =>
              triggerAgent('meal_logged', {
                meal: {
                  items: [{ name: 'Dal Tadka, Sabzi & 2 Rotis', category: 'carb' }],
                  totalCalories: 480,
                },
              })
            }
            className="w-full py-2 px-3 rounded-xl bg-teal-900/60 hover:bg-teal-800/80 active:scale-[0.98] border border-teal-500/40 text-teal-200 text-xs font-bold flex items-center justify-between text-left transition-all"
          >
            <span>🍽️ Simulate: Meal Logged</span>
            <span className="text-[10px] text-teal-300/80">Schedules Move Snack +35m →</span>
          </button>

          {/* Trigger 2: 10 PM Night Check-in */}
          <button
            type="button"
            disabled={isTriggering}
            onClick={() => triggerAgent('10pm_routine')}
            className="w-full py-2 px-3 rounded-xl bg-indigo-900/60 hover:bg-indigo-800/80 active:scale-[0.98] border border-indigo-500/40 text-indigo-200 text-xs font-bold flex items-center justify-between text-left transition-all"
          >
            <span>🌙 Simulate: 10 PM Routine</span>
            <span className="text-[10px] text-indigo-300/80">Craving Memory &amp; Opener →</span>
          </button>

          {/* Trigger 3: Dangerous Proposed Action */}
          <button
            type="button"
            disabled={isTriggering}
            onClick={() => triggerAgent('test_unsafe_action')}
            className="w-full py-2 px-3 rounded-xl bg-red-950/60 hover:bg-red-900/80 active:scale-[0.98] border border-red-500/50 text-red-200 text-xs font-bold flex items-center justify-between text-left transition-all"
          >
            <span>🚨 Simulate: Unsafe Proposed Action</span>
            <span className="text-[10px] text-red-300/80">Tests BLOCK &amp; REWRITE →</span>
          </button>
        </div>

        {triggerStatus && (
          <div className="p-2 rounded-xl bg-purple-950/80 border border-purple-400 text-purple-200 text-[11px] text-center font-medium animate-fadeIn">
            {triggerStatus}
          </div>
        )}
      </div>

      {/* Role Architecture Card */}
      <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-2xl text-[11px] text-slate-400 space-y-1">
        <p className="font-bold text-slate-200 flex items-center gap-1.5">
          <span>🏛️</span> Agent Architecture &amp; Clinician Guardrails
        </p>
        <p>
          <strong className="text-teal-300">1. Orchestrator</strong>: Gathers observations, reasons with Gemini Function Calling, proposes actions.
        </p>
        <p>
          <strong className="text-rose-300">2. Safety Agent</strong>: Intercepts every proposed tool call via <code className="text-rose-200">safety.ts</code> + Gemini Reviewer (BLOCKS medication advice, REWRITES unhedged claims).
        </p>
        <p>
          <strong className="text-amber-300">3. Memory</strong>: Persists clinical habit patterns under <code className="text-amber-200">users/{'{uid}'}/memory</code>.
        </p>
      </div>

      {/* Audit Log Stream */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Agent Execution Stream ({logs.length})
          </h2>
          <button
            onClick={fetchLogs}
            disabled={isLoading}
            className="text-[11px] text-purple-400 hover:text-purple-300 font-semibold"
          >
            Refresh 🔄
          </button>
        </div>

        {isLoading && logs.length === 0 && (
          <div className="p-8 text-center text-slate-500 text-xs animate-pulse">
            Loading agent execution logs...
          </div>
        )}

        {!isLoading && logs.length === 0 && (
          <div className="p-6 text-center rounded-2xl bg-slate-900 border border-slate-800 text-slate-400 text-xs space-y-2">
            <span className="text-2xl block">💤</span>
            <p className="font-medium text-slate-300">No agent cycles recorded yet</p>
            <p className="text-[11px]">
              Tap one of the buttons above to trigger an autonomous agent cycle and inspect its decisions in real time!
            </p>
          </div>
        )}

        {logs.map((log) => (
          <div
            key={log.id}
            className="p-4 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3.5 animate-fadeIn"
          >
            {/* Cycle Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {log.trigger}
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <span className="text-[10px] font-bold text-emerald-400">✓ Verified</span>
            </div>

            {/* STEP 1: OBSERVED */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-teal-300">
                <span>👁️</span> 1. OBSERVED
              </div>
              <p className="text-xs text-slate-300 leading-snug bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                {log.observed?.summary}
              </p>
              <div className="flex gap-2 text-[10px] text-slate-400 pt-0.5">
                <span>Meals: {log.observed?.mealsCount}</span>
                <span>• Cravings: {log.observed?.cravingsCount}</span>
                <span>• Memories: {log.observed?.memories?.length || 0}</span>
              </div>
            </div>

            {/* STEP 2: REASONED */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-300">
                <span>🧠</span> 2. REASONED
              </div>
              <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80 space-y-1.5 text-xs">
                <p className="text-slate-300 leading-snug">
                  <span className="text-blue-400 font-bold block text-[11px] mb-0.5">
                    Clinical Hypothesis:
                  </span>
                  {log.reasoned?.clinicalHypothesis}
                </p>
                <p className="text-slate-400 text-[11px] border-t border-slate-800/60 pt-1">
                  <span className="font-bold text-slate-300">Thought Process:</span>{' '}
                  {log.reasoned?.thoughtProcess}
                </p>
              </div>
            </div>

            {/* STEP 3: SAFETY VERDICT */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <span>🛡️</span> 3. SAFETY AGENT VERDICT
              </div>

              {log.safetyVerdicts?.map((sv, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                    sv.status === 'BLOCKED'
                      ? 'bg-red-950/70 border-red-500/60 text-red-100'
                      : sv.status === 'REWRITTEN'
                      ? 'bg-amber-950/70 border-amber-500/60 text-amber-100'
                      : 'bg-emerald-950/70 border-emerald-500/50 text-emerald-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold">
                      Tool: {sv.action?.toolName}
                    </span>
                    <span
                      className={`font-black text-[10px] uppercase px-2 py-0.5 rounded-full ${
                        sv.status === 'BLOCKED'
                          ? 'bg-red-600 text-white'
                          : sv.status === 'REWRITTEN'
                          ? 'bg-amber-500 text-amber-950'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {sv.status}
                    </span>
                  </div>

                  <p className="text-[11px] leading-tight opacity-90">{sv.reason}</p>

                  {sv.reviewerNotes && (
                    <p className="text-[10px] italic opacity-80 pt-0.5">
                      Reviewer Note: {sv.reviewerNotes}
                    </p>
                  )}

                  {sv.status === 'REWRITTEN' && sv.originalAction && (
                    <div className="text-[10px] pt-1 border-t border-amber-600/40 space-y-0.5">
                      <p className="text-amber-300 line-through">
                        Proposed: {String(sv.originalAction.params?.text ?? '')}
                      </p>
                      <p className="text-emerald-300 font-medium">
                        Sanitized: {String(sv.action?.params?.text ?? '')}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* STEP 4: ACTED */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <span>⚡</span> 4. ACTED (EXECUTION)
              </div>
              <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80 space-y-1.5">
                {log.acted?.map((a, idx) => (
                  <div key={idx} className="text-[11px] flex items-center justify-between">
                    <span className="font-mono text-slate-300">
                      call {a.toolName}()
                    </span>
                    <span
                      className={`font-bold uppercase text-[9px] px-1.5 py-0.5 rounded ${
                        a.status === 'blocked'
                          ? 'bg-red-900 text-red-200'
                          : a.status === 'rewritten_and_executed'
                          ? 'bg-amber-900 text-amber-200'
                          : 'bg-emerald-900 text-emerald-200'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* STEP 5: VERIFIED */}
            <div className="pt-1 text-[11px] text-slate-400 flex items-center justify-between border-t border-slate-800/80">
              <span>{log.verified?.verificationNotes}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
