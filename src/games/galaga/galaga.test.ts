import assert from 'node:assert/strict';
import {
  buildChallengingStageEnemies,
  buildStandardFormation,
  createDivePath,
  evaluateBezier,
  evaluateBezierTangent,
  getAttackIntervalForStage,
  getComboMultiplier,
  getEnemyKillScore,
  getNextExtraLifeThreshold,
  getRotationFromVelocity,
  isChallengingStage,
  sweptRectHit,
} from './paths';
import { DIFFICULTY_CONFIGS } from './types';

function runTests() {
  let idCounter = 1;
  const nextId = () => idCounter++;

  // 1. Classic formation = 4 Boss Galaga + 16 Butterflies + 20 Bees = 40 enemies
  const classic = buildStandardFormation('CLASSIC', 1, 'NORMAL', nextId);
  assert.equal(classic.length, 40);
  assert.equal(classic.filter((e) => e.type === 'BOSS_GALAGA').length, 4);
  assert.equal(classic.filter((e) => e.type === 'BUTTERFLY').length, 16);
  assert.equal(classic.filter((e) => e.type === 'BEE').length, 20);
  assert.ok(classic.every((e) => e.state === 'ENTERING' && e.pathQueue.length >= 2));

  // 2. Boss Galaga has 2 HP and tractor beam enabled
  const bosses = classic.filter((e) => e.type === 'BOSS_GALAGA');
  assert.ok(bosses.every((b) => b.health === 2 && b.tractorBeamAvailable));

  // 3. Arcade stage 4 introduces Armoured, Splitter, Fast, and Shielded aliens
  const arcade4 = buildStandardFormation('ARCADE', 4, 'NORMAL', nextId);
  assert.ok(arcade4.some((e) => e.type === 'ARMOURED'));
  assert.ok(arcade4.some((e) => e.type === 'SPLITTER'));
  assert.ok(arcade4.some((e) => e.type === 'FAST'));
  assert.ok(arcade4.some((e) => e.type === 'SHIELDED'));

  // 4. Challenging stages occur on 3, 7, 11, 15, ... with 40 enemies (5 groups x 8)
  assert.equal(isChallengingStage(1), false);
  assert.equal(isChallengingStage(2), false);
  assert.equal(isChallengingStage(3), true);
  assert.equal(isChallengingStage(6), false);
  assert.equal(isChallengingStage(7), true);
  assert.equal(isChallengingStage(11), true);
  assert.equal(isChallengingStage(15), true);

  const challenging = buildChallengingStageEnemies('CLASSIC', nextId);
  assert.equal(challenging.length, 40);
  assert.equal(new Set(challenging.map((e) => e.challengingGroup)).size, 5);

  // 5. Cubic Bezier endpoints, tangent, and rotation
  const dive = createDivePath(200, 140, 384, 's_curve', 1.0);
  const pStart = evaluateBezier(dive, 0);
  const pEnd = evaluateBezier(dive, 1);
  assert.equal(pStart.x, 200);
  assert.equal(pStart.y, 140);
  assert.equal(pEnd.x, 384);
  assert.ok(pEnd.y > 896);
  const tan = evaluateBezierTangent(dive, 0.5);
  assert.ok(Number.isFinite(tan.x) && Number.isFinite(tan.y));
  // Straight down velocity (0, 1) -> rotation = PI
  assert.ok(Math.abs(getRotationFromVelocity(0, 1) - Math.PI) < 1e-6);

  // 6. Scoring: formation vs diving + Boss escort bonus
  assert.equal(getEnemyKillScore('BEE', false), 50);
  assert.equal(getEnemyKillScore('BEE', true), 100);
  assert.equal(getEnemyKillScore('BUTTERFLY', false), 80);
  assert.equal(getEnemyKillScore('BUTTERFLY', true), 160);
  assert.equal(getEnemyKillScore('BOSS_GALAGA', false), 150);
  assert.equal(getEnemyKillScore('BOSS_GALAGA', true, 0), 400);
  assert.equal(getEnemyKillScore('BOSS_GALAGA', true, 1), 800);
  assert.equal(getEnemyKillScore('BOSS_GALAGA', true, 2), 1600);

  // 7. Combo multipliers and extra-life thresholds
  assert.equal(getComboMultiplier(4), 1);
  assert.equal(getComboMultiplier(5), 1.5);
  assert.equal(getComboMultiplier(10), 2);
  assert.equal(getComboMultiplier(20), 3);
  assert.equal(getNextExtraLifeThreshold(0), 20000);
  assert.equal(getNextExtraLifeThreshold(20000), 70000);
  assert.equal(getNextExtraLifeThreshold(70000), 140000);

  // 8. Difficulty configs and attack interval progression
  assert.equal(DIFFICULTY_CONFIGS.BEGINNER.startingLives, 5);
  assert.equal(DIFFICULTY_CONFIGS.EXPERT.startingLives, 2);
  assert.ok(getAttackIntervalForStage(6, 'NORMAL') < getAttackIntervalForStage(1, 'NORMAL'));

  // 9. Swept AABB projectile collision prevents tunneling
  const hitT = sweptRectHit(384, 800, 384, 100, 4, 14, 384, 400, 36, 30);
  assert.ok(hitT !== null && hitT > 0 && hitT < 1);
  assert.equal(sweptRectHit(384, 800, 384, 100, 4, 14, 520, 400, 36, 30), null);

  console.log('All Galaga core tests passed.');
}

runTests();
