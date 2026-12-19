'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  checkBodyVisibility,
  PoseHysteresisTracker,
  DEFAULT_THRESHOLDS,
  PoseThresholds,
  BodyVisibility,
  SquatState,
  DuckState,
} from '@/lib/poseDetection';
import { getPoseLandmarker, drawPoseSkeleton } from '@/lib/mediapipeService';
import { logMovementSession, MovementSessionResult } from '@/lib/movementSessions';
import CoinEarnAnimation from './CoinEarnAnimation';

interface GameObject {
  id: number;
  type: 'coin' | 'low_obstacle' | 'high_obstacle';
  lane: 0 | 1 | 2; // 0: left, 1: center, 2: right (for coins) or all lanes for obstacles
  y: number; // 0 (top) to 1.1 (bottom)
  speed: number;
  dodgedOrCollected: boolean;
  missed: boolean;
}

interface FloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  opacity: number;
}

interface WebcamSurfersGameProps {
  durationSeconds: number;
  onExit: () => void;
  uid?: string;
}

export function WebcamSurfersGame({
  durationSeconds = 60,
  onExit,
  uid = 'demo_user_101',
}: WebcamSurfersGameProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Game UI States
  const [timeLeft, setTimeLeft] = useState<number>(durationSeconds);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [coinsCollected, setCoinsCollected] = useState<number>(0);
  const [squatReps, setSquatReps] = useState<number>(0);
  const [duckCount, setDuckCount] = useState<number>(0);
  const [currentSquatState, setCurrentSquatState] = useState<SquatState>('standing');
  const [currentDuckState, setCurrentDuckState] = useState<DuckState>('upright');
  const [playerLane, setPlayerLane] = useState<0 | 1 | 2>(1); // 0: left, 1: center, 2: right
  const [visibility, setVisibility] = useState<BodyVisibility>({
    isFullBodyVisible: false,
    shouldersVisible: false,
    hipsVisible: false,
    kneesVisible: false,
    anklesVisible: false,
    guidanceMessage: 'Loading camera...',
  });

  const [isLoadingModel, setIsLoadingModel] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionSummary, setSessionSummary] = useState<MovementSessionResult | null>(null);
  const [isSavingSession, setIsSavingSession] = useState<boolean>(false);
  const [showCoinEarnAnimation, setShowCoinEarnAnimation] = useState<boolean>(false);

  // References for live game loop without stale closures
  const trackerRef = useRef<PoseHysteresisTracker>(new PoseHysteresisTracker());
  const gameObjectsRef = useRef<GameObject[]>([]);
  const nextObjectIdRef = useRef<number>(1);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const lastInferenceTimeRef = useRef<number>(0);
  const lastSpawnTimeRef = useRef<number>(0);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const latestLandmarksRef = useRef<{ x: number; y: number; visibility?: number }[] | null>(null);

  const thresholdsRef = useRef<PoseThresholds>(DEFAULT_THRESHOLDS);
  const currentSquatStateRef = useRef<SquatState>('standing');
  const currentDuckStateRef = useRef<DuckState>('upright');
  const playerLaneRef = useRef<0 | 1 | 2>(1);
  const scoreRef = useRef<number>(0);
  const coinsCollectedRef = useRef<number>(0);
  const squatRepsRef = useRef<number>(0);
  const duckCountRef = useRef<number>(0);
  const isGameOverRef = useRef<boolean>(false);

  // Load saved thresholds if any
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('glucoquest_move_thresholds');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          thresholdsRef.current = { ...DEFAULT_THRESHOLDS, ...parsed };
          trackerRef.current.updateThresholds(thresholdsRef.current);
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // Helper to add floating animated score feedback
  const addFloatingText = (text: string, x: number, y: number, color: string = '#FBBF24') => {
    floatingTextsRef.current.push({
      id: Date.now() + Math.random(),
      text,
      x,
      y,
      color,
      opacity: 1.0,
    });
  };

  // End of game session handler
  const handleFinishGame = useCallback(async () => {
    if (isGameOverRef.current) return;
    isGameOverRef.current = true;
    setIsGameOver(true);

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }

    setIsSavingSession(true);
    try {
      const result = await logMovementSession(uid, {
        reps: squatRepsRef.current,
        ducks: duckCountRef.current,
        durationSeconds,
        score: scoreRef.current,
        coinsCollected: coinsCollectedRef.current,
        targetDurationSeconds: durationSeconds,
      });

      setSessionSummary(result);
      if (result.coinResult?.coinsAwarded > 0) {
        setShowCoinEarnAnimation(true);
      }
    } catch (err) {
      console.error('Error logging movement session:', err);
    } finally {
      setIsSavingSession(false);
    }
  }, [durationSeconds, uid]);

  // Game countdown timer
  useEffect(() => {
    if (isLoadingModel || errorMessage) return;

    timerIntervalRef.current = setInterval(() => {
      // Pause countdown when browser tab is hidden/minimized
      if (typeof document !== 'undefined' && document.hidden) return;

      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current!);
          handleFinishGame();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [isLoadingModel, errorMessage, handleFinishGame]);

  // Main camera & game physics loop
  useEffect(() => {
    let isMounted = true;
    const videoEl = videoRef.current;

    async function initGame() {
      try {
        setIsLoadingModel(true);
        setErrorMessage(null);

        const landmarker = await getPoseLandmarker();
        if (!isMounted) return;

        // Reduced resolution for low-end phone performance
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 480 },
            height: { ideal: 360 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setIsLoadingModel(false);

        // Core physics & vision loop
        let lastFrameTime = performance.now();

        const gameLoop = (currentTime: number) => {
          if (!isMounted || isGameOverRef.current) return;

          // Pause vision inference and physics while tab is hidden
          if (typeof document !== 'undefined' && document.hidden) {
            animationFrameIdRef.current = requestAnimationFrame(gameLoop);
            return;
          }

          const deltaTime = Math.min((currentTime - lastFrameTime) / 1000, 0.1);
          lastFrameTime = currentTime;

          const video = videoRef.current;
          const canvas = canvasRef.current;

          // 1. Vision Inference (throttled to ~15 FPS)
          const minInferenceInterval = 1000 / thresholdsRef.current.targetFps;
          if (
            video &&
            canvas &&
            video.readyState >= 2 &&
            !video.paused &&
            currentTime - lastInferenceTimeRef.current >= minInferenceInterval
          ) {
            lastInferenceTimeRef.current = currentTime;

            try {
              const result = landmarker.detectForVideo(video, currentTime);
              if (result && result.landmarks && result.landmarks.length > 0) {
                const landmarks = result.landmarks[0];
                latestLandmarksRef.current = landmarks;
                const processed = trackerRef.current.processLandmarks(landmarks);
                const vis = checkBodyVisibility(landmarks);

                setVisibility(vis);
                setCurrentSquatState(processed.squatState);
                currentSquatStateRef.current = processed.squatState;

                setCurrentDuckState(processed.duckState);
                currentDuckStateRef.current = processed.duckState;

                if (processed.repCounted) {
                  squatRepsRef.current = processed.squatReps;
                  setSquatReps(processed.squatReps);
                  scoreRef.current += 50;
                  setScore(scoreRef.current);
                  addFloatingText(`SQUAT #${processed.squatReps}! +50`, 180, 240, '#06B6D4');
                }

                // Check player horizontal position / lane (mirrored selfie view)
                // Midpoint of shoulders/hips
                const leftShoulder = landmarks[11];
                const rightShoulder = landmarks[12];
                if (leftShoulder && rightShoulder) {
                  const mirroredX = 1 - (leftShoulder.x + rightShoulder.x) / 2;
                  let lane: 0 | 1 | 2 = 1;
                  if (mirroredX < 0.38) lane = 0;
                  else if (mirroredX > 0.62) lane = 2;
                  setPlayerLane(lane);
                  playerLaneRef.current = lane;
                }
              } else {
                latestLandmarksRef.current = null;
                setVisibility({
                  isFullBodyVisible: false,
                  shouldersVisible: false,
                  hipsVisible: false,
                  kneesVisible: false,
                  anklesVisible: false,
                  guidanceMessage: 'Stand 2m back in front of camera',
                });
              }
            } catch (err) {
              console.warn('Vision detection error:', err);
            }
          }

          // 2. Spawn Game Objects (Coins, Low Obstacles, High Obstacles)
          if (currentTime - lastSpawnTimeRef.current > 1400) {
            lastSpawnTimeRef.current = currentTime;

            const roll = Math.random();
            if (roll < 0.45) {
              // Spawn Coin in random lane
              const coinLane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
              gameObjectsRef.current.push({
                id: nextObjectIdRef.current++,
                type: 'coin',
                lane: coinLane,
                y: -0.1,
                speed: 0.35,
                dodgedOrCollected: false,
                missed: false,
              });
            } else if (roll < 0.72) {
              // Spawn Low Obstacle (requires SQUAT)
              gameObjectsRef.current.push({
                id: nextObjectIdRef.current++,
                type: 'low_obstacle',
                lane: 1,
                y: -0.15,
                speed: 0.32,
                dodgedOrCollected: false,
                missed: false,
              });
            } else {
              // Spawn High Obstacle (requires DUCK)
              gameObjectsRef.current.push({
                id: nextObjectIdRef.current++,
                type: 'high_obstacle',
                lane: 1,
                y: -0.15,
                speed: 0.32,
                dodgedOrCollected: false,
                missed: false,
              });
            }
          }

          // 3. Update Game Objects Physics & Hit Detection
          const strikeZoneMin = 0.55;
          const strikeZoneMax = 0.82;

          for (const obj of gameObjectsRef.current) {
            obj.y += obj.speed * deltaTime;

            if (!obj.dodgedOrCollected && !obj.missed) {
              // Hit testing when object enters player zone
              if (obj.y >= strikeZoneMin && obj.y <= strikeZoneMax) {
                if (obj.type === 'coin') {
                  // Coin collected if player is in the same lane
                  if (playerLaneRef.current === obj.lane) {
                    obj.dodgedOrCollected = true;
                    coinsCollectedRef.current += 1;
                    scoreRef.current += 15;
                    setCoinsCollected(coinsCollectedRef.current);
                    setScore(scoreRef.current);

                    const laneX = obj.lane === 0 ? 60 : obj.lane === 1 ? 180 : 300;
                    addFloatingText('+15 🪙', laneX, 260, '#FBBF24');
                  }
                } else if (obj.type === 'low_obstacle') {
                  // Dodge low obstacle by SQUATTING
                  if (currentSquatStateRef.current === 'down') {
                    obj.dodgedOrCollected = true;
                    scoreRef.current += 25;
                    setScore(scoreRef.current);
                    addFloatingText('SQUAT DODGE! +25', 180, 270, '#10B981');
                  }
                } else if (obj.type === 'high_obstacle') {
                  // Dodge high obstacle by DUCKING
                  if (
                    currentDuckStateRef.current === 'ducking' ||
                    currentSquatStateRef.current === 'down'
                  ) {
                    obj.dodgedOrCollected = true;
                    duckCountRef.current += 1;
                    setDuckCount(duckCountRef.current);
                    scoreRef.current += 25;
                    setScore(scoreRef.current);
                    addFloatingText('DUCK DODGE! +25', 180, 200, '#F59E0B');
                  }
                }
              }

              // Passed player zone without dodging/collecting
              if (obj.y > strikeZoneMax) {
                obj.missed = true;
                if (obj.type !== 'coin' && !obj.dodgedOrCollected) {
                  addFloatingText('MISSED!', 180, 280, '#EF4444');
                }
              }
            }
          }

          // Clean up off-screen objects
          gameObjectsRef.current = gameObjectsRef.current.filter((o) => o.y < 1.15);

          // 4. Render on Canvas (Skeleton + Falling Objects + HUD)
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const width = canvas.width || 360;
              const height = canvas.height || 480;

              ctx.clearRect(0, 0, width, height);

              // Draw Lane Guides
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
              ctx.lineWidth = 2;
              ctx.setLineDash([8, 8]);
              ctx.beginPath();
              ctx.moveTo(width / 3, 0);
              ctx.lineTo(width / 3, height);
              ctx.moveTo((2 * width) / 3, 0);
              ctx.lineTo((2 * width) / 3, height);
              ctx.stroke();
              ctx.setLineDash([]);

              // Highlight active player lane at bottom
              const laneWidth = width / 3;
              const activeX = playerLaneRef.current * laneWidth;
              ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
              ctx.fillRect(activeX, height * 0.5, laneWidth, height * 0.5);

              // Draw User Skeleton Overlay
              if (latestLandmarksRef.current) {
                let skeletonColor = '#10B981';
                if (currentSquatStateRef.current === 'down') {
                  skeletonColor = '#06B6D4';
                } else if (currentDuckStateRef.current === 'ducking') {
                  skeletonColor = '#F59E0B';
                }
                drawPoseSkeleton(ctx, latestLandmarksRef.current, width, height, skeletonColor);
              }

              // Render Falling Objects
              for (const obj of gameObjectsRef.current) {
                const objY = obj.y * height;

                if (obj.type === 'coin') {
                  if (!obj.dodgedOrCollected) {
                    const objX = (obj.lane + 0.5) * laneWidth;
                    // Draw Golden Coin with pulsating glow
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(objX, objY, 16, 0, 2 * Math.PI);
                    ctx.fillStyle = '#F59E0B';
                    ctx.shadowColor = '#FDE047';
                    ctx.shadowBlur = 10;
                    ctx.fill();

                    ctx.beginPath();
                    ctx.arc(objX, objY, 12, 0, 2 * Math.PI);
                    ctx.fillStyle = '#FBBF24';
                    ctx.fill();

                    ctx.fillStyle = '#78350F';
                    ctx.font = 'bold 12px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('🪙', objX, objY);
                    ctx.restore();
                  }
                } else if (obj.type === 'low_obstacle') {
                  // Low obstacle across bottom (e.g. Laser Hurdle)
                  ctx.save();
                  ctx.fillStyle = obj.dodgedOrCollected
                    ? 'rgba(16, 185, 129, 0.5)'
                    : obj.missed
                    ? 'rgba(239, 68, 68, 0.5)'
                    : 'rgba(239, 68, 68, 0.85)';
                  ctx.strokeStyle = '#FFFFFF';
                  ctx.lineWidth = 2;

                  ctx.fillRect(10, objY, width - 20, 26);
                  ctx.strokeRect(10, objY, width - 20, 26);

                  ctx.fillStyle = '#FFFFFF';
                  ctx.font = 'bold 12px sans-serif';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText('⚡ LOW HURDLE — SQUAT! ⚡', width / 2, objY + 13);
                  ctx.restore();
                } else if (obj.type === 'high_obstacle') {
                  // High obstacle (e.g. Overhead Beam)
                  ctx.save();
                  ctx.fillStyle = obj.dodgedOrCollected
                    ? 'rgba(16, 185, 129, 0.5)'
                    : obj.missed
                    ? 'rgba(245, 158, 11, 0.5)'
                    : 'rgba(245, 158, 11, 0.85)';
                  ctx.strokeStyle = '#FFFFFF';
                  ctx.lineWidth = 2;

                  ctx.fillRect(10, objY, width - 20, 26);
                  ctx.strokeRect(10, objY, width - 20, 26);

                  ctx.fillStyle = '#FFFFFF';
                  ctx.font = 'bold 12px sans-serif';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText('⚠️ HIGH DRONE — DUCK! ⚠️', width / 2, objY + 13);
                  ctx.restore();
                }
              }

              // Render Floating Animated Texts
              for (const ft of floatingTextsRef.current) {
                ft.y -= 40 * deltaTime;
                ft.opacity -= 0.8 * deltaTime;

                if (ft.opacity > 0) {
                  ctx.save();
                  ctx.globalAlpha = Math.max(0, ft.opacity);
                  ctx.fillStyle = ft.color;
                  ctx.shadowColor = '#000000';
                  ctx.shadowBlur = 6;
                  ctx.font = 'black 16px sans-serif';
                  ctx.textAlign = 'center';
                  ctx.fillText(ft.text, ft.x, ft.y);
                  ctx.restore();
                }
              }
              floatingTextsRef.current = floatingTextsRef.current.filter((ft) => ft.opacity > 0);
            }
          }

          animationFrameIdRef.current = requestAnimationFrame(gameLoop);
        };

        animationFrameIdRef.current = requestAnimationFrame(gameLoop);
      } catch (err: unknown) {
        console.error('WebcamSurfersGame init error:', err);
        const e = err as Error;
        if (isMounted) {
          setIsLoadingModel(false);
          let friendlyMsg = `Initialization failed: ${e.message}`;
          if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
            friendlyMsg = 'Camera permission was denied. Please allow camera access in your browser settings to play.';
          } else if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') {
            friendlyMsg = 'No camera found on this device. Please connect a webcam or switch to a mobile phone.';
          } else if (e.name === 'NotReadableError' || e.name === 'TrackStartError') {
            friendlyMsg = 'Camera is already in use by another application. Please close other camera tabs and try again.';
          }
          setErrorMessage(friendlyMsg);
        }
      }
    }

    initGame();

    return () => {
      isMounted = false;
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };
  }, [handleFinishGame]);

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="relative flex flex-col h-screen max-w-[390px] mx-auto bg-slate-950 text-white overflow-hidden select-none">
      {/* Coin Earn Animation Overlay on Finish */}
      {showCoinEarnAnimation && sessionSummary?.coinResult && (
        <CoinEarnAnimation
          amount={sessionSummary.coinResult.coinsAwarded || 50}
          reason="Move Snack Completed"
          show={showCoinEarnAnimation}
          onComplete={() => setShowCoinEarnAnimation(false)}
        />
      )}

      {/* Top HUD Bar */}
      <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between p-3 bg-gradient-to-b from-slate-950/90 to-transparent">
        {/* Timer */}
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-xs font-mono font-bold text-amber-300">
          <span>⏱️</span>
          <span>{formatTime(timeLeft)}</span>
        </div>

        {/* Score & Coins */}
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-black">
            🪙 {coinsCollected}
          </div>
          <div className="px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-300 text-xs font-black">
            {score} pts
          </div>
        </div>

        {/* Early Exit / Skip */}
        <button
          type="button"
          onClick={handleFinishGame}
          className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700"
        >
          Finish
        </button>
      </header>

      {/* Secondary HUD: Reps & Pose State Indicator */}
      <div className="absolute top-12 inset-x-3 z-30 flex items-center justify-between pointer-events-none">
        {/* Squat Reps Count */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-900/80 border border-slate-700 shadow-md">
          <span className="text-sm">🏋️</span>
          <div>
            <span className="text-[9px] uppercase font-bold text-slate-400 block leading-tight">
              Squats
            </span>
            <span className="text-sm font-black text-cyan-400">{squatReps}</span>
          </div>
        </div>

        {/* Live Pose Badge */}
        <div
          className={`px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider shadow-lg transition-all ${
            currentSquatState === 'down'
              ? 'bg-cyan-400 text-slate-950 scale-105 animate-pulse'
              : currentDuckState === 'ducking'
              ? 'bg-amber-400 text-slate-950 scale-105 animate-pulse'
              : 'bg-emerald-500/90 text-slate-950'
          }`}
        >
          {currentSquatState === 'down'
            ? '🏋️ SQUAT DOWN!'
            : currentDuckState === 'ducking'
            ? '🦆 DUCKING!'
            : '🧍 STANDING'}
        </div>

        {/* Lane Indicator */}
        <div className="px-2.5 py-1 rounded-xl bg-slate-900/80 border border-slate-700 text-center text-[10px] font-bold text-slate-300">
          Lane: {playerLane === 0 ? 'LEFT' : playerLane === 1 ? 'MID' : 'RIGHT'}
        </div>
      </div>

      {/* Main Viewport: Video Feed + Canvas Overlay */}
      <div className="relative flex-1 w-full h-full bg-black flex items-center justify-center overflow-hidden">
        {isLoadingModel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-20 space-y-3 p-6 text-center">
            <div className="w-10 h-10 border-4 border-teal-400 border-t-transparent rounded-full animate-spin" />
            <h3 className="font-bold text-sm text-teal-300">Starting On-Device Vision...</h3>
            <p className="text-xs text-slate-400 max-w-[260px]">
              Loading Google MediaPipe Pose Landmarker. Zero camera data ever leaves your device.
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-20 space-y-3 p-6 text-center">
            <span className="text-3xl">⚠️</span>
            <p className="text-xs text-red-300 font-semibold">{errorMessage}</p>
            <button
              onClick={onExit}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-200"
            >
              Back to Safety
            </button>
          </div>
        )}

        {/* Video feed (mirrored selfie) */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 opacity-65"
        />

        {/* 2D Canvas with Game & Skeleton */}
        <canvas
          ref={canvasRef}
          width={360}
          height={480}
          className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
        />

        {/* Stand 2m Back Guide Overlay */}
        {!visibility.isFullBodyVisible && !isLoadingModel && !isGameOver && (
          <div className="absolute bottom-16 inset-x-4 z-20 p-2.5 rounded-2xl bg-amber-950/90 border border-amber-400 text-amber-200 text-center shadow-lg animate-bounce">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold mb-0.5">
              <span>📏</span> Stand ~2 m Back
            </div>
            <p className="text-[11px] leading-snug">{visibility.guidanceMessage}</p>
          </div>
        )}
      </div>

      {/* Bottom Emergency / Skip Button */}
      <footer className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
        <button
          type="button"
          onClick={onExit}
          className="text-xs text-slate-400 hover:text-slate-200 font-medium"
        >
          Skip, I can&apos;t exercise today
        </button>

        <Link
          href="/move/test"
          className="text-[11px] text-teal-400 hover:text-teal-300 font-medium"
        >
          Tune Angles ⚙️
        </Link>
      </footer>

      {/* Game Over / Session Complete Modal */}
      {isGameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-[350px] p-5 rounded-3xl bg-slate-900 border border-teal-500/50 shadow-2xl text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-teal-500/20 border border-teal-400 flex items-center justify-center text-3xl">
              🎉
            </div>

            <div>
              <h2 className="text-xl font-black text-white">Move Snack Complete!</h2>
              <p className="text-xs text-teal-300 mt-0.5">
                Great job activating your muscles!
              </p>
            </div>

            {/* Session Stats Grid */}
            <div className="grid grid-cols-3 gap-2 py-1">
              <div className="p-2.5 rounded-2xl bg-slate-800/80 border border-slate-700">
                <span className="text-[10px] text-slate-400 block font-bold">Squats</span>
                <span className="text-lg font-black text-cyan-400">{squatReps}</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-800/80 border border-slate-700">
                <span className="text-[10px] text-slate-400 block font-bold">Ducks</span>
                <span className="text-lg font-black text-amber-400">{duckCount}</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-800/80 border border-slate-700">
                <span className="text-[10px] text-slate-400 block font-bold">Coins</span>
                <span className="text-lg font-black text-yellow-300">{coinsCollected}</span>
              </div>
            </div>

            {/* Clinician Educational Impact Note */}
            <div className="p-3 rounded-2xl bg-emerald-950/70 border border-emerald-500/40 text-left text-xs space-y-1">
              <p className="font-bold text-emerald-300 flex items-center gap-1.5">
                <span>🧬</span> Clinician Note: GLUT-4 Activation
              </p>
              <p className="text-emerald-100/90 text-[11px] leading-relaxed">
                Short movement bursts within 30-60 mins of eating prompt leg muscles to soak up glucose directly from the bloodstream, helping smooth post-meal sugar spikes!
              </p>
            </div>

            {/* Coins Earned Banner */}
            <div className="p-2.5 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center gap-2 text-amber-300 text-xs font-bold">
              <span>🪙</span>
              {isSavingSession ? (
                <span>Recording session &amp; awarding coins...</span>
              ) : sessionSummary?.coinResult?.coinsAwarded ? (
                <span>+{sessionSummary.coinResult.coinsAwarded} Coins Awarded!</span>
              ) : (
                <span>Daily Move Snack cap reached (+0 coins today)</span>
              )}
            </div>

            {/* Action buttons */}
            <div className="space-y-2 pt-1">
              <Link
                href="/rewards"
                className="block w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs shadow-md transition-all"
              >
                View Rewards &amp; Snacks →
              </Link>

              <button
                type="button"
                onClick={onExit}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WebcamSurfersGame;
