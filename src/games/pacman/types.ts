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
export const DYING_DURATION_SECONDS = 1.5;
export const READY_DURATION_SECONDS = 2.0;
export const LIFE_LOST_DURATION_SECONDS = 0.65;
export const LEVEL_COMPLETE_DURATION_SECONDS = 2.1;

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
  | 'tunnel';

export type FruitType =
  | 'cherry'
  | 'strawberry'
  | 'orange'
  | 'apple'
  | 'melon'
  | 'galaxian'
  | 'bell'
  | 'key';

export interface FruitInfo {
  type: FruitType;
  label: string;
  points: number;
  color: string;
  accent: string;
}

export const FRUIT_CATALOG: FruitInfo[] = [
  { type: 'cherry', label: 'Cherry', points: 100, color: '#ef4444', accent: '#22c55e' },
  { type: 'strawberry', label: 'Strawberry', points: 300, color: '#f43f5e', accent: '#4ade80' },
  { type: 'orange', label: 'Orange', points: 500, color: '#f97316', accent: '#84cc16' },
  { type: 'apple', label: 'Apple', points: 700, color: '#dc2626', accent: '#65a30d' },
  { type: 'melon', label: 'Melon', points: 1000, color: '#22c55e', accent: '#15803d' },
  { type: 'galaxian', label: 'Galaxian', points: 2000, color: '#facc15', accent: '#ef4444' },
  { type: 'bell', label: 'Bell', points: 3000, color: '#eab308', accent: '#fef08a' },
  { type: 'key', label: 'Key', points: 5000, color: '#38bdf8', accent: '#e0f2fe' },
];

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

export interface ParsedMaze {
  id: string;
  name: string;
  cols: number;
  rows: number;
  tiles: TileKind[][];
  wallColor: string;
  wallGlow: string;
  pacmanSpawn: { x: number; y: number };
  ghostHomeCenter: { x: number; y: number };
  ghostExitTile: TileCoord;
  ghostGateRow: number;
  ghostSpawns: Record<GhostId, { x: number; y: number }>;
  fruitSpawn: { x: number; y: number };
  tunnels: Array<{ row: number; leftCol: number; rightCol: number }>;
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
}

export interface FruitEntity {
  type: FruitType;
  label: string;
  points: number;
  color: string;
  accent: string;
  x: number;
  y: number;
  timer: number;
  active: boolean;
}

export interface ScorePopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface PacmanSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  showDPad: boolean;
}

export interface PacmanHighScore {
  id: string;
  playerName: string;
  score: number;
  level: number;
  date: string;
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
  score: number;
  level: number;
  pelletsCollected: number;
  ghostsEaten: number;
  fruitsCollected: number;
  isNewBest: boolean;
}

export interface PacmanHudSnapshot {
  state: PacmanStateName;
  score: number;
  highScore: number;
  level: number;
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
  activeFruit: { label: string; points: number; remaining: number } | null;
  extraLifeAwarded: boolean;
}

export function getFruitForLevel(level: number): FruitInfo {
  const index = Math.min(Math.max(0, level - 1), FRUIT_CATALOG.length - 1);
  return FRUIT_CATALOG[index];
}

export function getFrightenedDuration(level: number): number {
  if (level <= 1) return 8;
  if (level === 2) return 7;
  if (level === 3) return 6;
  if (level === 4) return 5;
  return 4;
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
    pacmanSpeed = 110;
    ghostBaseSpeed = Math.min(120, 100 + (level - 5) * 4);
  }
  return {
    pacmanSpeed,
    ghostBaseSpeed,
    ghostFrightenedSpeed: Math.max(46, Math.round(ghostBaseSpeed * 0.58)),
    ghostTunnelSpeed: Math.max(44, Math.round(ghostBaseSpeed * 0.55)),
    ghostReturnSpeed: Math.max(185, ghostBaseSpeed * 2.15),
  };
}
