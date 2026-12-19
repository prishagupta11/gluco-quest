'use client';

import React, { useState } from 'react';
import {
  INDIAN_SWAP_TABLE,
  CravingCategory,
  SwapTableEntry,
  logCravingToFirestore,
} from '@/lib/cravings';
import { awardCoins } from '@/lib/coins';
import LowSugarGate from './LowSugarGate';
import CoinEarnAnimation from './CoinEarnAnimation';
import { CravingVariationResult } from '@/app/api/craving/route';

interface CravingDecoderProps {
  uid?: string;
  onCoinsUpdated?: (newTotal: number) => void;
}

export function CravingDecoder({
  uid = 'demo_user_101',
  onCoinsUpdated,
}: CravingDecoderProps) {
  const [selectedCategory, setSelectedCategory] = useState<CravingCategory | null>(null);
  const [gatePassed, setGatePassed] = useState<boolean>(false);
  const [loadingAi, setLoadingAi] = useState<boolean>(false);
  const [aiVariation, setAiVariation] = useState<CravingVariationResult | null>(null);
  const [selectedItemName, setSelectedItemName] = useState<string>('');

  // Resolution state
  const [isLogging, setIsLogging] = useState<boolean>(false);
  const [resolvedSuccess, setResolvedSuccess] = useState<boolean>(false);
  const [coinsAwarded, setCoinsAwarded] = useState<number | null>(null);
  const [totalCoins, setTotalCoins] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // When user picks a category
  const handleSelectCategory = (category: CravingCategory) => {
    setSelectedCategory(category);
    setGatePassed(false);
    setResolvedSuccess(false);
    setCoinsAwarded(null);
    setAiVariation(null);
    setErrorMessage(null);
  };

  // When user passes the Low Sugar Gate
  const handleGateConfirmedSafe = async () => {
    setGatePassed(true);
    if (!selectedCategory) return;

    setLoadingAi(true);
    try {
      const res = await fetch('/api/craving', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: selectedCategory,
          item: selectedItemName || selectedCategory,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setAiVariation(data.aiVariation);
      }
    } catch (err) {
      console.warn('Failed to load AI craving variation:', err);
    } finally {
      setLoadingAi(false);
    }
  };

  // "I'll try this" button
  const handleAcceptSwap = async () => {
    if (!selectedCategory || isLogging) return;
    setIsLogging(true);
    setErrorMessage(null);

    const tableSwap = INDIAN_SWAP_TABLE[selectedCategory];

    try {
      // 1. Log craving to Firestore users/{uid}/cravings
      await logCravingToFirestore(uid, {
        cravingCategory: selectedCategory,
        cravingName: selectedItemName || tableSwap.categoryLabel,
        chosenSwap: tableSwap.smartSwapName,
        variationName: aiVariation?.variationName,
      });

      // 2. Award +10 coins via awardCoins (enforced on server)
      const coinResult = await awardCoins(uid, 'craving_swap');

      if (!coinResult.success && coinResult.capReached) {
        setErrorMessage(coinResult.message || 'Daily limit reached for craving swaps (max 3/day).');
      } else {
        setCoinsAwarded(coinResult.coinsAwarded);
        setTotalCoins(coinResult.newTotal);
        setResolvedSuccess(true);
        if (onCoinsUpdated && coinResult.newTotal) {
          onCoinsUpdated(coinResult.newTotal);
        }
      }
    } catch (err: unknown) {
      const e = err as Error;
      setErrorMessage(e.message || 'Failed to record swap.');
    } finally {
      setIsLogging(false);
    }
  };

  const resetAll = () => {
    setSelectedCategory(null);
    setGatePassed(false);
    setAiVariation(null);
    setResolvedSuccess(false);
    setCoinsAwarded(null);
    setErrorMessage(null);
    setSelectedItemName('');
  };

  const activeTableEntry: SwapTableEntry | null = selectedCategory
    ? INDIAN_SWAP_TABLE[selectedCategory]
    : null;

  return (
    <div className="w-full max-w-[390px] mx-auto p-4 space-y-4">
      {/* Coin Animation */}
      <CoinEarnAnimation
        amount={coinsAwarded || 10}
        reason="Craving Swap Accepted"
        show={resolvedSuccess}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">Craving Decoder</h2>
          <p className="text-xs text-slate-500">Transform sudden urges into steady glucose</p>
        </div>
        <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
          Rule 2: Low-Sugar Gate First
        </span>
      </div>

      {/* Step 1: Category Picker */}
      {!selectedCategory && (
        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            What is your body craving right now?
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            {Object.values(INDIAN_SWAP_TABLE).map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() => handleSelectCategory(item.category)}
                className="p-3.5 rounded-3xl bg-white border border-slate-200 hover:border-teal-400 active:scale-[0.98] transition-all text-left shadow-xs flex flex-col justify-between gap-2 group"
              >
                <div className="w-10 h-10 rounded-2xl bg-slate-50 group-hover:bg-teal-50 flex items-center justify-center text-xl transition-colors">
                  {item.categoryEmoji}
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900 group-hover:text-teal-900">
                    {item.categoryLabel}
                  </h4>
                  <p className="text-[10px] text-slate-500 leading-tight truncate">
                    {item.cravedItems.slice(0, 2).join(', ')}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
            💡 <strong>Why cravings happen:</strong> Rapid drops in blood sugar or post-stress cortisol surges often trigger intense sugar or salt cravings. We verify your safety first!
          </div>
        </div>
      )}

      {/* Step 2: Mandatory Low-Sugar Gate (Rule 2 Enforcement) */}
      {selectedCategory && !gatePassed && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-semibold text-slate-500">
              Selected: <strong>{activeTableEntry?.categoryLabel}</strong>
            </span>
            <button
              type="button"
              onClick={resetAll}
              className="text-xs text-slate-400 hover:text-slate-700 underline"
            >
              Change
            </button>
          </div>

          {/* Clinician-reviewed Low Sugar Gate */}
          <LowSugarGate
            title="Safety Check Before Swap"
            onConfirm={handleGateConfirmedSafe}
            onLow={() => {
              // Hypoglycemia triage is already shown inside LowSugarGate
            }}
          />
        </div>
      )}

      {/* Step 3: Verified Safe -> Display Curated Swap & AI Variation */}
      {selectedCategory && gatePassed && activeTableEntry && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Header pill */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <span>✅</span>
              <span>Sugar Stable: Safe for Smart Swap</span>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="text-xs text-slate-400 hover:text-slate-700 underline"
            >
              Reset
            </button>
          </div>

          {/* Curated Indian Food Swap Card */}
          <div className="p-4 rounded-3xl bg-white border border-teal-300 shadow-md space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">
                  Recommended Clinician Swap
                </span>
                <h3 className="font-extrabold text-base text-slate-900 leading-tight mt-0.5">
                  {activeTableEntry.smartSwapName}
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {activeTableEntry.hindiName}
                </span>
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 shrink-0">
                ⏱️ {activeTableEntry.prepTime}
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              {activeTableEntry.swapDescription}
            </p>

            {/* Nutrition & Science Badges */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="p-2.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-[11px] text-emerald-950 space-y-1">
                <p className="font-bold flex items-center gap-1 text-emerald-800">
                  <span>📊</span> Calorie &amp; Sugar Difference
                </p>
                <p>{activeTableEntry.approxNutrients}</p>
              </div>

              <div className="p-2.5 bg-slate-50 rounded-2xl text-[11px] text-slate-700 space-y-0.5">
                <p className="font-bold text-slate-900 flex items-center gap-1">
                  <span>🔬</span> Why it prevents glucose spikes:
                </p>
                <p className="text-slate-600">{activeTableEntry.glycemicImpact}</p>
              </div>
            </div>
          </div>

          {/* Gemini AI Kitchen Variation Card */}
          <div className="p-4 rounded-3xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-base">✨</span>
                <h4 className="font-bold text-xs text-teal-950 uppercase tracking-wider">
                  Gemini Kitchen Variation
                </h4>
              </div>
              <span className="text-[10px] font-semibold text-teal-700">
                screenOutput() Verified
              </span>
            </div>

            {loadingAi ? (
              <div className="py-6 text-center space-y-2">
                <div className="w-7 h-7 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-teal-800 font-medium animate-pulse">
                  Customizing Indian kitchen recipe...
                </p>
              </div>
            ) : aiVariation ? (
              <div className="space-y-2.5 text-xs">
                <div>
                  <h5 className="font-extrabold text-sm text-slate-900">
                    {aiVariation.variationName}
                  </h5>
                  <span className="text-[10px] text-slate-500 font-medium">
                    Ready in {aiVariation.prepTime}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-2xl border border-teal-200 space-y-1">
                  <p className="font-bold text-[11px] text-teal-900">2-Minute Quick Recipe:</p>
                  <p className="text-slate-700 leading-relaxed">{aiVariation.quickRecipe}</p>
                </div>

                <p className="text-[11px] text-emerald-900 italic">
                  &ldquo;{aiVariation.whyItWorks}&rdquo;
                </p>
              </div>
            ) : null}
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl text-xs text-amber-900">
              ⚠️ {errorMessage}
            </div>
          )}

          {/* Action: "I'll try this" */}
          <div className="pt-1 space-y-2">
            {!resolvedSuccess ? (
              <button
                type="button"
                disabled={isLogging || loadingAi}
                onClick={handleAcceptSwap}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 active:scale-[0.98] text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>🌟</span>
                <span>{isLogging ? 'Logging Swap...' : "I'll try this (+10 Coins)"}</span>
              </button>
            ) : (
              <div className="p-4 rounded-3xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 text-center space-y-2 animate-in zoom-in-95 duration-200">
                <div className="text-2xl">🪙🎉</div>
                <h4 className="font-extrabold text-sm text-emerald-900">
                  +{coinsAwarded} Coins Awarded!
                </h4>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  Craving swap logged to <code className="text-[10px]">users/{uid}/cravings</code>. Total Balance: <strong>{totalCoins} Coins</strong>.
                </p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="mt-1 text-xs font-bold text-emerald-900 underline hover:text-emerald-950"
                >
                  Decode another craving
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default CravingDecoder;
