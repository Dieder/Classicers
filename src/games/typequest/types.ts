export type Language = 'nl' | 'en';

export type FingerId =
  | 'leftPinky'
  | 'leftRing'
  | 'leftMiddle'
  | 'leftIndex'
  | 'rightIndex'
  | 'rightMiddle'
  | 'rightRing'
  | 'rightPinky'
  | 'thumb';

export type KeyboardVisibility = 'full' | 'no-color' | 'hidden';

export type WorldId =
  | 'letterland'
  | 'woordenbos'
  | 'ruimtemissie'
  | 'pirateneiland'
  | 'racewereld'
  | 'drakenkasteel';

export type OptionalModeId =
  | 'glitchlab'
  | 'ritmerun'
  | 'schaduwmissie'
  | 'comboforge'
  | 'duodefense'
  | 'typedetective';

export type RouteMode = 'precision' | 'tempo';

export type GearQuality = 'ruig' | 'versterkt' | 'meesterwerk' | 'legendarisch';

export interface ForgedGear {
  id: string;
  name: LocalizedText;
  quality: GearQuality;
  accuracy: number;
  effectHex: string;
  createdAt: number;
}

export interface DailyBossState {
  dateKey: string;
  completed: boolean;
  bestAccuracy: number;
}

export interface WeeklyChallengeItem {
  id: string;
  target: string; // world or optional mode id
  label: LocalizedText;
  done: boolean;
}

export interface WeeklyExpeditionState {
  weekKey: string;
  items: WeeklyChallengeItem[];
  rewardClaimed: boolean;
}

export interface SecretRoomState {
  id: string;
  title: LocalizedText;
  cosmeticTitle: LocalizedText;
  cosmeticHex: string;
  unlocked: boolean;
  completed: boolean;
}

export type TypeQuestTab = 'path' | 'practice' | 'worlds' | 'coach';

export interface LocalizedText {
  nl: string;
  en: string;
}

export interface LessonConfig {
  id: number;
  unit: string;
  unitEn: string;
  title: LocalizedText;
  description: LocalizedText;
  newKeys: string[];
  focusKeys: string[];
  targetAccuracy: number; // default 95
  targetWpm: number;
  exercises: {
    nl: string[];
    en: string[];
  };
  unlocksWorld?: WorldId;
}

export interface WorldConfig {
  id: WorldId;
  order: number;
  title: LocalizedText;
  gameTitle: LocalizedText;
  skill: LocalizedText;
  description: LocalizedText;
  unlockLessonId: number;
  accentHex: string;
}

export interface OptionalModeConfig {
  id: OptionalModeId;
  afterLessonId: number;
  parentWorld?: WorldId;
  title: LocalizedText;
  subtitle: LocalizedText;
  goal: LocalizedText;
  description: LocalizedText;
  accentHex: string;
}

export interface KeyStats {
  hits: number;
  errors: number;
  totalTimeMs: number;
  confusedWith: Record<string, number>;
  lastPracticedAt: number;
}

export interface LessonProgress {
  completed: boolean;
  bestAccuracy: number;
  bestWpm: number;
  stars: number; // 0-3
  attempts: number;
}

export interface WorldProgress {
  unlocked: boolean;
  played: number;
  bestScore: number;
  completed: boolean;
}

export interface OptionalModeProgress {
  played: number;
  bestScore: number;
  bestAccuracy: number;
  completed: boolean;
}

export interface AchievementDef {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  rewardLabel: LocalizedText;
  xpBonus: number;
}

export interface DailyGoalState {
  dateKey: string; // YYYY-MM-DD
  lessonsCompleted: number;
  minigamesPlayed: number;
  bestAccuracyToday: number;
  claimedRewards: boolean;
}

export interface SessionRecord {
  timestamp: number;
  kind: 'lesson' | 'adaptive' | 'world' | 'bonus';
  label: string;
  accuracy: number;
  wpm: number;
  score?: number;
  passed?: boolean;
}

export interface TypeQuestSave {
  version: number;
  language: Language;
  keyboardVisibility: KeyboardVisibility;
  routeMode: RouteMode;
  muted: boolean;
  xp: number;
  streakDays: number;
  lastActiveDate: string;
  totalCharsTyped: number;
  totalErrors: number;
  bestWpm: number;
  maxCombo: number;
  lessons: Record<number, LessonProgress>;
  worlds: Record<WorldId, WorldProgress>;
  optionalModes: Record<OptionalModeId, OptionalModeProgress>;
  keyStats: Record<string, KeyStats>;
  achievements: string[];
  dailyGoal: DailyGoalState;
  dailyBoss: DailyBossState;
  weeklyExpedition: WeeklyExpeditionState;
  ghostRaces: Record<number, { wpm: number; accuracy: number; elapsedSec: number }>;
  forgedGear: ForgedGear[];
  precisionGatesCleared: string[];
  secretRooms: SecretRoomState[];
  activeCosmeticHex: string;
  activeTitle: LocalizedText | null;
  ghostTypistEarned: boolean;
  recentSessions: SessionRecord[];
  unlockedAllWorldsPreview: boolean;
}

export interface CoachAdvice {
  headline: string;
  detail: string;
  tone: 'nominal' | 'warning' | 'challenge' | 'celebrate';
  actionLabel: string;
  action:
    | { type: 'lesson'; lessonId: number }
    | { type: 'adaptive' }
    | { type: 'world'; worldId: WorldId }
    | { type: 'optional'; modeId: OptionalModeId }
    | { type: 'dailyBoss' };
}

export interface DrillResult {
  accuracy: number;
  wpm: number;
  rawWpm: number;
  correctChars: number;
  errorChars: number;
  maxCombo: number;
  elapsedSeconds: number;
  passed: boolean;
  starsEarned: number;
  xpEarned: number;
  newAchievements: AchievementDef[];
}
