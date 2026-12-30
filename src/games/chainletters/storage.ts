import {
  LANGUAGE_ORDER,
  type AutoHintMode,
  type BookwormDifficulty,
  type BookwormHighScore,
  type BookwormLanguage,
  type BookwormLocalStats,
  type BookwormMode,
  type BookwormSavedRun,
  type BookwormSettings,
  type DailyLeaderboardEntry,
} from './types';

const SAVE_VERSION = 2;
const SETTINGS_KEY = 'tablehouse_bookworm_settings_v2';
const SCORES_KEY = 'tablehouse_bookworm_scores_v2';
const STATS_KEY = 'tablehouse_bookworm_stats_v2';
const SAVE_KEY = 'tablehouse_bookworm_save_v2';
const DAILY_KEY = 'tablehouse_bookworm_daily_v1';

const VALID_MODES: BookwormMode[] = ['RELAXED', 'CLASSIC', 'TIME_ATTACK', 'SURVIVAL', 'DAILY'];
const VALID_DIFFS: BookwormDifficulty[] = ['BEGINNER', 'EASY', 'NORMAL', 'HARD', 'EXPERT'];
const VALID_AUTO_HINTS: AutoHintMode[] = ['OFF', 'SUBTLE', 'NORMAL', 'FULL'];

export const DEFAULT_SETTINGS: BookwormSettings = {
  language: 'en',
  autoHintMode: 'FULL',
  masterVolume: 0.7,
  musicVolume: 0.25,
  sfxVolume: 0.75,
  muted: false,
  reducedMotion: false,
};

export const DEFAULT_STATS: BookwormLocalStats = {
  gamesPlayed: 0,
  totalWordsFormed: 0,
  totalLettersUsed: 0,
  longestWord: '',
  highestWordScore: 0,
  highestTotalScore: 0,
  highestCombo: 0,
  bonusWordsFound: 0,
  totalBurningRemoved: 0,
  totalSpecialTilesUsed: 0,
  totalDiamondTilesUsed: 0,
  dailyChallengesCompleted: 0,
  dailyStreak: 0,
  lastDailyDate: '',
  achievements: [],
};

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function loadBookwormSettings(): BookwormSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<BookwormSettings>;
    return {
      language: LANGUAGE_ORDER.includes(p.language as BookwormLanguage)
        ? (p.language as BookwormLanguage)
        : 'en',
      autoHintMode: VALID_AUTO_HINTS.includes(p.autoHintMode as AutoHintMode)
        ? (p.autoHintMode as AutoHintMode)
        : 'FULL',
      masterVolume: clampNum(p.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      musicVolume: clampNum(p.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampNum(p.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      muted: typeof p.muted === 'boolean' ? p.muted : DEFAULT_SETTINGS.muted,
      reducedMotion:
        typeof p.reducedMotion === 'boolean' ? p.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveBookwormSettings(settings: BookwormSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function emptyScoreBuckets(): Record<BookwormMode, BookwormHighScore[]> {
  return { RELAXED: [], CLASSIC: [], TIME_ATTACK: [], SURVIVAL: [], DAILY: [] };
}

export function loadBookwormHighScores(): Record<BookwormMode, BookwormHighScore[]> {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return emptyScoreBuckets();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result = emptyScoreBuckets();

    for (const mode of VALID_MODES) {
      const list = Array.isArray(parsed[mode]) ? (parsed[mode] as unknown[]) : [];
      result[mode] = list
        .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
        .map((it, idx) => ({
          id: typeof it.id === 'string' ? it.id : `${mode}-${idx}`,
          playerName: typeof it.playerName === 'string' ? it.playerName.slice(0, 40) : 'Player',
          score: Math.max(0, Math.floor(clampNum(it.score, 0, 10000000, 0))),
          levelReached: Math.max(1, Math.floor(clampNum(it.levelReached, 1, 999, 1))),
          wordsFormed: Math.max(0, Math.floor(clampNum(it.wordsFormed, 0, 1e6, 0))),
          longestWord: typeof it.longestWord === 'string' ? it.longestWord.slice(0, 20) : '',
          maxCombo: Math.max(0, Math.floor(clampNum(it.maxCombo, 0, 999, 0))),
          mode,
          difficulty: VALID_DIFFS.includes(it.difficulty as BookwormDifficulty)
            ? (it.difficulty as BookwormDifficulty)
            : 'NORMAL',
          language: LANGUAGE_ORDER.includes(it.language as BookwormLanguage)
            ? (it.language as BookwormLanguage)
            : 'en',
          date: typeof it.date === 'string' ? it.date : new Date().toISOString(),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
    }
    return result;
  } catch {
    return emptyScoreBuckets();
  }
}

export function saveBookwormHighScore(entry: {
  playerName: string;
  score: number;
  levelReached: number;
  wordsFormed: number;
  longestWord: string;
  maxCombo: number;
  mode: BookwormMode;
  difficulty: BookwormDifficulty;
  language: BookwormLanguage;
}): Record<BookwormMode, BookwormHighScore[]> {
  const buckets = loadBookwormHighScores();
  if (entry.score > 0) {
    buckets[entry.mode].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerName: entry.playerName.slice(0, 40) || 'Player',
      score: Math.floor(entry.score),
      levelReached: Math.max(1, Math.floor(entry.levelReached)),
      wordsFormed: Math.max(0, Math.floor(entry.wordsFormed)),
      longestWord: entry.longestWord.slice(0, 20),
      maxCombo: Math.max(0, Math.floor(entry.maxCombo)),
      mode: entry.mode,
      difficulty: entry.difficulty,
      language: entry.language,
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

export function loadBookwormStats(): BookwormLocalStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const p = JSON.parse(raw) as Partial<BookwormLocalStats>;
    return {
      gamesPlayed: Math.floor(clampNum(p.gamesPlayed, 0, 1e8, 0)),
      totalWordsFormed: Math.floor(clampNum(p.totalWordsFormed, 0, 1e9, 0)),
      totalLettersUsed: Math.floor(clampNum(p.totalLettersUsed, 0, 1e9, 0)),
      longestWord: typeof p.longestWord === 'string' ? p.longestWord.slice(0, 20) : '',
      highestWordScore: Math.floor(clampNum(p.highestWordScore, 0, 1e8, 0)),
      highestTotalScore: Math.floor(clampNum(p.highestTotalScore, 0, 1e8, 0)),
      highestCombo: Math.floor(clampNum(p.highestCombo, 0, 999, 0)),
      bonusWordsFound: Math.floor(clampNum(p.bonusWordsFound, 0, 1e7, 0)),
      totalBurningRemoved: Math.floor(clampNum(p.totalBurningRemoved, 0, 1e8, 0)),
      totalSpecialTilesUsed: Math.floor(clampNum(p.totalSpecialTilesUsed, 0, 1e8, 0)),
      totalDiamondTilesUsed: Math.floor(clampNum(p.totalDiamondTilesUsed, 0, 1e8, 0)),
      dailyChallengesCompleted: Math.floor(clampNum(p.dailyChallengesCompleted, 0, 1e6, 0)),
      dailyStreak: Math.floor(clampNum(p.dailyStreak, 0, 1e5, 0)),
      lastDailyDate: typeof p.lastDailyDate === 'string' ? p.lastDailyDate.slice(0, 12) : '',
      achievements: Array.isArray(p.achievements)
        ? p.achievements.filter((a): a is string => typeof a === 'string').slice(0, 32)
        : [],
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveBookwormStats(stats: BookwormLocalStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

export function computeNewAchievements(
  stats: BookwormLocalStats,
  extras?: { completedDailyNoHints?: boolean },
): string[] {
  const unlocked = new Set(stats.achievements);
  const newly: string[] = [];
  const check = (id: string, cond: boolean) => {
    if (cond && !unlocked.has(id)) {
      unlocked.add(id);
      newly.push(id);
    }
  };

  check('first_word', stats.totalWordsFormed >= 1);
  check('word_collector', stats.totalWordsFormed >= 100);
  check('vocab_master', stats.totalWordsFormed >= 1000);
  check('long_word', stats.longestWord.length >= 8);
  check('combo_streak', stats.highestCombo >= 5);
  check('bonus_hunter', stats.bonusWordsFound >= 10);
  check('firefighter', stats.totalBurningRemoved >= 100);
  check('diamond_hunter', stats.totalDiamondTilesUsed >= 25);
  check('perfect_game', Boolean(extras?.completedDailyNoHints));
  check('daily_reader', stats.dailyChallengesCompleted >= 7);

  if (newly.length > 0) {
    stats.achievements = Array.from(unlocked);
  }
  return newly;
}

export function saveBookwormRun(run: BookwormSavedRun): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({ ...run, version: SAVE_VERSION }));
  } catch {
    // Ignore storage errors
  }
}

export function loadBookwormSavedRun(): BookwormSavedRun | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<BookwormSavedRun>;
    if (p.version !== SAVE_VERSION) return null;
    if (!VALID_MODES.includes(p.mode as BookwormMode)) return null;
    if (!VALID_DIFFS.includes(p.difficulty as BookwormDifficulty)) return null;
    if (!LANGUAGE_ORDER.includes(p.language as BookwormLanguage)) return null;
    if (!Array.isArray(p.board) || p.board.length !== 7) return null;
    if (p.board.some((r) => !Array.isArray(r) || r.length !== 7)) return null;
    return p as BookwormSavedRun;
  } catch {
    return null;
  }
}

export function clearBookwormSavedRun(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadDailyLeaderboard(): DailyLeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(DAILY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.slice(0, 14) as DailyLeaderboardEntry[];
  } catch {
    return [];
  }
}

export function saveDailyLeaderboardEntry(entry: DailyLeaderboardEntry): DailyLeaderboardEntry[] {
  const list = loadDailyLeaderboard().filter(
    (e) => !(e.date === entry.date && e.language === entry.language),
  );
  list.unshift(entry);
  const trimmed = list.slice(0, 14);
  try {
    window.localStorage.setItem(DAILY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
  return trimmed;
}
