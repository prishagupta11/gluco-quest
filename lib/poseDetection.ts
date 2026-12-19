/**
 * Pose detection mathematics, joint angle calculation,
 * and hysteresis state machine for squat and duck detection.
 */

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface JointAngles {
  leftKnee: number;
  rightKnee: number;
  avgKnee: number;
  leftHip: number;
  rightHip: number;
  avgHip: number;
}

export interface BodyVisibility {
  isFullBodyVisible: boolean;
  shouldersVisible: boolean;
  hipsVisible: boolean;
  kneesVisible: boolean;
  anklesVisible: boolean;
  guidanceMessage: string;
}

export interface PoseThresholds {
  squatDownAngle: number; // e.g. 120 deg: <= this means down
  standUpAngle: number;   // e.g. 155 deg: >= this means standing
  duckDropThreshold: number; // e.g. 0.10: fraction of body height head/shoulder drops
  targetFps: number;      // e.g. 15 fps
}

export const DEFAULT_THRESHOLDS: PoseThresholds = {
  squatDownAngle: 120,
  standUpAngle: 155,
  duckDropThreshold: 0.12,
  targetFps: 15,
};

/**
 * Calculates the interior angle (in degrees, 0 to 180) at vertex B
 * formed by points A - B - C in 2D space.
 */
export function calculateAngle(a: LandmarkPoint, b: LandmarkPoint, c: LandmarkPoint): number {
  const baX = a.x - b.x;
  const baY = a.y - b.y;
  const bcX = c.x - b.x;
  const bcY = c.y - b.y;

  const dotProduct = baX * bcX + baY * bcY;
  const magBA = Math.sqrt(baX * baX + baY * baY);
  const magBC = Math.sqrt(bcX * bcX + bcY * bcY);

  if (magBA === 0 || magBC === 0) {
    return 180;
  }

  const cosine = dotProduct / (magBA * magBC);
  const clamped = Math.max(-1, Math.min(1, cosine));
  return (Math.acos(clamped) * 180) / Math.PI;
}

/**
 * Computes knee and hip joint angles from MediaPipe Pose landmarks.
 * MediaPipe indices:
 * 11: left_shoulder, 12: right_shoulder
 * 23: left_hip, 24: right_hip
 * 25: left_knee, 26: right_knee
 * 27: left_ankle, 28: right_ankle
 */
export function computeJointAngles(landmarks: LandmarkPoint[]): JointAngles {
  if (!landmarks || landmarks.length < 29) {
    return {
      leftKnee: 180,
      rightKnee: 180,
      avgKnee: 180,
      leftHip: 180,
      rightHip: 180,
      avgHip: 180,
    };
  }

  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  const leftKnee = landmarks[25];
  const rightKnee = landmarks[26];
  const leftAnkle = landmarks[27];
  const rightAnkle = landmarks[28];

  const leftKneeAngle = calculateAngle(leftHip, leftKnee, leftAnkle);
  const rightKneeAngle = calculateAngle(rightHip, rightKnee, rightAnkle);
  const avgKnee = Math.round((leftKneeAngle + rightKneeAngle) / 2);

  const leftHipAngle = calculateAngle(leftShoulder, leftHip, leftKnee);
  const rightHipAngle = calculateAngle(rightShoulder, rightHip, rightKnee);
  const avgHip = Math.round((leftHipAngle + rightHipAngle) / 2);

  return {
    leftKnee: Math.round(leftKneeAngle),
    rightKnee: Math.round(rightKneeAngle),
    avgKnee,
    leftHip: Math.round(leftHipAngle),
    rightHip: Math.round(rightHipAngle),
    avgHip,
  };
}

/**
 * Checks whether the full body (shoulders down to ankles) is within camera view
 * and visible with sufficient confidence.
 */
export function checkBodyVisibility(landmarks: LandmarkPoint[]): BodyVisibility {
  if (!landmarks || landmarks.length < 29) {
    return {
      isFullBodyVisible: false,
      shouldersVisible: false,
      hipsVisible: false,
      kneesVisible: false,
      anklesVisible: false,
      guidanceMessage: 'No person detected. Please stand in front of camera.',
    };
  }

  const isVisible = (pt: LandmarkPoint) =>
    pt && (pt.visibility === undefined || pt.visibility > 0.4) && pt.y >= 0 && pt.y <= 1.05 && pt.x >= -0.05 && pt.x <= 1.05;

  const shouldersVisible = isVisible(landmarks[11]) || isVisible(landmarks[12]);
  const hipsVisible = isVisible(landmarks[23]) || isVisible(landmarks[24]);
  const kneesVisible = isVisible(landmarks[25]) || isVisible(landmarks[26]);
  const anklesVisible = isVisible(landmarks[27]) || isVisible(landmarks[28]);

  let guidanceMessage = 'Looking good! Full body detected.';
  if (!shouldersVisible) {
    guidanceMessage = 'Head/shoulders out of view. Tilt phone or back up.';
  } else if (!anklesVisible) {
    guidanceMessage = 'Stand ~2 m back so your full body and feet are visible.';
  } else if (!kneesVisible) {
    guidanceMessage = 'Step back slightly so your knees and legs are in frame.';
  }

  const isFullBodyVisible = shouldersVisible && hipsVisible && kneesVisible && anklesVisible;

  return {
    isFullBodyVisible,
    shouldersVisible,
    hipsVisible,
    kneesVisible,
    anklesVisible,
    guidanceMessage,
  };
}

export type SquatState = 'standing' | 'down';
export type DuckState = 'upright' | 'ducking';

export interface PoseStateResult {
  squatState: SquatState;
  duckState: DuckState;
  repCounted: boolean;
  squatReps: number;
  angles: JointAngles;
  headY: number;
  headDrop: number;
  isFullBodyVisible: boolean;
}

/**
 * Hysteresis State Machine to track squats and ducks accurately without jitter.
 */
export class PoseHysteresisTracker {
  private squatState: SquatState = 'standing';
  private duckState: DuckState = 'upright';
  private squatReps: number = 0;
  private thresholds: PoseThresholds;
  private baselineShoulderY: number | null = null;
  private baselineHeadY: number | null = null;

  constructor(thresholds: Partial<PoseThresholds> = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
  }

  public updateThresholds(newThresholds: Partial<PoseThresholds>) {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  public getThresholds(): PoseThresholds {
    return { ...this.thresholds };
  }

  public reset() {
    this.squatState = 'standing';
    this.duckState = 'upright';
    this.squatReps = 0;
    this.baselineShoulderY = null;
    this.baselineHeadY = null;
  }

  public getSquatReps(): number {
    return this.squatReps;
  }

  /**
   * Processes a new frame of landmarks and updates squat/duck states.
   */
  public processLandmarks(landmarks: LandmarkPoint[]): PoseStateResult {
    const angles = computeJointAngles(landmarks);
    const visibility = checkBodyVisibility(landmarks);

    if (!landmarks || landmarks.length < 29) {
      return {
        squatState: this.squatState,
        duckState: this.duckState,
        repCounted: false,
        squatReps: this.squatReps,
        angles,
        headY: 0,
        headDrop: 0,
        isFullBodyVisible: false,
      };
    }

    const nose = landmarks[0];
    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const avgShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const headY = nose.y;

    // Estimate body height (shoulder to ankle distance)
    const leftAnkle = landmarks[27];
    const rightAnkle = landmarks[28];
    const avgAnkleY = (leftAnkle.y + rightAnkle.y) / 2;
    const estimatedHeight = Math.max(0.3, Math.abs(avgAnkleY - avgShoulderY));

    // Dynamic standing calibration
    if (this.squatState === 'standing' && angles.avgKnee >= this.thresholds.standUpAngle) {
      if (this.baselineShoulderY === null) {
        this.baselineShoulderY = avgShoulderY;
        this.baselineHeadY = headY;
      } else {
        // Slow exponential moving average to adapt to posture drift
        this.baselineShoulderY = 0.95 * this.baselineShoulderY + 0.05 * avgShoulderY;
        this.baselineHeadY = 0.95 * (this.baselineHeadY ?? headY) + 0.05 * headY;
      }
    }

    // --- SQUAT HYSTERESIS STATE MACHINE ---
    let repCounted = false;
    const kneeAngle = angles.avgKnee;

    if (this.squatState === 'standing') {
      // Transition standing -> down when knee flexes past threshold
      if (kneeAngle <= this.thresholds.squatDownAngle) {
        this.squatState = 'down';
      }
    } else if (this.squatState === 'down') {
      // Transition down -> standing when knee extends back up past threshold
      if (kneeAngle >= this.thresholds.standUpAngle) {
        this.squatState = 'standing';
        this.squatReps += 1;
        repCounted = true;
      }
    }

    // --- DUCK DETECTION (Shoulder & Head Drop) ---
    // If head/shoulder drops significantly below standing baseline
    let headDrop = 0;
    if (this.baselineHeadY !== null) {
      headDrop = (headY - this.baselineHeadY) / estimatedHeight;
    }

    if (headDrop >= this.thresholds.duckDropThreshold) {
      this.duckState = 'ducking';
    } else if (headDrop < this.thresholds.duckDropThreshold * 0.7) {
      // Hysteresis for ducking as well
      this.duckState = 'upright';
    }

    return {
      squatState: this.squatState,
      duckState: this.duckState,
      repCounted,
      squatReps: this.squatReps,
      angles,
      headY,
      headDrop: Math.round(headDrop * 100) / 100,
      isFullBodyVisible: visibility.isFullBodyVisible,
    };
  }
}
