import type { CalibrationData, ControlInput, GestureSnapshot } from '../types';
import { DEFAULT_CALIBRATION } from '../game/storage';

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export interface DetectedHandFrame {
  landmarks: HandLandmarkPoint[];
  confidence: number;
}

export interface GestureConfig {
  confidenceThreshold: number;
  flapSensitivity: number;
  steeringSensitivity: number;
  calibration: CalibrationData;
}

const DEFAULT_CONFIG: GestureConfig = {
  confidenceThreshold: 0.58,
  flapSensitivity: 1.0,
  steeringSensitivity: 1.0,
  calibration: DEFAULT_CALIBRATION,
};

function dist(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Pure heuristic: returns average distance of fingertips (8,12,16,20) to wrist (0),
 * normalized by palm size (wrist to middle MCP 9) so hand distance from camera matters less.
 */
export function computeHandOpenness(landmarks: HandLandmarkPoint[]): number {
  if (landmarks.length < 21) return 1;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.05, dist(wrist, middleMcp));
  const tipIndices = [8, 12, 16, 20];
  let sum = 0;
  for (const idx of tipIndices) {
    sum += dist(landmarks[idx], wrist);
  }
  return (sum / tipIndices.length) / palmSize;
}

export function isHandFist(landmarks: HandLandmarkPoint[], thresholdRatio = 1.18): boolean {
  return computeHandOpenness(landmarks) <= thresholdRatio;
}

export function isHandOpen(landmarks: HandLandmarkPoint[]): boolean {
  return computeHandOpenness(landmarks) >= 1.52;
}

/**
 * Geometric sanity check to reject false-positive detections (such as a face/chin)
 * from MediaPipe's hand detector.
 */
export function isPlausibleHandLandmarks(landmarks: HandLandmarkPoint[]): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  const palmSize = dist(wrist, middleMcp);
  if (palmSize < 0.055 || palmSize > 0.52) return false;

  const knuckleRatio = dist(indexMcp, pinkyMcp) / palmSize;
  if (knuckleRatio < 0.38 || knuckleRatio > 1.45) return false;

  const openness = computeHandOpenness(landmarks);
  if (openness < 0.55 || openness > 2.55) return false;

  // Reject wildly out-of-frame landmarks
  for (const idx of [0, 5, 9, 17]) {
    const p = landmarks[idx];
    if (p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.05) return false;
  }
  return true;
}

/**
 * Priority-ordered, hysteresis-guarded, cooldown-debounced gesture recognizer.
 * Priority: Pause (open hand still 2s) -> Egg (fist) -> Turbo (both hands high 0.8s) -> Steering -> Flapping.
 */
export class GestureRecognizer {
  private config: GestureConfig;
  private smoothedY: number | null = null;
  private prevSmoothedY: number | null = null;
  private movingDown = false;
  private flapCooldown = 0;
  private eggCooldown = 0;
  private pauseCooldown = 0;
  private lastFlapAt = 0;
  private flapIntervals: number[] = [];
  private pauseHold = 0;
  private turboHold = 0;
  private fistHold = 0;
  private steerSmoothed = 0;
  private lastStableWristX: number | null = null;
  private lastStableWristY: number | null = null;
  private activeGesture: GestureSnapshot['activeGesture'] = 'none';
  private confidence = 0;
  private handsDetected = 0;
  private flapRate = 0;

  constructor(config?: Partial<GestureConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  public updateConfig(partial: Partial<GestureConfig>): void {
    this.config = {
      ...this.config,
      ...partial,
      calibration: partial.calibration ?? this.config.calibration,
    };
  }

  public reset(): void {
    this.smoothedY = null;
    this.prevSmoothedY = null;
    this.movingDown = false;
    this.flapCooldown = 0;
    this.eggCooldown = 0;
    this.pauseCooldown = 0;
    this.flapIntervals = [];
    this.pauseHold = 0;
    this.turboHold = 0;
    this.fistHold = 0;
    this.steerSmoothed = 0;
    this.lastStableWristX = null;
    this.lastStableWristY = null;
    this.activeGesture = 'none';
    this.confidence = 0;
    this.handsDetected = 0;
    this.flapRate = 0;
  }

  public processFrame(
    hands: DetectedHandFrame[],
    dt: number,
    nowSec: number,
  ): { control: ControlInput; snapshot: Partial<GestureSnapshot> } {
    const safeDt = Math.max(0.001, Math.min(0.2, dt));
    if (this.flapCooldown > 0) this.flapCooldown = Math.max(0, this.flapCooldown - safeDt);
    if (this.eggCooldown > 0) this.eggCooldown = Math.max(0, this.eggCooldown - safeDt);
    if (this.pauseCooldown > 0) this.pauseCooldown = Math.max(0, this.pauseCooldown - safeDt);

    const valid = hands.filter((h) => h.confidence >= this.config.confidenceThreshold && h.landmarks.length >= 21);
    this.handsDetected = valid.length;
    this.confidence = valid.length > 0 ? Math.max(...valid.map((h) => h.confidence)) : 0;

    const control: ControlInput = {
      flapPulse: false,
      flapStrength: 1.0,
      steer: 0,
      eggPulse: false,
      turboActive: false,
      pausePulse: false,
    };

    if (valid.length === 0) {
      this.pauseHold = Math.max(0, this.pauseHold - safeDt * 1.5);
      this.turboHold = Math.max(0, this.turboHold - safeDt * 1.8);
      this.fistHold = 0;
      this.steerSmoothed *= 0.85;
      this.activeGesture = 'none';
      return {
        control,
        snapshot: {
          confidence: 0,
          handsDetected: 0,
          activeGesture: 'none',
          flapRate: 0,
          steerValue: this.steerSmoothed,
          fistHold: this.fistHold,
          turboHold: this.turboHold,
          pauseHold: this.pauseHold,
          lastWristY: this.smoothedY,
        },
      };
    }

    // Average wrist position across detected hands (mirror X so moving right feels natural)
    const avgWristX = valid.reduce((s, h) => s + (1 - h.landmarks[0].x), 0) / valid.length;
    const avgWristY = valid.reduce((s, h) => s + h.landmarks[0].y, 0) / valid.length;

    const alpha = 1 - Math.exp(-14 * safeDt);
    this.prevSmoothedY = this.smoothedY;
    this.smoothedY = this.smoothedY === null ? avgWristY : this.smoothedY + (avgWristY - this.smoothedY) * alpha;

    // 1. PRIORITY: Pause (single open hand held still for 2.0s)
    const singleOpen = valid.length === 1 && isHandOpen(valid[0].landmarks);
    const movement =
      this.lastStableWristX !== null && this.lastStableWristY !== null
        ? Math.hypot(avgWristX - this.lastStableWristX, avgWristY - this.lastStableWristY)
        : 0;
    if (singleOpen && movement < 0.025) {
      this.pauseHold += safeDt;
      if (this.pauseHold >= 2.0 && this.pauseCooldown <= 0) {
        control.pausePulse = true;
        this.pauseCooldown = 2.5;
        this.pauseHold = 0;
        this.activeGesture = 'pause';
        return this.pack(control);
      }
    } else {
      this.pauseHold = Math.max(0, this.pauseHold - safeDt * 2);
      this.lastStableWristX = avgWristX;
      this.lastStableWristY = avgWristY;
    }

    // 2. PRIORITY: Egg Laying (closed fist, debounced & separated from flapping)
    const anyFist = valid.some((h) => isHandFist(h.landmarks, 1.18));
    if (anyFist) {
      this.fistHold += safeDt;
      if (this.fistHold >= 0.14 && this.eggCooldown <= 0) {
        control.eggPulse = true;
        this.eggCooldown = 0.55;
        this.fistHold = 0;
        this.activeGesture = 'egg';
        // Suppress flap on fist frame so closing hand never double-triggers
        return this.pack(control);
      }
    } else {
      this.fistHold = 0;
    }

    // 3. PRIORITY: Turbo (both hands raised in upper region for 0.8s)
    const turboThresholdY = this.config.calibration.turboHeightY;
    const bothHigh = valid.length >= 2 && valid[0].landmarks[0].y < turboThresholdY && valid[1].landmarks[0].y < turboThresholdY;
    if (bothHigh) {
      this.turboHold += safeDt;
      if (this.turboHold >= 0.8) {
        control.turboActive = true;
        this.activeGesture = 'turbo';
      }
    } else {
      this.turboHold = Math.max(0, this.turboHold - safeDt * 2.2);
    }

    // 4. PRIORITY: Steering (horizontal midpoint relative to center)
    const rawSteer = (avgWristX - 0.5) * 2.8 * this.config.steeringSensitivity;
    const deadzoneSteer = Math.abs(rawSteer) < 0.18 ? 0 : Math.max(-1, Math.min(1, rawSteer));
    this.steerSmoothed += (deadzoneSteer - this.steerSmoothed) * alpha;
    control.steer = this.steerSmoothed;

    // 5. PRIORITY: Flapping (vertical hand velocity hysteresis cycle)
    const sens = Math.max(0.5, this.config.flapSensitivity);
    const velThreshold = Math.max(0.16, (this.config.calibration.flapAmplitude * 3.1) / sens);
    if (this.prevSmoothedY !== null && this.smoothedY !== null) {
      const dy = (this.smoothedY - this.prevSmoothedY) / safeDt; // positive = downward in image coords
      if (dy > velThreshold && !this.movingDown) {
        this.movingDown = true;
      } else if (dy < -velThreshold && this.movingDown) {
        // Completed down-to-up cycle OR strong downward push -> trigger flap!
        this.movingDown = false;
        if (this.flapCooldown <= 0 && !anyFist) {
          control.flapPulse = true;
          this.flapCooldown = 0.13;
          const strength = Math.min(1.5, Math.max(0.85, Math.abs(dy) / (velThreshold * 1.4)));
          control.flapStrength = strength;

          if (this.lastFlapAt > 0) {
            const interval = nowSec - this.lastFlapAt;
            if (interval > 0.08 && interval < 2.0) {
              this.flapIntervals.push(interval);
              if (this.flapIntervals.length > 5) this.flapIntervals.shift();
              const avgInt = this.flapIntervals.reduce((a, b) => a + b, 0) / this.flapIntervals.length;
              this.flapRate = Math.min(8, 1 / avgInt);
            }
          }
          this.lastFlapAt = nowSec;
          this.activeGesture = 'flapping';
        }
      }
    }

    if (!control.flapPulse && !control.turboActive && !control.eggPulse) {
      this.activeGesture = Math.abs(this.steerSmoothed) > 0.3 ? 'steering' : this.activeGesture === 'flapping' && nowSec - this.lastFlapAt < 0.35 ? 'flapping' : 'none';
    }

    return this.pack(control);
  }

  private pack(control: ControlInput): { control: ControlInput; snapshot: Partial<GestureSnapshot> } {
    return {
      control,
      snapshot: {
        confidence: this.confidence,
        handsDetected: this.handsDetected,
        activeGesture: this.activeGesture,
        flapRate: Math.round(this.flapRate * 10) / 10,
        steerValue: Math.round(this.steerSmoothed * 100) / 100,
        fistHold: this.fistHold,
        turboHold: this.turboHold,
        pauseHold: this.pauseHold,
        lastWristY: this.smoothedY,
      },
    };
  }
}
