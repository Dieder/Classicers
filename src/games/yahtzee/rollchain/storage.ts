import type { CleverSettings } from './types';

const SETTINGS_KEY = 'dobbel_zo_clever_settings_v1';
const HIGHSCORE_KEY = 'dobbel_zo_clever_highscore_v1';

export const DEFAULT_SETTINGS: CleverSettings = {
  animationSpeed: 'normal',
  hintLevel: 'auto',
  soundEnabled: true,
  reducedMotion: false,
};

export function loadSettings(): CleverSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CleverSettings>;
    return {
      animationSpeed:
        parsed.animationSpeed === 'fast' || parsed.animationSpeed === 'instant'
          ? parsed.animationSpeed
          : 'normal',
      hintLevel:
        parsed.hintLevel === 'off' ||
        parsed.hintLevel === 'subtle' ||
        parsed.hintLevel === 'normal' ||
        parsed.hintLevel === 'detailed' ||
        parsed.hintLevel === 'auto'
          ? parsed.hintLevel
          : 'auto',
      soundEnabled: parsed.soundEnabled !== false,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: CleverSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalHighScore(): number {
  try {
    const val = Number(localStorage.getItem(HIGHSCORE_KEY) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export function saveLocalHighScore(score: number): number {
  const best = Math.max(loadLocalHighScore(), Math.round(score));
  try {
    localStorage.setItem(HIGHSCORE_KEY, String(best));
  } catch {
    // ignore
  }
  return best;
}
