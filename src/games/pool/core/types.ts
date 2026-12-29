import type { AiDifficulty } from '../ai/PoolAI';
import type { AssistLevel, TableThemeId } from '../physics/types';
import type { RuleProfile } from '../rules/EightBallRules';

export type PoolGameMode = 'practice' | 'ai' | 'local' | 'online';

export type PoolCameraMode = 'top-down' | 'angled';

export type PoolGraphicsQuality = 'low' | 'medium' | 'high';

export type PoolGamePhase =
  | 'MainMenu'
  | 'Initializing'
  | 'Breaking'
  | 'Aiming'
  | 'Shooting'
  | 'BallsMoving'
  | 'EvaluatingShot'
  | 'BallInHand'
  | 'TurnTransition'
  | 'GameOver';

export interface PoolSettings {
  theme: TableThemeId;
  difficulty: AiDifficulty;
  assistLevel: AssistLevel;
  ruleProfile: RuleProfile;
  cameraMode: PoolCameraMode;
  graphicsQuality: PoolGraphicsQuality;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  shotClockSeconds: number; // 0 = disabled, else 30 / 45 / 60
  aimSensitivity: number; // 0.4..1.8
  practiceShowTrajectory: boolean;
}

export const DEFAULT_POOL_SETTINGS: PoolSettings = {
  theme: 'classic-green',
  difficulty: 'medium',
  assistLevel: 'beginner',
  ruleProfile: 'wpa',
  cameraMode: 'top-down',
  graphicsQuality: 'high',
  masterVolume: 0.85,
  sfxVolume: 0.85,
  musicVolume: 0.16,
  muted: false,
  shotClockSeconds: 0,
  aimSensitivity: 1.0,
  practiceShowTrajectory: true,
};

const SETTINGS_STORAGE_KEY = 'classicers_pool_settings_v1';

export function loadPoolSettings(): PoolSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_POOL_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_POOL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PoolSettings>;
    return { ...DEFAULT_POOL_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_POOL_SETTINGS };
  }
}

export function savePoolSettings(settings: PoolSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export interface SerializedPoolBall {
  i: number;
  x: number;
  y: number;
  p: 0 | 1; // pocketed
  k: number; // pocketId
  w: number;
  a: number;
  b: number;
  c: number;
}

export interface OnlineShotRecord {
  shotNumber: number;
  playerId: string;
  angle: number;
  power: number;
  spinX: number;
  spinY: number;
  calledPocket: number;
  cueX: number;
  cueY: number;
}

/**
 * Compact Firestore room state (14 keys <= 16 rule limit, ~1.4 KB).
 * Both clients deterministically simulate `lastShot` through the identical 240 Hz engine.
 */
export interface PoolRoomState {
  rackSeed: number;
  ballsJson: string;
  openTable: boolean;
  hostGroup: '' | 'solids' | 'stripes';
  guestGroup: '' | 'solids' | 'stripes';
  isBreak: boolean;
  ballInHand: 'none' | 'kitchen' | 'anywhere';
  calledPocket: number;
  shotNumber: number;
  lastShot: OnlineShotRecord | null;
  lastSummary: string;
  ruleProfile: RuleProfile;
  hostPots: number;
  guestPots: number;
}
