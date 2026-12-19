import { describe, it, expect } from 'vitest';
import {
  calculateAngle,
  computeJointAngles,
  checkBodyVisibility,
  PoseHysteresisTracker,
  DEFAULT_THRESHOLDS,
  LandmarkPoint,
} from '../poseDetection';

describe('poseDetection Angle Math & Calculations', () => {
  it('calculates 180 degrees for straight line points', () => {
    const a = { x: 0.5, y: 0.2 };
    const b = { x: 0.5, y: 0.5 };
    const c = { x: 0.5, y: 0.8 };

    const angle = calculateAngle(a, b, c);
    expect(Math.round(angle)).toBe(180);
  });

  it('calculates 90 degrees for perpendicular points', () => {
    const a = { x: 0.5, y: 0.2 };
    const b = { x: 0.5, y: 0.5 };
    const c = { x: 0.8, y: 0.5 };

    const angle = calculateAngle(a, b, c);
    expect(Math.round(angle)).toBe(90);
  });

  it('handles zero magnitude gracefully without NaN', () => {
    const a = { x: 0.5, y: 0.5 };
    const b = { x: 0.5, y: 0.5 };
    const c = { x: 0.5, y: 0.8 };

    const angle = calculateAngle(a, b, c);
    expect(angle).toBe(180);
  });

  it('computes joint angles correctly for MediaPipe landmarks', () => {
    const landmarks: LandmarkPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 }));
    // Left side:
    landmarks[11] = { x: 0.4, y: 0.2 }; // Shoulder
    landmarks[23] = { x: 0.4, y: 0.5 }; // Hip
    landmarks[25] = { x: 0.4, y: 0.7 }; // Knee
    landmarks[27] = { x: 0.4, y: 0.9 }; // Ankle

    // Right side:
    landmarks[12] = { x: 0.6, y: 0.2 };
    landmarks[24] = { x: 0.6, y: 0.5 };
    landmarks[26] = { x: 0.6, y: 0.7 };
    landmarks[28] = { x: 0.6, y: 0.9 };

    const angles = computeJointAngles(landmarks);
    expect(angles.avgKnee).toBeGreaterThanOrEqual(175);
    expect(angles.avgHip).toBeGreaterThanOrEqual(175);
  });
});

describe('checkBodyVisibility', () => {
  it('returns false and guidance when landmarks are empty', () => {
    const res = checkBodyVisibility([]);
    expect(res.isFullBodyVisible).toBe(false);
    expect(res.guidanceMessage).toContain('No person detected');
  });

  it('guides user when feet / ankles are not visible', () => {
    const landmarks: LandmarkPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    landmarks[27] = { x: 0.5, y: 1.2, visibility: 0.1 }; // Ankle out of frame
    landmarks[28] = { x: 0.5, y: 1.2, visibility: 0.1 };

    const res = checkBodyVisibility(landmarks);
    expect(res.isFullBodyVisible).toBe(false);
    expect(res.anklesVisible).toBe(false);
    expect(res.guidanceMessage).toContain('Stand ~2 m back');
  });

  it('returns true when all essential joints are in frame', () => {
    const landmarks: LandmarkPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    const res = checkBodyVisibility(landmarks);
    expect(res.isFullBodyVisible).toBe(true);
    expect(res.guidanceMessage).toContain('Looking good');
  });
});

describe('PoseHysteresisTracker State Machine', () => {
  function createTestLandmarks(kneeAngleDeg: number, headY: number = 0.1): LandmarkPoint[] {
    const rad = (kneeAngleDeg * Math.PI) / 180;
    const landmarks: LandmarkPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    landmarks[0] = { x: 0.5, y: headY, visibility: 0.9 }; // nose
    landmarks[11] = { x: 0.4, y: 0.2, visibility: 0.9 }; // left shoulder
    landmarks[12] = { x: 0.6, y: 0.2, visibility: 0.9 }; // right shoulder
    landmarks[23] = { x: 0.4, y: 0.5, visibility: 0.9 }; // left hip
    landmarks[24] = { x: 0.6, y: 0.5, visibility: 0.9 }; // right hip

    // Knee at (0.4, 0.7)
    landmarks[25] = { x: 0.4, y: 0.7, visibility: 0.9 };
    landmarks[26] = { x: 0.6, y: 0.7, visibility: 0.9 };

    // Set ankle such that hip-knee-ankle angle equals kneeAngleDeg
    // Hip is at (0.4, 0.5), Knee is at (0.4, 0.7) -> vector knee-to-hip is (0, -0.2)
    // Ankle vector from knee: length 0.2 rotated by (180 - angle)
    const legLength = 0.2;
    const bendRad = Math.PI - rad;
    landmarks[27] = {
      x: 0.4 + legLength * Math.sin(bendRad),
      y: 0.7 + legLength * Math.cos(bendRad),
      visibility: 0.9,
    };
    landmarks[28] = {
      x: 0.6 + legLength * Math.sin(bendRad),
      y: 0.7 + legLength * Math.cos(bendRad),
      visibility: 0.9,
    };

    return landmarks;
  }

  it('starts in standing state with 0 reps', () => {
    const tracker = new PoseHysteresisTracker();
    const frame = tracker.processLandmarks(createTestLandmarks(175));
    expect(frame.squatState).toBe('standing');
    expect(frame.squatReps).toBe(0);
    expect(frame.repCounted).toBe(false);
  });

  it('transitions to down state when knee angle drops to <= 120', () => {
    const tracker = new PoseHysteresisTracker();
    // Frame 1: Standing
    tracker.processLandmarks(createTestLandmarks(170));
    // Frame 2: Partial bend (135) - should still be standing (hysteresis)
    let res = tracker.processLandmarks(createTestLandmarks(135));
    expect(res.squatState).toBe('standing');

    // Frame 3: Deep bend (100) - transitions to down
    res = tracker.processLandmarks(createTestLandmarks(100));
    expect(res.squatState).toBe('down');
    expect(res.squatReps).toBe(0);
    expect(res.repCounted).toBe(false);
  });

  it('counts 1 rep only after returning to standing (> 155)', () => {
    const tracker = new PoseHysteresisTracker();
    // Calibrate standing
    tracker.processLandmarks(createTestLandmarks(170));
    // Squat down
    tracker.processLandmarks(createTestLandmarks(105));
    // Coming up to 140 (between 120 and 155) - still counts as down (hysteresis)
    let res = tracker.processLandmarks(createTestLandmarks(140));
    expect(res.squatState).toBe('down');
    expect(res.squatReps).toBe(0);

    // Completely upright (> 155)
    res = tracker.processLandmarks(createTestLandmarks(165));
    expect(res.squatState).toBe('standing');
    expect(res.squatReps).toBe(1);
    expect(res.repCounted).toBe(true);

    // Staying standing does not double count
    res = tracker.processLandmarks(createTestLandmarks(170));
    expect(res.squatState).toBe('standing');
    expect(res.squatReps).toBe(1);
    expect(res.repCounted).toBe(false);
  });

  it('detects ducking when head/shoulder drops below threshold', () => {
    const tracker = new PoseHysteresisTracker();
    // Standing frame (baseline calibrated at headY = 0.1)
    tracker.processLandmarks(createTestLandmarks(170, 0.1));

    // Duck frame (head drops to 0.25 while legs are relatively straight)
    const duckFrame = tracker.processLandmarks(createTestLandmarks(170, 0.25));
    expect(duckFrame.duckState).toBe('ducking');
    expect(duckFrame.headDrop).toBeGreaterThan(DEFAULT_THRESHOLDS.duckDropThreshold);

    // Rising back up
    const uprightFrame = tracker.processLandmarks(createTestLandmarks(170, 0.11));
    expect(uprightFrame.duckState).toBe('upright');
  });
});
