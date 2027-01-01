export type CleverColor = 'silver' | 'yellow' | 'blue' | 'green' | 'pink' | 'white';
export type CleverArea = 'silver' | 'yellow' | 'blue' | 'green' | 'pink';
export type SilverRowColor = 'yellow' | 'blue' | 'green' | 'pink';

export type SpecialActionType = 'reroll' | 'returnDie' | 'extraDie';

export type HintLevel = 'off' | 'subtle' | 'normal' | 'detailed' | 'auto';
export type AnimationSpeed = 'normal' | 'fast' | 'instant';
export type CleverMode = 'solo' | 'classic';

export interface DieState {
  id: number;
  color: CleverColor;
  value: number; // 1..6
  location: 'cup' | 'active' | 'used' | 'tray';
}

export interface YellowCellState {
  value: number | null; // null = blank non-playable corner/spacer
  circled: boolean;
  crossed: boolean;
}

export type BonusReward =
  | { kind: 'action'; action: SpecialActionType; label: string }
  | { kind: 'fox'; label: string }
  | { kind: 'freeSilver'; label: string }
  | { kind: 'freeYellow'; label: string } // circle an empty OR cross a circled cell
  | { kind: 'freeBlue'; label: string }
  | { kind: 'freeGreen'; label: string }
  | { kind: 'freePink'; label: string }
  | { kind: 'chooseColor'; label: string }; // Round 4 black '?'

export interface BonusQueueItem {
  id: string;
  source: string;
  effect: Exclude<BonusReward, { kind: 'action' } | { kind: 'fox' }>;
}

/** Pending extra Silver-area mark earned by lower dice dropping onto the platter when picking Silver die */
export interface PendingSilverMark {
  value: number;
  /** If null, die was white/wild-silver so ANY color row is allowed; otherwise restricted to that color row */
  allowedColor: SilverRowColor | null;
  label: string;
}

export interface ActionTrackState {
  /** Number of unlocked circles on the bar (0..7) */
  unlocked: number;
  /** Number of spent (crossed) circles on the bar (0..unlocked) */
  used: number;
}

export interface CleverSheet {
  /** Official Silver Area: 4 colored rows (yellow, blue, green, pink) x 6 cols (values 1..6) */
  silver: Record<SilverRowColor, boolean[]>;
  /** Official Yellow Area: 4x4 grid with 2-step circle -> cross */
  yellow: YellowCellState[][];
  /** Official Blue Area: 12 sequential slots (Blue + White sum, descending: next <= prev) */
  blue: (number | null)[];
  /** Official Green Area: 12 slots = 6 pairs with multipliers; (first*m1 - second*m2), negative allowed! */
  green: (number | null)[];
  /** Official Pink Area: 12 sequential slots (any 1..6, bonus only if >= minValue) */
  pink: (number | null)[];
  foxes: number;
  triggeredBonusIds: string[];
  actions: Record<SpecialActionType, ActionTrackState>;
}

export interface CleverPlayer {
  id: string;
  name: string;
  isAi: boolean;
  sheet: CleverSheet;
}

export interface CleverTarget {
  area: CleverArea;
  silverRow?: SilverRowColor;
  row?: number;
  col?: number;
  slotIndex?: number;
  value: number; // written value (e.g., sum for blue, multiplied value for green)
  rawValue?: number; // original die value before multiplier
  scoreGain: number;
  label: string;
}

export type TurnPhase =
  | 'readyToRoll'
  | 'selectDie'
  | 'silverExtras' // Official Silver rule: mark the dice moved to the Silver Platter right now!
  | 'freeBonus'
  | 'returnDie' // Pick 1 die from silver platter to bring back
  | 'postActive' // After 3 rolls: optionally spend 1+ extra dice before ending active turn
  | 'extraDie' // End-of-turn / post-passive extra die action (multiple extra dice allowed after 3 rolls)
  | 'passiveOffer' // Other players or Solo rolled 3-lowest platter
  | 'postPassive' // After picking from silver tray: optionally spend extra die/dice or go to next round
  | 'gameOver';

export interface CleverSettings {
  animationSpeed: AnimationSpeed;
  hintLevel: HintLevel;
  soundEnabled: boolean;
  reducedMotion: boolean;
}

export interface CleverEvent {
  id: number;
  label: string;
  detail: string;
  timestamp: number;
}

export interface CleverState {
  mode: CleverMode;
  seed: number;
  rngState: number;
  round: number;
  maxRounds: number; // 1-2p -> 6, 3p -> 5, 4p -> 4
  players: CleverPlayer[];
  activePlayerIndex: number;
  passivePlayerIndex: number | null;
  phase: TurnPhase;
  dice: DieState[];
  rollsLeft: number;
  rollsUsedThisTurn: number;
  /** Dice IDs chosen on the 3 regular Dice Fields this active turn */
  usedDiceIdsThisTurn: number[];
  /** Pending extra Silver-area marks triggered by choosing Silver (or White as Silver) */
  pendingSilverMarks: PendingSilverMark[];
  /** Dice IDs already used via Extra Die action by the current player this turn/round */
  extraUsedDiceIdsThisRound: number[];
  /** Per-player dice IDs already used via Extra Die action during this turn */
  extraUsedDiceByPlayer?: Record<string, number[]>;
  /** Player IDs that explicitly declined using extra dice for the remainder of this turn */
  extraDeclinedPlayerIds?: string[];
  /** True once regular passive picks are complete and we are gating turn advance on pending extra dice */
  postTurnExtraPhase?: boolean;
  bonusQueue: BonusQueueItem[];
  roundBonusClaimed: Record<string, boolean>;
  lastRoundBonusLabel: string;
  lastMessage: string;
  latestEvent: CleverEvent | null;
  winnerIds: string[];
  soloPassiveDoneThisRound: boolean;
  /** Return phase resumes cleanly to this phase */
  returnFromPhase: 'readyToRoll' | 'selectDie' | 'postActive' | 'passiveOffer' | 'postPassive';
  /** Player index using the extra die action (supports passiveOffer/postPassive extra die) */
  extraDiePlayerIndex?: number | null;
}

export const CLEVER_DIE_ORDER: CleverColor[] = [
  'silver',
  'yellow',
  'blue',
  'green',
  'pink',
  'white',
];

export const SILVER_ROW_ORDER: SilverRowColor[] = ['yellow', 'blue', 'green', 'pink'];

export const CLEVER_COLOR_LABELS: Record<CleverColor, string> = {
  silver: 'Zilver',
  yellow: 'Geel',
  blue: 'Blauw',
  green: 'Groen',
  pink: 'Roze',
  white: 'Wit',
};

export const CLEVER_AREA_LABELS: Record<CleverArea, string> = {
  silver: 'Zilver',
  yellow: 'Geel',
  blue: 'Blauw',
  green: 'Groen',
  pink: 'Roze',
};

/** Official Silver row scoring (PDF p.5 grey stars: 0, 2, 4, 7, 11, 16, 22) */
export const SILVER_ROW_SCORE = [0, 2, 4, 7, 11, 16, 22];

/** Official Yellow star scoring (PDF p.1 & p.5: crossed count only!) */
export const YELLOW_SCORE_TABLE = [0, 3, 6, 10, 16, 21, 28, 36, 45, 55, 66, 78, 91];

/** Official Blue star scoring (PDF p.5: last filled slot 1..12) */
export const BLUE_SCORE_TABLE = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66, 78];

/** Official Yellow 4x4 layout: balanced 12 playable cells (each 1..6 appears twice!) */
export const YELLOW_LAYOUT: (number | null)[][] = [
  [null, 3, 1, 6],
  [1, 5, 2, null],
  [4, null, 3, 5],
  [2, 4, null, 6],
];

/** Official Green multipliers per slot (6 pairs: first - second, negative scores allowed!) */
export const GREEN_MULTIPLIERS: number[] = [
  2, 1,
  1, 1,
  2, 1,
  2, 1,
  3, 1,
  4, 1,
];

/** Official Pink minimum threshold values per slot (PDF p.6) */
export const PINK_MIN_VALUES: (number | null)[] = [
  null,
  null,
  2,
  3,
  4,
  5,
  6,
  2,
  3,
  4,
  5,
  6,
];

export const ACTION_BAR_MAX = 7;

export function getRoundsForPlayerCount(playerCount: number): number {
  if (playerCount >= 4) return 4;
  if (playerCount === 3) return 5;
  return 6;
}

/** Official Solo rating table from PDF p.8 */
export function getSoloRank(score: number): { stars: number; label: string } {
  if (score > 320) return { stars: 6, label: 'Double Dutch Master!' };
  if (score >= 300) return { stars: 5, label: 'Points = IQ!' };
  if (score >= 280) return { stars: 5, label: 'Respect!' };
  if (score >= 260) return { stars: 4, label: "This can't be luck!" };
  if (score >= 240) return { stars: 4, label: 'People, look at this!' };
  if (score >= 220) return { stars: 3, label: 'Think First Pro!' };
  if (score >= 200) return { stars: 3, label: "You've been training!" };
  if (score >= 180) return { stars: 2, label: 'You should be happy!' };
  if (score >= 160) return { stars: 2, label: 'On the right way.' };
  if (score >= 140) return { stars: 1, label: 'You can do better.' };
  return { stars: 0, label: 'Half as clever.' };
}

export function getAvailableActions(track: ActionTrackState): number {
  return Math.max(0, track.unlocked - track.used);
}
