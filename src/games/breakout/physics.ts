import {
  LOGICAL_WIDTH,
  MAX_BOUNCE_ANGLE_RAD,
  PADDLE_Y,
  type Ball,
  type BossEntity,
  type Brick,
  type Paddle,
} from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 10) return 3;
  if (combo >= 6) return 2;
  if (combo >= 3) return 1.5;
  return 1;
}

/** Per-border-hit speed growth factor; scales up slightly with each level. */
export function getWallHitSpeedStep(levelNumber: number): number {
  const lvl = Math.max(1, Math.floor(levelNumber));
  return Math.min(0.025, 0.003 + (lvl - 1) * 0.0008);
}

export function computeLevelSpeedMultiplier(params: {
  levelNumber: number;
  brickHits: number;
  timeSteps: number;
  wallHits: number;
  maxMultiplier?: number;
}): number {
  const { levelNumber, brickHits, timeSteps, wallHits, maxMultiplier = 1.85 } = params;
  const brickBonus = Math.floor(Math.max(0, brickHits) / 10) * 0.05;
  const timeBonus = Math.max(0, timeSteps) * 0.05;
  const wallBonus = Math.max(0, wallHits) * getWallHitSpeedStep(levelNumber);
  return Math.min(maxMultiplier, 1.0 + brickBonus + timeBonus + wallBonus);
}

export function calculatePaddleBounce(
  ballX: number,
  paddleX: number,
  paddleWidth: number,
  ballSpeed: number,
): { vx: number; vy: number } {
  const hitPosition = clamp((ballX - paddleX) / (paddleWidth / 2), -1, 1);
  const bounceAngle = hitPosition * MAX_BOUNCE_ANGLE_RAD;
  return {
    vx: ballSpeed * Math.sin(bounceAngle),
    vy: -ballSpeed * Math.cos(bounceAngle),
  };
}

export function applyWallCollisions(ball: Ball): 'left' | 'right' | 'top' | null {
  let hit: 'left' | 'right' | 'top' | null = null;
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.velocityX = Math.abs(ball.velocityX);
    hit = 'left';
  } else if (ball.x + ball.radius >= LOGICAL_WIDTH) {
    ball.x = LOGICAL_WIDTH - ball.radius;
    ball.velocityX = -Math.abs(ball.velocityX);
    hit = 'right';
  }

  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.velocityY = Math.abs(ball.velocityY);
    hit = 'top';
  }
  return hit;
}

export interface CircleRectHit {
  hit: boolean;
  nx: number;
  ny: number;
  penetration: number;
}

/**
 * Accurate circle-versus-axis-aligned-rectangle collision detection with normal resolution.
 */
export function detectCircleRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): CircleRectHit {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > radius * radius) {
    return { hit: false, nx: 0, ny: 0, penetration: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    return {
      hit: true,
      nx: dx / dist,
      ny: dy / dist,
      penetration: radius - dist,
    };
  }

  const leftDist = cx - rx;
  const rightDist = rx + rw - cx;
  const topDist = cy - ry;
  const bottomDist = ry + rh - cy;
  const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);
  if (minDist === leftDist) return { hit: true, nx: -1, ny: 0, penetration: leftDist + radius };
  if (minDist === rightDist) return { hit: true, nx: 1, ny: 0, penetration: rightDist + radius };
  if (minDist === topDist) return { hit: true, nx: 0, ny: -1, penetration: topDist + radius };
  return { hit: true, nx: 0, ny: 1, penetration: bottomDist + radius };
}

export function reflectVelocity(
  vx: number,
  vy: number,
  nx: number,
  ny: number,
): { vx: number; vy: number } {
  const dot = vx * nx + vy * ny;
  if (dot >= 0) return { vx, vy };
  return {
    vx: vx - 2 * dot * nx,
    vy: vy - 2 * dot * ny,
  };
}

export function normalizeSpeed(ball: Ball, targetSpeed: number): void {
  const mag = Math.hypot(ball.velocityX, ball.velocityY);
  ball.speed = targetSpeed;
  if (mag < 0.0001) {
    ball.velocityX = 0;
    ball.velocityY = -targetSpeed;
    return;
  }
  const scale = targetSpeed / mag;
  ball.velocityX *= scale;
  ball.velocityY *= scale;

  const minVy = targetSpeed * 0.16;
  if (Math.abs(ball.velocityY) < minVy) {
    ball.velocityY = ball.velocityY >= 0 ? minVy : -minVy;
    const rem = Math.sqrt(Math.max(0, targetSpeed * targetSpeed - ball.velocityY * ball.velocityY));
    ball.velocityX = ball.velocityX >= 0 ? rem : -rem;
  }
}

export function resolveBallPaddleCollision(ball: Ball, paddle: Paddle): boolean {
  if (ball.velocityY <= 0) return false;
  const rx = paddle.x - paddle.width / 2;
  const ry = paddle.y - paddle.height / 2;
  const col = detectCircleRect(ball.x, ball.y, ball.radius, rx, ry, paddle.width, paddle.height);
  if (!col.hit) return false;

  ball.y = ry - ball.radius;
  const bounce = calculatePaddleBounce(ball.x, paddle.x, paddle.width, ball.speed);
  ball.velocityX = bounce.vx;
  ball.velocityY = bounce.vy;
  return true;
}

export function findEarliestBrickHit(
  ball: Ball,
  bricks: Brick[],
): { brick: Brick; hit: CircleRectHit } | null {
  let best: { brick: Brick; hit: CircleRectHit } | null = null;
  for (const brick of bricks) {
    if (brick.destroyed || (brick.health <= 0 && brick.destructible)) continue;
    const hit = detectCircleRect(
      ball.x,
      ball.y,
      ball.radius,
      brick.x,
      brick.y,
      brick.width,
      brick.height,
    );
    if (!hit.hit) continue;
    if (!best || hit.penetration > best.hit.penetration) {
      best = { brick, hit };
    }
  }
  return best;
}

export function isLevelCleared(bricks: Brick[]): boolean {
  return !bricks.some((b) => b.destructible && !b.destroyed && b.health > 0);
}

export function isExplosiveBrick(brick: Brick): boolean {
  return (
    brick.type === 'explosive' ||
    brick.type === 'line_bomb' ||
    brick.type === 'column_bomb'
  );
}

export interface ExplosionChainResult {
  triggeredBombs: Brick[];
  damagedBricks: Brick[];
  destroyedBricks: Brick[];
  destroyedIceBricks: Brick[];
  chainLength: number;
  blastOrigins: { x: number; y: number; radius: number; kind: Brick['type'] }[];
}

/**
 * Deterministic queue-based explosion chain resolver.
 * Each bomb brick can activate at most ONCE per chain reaction.
 * Each brick takes 1 damage per explosion blast that hits it (unless it's a bomb being detonated).
 */
export function resolveExplosionChain(
  initialBomb: Brick,
  allBricks: Brick[],
  radius = 1,
): ExplosionChainResult {
  const queue: Brick[] = [initialBomb];
  const activatedBombIds = new Set<string>([initialBomb.id]);
  const triggeredBombs: Brick[] = [];
  const damagedBricks: Brick[] = [];
  const destroyedBricks: Brick[] = [];
  const destroyedIceBricks: Brick[] = [];
  const blastOrigins: ExplosionChainResult['blastOrigins'] = [];
  const damagedOnceSet = new Set<string>();

  // Ensure initial bomb itself is marked destroyed if not already
  if (!initialBomb.destroyed && initialBomb.health > 0) {
    initialBomb.health = 0;
    initialBomb.destroyed = true;
    destroyedBricks.push(initialBomb);
  } else if (!initialBomb.destroyed) {
    initialBomb.destroyed = true;
    destroyedBricks.push(initialBomb);
  }

  while (queue.length > 0) {
    const bomb = queue.shift()!;
    triggeredBombs.push(bomb);
    const bombRadius = bomb.explosionRadius ?? radius;
    blastOrigins.push({
      x: bomb.x + bomb.width / 2,
      y: bomb.y + bomb.height / 2,
      radius:
        bomb.type === 'line_bomb' || bomb.type === 'column_bomb'
          ? 240
          : bombRadius * 110,
      kind: bomb.type,
    });

    const affected = allBricks.filter((other) => {
      if (other.id === bomb.id) return false;
      if (!other.destructible || other.destroyed || other.health <= 0) return false;
      if (bomb.type === 'line_bomb') return other.row === bomb.row;
      if (bomb.type === 'column_bomb') return other.col === bomb.col;
      return (
        Math.abs(other.row - bomb.row) <= bombRadius &&
        Math.abs(other.col - bomb.col) <= bombRadius
      );
    });

    for (const target of affected) {
      if (isExplosiveBrick(target)) {
        if (!activatedBombIds.has(target.id)) {
          activatedBombIds.add(target.id);
          target.health = 0;
          target.destroyed = true;
          target.hitFlash = 0.2;
          destroyedBricks.push(target);
          queue.push(target);
        }
        continue;
      }

      // Apply 1 damage point per blast so Reinforced Ice (3 HP) & Ice (2 HP) follow spec
      target.health = Math.max(0, target.health - 1);
      target.hitFlash = 0.2;
      if (!damagedOnceSet.has(target.id)) {
        damagedOnceSet.add(target.id);
        damagedBricks.push(target);
      }
      if (target.health <= 0 && !target.destroyed) {
        target.destroyed = true;
        destroyedBricks.push(target);
        if (
          target.wasIce ||
          target.type === 'ice' ||
          target.type === 'reinforced_ice' ||
          target.type === 'moving_ice'
        ) {
          destroyedIceBricks.push(target);
        }
      }
    }
  }

  return {
    triggeredBombs,
    damagedBricks,
    destroyedBricks,
    destroyedIceBricks,
    chainLength: triggeredBombs.length,
    blastOrigins,
  };
}

/**
 * Central Boss DamageManager — prevents duplicate damage from overlapping hits in the same event window.
 */
export function applyBossDamage(
  boss: BossEntity,
  sourceKey: string,
  amount: number,
  cooldownSeconds = 0.14,
): { applied: boolean; damage: number; phaseChanged: boolean; defeated: boolean } {
  if (boss.hp <= 0 || amount <= 0) {
    return { applied: false, damage: 0, phaseChanged: false, defeated: false };
  }
  const cd = boss.damageCooldowns.get(sourceKey) ?? 0;
  if (cd > 0) {
    return { applied: false, damage: 0, phaseChanged: false, defeated: false };
  }

  boss.damageCooldowns.set(sourceKey, cooldownSeconds);
  boss.hp = Math.max(0, boss.hp - amount);
  boss.hitFlash = 0.18;

  const ratio = boss.hp / boss.maxHp;
  const nextPhase: 1 | 2 | 3 = ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1;
  const phaseChanged = nextPhase !== boss.phase;
  boss.phase = nextPhase;

  return {
    applied: true,
    damage: amount,
    phaseChanged,
    defeated: boss.hp <= 0,
  };
}

export interface PredictedLanding {
  ballId: string;
  targetX: number;
  timeToPaddle: number;
  points: { x: number; y: number }[];
}

/**
 * Trajectory Hint Engine: simulates ball bounce off walls up to maxLookahead seconds
 * to predict where the most urgent falling ball will meet the paddle line.
 */
export function predictBallLanding(
  balls: Ball[],
  maxLookahead = 2.0,
): PredictedLanding | null {
  let best: PredictedLanding | null = null;
  const stepDt = 1 / 60;
  const maxSteps = Math.round(maxLookahead / stepDt);

  for (const ball of balls) {
    if (!ball.active || ball.attachedToPaddle) continue;
    let x = ball.x;
    let y = ball.y;
    let vx = ball.velocityX;
    let vy = ball.velocityY;
    const points: { x: number; y: number }[] = [{ x, y }];

    for (let s = 1; s <= maxSteps; s++) {
      x += vx * stepDt;
      y += vy * stepDt;

      if (x - ball.radius <= 0) {
        x = ball.radius;
        vx = Math.abs(vx);
        points.push({ x, y });
      } else if (x + ball.radius >= LOGICAL_WIDTH) {
        x = LOGICAL_WIDTH - ball.radius;
        vx = -Math.abs(vx);
        points.push({ x, y });
      }
      if (y - ball.radius <= 0) {
        y = ball.radius;
        vy = Math.abs(vy);
        points.push({ x, y });
      }

      if (vy > 0 && y + ball.radius >= PADDLE_Y - 9) {
        const timeToPaddle = s * stepDt;
        points.push({ x, y: PADDLE_Y - 9 });
        if (!best || timeToPaddle < best.timeToPaddle) {
          best = { ballId: ball.id, targetX: clamp(x, 40, LOGICAL_WIDTH - 40), timeToPaddle, points };
        }
        break;
      }
    }
  }
  return best;
}

/**
 * Updates moving bricks cleanly within their ±moveRange bounds while computing horizontal velocity.
 */
export function stepMovingBricks(bricks: Brick[], dt: number, frozen = false): void {
  for (const b of bricks) {
    if (!b.isMoving || b.destroyed || b.health <= 0) {
      b.vx = 0;
      continue;
    }
    if (frozen) {
      b.vx = 0;
      continue;
    }
    const range = b.moveRange ?? 40;
    const speed = b.moveSpeed ?? 40;
    const dir = b.moveDir ?? 1;
    let nextX = b.x + dir * speed * dt;
    const minX = Math.max(18, b.originX - range);
    const maxX = Math.min(LOGICAL_WIDTH - b.width - 18, b.originX + range);
    if (nextX <= minX) {
      nextX = minX;
      b.moveDir = 1;
    } else if (nextX >= maxX) {
      nextX = maxX;
      b.moveDir = -1;
    }
    b.vx = (nextX - b.x) / Math.max(dt, 0.0001);
    b.x = nextX;
  }
}
