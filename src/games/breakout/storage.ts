import type {
  AdventureProgress,
  BreakoutHighScore,
  BreakoutLocalStats,
  BreakoutSettings,
  HintDifficulty,
} from './types';

const KEYS = {
  settings: 'tablehouse_breakout_settings_v1',
  highScores: 'tablehouse_breakout_highscores_v1',
  stats: 'tablehouse_breakout_stats_v1',
  adventure: 'tablehouse_breakout_adventure_v1',
};

export const DEFAULT_SETTINGS: BreakoutSettings = {
  musicEnabled: true,
  sfxEnabled: true,
  masterVolume: 75,
  musicVolume: 50,
  sfxVolume: 100,
  muted: false,
  particlesEnabled: true,
  screenShakeEnabled: true,
  ballTrailEnabled: true,
  sensitivity: 'medium',
  highContrast: false,
  hintDifficulty: 'easy',
};

export const DEFAULT_LOCAL_STATS: BreakoutLocalStats = {
  lastCompletedLevel: 0,
  totalGamesPlayed: 0,
  highestScore: 0,
  totalBricksDestroyed: 0,
};

export const DEFAULT_ADVENTURE_PROGRESS: AdventureProgress = {
  unlockedLevel: 1,
  starsByLevel: {},
  bestScoreByLevel: {},
  world2Unlocked: false,
  world3Unlocked: false,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    if (parsed === null || typeof parsed !== 'object') return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

const VALID_HINTS: HintDifficulty[] = ['beginner', 'easy', 'normal', 'hard', 'expert'];

export function loadBreakoutSettings(): BreakoutSettings {
  const saved = safeRead<Partial<BreakoutSettings>>(KEYS.settings, {});
  return {
    musicEnabled: typeof saved.musicEnabled === 'boolean' ? saved.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
    sfxEnabled: typeof saved.sfxEnabled === 'boolean' ? saved.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
    masterVolume:
      typeof saved.masterVolume === 'number'
        ? Math.max(0, Math.min(100, saved.masterVolume))
        : DEFAULT_SETTINGS.masterVolume,
    musicVolume:
      typeof saved.musicVolume === 'number'
        ? Math.max(0, Math.min(100, saved.musicVolume))
        : DEFAULT_SETTINGS.musicVolume,
    sfxVolume:
      typeof saved.sfxVolume === 'number'
        ? Math.max(0, Math.min(100, saved.sfxVolume))
        : DEFAULT_SETTINGS.sfxVolume,
    muted: typeof saved.muted === 'boolean' ? saved.muted : DEFAULT_SETTINGS.muted,
    particlesEnabled:
      typeof saved.particlesEnabled === 'boolean' ? saved.particlesEnabled : DEFAULT_SETTINGS.particlesEnabled,
    screenShakeEnabled:
      typeof saved.screenShakeEnabled === 'boolean'
        ? saved.screenShakeEnabled
        : DEFAULT_SETTINGS.screenShakeEnabled,
    ballTrailEnabled:
      typeof saved.ballTrailEnabled === 'boolean' ? saved.ballTrailEnabled : DEFAULT_SETTINGS.ballTrailEnabled,
    sensitivity:
      saved.sensitivity === 'low' || saved.sensitivity === 'medium' || saved.sensitivity === 'high'
        ? saved.sensitivity
        : DEFAULT_SETTINGS.sensitivity,
    highContrast:
      typeof saved.highContrast === 'boolean' ? saved.highContrast : DEFAULT_SETTINGS.highContrast,
    hintDifficulty:
      saved.hintDifficulty && VALID_HINTS.includes(saved.hintDifficulty)
        ? saved.hintDifficulty
        : DEFAULT_SETTINGS.hintDifficulty,
  };
}

export function saveBreakoutSettings(settings: BreakoutSettings): void {
  safeWrite(KEYS.settings, settings);
}

export function loadAdventureProgress(): AdventureProgress {
  const saved = safeRead<Partial<AdventureProgress>>(KEYS.adventure, {});
  const starsByLevel: Record<number, number> = {};
  if (saved.starsByLevel && typeof saved.starsByLevel === 'object') {
    for (const [k, v] of Object.entries(saved.starsByLevel)) {
      const id = Number(k);
      if (Number.isFinite(id) && typeof v === 'number') {
        starsByLevel[id] = Math.max(0, Math.min(3, Math.floor(v)));
      }
    }
  }
  const bestScoreByLevel: Record<number, number> = {};
  if (saved.bestScoreByLevel && typeof saved.bestScoreByLevel === 'object') {
    for (const [k, v] of Object.entries(saved.bestScoreByLevel)) {
      const id = Number(k);
      if (Number.isFinite(id) && typeof v === 'number') {
        bestScoreByLevel[id] = Math.max(0, Math.round(v));
      }
    }
  }
  return {
    unlockedLevel:
      typeof saved.unlockedLevel === 'number'
        ? Math.max(1, Math.min(14, Math.floor(saved.unlockedLevel)))
        : 1,
    starsByLevel,
    bestScoreByLevel,
    world2Unlocked: Boolean(saved.world2Unlocked),
    world3Unlocked: Boolean(saved.world3Unlocked),
  };
}

export function saveAdventureLevelResult(
  levelId: number,
  stars: number,
  score: number,
  maxAdventureLevel = 14,
): AdventureProgress {
  const current = loadAdventureProgress();
  const prevStars = current.starsByLevel[levelId] ?? 0;
  const prevScore = current.bestScoreByLevel[levelId] ?? 0;
  const next: AdventureProgress = {
    unlockedLevel: Math.min(maxAdventureLevel, Math.max(current.unlockedLevel, levelId + 1)),
    starsByLevel: {
      ...current.starsByLevel,
      [levelId]: Math.max(prevStars, Math.max(1, Math.min(3, stars))),
    },
    bestScoreByLevel: {
      ...current.bestScoreByLevel,
      [levelId]: Math.max(prevScore, Math.round(score)),
    },
    world2Unlocked: current.world2Unlocked || levelId >= 8,
    world3Unlocked: current.world3Unlocked || levelId >= 14,
  };
  safeWrite(KEYS.adventure, next);
  return next;
}

export function loadHighScores(): BreakoutHighScore[] {
  try {
    const raw = window.localStorage.getItem(KEYS.highScores);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is BreakoutHighScore =>
          item &&
          typeof item.playerName === 'string' &&
          typeof item.score === 'number' &&
          typeof item.level === 'number' &&
          typeof item.date === 'string',
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function recordHighScore(entry: Omit<BreakoutHighScore, 'id' | 'date'>): {
  list: BreakoutHighScore[];
  isNewTop: boolean;
  qualified: boolean;
} {
  const existing = loadHighScores();
  const prevTop = existing[0]?.score ?? 0;
  const newItem: BreakoutHighScore = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playerName: entry.playerName.slice(0, 40) || 'Player',
    score: Math.max(0, Math.round(entry.score)),
    level: Math.max(1, Math.round(entry.level)),
    date: new Date().toISOString().slice(0, 10),
    mode: entry.mode,
  };

  const merged = [...existing, newItem].sort((a, b) => b.score - a.score).slice(0, 10);
  safeWrite(KEYS.highScores, merged);

  return {
    list: merged,
    isNewTop: newItem.score > prevTop && newItem.score > 0,
    qualified: merged.some((e) => e.id === newItem.id),
  };
}

export function loadLocalStats(): BreakoutLocalStats {
  const saved = safeRead<Partial<BreakoutLocalStats>>(KEYS.stats, {});
  return {
    lastCompletedLevel:
      typeof saved.lastCompletedLevel === 'number' ? Math.max(0, saved.lastCompletedLevel) : 0,
    totalGamesPlayed:
      typeof saved.totalGamesPlayed === 'number' ? Math.max(0, saved.totalGamesPlayed) : 0,
    highestScore: typeof saved.highestScore === 'number' ? Math.max(0, saved.highestScore) : 0,
    totalBricksDestroyed:
      typeof saved.totalBricksDestroyed === 'number' ? Math.max(0, saved.totalBricksDestroyed) : 0,
  };
}

export function updateLocalStats(delta: {
  score: number;
  lastCompletedLevel: number;
  bricksDestroyed: number;
  gamesPlayedDelta?: number;
}): BreakoutLocalStats {
  const current = loadLocalStats();
  const next: BreakoutLocalStats = {
    lastCompletedLevel: Math.max(current.lastCompletedLevel, delta.lastCompletedLevel),
    totalGamesPlayed: current.totalGamesPlayed + (delta.gamesPlayedDelta ?? 1),
    highestScore: Math.max(current.highestScore, Math.round(delta.score)),
    totalBricksDestroyed: current.totalBricksDestroyed + Math.max(0, delta.bricksDestroyed),
  };
  safeWrite(KEYS.stats, next);
  return next;
}
