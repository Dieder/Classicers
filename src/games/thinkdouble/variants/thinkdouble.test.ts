import assert from 'node:assert/strict';
import {
  C3_BROWN_VALUES,
  commitC3Move,
  computeC3Scores,
  createC3Game,
  getC3SoloRank,
  getC3ValidTargets,
} from './doubletrouble/engine';
import {
  C4_GREY_COLS,
  C4_GREY_COL_SCORES,
  C4_GREY_ROWS,
  C4_GREY_ZONES,
  applyC4Polish,
  commitC4Move,
  computeC4Scores,
  createC4Game,
  getC4SoloRank,
  getC4ValidTargets,
} from './doubledutch/engine';
import {
  ENCORE_BOARD,
  ENCORE_START_COL,
  applyEncoreMove,
  computeEncoreScores,
  createEncoreGame,
  getEncoreSoloRank,
  validateEncoreSelection,
} from '../../encore/engine';

// ── CLEVER HOCH DREI TESTS ──
{
  let st = createC3Game({ mode: 'solo', players: [{ id: 'p1', name: 'P1', isAi: false }], seed: 101 });
  assert.equal(st.maxRounds, 6, 'Solo Clever3 must run 6 rounds');
  assert.equal(st.players[0].sheet.actions.reroll.unlocked, 1, 'Round 1 bonus unlocks +1 reroll');

  // Yellow active roll I restricts to row 0
  st.phase = 'selectDie';
  st.rollsUsedThisTurn = 1;
  st.dice = st.dice.map((d) => ({ ...d, location: 'active' as const, value: d.color === 'yellow' ? 3 : 4 }));
  const yActive = getC3ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'yellow')!, st.dice, {
    rollIndex: 0,
    isPassive: false,
    isExtra: false,
  });
  assert.equal(yActive.length, 1);
  assert.equal(yActive[0].row, 0, 'Roll 1 Yellow must use row I');

  // Yellow passive restricts to 6 grey boxes (row I: 5,6; row II: 3,4; row III: 1,2)
  const yPass = getC3ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'yellow')!, st.dice, {
    rollIndex: 0,
    isPassive: true,
    isExtra: false,
  });
  assert.equal(yPass.length, 1);
  assert.equal(yPass[0].row, 1, 'Passive Yellow 3 must use row II grey box');

  // Blue centered-7 allows 6 left and 8 right
  st.dice = st.dice.map((d) =>
    d.color === 'blue' ? { ...d, value: 4 } : d.color === 'white' ? { ...d, value: 2 } : d,
  );
  const bLeft = getC3ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'blue')!, st.dice, {
    rollIndex: 0,
    isPassive: false,
    isExtra: false,
  });
  assert.ok(bLeft.some((t) => t.slotIndex === 5 && t.value === 6), 'Blue 4+2=6 goes left of 7');

  // Blue extreme bonus (+4 for <=4 or >=10)
  st.players[0].sheet.blue[5] = 6;
  st.players[0].sheet.blue[4] = 5;
  st.players[0].sheet.blue[3] = 4;
  const scBlue = computeC3Scores(st.players[0].sheet);
  assert.equal(scBlue.blueExtremes, 4, 'Blue value 4 yields +4 bonus');

  // Turquoise multi-cross when another used die matches
  st.usedDiceIdsThisTurn = [st.dice.find((d) => d.color === 'yellow')!.id];
  st.dice = st.dice.map((d) => (d.color === 'yellow' || d.color === 'turquoise' ? { ...d, value: 5 } : d));
  const turTargets = getC3ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'turquoise')!, st.dice, {
    rollIndex: 1,
    isPassive: false,
    isExtra: false,
    usedDiceIds: st.usedDiceIdsThisTurn,
  });
  assert.equal(turTargets[0].extraTurquoiseCount, 1, 'Matching die grants +1 extra Turquoise cross');

  // Pink slot 0 is ALWAYS bonus mode (half rounded up)
  st.dice = st.dice.map((d) => (d.color === 'pink' ? { ...d, value: 5 } : d));
  const pTargets = getC3ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'pink')!, st.dice, {
    rollIndex: 0,
    isPassive: false,
    isExtra: false,
  });
  assert.equal(pTargets.length, 1, 'Pink slot 1 cannot choose points mode');
  assert.equal(pTargets[0].value, 3, 'Pink ceil(5/2) = 3');

  // Brown strictly right
  assert.equal(C3_BROWN_VALUES.length, 12);
  st.players[0].sheet.brown[4] = true;
  const brDie = st.dice.find((d) => d.color === 'brown')!;
  brDie.value = 1;
  const brTargets = getC3ValidTargets(st.players[0].sheet, brDie, st.dice, {
    rollIndex: 0,
    isPassive: false,
    isExtra: false,
  });
  assert.ok(brTargets.every((t) => (t.slotIndex ?? -1) > 4), 'Brown must stay strictly right of last crossed');

  assert.equal(getC3SoloRank(460).label, 'Clever Cubed!');
  console.log('✓ Double Trouble tests passed');
}

// ── CLEVER 4EVER TESTS ──
{
  let st = createC4Game({ mode: 'solo', players: [{ id: 'p1', name: 'P1', isAi: false }], seed: 202 });
  assert.equal(st.maxRounds, 6);
  st.phase = 'selectDie';
  st.dice = st.dice.map((d) => ({ ...d, location: 'active' as const, value: d.color === 'blue' ? 4 : d.color === 'white' ? 2 : 3 }));

  // Blue intersection rule (row 4, col 2 -> indices 3, 1)
  const bTargets = getC4ValidTargets(st.players[0].sheet, st.dice.find((d) => d.color === 'blue')!, st.dice);
  assert.equal(bTargets.length, 1);
  assert.equal(bTargets[0].row, 3);
  assert.equal(bTargets[0].col, 1);

  // Yellow +/- rows + col 0 completion bonus (+10)
  st.players[0].sheet.yellow[0][0] = 5;
  st.players[0].sheet.yellow[1][0] = 4; // -4
  st.players[0].sheet.yellow[2][0] = 6; // +6
  const scFull = computeC4Scores(st.players[0].sheet);
  assert.equal(scFull.yellowCols, 10, 'Completed col 0 yields +10');
  assert.equal(scFull.yellow, 12, 'Yellow = +6 - 4 + 10 = 12');

  // Green split-triangle doubles from 4th slot (index 3)
  st.players[0].sheet.greenTop[3] = 5;
  st.players[0].sheet.greenBottom[3] = 4;
  assert.equal(computeC4Scores(st.players[0].sheet).green, 18, 'Green slot #4 = (5+4)*2 = 18');

  // Pink writing a 3 auto-writes a second 3
  const pDie = st.dice.find((d) => d.color === 'pink')!;
  pDie.value = 3;
  const pT = getC4ValidTargets(st.players[0].sheet, pDie, st.dice)[0];
  st = commitC4Move(st, pDie.id, pT);
  assert.equal(st.players[0].sheet.pink[0]?.value, 3);
  assert.equal(st.players[0].sheet.pink[1]?.value, 3, 'Pink 3 must duplicate into next slot');

  // Grey 4x16 exact partition & starters
  assert.equal(C4_GREY_ROWS, 4);
  assert.equal(C4_GREY_COLS, 16);
  assert.deepEqual(C4_GREY_COL_SCORES, [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11]);
  const seenGrey = new Set<string>();
  for (const z of C4_GREY_ZONES) {
    assert.ok(z.cells.length >= 1 && z.cells.length <= 6, `Grey zone ${z.id} size must be 1..6`);
    for (const [r, c] of z.cells) {
      assert.ok(r >= 0 && r < 4 && c >= 0 && c < 16);
      const key = `${r},${c}`;
      assert.ok(!seenGrey.has(key), `Duplicate grey cell ${key}`);
      seenGrey.add(key);
    }
  }
  assert.equal(seenGrey.size, 64, 'All 64 grey cells must be partitioned exactly once');

  const gSt = createC4Game({ mode: 'solo', players: [{ id: 'p1', name: 'P1', isAi: false }], seed: 9 });
  gSt.phase = 'selectDie';
  const gDie = gSt.dice.find((d) => d.color === 'grey')!;
  gDie.location = 'active';
  gDie.value = 3;
  const gT3 = getC4ValidTargets(gSt.players[0].sheet, gDie, gSt.dice);
  assert.deepEqual(gT3.map((t) => t.greyZoneId), [0], 'With grey=3, only starter size-1 dark zone is legal');
  gDie.value = 4;
  const gT4 = getC4ValidTargets(gSt.players[0].sheet, gDie, gSt.dice);
  assert.deepEqual(gT4.map((t) => t.greyZoneId), [0, 1], 'With grey=4, both starters (1 dark & 4 light) are legal');

  // Completing both starter zones fills column 0 (all 4 rows) => 1 pt + polishSilver + reroll
  let gAfter = commitC4Move(gSt, gDie.id, gT4.find((t) => t.greyZoneId === 0)!);
  assert.equal(gAfter.players[0].sheet.actions.polishSilver.unlocked, 1, 'Starter zone 0 grants polishSilver');
  gAfter.phase = 'selectDie';
  const gDie2 = gAfter.dice.find((d) => d.color === 'grey')!;
  gDie2.location = 'active';
  gDie2.value = 4;
  const gNext = getC4ValidTargets(gAfter.players[0].sheet, gDie2, gAfter.dice).find((t) => t.greyZoneId === 1)!;
  gAfter = commitC4Move(gAfter, gDie2.id, gNext);
  assert.equal(gAfter.players[0].sheet.actions.reroll.unlocked, 2, 'Starter zone 1 grants reroll (+1 on top of R1)');
  assert.equal(computeC4Scores(gAfter.players[0].sheet).grey, 1, 'Full col 0 (4 rows) scores 1 pt');

  // Zone 11 carries two bonuses (polishSilver & freeBlue)
  const z11 = C4_GREY_ZONES.find((z) => z.id === 11)!;
  assert.equal(z11.bonuses.length, 2);

  // Polish Silver +/-1
  st.players[0].sheet.actions.polishSilver.unlocked = 1;
  st = applyC4Polish(st, 1);
  assert.equal(st.polishDelta, 1, 'Polish silver increases modifier by +1');

  assert.equal(getC4SoloRank(460).label, 'Clever 4ever!');
  console.log('✓ Double Dutch tests passed');
}

// ── ONE MORE ENCORE! TESTS ──
{
  let st = createEncoreGame({
    variant: 'encore2',
    players: [{ id: 'p1', name: 'P1', isAi: false }],
    seed: 303,
  });
  const s0 = st.players[0].sheet;
  assert.equal(s0.jokersRemaining, 8);
  assert.equal(s0.specialUnlocked, 1);

  // First move must touch Column H
  const badStart = validateEncoreSelection(s0, [[0, 0]], { kind: 'normal', color: 'green', count: 1 });
  assert.equal(badStart.valid, false, 'First move outside Col H must fail');

  // Valid move on Col H (row 0, col 7)
  const startCellColor = ENCORE_BOARD[0][ENCORE_START_COL].color;
  const goodStart = validateEncoreSelection(s0, [[0, ENCORE_START_COL]], {
    kind: 'normal',
    color: startCellColor,
    count: 1,
  });
  assert.equal(goodStart.valid, true, 'First move on Col H matching color must succeed');

  // Bomb 2x2 works anywhere without touching Col H
  const bombOk = validateEncoreSelection(s0, [[0, 0], [0, 1], [1, 0], [1, 1]], { kind: 'bomb' });
  assert.equal(bombOk.valid, true, '2x2 bomb must be valid anywhere');
  const bombBad = validateEncoreSelection(s0, [[0, 0], [0, 2]], { kind: 'bomb' });
  assert.equal(bombBad.valid, false, 'Bomb wider than 2x2 must fail');

  // Apply move unlocks golden die on (0,7) -> specialUnlocked becomes 2 if golden
  const hadGolden = ENCORE_BOARD[0][ENCORE_START_COL].hasGoldenDie;
  st = applyEncoreMove(st, [[0, ENCORE_START_COL]], {});
  if (hadGolden) {
    assert.equal(st.players[0].sheet.specialUnlocked, 2, 'Golden die unlocks extra special die');
  }

  // Unchecked stars penalize -2 each
  const sc = computeEncoreScores(st.players[0].sheet, 'encore2');
  assert.equal(sc.starPenalty, -30, '15 unchecked stars = -30 pts');

  assert.equal(getEncoreSoloRank(95, 'encore2').label, 'So there are super heroes!');
  console.log('✓ One More Encore! tests passed');
}
