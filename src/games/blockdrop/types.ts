export const BOARD_COLS = 10;
export const BOARD_VISIBLE_ROWS = 20;
export const BOARD_HIDDEN_ROWS = 2;
export const BOARD_TOTAL_ROWS = BOARD_VISIBLE_ROWS + BOARD_HIDDEN_ROWS; // 22 rows: 0..1 hidden, 2..21 visible

export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const LINE_CLEAR_ANIM_MS = 200;
export const TIME_ATTACK_START_SEC = 180;
export const TIME_ATTACK_CAP_SEC = 180;
export const SPRINT_TARGET_LINES = 40;
export const FIXED_STEP_MS = 1000 / 60;

export type TetrominoKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export const TETROMINO_KINDS: readonly TetrominoKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export type RotationState = 0 | 1 | 2 | 3;

export type BlockDropMode =
  | 'CLASSIC'
  | 'MARATHON'
  | 'SPRINT'
  | 'TIME_ATTACK'
  | 'RELAXED'
  | 'ADVENTURE'
  | 'EXPLOSIVE'
  | 'SURVIVAL';

export type BlockDropDifficulty = 'BEGINNER' | 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';

export type SpecialBlockKind =
  | 'NONE'
  | 'BOMB'
  | 'MEGA_BOMB'
  | 'LINE_BOMB'
  | 'COLUMN_BOMB'
  | 'RAINBOW'
  | 'FROZEN'
  | 'STONE'
  | 'ELECTRIC'
  | 'FIRE'
  | 'WILD'
  | 'CORE';

export type PowerUpKind =
  | 'FREEZE_TIME'
  | 'SLOW_MOTION'
  | 'MEGA_BOMB'
  | 'CLEAR_ROW'
  | 'CLEAR_COLUMN'
  | 'SHIELD'
  | 'SCORE_BOOST'
  | 'BLOCK_SWAP';

export type WorldId = 1 | 2 | 3 | 4 | 5 | 6;

export type GravityMode = 'NORMAL' | 'FAST' | 'PULSE' | 'REVERSE_HINT' | 'SIDE_WIND' | 'CHAOS';

export interface Cell {
  color: string;
  kind: TetrominoKind | 'SPECIAL';
  special: SpecialBlockKind;
  hp: number; // Stone starts at 2, Frozen/others 1
  wasFrozen?: boolean; // true once cell has been frozen/thawed (for Level 7 Frozen Lines & Level 8/10 destroyed tracking)
}

export type Board = (Cell | null)[][];

export interface ActivePiece {
  kind: TetrominoKind;
  x: number; // top-left column of 4x4 (or bounding) matrix
  y: number; // top-left row in 0..21 coordinates
  rotation: RotationState;
  specialOverride?: SpecialBlockKind;
  specialCellIndex?: number; // 0..3 index within shape cells
  lastActionWasRotate: boolean;
  lastKickIndex: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface ExplosionEvent {
  x: number;
  y: number;
  radius: number;
  kind: 'BOMB' | 'MEGA_BOMB' | 'LINE_BOMB' | 'COLUMN_BOMB' | 'ELECTRIC';
  chainDepth: number;
}

export interface ExplosionResult {
  board: Board;
  clearedCells: Array<{ x: number; y: number; color: string; special: SpecialBlockKind }>;
  explosions: ExplosionEvent[];
  maxChainDepth: number;
  bombedCount: number;
  thawedCount: number;
  frozenDestroyed: number;
  stoneDamaged: number;
  stoneDestroyed: number;
  coreHits: number;
  megaBombCoreHits: number;
  fireCleared: number;
  electricCleared: number;
  scoreBonus: number;
}

export type MissionType =
  | 'LINES'
  | 'DOUBLES'
  | 'TRIPLES'
  | 'MAX_PIECES'
  | 'BOMBS_TRIGGERED'
  | 'EXPLOSION_CELLS'
  | 'CHAINS_COUNT'
  | 'CHAINS_3_COUNT'
  | 'THAW_SINGLE_EXPLOSION'
  | 'FROZEN_LINES'
  | 'FROZEN_DESTROYED'
  | 'REMAINING_TIME'
  | 'SCORE'
  | 'EXPLOSIONS'
  | 'CHAIN'
  | 'THAW_FROZEN'
  | 'BREAK_STONE'
  | 'CLEAR_FIRE'
  | 'CLEAR_ELECTRIC'
  | 'TETRIS_COUNT'
  | 'SURVIVE_SECONDS'
  | 'CLEAR_BOSS';

export interface MissionSpec {
  type: MissionType;
  target: number;
  label: string;
}

export interface PresetTile {
  col: number; // 0..9
  visRow: number; // 0..19 (bottom is 19)
  special: SpecialBlockKind;
  color?: string;
}

export interface AdventureWorldTheme {
  id: WorldId;
  name: string;
  subtitle: string;
  bgTop: string;
  bgBottom: string;
  gridLine: string;
  accent: string;
  glow: string;
}

export interface AdventureLevel {
  id: number; // 1..30
  world: WorldId;
  name: string;
  subtitle: string;
  introText?: string;
  isBoss: boolean;
  bossMaxHp?: number;
  startLevel: number;
  fallIntervalMs?: number; // exact override fall speed per spec
  autoHintDelaySec?: number; // exact per-level auto-hint delay
  gravityMode: GravityMode;
  specialSpawnChance: number;
  bombRadius?: 1 | 2;
  megaBombChance?: number;
  guaranteedMegaBombEvery?: number; // §17 fair boss guarantee
  introSequence?: TetrominoKind[]; // e.g. ['I', 'O', 'T'] for Level 1
  introBombPiece?: boolean; // guarantee a bomb on opening pieces for Levels 3/4
  snowstormIntervalSec?: number; // Level 9 periodic freeze
  chain3TimeBonusSec?: number; // Level 5 +5s on chain 3+
  levelCompleteBonus?: number;
  customLineScores?: { single?: number; double?: number; triple?: number; tetris?: number };
  seed?: number; // reproducible RNG seed per level
  allowedSpecials: SpecialBlockKind[];
  lavaIntervalSec?: number;
  timeLimitSec?: number;
  primaryMission: MissionSpec;
  bonusMissions: [MissionSpec, MissionSpec];
  presetTiles: PresetTile[];
}

export interface PlacementHint {
  rotation: RotationState;
  x: number;
  y: number;
  score: number;
  linesCleared: number;
  reason: string;
  level: 1 | 2 | 3 | 4;
}

export interface ModeConfig {
  id: BlockDropMode;
  label: string;
  shortDesc: string;
  allowSpecials: boolean;
  allowPowerUps: boolean;
  allowHints: boolean;
  allowUndo: boolean;
  allowGameOver: boolean;
  hasTimer: boolean;
  targetLines?: number;
}

export interface DifficultyConfig {
  id: BlockDropDifficulty;
  label: string;
  autoHintDelaySec: number | null; // null = off
  ghostDefault: boolean;
  baseGravityMs: number;
  speedMultiplier: number;
  hintAllowed: boolean;
}

export const PIECE_COLORS: Record<TetrominoKind, string> = {
  I: '#22D3EE', // cyan
  O: '#FACC15', // yellow
  T: '#A855F7', // purple
  S: '#22C55E', // green
  Z: '#EF4444', // red
  J: '#3B82F6', // blue
  L: '#F97316', // orange
};

export const SPECIAL_COLORS: Record<SpecialBlockKind, string> = {
  NONE: '#94A3B8',
  BOMB: '#F59E0B',
  MEGA_BOMB: '#FF5722',
  LINE_BOMB: '#EC4899',
  COLUMN_BOMB: '#06B6D4',
  RAINBOW: '#E879F9',
  FROZEN: '#7DD3FC',
  STONE: '#64748B',
  ELECTRIC: '#FDE047',
  FIRE: '#FB7185',
  WILD: '#34D399',
  CORE: '#E0F2FE',
};

export const MODE_CONFIGS: Record<BlockDropMode, ModeConfig> = {
  ADVENTURE: {
    id: 'ADVENTURE',
    label: 'Adventure',
    shortDesc: '30 levels · 6 werelden · bazen & missies',
    allowSpecials: true,
    allowPowerUps: true,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
  },
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    shortDesc: 'Puur traditioneel, geen speciale blokken',
    allowSpecials: false,
    allowPowerUps: false,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
  },
  MARATHON: {
    id: 'MARATHON',
    label: 'Marathon',
    shortDesc: 'Level-progressie, combo’s & back-to-back',
    allowSpecials: false,
    allowPowerUps: false,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
  },
  SPRINT: {
    id: 'SPRINT',
    label: 'Sprint 40',
    shortDesc: 'Zo snel mogelijk 40 lijnen wegspelen',
    allowSpecials: false,
    allowPowerUps: false,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
    targetLines: SPRINT_TARGET_LINES,
  },
  TIME_ATTACK: {
    id: 'TIME_ATTACK',
    label: 'Time Attack',
    shortDesc: '180s + tijdbonussen voor lijnen & kettingen',
    allowSpecials: true,
    allowPowerUps: true,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: true,
  },
  RELAXED: {
    id: 'RELAXED',
    label: 'Relaxed / Zen',
    shortDesc: 'Rustig tempo, auto-hints, Undo, geen Game Over',
    allowSpecials: false,
    allowPowerUps: false,
    allowHints: true,
    allowUndo: true,
    allowGameOver: false,
    hasTimer: false,
  },
  EXPLOSIVE: {
    id: 'EXPLOSIVE',
    label: 'Explosive',
    shortDesc: 'Extra bommen, kettingreacties & power-ups',
    allowSpecials: true,
    allowPowerUps: true,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
  },
  SURVIVAL: {
    id: 'SURVIVAL',
    label: 'Survival',
    shortDesc: 'Stijgende lava, gevarenblokken & tempo',
    allowSpecials: true,
    allowPowerUps: true,
    allowHints: true,
    allowUndo: false,
    allowGameOver: true,
    hasTimer: false,
  },
};

export const DIFFICULTY_CONFIGS: Record<BlockDropDifficulty, DifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    autoHintDelaySec: 5,
    ghostDefault: true,
    baseGravityMs: 1100,
    speedMultiplier: 0.72,
    hintAllowed: true,
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    autoHintDelaySec: 8,
    ghostDefault: true,
    baseGravityMs: 900,
    speedMultiplier: 0.85,
    hintAllowed: true,
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    autoHintDelaySec: 12,
    ghostDefault: true,
    baseGravityMs: 740,
    speedMultiplier: 1.0,
    hintAllowed: true,
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    autoHintDelaySec: null,
    ghostDefault: true,
    baseGravityMs: 520,
    speedMultiplier: 1.28,
    hintAllowed: true,
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    autoHintDelaySec: null,
    ghostDefault: false,
    baseGravityMs: 360,
    speedMultiplier: 1.58,
    hintAllowed: false,
  },
};

export const POWERUP_INFO: Record<PowerUpKind, { label: string; short: string; key: string }> = {
  FREEZE_TIME: { label: 'Freeze Time', short: '10s stil', key: '1' },
  SLOW_MOTION: { label: 'Slow Motion', short: '15s traag', key: '2' },
  MEGA_BOMB: { label: 'Mega Bomb', short: '5×5 knal', key: '3' },
  CLEAR_ROW: { label: 'Clear Row', short: 'Volle rij', key: '4' },
  CLEAR_COLUMN: { label: 'Clear Col', short: 'Volle kolom', key: '5' },
  SHIELD: { label: 'Shield', short: '1× redding', key: '6' },
  SCORE_BOOST: { label: 'Score 2×', short: '20s dubbel', key: '7' },
  BLOCK_SWAP: { label: 'Block Swap', short: 'Wissel stuk', key: '8' },
};

// Standard SRS shapes in 4x4 coordinates (or 3x3 placed at top-left of 4x4).
export const TETROMINO_SHAPES: Record<TetrominoKind, readonly (readonly Point[])[]> = {
  I: [
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
    [{ x: 2, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }],
    [{ x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }],
  ],
  O: [
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  ],
  T: [
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
  S: [
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }],
    [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
  Z: [
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
    [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 2 }],
  ],
  J: [
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
  ],
  L: [
    [{ x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 0, y: 2 }],
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }],
  ],
};

// Official SRS wall kick offsets in screen coords (x right, y DOWN -> inverted from math y-up).
export const JLSTZ_KICKS: Record<string, readonly Point[]> = {
  '0>1': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: 2 }, { x: -1, y: 2 }],
  '1>0': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: -2 }, { x: 1, y: -2 }],
  '1>2': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: -2 }, { x: 1, y: -2 }],
  '2>1': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: 2 }, { x: -1, y: 2 }],
  '2>3': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: -1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
  '3>2': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: -1, y: 1 }, { x: 0, y: -2 }, { x: -1, y: -2 }],
  '3>0': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: -1, y: 1 }, { x: 0, y: -2 }, { x: -1, y: -2 }],
  '0>3': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: -1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
};

export const I_KICKS: Record<string, readonly Point[]> = {
  '0>1': [{ x: 0, y: 0 }, { x: -2, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 1 }, { x: 1, y: -2 }],
  '1>0': [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: -1, y: 0 }, { x: 2, y: -1 }, { x: -1, y: 2 }],
  '1>2': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: 2, y: 0 }, { x: -1, y: -2 }, { x: 2, y: 1 }],
  '2>1': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 0 }, { x: 1, y: 2 }, { x: -2, y: -1 }],
  '2>3': [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: -1, y: 0 }, { x: 2, y: -1 }, { x: -1, y: 2 }],
  '3>2': [{ x: 0, y: 0 }, { x: -2, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 1 }, { x: 1, y: -2 }],
  '3>0': [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 0 }, { x: 1, y: 2 }, { x: -2, y: -1 }],
  '0>3': [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: 2, y: 0 }, { x: -1, y: -2 }, { x: 2, y: 1 }],
};

export interface MissionProgress {
  primaryDone: boolean;
  primaryCurrent: number;
  primaryTarget: number;
  primaryLabel: string;
  bonuses: Array<{
    done: boolean;
    current: number;
    target: number;
    label: string;
  }>;
  starsEarned: number;
}

export interface GameHudState {
  phase: 'MENU' | 'PLAYING' | 'PAUSED' | 'LEVEL_CLEAR' | 'GAMEOVER';
  mode: BlockDropMode;
  difficulty: BlockDropDifficulty;
  adventureLevelId: number;
  adventureLevelName: string;
  worldId: WorldId;
  worldName: string;
  isBoss: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  worldComplete: boolean;
  introText: string | null;
  snowstormActive: boolean;
  freezePulseActive: boolean;
  frozenLinesCleared: number;
  frozenDestroyed: number;
  bombsTriggered: number;
  explosionCellsDestroyed: number;
  score: number;
  highScore: number;
  level: number;
  lines: number;
  combo: number;
  backToBack: boolean;
  elapsedSec: number;
  timeRemainingSec: number;
  piecesUsed: number;
  pps: number;
  maxChain: number;
  explosionsCount: number;
  tetrisCount: number;
  tSpinCount: number;
  perfectClears: number;
  shieldActive: boolean;
  freezeSecLeft: number;
  slowMoSecLeft: number;
  scoreBoostSecLeft: number;
  powerUps: Record<PowerUpKind, number>;
  mission: MissionProgress | null;
  statusBanner: string | null;
  discoveryToast: string | null;
  lastPowerUpToast: string | null;
  hintStage: 0 | 1 | 2 | 3;
  hintReason: string | null;
  nextLevelName: string | null;
  lastCallout: string | null;
  dangerMode: boolean;
  canUndo: boolean;
  hasSavedRun: boolean;
  starsThisRun: number;
  sprintBestSec: number | null;
  resultReason: string;
  victory: boolean;
}

export interface HighScoreEntry {
  score: number;
  lines: number;
  level: number;
  date: string;
  mode: BlockDropMode;
  difficulty: BlockDropDifficulty;
  timeSec?: number;
}

export interface BlockDropSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
  showGhost: boolean;
  autoHintEnabled: boolean;
  showTouchControls: boolean;
  controlScheme: 'auto' | 'desktop' | 'touch';
  animationSpeed: 'normal' | 'fast';
  autoNextLevel: boolean;
  zenMode: boolean;
  lastMode: BlockDropMode;
  lastDifficulty: BlockDropDifficulty;
}

export interface BlockDropStats {
  totalGames: number;
  totalLines: number;
  totalScore: number;
  totalPieces: number;
  totalTetris: number;
  totalTSpins: number;
  totalPerfectClears: number;
  totalExplosions: number;
  bestChain: number;
  bestCombo: number;
  bestSprintSec: number | null;
}

export interface AdventureProgress {
  unlockedLevel: number; // 1..30
  starsByLevel: Record<number, number>; // 1..3
  bestScoreByLevel: Record<number, number>;
  recentFailures: number;
  hintUsageCount: number;
  cleanNoHintClears: number;
  speedAdjustment: -1 | 0 | 1;
  seenTips: number[];
}

export interface UndoSnapshot {
  board: Board;
  active: ActivePiece;
  hold: TetrominoKind | null;
  canHold: boolean;
  bag: TetrominoKind[];
  nextQueue: TetrominoKind[];
  rngState: number;
  score: number;
  lines: number;
  combo: number;
  backToBack: boolean;
  piecesUsed: number;
}

export interface SavedRunState {
  version: 1;
  savedAt: string;
  mode: BlockDropMode;
  difficulty: BlockDropDifficulty;
  adventureLevelId: number;
  board: Board;
  active: ActivePiece;
  hold: TetrominoKind | null;
  canHold: boolean;
  bag: TetrominoKind[];
  nextQueue: TetrominoKind[];
  rngState: number;
  score: number;
  lines: number;
  level: number;
  combo: number;
  backToBack: boolean;
  elapsedSec: number;
  timeRemainingSec: number;
  piecesUsed: number;
  explosionsCount: number;
  maxChain: number;
  thawedCount: number;
  stoneDestroyed: number;
  fireCleared: number;
  electricCleared: number;
  tetrisCount: number;
  tSpinCount: number;
  perfectClears: number;
  bossHp: number;
  powerUps: Record<PowerUpKind, number>;
  shieldActive: boolean;
}
