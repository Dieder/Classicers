import type { BonusIconKind } from '../thinkdouble/rollchain/BonusIcon';

export type EncoreVariant = 'classic' | 'encore2'; // legacy alias kept for backward compatibility
export type EncoreRuleset = 'classic' | 'keeropkeer2' | 'keeropkeer3';
export type EncoreDifficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type EncoreLevelId = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type EncoreColor = 'green' | 'yellow' | 'blue' | 'pink' | 'orange';
export type EncoreColorDieFace = EncoreColor | 'joker';
export type EncoreSpecialFace = 'bomb' | 'heart' | 'stars' | 'threeInRow' | 'colorBlock';
export type EncoreRowBonus = 'bomb' | 'specialDie' | 'heart';
export type IntersectionCategory = 'I' | 'II' | 'III';

export interface EncoreColorDie {
  id: number;
  face: EncoreColorDieFace;
  usedByActive: boolean;
}

export interface EncoreNumberDie {
  id: number;
  value: number; // 1..5, or 0 = '?' joker
  usedByActive: boolean;
}

export interface EncoreEvent {
  id: number;
  icon: BonusIconKind;
  label: string;
  detail: string;
}

export interface EncoreIntersection {
  id: string;
  row: number; // top-left row of the 2×2 corner (0..ENCORE_ROWS-2)
  col: number; // top-left col of the 2×2 corner (0..ENCORE_COLS-2)
  category: IntersectionCategory;
}

export interface EncoreBoardCell {
  row: number;
  col: number;
  color: EncoreColor;
  hasStar: boolean;
  hasGoldenDie: boolean;
  hasDiamond: boolean;
}

export interface EncoreBoardLayoutConfig {
  id: string;
  levelId: EncoreLevelId;
  ruleset: EncoreRuleset;
  rows: string[]; // 7 strings of length 15 using G, Y, B, P, O
  stars: [number, number][];
  goldenDice: [number, number][];
  diamonds: [number, number][];
  intersections: EncoreIntersection[];
}

export interface EncoreBoardData {
  layoutId: string;
  levelId: EncoreLevelId;
  ruleset: EncoreRuleset;
  seed: number | null;
  randomized: boolean;
  cells: EncoreBoardCell[][];
  intersections: EncoreIntersection[];
}

export interface EncoreLevelConfig {
  id: EncoreLevelId;
  name: string;
  nameNl: string;
  ruleset: EncoreRuleset;
  rulesetLabel: string;
  difficulty: EncoreDifficulty;
  difficultyLabel: string;
  description: string;
  features: string[];
  hasSpecialDie: boolean;
  hasRowBonuses: boolean;
  hasHeartTrack: boolean;
  hasXTokens: boolean;
  hasPassTrack: boolean;
  hasDiamonds: boolean;
  hasIntersections: boolean;
  hasJokerProgression: boolean;
  startingJokersAvailable: number;
  totalJokers: number;
  startingSpecialDice: number;
  maxSpecialDice: number;
  xTokenCount: number;
  passTrackLength: number;
  diamondTrackLength: number;
  soloMaxTurns: number;
}

export type XTokenEffect =
  | 'unlockJoker'
  | 'advanceDiamond'
  | 'bonusCross'
  | 'removeExtra'
  | 'opponentDelay';

export interface XTokenState {
  id: number;
  removed: boolean;
  revealed: boolean;
  effect: XTokenEffect;
  label: string;
}

export interface EncoreSheet {
  checked: boolean[][];
  // Jokers
  jokersRemaining: number; // available jokers (for v1/v2 starts at 8; for v3 starts at 2 and unlocks more)
  jokersUnlocked: number; // total unlocked jokers (8 for v1/v2, starts at 2 for v3)
  jokersUsed: number; // spent jokers
  // Keer op Keer 2
  specialUnlocked: number;
  specialUsed: number;
  hearts: number; // 0..5
  colHeartBonus: (number | null)[];
  completedRows: boolean[];
  claimedRowBonus: boolean[];
  // Keer op Keer 3
  xTokens: XTokenState[];
  passTrack: number; // 0..passTrackLength
  passMilestonesClaimed: number[];
  diamonds: number; // 0..diamondTrackLength
  diamondMilestonesClaimed: number[];
  completedIntersections: string[];
  completedIntersectionCategories: Record<IntersectionCategory, boolean>;
  freeCrossesPending: number;
  opponentShieldHits: number; // extra delay penalty count from opponent X-token effects
  // Shared
  completedColors: Record<EncoreColor, number | null>;
  completedCols: (number | null)[];
}

export interface EncorePlayer {
  id: string;
  name: string;
  isAi: boolean;
  sheet: EncoreSheet;
  endedByColors: boolean;
  endedByXTokens: boolean;
}

export interface EncorePassCombo {
  color: EncoreColor;
  number: number; // 1..5
}

export interface EncoreAnimationState {
  kind: 'bomb' | 'heart' | 'diamond' | 'intersection' | 'xtoken' | 'column' | 'row' | 'color' | 'dice';
  cells?: [number, number][];
  timestamp: number;
}

export interface EncoreSelectionModeNormal {
  kind: 'normal';
  color: EncoreColor;
  count: number;
}
export type EncoreSelectionMode =
  | EncoreSelectionModeNormal
  | { kind: 'bomb' }
  | { kind: 'stars' }
  | { kind: 'threeInRow' }
  | { kind: 'colorBlock' }
  | { kind: 'freeCross' };

export interface EncoreHistorySnapshot {
  players: EncorePlayer[];
  firstPlayerIndex: number;
  currentPlayerIndex: number;
  turnOffset: number;
  turn: number;
  colorDice: EncoreColorDie[];
  numberDice: EncoreNumberDie[];
  specialDie: EncoreSpecialFace;
  specialUsedByActive: boolean;
  claimedColsFirst: boolean[];
  claimedColorsFirst: Record<EncoreColor, boolean>;
  claimedRowsFirst: boolean[];
  roundColsClaimed: number[];
  roundColorsClaimed: EncoreColor[];
  roundRowsClaimed: number[];
  pendingBombBonus: boolean;
  pendingFreeCrosses: number;
  lastMessage: string;
}

export interface EncoreState {
  levelId: EncoreLevelId;
  ruleset: EncoreRuleset;
  variant: EncoreVariant; // backward compat ('classic' for v1, 'encore2' for v2/v3)
  mode: 'solo' | 'multi';
  seed: number;
  boardSeed: number;
  randomizedBoard: boolean;
  board: EncoreBoardData;
  rngState: number;
  players: EncorePlayer[];
  firstPlayerIndex: number;
  currentPlayerIndex: number;
  turnOffset: number;
  turn: number;
  maxTurns: number;
  colorDice: EncoreColorDie[];
  numberDice: EncoreNumberDie[];
  specialDie: EncoreSpecialFace;
  specialUsedByActive: boolean;
  passCombo: EncorePassCombo | null; // L5–7 pre-game colour+number die combo
  claimedColsFirst: boolean[];
  claimedColorsFirst: Record<EncoreColor, boolean>;
  claimedRowsFirst: boolean[];
  roundColsClaimed: Set<number>;
  roundColorsClaimed: Set<EncoreColor>;
  roundRowsClaimed: Set<number>;
  pendingBombBonus: boolean;
  pendingFreeCrosses: number;
  gameOver: boolean;
  winnerIds: string[];
  latestEvent: EncoreEvent | null;
  lastAnimation: EncoreAnimationState | null;
  lastMessage: string;
  history: EncoreHistorySnapshot[];
}

export interface EncoreHintSuggestion {
  cells: [number, number][];
  colorDieIdx: number | null;
  numDieIdx: number | null;
  jokersUsed: number;
  useSpecialDie?: boolean;
  isHeartSpecial?: boolean;
  jokerColorPick?: EncoreColor;
  jokerNumPick?: number;
  reason: string;
  score: number;
}

export interface BoardValidationResult {
  valid: boolean;
  errors: string[];
  colorCounts: Record<EncoreColor, number>;
  starCount: number;
  goldenDieCount: number;
  diamondCount: number;
  intersectionCount: number;
  reachableFromH: number;
}

export interface EncoreLevelProgress {
  unlocked: boolean;
  completed: boolean;
  bestScore: number | null; // L1–4
  bestXTokensRemoved: number | null; // L5–7
  bestTurns: number | null;
  plays: number;
}

export type EncoreProgressMap = Record<EncoreLevelId, EncoreLevelProgress>;
