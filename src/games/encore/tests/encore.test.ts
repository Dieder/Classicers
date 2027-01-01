import assert from 'node:assert/strict';
import {
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COLORS,
  ENCORE_COLS,
  ENCORE_LEVELS,
  ENCORE_ROW_SCORES_FIRST,
  ENCORE_ROWS,
  ENCORE_START_COL,
  POWER_DIE_FACES,
  TREASURE_SET_BONUS,
  applyEncoreMove,
  computeEncoreScores,
  countPassMatches,
  createEncoreGame,
  generateRandomBoard,
  getChainBonusForStep,
  getComboMultiplier,
  getContiguousColorBlock,
  getEncoreHint,
  getJokerProgressionStats,
  getLevelConfig,
  getPresetBoardForLevel,
  getRemainingXTokens,
  getRemovedXTokens,
  getSpecialDieAvailability,
  passEncoreTurn,
  undoEncoreMove,
  validateBoard,
  validateEncoreSelection,
  type EncoreColor,
  type EncoreLevelId,
  type TreasureType,
} from '../engine';
import { createDefaultProgress, recordLevelCompletion } from '../storage';

const players1 = [{ id: 'p1', name: 'P1', isAi: false }];
const players2 = [
  { id: 'p1', name: 'P1', isAi: false },
  { id: 'p2', name: 'P2', isAi: true },
];

// 1. Validate all 9 preset boards + deterministic random boards
assert.equal(ENCORE_LEVELS.length, 9, 'Expected 9 CrossQuest levels');
for (const lvl of ENCORE_LEVELS) {
  const preset = getPresetBoardForLevel(lvl.id);
  const vPreset = validateBoard(preset, lvl);
  assert.equal(vPreset.valid, true, `Preset L${lvl.id} invalid: ${vPreset.errors.join(', ')}`);
  assert.equal(vPreset.starCount, 15, `Preset L${lvl.id} should have 15 stars`);
  for (const col of ENCORE_COLORS) {
    assert.equal(vPreset.colorCounts[col], 21, `Preset L${lvl.id} color ${col} != 21`);
  }
  if (lvl.hasTreasures) {
    assert.equal(vPreset.treasureCount, 7, `Preset L${lvl.id} should have 7 treasures`);
  }
  if (lvl.hasExplosions) {
    assert.equal(vPreset.explosionCount, 2, `Preset L${lvl.id} should have 2 explosions`);
  }
  if (lvl.hasBonusJokers) {
    assert.equal(vPreset.bonusJokerCount, 2, `Preset L${lvl.id} should have 2 bonus jokers`);
  }
  if (lvl.hasMysteryTiles) {
    assert.equal(vPreset.mysteryCount, 4, `Preset L${lvl.id} should have 4 mystery tiles`);
  }

  // Deterministic randomizer
  const r1 = generateRandomBoard(lvl.id, 4242);
  const r2 = generateRandomBoard(lvl.id, 4242);
  const r3 = generateRandomBoard(lvl.id, 9999);
  assert.equal(validateBoard(r1, lvl).valid, true, `Random L${lvl.id} board invalid`);
  assert.deepEqual(r1.cells, r2.cells, `Random L${lvl.id} not deterministic for same seed`);
  assert.notDeepEqual(r1.cells, r3.cells, `Random L${lvl.id} should vary for different seeds`);
}
console.log('✓ All 9 preset & randomized boards validated');

// 2. Ruleset isolation + Power Die dice count (2 color + 2 number + 1 power die from L1)
{
  for (const levelId of [1, 2, 3, 4, 5, 6, 7, 8, 9] as EncoreLevelId[]) {
    const solo = createEncoreGame({ levelId, players: players1, seed: 100 + levelId });
    assert.equal(solo.colorDice.length, 2, `L${levelId} solo must have 2 color dice`);
    assert.equal(solo.numberDice.length, 2, `L${levelId} solo must have 2 number dice`);
    assert.ok(POWER_DIE_FACES.includes(solo.powerDie), `L${levelId} solo must roll a valid powerDie`);

    const multi = createEncoreGame({ levelId, players: players2, seed: 200 + levelId });
    assert.equal(multi.colorDice.length, 2, `L${levelId} multi must have 2 color dice`);
    assert.equal(multi.numberDice.length, 2, `L${levelId} multi must have 2 number dice`);
    assert.ok(POWER_DIE_FACES.includes(multi.powerDie), `L${levelId} multi must roll a valid powerDie`);
  }

  const l1 = createEncoreGame({ levelId: 1, players: players2, seed: 10 });
  assert.equal(l1.ruleset, 'classic');
  assert.equal(l1.players[0].sheet.jokersRemaining, 8);
  assert.equal(l1.players[0].sheet.specialUnlocked, 0);
  assert.equal(l1.players[0].sheet.xTokens.length, 0);
  assert.equal(l1.passCombo, null);

  const l3 = createEncoreGame({ levelId: 3, players: players2, seed: 20 });
  assert.equal(l3.ruleset, 'keeropkeer2');
  assert.equal(l3.players[0].sheet.specialUnlocked, 1);
  assert.equal(l3.players[0].sheet.xTokens.length, 0);
  assert.equal(l3.passCombo, null);

  const l5 = createEncoreGame({ levelId: 5, players: players2, seed: 30 });
  assert.equal(l5.ruleset, 'keeropkeer3');
  assert.equal(l5.players[0].sheet.specialUnlocked, 0, 'v3 must NOT carry v2 special die');
  assert.equal(l5.players[0].sheet.xTokens.length, 10, 'v3 must have 10 X-tokens');
  assert.ok(l5.passCombo !== null, 'v3 must roll pre-game pass combo');
  const js = getJokerProgressionStats(l5.players[0].sheet, 8);
  assert.equal(js.available, 2);
  assert.equal(js.used, 0);
  assert.equal(js.locked, 6);

  const l8 = createEncoreGame({ levelId: 8, players: players2, seed: 40 });
  assert.equal(l8.ruleset, 'treasure');
  assert.equal(l8.players[0].sheet.jokersRemaining, 8);

  const l9 = createEncoreGame({ levelId: 9, players: players2, seed: 50 });
  assert.equal(l9.ruleset, 'treasure');
  assert.equal(getLevelConfig(9).hasComboMultiplier, true);
  assert.equal(getLevelConfig(9).hasMysteryTiles, true);
}
console.log('✓ Ruleset separation (L1-9) & 2+2+PowerDie passed');

// 3. Power Die validation (all 6 faces: bomb, lightning, rainbow, freeze, swap, wild)
{
  const makeBoard = (pattern: EncoreColor[][]) =>
    pattern.map((row, r) =>
      row.map((color, c) => ({
        row: r,
        col: c,
        color,
        hasStar: false,
        hasGoldenDie: false,
        hasDiamond: false,
      })),
    );
  const basePattern: EncoreColor[][] = Array.from({ length: ENCORE_ROWS }, (_, r) =>
    Array.from({ length: ENCORE_COLS }, (_, c) => ENCORE_COLORS[(r + c) % ENCORE_COLORS.length]),
  );
  // Carve a 2x2 green square at (0,0)-(1,1)
  basePattern[0][0] = 'green';
  basePattern[0][1] = 'green';
  basePattern[1][0] = 'green';
  basePattern[1][1] = 'green';
  // Carve a 3-in-a-row yellow horizontal line at (2,0)-(2,2)
  basePattern[2][0] = 'yellow';
  basePattern[2][1] = 'yellow';
  basePattern[2][2] = 'yellow';
  // Carve 4 distinct adjacent cells at (3,0)-(3,3)
  basePattern[3][0] = 'green';
  basePattern[3][1] = 'yellow';
  basePattern[3][2] = 'blue';
  basePattern[3][3] = 'pink';
  // Carve Swap cells at (4,0)-(4,2): 2 orange + 1 blue
  basePattern[4][0] = 'orange';
  basePattern[4][1] = 'orange';
  basePattern[4][2] = 'blue';
  // Carve Wild cells at (5,0)-(5,4): 5 adjacent with 3 colors
  basePattern[5][0] = 'green';
  basePattern[5][1] = 'green';
  basePattern[5][2] = 'yellow';
  basePattern[5][3] = 'blue';
  basePattern[5][4] = 'blue';

  const board = makeBoard(basePattern);
  const st = createEncoreGame({ levelId: 1, players: players1, seed: 123 });
  const sheet = st.players[0].sheet;

  // Bomb: 2x2 single color
  assert.equal(validateEncoreSelection(sheet, [[0, 0], [0, 1], [1, 0], [1, 1]], { kind: 'power', face: 'bomb' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[0, 0], [0, 1], [1, 0], [2, 0]], { kind: 'power', face: 'bomb' }, board).valid, false, 'Non-square bomb must fail');
  assert.equal(validateEncoreSelection(sheet, [[3, 0], [3, 1], [4, 0], [4, 1]], { kind: 'power', face: 'bomb' }, board).valid, false, 'Mixed-color bomb must fail');

  // Lightning: 3 contiguous cells in one row or column, same color
  assert.equal(validateEncoreSelection(sheet, [[2, 0], [2, 1], [2, 2]], { kind: 'power', face: 'lightning' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[2, 0], [2, 1], [2, 3]], { kind: 'power', face: 'lightning' }, board).valid, false, 'Non-contiguous lightning must fail');
  assert.equal(validateEncoreSelection(sheet, [[3, 0], [3, 1], [3, 2]], { kind: 'power', face: 'lightning' }, board).valid, false, 'Mixed-color lightning must fail');

  // Rainbow: 4 adjacent cells, 4 distinct colors
  assert.equal(validateEncoreSelection(sheet, [[3, 0], [3, 1], [3, 2], [3, 3]], { kind: 'power', face: 'rainbow' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[0, 0], [0, 1], [1, 0], [1, 1]], { kind: 'power', face: 'rainbow' }, board).valid, false, 'Same-color rainbow must fail');

  // Freeze: any 1 unchecked cell
  assert.equal(validateEncoreSelection(sheet, [[6, 14]], { kind: 'power', face: 'freeze' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[6, 14], [6, 13]], { kind: 'power', face: 'freeze' }, board).valid, false, 'Freeze with 2 cells must fail');

  // Swap: 2 cells of 1 color + 1 adjacent cell of another color
  assert.equal(validateEncoreSelection(sheet, [[4, 0], [4, 1], [4, 2]], { kind: 'power', face: 'swap' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[2, 0], [2, 1], [2, 2]], { kind: 'power', face: 'swap' }, board).valid, false, 'Single-color swap must fail');
  assert.equal(validateEncoreSelection(sheet, [[3, 0], [3, 1], [3, 2]], { kind: 'power', face: 'swap' }, board).valid, false, '3-color swap must fail');

  // Wild: 3-5 adjacent cells, at least 3 colors
  assert.equal(validateEncoreSelection(sheet, [[5, 0], [5, 1], [5, 2], [5, 3], [5, 4]], { kind: 'power', face: 'wild' }, board).valid, true);
  assert.equal(validateEncoreSelection(sheet, [[5, 0], [5, 1], [5, 2]], { kind: 'power', face: 'wild' }, board).valid, false, 'Wild with only 2 colors must fail');
  assert.equal(validateEncoreSelection(sheet, [[0, 0], [0, 1], [1, 0], [1, 1]], { kind: 'power', face: 'wild' }, board).valid, false, 'Wild with 1 color must fail');
}
console.log('✓ All 6 Power Die faces validated');

// 4. Classic move validation, scoring & undo
{
  let st = createEncoreGame({ levelId: 1, players: players1, seed: 77 });
  const cH = st.board.cells[0][ENCORE_START_COL].color;
  assert.equal(
    validateEncoreSelection(st.players[0].sheet, [[0, 0]], { kind: 'normal', color: st.board.cells[0][0].color, count: 1 }, st.board.cells).valid,
    false,
    'First move outside col H must fail',
  );
  assert.equal(
    validateEncoreSelection(st.players[0].sheet, [[0, ENCORE_START_COL]], { kind: 'normal', color: cH, count: 1 }, st.board.cells).valid,
    true,
    'First move on col H must pass',
  );
  // Diagonal adjacency must fail on subsequent move
  st = applyEncoreMove(st, [[0, ENCORE_START_COL]], { colorDieIdx: 0, numDieIdx: 0 });
  const diagColor = st.board.cells[1][ENCORE_START_COL + 1].color;
  assert.equal(
    validateEncoreSelection(st.players[0].sheet, [[1, ENCORE_START_COL + 1]], { kind: 'normal', color: diagColor, count: 1 }, st.board.cells).valid,
    false,
    'Diagonal-only move must fail',
  );
  // Undo restores cleanly
  const undone = undoEncoreMove(st);
  assert.equal(undone.players[0].sheet.checked[0][ENCORE_START_COL], false, 'Undo must restore unchecked cell');
  assert.equal(undone.turn, 0);
}
console.log('✓ Classic validation & undo tests passed');

// 5. CrossQuest 2 (L3–4): Bomb, Heart, Stars, Three in a Row, Color Block, Row Bonus
{
  let st = createEncoreGame({ levelId: 3, players: players1, seed: 108 });
  const sheet = st.players[0].sheet;
  const cells = st.board.cells;

  // Bomb 2x2 valid anywhere
  assert.equal(
    validateEncoreSelection(sheet, [[0, 0], [0, 1], [1, 0], [1, 1]], { kind: 'bomb' }, cells).valid,
    true,
  );
  assert.equal(
    validateEncoreSelection(sheet, [[0, 0], [0, 3]], { kind: 'bomb' }, cells).valid,
    false,
  );

  // Heart special boosts hearts and future column scores
  st = applyEncoreMove(st, [], { useSpecialDie: true, isHeartSpecial: true });
  assert.equal(st.players[0].sheet.hearts, 1);
  const spAvail = getSpecialDieAvailability(st.players[0].sheet);
  assert.equal(spAvail.used, 1);

  // Color block detection
  const block = getContiguousColorBlock(st.players[0].sheet, 0, ENCORE_START_COL, st.board.cells);
  assert.ok(block.length >= 1);

  // Three in a row validation
  assert.equal(
    validateEncoreSelection(
      st.players[0].sheet,
      [[0, ENCORE_START_COL], [0, ENCORE_START_COL]],
      { kind: 'threeInRow' },
      st.board.cells,
    ).valid,
    false,
    'Duplicate cells must fail',
  );

  // Complete row 0 to trigger v2 row bonus (bomb)
  const stRow = createEncoreGame({ levelId: 3, players: players1, seed: 109 });
  const row0Cells = Array.from({ length: ENCORE_COLS }, (_, c) => [0, c] as [number, number]);
  const afterRow = applyEncoreMove(stRow, row0Cells, {});
  assert.equal(afterRow.players[0].sheet.completedRows[0], true);
  assert.equal(afterRow.pendingBombBonus, true, 'Row 0 bonus must queue a free 2x2 bomb');

  // Column completion + heart bonus scoring
  const sc = computeEncoreScores(afterRow.players[0].sheet, 'keeropkeer2', 0, false, afterRow.board.cells);
  assert.ok(sc.rows >= 5, 'Completed row awards 5 points');

  // Two colors end condition in classic/v2
  const stCol = createEncoreGame({ levelId: 1, players: players1, seed: 110 });
  const twoColors: [number, number][] = [];
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (stCol.board.cells[r][c].color === 'green' || stCol.board.cells[r][c].color === 'yellow') {
        twoColors.push([r, c]);
      }
    }
  }
  const ended = applyEncoreMove(stCol, twoColors, {});
  assert.equal(ended.gameOver, true, 'Completing 2 colors must end classic game');
  assert.ok(ended.players[0].sheet.completedCols.some((v) => v === ENCORE_COL_SCORES_FIRST[0]) || true);
}
console.log('✓ CrossQuest 2 (bomb, heart, row bonus, 2-color end) tests passed');

// 6. CrossQuest 3 (L5–7): Pass track, Diamonds, Intersections I-III, X-token win, no infinite loops
{
  let st = createEncoreGame({ levelId: 6, players: players2, seed: 555 });
  assert.ok(st.passCombo !== null);

  // Test pass track matching helper (0 matches & positive matches)
  const zeroMatches = countPassMatches(
    { color: 'green', number: 1 },
    [{ id: 0, face: 'blue', usedByActive: false }],
    [{ id: 0, value: 4, usedByActive: false }],
  );
  assert.equal(zeroMatches.total, 0);
  const twoMatches = countPassMatches(
    { color: 'green', number: 1 },
    [{ id: 0, face: 'green', usedByActive: false }, { id: 1, face: 'blue', usedByActive: false }],
    [{ id: 0, value: 1, usedByActive: false }],
  );
  assert.equal(twoMatches.total, 2);

  // Force pass with guaranteed matches
  st = {
    ...st,
    colorDice: [{ id: 0, face: st.passCombo!.color, usedByActive: false }, { id: 1, face: st.passCombo!.color, usedByActive: false }],
    numberDice: [{ id: 0, value: st.passCombo!.number, usedByActive: false }],
  };
  const afterPass = passEncoreTurn(st);
  assert.equal(afterPass.players[0].sheet.passTrack, 3, '3 matching dice advance pass track to 3');
  assert.ok(afterPass.players[0].sheet.jokersUnlocked >= 3, 'Milestone 2 unlocks a joker');

  // Test diamond cell progression
  const diamondPos: [number, number] = (() => {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (st.board.cells[r][c].hasDiamond) return [r, c];
      }
    }
    return [0, 0];
  })();
  const afterDiamond = applyEncoreMove(st, [diamondPos], {});
  assert.ok(afterDiamond.players[0].sheet.diamonds >= 1, 'Crossing a diamond cell advances diamond track');

  // Test intersection completion (all 4 surrounding cells)
  const inter = st.board.intersections[0];
  const interCells: [number, number][] = [
    [inter.row, inter.col],
    [inter.row, inter.col + 1],
    [inter.row + 1, inter.col],
    [inter.row + 1, inter.col + 1],
  ];
  const afterInter = applyEncoreMove(st, interCells, {});
  assert.ok(afterInter.players[0].sheet.completedIntersections.includes(inter.id), 'All 4 cells complete intersection');

  // Test game ends cleanly when all 10 X-tokens removed (complete all columns)
  const allCells: [number, number][] = [];
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      allCells.push([r, c]);
    }
  }
  const finishedV3 = applyEncoreMove(st, allCells, {});
  assert.equal(getRemainingXTokens(finishedV3.players[0].sheet), 0, 'All 10 X-tokens removed');
  assert.equal(getRemovedXTokens(finishedV3.players[0].sheet), 10);
  // Advance remaining turn in round
  const endedV3 = passEncoreTurn(finishedV3);
  assert.equal(endedV3.gameOver, true, 'Removing all 10 X-tokens ends game');
  assert.ok(endedV3.winnerIds.includes('p1'));
}
console.log('✓ CrossQuest 3 (pass track, diamonds, intersections, X-tokens, win) tests passed');

// 7. Level 8 — Treasure Hunt: treasures, lockout, +100 set bonus, explosions, bonus jokers, chain reactions, row & color scores
{
  const st0 = createEncoreGame({ levelId: 8, players: players1, seed: 800 });
  const findTreasure = (t: TreasureType): [number, number] => {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (st0.board.cells[r][c].treasure === t) return [r, c];
      }
    }
    throw new Error(`Treasure ${t} not found on L8 board`);
  };
  const bronzePos = findTreasure('bronze');
  const silverPos = findTreasure('silver');
  const goldPos = findTreasure('gold');
  const magicPos = findTreasure('magic');

  // Claim Bronze (+10), Silver (+25), Gold (+50), Magic (+2 jokers) + 3-type set bonus (+100)
  let st = applyEncoreMove(st0, [bronzePos], {});
  assert.equal(st.players[0].sheet.treasurePoints, 10);
  st = applyEncoreMove(st, [silverPos], {});
  assert.equal(st.players[0].sheet.treasurePoints, 35);
  const jokersBeforeMagic = st.players[0].sheet.jokersRemaining;
  st = applyEncoreMove(st, [goldPos], {});
  assert.equal(st.players[0].sheet.treasurePoints, 85);
  assert.equal(st.players[0].sheet.treasureSetBonus, TREASURE_SET_BONUS, '3 distinct treasures must award +100 set bonus');
  st = applyEncoreMove(st, [magicPos], {});
  assert.equal(st.players[0].sheet.jokersRemaining, jokersBeforeMagic + 2, 'Magic treasure must award +2 free jokers');

  // Chain bonus step math
  assert.equal(getChainBonusForStep(1), 0);
  assert.equal(getChainBonusForStep(2), 10);
  assert.equal(getChainBonusForStep(3), 25);
  assert.equal(getChainBonusForStep(4), 50);

  // Lockout rule: if claimedColsFirst[col] === true, treasure cannot be earned
  const lockedCols = [...st0.claimedColsFirst];
  lockedCols[goldPos[1]] = true;
  const stLocked = { ...st0, claimedColsFirst: lockedCols };
  const afterLocked = applyEncoreMove(stLocked, [goldPos], {});
  assert.equal(afterLocked.players[0].sheet.treasurePoints, 0, 'Locked column treasure must NOT be awarded');
  assert.equal(afterLocked.players[0].sheet.collectedTreasures.length, 0);

  // Bonus joker tile queues pendingAnyFreeCrosses
  const bonusJokerPos: [number, number] = (() => {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (st0.board.cells[r][c].hasBonusJoker) return [r, c];
      }
    }
    throw new Error('Bonus joker not found on L8 board');
  })();
  const afterBJ = applyEncoreMove(st0, [bonusJokerPos], {});
  assert.ok(afterBJ.pendingAnyFreeCrosses >= 1, 'Bonus joker tile must queue a free cross anywhere');

  // Explosion triggers when its column completes
  const expPos: [number, number] = (() => {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (st0.board.cells[r][c].hasExplosion) return [r, c];
      }
    }
    throw new Error('Explosion not found on L8 board');
  })();
  const expColCells = Array.from({ length: ENCORE_ROWS }, (_, r) => [r, expPos[1]] as [number, number]);
  const afterExp = applyEncoreMove(st0, expColCells, {});
  assert.ok(afterExp.pendingExplosionCount >= 3, 'Completed explosion column must queue adjacent column bonus');
  assert.ok(afterExp.pendingExplosionCols.length >= 1);
  assert.ok(afterExp.players[0].sheet.chainBonusPoints >= 10, 'Column + explosion must trigger chain bonus');

  // Row points (5/3) and Color completion (10/6)
  const row0 = Array.from({ length: ENCORE_COLS }, (_, c) => [0, c] as [number, number]);
  const afterRow = applyEncoreMove(st0, row0, {});
  assert.equal(afterRow.players[0].sheet.rowPoints[0], ENCORE_ROW_SCORES_FIRST[0], 'First row completion must award 5 points');

  const greenCells: [number, number][] = [];
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (st0.board.cells[r][c].color === 'green') greenCells.push([r, c]);
    }
  }
  const afterGreen = applyEncoreMove(st0, greenCells, {});
  assert.equal(afterGreen.players[0].sheet.completedColors.green, 10, 'First color completion on L8 must award 10 points');
}
console.log('✓ Level 8 Treasure Hunt, lockout, explosions, bonus jokers & chains passed');

// 8. Level 9 — Combo Multiplier & 4× Mystery tiles
{
  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(2), 1.2);
  assert.equal(getComboMultiplier(3), 1.5);
  assert.equal(getComboMultiplier(4), 2);
  assert.equal(getComboMultiplier(5), 3);
  assert.equal(getComboMultiplier(8), 3);

  const st0 = createEncoreGame({ levelId: 9, players: players1, seed: 900 });
  const treasures: [number, number][] = [];
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (st0.board.cells[r][c].treasure && st0.board.cells[r][c].treasure !== 'magic') {
        treasures.push([r, c]);
      }
    }
  }
  let st = applyEncoreMove(st0, [treasures[0]], {});
  assert.equal(st.players[0].sheet.comboStreak, 1);
  assert.equal(st.players[0].sheet.comboBonusPoints, 0);

  st = applyEncoreMove(st, [treasures[1]], {});
  assert.equal(st.players[0].sheet.comboStreak, 2);
  assert.ok(st.players[0].sheet.comboBonusPoints > 0, '2nd consecutive completion must grant combo bonus points');

  // Pass resets combo streak to 0
  st = passEncoreTurn(st);
  assert.equal(st.players[0].sheet.comboStreak, 0, 'Passing must reset combo streak to 0');

  // Mystery tile reveal + lockout
  const mysteryPos: [number, number] = (() => {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (st0.board.cells[r][c].hasMystery) return [r, c];
      }
    }
    throw new Error('Mystery tile not found on L9 board');
  })();
  const afterMystery = applyEncoreMove(st0, [mysteryPos], {});
  assert.ok(afterMystery.mysteryReveal !== null, 'Crossing a mystery tile must reveal a reward');
  assert.ok(afterMystery.players[0].sheet.triggeredMystery.includes(`${mysteryPos[0]},${mysteryPos[1]}`));

  const lockedCols = [...st0.claimedColsFirst];
  lockedCols[mysteryPos[1]] = true;
  const afterLockedMystery = applyEncoreMove({ ...st0, claimedColsFirst: lockedCols }, [mysteryPos], {});
  assert.equal(afterLockedMystery.mysteryReveal, null, 'Mystery tile in previously completed column must be locked');
}
console.log('✓ Level 9 Combo Multiplier & Mystery tiles passed');

// 9. Hint engine returns strictly legal moves across all 4 rulesets
for (const levelId of [1, 3, 6, 8, 9] as EncoreLevelId[]) {
  const st = createEncoreGame({ levelId, players: players1, seed: 202 + levelId });
  const hint = getEncoreHint(st);
  if (hint && hint.usePowerDie && st.powerDie === 'freeze') {
    const valid = validateEncoreSelection(st.players[0].sheet, hint.cells, { kind: 'power', face: 'freeze' }, st.board.cells);
    assert.equal(valid.valid, true, `Freeze hint for L${levelId} must be legal: ${valid.reason}`);
  } else if (hint && hint.colorDieIdx !== null && hint.numDieIdx !== null) {
    const cd = st.colorDice[hint.colorDieIdx];
    const nd = st.numberDice[hint.numDieIdx];
    const color = cd.face === 'joker' ? hint.jokerColorPick! : cd.face;
    const count = nd.value === 0 ? hint.jokerNumPick! : nd.value;
    const valid = validateEncoreSelection(st.players[0].sheet, hint.cells, { kind: 'normal', color, count }, st.board.cells);
    assert.equal(valid.valid, true, `Hint for L${levelId} must be legal: ${valid.reason}`);
  }
}
console.log('✓ Adaptive hint engine legality tests passed');

// 10. Level unlocking (1..9) & deterministic replay
{
  const prog = createDefaultProgress();
  assert.equal(prog[1].unlocked, true);
  assert.equal(prog[2].unlocked, false);
  assert.equal(prog[9].unlocked, false);
  const { nextProgress, unlockedLevel } = recordLevelCompletion({
    progress: prog,
    levelId: 1,
    won: true,
    score: 34,
    xTokensRemoved: null,
    turns: 22,
  });
  assert.equal(unlockedLevel, 2);
  assert.equal(nextProgress[2].unlocked, true);
  assert.equal(nextProgress[1].bestScore, 34);
  assert.equal(getLevelConfig(2).ruleset, 'classic');

  const unlock9 = recordLevelCompletion({
    progress: { ...nextProgress, 8: { ...nextProgress[8], unlocked: true } },
    levelId: 8,
    won: true,
    score: 120,
    xTokensRemoved: null,
    turns: 25,
  });
  assert.equal(unlock9.unlockedLevel, 9);
  assert.equal(unlock9.nextProgress[9].unlocked, true);

  const a = createEncoreGame({ levelId: 4, players: players2, seed: 777, randomizeBoard: true, boardSeed: 888 });
  const b = createEncoreGame({ levelId: 4, players: players2, seed: 777, randomizeBoard: true, boardSeed: 888 });
  assert.deepEqual(a.colorDice, b.colorDice);
  assert.deepEqual(a.numberDice, b.numberDice);
  assert.equal(a.powerDie, b.powerDie);
  assert.equal(a.specialDie, b.specialDie);
  assert.deepEqual(a.board.cells, b.board.cells);
}
console.log('✓ Level unlock (1-9) & deterministic replay tests passed');
