import type { CalibrationData, GameSettings, GameStats, SaveData } from '../types';

const STORAGE_KEY = 'classicers_chicken_panic_save_v1';

export const DEFAULT_CALIBRATION: CalibrationData = {
  neutralY: 0.55,
  flapAmplitude: 0.09,
  fistThreshold: 0.16,
  turboHeightY: 0.3,
  calibrated: false,
};

export const DEFAULT_SETTINGS: GameSettings = {
  sfxVolume: 0.7,
  musicVolume: 0.32,
  difficulty: 'NORMAL',
  handTrackingEnabled: false,
  showWebcamPreview: true,
  flapSensitivity: 1.0,
  steeringSensitivity: 1.0,
  showDebugOverlay: false,
  selectedSkin: 'classic',
  calibration: DEFAULT_CALIBRATION,
};

export const DEFAULT_STATS: GameStats = {
  highScore: 0,
  bestLevel: 1,
  levelStars: {},
  levelBestScores: {},
  totalCorn: 0,
  totalEggsHit: 0,
  totalDistance: 0,
  totalRuns: 0,
  unlockedAchievements: [],
  defeatedBosses: [],
  triggeredPanicMode: false,
  completedGame: false,
  reachedSpace: false,
  noHitLevelCleared: false,
};

export function createDefaultSave(): SaveData {
  return {
    settings: { ...DEFAULT_SETTINGS, calibration: { ...DEFAULT_CALIBRATION } },
    stats: {
      ...DEFAULT_STATS,
      levelStars: {},
      levelBestScores: {},
      unlockedAchievements: [],
      defeatedBosses: [],
    },
  };
}

export function serializeSaveData(data: SaveData): string {
  return JSON.stringify(data);
}

export function parseSaveData(raw: string | null): SaveData {
  const base = createDefaultSave();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const s = parsed.settings ?? ({} as Partial<GameSettings>);
    const st = parsed.stats ?? ({} as Partial<GameStats>);
    const cal = s.calibration ?? ({} as Partial<CalibrationData>);

    return {
      settings: {
        sfxVolume: typeof s.sfxVolume === 'number' ? Math.max(0, Math.min(1, s.sfxVolume)) : base.settings.sfxVolume,
        musicVolume: typeof s.musicVolume === 'number' ? Math.max(0, Math.min(1, s.musicVolume)) : base.settings.musicVolume,
        difficulty: s.difficulty && ['EASY', 'NORMAL', 'HARD', 'CHAOS'].includes(s.difficulty) ? s.difficulty : base.settings.difficulty,
        handTrackingEnabled: Boolean(s.handTrackingEnabled),
        showWebcamPreview: s.showWebcamPreview !== false,
        flapSensitivity: typeof s.flapSensitivity === 'number' ? Math.max(0.5, Math.min(2, s.flapSensitivity)) : 1,
        steeringSensitivity: typeof s.steeringSensitivity === 'number' ? Math.max(0.5, Math.min(2, s.steeringSensitivity)) : 1,
        showDebugOverlay: Boolean(s.showDebugOverlay),
        selectedSkin: s.selectedSkin ?? 'classic',
        calibration: {
          neutralY: typeof cal.neutralY === 'number' ? Math.max(0.2, Math.min(0.85, cal.neutralY)) : DEFAULT_CALIBRATION.neutralY,
          flapAmplitude: typeof cal.flapAmplitude === 'number' ? Math.max(0.03, Math.min(0.3, cal.flapAmplitude)) : DEFAULT_CALIBRATION.flapAmplitude,
          fistThreshold: typeof cal.fistThreshold === 'number' ? Math.max(0.08, Math.min(0.32, cal.fistThreshold)) : DEFAULT_CALIBRATION.fistThreshold,
          turboHeightY: typeof cal.turboHeightY === 'number' ? Math.max(0.12, Math.min(0.55, cal.turboHeightY)) : DEFAULT_CALIBRATION.turboHeightY,
          calibrated: Boolean(cal.calibrated),
        },
      },
      stats: {
        highScore: Math.max(0, Number(st.highScore) || 0),
        bestLevel: Math.max(1, Math.min(10, Number(st.bestLevel) || 1)),
        levelStars: typeof st.levelStars === 'object' && st.levelStars ? { ...st.levelStars } : {},
        levelBestScores: typeof st.levelBestScores === 'object' && st.levelBestScores ? { ...st.levelBestScores } : {},
        totalCorn: Math.max(0, Number(st.totalCorn) || 0),
        totalEggsHit: Math.max(0, Number(st.totalEggsHit) || 0),
        totalDistance: Math.max(0, Number(st.totalDistance) || 0),
        totalRuns: Math.max(0, Number(st.totalRuns) || 0),
        unlockedAchievements: Array.isArray(st.unlockedAchievements) ? [...st.unlockedAchievements] : [],
        defeatedBosses: Array.isArray(st.defeatedBosses) ? [...st.defeatedBosses] : [],
        triggeredPanicMode: Boolean(st.triggeredPanicMode),
        completedGame: Boolean(st.completedGame),
        reachedSpace: Boolean(st.reachedSpace),
        noHitLevelCleared: Boolean(st.noHitLevelCleared),
      },
    };
  } catch {
    return base;
  }
}

export function loadSaveData(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultSave();
    return parseSaveData(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return createDefaultSave();
  }
}

export function saveSaveData(data: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, serializeSaveData(data));
  } catch {
    // Ignore storage quota errors
  }
}
