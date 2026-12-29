import assert from 'node:assert/strict';
import { ADVENTURE_LEVELS } from './adventureLevels';
import {
  applyBossDamage,
  applyWallCollisions,
  calculatePaddleBounce,
  computeLevelSpeedMultiplier,
  detectCircleRect,
  getComboMultiplier,
  getWallHitSpeedStep,
  isLevelCleared,
  predictBallLanding,
  reflectVelocity,
  resolveExplosionChain,
  stepMovingBricks,
} from './physics';
import { BREAKOUT_LEVELS, buildAdventureBricks, buildBricksForLevel } from './levels';
import {
  BALL_RADIUS,
  LOGICAL_WIDTH,
  getChainBonusPoints,
  type Ball,
  type BossEntity,
} from './types';

function makeBall(overrides: Partial<Ball> = {}): Ball {
  return {
    id: 'test-ball',
    x: 640,
    y: 400,
    radius: BALL_RADIUS,
    velocityX: 200,
    velocityY: -200,
    speed: 350,
    active: true,
    attachedToPaddle: false,
    attachOffsetX: 0,
    variant: 'white',
    firePierceRemaining: 1,
    trail: [],
    ...overrides,
  };
}

// 1. Paddle center hit produces vertical bounce
{
  const center = calculatePaddleBounce(640, 640, 120, 350);
  assert.ok(Math.abs(center.vx) < 0.01, 'Center hit vx should be ~0');
  assert.ok(Math.abs(center.vy + 350) < 0.01, 'Center hit vy should be -speed');
}

// 2. Paddle edge hits produce 65-degree angled bounces
{
  const right = calculatePaddleBounce(700, 640, 120, 350);
  const left = calculatePaddleBounce(580, 640, 120, 350);
  assert.ok(right.vx > 300, 'Right edge should bounce strongly right');
  assert.ok(left.vx < -300, 'Left edge should bounce strongly left');
  assert.ok(right.vy < 0 && left.vy < 0, 'Both edge hits bounce upward');
}

// 3. Wall reflections
{
  const leftBall = makeBall({ x: -2, velocityX: -250 });
  assert.equal(applyWallCollisions(leftBall), 'left');
  assert.ok(leftBall.velocityX > 0 && leftBall.x >= BALL_RADIUS);

  const rightBall = makeBall({ x: LOGICAL_WIDTH + 5, velocityX: 250 });
  assert.equal(applyWallCollisions(rightBall), 'right');
  assert.ok(rightBall.velocityX < 0 && rightBall.x <= LOGICAL_WIDTH - BALL_RADIUS);

  const topBall = makeBall({ y: -1, velocityY: -200 });
  assert.equal(applyWallCollisions(topBall), 'top');
  assert.ok(topBall.velocityY > 0 && topBall.y >= BALL_RADIUS);
}

// 4. Combo multipliers & chain bonus table
{
  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(3), 1.5);
  assert.equal(getComboMultiplier(6), 2);
  assert.equal(getComboMultiplier(10), 3);

  assert.equal(getChainBonusPoints(2), 500);
  assert.equal(getChainBonusPoints(3), 1000);
  assert.equal(getChainBonusPoints(4), 1750);
  assert.equal(getChainBonusPoints(5), 3000);
  assert.equal(getChainBonusPoints(8), 3000);
}

// 5. Circle-rect corner reflection
{
  const hit = detectCircleRect(98, 98, 9, 100, 100, 80, 26);
  assert.equal(hit.hit, true);
  const refl = reflectVelocity(100, 100, hit.nx, hit.ny);
  assert.ok(refl.vx < 0 && refl.vy < 0, 'Corner collision reflects diagonally back');
}

// 6. All 20 Classic levels remain valid & independent
{
  assert.equal(BREAKOUT_LEVELS.length, 20);
  for (const level of BREAKOUT_LEVELS) {
    const bricks = buildBricksForLevel(level);
    assert.ok(bricks.some((b) => b.destructible));
    assert.equal(isLevelCleared(bricks), false);
    for (const b of bricks) {
      if (b.destructible) b.health = 0;
    }
    assert.equal(isLevelCleared(bricks), true);
  }
}

// 7. Unified Campaign Levels 1–14 (3 Classic + 11 Adventure) match exact spec counts and boss HP
{
  assert.equal(ADVENTURE_LEVELS.length, 14);
  // Levels 1–3: Classic Start
  assert.equal(ADVENTURE_LEVELS[0].name, 'First Light');
  assert.equal(ADVENTURE_LEVELS[1].name, 'Twin Galleries');
  assert.equal(ADVENTURE_LEVELS[2].name, 'Stepping Stones');
  // Levels 4–8: Adventure Arena
  assert.equal(ADVENTURE_LEVELS[3].bricks.length, 30, 'Level 4 (First Bounce) must have 30 bricks');
  assert.equal(ADVENTURE_LEVELS[4].bricks.length, 40, 'Level 5 (Double Trouble) must have 40 bricks');
  assert.equal(ADVENTURE_LEVELS[5].bricks.length, 48, 'Level 6 (First Explosion) must have 48 bricks');
  assert.equal(
    ADVENTURE_LEVELS[5].bricks.filter((b) => b.type === 'explosive').length,
    8,
    'Level 6 must have 8 explosive bricks',
  );
  assert.equal(ADVENTURE_LEVELS[6].bricks.length, 60, 'Level 7 (Chain Reaction) must have 60 bricks');
  assert.equal(
    ADVENTURE_LEVELS[6].bricks.filter((b) => b.type === 'explosive').length,
    12,
    'Level 7 must have 12 explosive bricks',
  );
  assert.equal(ADVENTURE_LEVELS[7].boss?.maxHp, 100, 'Level 8 Stone Guardian HP = 100');
  // Levels 9–14: Frozen World
  assert.equal(ADVENTURE_LEVELS[8].bricks.length, 30, 'Level 9 (Ice Breaker) must have 30 bricks');
  assert.equal(
    ADVENTURE_LEVELS[8].bricks.filter((b) => b.type === 'ice').length,
    20,
    'Level 9 must have 20 ice bricks',
  );
  assert.equal(ADVENTURE_LEVELS[9].bricks.length, 48, 'Level 10 (Frozen Fortress) must have 48 bricks');
  assert.equal(
    ADVENTURE_LEVELS[9].bricks.filter((b) => b.type === 'reinforced_ice').length,
    12,
    'Level 10 must have 12 reinforced ice bricks',
  );
  assert.equal(ADVENTURE_LEVELS[10].bricks.length, 48, 'Level 11 (Snowstorm) must have 48 bricks');
  assert.equal(
    ADVENTURE_LEVELS[10].bricks.filter((b) => b.type === 'moving_ice').length,
    24,
    'Level 11 must have 24 moving ice bricks',
  );
  assert.equal(ADVENTURE_LEVELS[11].bricks.length, 60, 'Level 12 (Frozen Chaos) must have 60 bricks');
  assert.equal(ADVENTURE_LEVELS[11].maxBalls, 5, 'Level 12 allows up to 5 balls');
  assert.equal(ADVENTURE_LEVELS[12].name, 'Glacial Vault');
  assert.equal(ADVENTURE_LEVELS[13].boss?.maxHp, 150, 'Level 14 Ice Monster HP = 150');
  assert.equal(ADVENTURE_LEVELS[13].powerUps.fireball, true, 'Level 14 enables Fireball');
}

// 8. Deterministic explosion chain reaction: each bomb activates once; ice takes 1 HP per blast
{
  const lvl7Bricks = buildAdventureBricks(ADVENTURE_LEVELS[6]);
  const firstBomb = lvl7Bricks.find((b) => b.type === 'explosive' && b.row === 1 && b.col === 1)!;
  assert.ok(firstBomb, 'Expected cluster bomb in Level 7 (Chain Reaction)');
  const chain = resolveExplosionChain(firstBomb, lvl7Bricks, 1);
  assert.ok(chain.chainLength >= 3, `Expected guaranteed chain >= 3, got ${chain.chainLength}`);
  const uniqueIds = new Set(chain.triggeredBombs.map((b) => b.id));
  assert.equal(uniqueIds.size, chain.triggeredBombs.length, 'Each bomb activates at most once');

  // Verify reinforced ice takes 1 damage per blast
  const lvl10Bricks = buildAdventureBricks(ADVENTURE_LEVELS[9]);
  const iceTarget = lvl10Bricks.find((b) => b.type === 'reinforced_ice' && b.col === 2)!;
  const fakeBomb = {
    ...iceTarget,
    id: 'test-bomb',
    type: 'explosive' as const,
    row: 1,
    col: 2,
    health: 1,
  };
  lvl10Bricks.push(fakeBomb);
  resolveExplosionChain(fakeBomb, lvl10Bricks, 1);
  assert.equal(iceTarget.health, 2, 'Reinforced Ice (3 HP) loses 1 HP per single blast');
}

// 9. Moving ice bricks stay within ±40px bounds
{
  const lvl11Bricks = buildAdventureBricks(ADVENTURE_LEVELS[10]);
  const sample = lvl11Bricks.find((b) => b.type === 'moving_ice')!;
  const origin = sample.originX;
  for (let i = 0; i < 300; i++) stepMovingBricks(lvl11Bricks, 1 / 60, false);
  assert.ok(Math.abs(sample.x - origin) <= 40.01, 'Moving brick must stay within ±40px range');
}

// 10. Boss central DamageManager prevents double hits & shifts phases accurately
{
  const boss: BossEntity = {
    kind: 'stone_guardian',
    name: 'Stone Guardian',
    x: 500,
    y: 80,
    width: 180,
    height: 70,
    hp: 100,
    maxHp: 100,
    phase: 1,
    speed: 80,
    dir: 1,
    minX: 90,
    maxX: 1010,
    vulnerable: true,
    hitFlash: 0,
    attackTimer: 5,
    shieldSpawnTimer: 10,
    ballSlowTimer: 0,
    damageCooldowns: new Map(),
    shields: [],
  };
  const hit1 = applyBossDamage(boss, 'ball-1', 35, 0.15);
  assert.equal(hit1.applied, true);
  assert.equal(boss.hp, 65);
  assert.equal(boss.phase, 2);
  assert.equal(hit1.phaseChanged, true);

  const dup = applyBossDamage(boss, 'ball-1', 35, 0.15);
  assert.equal(dup.applied, false, 'Duplicate hit inside cooldown must be ignored');
  assert.equal(boss.hp, 65);

  const hit2 = applyBossDamage(boss, 'exp-1', 65, 0.15);
  assert.equal(hit2.defeated, true);
  assert.equal(boss.hp, 0);
  assert.equal(boss.phase, 3);
}

// 11. Hint Engine predicts ball landing accurately
{
  const falling = makeBall({ x: 640, y: 300, velocityX: 120, velocityY: 300 });
  const pred = predictBallLanding([falling], 2.0);
  assert.ok(pred !== null, 'Should predict landing for descending ball');
  assert.ok(pred.targetX > 640 && pred.targetX < LOGICAL_WIDTH);
  assert.ok(pred.timeToPaddle > 0.5 && pred.timeToPaddle <= 2.0);
}

// 12. Border-hit speed growth increases strictly with wall hits and with level number
{
  const step1 = getWallHitSpeedStep(1);
  const step5 = getWallHitSpeedStep(5);
  const step14 = getWallHitSpeedStep(14);
  assert.ok(step1 > 0, 'Level 1 border hit speed step must be positive');
  assert.ok(step5 > step1 && step14 > step5, 'Higher levels must grow faster per border hit');

  const m1Start = computeLevelSpeedMultiplier({ levelNumber: 1, brickHits: 0, timeSteps: 0, wallHits: 0 });
  const m1After = computeLevelSpeedMultiplier({ levelNumber: 1, brickHits: 0, timeSteps: 0, wallHits: 10 });
  const m10After = computeLevelSpeedMultiplier({ levelNumber: 10, brickHits: 0, timeSteps: 0, wallHits: 10 });
  assert.equal(m1Start, 1.0);
  assert.ok(m1After > m1Start, 'Wall hits must increase ball speed multiplier');
  assert.ok(m10After > m1After, 'Same wall hits on a higher level must produce higher speed');

  const capped = computeLevelSpeedMultiplier({ levelNumber: 20, brickHits: 500, timeSteps: 20, wallHits: 500 });
  assert.equal(capped, 1.85, 'Speed multiplier must remain capped cleanly');
}

console.log('All Breakout Extreme physics, Adventure level, boss & hint tests passed!');
