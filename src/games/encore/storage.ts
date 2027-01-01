import type { EncoreLevelId, EncoreProgressMap } from './types';

const STORAGE_KEY = 'classicers_encore_ultimate_progress_v1';
const PREFS_KEY = 'classicers_encore_ultimate_prefs_v1';

export interface EncorePrefs {
  reducedMotion: boolean;
  randomizeScorecard: boolean;
  soundEnabled: boolean;
}

export function createDefaultProgress(): EncoreProgressMap {
  return {
    1: { unlocked: true, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    2: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    3: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    4: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    5: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    6: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    7: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    8: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
    9: { unlocked: false, completed: false, bestScore: null, bestXTokensRemoved: null, bestTurns: null, plays: 0 },
  };
}

export function loadEncoreProgress(): EncoreProgressMap {
  const def = createDefaultProgress();
  try {
    if (typeof window === 'undefined') return def;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<EncoreProgressMap>;
    for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9] as EncoreLevelId[]) {
      if (parsed[id]) {
        def[id] = {
          ...def[id],
          ...parsed[id],
          unlocked: id === 1 ? true : Boolean(parsed[id]?.unlocked),
        };
      }
    }
    return def;
  } catch {
    return def;
  }
}

export function saveEncoreProgress(progress: EncoreProgressMap): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function recordLevelCompletion(params: {
  progress: EncoreProgressMap;
  levelId: EncoreLevelId;
  won: boolean;
  score: number | null;
  xTokensRemoved: number | null;
  turns: number;
}): { nextProgress: EncoreProgressMap; unlockedLevel: EncoreLevelId | null } {
  const { progress, levelId, won, score, xTokensRemoved, turns } = params;
  const cur = progress[levelId];
  const next: EncoreProgressMap = {
    ...progress,
    [levelId]: {
      ...cur,
      unlocked: true,
      completed: cur.completed || won,
      plays: cur.plays + 1,
      bestScore:
        score !== null
          ? cur.bestScore === null
            ? score
            : Math.max(cur.bestScore, score)
          : cur.bestScore,
      bestXTokensRemoved:
        xTokensRemoved !== null
          ? cur.bestXTokensRemoved === null
            ? xTokensRemoved
            : Math.max(cur.bestXTokensRemoved, xTokensRemoved)
          : cur.bestXTokensRemoved,
      bestTurns:
        won && turns > 0
          ? cur.bestTurns === null
            ? turns
            : Math.min(cur.bestTurns, turns)
          : cur.bestTurns,
    },
  };

  let unlockedLevel: EncoreLevelId | null = null;
  if (won && levelId < 9) {
    const nextId = (levelId + 1) as EncoreLevelId;
    if (!next[nextId].unlocked) {
      next[nextId] = { ...next[nextId], unlocked: true };
      unlockedLevel = nextId;
    }
  }
  saveEncoreProgress(next);
  return { nextProgress: next, unlockedLevel };
}

export function loadEncorePrefs(): EncorePrefs {
  const fallback: EncorePrefs = {
    reducedMotion: false,
    randomizeScorecard: false,
    soundEnabled: true,
  };
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<EncorePrefs>) };
  } catch {
    return fallback;
  }
}

export function saveEncorePrefs(prefs: EncorePrefs): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
