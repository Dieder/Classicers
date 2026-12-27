export const LOGICAL_WIDTH = 768;
export const LOGICAL_HEIGHT = 896;

export const PLAYFIELD = {
  top: 76,
  bottom: 846,
  left: 24,
  right: 744,
} as const;

export const FIXED_DT = 1 / 120;

export const PLAYER_WIDTH = 40;
export const DUAL_PLAYER_WIDTH = 80;
export const PLAYER_HEIGHT = 32;
export const PLAYER_SPEED = 350;
export const PLAYER_Y = 816;
export const MAX_LIVES = 5;
export const INVULNERABILITY_DURATION = 2.0;

export const STANDARD_SHOT_WIDTH = 4;
export const STANDARD_SHOT_HEIGHT = 14;
export const STANDARD_SHOT_SPEED = 650;
export const STANDARD_FIRE_COOLDOWN = 0.18;
export const STANDARD_MAX_SHOTS = 2;
export const DUAL_MAX_SHOTS = 4;

export const ENEMY_SHOT_SPEED_BASE = 250;
export const ENEMY_SHOT_WIDTH = 5;
export const ENEMY_SHOT_HEIGHT = 12;
export const MAX_ENEMY_PROJECTILES = 22;

export const TRACTOR_BEAM_DURATION = 4.0;
export const TRACTOR_BEAM_WIDTH = 80;
export const CAPTURE_PULL_DURATION = 1.5;

export const FORMATION_SWAY_RANGE = 40;
export const FORMATION_SWAY_PERIOD = 3.0;

export const CHALLENGING_ENEMY_SCORE = 100;
export const CHALLENGING_GROUP_BONUS = 1000;
export const CHALLENGING_PERFECT_BONUS = 10000;

export type GalagaGameState =
  | 'MAIN_MENU'
  | 'MODE_SELECTION'
  | 'DIFFICULTY_SELECTION'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'PLAYER_DYING'
  | 'PLAYER_CAPTURED'
  | 'FIGHTER_RESCUE'
  | 'STAGE_COMPLETE'
  | 'CHALLENGING_STAGE'
  | 'GAME_OVER';

export type PlayerModeState = 'SINGLE' | 'CAPTURING' | 'DUAL' | 'DYING';

export type EnemyBehaviorState =
  | 'ENTERING'
  | 'FORMATION'
  | 'DIVING'
  | 'RETURNING'
  | 'CAPTURING'
  | 'CARRYING_FIGHTER'
  | 'DESTROYED';

export type GalagaMode = 'CLASSIC' | 'ARCADE' | 'ENDLESS';
export type GalagaDifficulty = 'BEGINNER' | 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';

export type EnemyType =
  | 'BEE'
  | 'BUTTERFLY'
  | 'BOSS_GALAGA'
  | 'ARMOURED'
  | 'FAST'
  | 'SPLITTER'
  | 'MINI_BEE'
  | 'SHIELDED';

export type EnemyProjectileType = 'STANDARD' | 'AIMED' | 'SPREAD' | 'FAST';

export type WeaponType = 'STANDARD' | 'RAPID_FIRE' | 'TRIPLE_SHOT' | 'PIERCING_LASER';

export type PowerUpType =
  | 'RAPID_FIRE'
  | 'TRIPLE_SHOT'
  | 'SHIELD'
  | 'SLOW_MOTION'
  | 'EXTRA_LIFE'
  | 'SCORE_MULTIPLIER'
  | 'PIERCING_LASER';

export interface DifficultyConfig {
  id: GalagaDifficulty;
  label: string;
  enemySpeedMultiplier: number;
  attackFrequencyMultiplier: number;
  attackInterval: number;
  startingLives: number;
  summary: string;
}

export const DIFFICULTY_CONFIGS: Record<GalagaDifficulty, DifficultyConfig> = {
  BEGINNER: {
    id: 'BEGINNER',
    label: 'Beginner',
    enemySpeedMultiplier: 0.7,
    attackFrequencyMultiplier: 0.6,
    attackInterval: 4.0,
    startingLives: 5,
    summary: '70% speed · 60% attack · 5 lives',
  },
  EASY: {
    id: 'EASY',
    label: 'Easy',
    enemySpeedMultiplier: 0.85,
    attackFrequencyMultiplier: 0.8,
    attackInterval: 3.0,
    startingLives: 4,
    summary: '85% speed · 80% attack · 4 lives',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    enemySpeedMultiplier: 1.0,
    attackFrequencyMultiplier: 1.0,
    attackInterval: 2.5,
    startingLives: 3,
    summary: '100% speed · 100% attack · 3 lives',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    enemySpeedMultiplier: 1.25,
    attackFrequencyMultiplier: 1.4,
    attackInterval: 1.8,
    startingLives: 3,
    summary: '125% speed · 140% attack · 3 lives',
  },
  EXPERT: {
    id: 'EXPERT',
    label: 'Expert',
    enemySpeedMultiplier: 1.5,
    attackFrequencyMultiplier: 1.8,
    attackInterval: 1.2,
    startingLives: 2,
    summary: '150% speed · 180% attack · 2 lives',
  },
};

export const DIFFICULTY_ORDER: GalagaDifficulty[] = [
  'BEGINNER',
  'EASY',
  'NORMAL',
  'HARD',
  'EXPERT',
];

export const MODE_META: Record<
  GalagaMode,
  { id: GalagaMode; label: string; badge: string; description: string }
> = {
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    badge: '1981 Authentic',
    description:
      '40-enemy formation (4 Boss Galaga, 16 Butterflies, 20 Bees), curved entry paths, tractor-beam capture, Dual Fighter rescue, and Challenging Stages. No power-ups.',
  },
  ARCADE: {
    id: 'ARCADE',
    label: 'Arcade',
    badge: 'Power-Ups & Combos',
    description:
      'Adds Armoured, Fast, Splitter, and Shielded aliens, 7 power-ups, Rapid/Triple/Piercing weapons, and combo multipliers up to 3×.',
  },
  ENDLESS: {
    id: 'ENDLESS',
    label: 'Endless',
    badge: 'Escalating Waves',
    description:
      'Unlimited stages with randomized formations, faster diving squadrons, optional power-ups, and high-score survival.',
  },
};

export const MODE_ORDER: GalagaMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];

export const ENEMY_META: Record<
  EnemyType,
  {
    label: string;
    health: number;
    formationScore: number;
    divingScore: number;
    width: number;
    height: number;
    primary: string;
    secondary: string;
  }
> = {
  BEE: {
    label: 'Bee',
    health: 1,
    formationScore: 50,
    divingScore: 100,
    width: 34,
    height: 30,
    primary: '#38BDF8',
    secondary: '#FDE047',
  },
  BUTTERFLY: {
    label: 'Butterfly',
    health: 1,
    formationScore: 80,
    divingScore: 160,
    width: 36,
    height: 30,
    primary: '#F87171',
    secondary: '#F8FAFC',
  },
  BOSS_GALAGA: {
    label: 'Boss Galaga',
    health: 2,
    formationScore: 150,
    divingScore: 400,
    width: 44,
    height: 38,
    primary: '#22C55E',
    secondary: '#38BDF8',
  },
  ARMOURED: {
    label: 'Armoured Alien',
    health: 3,
    formationScore: 180,
    divingScore: 360,
    width: 42,
    height: 34,
    primary: '#F59E0B',
    secondary: '#FEF08A',
  },
  FAST: {
    label: 'Fast Alien',
    health: 1,
    formationScore: 120,
    divingScore: 240,
    width: 30,
    height: 26,
    primary: '#E879F9',
    secondary: '#FAE8FF',
  },
  SPLITTER: {
    label: 'Splitter Alien',
    health: 1,
    formationScore: 140,
    divingScore: 260,
    width: 38,
    height: 32,
    primary: '#2DD4BF',
    secondary: '#CCFBF1',
  },
  MINI_BEE: {
    label: 'Mini Bee',
    health: 1,
    formationScore: 60,
    divingScore: 100,
    width: 24,
    height: 20,
    primary: '#5EEAD4',
    secondary: '#FDE047',
  },
  SHIELDED: {
    label: 'Shielded Alien',
    health: 2,
    formationScore: 160,
    divingScore: 320,
    width: 40,
    height: 34,
    primary: '#818CF8',
    secondary: '#E0E7FF',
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
  SLOW_MOTION: {
    id: 'SLOW_MOTION',
    label: 'Slow Motion',
    shortLabel: 'SLW',
    color: '#60A5FA',
    duration: 10,
  },
  EXTRA_LIFE: {
    id: 'EXTRA_LIFE',
    label: 'Extra Life',
    shortLabel: '+1L',
    color: '#FB7185',
    duration: 0,
  },
  SCORE_MULTIPLIER: {
    id: 'SCORE_MULTIPLIER',
    label: '2× Score',
    shortLabel: '2×',
    color: '#FBBF24',
    duration: 15,
  },
  PIERCING_LASER: {
    id: 'PIERCING_LASER',
    label: 'Piercing Laser',
    shortLabel: 'PRC',
    color: '#F472B6',
    duration: 10,
  },
};

export interface Point2D {
  x: number;
  y: number;
}

export interface BezierPath {
  id: string;
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
  duration: number;
}

export interface PlayerEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  lives: number;
  modeState: PlayerModeState;
  weapon: WeaponType;
  weaponTimer: number;
  fireCooldown: number;
  invulnerableTimer: number;
  shieldActive: boolean;
  muzzleFlashTimer: number;
  tilt: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  state: EnemyBehaviorState;
  formationRow: number;
  formationCol: number;
  homeX: number;
  homeY: number;
  rotation: number;
  animFrame: number;
  flashTimer: number;
  pathQueue: BezierPath[];
  pathProgress: number;
  entryDelay: number;
  fireTimer: number;
  tractorBeamAvailable: boolean;
  tractorBeamActive: boolean;
  tractorBeamTimer: number;
  capturePhase: 'NONE' | 'DESCENDING' | 'BEAMING' | 'PULLING' | 'RETURNING';
  captureTargetX: number;
  captureTargetY: number;
  carryingFighterId: number | null;
  escortCountOnDive: number;
  challengingGroup?: number;
  shieldCycleTimer: number;
  shieldUp: boolean;
  diveExitOut?: boolean;
}

export interface CapturedFighterEntity {
  id: number;
  x: number;
  y: number;
  state: 'PULLING' | 'CARRIED' | 'RESCUING' | 'DESTROYED';
  captorId: number;
  rotation: number;
  pullTimer: number;
  startX: number;
  startY: number;
}

export interface ProjectileEntity {
  id: number;
  owner: 'PLAYER' | 'ENEMY';
  kind: WeaponType | EnemyProjectileType;
  x: number;
  y: number;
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

export interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  vy: number;
  size: number;
  pulse: number;
  active: boolean;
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

export interface ChallengingResult {
  stage: number;
  destroyed: number;
  total: number;
  accuracy: number;
  perfectGroups: number;
  groupBonus: number;
  perfectBonus: number;
  totalBonus: number;
}

export interface ActivePowerUpHud {
  type: PowerUpType;
  label: string;
  color: string;
  remaining: number;
  duration: number;
}

export interface GalagaSummary {
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  stageReached: number;
  enemiesDestroyed: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number;
  fightersCaptured: number;
  fightersRescued: number;
  challengingCompleted: number;
  perfectChallenging: number;
  playtimeSeconds: number;
  mode: GalagaMode;
  difficulty: GalagaDifficulty;
}

export interface GalagaHudSnapshot {
  state: GalagaGameState;
  playerState: PlayerModeState;
  mode: GalagaMode;
  difficulty: GalagaDifficulty;
  score: number;
  highScore: number;
  stage: number;
  lives: number;
  isChallengingStage: boolean;
  enemiesRemaining: number;
  weapon: WeaponType;
  weaponTimer: number;
  shieldActive: boolean;
  dualFighterActive: boolean;
  activePowerUps: ActivePowerUpHud[];
  combo: number;
  comboMultiplier: number;
  muted: boolean;
  toast: string | null;
  readyCountdown: number;
  challengingResult: ChallengingResult | null;
  summary: GalagaSummary | null;
}

export interface GalagaSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  autoFire: boolean;
  controlSensitivity: number;
}

export interface GalagaHighScore {
  id: string;
  playerName: string;
  score: number;
  stageReached: number;
  difficulty: GalagaDifficulty;
  mode: GalagaMode;
  accuracy: number;
  date: string;
}

export interface GalagaLocalStats {
  gamesPlayed: number;
  highestScore: number;
  highestStage: number;
  totalEnemiesDestroyed: number;
  totalShotsFired: number;
  totalShotsHit: number;
  totalFightersCaptured: number;
  totalFightersRescued: number;
  totalChallengingCompleted: number;
  totalPerfectChallenging: number;
  totalPlaytimeSeconds: number;
}
