export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 720;

export const BOUNDS = {
  top: 70,
  bottom: 680,
  left: 30,
  right: 930,
} as const;

export const FIXED_DT = 1 / 120;
export const PLAYER_WIDTH = 48;
export const PLAYER_HEIGHT = 32;
export const PLAYER_SPEED = 350;
export const PLAYER_Y = 640;
export const MAX_LIVES = 5;
export const INVULNERABILITY_DURATION = 2.0;

export const SHIELD_WIDTH = 90;
export const SHIELD_HEIGHT = 50;
export const SHIELD_TILE_SIZE = 5;
export const SHIELD_COLS = SHIELD_WIDTH / SHIELD_TILE_SIZE; // 18
export const SHIELD_ROWS = SHIELD_HEIGHT / SHIELD_TILE_SIZE; // 10
export const SHIELD_COUNT = 4;
export const SHIELD_Y = 550;

export const UFO_WIDTH = 60;
export const UFO_HEIGHT = 24;
export const UFO_SPEED = 150;
export const UFO_Y = 88;
export const UFO_BONUS_SCORES = [50, 100, 150, 300] as const;

export const BOSS_WIDTH = 180;
export const BOSS_HEIGHT = 90;
export const BOSS_BASE_HEALTH = 30;
export const BOSS_SCORE = 2000;

export const MAX_PLAYER_PROJECTILES_DEFAULT = 2;
export const MAX_ENEMY_PROJECTILES = 28;
export const FORMATION_DESCENT = 20;
export const BASE_ENEMY_SPEED = 40;
export const MAX_ENEMY_SPEED = 240;
export const BASE_ENEMY_FIRE_INTERVAL = 1.5;

export type SpaceInvadersGameState =
  | 'MAIN_MENU'
  | 'MODE_SELECTION'
  | 'DIFFICULTY_SELECTION'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'PLAYER_HIT'
  | 'WAVE_COMPLETE'
  | 'BOSS_BATTLE'
  | 'GAME_OVER';

export type SpaceInvadersMode = 'CLASSIC' | 'ARCADE' | 'ENDLESS';
export type SpaceInvadersDifficulty = 'BEGINNER' | 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';

export type WeaponType =
  | 'STANDARD'
  | 'RAPID_FIRE'
  | 'DOUBLE_SHOT'
  | 'TRIPLE_SHOT'
  | 'PIERCING_LASER'
  | 'PLASMA_SHOT';

export type EnemyType = 'BASIC' | 'SCOUT' | 'ARMOURED' | 'KAMIKAZE' | 'ELITE';

export type EnemyProjectileType = 'STANDARD' | 'FAST' | 'AIMED' | 'SPREAD';

export type PowerUpType =
  | 'RAPID_FIRE'
  | 'DOUBLE_SHOT'
  | 'TRIPLE_SHOT'
  | 'SHIELD'
  | 'EXTRA_LIFE'
  | 'SLOW_ENEMIES'
  | 'PIERCING_LASER'
  | 'SCORE_MULTIPLIER';

export interface DifficultyConfig {
  id: SpaceInvadersDifficulty;
  label: string;
  enemySpeedMultiplier: number;
  enemyFireRateMultiplier: number;
  startingLives: number;
  powerUpLabel: string;
  powerUpChanceMultiplier: number;
  shieldDurability: 'FULL' | 'REDUCED';
  summary: string;
}

export const DIFFICULTY_CONFIGS: Record<SpaceInvadersDifficulty, DifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    enemySpeedMultiplier: 0.7,
    enemyFireRateMultiplier: 0.5,
    startingLives: 5,
    powerUpLabel: 'Frequent',
    powerUpChanceMultiplier: 1.6,
    shieldDurability: 'FULL',
    summary: '70% speed · 50% fire · 5 lives',
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    enemySpeedMultiplier: 0.85,
    enemyFireRateMultiplier: 0.75,
    startingLives: 4,
    powerUpLabel: 'Common',
    powerUpChanceMultiplier: 1.3,
    shieldDurability: 'FULL',
    summary: '85% speed · 75% fire · 4 lives',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    enemySpeedMultiplier: 1.0,
    enemyFireRateMultiplier: 1.0,
    startingLives: 3,
    powerUpLabel: 'Standard',
    powerUpChanceMultiplier: 1.0,
    shieldDurability: 'FULL',
    summary: '100% speed · 100% fire · 3 lives',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    enemySpeedMultiplier: 1.25,
    enemyFireRateMultiplier: 1.4,
    startingLives: 3,
    powerUpLabel: 'Rare',
    powerUpChanceMultiplier: 0.7,
    shieldDurability: 'REDUCED',
    summary: '125% speed · 140% fire · Reduced shields',
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    enemySpeedMultiplier: 1.5,
    enemyFireRateMultiplier: 1.8,
    startingLives: 2,
    powerUpLabel: 'Very rare',
    powerUpChanceMultiplier: 0.45,
    shieldDurability: 'REDUCED',
    summary: '150% speed · 180% fire · 2 lives · Reduced shields',
  },
};

export const DIFFICULTY_ORDER: SpaceInvadersDifficulty[] = [
  'BEGINNER',
  'EASY',
  'NORMAL',
  'HARD',
  'EXPERT',
];

export const MODE_META: Record<
  SpaceInvadersMode,
  { id: SpaceInvadersMode; label: string; description: string; badge: string }
> = {
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    badge: 'Traditional',
    description:
      'Original single-shot laser, 1-HP formation rows, destructible shields, bonus UFOs, and escalating speed. No power-ups or bosses.',
  },
  ARCADE: {
    id: 'ARCADE',
    label: 'Arcade',
    badge: 'Weapons & Bosses',
    description:
      'All 5 enemy types including diving Kamikaze raiders, 6 weapons, 8 power-ups, combo multipliers up to 3×, and boss battles every 5 waves.',
  },
  ENDLESS: {
    id: 'ENDLESS',
    label: 'Endless',
    badge: 'High Scores',
    description:
      'Unlimited escalating waves with power-ups, weapon upgrades, faster formations, and high-score survival pressure.',
  },
};

export const MODE_ORDER: SpaceInvadersMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];

export interface WeaponSpec {
  id: WeaponType;
  label: string;
  cooldown: number; // seconds
  maxActive: number;
  damage: number;
  speed: number;
  width: number;
  height: number;
  duration: number; // seconds, 0 = permanent
  pierce: number;
}

export const WEAPON_SPECS: Record<WeaponType, WeaponSpec> = {
  STANDARD: {
    id: 'STANDARD',
    label: 'Standard Laser',
    cooldown: 0.35,
    maxActive: 2,
    damage: 1,
    speed: 600,
    width: 4,
    height: 16,
    duration: 0,
    pierce: 1,
  },
  RAPID_FIRE: {
    id: 'RAPID_FIRE',
    label: 'Rapid Fire',
    cooldown: 0.14,
    maxActive: 8,
    damage: 1,
    speed: 680,
    width: 4,
    height: 16,
    duration: 15,
    pierce: 1,
  },
  DOUBLE_SHOT: {
    id: 'DOUBLE_SHOT',
    label: 'Double Shot',
    cooldown: 0.3,
    maxActive: 6,
    damage: 1,
    speed: 640,
    width: 4,
    height: 16,
    duration: 15,
    pierce: 1,
  },
  TRIPLE_SHOT: {
    id: 'TRIPLE_SHOT',
    label: 'Triple Shot',
    cooldown: 0.34,
    maxActive: 9,
    damage: 1,
    speed: 620,
    width: 4,
    height: 14,
    duration: 12,
    pierce: 1,
  },
  PIERCING_LASER: {
    id: 'PIERCING_LASER',
    label: 'Piercing Laser',
    cooldown: 0.32,
    maxActive: 3,
    damage: 1,
    speed: 740,
    width: 6,
    height: 22,
    duration: 10,
    pierce: 4,
  },
  PLASMA_SHOT: {
    id: 'PLASMA_SHOT',
    label: 'Plasma Shot',
    cooldown: 0.4,
    maxActive: 4,
    damage: 2,
    speed: 560,
    width: 10,
    height: 18,
    duration: 12,
    pierce: 1,
  },
};

export const POWERUP_META: Record<
  PowerUpType,
  { id: PowerUpType; label: string; shortLabel: string; color: string; duration: number }
> = {
  RAPID_FIRE: {
    id: 'RAPID_FIRE',
    label: 'Rapid Fire',
    shortLabel: 'RPF',
    color: '#38BDF8',
    duration: 15,
  },
  DOUBLE_SHOT: {
    id: 'DOUBLE_SHOT',
    label: 'Double Shot',
    shortLabel: 'DBL',
    color: '#4ADE80',
    duration: 15,
  },
  TRIPLE_SHOT: {
    id: 'TRIPLE_SHOT',
    label: 'Triple Shot',
    shortLabel: 'TRP',
    color: '#A78BFA',
    duration: 12,
  },
  SHIELD: {
    id: 'SHIELD',
    label: 'Shield',
    shortLabel: 'SHD',
    color: '#2DD4BF',
    duration: 0,
  },
  EXTRA_LIFE: {
    id: 'EXTRA_LIFE',
    label: 'Extra Life',
    shortLabel: '+1L',
    color: '#FB7185',
    duration: 0,
  },
  SLOW_ENEMIES: {
    id: 'SLOW_ENEMIES',
    label: 'Slow Enemies',
    shortLabel: 'SLW',
    color: '#60A5FA',
    duration: 10,
  },
  PIERCING_LASER: {
    id: 'PIERCING_LASER',
    label: 'Piercing Laser',
    shortLabel: 'PRC',
    color: '#F472B6',
    duration: 10,
  },
  SCORE_MULTIPLIER: {
    id: 'SCORE_MULTIPLIER',
    label: '2× Score',
    shortLabel: '2×',
    color: '#FBBF24',
    duration: 15,
  },
};

export const ENEMY_STATS: Record<
  EnemyType,
  { health: number; score: number; width: number; height: number; color: string; label: string }
> = {
  BASIC: {
    health: 1,
    score: 10,
    width: 38,
    height: 28,
    color: '#34D399',
    label: 'Basic',
  },
  SCOUT: {
    health: 1,
    score: 20,
    width: 32,
    height: 24,
    color: '#38BDF8',
    label: 'Scout',
  },
  ARMOURED: {
    health: 2,
    score: 30,
    width: 42,
    height: 30,
    color: '#FBBF24',
    label: 'Armoured',
  },
  KAMIKAZE: {
    health: 1,
    score: 40,
    width: 34,
    height: 28,
    color: '#FB7185',
    label: 'Kamikaze',
  },
  ELITE: {
    health: 3,
    score: 50,
    width: 44,
    height: 32,
    color: '#C084FC',
    label: 'Elite',
  },
};

export interface PlayerEntity {
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  speed: number;
  lives: number;
  weapon: WeaponType;
  weaponTimer: number;
  fireCooldown: number;
  invulnerableTimer: number;
  shieldActive: boolean;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  tilt: number; // -1..1 visual banking
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  row: number;
  col: number;
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  score: number;
  alive: boolean;
  animationFrame: number;
  flashTimer: number;
  diving: boolean;
  diveVx: number;
  diveVy: number;
  summoned?: boolean;
}

export interface ProjectileEntity {
  id: number;
  owner: 'PLAYER' | 'ENEMY';
  weaponType: WeaponType | EnemyProjectileType;
  x: number; // center x
  y: number; // center y
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  damage: number;
  pierceRemaining: number;
  hitIds: Set<string>;
  active: boolean;
}

export interface ShieldEntity {
  id: number;
  x: number; // left x
  y: number; // top y
  width: number;
  height: number;
  tileSize: number;
  cols: number;
  rows: number;
  tiles: Uint8Array; // hp per 5x5 tile (0 = destroyed, 1..2 = intact)
  maxTileHp: number;
}

export interface UfoEntity {
  active: boolean;
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  dir: 1 | -1;
  speed: number;
  bonusScore: number;
}

export interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  x: number; // center x
  y: number; // center y
  vy: number;
  size: number;
  duration: number;
  active: boolean;
  pulse: number;
}

export interface BossEntity {
  active: boolean;
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  vx: number;
  health: number;
  maxHealth: number;
  phase: 1 | 2 | 3;
  attackTimer: number;
  patternIndex: number;
  flashTimer: number;
  warningTimer: number;
  level: number;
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

export interface WaveConfig {
  waveNumber: number;
  rows: number;
  cols: number;
  horizontalSpacing: number;
  verticalSpacing: number;
  enemySpeed: number;
  enemyFireInterval: number;
  enemyProjectileSpeed: number;
  powerUpDropChance: number;
  bossWave: boolean;
  themeIndex: number;
  label: string;
}

export interface ActivePowerUpHud {
  type: PowerUpType;
  label: string;
  color: string;
  remaining: number;
  duration: number;
}

export interface SpaceInvadersSummary {
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  waveReached: number;
  enemiesDestroyed: number;
  ufosDestroyed: number;
  bossesDefeated: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number;
  playtimeSeconds: number;
  mode: SpaceInvadersMode;
  difficulty: SpaceInvadersDifficulty;
  reason: 'lives' | 'invasion';
}

export interface SpaceInvadersHudSnapshot {
  state: SpaceInvadersGameState;
  mode: SpaceInvadersMode;
  difficulty: SpaceInvadersDifficulty;
  score: number;
  highScore: number;
  wave: number;
  lives: number;
  enemiesRemaining: number;
  weapon: WeaponType;
  weaponTimer: number;
  shieldActive: boolean;
  activePowerUps: ActivePowerUpHud[];
  combo: number;
  comboMultiplier: number;
  bossHealth: number;
  bossMaxHealth: number;
  bossPhase: 1 | 2 | 3 | 0;
  muted: boolean;
  toast: string | null;
  readyCountdown: number;
  waveBonus: number;
  summary: SpaceInvadersSummary | null;
  autoFire: boolean;
}

export interface SpaceInvadersSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  autoFire: boolean;
  controlSensitivity: number; // 0.5..1.8
}

export interface SpaceInvadersHighScore {
  id: string;
  playerName: string;
  score: number;
  waveReached: number;
  difficulty: SpaceInvadersDifficulty;
  mode: SpaceInvadersMode;
  date: string;
}

export interface SpaceInvadersLocalStats {
  gamesPlayed: number;
  highestScore: number;
  highestWave: number;
  totalEnemiesDestroyed: number;
  totalUfosDestroyed: number;
  totalBossesDefeated: number;
  totalShotsFired: number;
  totalShotsHit: number;
  totalPlaytimeSeconds: number;
}
