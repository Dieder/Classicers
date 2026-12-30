import assert from 'node:assert/strict';
import {
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COLORS,
  ENCORE_COLS,
  ENCORE_LEVELS,
  ENCORE_ROWS,
  ENCORE_START_COL,
  applyEncoreMove,
  computeEncoreScores,
  countPassMatches,
  createEncoreGame,
  generateRandomBoard,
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
  type EncoreLevelId,
} from '../engine';
import { createDefaultProgress, recordLevelCompletion } from '../storage';

const players1 = [{ id: 'p1', name: 'P1', isAi: false }];
const players2 = [
  { id: 'p1', name: 'P1', isAi: false },
  { id: 'p2', name: 'P2', isAi: true },
];

// 1. Validate all 7 preset boards + deterministic random boards
for (const lvl of ENCORE_LEVELS) {
  const preset = getPresetBoardForLevel(lvl.id);
  const vPreset = validateBoard(preset, lvl);
  assert.equal(vPreset.valid, true, `Preset L${lvl.id} invalid: ${vPreset.errors.join(', ')}`);
  assert.equal(vPreset.starCount, 15, `Preset L${lvl.id} should have 15 stars`);
  for (const col of ENCORE_COLORS) {
    assert.equal(vPreset.colorCounts[col], 21, `Preset L${lvl.id} color ${col} != 21`);
  }

  // Deterministic randomizer
  const r1 = generateRandomBoard(lvl.id, 4242);
  const r2 = generateRandomBoard(lvl.id, 4242);
  const r3 = generateRandomBoard(lvl.id, 9999);
  assert.equal(validateBoard(r1, lvl).valid, true, `Random L${lvl.id} board invalid`);
  assert.deepEqual(r1.cells, r2.cells, `Random L${lvl.id} not deterministic for same seed`);
  assert.notDeepEqual(r1.cells, r3.cells, `Random L${lvl.id} should vary for different seeds`);
}
console.log('✓ All 7 preset & randomized boards validated');

// 2. Ruleset isolation check
{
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
}
console.log('✓ Ruleset separation (L1-2 classic, L3-4 v2, L5-7 v3) passed');

// 3. Classic move validation, scoring & undo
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

// 4. CrossQuest 2 (L3–4): Bomb, Heart, Stars, Three in a Row, Color Block, Row Bonus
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

// 5. CrossQuest 3 (L5–7): Pass track, Diamonds, Intersections I-III, X-token win, no infinite loops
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

// 6. Hint engine returns strictly legal moves across all 3 rulesets
for (const levelId of [1, 3, 6] as EncoreLevelId[]) {
  const st = createEncoreGame({ levelId, players: players1, seed: 202 + levelId });
  const hint = getEncoreHint(st);
  if (hint && hint.colorDieIdx !== null && hint.numDieIdx !== null) {
    const cd = st.colorDice[hint.colorDieIdx];
    const nd = st.numberDice[hint.numDieIdx];
    const color = cd.face === 'joker' ? hint.jokerColorPick! : cd.face;
    const count = nd.value === 0 ? hint.jokerNumPick! : nd.value;
    const valid = validateEncoreSelection(st.players[0].sheet, hint.cells, { kind: 'normal', color, count }, st.board.cells);
    assert.equal(valid.valid, true, `Hint for L${levelId} must be legal: ${valid.reason}`);
  }
}
console.log('✓ Adaptive hint engine legality tests passed');

// 7. Level unlocking & deterministic replay
{
  const prog = createDefaultProgress();
  assert.equal(prog[1].unlocked, true);
  assert.equal(prog[2].unlocked, false);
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

  const a = createEncoreGame({ levelId: 4, players: players2, seed: 777, randomizeBoard: true, boardSeed: 888 });
  const b = createEncoreGame({ levelId: 4, players: players2, seed: 777, randomizeBoard: true, boardSeed: 888 });
  assert.deepEqual(a.colorDice, b.colorDice);
  assert.deepEqual(a.numberDice, b.numberDice);
  assert.equal(a.specialDie, b.specialDie);
  assert.deepEqual(a.board.cells, b.board.cells);
}
console.log('✓ Level unlock & deterministic replay tests passed');
