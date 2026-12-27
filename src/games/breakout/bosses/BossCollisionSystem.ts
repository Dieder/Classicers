import { detectCircleRect, type CircleRectHit } from '../physics';
import { getPartWorldRect } from './BossMovementController';
import type { BossInstance, BossPart } from './types';

export interface BossPartHit {
  part: BossPart;
  hit: CircleRectHit;
  worldX: number;
  worldY: number;
}

/**
 * Selects the highest-priority colliding part so a ball never gets stuck between two parts.
 * Non-core protective parts (Shield, WeakPoint, Weapon) are checked with deepest penetration priority.
 */
export function findBossBallHit(
  boss: BossInstance,
  cx: number,
  cy: number,
  radius: number,
): BossPartHit | null {
  if (boss.state === 'Dying' || boss.state === 'Defeated' || boss.health <= 0) return null;

  let best: BossPartHit | null = null;
  for (const part of boss.parts) {
    if (!part.isActive || !part.blocksBall) continue;
    const rect = getPartWorldRect(boss, part);
    const hit = detectCircleRect(cx, cy, radius, rect.x, rect.y, rect.width, rect.height);
    if (!hit.hit) continue;

    // Prefer non-core shields if overlapping simultaneously so shields reliably guard the core
    const bestIsShield = best?.part.type === 'Shield';
    const currIsShield = part.type === 'Shield';
    if (
      !best ||
      (currIsShield && !bestIsShield) ||
      (currIsShield === bestIsShield && hit.penetration > best.hit.penetration)
    ) {
      best = { part, hit, worldX: rect.x, worldY: rect.y };
    }
  }
  return best;
}

export function findBossLaserHit(
  boss: BossInstance,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
): BossPart | null {
  if (boss.state === 'Dying' || boss.state === 'Defeated' || boss.health <= 0) return null;

  // Prefer lower/shield parts first (laser flies upward)
  const ordered = [...boss.parts]
    .filter((p) => p.isActive)
    .sort((a, b) => b.offsetY - a.offsetY);

  for (const part of ordered) {
    const rect = getPartWorldRect(boss, part);
    const overlaps =
      lx + lw / 2 >= rect.x &&
      lx - lw / 2 <= rect.x + rect.width &&
      ly + lh >= rect.y &&
      ly <= rect.y + rect.height;
    if (overlaps) return part;
  }
  return null;
}

export function findBossExplosionParts(
  boss: BossInstance,
  ex: number,
  ey: number,
  radius: number,
): BossPart[] {
  if (boss.state === 'Dying' || boss.state === 'Defeated' || boss.health <= 0) return [];
  const hits: BossPart[] = [];
  for (const part of boss.parts) {
    if (!part.isActive) continue;
    const rect = getPartWorldRect(boss, part);
    const closestX = Math.max(rect.x, Math.min(ex, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(ey, rect.y + rect.height));
    if (Math.hypot(ex - closestX, ey - closestY) <= radius) {
      hits.push(part);
    }
  }
  return hits;
}
