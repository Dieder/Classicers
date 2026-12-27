export type BossState =
  | 'Spawning'
  | 'Intro'
  | 'Active'
  | 'Attacking'
  | 'Recovering'
  | 'Stunned'
  | 'PhaseTransition'
  | 'Dying'
  | 'Defeated';

export type BossPartType = 'Core' | 'Shield' | 'WeakPoint' | 'Weapon' | 'Armor';

export type BossMovementPattern =
  | 'Stationary'
  | 'Horizontal'
  | 'Vertical'
  | 'SineWave'
  | 'Circular'
  | 'FollowTarget'
  | 'Waypoints';

export type BossAttackType =
  | 'FallingStones'
  | 'IceRain'
  | 'FireProjectiles'
  | 'LaserSweep'
  | 'SpawnBricks'
  | 'MovingShield'
  | 'IceShield'
  | 'FreezePaddle'
  | 'ShrinkPaddle'
  | 'SpeedBall'
  | 'IceBurst'
  | 'GravityPulse';

export type BossDamageType = 'Ball' | 'Fireball' | 'Laser' | 'Explosion' | 'PowerUp';

export interface BossPartDefinition {
  key: string;
  type: BossPartType;
  label: string;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  maxHealth: number;
  isCore?: boolean;
  blocksBall?: boolean;
  defaultVulnerable: boolean;
}

export interface BossWeightedAttack {
  type: BossAttackType;
  weight: number;
  cooldownSeconds: number;
  durationSeconds: number;
  telegraphSeconds: number;
  projectileCount?: number;
  projectileSpeed?: number;
  spreadAngleDeg?: number;
}

export interface BossPhaseDefinition {
  id: 1 | 2 | 3;
  name: string;
  minimumHealthPercent: number;
  movementSpeed: number;
  attackInterval: number;
  attacks: BossWeightedAttack[];
}

export interface BossMovementConfig {
  pattern: BossMovementPattern;
  amplitudeX?: number;
  amplitudeY?: number;
  frequencyX?: number;
  frequencyY?: number;
  minX?: number;
  maxX?: number;
}

export interface BossDefinition {
  id: 'stone_guardian' | 'ice_monster';
  name: string;
  level: number;
  maxHealth: number;
  width: number;
  height: number;
  startX: number;
  startY: number;
  stunDurationSeconds: number;
  scoreBonus: number;
  damageTable: Record<BossDamageType, number>;
  movement: BossMovementConfig;
  parts: BossPartDefinition[];
  phases: BossPhaseDefinition[];
}

export interface BossPart {
  id: string;
  key: string;
  type: BossPartType;
  label: string;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  isActive: boolean;
  isVulnerable: boolean;
  isCore: boolean;
  blocksBall: boolean;
  hitFlash: number;
}

export interface BossProjectile {
  id: string;
  kind: 'stone' | 'ice' | 'laser';
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  width: number;
  height: number;
  damage: number;
  appliesFreeze?: boolean;
  active: boolean;
}

export interface BossTelegraph {
  id: string;
  attackType: BossAttackType;
  x: number;
  y: number;
  width: number;
  height: number;
  remaining: number;
  duration: number;
  color: string;
}

export interface BossInstance {
  id: string;
  definition: BossDefinition;
  x: number;
  y: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  maxHealth: number;
  health: number;
  state: BossState;
  currentPhase: 1 | 2 | 3;
  triggeredPhases: Set<1 | 2 | 3>;
  direction: 1 | -1;
  movementTime: number;
  stateTimer: number;
  attackCooldown: number;
  shieldsOpenTimer: number;
  shieldsRegenTimer: number;
  isInvulnerable: boolean;
  hitFlash: number;
  activeAttack: BossWeightedAttack | null;
  parts: BossPart[];
  damageCooldowns: Map<string, number>;
  projectileIdsHit: Set<string>;
  projectiles: BossProjectile[];
  telegraphs: BossTelegraph[];
  pendingFreezePaddle: boolean;
  pendingSpawnBrickTypes: ('ice' | 'explosive' | 'normal')[] | null;
  defeatDispatched: boolean;
}

export type BossEvent =
  | {
      type: 'BossDamaged';
      bossId: string;
      partKey: string;
      damage: number;
      remainingHealth: number;
      damageType: BossDamageType;
    }
  | {
      type: 'BossPhaseChanged';
      bossId: string;
      previousPhase: 1 | 2 | 3;
      newPhase: 1 | 2 | 3;
      phaseName: string;
    }
  | {
      type: 'BossStunned';
      bossId: string;
      durationSeconds: number;
      reason: string;
    }
  | {
      type: 'BossAttackStarted';
      bossId: string;
      attackType: BossAttackType;
    }
  | {
      type: 'BossDefeated';
      bossId: string;
      scoreBonus: number;
    };

export interface BossHudSnapshot {
  name: string;
  id: 'stone_guardian' | 'ice_monster';
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  phaseName: string;
  state: BossState;
  vulnerable: boolean;
  stunRemaining: number;
  partsSummary: {
    shieldsAlive: number;
    shieldsTotal: number;
    weakPointsAlive: number;
    weakPointsTotal: number;
  };
}
