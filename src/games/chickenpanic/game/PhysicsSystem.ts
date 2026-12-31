import type { ChickenSkinConfig, ChickenState, DifficultyConfig, LevelConfig } from '../types';

export const WORLD_MIN_Y = 0.7;
export const WORLD_MAX_Y = 8.4;
export const WORLD_MIN_X = -5.4;
export const WORLD_MAX_X = 2.4;

export const BASE_PHYSICS = {
  gravity: 13.0,
  flapImpulse: 4.5,
  maxUpwardVelocity: 7.0,
  maxFallSpeed: 10.0,
  airResistance: 0.992,
  steerSpeed: 6.4,
  steerDamping: 8.5,
};

export interface PhysicsStepParams {
  chicken: ChickenState;
  dt: number;
  flapPulse: boolean;
  flapStrength: number;
  steer: number;
  windStrength: number;
  elapsedTime: number;
  level: LevelConfig;
  difficulty: DifficultyConfig;
  skin: ChickenSkinConfig;
}

export function stepChickenPhysics(params: PhysicsStepParams): void {
  const { chicken, dt, flapPulse, flapStrength, steer, windStrength, elapsedTime, level, difficulty, skin } = params;

  const skinGrav = skin.perk.gravityMult ?? 1;
  const gravity = BASE_PHYSICS.gravity * level.gravityScale * difficulty.gravityMultiplier * skinGrav;

  // Vertical impulse on flap (even snappier during Super Panic Mode!)
  if (flapPulse) {
    const seedBoost = chicken.superSeedTimer > 0 ? 1.28 : 1;
    const skinBoost = skin.perk.flapBoost ?? 1;
    const panicBoost = chicken.panicModeTimer > 0 ? 1.2 : 1;
    const impulse =
      BASE_PHYSICS.flapImpulse *
      Math.max(0.55, Math.min(1.55, flapStrength)) *
      seedBoost *
      skinBoost *
      panicBoost;

    chicken.vy = Math.max(chicken.vy * 0.38, 0) + impulse;
    chicken.wingVelocity = chicken.panicModeTimer > 0 ? 28 : 22;
    chicken.squashX = 0.8;
    chicken.squashY = 1.26;
  }

  // Apply gravity & air resistance
  chicken.vy -= gravity * dt;
  chicken.vy *= Math.pow(BASE_PHYSICS.airResistance, dt * 60);

  // Subtle wind gusts on windy/storm levels
  if (windStrength > 0) {
    const gust = Math.sin(elapsedTime * 1.45) * windStrength * 0.75;
    chicken.vy += gust * dt;
  }

  // Clamp vertical speed
  if (chicken.vy > BASE_PHYSICS.maxUpwardVelocity) {
    chicken.vy = BASE_PHYSICS.maxUpwardVelocity;
  }
  if (chicken.vy < -BASE_PHYSICS.maxFallSpeed) {
    chicken.vy = -BASE_PHYSICS.maxFallSpeed;
  }

  // Horizontal steering with Ninja Chicken perk & smooth damping
  const steerMult = skin.perk.steerMult ?? 1;
  const targetVx =
    Math.max(-1, Math.min(1, steer)) *
    BASE_PHYSICS.steerSpeed *
    steerMult *
    (chicken.turboActive ? 1.32 : 1);
  const lerpAlpha = 1 - Math.exp(-BASE_PHYSICS.steerDamping * dt);
  chicken.vx += (targetVx - chicken.vx) * lerpAlpha;

  // Integrate position
  chicken.x += chicken.vx * dt;
  chicken.y += chicken.vy * dt;

  // Horizontal bounds
  if (chicken.x < WORLD_MIN_X) {
    chicken.x = WORLD_MIN_X;
    chicken.vx = Math.max(0, chicken.vx);
  } else if (chicken.x > WORLD_MAX_X) {
    chicken.x = WORLD_MAX_X;
    chicken.vx = Math.min(0, chicken.vx);
  }

  // Floor & ceiling soft bounce
  if (chicken.y < WORLD_MIN_Y) {
    chicken.y = WORLD_MIN_Y;
    chicken.vy = Math.abs(chicken.vy) * 0.32 + 1.15;
    chicken.squashX = 1.26;
    chicken.squashY = 0.76;
  } else if (chicken.y > WORLD_MAX_Y) {
    chicken.y = WORLD_MAX_Y;
    chicken.vy = -Math.abs(chicken.vy) * 0.25;
  }

  // Tilt, wobble, squash/stretch recovery
  const targetTilt = Math.max(-0.65, Math.min(0.65, chicken.vy * 0.088));
  chicken.tilt += (targetTilt - chicken.tilt) * Math.min(1, dt * 10);
  chicken.wobble = Math.sin(elapsedTime * 11) * (chicken.scaredLevel * 0.095 + 0.025);

  const squashRecover = 1 - Math.exp(-10.5 * dt);
  chicken.squashX += (1 - chicken.squashX) * squashRecover;
  chicken.squashY += (1 - chicken.squashY) * squashRecover;

  // Wing flap animation decay
  chicken.wingAngle += chicken.wingVelocity * dt;
  chicken.wingVelocity -= (chicken.wingAngle * 52 + chicken.wingVelocity * 10) * dt;
  if (!flapPulse && chicken.wingAngle < -0.55) {
    chicken.wingAngle = -0.55;
    chicken.wingVelocity *= -0.2;
  }
  if (chicken.wingAngle > 1.3) {
    chicken.wingAngle = 1.3;
    chicken.wingVelocity *= -0.3;
  }

  // Expressive beak & scared level decay
  const targetBeak =
    chicken.panicModeTimer > 0
      ? 1
      : Math.max(0, Math.min(1, chicken.scaredLevel * 0.88 + (chicken.vy < -5 ? 0.38 : 0)));
  chicken.beakOpen += (targetBeak - chicken.beakOpen) * Math.min(1, dt * 12);
  chicken.scaredLevel = Math.max(0, chicken.scaredLevel - dt * 1.05);

  if (chicken.happyTimer > 0) chicken.happyTimer = Math.max(0, chicken.happyTimer - dt);
  if (chicken.strainTimer > 0) chicken.strainTimer = Math.max(0, chicken.strainTimer - dt);
  if (chicken.hurtSpinTimer > 0) chicken.hurtSpinTimer = Math.max(0, chicken.hurtSpinTimer - dt);
  if (chicken.invincibleTimer > 0) chicken.invincibleTimer = Math.max(0, chicken.invincibleTimer - dt);
  if (chicken.goldenFeatherTimer > 0) chicken.goldenFeatherTimer = Math.max(0, chicken.goldenFeatherTimer - dt);
  if (chicken.superSeedTimer > 0) chicken.superSeedTimer = Math.max(0, chicken.superSeedTimer - dt);
  if (chicken.eggCooldown > 0) chicken.eggCooldown = Math.max(0, chicken.eggCooldown - dt);
  if (chicken.eggUpgradeTimer > 0) {
    chicken.eggUpgradeTimer = Math.max(0, chicken.eggUpgradeTimer - dt);
    if (chicken.eggUpgradeTimer === 0) {
      chicken.activeEggUpgrade = skin.perk.defaultEggKind ?? 'normal';
    }
  }
}
