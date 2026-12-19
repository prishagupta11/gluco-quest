'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { compressImageToUnder1MB } from '@/lib/imageCompression';
import { awardCoins, logMealToFirestore, MealItem } from '@/lib/coins';
import { PlateAnalysisResult } from '@/app/api/plate/route';
import CoinEarnAnimation from './CoinEarnAnimation';

interface SnapPlateProps {
  uid?: string;
  onMealLogged?: () => void;
}

export function SnapPlate({ uid = 'guest_user', onMealLogged }: SnapPlateProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [compressionInfo, setCompressionInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlateAnalysisResult | null>(null);

  // Edit items mode
  const [isEditing, setIsEditing] = useState(false);
  const [editableItems, setEditableItems] = useState<MealItem[]>([]);

  // Logging & Coins
  const [isLogging, setIsLogging] = useState(false);
  const [loggedSuccess, setLoggedSuccess] = useState<boolean>(false);
  const [coinsAwarded, setCoinsAwarded] = useState<number | null>(null);
  const [totalCoins, setTotalCoins] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Client-side file selection and compression
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setLoggedSuccess(false);
    setCoinsAwarded(null);

    // Rule 5: Video uploads strictly prohibited
    if (file.type.startsWith('video/')) {
      setError('Video uploads are strictly prohibited under Rule 5. Please upload a meal photo.');
      return;
    }

    try {
      setCompressing(true);

      // Local preview (never stored on server)
      const localUrl = URL.createObjectURL(file);
      setPreviewUrl(localUrl);

      // Compress client-side to strictly under 1 MB
      const compressed = await compressImageToUnder1MB(file);
      const originalMb = (compressed.originalSizeBytes / (1024 * 1024)).toFixed(2);
      const compressedKb = Math.round(compressed.compressedSizeBytes / 1024);
      setCompressionInfo(`Compressed: ${originalMb} MB → ${compressedKb} KB (< 1 MB limit)`);

      // Automatically trigger analysis
      await analyzePlate(compressed.base64, compressed.mimeType);
    } catch (err: unknown) {
      const e = err as Error;
      setError(e.message || 'Failed to compress meal image.');
    } finally {
      setCompressing(false);
    }
  };

  const analyzePlate = async (base64Image: string, mimeType: string) => {
    setAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/plate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image, mimeType }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to analyze plate.');
      }

      setResult(data);
      setEditableItems(data.items || []);
    } catch (err: unknown) {
      const e = err as Error;
      setError(e.message || 'Network error analyzing plate. Please retry.');
    } finally {
      setAnalyzing(false);
    }
  };

  // Re-run eating order calculation when items are edited
  const recomputeEatingOrder = (items: MealItem[]) => {
    const fiber = items.filter((i) => i.category === 'fiber').map((i) => i.name);
    const proteinFat = items.filter((i) => i.category === 'protein_fat').map((i) => i.name);
    const carbs = items.filter((i) => i.category === 'carb').map((i) => i.name);

    const newEatingOrder = [...fiber, ...proteinFat, ...carbs];
    const newTotalCalories = items.reduce((sum, item) => sum + (item.estCalories || 0), 0);

    return { newEatingOrder, newTotalCalories };
  };

  const handleSaveEdits = () => {
    if (!result) return;
    const { newEatingOrder, newTotalCalories } = recomputeEatingOrder(editableItems);

    setResult({
      ...result,
      items: editableItems,
      eatingOrder: newEatingOrder,
      totalCalories: newTotalCalories,
    });
    setIsEditing(false);
  };

  const handleItemChange = (index: number, field: keyof MealItem, value: unknown) => {
    const updated = [...editableItems];
    updated[index] = { ...updated[index], [field]: value };
    setEditableItems(updated);
  };

  const handleRemoveItem = (index: number) => {
    setEditableItems(editableItems.filter((_, i) => i !== index));
  };

  const handleAddItem = () => {
    setEditableItems([
      ...editableItems,
      {
        name: 'New Item',
        category: 'fiber',
        estCalories: 50,
        confidence: 1.0,
      },
    ]);
  };

  // Log meal and award coins
  const handleAteInThisOrder = async () => {
    if (!result || isLogging) return;
    setIsLogging(true);
    setError(null);

    try {
      // 1. Log to Firestore (users/{uid}/meals) - NEVER sends the image!
      await logMealToFirestore(uid, {
        items: result.items,
        eatingOrder: result.eatingOrder,
        totalCalories: result.totalCalories,
        suitabilityNote: result.suitabilityNote,
        adheredToOrder: true,
      });

      // 2. Award coins via awardCoins
      const coinResult = await awardCoins(uid, 'order_meal');
      setCoinsAwarded(coinResult.coinsAwarded);
      setTotalCoins(coinResult.newTotal);
      setLoggedSuccess(true);

      // 3. Proactive Agent Trigger: Orchestrator schedules Move Snack ~35 mins later
      fetch('/api/agent/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid,
          trigger: 'meal_logged',
          contextData: { meal: result },
        }),
      }).catch((agentErr) => console.warn('Proactive agent trigger error:', agentErr));

      if (onMealLogged) {
        onMealLogged();
      }
    } catch (err: unknown) {
      const e = err as Error;
      setError(e.message || 'Failed to log meal and award coins.');
    } finally {
      setIsLogging(false);
    }
  };

  const formatCalorieRange = (calories: number) => {
    if (!calories || calories <= 0) return '0 kcal';
    const low = Math.max(0, Math.round((calories * 0.9) / 10) * 10);
    const high = Math.round((calories * 1.1) / 10) * 10;
    return `approx ${low}–${high} kcal`;
  };

  const resetCapture = () => {
    setResult(null);
    setPreviewUrl(null);
    setCompressionInfo(null);
    setError(null);
    setLoggedSuccess(false);
    setCoinsAwarded(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  return (
    <div className="w-full max-w-[390px] mx-auto p-4 space-y-4">
      {/* Coin Animation */}
      <CoinEarnAnimation
        amount={coinsAwarded || 20}
        reason="Right-Order Meal"
        show={loggedSuccess}
      />

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">Snap Your Plate</h2>
          <p className="text-xs text-slate-500">Glucose sequencing for Indian meals</p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-100 text-teal-800">
          Rule 5: No Photos Stored
        </span>
      </div>

      {/* Upload & Camera Buttons */}
      {!previewUrl && (
        <div className="space-y-3">
          <div className="border-2 border-dashed border-teal-300 rounded-3xl p-6 text-center bg-teal-50/50 flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center text-3xl shadow-sm">
              📸
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-teal-950">Capture your thali, bowl, or snack</p>
              <p className="text-[11px] text-teal-800 leading-snug">
                Dal, roti, sabzi, rice, chaat, or mess food. Auto-compressed under 1 MB.
              </p>
            </div>

            <div className="flex gap-2 w-full pt-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex-1 py-3 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <span>📷</span> Open Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 py-3 px-3 rounded-xl bg-white hover:bg-teal-50 active:scale-[0.98] text-teal-900 font-semibold text-xs border border-teal-300 transition-all flex items-center justify-center gap-1.5"
              >
                <span>🖼️</span> Gallery
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compression & Loading States */}
      {(compressing || analyzing) && (
        <div className="p-5 rounded-2xl bg-white border border-teal-200 shadow-sm text-center space-y-3 animate-pulse">
          <div className="w-10 h-10 border-3 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-teal-950">
              {compressing ? 'Compressing image client-side...' : 'Analyzing Indian Meal with Gemini AI...'}
            </p>
            <p className="text-[11px] text-teal-700">
              {compressing
                ? 'Scaling to under 1 MB limit'
                : 'Detecting dal, roti, sabzi and sequencing optimal eating order'}
            </p>
          </div>
        </div>
      )}

      {/* Compression Badge */}
      {compressionInfo && (
        <div className="px-3 py-1.5 bg-slate-100 rounded-xl text-[11px] text-slate-600 flex items-center justify-between border border-slate-200">
          <span>⚡ Client-side compression:</span>
          <span className="font-semibold text-slate-800">{compressionInfo}</span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-900 text-xs space-y-2">
          <p className="font-bold flex items-center gap-1">
            <span>⚠️</span> Error
          </p>
          <p>{error}</p>
          <button
            type="button"
            onClick={resetCapture}
            className="text-[11px] font-bold text-red-700 underline"
          >
            Try again with another photo
          </button>
        </div>
      )}

      {/* Fallback if photo has NO food */}
      {result && !result.hasFood && (
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-300 text-center space-y-3">
          <div className="text-3xl">🔍🍽️</div>
          <h3 className="font-bold text-sm text-amber-950">No Food Detected</h3>
          <p className="text-xs text-amber-900 leading-relaxed">
            {result.suitabilityNote ||
              'We could not identify any meal items in this image. Please take a clear top-down photo of your food.'}
          </p>
          <button
            type="button"
            onClick={resetCapture}
            className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-sm"
          >
            Retake Meal Photo
          </button>
        </div>
      )}

      {/* Food Analysis Results */}
      {result && result.hasFood && (
        <div className="space-y-4">
          {/* Calorie Range & Suitability Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-emerald-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Estimated Energy
              </span>
              <span className="text-sm font-extrabold text-emerald-950 px-2.5 py-0.5 rounded-full bg-white border border-emerald-300">
                {formatCalorieRange(result.totalCalories)}
              </span>
            </div>
            <p className="text-xs text-emerald-900 leading-relaxed">
              {result.suitabilityNote}
            </p>
          </div>

          {/* Numbered Eating Order (Big Steps) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Glucose Eating Order
              </h3>
              <span className="text-[10px] text-teal-700 font-medium">
                Fiber → Protein/Fat → Carbs
              </span>
            </div>

            <div className="space-y-2">
              {result.eatingOrder.map((itemName, index) => {
                const itemObj = result.items.find((i) => i.name === itemName);
                const category = itemObj?.category || 'carb';

                const categoryLabel =
                  category === 'fiber'
                    ? '1. Fiber First'
                    : category === 'protein_fat'
                    ? '2. Protein & Fat'
                    : '3. Carbs Last';

                const badgeBg =
                  category === 'fiber'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : category === 'protein_fat'
                    ? 'bg-blue-100 text-blue-800 border-blue-300'
                    : 'bg-amber-100 text-amber-800 border-amber-300';

                return (
                  <div
                    key={`${itemName}-${index}`}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-white border border-slate-200 shadow-sm"
                  >
                    <div className="w-8 h-8 rounded-xl bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{itemName}</p>
                      <span className={`inline-block text-[10px] font-semibold px-2 py-0.2 rounded-md border ${badgeBg}`}>
                        {categoryLabel}
                      </span>
                    </div>
                    {itemObj && (
                      <span className="text-xs font-medium text-slate-500 shrink-0">
                        ~{itemObj.estCalories} kcal
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Identified Items with Confidence Badges */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Identified Plate Items ({result.items.length})
              </h3>
              <button
                type="button"
                onClick={() => setIsEditing(!isEditing)}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline"
              >
                {isEditing ? 'Cancel' : 'Edit items'}
              </button>
            </div>

            {/* View Mode */}
            {!isEditing ? (
              <div className="grid grid-cols-1 gap-2">
                {result.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{item.name}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          item.category === 'fiber'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.category === 'protein_fat'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.category.replace('_', ' & ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">
                        {Math.round(item.confidence * 100)}% match
                      </span>
                      <span className="font-semibold text-slate-800">{item.estCalories} kcal</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Edit Mode */
              <div className="space-y-2 p-3 bg-slate-50 border border-teal-300 rounded-2xl">
                <p className="text-[11px] text-slate-600 font-medium">
                  Adjust items, fix misidentifications, or reclassify:
                </p>
                {editableItems.map((item, idx) => (
                  <div key={idx} className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                        className="flex-1 p-1.5 text-xs border rounded-lg border-slate-300 text-slate-900"
                        placeholder="Item name"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="px-2 text-xs font-bold text-red-600 hover:text-red-800"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex gap-2 items-center text-xs">
                      <select
                        value={item.category}
                        onChange={(e) => handleItemChange(idx, 'category', e.target.value)}
                        className="p-1.5 text-xs border rounded-lg border-slate-300 text-slate-900"
                      >
                        <option value="fiber">Fiber</option>
                        <option value="protein_fat">Protein & Fat</option>
                        <option value="carb">Carbohydrate</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <span className="text-slate-500 text-[11px]">kcal:</span>
                        <input
                          type="number"
                          value={item.estCalories}
                          onChange={(e) =>
                            handleItemChange(idx, 'estCalories', parseInt(e.target.value, 10) || 0)
                          }
                          className="w-16 p-1 text-xs border rounded-lg border-slate-300 text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex-1 py-1.5 text-xs font-semibold text-teal-800 bg-teal-100 rounded-lg hover:bg-teal-200"
                  >
                    + Add Item
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdits}
                    className="flex-1 py-1.5 text-xs font-bold text-white bg-teal-700 rounded-lg hover:bg-teal-800 shadow-sm"
                  >
                    Update &amp; Re-Order
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action: "I ate in this order" */}
          <div className="pt-2 space-y-2">
            {!loggedSuccess ? (
              <button
                type="button"
                onClick={handleAteInThisOrder}
                disabled={isLogging}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 active:scale-[0.98] text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>✅</span>
                <span>{isLogging ? 'Logging Meal...' : 'I ate in this order (+20 Coins)'}</span>
              </button>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 text-center space-y-2 animate-in zoom-in-95 duration-200">
                <div className="text-2xl">🪙✨</div>
                <h4 className="font-extrabold text-sm text-emerald-900">
                  +{coinsAwarded} Coins Awarded!
                </h4>
                <p className="text-xs text-emerald-800">
                  Meal logged to your glucose profile. Total balance: <strong>{totalCoins} Coins</strong>.
                </p>
                <div className="flex gap-2 pt-1 justify-center">
                  <Link
                    href="/rewards"
                    className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-1"
                  >
                    <span>🎁</span> Redeem Snacks
                  </Link>
                  <button
                    type="button"
                    onClick={resetCapture}
                    className="py-1.5 px-3 rounded-xl bg-white border border-emerald-300 text-emerald-900 font-semibold text-xs hover:bg-emerald-100"
                  >
                    Snap another meal
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={resetCapture}
              className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 text-center"
            >
              Retake or pick another image
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SnapPlate;
