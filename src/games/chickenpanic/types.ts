export type GamePhase =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'levelcomplete'
  | 'victory';

export type DifficultyId = 'EASY' | 'NORMAL' | 'HARD' | 'CHAOS';

export type ChickenSkinId =
  | 'classic'
  | 'ninja'
  | 'disco'
  | 'pirate'
  | 'robot'
  | 'super'
  | 'grandpa';

export type ObstacleKind =
  | 'fence'
  | 'haybale'
  | 'scarecrow'
  | 'windmill'
  | 'bucket'
  | 'crow'
  | 'tractor'
  | 'barndoor'
  | 'pitchfork'
  | 'stormcloud'
  | 'umbrella'
  | 'flyingpig'
  | 'balloon'
  | 'conveyor'
  | 'satellite'
  | 'asteroid';

export type CollectibleKind =
  | 'corn'
  | 'rainbow_corn'
  | 'golden_feather'
  | 'super_seed'
  | 'egg_basket'
  | 'turbo_pepper'
  | 'egg_upgrade';

export type EggKind = 'normal' | 'double' | 'golden' | 'bouncy' | 'explosive' | 'drill';

export type BossKind = 'angry_rooster' | 'mega_rooster';

export type HumorEventKind = 'cow' | 'pilot_pig' | 'farmer' | 'giant_egg' | 'banner';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  description: string;
  speedMultiplier: number;
  spawnRateMultiplier: number;
  gravityMultiplier: number;
  lives: number;
  scoreMultiplier: number;
  bossHpMultiplier: number;
}

export interface LevelPalette {
  skyTop: number;
  skyBottom: number;
  fog: number;
  ground: number;
  hillNear: number;
  hillFar: number;
  sun: number;
  accent: number;
}

export interface LevelConfig {
  id: number;
  name: string;
  subtitle: string;
  environment: 'sunny' | 'windmill' | 'barnyard' | 'storm' | 'rooster' | 'city' | 'windy' | 'factory' | 'space' | 'chaos';
  targetDistance: number;
  baseSpeed: number;
  spawnInterval: number;
  gravityScale: number;
  windStrength: number;
  obstacles: ObstacleKind[];
  palette: LevelPalette;
  boss?: BossKind;
  hasRain?: boolean;
  isSpace?: boolean;
  isNight?: boolean;
  starThresholds: [number, number, number];
}

export interface ChickenSkinConfig {
  id: ChickenSkinId;
  name: string;
  tagline: string;
  abilityLabel: string;
  bodyColor: number;
  wingColor: number;
  combColor: number;
  beakColor: number;
  feetColor: number;
  accentColor: number;
  unlockRequirement: string;
  unlockStat?: {
    type: 'default' | 'score' | 'corn' | 'eggs' | 'level' | 'boss' | 'panic';
    value: number;
  };
  perk: {
    extraEggAmmo?: number;
    flapBoost?: number;
    panicGainMult?: number;
    scoreMult?: number;
    turboDrainMult?: number;
    gravityMult?: number;
    startingLivesBonus?: number;
    steerMult?: number;
    defaultEggKind?: EggKind;
    comboTimerBonus?: number;
  };
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  badgeColor: string;
}

export interface AchievementProgressInput {
  totalDistance: number;
  totalCorn: number;
  totalEggsHit: number;
  completedLevelWithoutHit: boolean;
  triggeredPanicMode: boolean;
  defeatedBosses: BossKind[];
  reachedSpace: boolean;
  completedGame: boolean;
}

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  baseY: number;
  phase: number;
  destructible: boolean;
  hp: number;
  broken: boolean;
  nearMissed: boolean;
  isDangerous: boolean;
  spinSpeed: number;
  // Dramatic interaction state
  wobbleAmp: number;
  passed: boolean;
  swoopTargetY: number | null;
  zapTimer: number;
  zapWarning: boolean;
  zapActive: boolean;
  splitHalf?: boolean;
}

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  x: number;
  y: number;
  radius: number;
  phase: number;
  collected: boolean;
  eggUpgradeKind?: EggKind;
}

export interface EggEntity {
  id: number;
  kind: EggKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  active: boolean;
  bouncesLeft: number;
  pierceLeft: number;
  hitIds: number[];
}

export interface ProjectileEntity {
  id: number;
  kind: 'feather_dart' | 'laser' | 'gear';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  active: boolean;
}

export interface HumorEntity {
  id: number;
  kind: HumorEventKind;
  x: number;
  y: number;
  vx: number;
  phase: number;
  bannerText?: string;
  angryTimer?: number;
}

export interface BossState {
  kind: BossKind;
  name: string;
  x: number;
  y: number;
  targetY: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  attackTimer: number;
  telegraphTimer: number;
  attackType: 'charge' | 'barrage' | 'laser' | 'idle';
  weakPointOffsetY: number;
  hitFlash: number;
  defeated: boolean;
  defeatTimer: number;
}

export interface ParticleState {
  active: boolean;
  kind: 'feather' | 'yolk' | 'confetti' | 'spark' | 'smoke' | 'dust';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRot: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

export interface ChickenState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tilt: number;
  wobble: number;
  wingAngle: number;
  wingVelocity: number;
  squashX: number;
  squashY: number;
  scaredLevel: number; // 0..1
  beakOpen: number; // 0..1
  happyTimer: number;
  strainTimer: number;
  hurtSpinTimer: number;
  invincibleTimer: number;
  turboActive: boolean;
  turboEnergy: number; // 0..100
  superSeedTimer: number;
  goldenFeatherTimer: number;
  panicModeTimer: number;
  panicMeter: number; // 0..100
  eggAmmo: number;
  maxEggAmmo: number;
  eggCooldown: number;
  activeEggUpgrade: EggKind;
  eggUpgradeTimer: number;
  lives: number;
  maxLives: number;
  lowSkimTime: number;
  wasDangerouslyLow: boolean;
}

export interface MiniMission {
  id: string;
  kind: 'corn' | 'smash' | 'low_skim' | 'near_miss' | 'panic';
  title: string;
  progress: number;
  target: number;
  timeRemaining: number;
  duration: number;
  rewardLabel: string;
  completed: boolean;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  ttl: number;
}

export interface ControlInput {
  flapPulse: boolean;
  flapStrength: number; // 0.5..1.6
  steer: number; // -1..1
  eggPulse: boolean;
  turboActive: boolean;
  pausePulse: boolean;
}

export interface GestureSnapshot {
  enabled: boolean;
  status: 'off' | 'loading' | 'ready' | 'no-camera' | 'error';
  message: string;
  confidence: number;
  handsDetected: number;
  activeGesture: 'none' | 'flapping' | 'steering' | 'egg' | 'turbo' | 'pause';
  flapRate: number;
  steerValue: number;
  fistHold: number;
  turboHold: number;
  pauseHold: number;
  lastWristY: number | null;
  handDetectedAt: number;
}

export interface CalibrationData {
  neutralY: number;
  flapAmplitude: number;
  fistThreshold: number;
  turboHeightY: number;
  calibrated: boolean;
}

export interface GameSettings {
  sfxVolume: number;
  musicVolume: number;
  difficulty: DifficultyId;
  handTrackingEnabled: boolean;
  showWebcamPreview: boolean;
  flapSensitivity: number; // 0.5..2.0
  steeringSensitivity: number; // 0.5..2.0
  showDebugOverlay: boolean;
  selectedSkin: ChickenSkinId;
  calibration: CalibrationData;
}

export interface GameStats {
  highScore: number;
  bestLevel: number;
  levelStars: Record<number, number>;
  levelBestScores: Record<number, number>;
  totalCorn: number;
  totalEggsHit: number;
  totalDistance: number;
  totalRuns: number;
  unlockedAchievements: string[];
  defeatedBosses: BossKind[];
  triggeredPanicMode: boolean;
  completedGame: boolean;
  reachedSpace: boolean;
  noHitLevelCleared: boolean;
}

export interface SaveData {
  settings: GameSettings;
  stats: GameStats;
}

export interface ToastItem {
  id: number;
  title: string;
  subtitle: string;
  tone: 'achievement' | 'powerup' | 'boss' | 'humor' | 'panic';
}

export interface EngineSnapshot {
  phase: GamePhase;
  levelId: number;
  levelName: string;
  levelSubtitle: string;
  difficulty: DifficultyId;
  skin: ChickenSkinId;
  score: number;
  highScore: number;
  distance: number;
  targetDistance: number;
  cornCollected: number;
  eggsLaid: number;
  enemiesHit: number;
  nearMisses: number;
  combo: number;
  comboMultiplier: number;
  comboTimerRatio: number; // 0..1
  comboMilestoneText: string;
  lives: number;
  maxLives: number;
  panicMeter: number;
  panicModeActive: boolean;
  panicModeRemaining: number;
  isLowSkimming: boolean;
  turboEnergy: number;
  turboActive: boolean;
  eggAmmo: number;
  maxEggAmmo: number;
  activeEggUpgrade: EggKind;
  eggUpgradeRemaining: number;
  goldenFeatherRemaining: number;
  superSeedRemaining: number;
  mission: MiniMission | null;
  callouts: FloatingCallout[];
  missionsCompleted: number;
  boss: {
    kind: BossKind;
    name: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    defeated: boolean;
  } | null;
  levelStarsEarned: number;
  levelBreakdown: {
    distancePoints: number;
    cornPoints: number;
    enemyPoints: number;
    nearMissPoints: number;
    bossPoints: number;
    noHitBonus: number;
    total: number;
  };
  gameOverCaption: string;
  elapsedTime: number;
  fps: number;
  velocityX: number;
  velocityY: number;
  chickenY: number;
  obstacleCount: number;
  toastQueue: ToastItem[];
  lastHitReason: string;
  cameraActive: boolean;
  hitThisLevel: boolean;
}
