import type {
  PetchDifficulty,
  PetchHighScore,
  PetchLocalStats,
  PetchMode,
  PetchSavedRun,
  PetchSettings,
} from './types';

const SETTINGS_KEY = 'tablehouse_petch_settings_v1';
const SCORES_KEY = 'tablehouse_petch_scores_v1';
const STATS_KEY = 'tablehouse_petch_stats_v1';
const SAVE_KEY = 'tablehouse_petch_save_v1';

const VALID_MODES: PetchMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];
const VALID_DIFFS: PetchDifficulty[] = ['BEGINNER', 'EASY', 'NORMAL', 'HARD', 'EXPERT'];

export const DEFAULT_SETTINGS: PetchSettings = {
  masterVolume: 0.7,
  musicVolume: 0.3,
  sfxVolume: 0.75,
  muted: false,
  reducedMotion: false,
  highContrast: false,
};

export const DEFAULT_STATS: PetchLocalStats = {
  gamesPlayed: 0,
  highestScore: 0,
  highestLevel: 0,
  totalEnemiesDefeated: 0,
  totalBlocksDestroyed: 0,
  totalDiamondBonuses: 0,
};

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function loadPetchSettings(): PetchSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PetchSettings>;
    return {
      masterVolume: clampNum(parsed.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      musicVolume: clampNum(parsed.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampNum(parsed.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean'
          ? parsed.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
      highContrast:
        typeof parsed.highContrast === 'boolean'
          ? parsed.highContrast
          : DEFAULT_SETTINGS.highContrast,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function savePetchSettings(settings: PetchSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function emptyBuckets(): Record<PetchMode, PetchHighScore[]> {
  return { CLASSIC: [], ARCADE: [], ENDLESS: [] };
}

export function loadPetchHighScores(): Record<PetchMode, PetchHighScore[]> {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return emptyBuckets();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result = emptyBuckets();

    for (const mode of VALID_MODES) {
      const list = Array.isArray(parsed[mode]) ? (parsed[mode] as unknown[]) : [];
      result[mode] = list
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item, idx) => ({
          id: typeof item.id === 'string' ? item.id : `${mode}-${idx}`,
          playerName: typeof item.playerName === 'string' ? item.playerName.slice(0, 40) : 'Player',
          score: Math.max(0, Math.floor(clampNum(item.score, 0, 10000000, 0))),
          levelReached: Math.max(1, Math.floor(clampNum(item.levelReached, 1, 9999, 1))),
          difficulty: VALID_DIFFS.includes(item.difficulty as PetchDifficulty)
            ? (item.difficulty as PetchDifficulty)
            : 'NORMAL',
          mode,
          date: typeof item.date === 'string' ? item.date : new Date().toISOString(),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
    }
    return result;
  } catch {
    return emptyBuckets();
  }
}

export function savePetchHighScore(entry: {
  playerName: string;
  score: number;
  levelReached: number;
  difficulty: PetchDifficulty;
  mode: PetchMode;
}): Record<PetchMode, PetchHighScore[]> {
  const buckets = loadPetchHighScores();
  if (entry.score > 0) {
    buckets[entry.mode].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerName: entry.playerName.slice(0, 40) || 'Player',
      score: Math.floor(entry.score),
      levelReached: Math.max(1, Math.floor(entry.levelReached)),
      difficulty: entry.difficulty,
      mode: entry.mode,
      date: new Date().toISOString(),
    });
    buckets[entry.mode].sort((a, b) => b.score - a.score);
    buckets[entry.mode] = buckets[entry.mode].slice(0, 10);
    try {
      window.localStorage.setItem(SCORES_KEY, JSON.stringify(buckets));
    } catch {
      // Ignore storage errors
    }
  }
  return buckets;
}

export function loadPetchLocalStats(): PetchLocalStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<PetchLocalStats>;
    return {
      gamesPlayed: Math.floor(clampNum(parsed.gamesPlayed, 0, 1e8, 0)),
      highestScore: Math.floor(clampNum(parsed.highestScore, 0, 1e8, 0)),
      highestLevel: Math.floor(clampNum(parsed.highestLevel, 0, 1e5, 0)),
      totalEnemiesDefeated: Math.floor(clampNum(parsed.totalEnemiesDefeated, 0, 1e9, 0)),
      totalBlocksDestroyed: Math.floor(clampNum(parsed.totalBlocksDestroyed, 0, 1e9, 0)),
      totalDiamondBonuses: Math.floor(clampNum(parsed.totalDiamondBonuses, 0, 1e7, 0)),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function updatePetchLocalStats(run: {
  score: number;
  levelReached: number;
  enemiesDefeated: number;
  blocksDestroyed: number;
  diamondBonuses: number;
}): PetchLocalStats {
  const prev = loadPetchLocalStats();
  const next: PetchLocalStats = {
    gamesPlayed: prev.gamesPlayed + 1,
    highestScore: Math.max(prev.highestScore, Math.floor(run.score)),
    highestLevel: Math.max(prev.highestLevel, Math.floor(run.levelReached)),
    totalEnemiesDefeated: prev.totalEnemiesDefeated + Math.max(0, Math.floor(run.enemiesDefeated)),
    totalBlocksDestroyed: prev.totalBlocksDestroyed + Math.max(0, Math.floor(run.blocksDestroyed)),
    totalDiamondBonuses: prev.totalDiamondBonuses + Math.max(0, Math.floor(run.diamondBonuses)),
  };
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function savePetchRun(run: PetchSavedRun): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(run));
  } catch {
    // Ignore storage errors
  }
}

export function loadPetchSavedRun(): PetchSavedRun | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PetchSavedRun>;
    if (!VALID_MODES.includes(p.mode as PetchMode) || !VALID_DIFFS.includes(p.difficulty as PetchDifficulty)) {
      return null;
    }
    return {
      mode: p.mode as PetchMode,
      difficulty: p.difficulty as PetchDifficulty,
      level: Math.max(1, Math.floor(clampNum(p.level, 1, 9999, 1))),
      score: Math.max(0, Math.floor(clampNum(p.score, 0, 10000000, 0))),
      lives: Math.max(1, Math.min(5, Math.floor(clampNum(p.lives, 1, 5, 4)))),
      enemiesDefeated: Math.max(0, Math.floor(clampNum(p.enemiesDefeated, 0, 1e7, 0))),
      blocksDestroyed: Math.max(0, Math.floor(clampNum(p.blocksDestroyed, 0, 1e7, 0))),
      diamondBonuses: Math.max(0, Math.floor(clampNum(p.diamondBonuses, 0, 1e6, 0))),
      nextExtraLifeAt: Math.max(5000, Math.floor(clampNum(p.nextExtraLifeAt, 5000, 1e8, 5000))),
      savedAt: typeof p.savedAt === 'string' ? p.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearPetchSavedRun(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
