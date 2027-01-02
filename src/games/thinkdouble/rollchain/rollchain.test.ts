import assert from 'node:assert/strict';
import {
  applySilverExtraMove,
  commitDieMove,
  computeAreaScores,
  continueAfterActive,
  continueAfterPassive,
  createInitialGame,
  getBluePlusWhiteSum,
  getCurrentControlPlayerIndex,
  getFreeBonusTargets,
  getPendingExtraPlayerIndices,
  getRemainingExtraDice,
  getRoundBonusSpec,
  getSilverExtraTargets,
  getValidTargetsForDie,
  returnDieFromTray,
  rollDice,
  startExtraDiePhase,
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

// 12. Extra-die mandatory gate & per-player control index (2 players)
const eGame = createInitialGame({
  mode: 'classic',
  players: [
    { id: 'p0', name: 'Alice', isAi: false },
    { id: 'p1', name: 'Bob', isAi: false },
  ],
  seed: 99,
});
eGame.round = 2;
eGame.players[0].sheet.actions.extraDie = { unlocked: 2, used: 0 };
eGame.players[1].sheet.actions.extraDie = { unlocked: 1, used: 0 };
eGame.rollsUsedThisTurn = 3;
eGame.rollsLeft = 0;
eGame.phase = 'postActive';
eGame.dice = [
  { id: 0, color: 'silver', value: 3, location: 'used' },
  { id: 1, color: 'yellow', value: 2, location: 'tray' },
  { id: 2, color: 'blue', value: 4, location: 'tray' },
  { id: 3, color: 'green', value: 5, location: 'used' },
  { id: 4, color: 'pink', value: 2, location: 'tray' },
  { id: 5, color: 'white', value: 1, location: 'used' },
];

// Active player (Alice) proceeds to tray WITHOUT declining extra dice
const afterSkipWithoutDecline = continueAfterActive(eGame, false);
assert.equal(afterSkipWithoutDecline.phase, 'passiveOffer');
assert.equal(afterSkipWithoutDecline.passivePlayerIndex, 1);

// Passive player (Bob) clicks Extra Die -> control MUST stay on Bob (1), NOT snap back to Alice (0)!
const bobExtra = startExtraDiePhase(afterSkipWithoutDecline);
assert.equal(bobExtra.phase, 'extraDie');
assert.equal(getCurrentControlPlayerIndex(bobExtra), 1, 'Control must stay on passive player Bob during extraDie');
const bobPick = getValidTargetsForDie(bobExtra.players[1].sheet, bobExtra.dice[4], bobExtra.dice)[0];
const afterBobExtra = commitDieMove(bobExtra, 4, bobPick);
assert.equal(afterBobExtra.phase, 'passiveOffer', 'Returns to passiveOffer after Bob uses extra die before tray pick');

// Bob still has to pick his passive tray die (pick pink 2)
const bobTrayPick = getValidTargetsForDie(afterBobExtra.players[1].sheet, afterBobExtra.dice[1], afterBobExtra.dice)[0];
const afterBobPassive = commitDieMove(afterBobExtra, 1, bobTrayPick);

// Bob spent his extra die, so game MUST pause in postTurnExtraPhase for Alice (NOT advance turn!)
assert.equal(afterBobPassive.phase, 'postPassive', 'Must NOT advance while Alice still has extra dice');
assert.equal(afterBobPassive.postTurnExtraPhase, true);
assert.equal(getCurrentControlPlayerIndex(afterBobPassive), 0, 'Alice must get control for remaining extra dice');
assert.deepEqual(getPendingExtraPlayerIndices(afterBobPassive), [0]);
// Die #4 was used by Bob, so Alice MUST still be able to use die #4 as her extra die!
assert.ok(getRemainingExtraDice(afterBobPassive, 0).some((d) => d.id === 4), 'Alice can still use die #4 even though Bob used it');

// Alice explicitly declines -> NOW turn advances to Bob!
const afterAliceDecline = continueAfterPassive(afterBobPassive);
assert.equal(afterAliceDecline.activePlayerIndex, 1, 'Turn advances only after ALL players used or declined extra dice');
assert.equal(afterAliceDecline.postTurnExtraPhase, false);

// 13. Explicit decline in postActive prevents re-prompting active player after passive
const eGame2 = createInitialGame({
  mode: 'classic',
  players: [
    { id: 'p0', name: 'Alice', isAi: false },
    { id: 'p1', name: 'Bob', isAi: false },
  ],
  seed: 100,
});
eGame2.players[0].sheet.actions.extraDie = { unlocked: 1, used: 0 };
eGame2.players[1].sheet.actions.extraDie = { unlocked: 0, used: 0 };
eGame2.rollsUsedThisTurn = 3;
eGame2.rollsLeft = 0;
eGame2.phase = 'postActive';
eGame2.dice = [
  { id: 0, color: 'silver', value: 3, location: 'used' },
  { id: 1, color: 'yellow', value: 2, location: 'tray' },
  { id: 2, color: 'blue', value: 4, location: 'tray' },
  { id: 3, color: 'green', value: 5, location: 'used' },
  { id: 4, color: 'pink', value: 2, location: 'tray' },
  { id: 5, color: 'white', value: 1, location: 'used' },
];
const afterExplicitDecline = continueAfterActive(eGame2, true);
const bobOnlyPick = getValidTargetsForDie(afterExplicitDecline.players[1].sheet, afterExplicitDecline.dice[1], afterExplicitDecline.dice)[0];
const afterBobOnly = commitDieMove(afterExplicitDecline, 1, bobOnlyPick);
assert.equal(afterBobOnly.activePlayerIndex, 1, 'Advancing immediately when active explicitly declined and passive has 0 extra dice');

// 14. freeBonus targets respect passive/extra player (NOT always active player 0)
const fbGame = createInitialGame({
  mode: 'classic',
  players: [
    { id: 'p0', name: 'Alice', isAi: false },
    { id: 'p1', name: 'Bob', isAi: false },
  ],
  seed: 101,
});
fbGame.players[0].sheet.pink[0] = 6; // Alice has pink slot 0 filled
fbGame.phase = 'freeBonus';
fbGame.passivePlayerIndex = 1;
fbGame.extraDiePlayerIndex = 1;
fbGame.bonusQueue = [{ id: 'test-b', source: 'Test', effect: { kind: 'freePink', label: 'Gratis Roze' } }];
const fbTargets = getFreeBonusTargets(fbGame);
assert.equal(fbTargets[0].slotIndex, 0, 'Bob freePink bonus must target Bob slot 0, not Alice slot 1');

// 15. Active player picking 3rd die after 3 rolls with extra die MUST enter postActive (manual end turn)
const p3Game = createInitialGame({
  mode: 'classic',
  players: [
    { id: 'p0', name: 'Alice', isAi: false },
    { id: 'p1', name: 'Bob', isAi: false },
  ],
  seed: 102,
});
p3Game.players[0].sheet.actions.extraDie = { unlocked: 2, used: 0 };
p3Game.rollsUsedThisTurn = 3;
p3Game.rollsLeft = 0;
p3Game.phase = 'selectDie';
p3Game.dice = [
  { id: 0, color: 'silver', value: 3, location: 'used' },
  { id: 1, color: 'yellow', value: 2, location: 'tray' },
  { id: 2, color: 'blue', value: 4, location: 'tray' },
  { id: 3, color: 'green', value: 5, location: 'used' },
  { id: 4, color: 'pink', value: 4, location: 'active' },
  { id: 5, color: 'white', value: 1, location: 'tray' },
];
const p3Target = getValidTargetsForDie(p3Game.players[0].sheet, p3Game.dice[4], p3Game.dice)[0];
const after3rdPick = commitDieMove(p3Game, 4, p3Target);
assert.equal(after3rdPick.phase, 'postActive', 'After 3rd roll pick, active player with extra die MUST enter postActive');
assert.equal(getCurrentControlPlayerIndex(after3rdPick), 0, 'Control must stay on active player Alice');

// 16. Active player spending 1st extra die (with 2 available) MUST stay in postActive
const p3Extra = startExtraDiePhase(after3rdPick);
assert.equal(p3Extra.phase, 'extraDie');
const p3ExtraTarget = getValidTargetsForDie(p3Extra.players[0].sheet, p3Extra.dice[1], p3Extra.dice)[0];
const after1stExtra = commitDieMove(p3Extra, 1, p3ExtraTarget);
assert.equal(after1stExtra.phase, 'postActive', 'With 1 extra die still left, player MUST stay in postActive');
assert.equal(getCurrentControlPlayerIndex(after1stExtra), 0);

// 17. Active player manually ends turn -> advances to passive without re-prompting Alice later
const afterManualEnd = continueAfterActive(after1stExtra, true);
assert.equal(afterManualEnd.phase, 'passiveOffer');
assert.equal(afterManualEnd.passivePlayerIndex, 1);
const bobPickAfterManual = getValidTargetsForDie(afterManualEnd.players[1].sheet, afterManualEnd.dice[2], afterManualEnd.dice)[0];
const afterBobManual = commitDieMove(afterManualEnd, 2, bobPickAfterManual);
assert.equal(afterBobManual.activePlayerIndex, 1, 'After active manually ended turn, turn advances to Bob');

// 18. Active player finishing EARLY (roll 1, picking 6 drops all other dice to tray) with extra die MUST enter postActive
const earlyGame = createInitialGame({
  mode: 'classic',
  players: [
    { id: 'p0', name: 'Alice', isAi: false },
    { id: 'p1', name: 'Bob', isAi: false },
  ],
  seed: 103,
});
earlyGame.players[0].sheet.actions.extraDie = { unlocked: 1, used: 0 };
earlyGame.rollsUsedThisTurn = 1;
earlyGame.rollsLeft = 2;
earlyGame.phase = 'selectDie';
earlyGame.dice = [
  { id: 0, color: 'silver', value: 2, location: 'active' },
  { id: 1, color: 'yellow', value: 3, location: 'active' },
  { id: 2, color: 'blue', value: 1, location: 'active' },
  { id: 3, color: 'green', value: 4, location: 'active' },
  { id: 4, color: 'pink', value: 6, location: 'active' },
  { id: 5, color: 'white', value: 5, location: 'active' },
];
const earlyTarget = getValidTargetsForDie(earlyGame.players[0].sheet, earlyGame.dice[4], earlyGame.dice)[0];
const afterEarlyPick = commitDieMove(earlyGame, 4, earlyTarget);
assert.equal(afterEarlyPick.phase, 'postActive', 'Finishing early with 0 active dice and an extra die MUST enter postActive');
assert.equal(getCurrentControlPlayerIndex(afterEarlyPick), 0);

console.log('ALL OFFICIAL DOPPELT SO CLEVER PDF TESTS PASSED ✅');
