import {
  STORAGE_SCHEMA_VERSION,
  type SukoDailyRecord,
  type SukoDifficulty,
  type SukoSession,
  type SukoSettings,
  type SukoStats,
} from './types';

const SESSION_KEY = 'tablehouse_suko_session_v1';
const SETTINGS_KEY = 'tablehouse_suko_settings_v1';
const STATS_KEY = 'tablehouse_suko_stats_v1';

export const DEFAULT_SUKO_SETTINGS: SukoSettings = {
  theme: 'LIGHT',
  timerEnabled: true,
  validationMode: 'STANDARD',
  autoRemoveNotes: true,
  hintAssistance: true,
  highContrast: false,
  reducedMotion: false,
  largeText: false,
  showRegionSymbols: true,
};

export function createDefaultSukoStats(): SukoStats {
  return {
    totalCompleted: 0,
    byDifficulty: {
      BEGINNER: 0,
      EASY: 0,
      MEDIUM: 0,
      HARD: 0,
      EXPERT: 0,
    },
    totalTimeSeconds: 0,
    bestTimeSeconds: null,
    bestTimeByDifficulty: {},
    totalHintsUsed: 0,
    totalMistakes: 0,
    perfectCompletions: 0,
    noHintCompletions: 0,
    highestScore: 0,
    currentDailyStreak: 0,
    longestDailyStreak: 0,
    lastDailyDate: null,
    unlockedAchievements: [],
    dailyRecords: [],
  };
}

export function loadSukoSettings(): SukoSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SUKO_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SUKO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SukoSettings>;
    return { ...DEFAULT_SUKO_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SUKO_SETTINGS };
  }
}

export function saveSukoSettings(settings: SukoSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSukoSession(): SukoSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SukoSession>;
    if (
      !parsed ||
      parsed.schemaVersion !== STORAGE_SCHEMA_VERSION ||
      !parsed.puzzle ||
      !Array.isArray(parsed.puzzle.solution) ||
      parsed.puzzle.solution.length !== 9 ||
      !Array.isArray(parsed.entries) ||
      parsed.entries.length !== 9 ||
      !Array.isArray(parsed.notes) ||
      parsed.notes.length !== 9
    ) {
      return null;
    }
    return {
      ...parsed,
      undoStack: Array.isArray(parsed.undoStack) ? parsed.undoStack : [],
      redoStack: Array.isArray(parsed.redoStack) ? parsed.redoStack : [],
      hintRevealedCells: Array.isArray(parsed.hintRevealedCells) ? parsed.hintRevealedCells : [],
    } as SukoSession;
  } catch {
    return null;
  }
}

export function saveSukoSession(session: SukoSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSukoStats(): SukoStats {
  const base = createDefaultSukoStats();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SukoStats>;
    return {
      ...base,
      ...parsed,
      byDifficulty: {
        ...base.byDifficulty,
        ...(parsed.byDifficulty ?? {}),
      },
      bestTimeByDifficulty: { ...(parsed.bestTimeByDifficulty ?? {}) },
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements
        : [],
      dailyRecords: Array.isArray(parsed.dailyRecords) ? parsed.dailyRecords : [],
    };
  } catch {
    return base;
  }
}

export function saveSukoStats(stats: SukoStats): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

function getPreviousDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function recordDailyCompletion(
  stats: SukoStats,
  record: SukoDailyRecord
): { stats: SukoStats; replaced: boolean } {
  const alreadyCompleted = stats.dailyRecords.some(
    (r) => r.date === record.date && r.difficulty === record.difficulty
  );

  let nextStreak = stats.currentDailyStreak;
  let lastDailyDate = stats.lastDailyDate;
  if (stats.lastDailyDate !== record.date) {
    if (stats.lastDailyDate === getPreviousDateString(record.date)) {
      nextStreak = stats.currentDailyStreak + 1;
    } else {
      nextStreak = 1;
    }
    lastDailyDate = record.date;
  }

  const nextRecords = alreadyCompleted
    ? stats.dailyRecords
    : [record, ...stats.dailyRecords].slice(0, 60);

  return {
    replaced: !alreadyCompleted,
    stats: {
      ...stats,
      currentDailyStreak: nextStreak,
      longestDailyStreak: Math.max(stats.longestDailyStreak, nextStreak),
      lastDailyDate,
      dailyRecords: nextRecords,
    },
  };
}

export function isDailyCompleted(
  stats: SukoStats,
  dateStr: string,
  difficulty: SukoDifficulty
): SukoDailyRecord | undefined {
  return stats.dailyRecords.find((r) => r.date === dateStr && r.difficulty === difficulty);
}
