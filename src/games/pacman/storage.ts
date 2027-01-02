import {
  DEFAULT_CHEESE_CAMERA_SETTINGS,
  PacmanAdventureProgress,
  PacmanGameMode,
  PacmanHighScore,
  PacmanLocalStats,
  PacmanSettings,
} from './types';

const SETTINGS_KEY = 'tablehouse_pacman_settings_v1';
const SCORES_KEY = 'tablehouse_pacman_highscores_v1';
const STATS_KEY = 'tablehouse_pacman_stats_v1';
const ADVENTURE_KEY = 'tablehouse_pacman_adventure_v1';
const MAX_SCORES = 10;

export const DEFAULT_PACMAN_SETTINGS: PacmanSettings = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.6,
  muted: false,
  highContrast: false,
  reducedMotion: false,
  showDPad: false,
  showHints: true,
  camera: { ...DEFAULT_CHEESE_CAMERA_SETTINGS },
};

export const DEFAULT_PACMAN_STATS: PacmanLocalStats = {
  highestScore: 0,
  highestLevel: 1,
  totalGamesPlayed: 0,
  totalPelletsCollected: 0,
  totalGhostsEaten: 0,
  totalFruitsCollected: 0,
};

export const DEFAULT_ADVENTURE_PROGRESS: PacmanAdventureProgress = {
  unlockedLevel: 1,
  lastMode: 'ADVENTURE',
  levels: {},
};

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

export function loadPacmanSettings(): PacmanSettings {
  const loaded = safeRead<PacmanSettings>(SETTINGS_KEY, DEFAULT_PACMAN_SETTINGS);
  return {
    ...loaded,
    camera: {
      ...DEFAULT_CHEESE_CAMERA_SETTINGS,
      ...(loaded.camera ?? {}),
    },
  };
}

export function savePacmanSettings(settings: PacmanSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAdventureProgress(): PacmanAdventureProgress {
  const raw = safeRead<PacmanAdventureProgress>(ADVENTURE_KEY, DEFAULT_ADVENTURE_PROGRESS);
  return {
    unlockedLevel: Math.max(1, Math.min(30, raw.unlockedLevel || 1)),
    lastMode: raw.lastMode === 'CLASSIC' ? 'CLASSIC' : 'ADVENTURE',
    levels: raw.levels && typeof raw.levels === 'object' ? raw.levels : {},
  };
}

export function saveAdventureProgress(progress: PacmanAdventureProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADVENTURE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordAdventureLevelClear(
  level: number,
  score: number,
  stars: number,
  fruitsCollected: number,
): PacmanAdventureProgress {
  const prev = loadAdventureProgress();
  const existing = prev.levels[level];
  const next: PacmanAdventureProgress = {
    unlockedLevel: Math.min(30, Math.max(prev.unlockedLevel, level + 1)),
    lastMode: 'ADVENTURE',
    levels: {
      ...prev.levels,
      [level]: {
        bestScore: Math.max(existing?.bestScore ?? 0, score),
        stars: Math.max(existing?.stars ?? 0, stars),
        cleared: true,
        fruitsCollected: Math.max(existing?.fruitsCollected ?? 0, fruitsCollected),
      },
    },
  };
  saveAdventureProgress(next);
  return next;
}

export function setLastPacmanMode(mode: PacmanGameMode): void {
  const prev = loadAdventureProgress();
  if (prev.lastMode === mode) return;
  saveAdventureProgress({ ...prev, lastMode: mode });
}

export function loadPacmanHighScores(): PacmanHighScore[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PacmanHighScore =>
          item &&
          typeof item.score === 'number' &&
          typeof item.level === 'number' &&
          typeof item.playerName === 'string',
      )
      .sort((a, b) => b.score - a.score || b.level - a.level)
      .slice(0, MAX_SCORES);
  } catch {
    return [];
  }
}

export function savePacmanHighScore(entry: Omit<PacmanHighScore, 'id' | 'date'>): PacmanHighScore[] {
  const existing = loadPacmanHighScores();
  const next: PacmanHighScore[] = [
    ...existing,
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      playerName: entry.playerName.trim() || 'Player',
      score: Math.max(0, Math.round(entry.score)),
      level: Math.max(1, Math.round(entry.level)),
      mode: entry.mode,
      date: new Date().toISOString(),
    },
  ]
    .sort((a, b) => b.score - a.score || b.level - a.level)
    .slice(0, MAX_SCORES);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadPacmanLocalStats(): PacmanLocalStats {
  return safeRead<PacmanLocalStats>(STATS_KEY, DEFAULT_PACMAN_STATS);
}

export function updatePacmanLocalStats(run: {
  score: number;
  level: number;
  pelletsCollected: number;
  ghostsEaten: number;
  fruitsCollected: number;
}): PacmanLocalStats {
  const prev = loadPacmanLocalStats();
  const next: PacmanLocalStats = {
    highestScore: Math.max(prev.highestScore, run.score),
    highestLevel: Math.max(prev.highestLevel, run.level),
    totalGamesPlayed: prev.totalGamesPlayed + 1,
    totalPelletsCollected: prev.totalPelletsCollected + run.pelletsCollected,
    totalGhostsEaten: prev.totalGhostsEaten + run.ghostsEaten,
    totalFruitsCollected: prev.totalFruitsCollected + run.fruitsCollected,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
