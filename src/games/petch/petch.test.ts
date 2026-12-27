import assert from 'node:assert/strict';
import {
  CLASSIC_LEVELS,
  findDiamondAlignment,
  findNextDirectionAStar,
  generateEndlessLevel,
  getComboMultiplier,
  getNextExtraLifeScore,
  validateLevelDefinition,
} from './levels';
import { DIFFICULTY_CONFIGS, type IceBlockEntity } from './types';

function makeDiamond(id: number, x: number, y: number): IceBlockEntity {
  return {
    id,
    kind: 'DIAMOND',
    gridX: x,
    gridY: y,
    pixelX: x * 48,
    pixelY: y * 48,
    state: 'IDLE',
    dir: null,
    destructible: false,
    breakTimer: 0,
    killsThisSlide: 0,
    flashTimer: 0,
  };
}

function runTests() {
  // 1. All 20 Classic levels must pass validation
  assert.equal(CLASSIC_LEVELS.length, 20);
  for (const lvl of CLASSIC_LEVELS) {
    const res = validateLevelDefinition(lvl);
    assert.equal(res.valid, true, `Level ${lvl.id} invalid: ${res.error}`);
  }

  // 2. Procedurally generated Endless levels must be valid with 3 diamonds
  for (let i = 1; i <= 5; i++) {
    const lvl = generateEndlessLevel(i, 12345 + i);
    const res = validateLevelDefinition(lvl);
    assert.equal(res.valid, true, `Endless level ${i} invalid: ${res.error}`);
    const dCount = lvl.layout.join('').split('').filter((c) => c === 'D').length;
    assert.equal(dCount, 3, 'Generated level should place 3 diamond blocks');
  }

  // 3. Diamond alignment detection (horizontal & vertical, ignores gaps)
  const hAlign = findDiamondAlignment([
    makeDiamond(1, 3, 4),
    makeDiamond(2, 4, 4),
    makeDiamond(3, 5, 4),
  ]);
  assert.ok(hAlign !== null && hAlign.key === 'H:3,4');

  const vAlign = findDiamondAlignment([
    makeDiamond(1, 6, 2),
    makeDiamond(2, 6, 3),
    makeDiamond(3, 6, 4),
  ]);
  assert.ok(vAlign !== null && vAlign.key === 'V:6,2');

  const gapAlign = findDiamondAlignment([
    makeDiamond(1, 3, 4),
    makeDiamond(2, 5, 4),
    makeDiamond(3, 6, 4),
  ]);
  assert.equal(gapAlign, null, 'Gapped diamonds must not count as aligned');

  // 4. Combo multipliers & extra-life thresholds
  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(2), 2);
  assert.equal(getComboMultiplier(3), 3);
  assert.equal(getComboMultiplier(4), 4);
  assert.equal(getComboMultiplier(6), 4);

  assert.equal(getNextExtraLifeScore(0), 5000);
  assert.equal(getNextExtraLifeScore(5000), 15000);
  assert.equal(getNextExtraLifeScore(15000), 25000);

  // 5. Difficulty configs
  assert.equal(DIFFICULTY_CONFIGS.BEGINNER.startingLives, 5);
  assert.equal(DIFFICULTY_CONFIGS.BEGINNER.maxEnemies, 2);
  assert.equal(DIFFICULTY_CONFIGS.NORMAL.startingLives, 4);
  assert.equal(DIFFICULTY_CONFIGS.EXPERT.maxEnemies, 8);

  // 6. A* pathfinding routes around obstacles
  const blocked = new Set(['3,2', '3,3', '3,4']);
  const firstDir = findNextDirectionAStar(2, 3, 5, 3, (x, y) => blocked.has(`${x},${y}`));
  assert.ok(firstDir === 'UP' || firstDir === 'DOWN', `Expected detour UP/DOWN, got ${firstDir}`);

  console.log('All Petch core tests passed.');
}

runTests();
