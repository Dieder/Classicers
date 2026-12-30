import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BookwormDictionary,
  findBonusWordCandidate,
  findWordsOnBoard,
  isWordStillOnBoard,
  pickProgressiveHint,
} from './dictionary';
import {
  advanceBurningTiles,
  applyGravityAndRefill,
  buildDailyChallengeConfig,
  calculateWordScore,
  createTile,
  determineBonusTileType,
  extinguishOneBurningTile,
  generatePlayableBoard,
  getComboMultiplier,
  getExtraSecondsForWord,
  getLongWordFireFactor,
  getProgressiveParams,
  getScarcityDotCount,
  isAdjacent,
  maybeAwardPowerUp,
  scrambleBoardLetters,
  validateWordSelection,
  xpRequiredForLevel,
} from './logic';
import { SeededRng } from './rng';
import { GRID_COLS, GRID_ROWS, type BookwormLanguage } from './types';

function loadDiskDict(lang: BookwormLanguage): BookwormDictionary {
  const filePath = path.resolve(process.cwd(), 'public/dictionaries', `${lang}.txt`);
  const words = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  return new BookwormDictionary(lang, words);
}

// 1. All 5 LibreOffice Dictionaries exist and contain valid words
const enDict = loadDiskDict('en');
assert.ok(enDict.size > 50000);
assert.ok(enDict.hasWord('BOOK'));
assert.ok(enDict.hasWord('BOOKS'));
assert.ok(enDict.hasWord('PLAYING'));

for (const [lang, expectedWord] of [
  ['fr', 'BONJOUR'],
  ['nl', 'BOEK'],
  ['de', 'HAUS'],
  ['es', 'LIBRO'],
] as Array<[BookwormLanguage, string]>) {
  const d = loadDiskDict(lang);
  assert.ok(d.size > 30000);
  assert.ok(d.hasWord(expectedWord));
}

// 2. Time rewards & progressive difficulty scaling
assert.equal(getExtraSecondsForWord(3, 1), 0);
assert.equal(getExtraSecondsForWord(4, 1), 1);
assert.equal(getExtraSecondsForWord(5, 1), 3);
assert.equal(getExtraSecondsForWord(6, 1), 5);
assert.equal(getExtraSecondsForWord(7, 1), 8);
assert.equal(getExtraSecondsForWord(8, 1), 12);
assert.equal(getExtraSecondsForWord(8, 16), Math.round(12 * 0.6));
assert.equal(getProgressiveParams(1).hintBaseDelay, 7);
assert.equal(getProgressiveParams(16).hintBaseDelay, 15);

// 3. Combo multiplier ladder
assert.equal(getComboMultiplier(1), 1);
assert.equal(getComboMultiplier(2), 1.5);
assert.equal(getComboMultiplier(3), 2);
assert.equal(getComboMultiplier(4), 2.5);
assert.equal(getComboMultiplier(5), 3);
assert.equal(getComboMultiplier(9), 3);

// 4. Scoring formula with combo & double score & 10x tile multiplier cap
const scoreResult = calculateWordScore(
  [
    createTile('B', 0, 0, 'en', 'GOLD'),
    createTile('O', 0, 1, 'en', 'NORMAL'),
    createTile('O', 0, 2, 'en', 'SAPPHIRE'),
    createTile('K', 0, 3, 'en', 'DIAMOND'),
  ],
  1,
  { comboCount: 3, doubleScoreActive: true },
);
assert.equal(scoreResult.tileMult, 10);
assert.equal(scoreResult.comboMult, 2);
assert.equal(scoreResult.bonusWordMult, 1);
assert.equal(scoreResult.total, Math.round(10 * 1.5 * 10 * 1 * 2 * 2));

const doubledBonusResult = calculateWordScore(
  [
    createTile('B', 0, 0, 'en', 'NORMAL'),
    createTile('O', 0, 1, 'en', 'NORMAL'),
    createTile('O', 0, 2, 'en', 'NORMAL'),
    createTile('K', 0, 3, 'en', 'NORMAL'),
    createTile('S', 0, 4, 'en', 'NORMAL'),
  ],
  1,
  { isBonusWord: true },
);
const normalResult = calculateWordScore(
  [
    createTile('B', 0, 0, 'en', 'NORMAL'),
    createTile('O', 0, 1, 'en', 'NORMAL'),
    createTile('O', 0, 2, 'en', 'NORMAL'),
    createTile('K', 0, 3, 'en', 'NORMAL'),
    createTile('S', 0, 4, 'en', 'NORMAL'),
  ],
  1,
);
assert.equal(doubledBonusResult.bonusWordMult, 2);
assert.equal(doubledBonusResult.total, normalResult.total * 2, 'Bonus word doubles word score');

// 4b. Scarcity yellow dots & longer words reducing fire spawn rate
assert.equal(getScarcityDotCount(1), 0);
assert.equal(getScarcityDotCount(2), 1);
assert.equal(getScarcityDotCount(3), 2);
assert.equal(getScarcityDotCount(5), 3);
assert.equal(getScarcityDotCount(10), 4);
assert.ok(getLongWordFireFactor(3) > getLongWordFireFactor(4));
assert.ok(getLongWordFireFactor(4) > getLongWordFireFactor(5));
assert.ok(getLongWordFireFactor(5) > getLongWordFireFactor(6));
assert.ok(getLongWordFireFactor(6) > getLongWordFireFactor(7));

// 5. Adjacency & validation
assert.ok(isAdjacent({ row: 1, col: 1 }, { row: 2, col: 2 }));
assert.ok(!isAdjacent({ row: 0, col: 0 }, { row: 0, col: 2 }));
const testBoard = Array.from({ length: GRID_ROWS }, (_, r) =>
  Array.from({ length: GRID_COLS }, (_, c) => createTile('A', r, c, 'en')),
);
testBoard[0][0] = createTile('B', 0, 0, 'en');
testBoard[0][1] = createTile('O', 0, 1, 'en');
testBoard[0][2] = createTile('O', 0, 2, 'en');
testBoard[0][3] = createTile('K', 0, 3, 'en');
assert.equal(
  validateWordSelection(testBoard, [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }, { row: 0, col: 3 }], enDict, 3).valid,
  true,
);

// 6. Gravity & atomic column refill
const gravBoard = Array.from({ length: GRID_ROWS }, (_, r) =>
  Array.from({ length: GRID_COLS }, (_, c) => createTile(String.fromCharCode(65 + r), r, c, 'en')),
);
const { nextBoard, newTileIds } = applyGravityAndRefill(
  gravBoard,
  [{ row: 6, col: 0 }, { row: 4, col: 0 }],
  'en',
  new SeededRng(42),
  'GOLD',
);
assert.equal(nextBoard[6][0].letter, 'F');
assert.equal(nextBoard[5][0].letter, 'D');
assert.equal(newTileIds.length, 2);
assert.ok(nextBoard[0][0].type === 'GOLD' || nextBoard[1][0].type === 'GOLD');

// 7. Burning tiles (RED, ORANGE, PURPLE) + extinguish power-up
const burnBoard = Array.from({ length: GRID_ROWS }, (_, r) =>
  Array.from({ length: GRID_COLS }, (_, c) => createTile('E', r, c, 'en')),
);
burnBoard[GRID_ROWS - 1][2] = createTile('R', GRID_ROWS - 1, 2, 'en', 'BURNING', 2, 'RED');
burnBoard[0][0] = createTile('P', 0, 0, 'en', 'BURNING', 2, 'PURPLE');
// Purple accelerates bottom RED tile from 2 -> 0 -> Game Over!
const burnRes = advanceBurningTiles(burnBoard, 'NORMAL', 5, new SeededRng(1), { allowSpawn: false, kindFilter: 'TURN' });
assert.equal(burnRes.gameOver, true, 'Purple burning tile accelerates Red tile to Game Over');

const ext = extinguishOneBurningTile(burnBoard);
assert.equal(ext.removed, true);
assert.equal(ext.nextBoard[GRID_ROWS - 1][2].burning, false, 'Extinguisher prioritizes lowest burning tile');

// 8. Bonus word verification, power-up drops, daily determinism & hints
const daily = buildDailyChallengeConfig('2026-12-26', 'en');
const boardA = generatePlayableBoard('en', new SeededRng(daily.seed), enDict, 3);
const bonus = findBonusWordCandidate(boardA, enDict, 4);
assert.ok(bonus && isWordStillOnBoard(boardA, bonus.word, enDict), 'Bonus word must be formable on board');
assert.ok(maybeAwardPowerUp(5, 5, 0, 2, new SeededRng(7)) !== null, 'Combo of 5 guarantees power-up');
assert.ok(maybeAwardPowerUp(5, 1, 3, 2, new SeededRng(7)) !== null, 'Removing 3 burning tiles guarantees power-up');
assert.equal(maybeAwardPowerUp(8, 5, 3, 1, new SeededRng(7)), null, 'Power-ups unlock from level 2');

const foundWords = findWordsOnBoard(boardA, enDict, 3, { maxResults: 10 });
assert.ok(foundWords.length >= 1);
const h2 = pickProgressiveHint(boardA, enDict, 3, 2, undefined, { isAuto: true });
assert.ok(h2 && h2.highlightedCoords.length >= 2, 'Hint 2 highlights 2 adjacent letters');
const h4 = pickProgressiveHint(boardA, enDict, 3, 4);
assert.ok(h4 && h4.highlightedCoords.length >= 3);

// 9. Bonus tile thresholds (5+ -> Gold, 2+ Gold/Green -> Sapphire/Diamond), scramble & XP
assert.equal(determineBonusTileType(8, 0, 'NORMAL', new SeededRng(1)), 'DIAMOND');
assert.equal(determineBonusTileType(5, 0, 'NORMAL', new SeededRng(1)), 'GOLD');
const comboGem = determineBonusTileType(4, 2, 'NORMAL', new SeededRng(42));
assert.ok(comboGem === 'SAPPHIRE' || comboGem === 'DIAMOND', '2+ Gold/Green tiles spawn Sapphire or Diamond');
const scrambled = scrambleBoardLetters(boardA, 'en', enDict, 3, new SeededRng(99));
assert.equal(scrambled.length, GRID_ROWS);
assert.equal(xpRequiredForLevel(1), 1000);

console.log('All upgraded Bookworm tests passed (Time Attack, Combos, Bonus Words, Hazards, Power-Ups, 5 LibreOffice dicts).');
