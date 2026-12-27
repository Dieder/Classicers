import type { BossHudSnapshot } from './bosses/types';
export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
export const FIXED_DT = 1 / 120;

export const PADDLE_DEFAULT_WIDTH = 120;
export const PADDLE_HEIGHT = 18;
export const PADDLE_SPEED = 650;
export const PADDLE_BOTTOM_OFFSET = 50;
export const PADDLE_Y = LOGICAL_HEIGHT - PADDLE_BOTTOM_OFFSET - PADDLE_HEIGHT / 2;

export const BALL_RADIUS = 9;
export const BALL_INITIAL_SPEED = 350;
export const BALL_MAX_SPEED = 800;
export const MAX_BOUNCE_ANGLE_RAD = (65 * Math.PI) / 180;
export const MAX_ACTIVE_BALLS = 10;
export const STARTING_LIVES = 3;
export const MAX_LIVES = 5;
export const POWERUP_FALL_SPEED = 155;
export const POWERUP_DROP_CHANCE = 0.15;

export type BreakoutGameMode = 'adventure' | 'classic';

export type HintDifficulty = 'beginner' | 'easy' | 'normal' | 'hard' | 'expert';

export type BreakoutStateName =
  | 'MAIN_MENU'
  | 'LEVEL_SELECT'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'LIFE_LOST'
  | 'LEVEL_COMPLETE'
  | 'LEVEL_FAILED'
  | 'GAME_OVER'
  | 'GAME_WON';

export type BrickType =
  | 'normal'
  | 'strong'
  | 'reinforced'
  | 'indestructible'
  | 'explosive'
  | 'bonus'
  | 'ice'
  | 'reinforced_ice'
  | 'moving_ice'
  | 'line_bomb'
  | 'column_bomb'
  | 'fire'
  | 'invisible'
  | 'split';

export type BallVariant = 'white' | 'red' | 'blue' | 'green';

export type PowerUpType =
  | 'expand_paddle'
  | 'shrink_paddle'
  | 'slow_ball'
  | 'fast_ball'
  | 'multi_ball'
  | 'extra_life'
  | 'laser_paddle'
  | 'sticky_paddle'
  | 'shield'
  | 'fireball'
  | 'magnet_paddle'
  | 'mega_bomb'
  | 'time_freeze';

export type TimedPowerUpType = Exclude<
  PowerUpType,
  'multi_ball' | 'extra_life' | 'shield' | 'mega_bomb'
>;

export interface ActiveEffect {
  type: TimedPowerUpType;
  remaining: number;
  duration: number;
}

export interface Ball {
  id: string;
  x: number;
  y: number;
  radius: number;
  velocityX: number;
  velocityY: number;
  speed: number;
  active: boolean;
  attachedToPaddle: boolean;
  attachOffsetX: number;
  variant: BallVariant;
  firePierceRemaining: number;
  trail: { x: number; y: number }[];
}

export interface Paddle {
  x: number;
  y: number;
  width: number;
  baseWidth: number;
  height: number;
  speed: number;
  glowTimer: number;
  laserCooldown: number;
  slowTimer: number;
  frozenShrinkTimer: number;
}

export interface Brick {
  id: string;
  type: BrickType;
  x: number;
  y: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  score: number;
  color: string;
  destructible: boolean;
  hitFlash: number;
  row: number;
  col: number;
  destroyed?: boolean;
  wasIce?: boolean;
  isMoving?: boolean;
  moveRange?: number;
  moveSpeed?: number;
  moveDir?: 1 | -1;
  vx?: number;
  revealed?: boolean;
  explosionRadius?: number;
}

export interface BossShieldSegment {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  minX: number;
  maxX: number;
  dir: 1 | -1;
  active: boolean;
  color: string;
}

export interface BossProjectile {
  id: string;
  kind: 'stone' | 'ice';
  x: number;
  y: number;
  radius: number;
  vy: number;
  active: boolean;
}

export interface BossEntity {
  kind: 'stone_guardian' | 'ice_monster';
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  speed: number;
  dir: 1 | -1;
  minX: number;
  maxX: number;
  vulnerable: boolean;
  hitFlash: number;
  attackTimer: number;
  shieldSpawnTimer: number;
  ballSlowTimer: number;
  damageCooldowns: Map<string, number>;
  shields: BossShieldSegment[];
}

export interface FallingPowerUp {
  id: string;
  type: PowerUpType;
  x: number;
  y: number;
  width: number;
  height: number;
  velocityY: number;
  active: boolean;
}

export interface LaserBolt {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  velocityY: number;
  active: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  large?: boolean;
}

export interface LevelBrickSpec {
  type: BrickType;
  row: number;
  col: number;
  color?: string;
}

export type LevelTheme =
  | 'classic'
  | 'emerald'
  | 'midnight'
  | 'amber'
  | 'crimson'
  | 'frozen';

export interface LevelDefinition {
  id: number;
  name: string;
  difficulty: 'Easy' | 'Normal' | 'Medium' | 'Hard' | 'Expert' | 'Final';
  ballSpeed: number;
  theme: LevelTheme;
  powerUpDropChance: number;
  cols: number;
  bricks: LevelBrickSpec[];
}

export type AdventureObjectiveType =
  | 'DESTROY_ALL_BRICKS'
  | 'NO_LIFE_LOST'
  | 'FINISH_WITHIN_SECONDS'
  | 'MIN_TIME_REMAINING'
  | 'DESTROY_WITH_MULTIBALL'
  | 'TRIGGER_BOMBS'
  | 'DESTROY_BY_EXPLOSION'
  | 'CHAIN_REACTION'
  | 'DESTROY_ICE_BY_EXPLOSION'
  | 'DESTROY_MOVING_ICE'
  | 'DEFEAT_BOSS';

export interface AdventureObjective {
  id: string;
  type: AdventureObjectiveType;
  label: string;
  target: number;
  minimumChainLength?: number;
  required: boolean;
}

export interface AdventureLevelPowerUpConfig {
  enabled: boolean;
  dropChance: number;
  multiBall: boolean;
  fireball: boolean;
  laser: boolean;
  magnet: boolean;
  timeFreeze: boolean;
  megaBomb: boolean;
  guaranteedMultiBallRow?: number;
}

export interface AdventureLevelDefinition {
  id: number;
  name: string;
  world: 1 | 2 | 3;
  worldName: string;
  theme: 'classic' | 'frozen';
  ballSpeed: number;
  paddleWidth: number;
  timeLimitSeconds: number | null;
  maxBalls: number;
  cols: number;
  levelBonus: number;
  introText: string;
  firstBombTip?: string;
  bricks: LevelBrickSpec[];
  powerUps: AdventureLevelPowerUpConfig;
  explosions: {
    enabled: boolean;
    radius: 1 | 2 | 3;
    chainReactions: boolean;
  };
  snowstorm?: {
    enabled: boolean;
    intervalSeconds: number;
    freezeCount: number;
  };
  boss?: {
    kind: 'stone_guardian' | 'ice_monster';
    name: string;
    maxHp: number;
    ballDamage: number;
    fireballDamage: number;
    explosionDamage: number;
    laserDamage: number;
  };
  objectives: AdventureObjective[];
}

export interface ObjectiveProgress {
  id: string;
  label: string;
  current: number;
  target: number;
  completed: boolean;
  required: boolean;
}

export interface AdventureProgress {
  unlockedLevel: number;
  starsByLevel: Record<number, number>;
  bestScoreByLevel: Record<number, number>;
  world2Unlocked: boolean;
  world3Unlocked: boolean;
}

export type SensitivityOption = 'low' | 'medium' | 'high';

export interface BreakoutSettings {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  masterVolume: number; // 0..100
  musicVolume: number; // 0..100
  sfxVolume: number; // 0..100
  muted: boolean;
  particlesEnabled: boolean;
  screenShakeEnabled: boolean;
  ballTrailEnabled: boolean;
  sensitivity: SensitivityOption;
  highContrast: boolean;
  hintDifficulty: HintDifficulty;
}

export interface BreakoutHighScore {
  id: string;
  playerName: string;
  score: number;
  level: number;
  date: string;
  mode?: BreakoutGameMode;
}

export interface BreakoutLocalStats {
  lastCompletedLevel: number;
  totalGamesPlayed: number;
  highestScore: number;
  totalBricksDestroyed: number;
}

export interface BreakoutHudSnapshot {
  mode: BreakoutGameMode;
  state: BreakoutStateName;
  score: number;
  lives: number;
  level: number;
  levelName: string;
  world: number;
  worldName: string;
  totalLevels: number;
  combo: number;
  comboMultiplier: number;
  bricksRemaining: number;
  activeBalls: number;
  maxBalls: number;
  shieldActive: boolean;
  activeEffects: ActiveEffect[];
  lastLevelBonus: number;
  lastLifeBonus: number;
  bricksDestroyedThisRun: number;
  isNewHighScore: boolean;
  timeRemaining: number | null;
  timeElapsed: number;
  timeLimit: number | null;
  chainBanner: string | null;
  noticeBanner: string | null;
  introText: string | null;
  snowstormActive: boolean;
  frozenWorldComplete: boolean;
  boss: BossHudSnapshot | null;
  objectives: ObjectiveProgress[];
  starsEarned: number;
  bestStarsForLevel: number;
  paddleSlowed: boolean;
  paddleFrozen: boolean;
}

export interface PowerUpMeta {
  type: PowerUpType;
  label: string;
  short: string;
  color: string;
  duration: number;
  description: string;
}

export const POWERUP_CATALOG: Record<PowerUpType, PowerUpMeta> = {
  expand_paddle: {
    type: 'expand_paddle',
    label: 'Expand',
    short: 'EXP',
    color: '#22D3EE',
    duration: 15,
    description: 'Paddle 50% breder',
  },
  shrink_paddle: {
    type: 'shrink_paddle',
    label: 'Shrink',
    short: 'SHR',
    color: '#F43F5E',
    duration: 10,
    description: 'Paddle 30% smaller',
  },
  slow_ball: {
    type: 'slow_ball',
    label: 'Slow Ball',
    short: 'SLO',
    color: '#60A5FA',
    duration: 12,
    description: 'Bal 30% langzamer',
  },
  fast_ball: {
    type: 'fast_ball',
    label: 'Fast Ball',
    short: 'FST',
    color: '#FB923C',
    duration: 10,
    description: 'Bal 30% sneller',
  },
  multi_ball: {
    type: 'multi_ball',
    label: 'Multi-Ball',
    short: 'x3',
    color: '#C084FC',
    duration: 0,
    description: '2 extra ballen (tot levelmax)',
  },
  extra_life: {
    type: 'extra_life',
    label: 'Extra Life',
    short: '+1',
    color: '#4ADE80',
    duration: 0,
    description: '+1 leven (max 5)',
  },
  laser_paddle: {
    type: 'laser_paddle',
    label: 'Laser',
    short: 'LSR',
    color: '#FACC15',
    duration: 15,
    description: 'Schiet dubbele lasers met Spatie/klik',
  },
  sticky_paddle: {
    type: 'sticky_paddle',
    label: 'Sticky',
    short: 'STK',
    color: '#2DD4BF',
    duration: 15,
    description: 'Bal blijft plakken op de paddle',
  },
  shield: {
    type: 'shield',
    label: 'Shield',
    short: 'SHD',
    color: '#38BDF8',
    duration: 0,
    description: 'Vangt eenmaal een verloren bal op',
  },
  fireball: {
    type: 'fireball',
    label: 'Fireball',
    short: 'FIR',
    color: '#EF4444',
    duration: 10,
    description: 'Rode vuurbal doorboort 1 steen & 2× boss-schade',
  },
  magnet_paddle: {
    type: 'magnet_paddle',
    label: 'Magnet',
    short: 'MAG',
    color: '#F472B6',
    duration: 12,
    description: 'Paddle trekt vallende ballen licht aan',
  },
  mega_bomb: {
    type: 'mega_bomb',
    label: 'Mega Bomb',
    short: 'BMB',
    color: '#FB923C',
    duration: 0,
    description: 'Vernietigt direct een grote groep stenen',
  },
  time_freeze: {
    type: 'time_freeze',
    label: 'Time Freeze',
    short: 'FRZ',
    color: '#7DD3FC',
    duration: 8,
    description: 'Bevriest bewegende stenen & projectielen',
  },
};

export const CHAIN_BONUS_BY_LENGTH: Record<number, number> = {
  2: 500,
  3: 1000,
  4: 1750,
};

export function getChainBonusPoints(chainLength: number): number {
  if (chainLength >= 5) return 3000;
  return CHAIN_BONUS_BY_LENGTH[chainLength] ?? 0;
}

export const BALL_VARIANT_COLORS: Record<BallVariant, { fill: string; glow: string; trail: string }> = {
  white: { fill: '#FFFFFF', glow: '#BAE6FD', trail: 'rgba(226, 232, 240,' },
  red: { fill: '#FCA5A5', glow: '#EF4444', trail: 'rgba(248, 113, 113,' },
  blue: { fill: '#93C5FD', glow: '#3B82F6', trail: 'rgba(96, 165, 250,' },
  green: { fill: '#86EFAC', glow: '#22C55E', trail: 'rgba(74, 222, 128,' },
};
