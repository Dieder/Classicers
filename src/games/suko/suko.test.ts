import assert from 'node:assert/strict';
import {
  generateDailySukoPuzzle,
  generateSukoPuzzle,
  verifyRegionConnectivity,
} from './generator';
import { requestProgressiveHint } from './hints';
import { calculateSukoScore, evaluateNewAchievements } from './scoring';
import { findSolutions, validateBoard } from './solver';
import { createDefaultSukoStats } from './storage';
import { DIFFICULTY_ORDER, HINT_PENALTIES } from './types';

// 1. Validate generation, uniqueness, connectivity, and sums across ALL 5 difficulties
for (const diff of DIFFICULTY_ORDER) {
  const puzzle = generateSukoPuzzle({ difficulty: diff, maxAttempts: 250 });
  assert.equal(puzzle.size, 3);
  assert.equal(puzzle.solution.length, 9);
  assert.deepEqual([...puzzle.solution].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);

  // All 3 regions connected & sum to 45
  assert.equal(verifyRegionConnectivity(puzzle.regionMap), true, `${diff} regions must be connected`);
  const regionTotal = puzzle.regions.reduce((s, r) => s + r.target, 0);
  assert.equal(regionTotal, 45, `${diff} region targets must total 45`);
  assert.equal(puzzle.circleSums.length, 4);

  // Exact uniqueness guarantee
  const sols = findSolutions(puzzle, puzzle.givens, 2);
  assert.equal(sols.length, 1, `${diff} puzzle must have EXACTLY 1 solution`);
  assert.deepEqual(sols[0], puzzle.solution);

  // Solved board validates clean
  const solvedCheck = validateBoard(puzzle, puzzle.solution);
  assert.equal(solvedCheck.solved, true);
  assert.equal(solvedCheck.validPartial, true);
  assert.equal(solvedCheck.errorCells.length, 0);
}

// 2. Deterministic daily seed reproducibility
const dailyA = generateDailySukoPuzzle('2026-12-26', 'MEDIUM');
const dailyB = generateDailySukoPuzzle('2026-12-26', 'MEDIUM');
assert.deepEqual(dailyA.solution, dailyB.solution);
assert.deepEqual(dailyA.regionMap, dailyB.regionMap);
assert.deepEqual(dailyA.givens, dailyB.givens);

// 3. Partial board must NOT be marked wrong just because currentSum !== target
const easy = generateSukoPuzzle({ difficulty: 'EASY', seed: 123456 });
const partialCheck = validateBoard(easy, easy.givens);
assert.equal(partialCheck.validPartial, true, 'Starting valid givens must not report errors');
assert.equal(partialCheck.solved, false);

// 4. Duplicate digit & contradiction detection
const dupBoard = [...easy.givens];
const firstEmpty = dupBoard.findIndex((v) => v === null);
const firstGiven = dupBoard.find((v) => v !== null)!;
dupBoard[firstEmpty] = firstGiven;
const dupCheck = validateBoard(easy, dupBoard);
assert.equal(dupCheck.validPartial, false);
assert.ok(dupCheck.duplicateCells.length >= 2);

const badHint = requestProgressiveHint({
  puzzle: easy,
  entries: dupBoard,
  currentHintLevel: 0,
  currentTargetKey: '',
});
assert.equal(badHint.hint?.type, 'CONTRADICTION', 'Hint engine must report contradictions instead of inventing deductions');

// 5. Progressive 4-level hint progression (Highlight -> Explanation -> Candidates -> Reveal)
let hLevel: 0 | 1 | 2 | 3 | 4 = 0;
let hKey = '';
const levelsSeen: number[] = [];
const penaltiesSeen: number[] = [];
for (let i = 0; i < 4; i++) {
  const res = requestProgressiveHint({
    puzzle: easy,
    entries: easy.givens,
    currentHintLevel: hLevel,
    currentTargetKey: hKey,
  });
  assert.ok(res.hint);
  levelsSeen.push(res.hint!.level);
  penaltiesSeen.push(res.hint!.scorePenalty);
  hLevel = res.nextLevel;
  hKey = res.targetKey;
  if (i === 3) {
    assert.equal(res.hint!.type, 'REVEAL_NUMBER');
    assert.ok(res.hint!.revealCell !== undefined);
    assert.equal(res.hint!.revealValue, easy.solution[res.hint!.revealCell!]);
  }
}
assert.deepEqual(levelsSeen, [1, 2, 3, 4]);
assert.deepEqual(penaltiesSeen, [HINT_PENALTIES[1], HINT_PENALTIES[2], HINT_PENALTIES[3], HINT_PENALTIES[4]]);

// 6. Hint on completed puzzle returns null
const doneHint = requestProgressiveHint({
  puzzle: easy,
  entries: easy.solution,
  currentHintLevel: 0,
  currentTargetKey: '',
});
assert.equal(doneHint.hint, null);

// 7. Scoring & bonus calculations
const score = calculateSukoScore({
  difficulty: 'MEDIUM',
  elapsedSeconds: 180,
  hintsUsed: 0,
  hintPenaltyTotal: 0,
  mistakes: 0,
  timerEnabled: true,
});
assert.equal(score.baseScore, 500);
assert.equal(score.noHintBonus, 125);
assert.equal(score.perfectBonus, 100);
assert.equal(score.timeBonus, 75);
assert.equal(score.finalScore, 800);

const floored = calculateSukoScore({
  difficulty: 'BEGINNER',
  elapsedSeconds: 999,
  hintsUsed: 5,
  hintPenaltyTotal: 500,
  mistakes: 4,
  timerEnabled: true,
});
assert.equal(floored.finalScore, 0, 'Final score must never drop below zero');

// 8. Achievements
const baseStats = createDefaultSukoStats();
baseStats.totalCompleted = 1;
const earned = evaluateNewAchievements({
  stats: baseStats,
  difficulty: 'EASY',
  elapsedSeconds: 90,
  hintsUsed: 0,
  mistakes: 0,
});
assert.ok(earned.includes('first_steps'));
assert.ok(earned.includes('no_help'));
assert.ok(earned.includes('perfect_logic'));
assert.ok(earned.includes('speed_solver'));

console.log('All Suko generation, uniqueness, hints, validation, and scoring tests passed!');
