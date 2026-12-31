import type { BossState, CollectibleEntity, EggEntity, ObstacleEntity, ProjectileEntity } from '../types';

export const CHICKEN_HIT_RADIUS = 0.54;
export const NEAR_MISS_MARGIN = 0.88;

export function circleIntersectsAABB(
  cx: number,
  cy: number,
  r: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  const halfW = bw * 0.5;
  const halfH = bh * 0.5;
  const closestX = Math.max(bx - halfW, Math.min(cx, bx + halfW));
  const closestY = Math.max(by - halfH, Math.min(cy, by + halfH));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export function circleIntersectsCircle(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const rr = ar + br;
  return dx * dx + dy * dy <= rr * rr;
}

export function checkChickenObstacleHit(cx: number, cy: number, obs: ObstacleEntity): boolean {
  if (obs.broken || !obs.isDangerous) return false;
  // Tight hitbox matching the 3D obstacle silhouette (no free clipping through flying hazards)
  return circleIntersectsAABB(cx, cy, CHICKEN_HIT_RADIUS, obs.x, obs.y, obs.w * 1.02, obs.h * 1.02);
}

export function checkChickenNearMiss(cx: number, cy: number, obs: ObstacleEntity): boolean {
  if (obs.broken || obs.nearMissed || !obs.isDangerous) return false;
  if (checkChickenObstacleHit(cx, cy, obs)) return false;
  return circleIntersectsAABB(cx, cy, CHICKEN_HIT_RADIUS + NEAR_MISS_MARGIN, obs.x, obs.y, obs.w, obs.h);
}

export function checkChickenCollectible(cx: number, cy: number, item: CollectibleEntity): boolean {
  if (item.collected) return false;
  return circleIntersectsCircle(cx, cy, CHICKEN_HIT_RADIUS + 0.16, item.x, item.y, item.radius);
}

export function checkEggObstacleHit(egg: EggEntity, obs: ObstacleEntity): boolean {
  if (!egg.active || obs.broken) return false;
  return circleIntersectsAABB(egg.x, egg.y, egg.radius + 0.12, obs.x, obs.y, obs.w, obs.h);
}

export function checkEggBossHit(egg: EggEntity, boss: BossState): boolean {
  if (!egg.active || boss.defeated) return false;
  // Weak point is generous glowing target on boss head/chest
  const wx = boss.x - 0.5;
  const wy = boss.y + boss.weakPointOffsetY;
  return circleIntersectsCircle(egg.x, egg.y, egg.radius + 0.18, wx, wy, 1.35);
}

export function checkProjectileChickenHit(cx: number, cy: number, proj: ProjectileEntity): boolean {
  if (!proj.active) return false;
  return circleIntersectsCircle(cx, cy, CHICKEN_HIT_RADIUS, proj.x, proj.y, proj.radius * 1.12);
}
