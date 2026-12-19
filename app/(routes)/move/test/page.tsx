'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  checkBodyVisibility,
  PoseHysteresisTracker,
  DEFAULT_THRESHOLDS,
  PoseThresholds,
  JointAngles,
} from '@/lib/poseDetection';
import { getPoseLandmarker, drawPoseSkeleton } from '@/lib/mediapipeService';

export default function MoveTestPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Thresholds state
  const [thresholds, setThresholds] = useState<PoseThresholds>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('glucoquest_move_thresholds');
      if (saved) {
        try {
          return { ...DEFAULT_THRESHOLDS, ...JSON.parse(saved) };
        } catch {
          // fallback
        }
      }
    }
    return DEFAULT_THRESHOLDS;
  });

  // Diagnostic live states
  const [angles, setAngles] = useState<JointAngles>({
    leftKnee: 180,
    rightKnee: 180,
    avgKnee: 180,
    leftHip: 180,
    rightHip: 180,
    avgHip: 180,
  });
  const [headY, setHeadY] = useState<number>(0);
  const [headDrop, setHeadDrop] = useState<number>(0);
  const [squatState, setSquatState] = useState<'standing' | 'down'>('standing');
  const [duckState, setDuckState] = useState<'upright' | 'ducking'>('upright');
  const [squatReps, setSquatReps] = useState<number>(0);
  const [guidanceMessage, setGuidanceMessage] = useState<string>('Initializing camera...');
  const [isFullBodyVisible, setIsFullBodyVisible] = useState<boolean>(false);
  const [actualFps, setActualFps] = useState<number>(0);
  const [savedNotification, setSavedNotification] = useState<boolean>(false);

  // References for animation loop
  const trackerRef = useRef<PoseHysteresisTracker>(new PoseHysteresisTracker(thresholds));
  const animationFrameIdRef = useRef<number | null>(null);
  const lastInferenceTimeRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const lastFpsCalcTimeRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

  // Update tracker when thresholds change
  useEffect(() => {
    trackerRef.current.updateThresholds(thresholds);
  }, [thresholds]);

  // Start webcam and pose detection
  useEffect(() => {
    let isMounted = true;
    const videoEl = videoRef.current;

    async function init() {
      try {
        lastFpsCalcTimeRef.current = performance.now();
        setIsLoading(true);
        setErrorMessage(null);

        // 1. Initialize Pose Landmarker
        const poseLandmarker = await getPoseLandmarker();
        if (!isMounted) return;

        // 2. Request webcam with low-end mobile friendly resolution (480x360)
        const constraints: MediaStreamConstraints = {
          video: {
            width: { ideal: 480 },
            height: { ideal: 360 },
            facingMode: 'user',
          },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!isMounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setIsLoading(false);

        // 3. Inference loop throttled to thresholds.targetFps
        const runInference = () => {
          if (!isMounted) return;

          const video = videoRef.current;
          const canvas = canvasRef.current;

          if (video && canvas && video.readyState >= 2 && !video.paused) {
            const now = performance.now();
            const minInterval = 1000 / thresholds.targetFps;

            // Throttle vision model execution to target FPS
            if (now - lastInferenceTimeRef.current >= minInterval) {
              lastInferenceTimeRef.current = now;
              frameCountRef.current += 1;

              // FPS calculation every 1000ms
              if (now - lastFpsCalcTimeRef.current >= 1000) {
                setActualFps(frameCountRef.current);
                frameCountRef.current = 0;
                lastFpsCalcTimeRef.current = now;
              }

              // Match canvas resolution to video
              if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                canvas.width = video.videoWidth || 480;
                canvas.height = video.videoHeight || 360;
              }

              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                try {
                  const result = poseLandmarker.detectForVideo(video, now);
                  if (result && result.landmarks && result.landmarks.length > 0) {
                    const landmarks = result.landmarks[0];
                    const processed = trackerRef.current.processLandmarks(landmarks);
                    const visibility = checkBodyVisibility(landmarks);

                    setAngles(processed.angles);
                    setHeadY(Math.round(processed.headY * 100) / 100);
                    setHeadDrop(processed.headDrop);
                    setSquatState(processed.squatState);
                    setDuckState(processed.duckState);
                    setSquatReps(processed.squatReps);
                    setIsFullBodyVisible(visibility.isFullBodyVisible);
                    setGuidanceMessage(visibility.guidanceMessage);

                    // Pick skeleton color based on active state
                    let skeletonColor = '#10B981'; // green for standing
                    if (processed.squatState === 'down') {
                      skeletonColor = '#06B6D4'; // cyan for squat
                    } else if (processed.duckState === 'ducking') {
                      skeletonColor = '#F59E0B'; // amber for duck
                    }

                    drawPoseSkeleton(ctx, landmarks, canvas.width, canvas.height, skeletonColor);
                  } else {
                    setGuidanceMessage('No person detected in frame.');
                    setIsFullBodyVisible(false);
                  }
                } catch (infErr) {
                  console.warn('Pose inference error:', infErr);
                }
              }
            }
          }

          animationFrameIdRef.current = requestAnimationFrame(runInference);
        };

        animationFrameIdRef.current = requestAnimationFrame(runInference);
      } catch (err: unknown) {
        console.error('MoveTestPage init error:', err);
        const e = err as Error;
        if (isMounted) {
          setIsLoading(false);
          setErrorMessage(
            e.name === 'NotAllowedError'
              ? 'Camera permission was denied. Please allow camera access in browser settings.'
              : `Failed to start camera/model: ${e.message}`
          );
        }
      }
    }

    init();

    return () => {
      isMounted = false;
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };
  }, [thresholds.targetFps]);

  const handleSaveThresholds = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('glucoquest_move_thresholds', JSON.stringify(thresholds));
      setSavedNotification(true);
      setTimeout(() => setSavedNotification(false), 2500);
    }
  };

  const handleResetDefaults = () => {
    setThresholds(DEFAULT_THRESHOLDS);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('glucoquest_move_thresholds');
    }
  };

  const handleResetReps = () => {
    trackerRef.current.reset();
    setSquatReps(0);
    setSquatState('standing');
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-900 text-white p-4 pb-20 space-y-4">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <Link
          href="/move"
          className="text-xs px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-teal-300 font-medium"
        >
          ← Back to Game
        </Link>
        <h1 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
          <span>🔧</span> Joint Angle Calibration
        </h1>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-900/60 text-teal-300 border border-teal-700">
          {actualFps} FPS
        </span>
      </div>

      {/* Error state */}
      {errorMessage && (
        <div className="p-3 bg-red-900/80 border border-red-500 rounded-xl text-xs text-red-200">
          {errorMessage}
        </div>
      )}

      {/* Camera & Canvas Viewport */}
      <div className="relative w-full aspect-[4/3] bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-xl flex items-center justify-center">
        {isLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 z-20 space-y-2">
            <div className="w-8 h-8 border-4 border-teal-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-teal-300 font-medium">Loading MediaPipe Pose Model...</p>
          </div>
        )}

        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 opacity-60"
        />

        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
        />

        {/* State Badges Overlay */}
        <div className="absolute top-2 left-2 z-20 flex flex-col gap-1.5">
          <div
            className={`px-2.5 py-1 rounded-full text-xs font-black shadow-md uppercase tracking-wider ${
              squatState === 'down'
                ? 'bg-cyan-400 text-slate-950 animate-pulse'
                : 'bg-emerald-500 text-slate-950'
            }`}
          >
            {squatState === 'down' ? '🏋️ SQUAT DOWN' : '🧍 STANDING'}
          </div>

          {duckState === 'ducking' && (
            <div className="px-2.5 py-1 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-md animate-pulse">
              🦆 DUCKING!
            </div>
          )}
        </div>

        {/* Reps count badge */}
        <div className="absolute top-2 right-2 z-20 px-3 py-1 rounded-xl bg-slate-950/80 border border-slate-700 text-right">
          <div className="text-[10px] text-slate-400 font-bold uppercase">Squat Reps</div>
          <div className="text-xl font-black text-amber-300">{squatReps}</div>
        </div>

        {/* Guidance Banner */}
        <div
          className={`absolute bottom-2 inset-x-2 z-20 p-2 rounded-xl text-xs text-center font-semibold transition-all ${
            isFullBodyVisible
              ? 'bg-emerald-950/80 border border-emerald-500/50 text-emerald-200'
              : 'bg-amber-950/90 border border-amber-500 text-amber-200 animate-pulse'
          }`}
        >
          {guidanceMessage}
        </div>
      </div>

      {/* Live Angles Card */}
      <div className="p-3.5 bg-slate-800/80 border border-slate-700 rounded-2xl space-y-2.5">
        <div className="flex justify-between items-center">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Live Joint Metrics
          </h2>
          <button
            type="button"
            onClick={handleResetReps}
            className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200"
          >
            Reset Reps
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">Avg Knee Angle</span>
            <span
              className={`text-lg font-black ${
                angles.avgKnee <= thresholds.squatDownAngle
                  ? 'text-cyan-300'
                  : angles.avgKnee >= thresholds.standUpAngle
                  ? 'text-emerald-400'
                  : 'text-yellow-400'
              }`}
            >
              {angles.avgKnee}°
            </span>
          </div>

          <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">Left / Right Knee</span>
            <span className="text-xs font-mono font-bold text-slate-200 mt-1 block">
              {angles.leftKnee}° / {angles.rightKnee}°
            </span>
          </div>

          <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">Head Drop</span>
            <span
              className={`text-lg font-black ${
                duckState === 'ducking' ? 'text-amber-400' : 'text-slate-200'
              }`}
            >
              {Math.round(headDrop * 100)}%
            </span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 flex justify-between px-1">
          <span>Avg Hip: {angles.avgHip}°</span>
          <span>Head Y: {headY}</span>
          <span>Full Body: {isFullBodyVisible ? '✅ Yes' : '❌ Incomplete'}</span>
        </div>
      </div>

      {/* Threshold Tuning Sliders */}
      <div className="p-4 bg-slate-800/80 border border-slate-700 rounded-2xl space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Tune Thresholds for Phone
          </h2>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="text-[10px] text-teal-400 hover:underline"
          >
            Reset Defaults
          </button>
        </div>

        {/* Squat Down Angle Slider */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300 font-medium">Squat Down Threshold (Knee Angle):</span>
            <span className="font-bold text-cyan-400">{thresholds.squatDownAngle}°</span>
          </div>
          <input
            type="range"
            min={90}
            max={140}
            step={1}
            value={thresholds.squatDownAngle}
            onChange={(e) =>
              setThresholds((prev) => ({ ...prev, squatDownAngle: Number(e.target.value) }))
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
          <p className="text-[10px] text-slate-400">
            Knee angle must drop to or below this angle to count as &quot;down&quot;.
          </p>
        </div>

        {/* Stand Up Angle Slider */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300 font-medium">Stand Up Threshold (Knee Angle):</span>
            <span className="font-bold text-emerald-400">{thresholds.standUpAngle}°</span>
          </div>
          <input
            type="range"
            min={140}
            max={175}
            step={1}
            value={thresholds.standUpAngle}
            onChange={(e) =>
              setThresholds((prev) => ({ ...prev, standUpAngle: Number(e.target.value) }))
            }
            className="w-full accent-emerald-400 cursor-pointer"
          />
          <p className="text-[10px] text-slate-400">
            Knee angle must extend to or above this angle to complete the rep (hysteresis).
          </p>
        </div>

        {/* Duck Drop Slider */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300 font-medium">Duck Head Drop Threshold:</span>
            <span className="font-bold text-amber-400">
              {Math.round(thresholds.duckDropThreshold * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.06}
            max={0.25}
            step={0.01}
            value={thresholds.duckDropThreshold}
            onChange={(e) =>
              setThresholds((prev) => ({ ...prev, duckDropThreshold: Number(e.target.value) }))
            }
            className="w-full accent-amber-400 cursor-pointer"
          />
          <p className="text-[10px] text-slate-400">
            Head/shoulder drop relative to standing baseline to trigger &quot;DUCK&quot;.
          </p>
        </div>

        {/* FPS Throttle Slider */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300 font-medium">Vision Throttle (FPS):</span>
            <span className="font-bold text-teal-400">{thresholds.targetFps} FPS</span>
          </div>
          <input
            type="range"
            min={10}
            max={25}
            step={1}
            value={thresholds.targetFps}
            onChange={(e) =>
              setThresholds((prev) => ({ ...prev, targetFps: Number(e.target.value) }))
            }
            className="w-full accent-teal-400 cursor-pointer"
          />
          <p className="text-[10px] text-slate-400">
            Target 15 FPS for low-end mobile phones to keep thermals and battery optimal.
          </p>
        </div>

        {/* Save button */}
        <button
          type="button"
          onClick={handleSaveThresholds}
          className="w-full py-2.5 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 active:scale-[0.98] text-slate-950 font-bold text-xs transition-all shadow-md"
        >
          {savedNotification ? '✓ Saved to Device!' : 'Save Tuned Settings for Game'}
        </button>
      </div>

      {/* Action link to game */}
      <Link
        href="/move"
        className="block text-center py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs shadow-lg uppercase tracking-wider"
      >
        🏄‍♂️ Play Webcam Surfers Now
      </Link>
    </div>
  );
}
