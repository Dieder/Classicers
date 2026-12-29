export const GRID_ROWS = 7;
export const GRID_COLS = 7;
export const MAX_TILE_MULTIPLIER = 10;
export const TIME_ATTACK_START_SECONDS = 180;
export const TIME_ATTACK_MAX_SECONDS = 180;
export const SURVIVAL_START_SECONDS = 90;
export const COMBO_WINDOW_SECONDS = 8;
export const BONUS_WORD_POINTS = 500;
export const BONUS_WORD_TIME_SECONDS = 10;
export const BURNING_EXTINGUISH_POINTS = 100;
export const BURNING_EXTINGUISH_TIME_SECONDS = 3;

export type BookwormLanguage = 'en' | 'fr' | 'nl' | 'de' | 'es';

export type BookwormTileType =
  | 'NORMAL'
  | 'GREEN'
  | 'GOLD'
  | 'SAPPHIRE'
  | 'DIAMOND'
  | 'BURNING';

export type BurningKind = 'RED' | 'ORANGE' | 'PURPLE';

export type BookwormMode = 'RELAXED' | 'CLASSIC' | 'TIME_ATTACK' | 'SURVIVAL' | 'DAILY';
export type BookwormDifficulty = 'BEGINNER' | 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';
export type AutoHintMode = 'OFF' | 'SUBTLE' | 'NORMAL' | 'FULL';

export type PowerUpType =
  | 'FREEZE_TIME'
  | 'WORD_FINDER'
  | 'FIRE_EXTINGUISHER'
  | 'DOUBLE_SCORE'
  | 'SHUFFLE';

export const POWERUP_META: Record<
  PowerUpType,
  { id: PowerUpType; label: string; shortLabel: string; description: string; color: string }
> = {
  FREEZE_TIME: {
    id: 'FREEZE_TIME',
    label: 'Freeze Time',
    shortLabel: 'FRZ',
    description: 'Pauses the clock for 8 seconds',
    color: '#38BDF8',
  },
  WORD_FINDER: {
    id: 'WORD_FINDER',
    label: 'Word Finder',
    shortLabel: 'FND',
    description: 'Highlights a 6+ letter word',
    color: '#A78BFA',
  },
  FIRE_EXTINGUISHER: {
    id: 'FIRE_EXTINGUISHER',
    label: 'Extinguish',
    shortLabel: 'EXT',
    description: 'Removes 1 burning tile immediately',
    color: '#34D399',
  },
  DOUBLE_SCORE: {
    id: 'DOUBLE_SCORE',
    label: 'Double Score',
    shortLabel: '2×',
    description: 'Doubles all word scores for 15s',
    color: '#FBBF24',
  },
  SHUFFLE: {
    id: 'SHUFFLE',
    label: 'Free Shuffle',
    shortLabel: 'SHF',
    description: 'Shuffles letters with no penalty',
    color: '#FB923C',
  },
};

export const POWERUP_ORDER: PowerUpType[] = [
  'FREEZE_TIME',
  'WORD_FINDER',
  'FIRE_EXTINGUISHER',
  'DOUBLE_SCORE',
  'SHUFFLE',
];

export const AUTO_HINT_META: Record<AutoHintMode, { label: string; description: string }> = {
  OFF: { label: 'Off', description: 'No automatic hints' },
  SUBTLE: { label: 'Subtle', description: 'First letter only' },
  NORMAL: { label: 'Normal', description: 'Progressive hints (up to length)' },
  FULL: { label: 'Full', description: 'Eventually highlights full word' },
};

export type BookwormGameState =
  | 'MAIN_MENU'
  | 'MODE_SELECTION'
  | 'DIFFICULTY_SELECTION'
  | 'GENERATING'
  | 'READY'
  | 'PLAYING'
  | 'WORD_SELECTED'
  | 'VALIDATING'
  | 'ANIMATING'
  | 'PAUSED'
  | 'LEVEL_UP'
  | 'COMPLETED'
  | 'GAME_OVER';

export interface LanguageConfig {
  code: BookwormLanguage;
  label: string;
  nativeLabel: string;
  sourceLabel: string;
  weights: Record<string, number>;
  values: Record<string, number>;
}

const BASE_VALUES: Record<string, number> = {
  A: 1, E: 1, I: 1, O: 1, N: 1, R: 1, S: 1, T: 1,
  D: 2, G: 2, L: 2, U: 2,
  B: 3, C: 3, F: 3, H: 3, M: 3, P: 3,
  V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  Q: 10, Z: 10,
};

export const LANGUAGE_ORDER: BookwormLanguage[] = ['en', 'fr', 'nl', 'de', 'es'];

export const LANGUAGE_CONFIGS: Record<BookwormLanguage, LanguageConfig> = {
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    sourceLabel: 'LibreOffice en (en_US / en_GB)',
    weights: {
      E: 12, A: 9, I: 9, O: 8, N: 7, R: 6, T: 6, S: 6, L: 4, U: 4,
      D: 4, G: 3, B: 2, C: 2, M: 2, P: 2, F: 2, H: 2, V: 2, W: 2,
      Y: 2, K: 1, J: 1, X: 1, Q: 1, Z: 1,
    },
    values: BASE_VALUES,
  },
  fr: {
    code: 'fr',
    label: 'French',
    nativeLabel: 'Français',
    sourceLabel: 'LibreOffice fr_FR',
    weights: {
      E: 15, A: 9, I: 8, S: 8, N: 7, R: 7, T: 7, O: 6, L: 6, U: 6,
      D: 4, C: 3, M: 3, P: 3, G: 2, B: 2, V: 2, H: 2, F: 2, Q: 1,
      J: 1, X: 1, Y: 1, Z: 1, K: 0.4, W: 0.4,
    },
    values: { ...BASE_VALUES, Q: 8, W: 10, K: 10 },
  },
  nl: {
    code: 'nl',
    label: 'Dutch',
    nativeLabel: 'Nederlands',
    sourceLabel: 'LibreOffice nl_NL',
    weights: {
      E: 18, N: 10, A: 7, T: 7, I: 6, O: 6, R: 6, D: 6, S: 5, L: 4,
      G: 4, V: 3, H: 3, K: 3, M: 3, U: 3, B: 2, P: 2, W: 2, Z: 2,
      C: 2, J: 2, F: 2, Y: 1, X: 0.5, Q: 0.3,
    },
    values: { ...BASE_VALUES, K: 3, Z: 4, J: 4, W: 5, Q: 10, X: 8 },
  },
  de: {
    code: 'de',
    label: 'German',
    nativeLabel: 'Deutsch',
    sourceLabel: 'LibreOffice de (de_DE)',
    weights: {
      E: 16, N: 10, I: 8, S: 7, R: 7, A: 6, T: 6, D: 5, H: 5, U: 4,
      L: 4, C: 3, G: 3, M: 3, O: 3, B: 2, W: 2, F: 2, K: 2, Z: 2,
      P: 2, V: 1, J: 1, Y: 0.4, X: 0.4, Q: 0.3,
    },
    values: { ...BASE_VALUES, Z: 3, W: 3, K: 4, J: 6, Q: 10, X: 8, Y: 10 },
  },
  es: {
    code: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    sourceLabel: 'LibreOffice es (es_ES)',
    weights: {
      E: 14, A: 12, O: 9, S: 8, R: 7, N: 7, I: 6, D: 5, L: 5, C: 5,
      T: 5, U: 4, M: 3, P: 3, B: 2, G: 2, V: 2, Y: 1, Q: 1, H: 1,
      F: 1, Z: 1, J: 1, X: 0.4, K: 0.3, W: 0.3,
    },
    values: { ...BASE_VALUES, Q: 5, Z: 10, J: 8, K: 8, W: 8, X: 8 },
  },
};

export interface TileData {
  id: string;
  letter: string;
  row: number;
  column: number;
  type: BookwormTileType;
  baseValue: number;
  multiplier: number;
  selected: boolean;
  burning: boolean;
  burningKind?: BurningKind;
  dangerLevel: number; // 0..3
  remainingTurns: number;
  isNew?: boolean;
  fallDistance?: number;
}

export const BURNING_KIND_META: Record<
  BurningKind,
  { label: string; bg: string; border: string; text: string; tip: string }
> = {
  RED: {
    label: 'Red',
    bg: '#EF4444',
    border: '#991B1B',
    text: '#FEF2F2',
    tip: 'Drops every turn',
  },
  ORANGE: {
    label: 'Orange',
    bg: '#F97316',
    border: '#9A3412',
    text: '#FFF7ED',
    tip: 'Drops every 10s',
  },
  PURPLE: {
    label: 'Purple',
    bg: '#A855F7',
    border: '#6B21A8',
    text: '#FAF5FF',
    tip: 'Accelerates other fires',
  },
};

export const TILE_TYPE_META: Record<
  BookwormTileType,
  {
    label: string;
    multiplier: number;
    bg: string;
    border: string;
    text: string;
  }
> = {
  NORMAL: {
    label: 'Normal',
    multiplier: 1,
    bg: '#E8D5B5',
    border: '#B89B72',
    text: '#2B2118',
  },
  GREEN: {
    label: 'Green',
    multiplier: 1.5,
    bg: '#86EFAC',
    border: '#16A34A',
    text: '#14532D',
  },
  GOLD: {
    label: 'Gold',
    multiplier: 2,
    bg: '#FACC15',
    border: '#CA8A04',
    text: '#422006',
  },
  SAPPHIRE: {
    label: 'Sapphire',
    multiplier: 3,
    bg: '#60A5FA',
    border: '#1D4ED8',
    text: '#172554',
  },
  DIAMOND: {
    label: 'Diamond',
    multiplier: 5,
    bg: '#67E8F9',
    border: '#0891B2',
    text: '#083344',
  },
  BURNING: {
    label: 'Burning',
    multiplier: 1,
    bg: '#EF4444',
    border: '#991B1B',
    text: '#FEF2F2',
  },
};

export interface DifficultyConfig {
  id: BookwormDifficulty;
  label: string;
  burningSpawnProbability: number;
  burningAdvanceInterval: number;
  burningGraceTurns: number;
  hintLimit: number;
  minimumWordLength: number;
  scramblePenalty: number;
  greenBonusChance: number;
  summary: string;
}

export const DIFFICULTY_ORDER: BookwormDifficulty[] = [
  'BEGINNER',
  'EASY',
  'NORMAL',
  'HARD',
  'EXPERT',
];

export const DIFFICULTY_CONFIGS: Record<BookwormDifficulty, DifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    burningSpawnProbability: 0.04,
    burningAdvanceInterval: 15,
    burningGraceTurns: 4,
    hintLimit: Infinity,
    minimumWordLength: 3,
    scramblePenalty: 0,
    greenBonusChance: 0.22,
    summary: 'Very low fire · Unlimited hints · 3+ letters · Free scramble',
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    burningSpawnProbability: 0.08,
    burningAdvanceInterval: 12,
    burningGraceTurns: 3,
    hintLimit: 10,
    minimumWordLength: 3,
    scramblePenalty: 100,
    greenBonusChance: 0.18,
    summary: 'Low fire · 10 hints · 3+ letters · -100 scramble',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    burningSpawnProbability: 0.12,
    burningAdvanceInterval: 10,
    burningGraceTurns: 3,
    hintLimit: 5,
    minimumWordLength: 3,
    scramblePenalty: 250,
    greenBonusChance: 0.15,
    summary: 'Standard fire · 5 hints · 3+ letters · -250 scramble',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    burningSpawnProbability: 0.18,
    burningAdvanceInterval: 7,
    burningGraceTurns: 2,
    hintLimit: 3,
    minimumWordLength: 4,
    scramblePenalty: 500,
    greenBonusChance: 0.12,
    summary: 'High fire · 3 hints · 4+ letters · -500 scramble',
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    burningSpawnProbability: 0.25,
    burningAdvanceInterval: 5,
    burningGraceTurns: 2,
    hintLimit: 1,
    minimumWordLength: 4,
    scramblePenalty: 1000,
    greenBonusChance: 0.1,
    summary: 'Very high fire · 1 hint · 4+ letters · -1,000 scramble',
  },
};

export const MODE_ORDER: BookwormMode[] = [
  'TIME_ATTACK',
  'SURVIVAL',
  'CLASSIC',
  'RELAXED',
  'DAILY',
];

export const MODE_META: Record<
  BookwormMode,
  {
    id: BookwormMode;
    label: string;
    badge: string;
    autoHintBaseSec: number;
    description: string;
  }
> = {
  TIME_ATTACK: {
    id: 'TIME_ATTACK',
    label: 'Time Attack',
    badge: '3 min · Recommended',
    autoHintBaseSec: 7,
    description:
      'Race a 180s clock! Longer words reward +1s to +12s, combos multiply up to 3×, the long bonus word pays 2× points & +10s, and auto-hints trigger after 7s.',
  },
  SURVIVAL: {
    id: 'SURVIVAL',
    label: 'Survival',
    badge: 'Continuous Pressure',
    autoHintBaseSec: 10,
    description:
      'Nonstop clock tension with Red, Orange, and Purple burning letters. Extinguish fire for +100 pts & +3s and last as long as you can.',
  },
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    badge: 'Turn-Based',
    autoHintBaseSec: 15,
    description:
      'No countdown clock—think strategically while burning tiles descend after each word. Auto-hints appear after 15s.',
  },
  RELAXED: {
    id: 'RELAXED',
    label: 'Relaxed',
    badge: 'Dynamic · Cozy',
    autoHintBaseSec: 10,
    description:
      'No fire, no clock, unlimited hints, free scrambles, and gentle dynamic difficulty that adapts to your pace.',
  },
  DAILY: {
    id: 'DAILY',
    label: 'Daily Challenge',
    badge: 'Seeded Puzzle',
    autoHintBaseSec: 15,
    description:
      'Deterministic daily board with fixed objectives, replacement sequence, and streak tracking across all 5 languages.',
  },
};

export interface WordMatch {
  word: string;
  path: Array<{ row: number; col: number }>;
  estimatedScore: number;
  burningCount: number;
  specialCount: number;
}

export type HintLevel = 1 | 2 | 3 | 4;

export interface HintResult {
  level: HintLevel;
  word: string;
  message: string;
  highlightedCoords: Array<{ row: number; col: number }>;
  isAuto?: boolean;
}

export interface DailyObjective {
  id: string;
  label: string;
  target: number;
  progress: number;
  completed: boolean;
  kind: 'words' | 'score' | 'longWords' | 'burning' | 'rareLetter';
}

export interface BookwormSettings {
  language: BookwormLanguage;
  autoHintMode: AutoHintMode;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  reducedMotion: boolean;
}

export interface BookwormHighScore {
  id: string;
  playerName: string;
  score: number;
  levelReached: number;
  wordsFormed: number;
  longestWord: string;
  maxCombo: number;
  mode: BookwormMode;
  difficulty: BookwormDifficulty;
  language: BookwormLanguage;
  date: string;
}

export interface BookwormLocalStats {
  gamesPlayed: number;
  totalWordsFormed: number;
  totalLettersUsed: number;
  longestWord: string;
  highestWordScore: number;
  highestTotalScore: number;
  highestCombo: number;
  bonusWordsFound: number;
  totalBurningRemoved: number;
  totalSpecialTilesUsed: number;
  totalDiamondTilesUsed: number;
  dailyChallengesCompleted: number;
  dailyStreak: number;
  lastDailyDate: string;
  achievements: string[];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_word', title: 'First Word', description: 'Submit your first valid word.' },
  { id: 'word_collector', title: 'Word Collector', description: 'Form 100 valid words.' },
  { id: 'vocab_master', title: 'Vocabulary Master', description: 'Form 1,000 valid words.' },
  { id: 'long_word', title: 'Long Word', description: 'Form an 8-letter or longer word.' },
  { id: 'combo_streak', title: 'Word Frenzy', description: 'Reach a 5-word combo (3×).' },
  { id: 'bonus_hunter', title: 'Bonus Hunter', description: 'Find 10 active bonus words.' },
  { id: 'firefighter', title: 'Firefighter', description: 'Remove 100 burning tiles.' },
  { id: 'diamond_hunter', title: 'Diamond Hunter', description: 'Use 25 diamond tiles.' },
  {
    id: 'perfect_game',
    title: 'Perfect Game',
    description: 'Complete a daily challenge without hints.',
  },
  { id: 'daily_reader', title: 'Daily Reader', description: 'Complete 7 daily challenges.' },
];

export interface BookwormSavedRun {
  version: number;
  mode: BookwormMode;
  difficulty: BookwormDifficulty;
  language: BookwormLanguage;
  board: TileData[][];
  score: number;
  level: number;
  wordsFormed: number;
  longestWord: string;
  highestWordScore: number;
  burningTilesRemoved: number;
  hintsUsed: number;
  scramblesUsed: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  bonusWord: string;
  powerUps: Record<PowerUpType, number>;
  rngState: number;
  dailyDate: string;
  dailyObjectives: DailyObjective[];
  longWordsCount: number;
  rareLetterUsed: boolean;
  savedAt: string;
}

export interface DailyLeaderboardEntry {
  date: string;
  score: number;
  timeSeconds: number;
  longestWord: string;
  hintsUsed: number;
  scramblesUsed: number;
  language: BookwormLanguage;
}

export interface BookwormSummary {
  mode: BookwormMode;
  difficulty: BookwormDifficulty;
  language: BookwormLanguage;
  score: number;
  levelReached: number;
  wordsFormed: number;
  longestWord: string;
  highestWordScore: number;
  maxCombo: number;
  bonusWordsFound: number;
  burningTilesRemoved: number;
  hintsUsed: number;
  scramblesUsed: number;
  elapsedSeconds: number;
  completedDaily?: boolean;
  endReason?: 'time' | 'burning' | 'daily';
  isNewHighScore: boolean;
}
