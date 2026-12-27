import assert from 'node:assert/strict';
import {
  buildFormation,
  buildShields,
  computeEnemySpeed,
  computeSpeedMultiplier,
  computeWaveBonus,
  damageShieldAt,
  getBossHealthForWave,
  getBossPhase,
  getComboMultiplier,
  getWaveConfig,
  isBossWave,
  sweptRectHit,
} from './waves';
import { DIFFICULTY_CONFIGS, MAX_ENEMY_SPEED, SHIELD_COUNT } from './types';

function runTests() {
  let idCounter = 1;
  const nextId = () => idCounter++;

  // 1. Default 5x11 formation = 55 enemies
  const classicWave1 = getWaveConfig('CLASSIC', 1, 'NORMAL');
  assert.equal(classicWave1.bossWave, false);
  assert.equal(classicWave1.powerUpDropChance, 0);
  const classicFormation = buildFormation('CLASSIC', classicWave1, nextId);
  assert.equal(classicFormation.length, 55);
  assert.ok(
    classicFormation.every((e) => e.health === 1),
    'Classic mode enemies must all have 1 HP',
  );

  // 2. Arcade wave 1 has armoured bottom row with 2 HP; wave 5 is boss wave
  const arcadeWave1 = getWaveConfig('ARCADE', 1, 'NORMAL');
  assert.equal(arcadeWave1.powerUpDropChance, 0.1);
  const arcadeFormation = buildFormation('ARCADE', arcadeWave1, nextId);
  assert.equal(arcadeFormation.length, 55);
  assert.ok(arcadeFormation.some((e) => e.type === 'ARMOURED' && e.health === 2));

  assert.equal(isBossWave('ARCADE', 5), true);
  assert.equal(isBossWave('ARCADE', 10), true);
  assert.equal(isBossWave('ARCADE', 4), false);
  assert.equal(isBossWave('CLASSIC', 5), false);
  assert.equal(isBossWave('ENDLESS', 5), false);

  // 3. Arcade wave 5+ includes Kamikaze raiders
  const arcadeWave4 = getWaveConfig('ARCADE', 4, 'NORMAL');
  const arcadeForm4 = buildFormation('ARCADE', arcadeWave4, nextId);
  assert.ok(arcadeForm4.some((e) => e.type === 'KAMIKAZE'));

  // 4. Speed progression formula and cap
  assert.equal(computeSpeedMultiplier(55, 55), 1);
  assert.ok(Math.abs(computeSpeedMultiplier(0, 55) - 2.5) < 1e-6);
  const fastSpeed = computeEnemySpeed(150, 1, 55, 'EXPERT');
  assert.equal(fastSpeed, MAX_ENEMY_SPEED, 'Enemy speed must be capped at MAX_ENEMY_SPEED');
  const slowSpeed = computeEnemySpeed(40, 27, 55, 'NORMAL', true);
  const normalSpeed = computeEnemySpeed(40, 27, 55, 'NORMAL', false);
  assert.ok(slowSpeed < normalSpeed, 'Slow Enemies power-up must reduce speed');

  // 5. Difficulty multipliers match spec
  assert.equal(DIFFICULTY_CONFIGS.BEGINNER.startingLives, 5);
  assert.equal(DIFFICULTY_CONFIGS.BEGINNER.enemySpeedMultiplier, 0.7);
  assert.equal(DIFFICULTY_CONFIGS.EXPERT.startingLives, 2);
  assert.equal(DIFFICULTY_CONFIGS.EXPERT.enemyFireRateMultiplier, 1.8);

  // 6. Combo multipliers
  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(4), 1);
  assert.equal(getComboMultiplier(5), 1.5);
  assert.equal(getComboMultiplier(9), 1.5);
  assert.equal(getComboMultiplier(10), 2);
  assert.equal(getComboMultiplier(19), 2);
  assert.equal(getComboMultiplier(20), 3);
  assert.equal(getComboMultiplier(45), 3);

  // 7. Wave bonus formula: 500 + wave*100 + lives*200
  assert.equal(computeWaveBonus(1, 3), 1200);
  assert.equal(computeWaveBonus(5, 2), 1400);

  // 8. Boss phases and scaling health
  assert.equal(getBossPhase(100, 100), 1);
  assert.equal(getBossPhase(66, 100), 1);
  assert.equal(getBossPhase(65, 100), 2);
  assert.equal(getBossPhase(33, 100), 2);
  assert.equal(getBossPhase(32, 100), 3);
  assert.equal(getBossPhase(1, 100), 3);
  assert.ok(getBossHealthForWave(10, 'NORMAL') > getBossHealthForWave(5, 'NORMAL'));

  // 9. Destructible shields & Hard/Expert reduced durability
  const normalShields = buildShields('NORMAL');
  const expertShields = buildShields('EXPERT');
  assert.equal(normalShields.length, SHIELD_COUNT);
  assert.equal(normalShields[0].maxTileHp, 2);
  assert.equal(expertShields[0].maxTileHp, 1);

  const hitX = normalShields[0].x + normalShields[0].width / 2;
  const hitY = normalShields[0].y + 10;
  const didHit = damageShieldAt(normalShields[0], hitX, hitY, 1);
  assert.equal(didHit, true);
  assert.ok(normalShields[0].tiles.some((t) => t === 0));

  // 10. Swept AABB projectile collision prevents tunneling
  const tHit = sweptRectHit(200, 500, 200, 100, 4, 16, 200, 300, 38, 28);
  assert.ok(tHit !== null && tHit > 0 && tHit < 1, 'Fast projectile should intersect enemy along swept path');
  const tMiss = sweptRectHit(200, 500, 200, 100, 4, 16, 300, 300, 38, 28);
  assert.equal(tMiss, null, 'Off-lane projectile should miss');

  console.log('All Space Invaders core tests passed.');
}

runTests();
