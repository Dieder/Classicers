import type {
  AdventureProgress,
  BlockDropMode,
  BlockDropSettings,
  BlockDropStats,
  HighScoreEntry,
  SavedRunState,
} from './types';

const SETTINGS_KEY = 'tablehouse_blockdrop_settings_v1';
const SCORES_KEY = 'tablehouse_blockdrop_scores_v1';
const STATS_KEY = 'tablehouse_blockdrop_stats_v1';
const ADVENTURE_KEY = 'tablehouse_blockdrop_adventure_v1';
const SAVED_RUN_KEY = 'tablehouse_blockdrop_save_v1';

export const DEFAULT_SETTINGS: BlockDropSettings = {
  masterVolume: 0.7,
  sfxVolume: 0.85,
  musicVolume: 0.2,
  muted: false,
  reducedMotion: false,
  showGhost: true,
  autoHintEnabled: true,
  showTouchControls: false,
  controlScheme: 'auto',
  animationSpeed: 'normal',
  autoNextLevel: false,
  zenMode: false,
  lastMode: 'ADVENTURE',
  lastDifficulty: 'NORMAL',
};

export const DEFAULT_STATS: BlockDropStats = {
  totalGames: 0,
  totalLines: 0,
  totalScore: 0,
  totalPieces: 0,
  totalTetris: 0,
  totalTSpins: 0,
  totalPerfectClears: 0,
  totalExplosions: 0,
  bestChain: 0,
  bestCombo: 0,
  bestSprintSec: null,
};

export const DEFAULT_ADVENTURE: AdventureProgress = {
  unlockedLevel: 1,
  starsByLevel: {},
  bestScoreByLevel: {},
  recentFailures: 0,
  hintUsageCount: 0,
  cleanNoHintClears: 0,
  speedAdjustment: 0,
  seenTips: [],
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function loadSettings(): BlockDropSettings {
  const raw = readJson<Partial<BlockDropSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SETTINGS, ...raw };
}

export function saveSettings(settings: BlockDropSettings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function loadHighScores(): Record<BlockDropMode, HighScoreEntry[]> {
  const empty: Record<BlockDropMode, HighScoreEntry[]> = {
    CLASSIC: [],
    MARATHON: [],
    SPRINT: [],
    TIME_ATTACK: [],
    RELAXED: [],
    ADVENTURE: [],
    EXPLOSIVE: [],
    SURVIVAL: [],
  };
  const raw = readJson<Partial<Record<BlockDropMode, HighScoreEntry[]>>>(SCORES_KEY, {});
  for (const key of Object.keys(empty) as BlockDropMode[]) {
    if (Array.isArray(raw[key])) {
      empty[key] = raw[key]!.slice(0, 10);
    }
  }
  return empty;
}

export function recordHighScore(entry: HighScoreEntry): Record<BlockDropMode, HighScoreEntry[]> {
  const all = loadHighScores();
  const list = [...(all[entry.mode] ?? []), entry];
  if (entry.mode === 'SPRINT' && entry.timeSec !== undefined) {
    list.sort((a, b) => (a.timeSec ?? 99999) - (b.timeSec ?? 99999));
  } else {
    list.sort((a, b) => b.score - a.score);
  }
  all[entry.mode] = list.slice(0, 10);
  writeJson(SCORES_KEY, all);
  return all;
}

export function getBestScoreAcrossModes(): number {
  const all = loadHighScores();
  let best = 0;
  for (const list of Object.values(all)) {
    for (const entry of list) {
      if (entry.score > best) best = entry.score;
    }
  }
  return best;
}

export function loadStats(): BlockDropStats {
  const raw = readJson<Partial<BlockDropStats>>(STATS_KEY, {});
  return { ...DEFAULT_STATS, ...raw };
}

export function updateStats(patch: {
  lines: number;
  score: number;
  pieces: number;
  tetris: number;
  tSpins: number;
  perfectClears: number;
  explosions: number;
  maxChain: number;
  maxCombo: number;
  sprintTimeSec?: number | null;
}): BlockDropStats {
  const cur = loadStats();
  const next: BlockDropStats = {
    totalGames: cur.totalGames + 1,
    totalLines: cur.totalLines + patch.lines,
    totalScore: cur.totalScore + patch.score,
    totalPieces: cur.totalPieces + patch.pieces,
    totalTetris: cur.totalTetris + patch.tetris,
    totalTSpins: cur.totalTSpins + patch.tSpins,
    totalPerfectClears: cur.totalPerfectClears + patch.perfectClears,
    totalExplosions: cur.totalExplosions + patch.explosions,
    bestChain: Math.max(cur.bestChain, patch.maxChain),
    bestCombo: Math.max(cur.bestCombo, patch.maxCombo),
    bestSprintSec:
      patch.sprintTimeSec && patch.sprintTimeSec > 0
        ? cur.bestSprintSec === null
          ? patch.sprintTimeSec
          : Math.min(cur.bestSprintSec, patch.sprintTimeSec)
        : cur.bestSprintSec,
  };
  writeJson(STATS_KEY, next);
  return next;
}

export function loadAdventureProgress(): AdventureProgress {
  const raw = readJson<Partial<AdventureProgress>>(ADVENTURE_KEY, {});
  const adj = raw.speedAdjustment === -1 || raw.speedAdjustment === 1 ? raw.speedAdjustment : 0;
  return {
    unlockedLevel: Math.max(1, Math.min(30, raw.unlockedLevel ?? 1)),
    starsByLevel: raw.starsByLevel && typeof raw.starsByLevel === 'object' ? raw.starsByLevel : {},
    bestScoreByLevel:
      raw.bestScoreByLevel && typeof raw.bestScoreByLevel === 'object' ? raw.bestScoreByLevel : {},
    recentFailures: typeof raw.recentFailures === 'number' ? Math.max(0, raw.recentFailures) : 0,
    hintUsageCount: typeof raw.hintUsageCount === 'number' ? Math.max(0, raw.hintUsageCount) : 0,
    cleanNoHintClears: typeof raw.cleanNoHintClears === 'number' ? Math.max(0, raw.cleanNoHintClears) : 0,
    speedAdjustment: adj,
    seenTips: Array.isArray(raw.seenTips) ? raw.seenTips.filter((n) => typeof n === 'number') : [],
  };
}

export function saveAdventureProgress(next: AdventureProgress): void {
  writeJson(ADVENTURE_KEY, next);
}

export function markDiscoveryTipSeen(levelId: number): AdventureProgress {
  const cur = loadAdventureProgress();
  if (cur.seenTips.includes(levelId)) return cur;
  const next: AdventureProgress = { ...cur, seenTips: [...cur.seenTips, levelId] };
  writeJson(ADVENTURE_KEY, next);
  return next;
}

export function recordAdventureLevelClear(
  levelId: number,
  stars: number,
  score: number,
): AdventureProgress {
  const cur = loadAdventureProgress();
  const next: AdventureProgress = {
    ...cur,
    unlockedLevel: Math.max(cur.unlockedLevel, Math.min(30, levelId + 1)),
    starsByLevel: {
      ...cur.starsByLevel,
      [levelId]: Math.max(cur.starsByLevel[levelId] ?? 0, Math.min(3, Math.max(1, stars))),
    },
    bestScoreByLevel: {
      ...cur.bestScoreByLevel,
      [levelId]: Math.max(cur.bestScoreByLevel[levelId] ?? 0, score),
    },
  };
  writeJson(ADVENTURE_KEY, next);
  return next;
}

export function loadSavedRun(): SavedRunState | null {
  try {
    const raw = window.localStorage.getItem(SAVED_RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRunState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.board) || parsed.board.length !== 22) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveRunState(state: SavedRunState): void {
  writeJson(SAVED_RUN_KEY, state);
}

export function clearSavedRun(): void {
  try {
    window.localStorage.removeItem(SAVED_RUN_KEY);
  } catch {
    // ignore
  }
}
