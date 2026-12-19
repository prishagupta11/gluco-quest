/**
 * Client-side MediaPipe PoseLandmarker loader & skeleton canvas renderer.
 * All processing is on-device inside WebAssembly / GPU delegates.
 */

import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

let cachedLandmarker: PoseLandmarker | null = null;
let initPromise: Promise<PoseLandmarker> | null = null;

export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (cachedLandmarker) {
    return cachedLandmarker;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    // Attempt local wasm first, fallback to CDN
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    } catch (err) {
      console.warn('Local WASM load failed, falling back to CDN:', err);
      vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );
    }

    // Attempt local model asset first, fallback to Google CDN
    const modelCandidates = [
      '/mediapipe/models/pose_landmarker_lite.task',
      'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    ];

    let landmarker: PoseLandmarker | null = null;
    let lastError: unknown = null;

    for (const modelPath of modelCandidates) {
      try {
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        if (landmarker) {
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`Failed loading model from ${modelPath}, trying next candidate...`, err);
      }
    }

    if (!landmarker) {
      // Try CPU delegate as last fallback
      try {
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelCandidates[1],
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });
      } catch (cpuErr) {
        throw new Error(`MediaPipe PoseLandmarker initialization failed: ${lastError || cpuErr}`);
      }
    }

    cachedLandmarker = landmarker;
    return landmarker;
  })();

  return initPromise;
}

// MediaPipe Pose connection pairs for skeleton drawing
export const POSE_CONNECTIONS: [number, number][] = [
  // Torso
  [11, 12], // left shoulder to right shoulder
  [11, 23], // left shoulder to left hip
  [12, 24], // right shoulder to right hip
  [23, 24], // left hip to right hip
  // Left arm
  [11, 13], // left shoulder to left elbow
  [13, 15], // left elbow to left wrist
  // Right arm
  [12, 14], // right shoulder to right elbow
  [14, 16], // right elbow to right wrist
  // Left leg
  [23, 25], // left hip to left knee
  [25, 27], // left knee to left ankle
  [27, 29], // left ankle to left heel
  [29, 31], // left heel to left foot index
  [27, 31],
  // Right leg
  [24, 26], // right hip to right knee
  [26, 28], // right knee to right ankle
  [28, 30], // right ankle to right heel
  [30, 32], // right heel to right foot index
  [28, 32],
  // Head
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10], // mouth
];

/**
 * Draws the detected skeleton on the 2D canvas context.
 * Mirrored horizontally to match front-facing camera selfie view.
 */
export function drawPoseSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: { x: number; y: number; visibility?: number }[],
  width: number,
  height: number,
  highlightColor: string = '#10B981' // emerald-500
) {
  if (!landmarks || landmarks.length === 0) return;

  ctx.save();

  // Draw bone connection lines
  ctx.lineWidth = 3;
  ctx.strokeStyle = highlightColor;
  ctx.lineCap = 'round';

  for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
    const p1 = landmarks[startIdx];
    const p2 = landmarks[endIdx];

    if (!p1 || !p2) continue;
    if (p1.visibility !== undefined && p1.visibility < 0.4) continue;
    if (p2.visibility !== undefined && p2.visibility < 0.4) continue;

    // Mirror horizontally for natural webcam selfie experience
    const x1 = (1 - p1.x) * width;
    const y1 = p1.y * height;
    const x2 = (1 - p2.x) * width;
    const y2 = p2.y * height;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Draw joint landmarks (circles)
  const keyJoints = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  for (const idx of keyJoints) {
    const pt = landmarks[idx];
    if (!pt || (pt.visibility !== undefined && pt.visibility < 0.35)) continue;

    const x = (1 - pt.x) * width;
    const y = pt.y * height;

    // Outer glow ring
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, 2 * Math.PI);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Inner core
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, 2 * Math.PI);
    ctx.fillStyle = highlightColor;
    ctx.fill();
  }

  ctx.restore();
}
