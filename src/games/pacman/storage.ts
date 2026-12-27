import { PacmanHighScore, PacmanLocalStats, PacmanSettings } from './types';

const SETTINGS_KEY = 'tablehouse_pacman_settings_v1';
const SCORES_KEY = 'tablehouse_pacman_highscores_v1';
const STATS_KEY = 'tablehouse_pacman_stats_v1';
const MAX_SCORES = 10;

export const DEFAULT_PACMAN_SETTINGS: PacmanSettings = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.6,
  muted: false,
  highContrast: false,
  reducedMotion: false,
  showDPad: false,
};

export const DEFAULT_PACMAN_STATS: PacmanLocalStats = {
  highestScore: 0,
  highestLevel: 1,
  totalGamesPlayed: 0,
  totalPelletsCollected: 0,
  totalGhostsEaten: 0,
  totalFruitsCollected: 0,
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
  return safeRead<PacmanSettings>(SETTINGS_KEY, DEFAULT_PACMAN_SETTINGS);
}

export function savePacmanSettings(settings: PacmanSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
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
          typeof item.playerName === 'string'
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
