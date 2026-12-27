export const GENERATOR_VERSION = 1;
export const STORAGE_SCHEMA_VERSION = 1;

export type SukoDifficulty = 'BEGINNER' | 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export type SukoGameMode = 'CASUAL' | 'CHALLENGE' | 'DAILY';
export type SukoValidationMode = 'RELAXED' | 'STANDARD' | 'STRICT';
export type SukoTheme = 'LIGHT' | 'DARK';

export type SukoCirclePos = 'TOP_LEFT' | 'TOP_RIGHT' | 'BOTTOM_LEFT' | 'BOTTOM_RIGHT';

export type SukoHintLevel = 1 | 2 | 3 | 4;
export type SukoHintType =
  | 'HIGHLIGHT'
  | 'LOGICAL_EXPLANATION'
  | 'CANDIDATE_REDUCTION'
  | 'REVEAL_NUMBER'
  | 'CONTRADICTION';

export type SukoStateName =
  | 'MAIN_MENU'
  | 'DIFFICULTY_SELECTION'
  | 'GENERATING'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'HINT_ACTIVE'
  | 'COMPLETED'
  | 'ERROR';

export interface SukoDifficultyConfig {
  id: SukoDifficulty;
  label: string;
  tagline: string;
  startingNumbers: number;
  hintLimit: number; // Infinity for unlimited
  defaultMistakeLimit: number; // Infinity for unlimited
  baseScore: number;
  targetSeconds: number;
  defaultValidation: SukoValidationMode;
  minComplexityScore: number;
  maxComplexityScore: number;
}

export const DIFFICULTY_ORDER: SukoDifficulty[] = [
  'BEGINNER',
  'EASY',
  'MEDIUM',
  'HARD',
  'EXPERT',
];

export const DIFFICULTY_CONFIG: Record<SukoDifficulty, SukoDifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    tagline: '4 givens · Learn the rules',
    startingNumbers: 4,
    hintLimit: Infinity,
    defaultMistakeLimit: Infinity,
    baseScore: 100,
    targetSeconds: 10 * 60,
    defaultValidation: 'STANDARD',
    minComplexityScore: 0,
    maxComplexityScore: 22,
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    tagline: '3 givens · Relaxed logic',
    startingNumbers: 3,
    hintLimit: Infinity,
    defaultMistakeLimit: Infinity,
    baseScore: 250,
    targetSeconds: 8 * 60,
    defaultValidation: 'STANDARD',
    minComplexityScore: 8,
    maxComplexityScore: 34,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium',
    tagline: '2 givens · Balanced deductions',
    startingNumbers: 2,
    hintLimit: 5,
    defaultMistakeLimit: Infinity,
    baseScore: 500,
    targetSeconds: 6 * 60,
    defaultValidation: 'STANDARD',
    minComplexityScore: 18,
    maxComplexityScore: 56,
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    tagline: '1 given · Layered elimination',
    startingNumbers: 1,
    hintLimit: 3,
    defaultMistakeLimit: 5,
    baseScore: 1000,
    targetSeconds: 10 * 60,
    defaultValidation: 'STRICT',
    minComplexityScore: 30,
    maxComplexityScore: 85,
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    tagline: '0 givens · Pure constraint logic',
    startingNumbers: 0,
    hintLimit: 1,
    defaultMistakeLimit: 3,
    baseScore: 2000,
    targetSeconds: 15 * 60,
    defaultValidation: 'RELAXED',
    minComplexityScore: 40,
    maxComplexityScore: 200,
  },
};

export const HINT_PENALTIES: Record<SukoHintLevel, number> = {
  1: 0,
  2: 25,
  3: 50,
  4: 100,
};

export const MISTAKE_PENALTY = 35;

export interface CircleDefinition {
  id: SukoCirclePos;
  label: string;
  short: string;
  cells: [number, number, number, number];
}

export const CIRCLE_DEFINITIONS: CircleDefinition[] = [
  { id: 'TOP_LEFT', label: 'Top-Left Circle', short: 'TL', cells: [0, 1, 3, 4] },
  { id: 'TOP_RIGHT', label: 'Top-Right Circle', short: 'TR', cells: [1, 2, 4, 5] },
  { id: 'BOTTOM_LEFT', label: 'Bottom-Left Circle', short: 'BL', cells: [3, 4, 6, 7] },
  { id: 'BOTTOM_RIGHT', label: 'Bottom-Right Circle', short: 'BR', cells: [4, 5, 7, 8] },
];

export interface RegionMeta {
  id: 0 | 1 | 2;
  name: string;
  symbol: string;
  lightBg: string;
  lightBorder: string;
  lightText: string;
  darkBg: string;
  darkBorder: string;
  darkText: string;
  hcLightBg: string;
  hcDarkBg: string;
  swatch: string;
}

export const REGION_META: RegionMeta[] = [
  {
    id: 0,
    name: 'Blue',
    symbol: '▲',
    lightBg: '#BFDBFE',
    lightBorder: '#3B82F6',
    lightText: '#1E3A8A',
    darkBg: '#1B3554',
    darkBorder: '#60A5FA',
    darkText: '#DBEAFE',
    hcLightBg: '#93C5FD',
    hcDarkBg: '#1D4ED8',
    swatch: '#3B82F6',
  },
  {
    id: 1,
    name: 'Green',
    symbol: '●',
    lightBg: '#BBF7D0',
    lightBorder: '#16A34A',
    lightText: '#14532D',
    darkBg: '#153F2B',
    darkBorder: '#4ADE80',
    darkText: '#DCFCE7',
    hcLightBg: '#86EFAC',
    hcDarkBg: '#15803D',
    swatch: '#16A34A',
  },
  {
    id: 2,
    name: 'Orange',
    symbol: '■',
    lightBg: '#FED7AA',
    lightBorder: '#EA580C',
    lightText: '#7C2D12',
    darkBg: '#4E2A14',
    darkBorder: '#FB923C',
    darkText: '#FFEDD5',
    hcLightBg: '#FDBA74',
    hcDarkBg: '#C2410C',
    swatch: '#EA580C',
  },
];

export interface SukoRegion {
  id: 0 | 1 | 2;
  name: string;
  symbol: string;
  color: string;
  target: number;
  cells: number[];
}

export interface SukoCircleSum {
  position: SukoCirclePos;
  target: number;
}

export interface SukoComplexityReport {
  score: number;
  steps: number;
  hardestTechnique:
    | 'SINGLE_DIGIT'
    | 'SINGLE_IN_SUM'
    | 'UNIQUE_COMBINATION'
    | 'CONSTRAINT_DIFF'
    | 'CANDIDATE_ELIMINATION'
    | 'PAIRING';
  directDeductions: number;
  eliminations: number;
  estimatedDifficulty: SukoDifficulty;
}

export interface SukoPuzzle {
  id: string;
  difficulty: SukoDifficulty;
  size: 3;
  seed: number;
  generatorVersion: number;
  dailyDate?: string;
  givens: Array<number | null>; // length 9
  solution: number[]; // length 9, permutation of 1..9
  regionMap: Array<0 | 1 | 2>; // length 9
  circleSums: SukoCircleSum[];
  regions: SukoRegion[];
  complexity: SukoComplexityReport;
}

export interface SukoHint {
  id: string;
  type: SukoHintType;
  level: SukoHintLevel;
  targetCells: number[];
  relatedConstraints: string[];
  candidates?: number[];
  revealCell?: number;
  revealValue?: number;
  message: string;
  scorePenalty: number;
}

export interface SukoHistorySnapshot {
  entries: Array<number | null>;
  notes: number[][];
}

export interface SukoSettings {
  theme: SukoTheme;
  timerEnabled: boolean;
  validationMode: SukoValidationMode;
  autoRemoveNotes: boolean;
  hintAssistance: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  largeText: boolean;
  showRegionSymbols: boolean;
}

export interface SukoSession {
  schemaVersion: number;
  puzzle: SukoPuzzle;
  mode: SukoGameMode;
  status: SukoStateName;
  entries: Array<number | null>;
  notes: number[][]; // 9 arrays of digits 1..9
  hintRevealedCells: number[];
  elapsedSeconds: number;
  hintsUsed: number;
  hintsRemaining: number; // -1 represents unlimited
  hintPenaltyTotal: number;
  mistakes: number;
  mistakeLimit: number; // -1 represents unlimited
  selectedCell: number | null;
  notesEnabled: boolean;
  undoStack: SukoHistorySnapshot[];
  redoStack: SukoHistorySnapshot[];
  activeHintLevel: SukoHintLevel | 0;
  activeHintTargetKey: string;
  completedAt?: string;
  finalScoreBreakdown?: SukoScoreBreakdown;
}

export interface SukoScoreBreakdown {
  baseScore: number;
  timeBonus: number;
  noHintBonus: number;
  perfectBonus: number;
  hintPenalties: number;
  mistakePenalties: number;
  finalScore: number;
}

export interface SukoDailyRecord {
  date: string; // YYYY-MM-DD
  difficulty: SukoDifficulty;
  score: number;
  elapsedSeconds: number;
  hintsUsed: number;
  mistakes: number;
  completedAt: string;
}

export interface SukoStats {
  totalCompleted: number;
  byDifficulty: Record<SukoDifficulty, number>;
  totalTimeSeconds: number;
  bestTimeSeconds: number | null;
  bestTimeByDifficulty: Partial<Record<SukoDifficulty, number>>;
  totalHintsUsed: number;
  totalMistakes: number;
  perfectCompletions: number;
  noHintCompletions: number;
  highestScore: number;
  currentDailyStreak: number;
  longestDailyStreak: number;
  lastDailyDate: string | null;
  unlockedAchievements: string[];
  dailyRecords: SukoDailyRecord[];
}

export interface SukoAchievementDef {
  id: string;
  title: string;
  description: string;
}

export const SUKO_ACHIEVEMENTS: SukoAchievementDef[] = [
  { id: 'first_steps', title: 'First Steps', description: 'Complete your first Suko puzzle' },
  { id: 'getting_started', title: 'Getting Started', description: 'Complete 10 puzzles' },
  { id: 'puzzle_master', title: 'Puzzle Master', description: 'Complete 100 puzzles' },
  { id: 'no_help', title: 'No Help Needed', description: 'Solve a puzzle without hints' },
  { id: 'perfect_logic', title: 'Perfect Logic', description: 'Solve a puzzle without mistakes' },
  { id: 'expert_solver', title: 'Expert Solver', description: 'Complete an Expert puzzle' },
  {
    id: 'daily_dedication',
    title: 'Daily Dedication',
    description: 'Complete 7 daily challenges in a row',
  },
  {
    id: 'speed_solver',
    title: 'Speed Solver',
    description: 'Complete an Easy puzzle in under 2 minutes',
  },
];
