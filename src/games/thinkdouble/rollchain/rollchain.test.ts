import assert from 'node:assert/strict';
import {
  applySilverExtraMove,
  commitDieMove,
  computeAreaScores,
  createInitialGame,
  getBluePlusWhiteSum,
  getRoundBonusSpec,
  getSilverExtraTargets,
  getValidTargetsForDie,
  returnDieFromTray,
  rollDice,
  startReturnDiePhase,
} from './engine';
import { getAvailableActions, getRoundsForPlayerCount, getSoloRank } from './types';

// 1. Official Round counts (1-2p -> 6, 3p -> 5, 4p -> 4)
assert.equal(getRoundsForPlayerCount(1), 6);
assert.equal(getRoundsForPlayerCount(2), 6);
assert.equal(getRoundsForPlayerCount(3), 5);
assert.equal(getRoundsForPlayerCount(4), 4);

// 2. Round bonuses exist only in R1..R4
assert.ok(getRoundBonusSpec(1)?.kind === 'action');
assert.ok(getRoundBonusSpec(2)?.kind === 'action');
assert.ok(getRoundBonusSpec(3)?.kind === 'action');
assert.ok(getRoundBonusSpec(4)?.kind === 'chooseColor');
assert.equal(getRoundBonusSpec(5), null);
assert.equal(getRoundBonusSpec(6), null);

// 3. Official Silver die rule (PDF p.4 example):
// Roll: Silver 4, Yellow 2, Blue 5, Green 3, Pink 1, White 6
// Pick Silver 4 -> mark 4 in ANY color row -> Yellow 2, Green 3, Pink 1 move to platter ->
// trigger silverExtras allowing marking Yellow 2, Green 3, Pink 1 in their matching Silver rows!
const sGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'Felix' }], seed: 10 });
sGame.phase = 'selectDie';
sGame.rollsUsedThisTurn = 1;
sGame.dice = [
  { id: 0, color: 'silver', value: 4, location: 'active' },
  { id: 1, color: 'yellow', value: 2, location: 'active' },
  { id: 2, color: 'blue', value: 5, location: 'active' },
  { id: 3, color: 'green', value: 3, location: 'active' },
  { id: 4, color: 'pink', value: 1, location: 'active' },
  { id: 5, color: 'white', value: 6, location: 'active' },
];
const sChoices = getValidTargetsForDie(sGame.players[0].sheet, sGame.dice[0], sGame.dice);
assert.equal(sChoices.length, 4, 'Silver 4 can be marked in any of the 4 colored rows');
const pickGreen4 = sChoices.find((t) => t.silverRow === 'green')!;
const afterS4 = commitDieMove(sGame, 0, pickGreen4);
assert.equal(afterS4.players[0].sheet.silver.green[3], true);
assert.equal(afterS4.phase, 'silverExtras', 'Must prompt extra Silver marks for newly trayed dice');
assert.equal(afterS4.pendingSilverMarks.length, 3, 'Yellow 2, Green 3, Pink 1 queued');
assert.equal(afterS4.dice.find((d) => d.id === 1)?.location, 'tray');
assert.equal(afterS4.dice.find((d) => d.id === 2)?.location, 'active');

// Resolve first extra mark (Yellow 2 restricted to yellow row!)
const ex1Targets = getSilverExtraTargets(afterS4);
assert.equal(ex1Targets.length, 1);
assert.equal(ex1Targets[0].silverRow, 'yellow');
const afterEx1 = applySilverExtraMove(afterS4, ex1Targets[0]);
assert.equal(afterEx1.players[0].sheet.silver.yellow[1], true);

// Official Silver star score table [0, 2, 4, 7, 11, 16, 22]
const scSilver = computeAreaScores(afterEx1.players[0].sheet);
assert.equal(scSilver.silverByRow.green, 2);
assert.equal(scSilver.silverByRow.yellow, 2);
assert.equal(scSilver.silver, 4);

// 4. Yellow: circles trigger bonuses, ONLY crosses score points!
const yGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'Y' }], seed: 20 });
yGame.players[0].sheet.yellow[0][1].circled = true; // 3
yGame.players[0].sheet.yellow[0][2].circled = true; // 1
yGame.phase = 'selectDie';
yGame.rollsUsedThisTurn = 1;
yGame.dice = [{ id: 1, color: 'yellow', value: 6, location: 'active' }]; // completes row 0 with CIRCLES!
const yTargets = getValidTargetsForDie(yGame.players[0].sheet, yGame.dice[0], yGame.dice);
const row0Col3 = yTargets.find((t) => t.row === 0 && t.col === 3)!;
const afterYRow = commitDieMove(yGame, 1, row0Col3);
assert.equal(afterYRow.phase, 'freeBonus', 'Completing a Yellow row with circles triggers its bonus immediately');
assert.equal(afterYRow.bonusQueue[0].effect.kind, 'freeBlue');
assert.equal(computeAreaScores(afterYRow.players[0].sheet).yellow, 0, 'Circled-only cells score 0 points');

// 5. Blue: ALWAYS Blue + White sum, descending <= prev
const bGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'B' }], seed: 30 });
bGame.players[0].sheet.blue[0] = 7;
bGame.dice = [
  { id: 2, color: 'blue', value: 4, location: 'active' },
  { id: 5, color: 'white', value: 3, location: 'tray' }, // even when on platter!
];
assert.equal(getBluePlusWhiteSum(bGame.dice), 7);
const bValid = getValidTargetsForDie(bGame.players[0].sheet, bGame.dice[0], bGame.dice);
assert.equal(bValid.length, 1, 'Equal value 7 <= 7 is allowed');
assert.equal(bValid[0].value, 7);

// 6. Green: multiplier pairs (first*m1 - second*m2), NEGATIVE scores allowed!
const grGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'G' }], seed: 40 });
// Pair 1 (multipliers 2, 1): 5*2=10, 3*1=3 -> +7
grGame.players[0].sheet.green[0] = 10;
grGame.players[0].sheet.green[1] = 3;
// Pair 2 (multipliers 1, 1): 2*1=2, 5*1=5 -> -3!
grGame.players[0].sheet.green[2] = 2;
grGame.players[0].sheet.green[3] = 5;
const grScore = computeAreaScores(grGame.players[0].sheet);
assert.deepEqual(grScore.greenPairs.slice(0, 2), [7, -3]);
assert.equal(grScore.green, 4);

// 7. Pink threshold bonus
const pGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'P' }], seed: 50 });
pGame.phase = 'selectDie';
pGame.rollsUsedThisTurn = 1;
pGame.players[0].sheet.pink[0] = 3;
pGame.players[0].sheet.pink[1] = 4;
pGame.dice = [{ id: 4, color: 'pink', value: 1, location: 'active' }]; // slot 3 requires >=2 for +Return
const afterLowPink = commitDieMove(pGame, 4, getValidTargetsForDie(pGame.players[0].sheet, pGame.dice[0], pGame.dice)[0]);
assert.equal(getAvailableActions(afterLowPink.players[0].sheet.actions.returnDie), 0, 'Value 1 < 2 gives NO Return bonus');

// 8. Foxes = 0 if lowest area <= 0 (PDF p.7)
const fGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'F' }], seed: 60 });
fGame.players[0].sheet.foxes = 3;
fGame.players[0].sheet.silver.yellow = [true, true, true, true, true, true]; // 22
fGame.players[0].sheet.green[0] = 1;
fGame.players[0].sheet.green[1] = 5; // -4!
assert.equal(computeAreaScores(fGame.players[0].sheet).lowestPositiveArea, 0);
assert.equal(computeAreaScores(fGame.players[0].sheet).foxBonus, 0);

// 9. Return die action (Terughalen)
const rGame = createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'R' }], seed: 70 });
rGame.round = 3;
rGame.players[0].sheet.actions.returnDie.unlocked = 1;
rGame.phase = 'selectDie';
rGame.dice = [{ id: 0, color: 'silver', value: 2, location: 'tray' }];
const retArmed = startReturnDiePhase(rGame);
const retDone = returnDieFromTray(retArmed, 0);
assert.equal(retDone.dice[0].location, 'active');
assert.equal(getAvailableActions(retDone.players[0].sheet.actions.returnDie), 0);

// 10. Official Solo Rank Table (PDF p.8)
assert.equal(getSoloRank(330).label, 'Double Dutch Master!');
assert.equal(getSoloRank(120).label, 'Half as clever.');

// 11. Sanity roll
const rolled = rollDice(createInitialGame({ mode: 'solo', players: [{ id: 'p1', name: 'T' }], seed: 1 }));
assert.equal(rolled.rollsLeft, 2);

console.log('ALL OFFICIAL DOPPELT SO CLEVER PDF TESTS PASSED ✅');
