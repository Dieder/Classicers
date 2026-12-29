export const COLS = 28;
export const ROWS = 31;
export const TILE_SIZE = 24;
export const LOGICAL_WIDTH = COLS * TILE_SIZE; // 672
export const LOGICAL_HEIGHT = ROWS * TILE_SIZE; // 744
export const FIXED_DT = 1 / 120;
export const TURN_TOLERANCE = 3;
export const EXTRA_LIFE_SCORE = 10_000;
export const MAX_LIVES = 5;
export const STARTING_LIVES = 3;
export const FRUIT_DURATION_SECONDS = 10;
export const WANDERING_FRUIT_DURATION_SECONDS = 20;
export const FRUIT_COMBO_WINDOW_SECONDS = 15;
export const DYING_DURATION_SECONDS = 1.5;
export const READY_DURATION_SECONDS = 2.0;
export const LIFE_LOST_DURATION_SECONDS = 0.65;
export const LEVEL_COMPLETE_DURATION_SECONDS = 2.1;

export type PacmanGameMode = 'ADVENTURE' | 'CLASSIC';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'NONE';
export type CardinalDirection = Exclude<Direction, 'NONE'>;

export type GhostId = 'blinky' | 'pinky' | 'inky' | 'clyde';

export type GhostState =
  | 'IN_HOUSE'
  | 'LEAVING_HOUSE'
  | 'CHASE'
  | 'SCATTER'
  | 'FRIGHTENED'
  | 'EATEN'
  | 'RETURNING_HOME';

export type PacmanStateName =
  | 'MAIN_MENU'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'DYING'
  | 'LIFE_LOST'
  | 'LEVEL_COMPLETE'
  | 'GAME_OVER';

export type TileKind =
  | 'wall'
  | 'empty'
  | 'pellet'
  | 'power'
  | 'gate'
  | 'tunnel'
  | 'ice'
  | 'teleporter'
  | 'moving_wall';

export type FruitType =
  | 'cherry'
  | 'strawberry'
  | 'orange'
  | 'apple'
  | 'melon'
  | 'galaxian'
  | 'bell'
  | 'key'
  | 'golden';

export type FruitBehavior = 'STATIC' | 'WANDERING' | 'FLEEING' | 'SMART_ESCAPE';

export type FruitState =
  | 'SPAWNING'
  | 'WANDERING'
  | 'FLEEING'
  | 'COLLECTED'
  | 'EXPIRED';

export type WorldId = 1 | 2 | 3 | 4 | 5 | 6;

export type LevelMechanic =
  | 'classic'
  | 'wandering_fruit'
  | 'ice'
  | 'haunted'
  | 'moving_walls'
  | 'chaos';

export type ChallengeKind = 'NONE' | 'FRUIT_FRENZY' | 'FRUIT_KING';

export type PowerUpType =
  | 'MAGNET'
  | 'FREEZE'
  | 'SPEED'
  | 'RADAR'
  | 'DOUBLE_FRUIT'
  | 'EXTRA_LIFE';

export interface PowerUpMeta {
  type: PowerUpType;
  label: string;
  shortLabel: string;
  duration: number; // 0 for instant
  color: string;
  accent: string;
}

export const POWERUP_CATALOG: Record<PowerUpType, PowerUpMeta> = {
  MAGNET: {
    type: 'MAGNET',
    label: 'Fruit Magnet',
    shortLabel: 'MAG',
    duration: 8,
    color: '#EC4899',
    accent: '#FBCFE8',
  },
  FREEZE: {
    type: 'FREEZE',
    label: 'Freeze Ghosts',
    shortLabel: 'FRZ',
    duration: 5,
    color: '#38BDF8',
    accent: '#E0F2FE',
  },
  SPEED: {
    type: 'SPEED',
    label: 'Speed Boost',
    shortLabel: 'SPD',
    duration: 7,
    color: '#FACC15',
    accent: '#FEF9C3',
  },
  RADAR: {
    type: 'RADAR',
    label: 'Fruit Radar',
    shortLabel: 'RDR',
    duration: 12,
    color: '#A855F7',
    accent: '#F3E8FF',
  },
  DOUBLE_FRUIT: {
    type: 'DOUBLE_FRUIT',
    label: 'Double Fruit',
    shortLabel: '2X',
    duration: 15,
    color: '#F97316',
    accent: '#FFEDD5',
  },
  EXTRA_LIFE: {
    type: 'EXTRA_LIFE',
    label: 'Extra Life',
    shortLabel: '+1',
    duration: 0,
    color: '#22C55E',
    accent: '#DCFCE7',
  },
};

export interface FruitInfo {
  type: FruitType;
  label: string;
  points: number;
  minLevel: number;
  color: string;
  accent: string;
}

export const FRUIT_CATALOG: FruitInfo[] = [
  { type: 'cherry', label: 'Kers', points: 100, minLevel: 1, color: '#ef4444', accent: '#22c55e' },
  { type: 'strawberry', label: 'Aardbei', points: 300, minLevel: 2, color: '#f43f5e', accent: '#4ade80' },
  { type: 'orange', label: 'Sinaasappel', points: 500, minLevel: 3, color: '#f97316', accent: '#84cc16' },
  { type: 'apple', label: 'Appel', points: 700, minLevel: 4, color: '#dc2626', accent: '#65a30d' },
  { type: 'melon', label: 'Meloen', points: 1000, minLevel: 5, color: '#22c55e', accent: '#15803d' },
  { type: 'galaxian', label: 'Galaxian', points: 2000, minLevel: 8, color: '#facc15', accent: '#ef4444' },
  { type: 'bell', label: 'Bel', points: 3000, minLevel: 12, color: '#eab308', accent: '#fef08a' },
  { type: 'key', label: 'Sleutel', points: 5000, minLevel: 16, color: '#38bdf8', accent: '#e0f2fe' },
  { type: 'golden', label: 'Golden Fruit', points: 2000, minLevel: 8, color: '#FACC15', accent: '#FEF9C3' },
];

export const FRUIT_MAP: Record<FruitType, FruitInfo> = FRUIT_CATALOG.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<FruitType, FruitInfo>,
);

export const FRUIT_COMBO_MULTIPLIERS = [1, 1.5, 2, 3, 5] as const;

export interface GhostMeta {
  id: GhostId;
  name: string;
  color: string;
  highContrastColor: string;
  badge: string; // Color-independent glyph for accessibility
  scatterTile: TileCoord;
  releaseDelay: number; // Base seconds in house before exiting (level 1)
}

export const GHOST_META: Record<GhostId, GhostMeta> = {
  blinky: {
    id: 'blinky',
    name: 'Blinky',
    color: '#FF3B30',
    highContrastColor: '#FF2A2A',
    badge: 'B',
    scatterTile: { col: 25, row: -3 },
    releaseDelay: 0,
  },
  pinky: {
    id: 'pinky',
    name: 'Pinky',
    color: '#FFB8FF',
    highContrastColor: '#FF70D8',
    badge: 'P',
    scatterTile: { col: 2, row: -3 },
    releaseDelay: 1.5,
  },
  inky: {
    id: 'inky',
    name: 'Inky',
    color: '#00FFFF',
    highContrastColor: '#00E5FF',
    badge: 'I',
    scatterTile: { col: 27, row: 31 },
    releaseDelay: 4.5,
  },
  clyde: {
    id: 'clyde',
    name: 'Clyde',
    color: '#FFB852',
    highContrastColor: '#FF9F1C',
    badge: 'C',
    scatterTile: { col: 0, row: 31 },
    releaseDelay: 7.5,
  },
};

export const GHOST_ORDER: GhostId[] = ['blinky', 'pinky', 'inky', 'clyde'];

export const DIR_VECTOR: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
  NONE: { dx: 0, dy: 0 },
};

export const OPPOSITE_DIR: Record<CardinalDirection, CardinalDirection> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

// Classic Pac-Man tie-break priority when squared Euclidean distances are equal
export const DIRECTION_PRIORITY: CardinalDirection[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];

export interface TileCoord {
  col: number;
  row: number;
}

export interface TeleporterPair {
  a: TileCoord;
  b: TileCoord;
  color: string;
}

export interface MovingWallSlot {
  col: number;
  row: number;
  group: number; // 0 or 1 alternating phase
}

export interface ParsedMaze {
  id: string;
  name: string;
  cols: number;
  rows: number;
  tiles: TileKind[][];
  wallColor: string;
  wallGlow: string;
  floorTint: string;
  pacmanSpawn: { x: number; y: number };
  ghostHomeCenter: { x: number; y: number };
  ghostExitTile: TileCoord;
  ghostGateRow: number;
  ghostSpawns: Record<GhostId, { x: number; y: number }>;
  fruitSpawn: { x: number; y: number };
  edgeSpawns: TileCoord[];
  tunnels: Array<{ row: number; leftCol: number; rightCol: number }>;
  teleporters: TeleporterPair[];
  movingWalls: MovingWallSlot[];
  movingWallsClosed: boolean;
  totalPellets: number;
  totalPowerPellets: number;
}

export interface PacmanEntity {
  x: number;
  y: number;
  dir: Direction;
  nextDir: Direction;
  mouthAngle: number;
  mouthPhase: number;
  moving: boolean;
  speed: number;
  teleportCooldown: number;
  slidingOnIce: boolean;
}

export interface GhostEntity {
  id: GhostId;
  x: number;
  y: number;
  dir: CardinalDirection;
  state: GhostState;
  homeTimer: number;
  releasePellets: number;
  frightenedTimer: number;
  lastDecisionTileKey: string;
  reversePending: boolean;
  bobPhase: number;
  targetTile: TileCoord;
  teleportCooldown: number;
  invisibilityAlpha: number;
}

export interface FruitEntity {
  id: string;
  type: FruitType;
  label: string;
  points: number;
  color: string;
  accent: string;
  isGolden: boolean;
  isKing: boolean;
  behavior: FruitBehavior;
  state: FruitState;
  gridPos: TileCoord;
  dir: Direction;
  x: number;
  y: number;
  normalSpeed: number;
  fleeSpeed: number;
  timer: number;
  maxTimer: number;
  spawnTimer: number;
  active: boolean;
  shielded: boolean; // True for Fruit King while pellets remain
}

export interface ActivePowerUpPickup {
  type: PowerUpType;
  x: number;
  y: number;
  timer: number;
  active: boolean;
}

export interface HintOverlayState {
  fruitHighlight: boolean;
  fruitArrowDir: CardinalDirection | null;
  routePath: TileCoord[];
  dangerGhostTile: TileCoord | null;
  safeDir: CardinalDirection | null;
  nearestPowerPellet: TileCoord | null;
  timeWithoutFruit: number;
}

export interface ScorePopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  isGhostBonus?: boolean;
}

export interface PacmanSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  showDPad: boolean;
  showHints: boolean;
}

export interface PacmanHighScore {
  id: string;
  playerName: string;
  score: number;
  level: number;
  mode?: PacmanGameMode;
  date: string;
}

export interface PacmanLevelProgress {
  bestScore: number;
  stars: number; // 0..3
  cleared: boolean;
  fruitsCollected: number;
}

export interface PacmanAdventureProgress {
  unlockedLevel: number; // 1..30
  lastMode: PacmanGameMode;
  levels: Record<number, PacmanLevelProgress>;
}

export interface PacmanLocalStats {
  highestScore: number;
  highestLevel: number;
  totalGamesPlayed: number;
  totalPelletsCollected: number;
  totalGhostsEaten: number;
  totalFruitsCollected: number;
}

export interface PacmanGameOverSummary {
  mode: PacmanGameMode;
  score: number;
  level: number;
  pelletsCollected: number;
  ghostsEaten: number;
  fruitsCollected: number;
  isNewBest: boolean;
  reason: 'lives' | 'timeout' | 'victory';
}

export interface LevelClearSummary {
  mode: PacmanGameMode;
  level: number;
  levelName: string;
  worldName: string;
  score: number;
  stars: number;
  fruitsCollected: number;
  challengeBonus: number;
  hasNextLevel: boolean;
  isCampaignComplete: boolean;
}

export interface PacmanHudSnapshot {
  state: PacmanStateName;
  mode: PacmanGameMode;
  score: number;
  highScore: number;
  level: number;
  levelName: string;
  worldId: WorldId;
  worldName: string;
  mechanic: LevelMechanic;
  lives: number;
  pelletsRemaining: number;
  totalPellets: number;
  mazeName: string;
  frightenedRemaining: number;
  frightenedDuration: number;
  ghostMode: 'SCATTER' | 'CHASE';
  collectedFruits: FruitType[];
  muted: boolean;
  summary: PacmanGameOverSummary | null;
  levelClear: LevelClearSummary | null;
  activeFruits: Array<{
    id: string;
    type: FruitType;
    label: string;
    points: number;
    remaining: number;
    state: FruitState;
    isGolden: boolean;
    isKing: boolean;
    shielded: boolean;
  }>;
  extraLifeAwarded: boolean;
  // Fruit Combo
  comboCount: number;
  comboMultiplier: number;
  comboRemaining: number;
  // Challenge progress
  challengeKind: ChallengeKind;
  challengeFruitsCollected: number;
  challengeFruitsTarget: number;
  challengeTimerRemaining: number | null;
  challengePhase: 'PELLETS' | 'CATCH_KING' | 'FRENZY' | 'NONE';
  // Active power-ups
  activePowerUps: Array<{
    type: PowerUpType;
    shortLabel: string;
    label: string;
    remaining: number;
    duration: number;
    color: string;
  }>;
  // Subtle hint indicator
  hintMessage: string | null;
  // Moving walls cycle warning
  movingWallsPhase: 'OPEN' | 'WARN' | 'CLOSED' | 'NONE';
}

export function getFruitForLevel(level: number): FruitInfo {
  if (level >= 16) return FRUIT_MAP.key;
  if (level >= 12) return FRUIT_MAP.bell;
  if (level >= 8) return FRUIT_MAP.galaxian;
  if (level >= 5) return FRUIT_MAP.melon;
  if (level >= 4) return FRUIT_MAP.apple;
  if (level >= 3) return FRUIT_MAP.orange;
  if (level >= 2) return FRUIT_MAP.strawberry;
  return FRUIT_MAP.cherry;
}

export function getFrightenedDuration(level: number): number {
  if (level <= 1) return 8;
  if (level === 2) return 7;
  if (level === 3) return 6;
  if (level === 4) return 5;
  if (level <= 10) return 4.5;
  if (level <= 20) return 4;
  return 3.5;
}

export function getSpeedConfig(level: number): {
  pacmanSpeed: number;
  ghostBaseSpeed: number;
  ghostFrightenedSpeed: number;
  ghostTunnelSpeed: number;
  ghostReturnSpeed: number;
} {
  let pacmanSpeed = 90;
  let ghostBaseSpeed = 80;
  if (level === 2) {
    pacmanSpeed = 95;
    ghostBaseSpeed = 85;
  } else if (level === 3) {
    pacmanSpeed = 100;
    ghostBaseSpeed = 90;
  } else if (level === 4) {
    pacmanSpeed = 105;
    ghostBaseSpeed = 95;
  } else if (level >= 5) {
    pacmanSpeed = Math.min(126, 110 + Math.floor((level - 5) * 0.6));
    ghostBaseSpeed = Math.min(122, 100 + Math.floor((level - 5) * 0.9));
  }
  return {
    pacmanSpeed,
    ghostBaseSpeed,
    ghostFrightenedSpeed: Math.max(46, Math.round(ghostBaseSpeed * 0.58)),
    ghostTunnelSpeed: Math.max(44, Math.round(ghostBaseSpeed * 0.55)),
    ghostReturnSpeed: Math.max(185, ghostBaseSpeed * 2.15),
  };
}
