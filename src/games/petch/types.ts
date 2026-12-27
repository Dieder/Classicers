export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 720;

export const GRID_COLS = 15;
export const GRID_ROWS = 11;
export const TILE_SIZE = 48;

export const BOARD_WIDTH = GRID_COLS * TILE_SIZE; // 720
export const BOARD_HEIGHT = GRID_ROWS * TILE_SIZE; // 528
export const BOARD_OFFSET_X = Math.floor((LOGICAL_WIDTH - BOARD_WIDTH) / 2); // 120
export const BOARD_OFFSET_Y = 128;

export const FIXED_DT = 1 / 120;

export const PLAYER_SIZE = 38;
export const PLAYER_SPEED = 180;
export const BLOCK_SLIDE_SPEED = 400;
export const ENEMY_BASE_SPEED = 100;
export const ENEMY_AI_INTERVAL = 0.25;
export const INVULNERABILITY_DURATION = 2.0;
export const MAX_LIVES = 5;

export const SCORE_BREAK_BLOCK = 10;
export const SCORE_DEFEAT_ENEMY = 100;
export const SCORE_DIAMOND_ALIGN = 5000;
export const SCORE_LEVEL_COMPLETE = 500;
export const SCORE_TIME_PER_SEC = 10;

export type PetchGameState =
  | 'MAIN_MENU'
  | 'MODE_SELECTION'
  | 'DIFFICULTY_SELECTION'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'PLAYER_DYING'
  | 'LEVEL_COMPLETE'
  | 'GAME_OVER';

export type PetchMode = 'CLASSIC' | 'ARCADE' | 'ENDLESS';
export type PetchDifficulty = 'BEGINNER' | 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

export type TileKind = 'EMPTY' | 'WALL' | 'ICE' | 'DIAMOND' | 'SOLID';

export type BlockState = 'IDLE' | 'SLIDING' | 'BREAKING' | 'DESTROYED';

export type EnemyType = 'STANDARD' | 'FAST' | 'SMART' | 'BLOCK_BREAKER' | 'SPAWNER';
export type EnemyState = 'SPAWNING' | 'WANDERING' | 'CHASING' | 'EVADING' | 'STUNNED' | 'DEFEATED';

export type PowerUpType =
  | 'FREEZE'
  | 'SPEED_BOOST'
  | 'SHIELD'
  | 'EXTRA_LIFE'
  | 'DOUBLE_POINTS'
  | 'ICE_BLAST';

export interface DifficultyConfig {
  id: PetchDifficulty;
  label: string;
  enemySpeedMultiplier: number;
  maxEnemies: number;
  startingLives: number;
  powerUpLabel: string;
  powerUpChance: number;
  timeBonusFactor: number;
  summary: string;
}

export const DIFFICULTY_CONFIGS: Record<PetchDifficulty, DifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    enemySpeedMultiplier: 0.6,
    maxEnemies: 2,
    startingLives: 5,
    powerUpLabel: 'Frequent',
    powerUpChance: 0.16,
    timeBonusFactor: 1.25,
    summary: '60% speed · Max 2 enemies · 5 lives',
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    enemySpeedMultiplier: 0.8,
    maxEnemies: 3,
    startingLives: 4,
    powerUpLabel: 'Common',
    powerUpChance: 0.13,
    timeBonusFactor: 1.1,
    summary: '80% speed · Max 3 enemies · 4 lives',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    enemySpeedMultiplier: 1.0,
    maxEnemies: 4,
    startingLives: 4,
    powerUpLabel: 'Standard',
    powerUpChance: 0.1,
    timeBonusFactor: 1.0,
    summary: '100% speed · Max 4 enemies · 4 lives',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    enemySpeedMultiplier: 1.25,
    maxEnemies: 6,
    startingLives: 3,
    powerUpLabel: 'Rare',
    powerUpChance: 0.07,
    timeBonusFactor: 0.9,
    summary: '125% speed · Max 6 enemies · 3 lives',
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    enemySpeedMultiplier: 1.5,
    maxEnemies: 8,
    startingLives: 2,
    powerUpLabel: 'Very rare',
    powerUpChance: 0.045,
    timeBonusFactor: 0.8,
    summary: '150% speed · Max 8 enemies · 2 lives',
  },
};

export const DIFFICULTY_ORDER: PetchDifficulty[] = [
  'BEGINNER',
  'EASY',
  'NORMAL',
  'HARD',
  'EXPERT',
];

export const MODE_META: Record<
  PetchMode,
  { id: PetchMode; label: string; badge: string; description: string }
> = {
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    badge: '20 Mazes',
    description:
      '20 handcrafted ice mazes with sliding block attacks, 5,000-pt diamond alignment bonuses, and timed maze progression. No power-ups.',
  },
  ARCADE: {
    id: 'ARCADE',
    label: 'Arcade',
    badge: 'Power-Ups & A*',
    description:
      'Adds indestructible blocks, A* Smart / Fast / Block Breaker / Spawner enemies, 6 power-ups, and multi-enemy slide combos up to 4×.',
  },
  ENDLESS: {
    id: 'ENDLESS',
    label: 'Endless',
    badge: 'Procedural Mazes',
    description:
      'Validated procedurally generated ice mazes with escalating speed, denser enemy waves, power-ups, and high-score competition.',
  },
};

export const MODE_ORDER: PetchMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];

export const POWERUP_META: Record<
  PowerUpType,
  { id: PowerUpType; label: string; shortLabel: string; color: string; duration: number }
> = {
  FREEZE: { id: 'FREEZE', label: 'Freeze', shortLabel: 'FRZ', color: '#38BDF8', duration: 5 },
  SPEED_BOOST: {
    id: 'SPEED_BOOST',
    label: 'Speed Boost',
    shortLabel: 'SPD',
    color: '#4ADE80',
    duration: 10,
  },
  SHIELD: { id: 'SHIELD', label: 'Shield', shortLabel: 'SHD', color: '#2DD4BF', duration: 0 },
  EXTRA_LIFE: {
    id: 'EXTRA_LIFE',
    label: 'Extra Life',
    shortLabel: '+1L',
    color: '#FB7185',
    duration: 0,
  },
  DOUBLE_POINTS: {
    id: 'DOUBLE_POINTS',
    label: '2× Points',
    shortLabel: '2×',
    color: '#FBBF24',
    duration: 15,
  },
  ICE_BLAST: {
    id: 'ICE_BLAST',
    label: 'Ice Blast',
    shortLabel: 'BST',
    color: '#A78BFA',
    duration: 0,
  },
};

export const ENEMY_COLORS: Record<EnemyType, { primary: string; eye: string; label: string }> = {
  STANDARD: { primary: '#FB7185', eye: '#FFF1F2', label: 'Sno-Bee' },
  FAST: { primary: '#F59E0B', eye: '#FEF9C3', label: 'Swift' },
  SMART: { primary: '#A78BFA', eye: '#F5F3FF', label: 'Hunter' },
  BLOCK_BREAKER: { primary: '#F97316', eye: '#FFEDD5', label: 'Crusher' },
  SPAWNER: { primary: '#EC4899', eye: '#FCE7F3', label: 'Spawner' },
};

export interface LevelDefinition {
  id: number;
  name: string;
  width: number;
  height: number;
  timeLimit: number;
  layout: string[];
}

export interface PlayerEntity {
  gridX: number;
  gridY: number;
  targetX: number;
  targetY: number;
  pixelX: number;
  pixelY: number;
  moving: boolean;
  direction: Direction;
  lives: number;
  invulnerableTimer: number;
  shieldActive: boolean;
  speedBoostTimer: number;
  pushAnimTimer: number;
  walkPhase: number;
}

export interface IceBlockEntity {
  id: number;
  kind: 'ICE' | 'DIAMOND' | 'SOLID';
  gridX: number;
  gridY: number;
  pixelX: number;
  pixelY: number;
  state: BlockState;
  dir: Direction | null;
  destructible: boolean;
  breakTimer: number;
  killsThisSlide: number;
  flashTimer: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  gridX: number;
  gridY: number;
  targetX: number;
  targetY: number;
  pixelX: number;
  pixelY: number;
  moving: boolean;
  direction: Direction;
  state: EnemyState;
  aiTimer: number;
  spawnTimer: number;
  stunTimer: number;
  breakCooldown: number;
  spawnerTimer: number;
  walkPhase: number;
}

export interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  gridX: number;
  gridY: number;
  life: number;
  pulse: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ActivePowerUpHud {
  type: PowerUpType;
  label: string;
  color: string;
  remaining: number;
}

export interface PetchLevelBonus {
  level: number;
  levelBonus: number;
  timeBonus: number;
  reason: 'cleared' | 'timer';
}

export interface PetchSummary {
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  levelReached: number;
  enemiesDefeated: number;
  blocksDestroyed: number;
  diamondBonuses: number;
  mode: PetchMode;
  difficulty: PetchDifficulty;
}

export interface PetchHudSnapshot {
  state: PetchGameState;
  mode: PetchMode;
  difficulty: PetchDifficulty;
  score: number;
  highScore: number;
  level: number;
  levelName: string;
  lives: number;
  remainingTime: number;
  enemiesRemaining: number;
  shieldActive: boolean;
  activePowerUps: ActivePowerUpHud[];
  muted: boolean;
  toast: string | null;
  readyCountdown: number;
  levelBonus: PetchLevelBonus | null;
  summary: PetchSummary | null;
  hasSavedRun: boolean;
}

export interface PetchSavedRun {
  mode: PetchMode;
  difficulty: PetchDifficulty;
  level: number;
  score: number;
  lives: number;
  enemiesDefeated: number;
  blocksDestroyed: number;
  diamondBonuses: number;
  nextExtraLifeAt: number;
  savedAt: string;
}

export interface PetchSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
}

export interface PetchHighScore {
  id: string;
  playerName: string;
  score: number;
  levelReached: number;
  difficulty: PetchDifficulty;
  mode: PetchMode;
  date: string;
}

export interface PetchLocalStats {
  gamesPlayed: number;
  highestScore: number;
  highestLevel: number;
  totalEnemiesDefeated: number;
  totalBlocksDestroyed: number;
  totalDiamondBonuses: number;
}
