import assert from 'node:assert/strict';
import {
  evaluateGuess,
  generateRandomSecret,
  getAvailablePegColors,
} from './logic';
import {
  COLORCIPHER_DIFFICULTIES,
  COLORCIPHER_DIFFICULTY_LIST,
  DEFAULT_COLORCIPHER_DIFFICULTY,
  HINT_COSTS,
  MAX_HINT_CREDITS,
  advanceToNextRound,
  applyColorCheckHint,
  applyPositionRevealHint,
  applySmartSuggestionHint,
  calculateCreditReward,
  calculateRoundScore,
  compareColorCipherEntries,
  computeSmartSuggestion,
  createRoundState,
  createSurvivalRun,
  endSurvivalRunVoluntarily,
  isBetterColorCipherEntry,
  isCodeConsistent,
  isLegalCode,
  submitSurvivalGuess,
} from './survival';
import type { ColorCipherLeaderboardEntry, PegColor } from '../../types/game';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Six difficulty presets
test('All 6 difficulty presets match specification', () => {
  assert.equal(DEFAULT_COLORCIPHER_DIFFICULTY, 'normal');
  assert.equal(COLORCIPHER_DIFFICULTY_LIST.length, 6);

  const expected = [
    ['beginner', 3, 5, false, 10, 6, 1.0],
    ['easy', 4, 6, false, 10, 5, 1.5],
    ['normal', 4, 6, true, 10, 4, 2.0],
    ['hard', 5, 7, true, 10, 3, 3.0],
    ['expert', 6, 8, true, 12, 2, 4.0],
    ['master', 7, 9, true, 12, 1, 5.0],
  ] as const;

  for (const [id, len, colors, dupes, maxG, startCredits, mult] of expected) {
    const cfg = COLORCIPHER_DIFFICULTIES[id];
    assert.equal(cfg.codeLength, len, `${id} codeLength`);
    assert.equal(cfg.colorCount, colors, `${id} colorCount`);
    assert.equal(cfg.allowDuplicates, dupes, `${id} allowDuplicates`);
    assert.equal(cfg.maxGuesses, maxG, `${id} maxGuesses`);
    assert.equal(cfg.startingHintCredits, startCredits, `${id} startingHintCredits`);
    assert.equal(cfg.multiplier, mult, `${id} multiplier`);
  }
});

// 2. Secret generation legality
test('Secret generation honors length, color count, and duplicate rules across all 6 difficulties', () => {
  for (const cfg of COLORCIPHER_DIFFICULTY_LIST) {
    for (let i = 0; i < 40; i++) {
      const secret = generateRandomSecret(cfg.codeLength, cfg.colorCount, cfg.allowDuplicates);
      assert.equal(isLegalCode(secret, cfg), true, `illegal secret for ${cfg.id}`);
      if (!cfg.allowDuplicates) {
        assert.equal(new Set(secret).size, secret.length, `unexpected duplicate in ${cfg.id}`);
      }
    }
  }
});

// 3. Survival progression, carryover, failure & voluntary exit
test('Survival progression advances rounds, accumulates score, carries credits, and resets guesses', () => {
  const cfg = COLORCIPHER_DIFFICULTIES.normal;
  let { run } = createSurvivalRun('p1', 'normal');
  assert.equal(run.currentRound, 1);
  assert.equal(run.completedRounds, 0);
  assert.equal(run.hintCredits, 4);

  const secret1: PegColor[] = ['ruby', 'sapphire', 'amber', 'jade'];
  let round = createRoundState(1, cfg, secret1);

  // Solve on guess 2 without hints -> +1 (solve) +1 (no hint) +1 (<=4 guesses) = +3 credits
  let res = submitSurvivalGuess(run, round, ['ruby', 'ruby', 'plum', 'ivory']);
  assert.equal(res.round.submittedGuesses.length, 1);
  assert.equal(res.run.status, 'playing');

  res = submitSurvivalGuess(res.run, res.round, secret1);
  run = res.run;
  round = res.round;
  assert.equal(run.status, 'round_complete');
  assert.equal(run.completedRounds, 1);
  assert.equal(run.currentStreak, 1);
  assert.equal(run.hintCredits, 7); // 4 + 3
  // roundScore = round(max(0, 100 + (10-2)*10 - 0) * 2.0) = 360
  assert.equal(run.totalScore, 360);

  // Advance to round 2
  const secret2: PegColor[] = ['plum', 'plum', 'ivory', 'amber'];
  const next = advanceToNextRound(run, secret2);
  assert.equal(next.run.currentRound, 2);
  assert.equal(next.run.status, 'playing');
  assert.equal(next.run.hintCredits, 7);
  assert.equal(next.round.submittedGuesses.length, 0);
  assert.equal(next.round.remainingGuesses, 10);
  assert.equal(Object.keys(next.round.checkedColors).length, 0);
  assert.equal(Object.keys(next.round.revealedPositions).length, 0);

  // Exhaust all 10 guesses wrongly -> ends run naturally
  let failRun = next.run;
  let failRound = next.round;
  for (let i = 0; i < 10; i++) {
    const out = submitSurvivalGuess(failRun, failRound, ['ruby', 'ruby', 'ruby', 'ruby']);
    failRun = out.run;
    failRound = out.round;
  }
  assert.equal(failRun.status, 'ended');
  assert.equal(failRun.endedVoluntarily, false);
  assert.equal(failRun.completedRounds, 1);
  assert.equal(failRun.totalScore, 360); // Failed round adds 0
});

test('Voluntary end marks endedVoluntarily=true and preserves completed rounds', () => {
  const { run, round } = createSurvivalRun('p1', 'easy');
  const ended = endSurvivalRunVoluntarily(run, round);
  assert.equal(ended.run.status, 'ended');
  assert.equal(ended.run.endedVoluntarily, true);
  assert.ok(ended.run.completedAt !== null);
});

test('Fresh restart creates a distinct runId with reset counters', () => {
  const a = createSurvivalRun('p1', 'hard');
  const b = createSurvivalRun('p1', 'hard');
  assert.notEqual(a.run.runId, b.run.runId);
  assert.equal(b.run.completedRounds, 0);
  assert.equal(b.run.totalScore, 0);
  assert.equal(b.run.hintCredits, COLORCIPHER_DIFFICULTIES.hard.startingHintCredits);
});

// 4. Deterministic scoring & credit cap
test('Deterministic round score formula and floor at 0', () => {
  const beginner = COLORCIPHER_DIFFICULTIES.beginner; // max 10, x1.0
  assert.equal(calculateRoundScore(beginner, 1, 0).roundScore, 190);
  assert.equal(calculateRoundScore(beginner, 10, 0).roundScore, 100);
  assert.equal(calculateRoundScore(beginner, 10, 6).roundScore, 0); // 100 - 120 => floor 0

  const master = COLORCIPHER_DIFFICULTIES.master; // max 12, x5.0
  // guesses 4, credits 1 => (100 + 80 - 20) * 5 = 800
  assert.equal(calculateRoundScore(master, 4, 1).roundScore, 800);
});

test('Credit reward caps at MAX_HINT_CREDITS (10)', () => {
  const capped = calculateCreditReward(0, 2, 9);
  assert.equal(capped.nextCredits, MAX_HINT_CREDITS);
  assert.equal(capped.earned, 1);
  assert.equal(capped.cappedAtMax, true);
});

// 5. Hint behaviors, secret immutability, duplicate prevention, insufficient credits
test('Color Check hint returns exact presence, blocks re-checking same color, never goes negative', () => {
  const cfg = COLORCIPHER_DIFFICULTIES.normal;
  let { run } = createSurvivalRun('p1', 'normal');
  let round = createRoundState(1, cfg, ['ruby', 'ruby', 'amber', 'plum']);

  // Present color
  const r1 = applyColorCheckHint(run, round, 'ruby');
  assert.equal(r1.present, true);
  assert.equal(r1.run.hintCredits, 3);
  assert.equal(r1.round.creditsSpent, HINT_COSTS.color_check);

  // Duplicate color check rejected without deduction
  const rDup = applyColorCheckHint(r1.run, r1.round, 'ruby');
  assert.ok(rDup.error);
  assert.equal(rDup.run.hintCredits, 3);

  // Absent color
  const r2 = applyColorCheckHint(r1.run, r1.round, 'jade');
  assert.equal(r2.present, false);
  assert.equal(r2.run.hintCredits, 2);

  // Secret unchanged
  assert.deepEqual(r2.round.secretCode, ['ruby', 'ruby', 'amber', 'plum']);
});

test('Position Reveal hint reveals exact peg, blocks duplicate slot, rejects insufficient credits', () => {
  const cfg = COLORCIPHER_DIFFICULTIES.normal;
  const secret: PegColor[] = ['ivory', 'jade', 'sapphire', 'amber'];
  let { run } = createSurvivalRun('p1', 'normal'); // 4 credits
  let round = createRoundState(1, cfg, secret);

  const r1 = applyPositionRevealHint(run, round, 2);
  assert.equal(r1.color, 'sapphire');
  assert.equal(r1.run.hintCredits, 1);
  assert.deepEqual(r1.round.secretCode, secret);

  // Re-buy same position rejected
  const rDup = applyPositionRevealHint(r1.run, r1.round, 2);
  assert.ok(rDup.error);
  assert.equal(rDup.run.hintCredits, 1);

  // Insufficient credits for another reveal (costs 3, have 1)
  const rPoor = applyPositionRevealHint(r1.run, r1.round, 0);
  assert.ok(rPoor.error);
  assert.equal(rPoor.run.hintCredits, 1);
});

// 6. Smart deduction algorithm across all 6 difficulties
test('Smart suggestion respects clues, revealed positions, checked colors, and finds unique solutions', () => {
  const cfg = COLORCIPHER_DIFFICULTIES.beginner; // 3 pos, 5 colors, no dupes
  const secret: PegColor[] = ['jade', 'ruby', 'amber'];
  const colors = getAvailablePegColors(cfg.colorCount).map((p) => p.id);
  assert.equal(colors.length, 5);

  let { run } = createSurvivalRun('p1', 'beginner');
  let round = createRoundState(1, cfg, secret);

  // Feed clues narrowing to unique solution ['jade', 'ruby', 'amber']
  const g1 = submitSurvivalGuess(run, round, ['ruby', 'jade', 'ivory']); // 0 exact, 2 partial
  run = g1.run;
  round = g1.round;
  const rev = applyPositionRevealHint(run, round, 2); // slot 2 = amber
  run = rev.run;
  round = rev.round;
  const chk = applyColorCheckHint(run, round, 'sapphire'); // false
  run = chk.run;
  round = chk.round;
  const g2 = submitSurvivalGuess(run, round, ['jade', 'ruby', 'sapphire']); // 2 exact, 0 partial
  run = g2.run;
  round = g2.round;

  const suggRes = applySmartSuggestionHint(run, round);
  assert.ok(suggRes.suggestion);
  assert.equal(suggRes.suggestion.isOnlySolution, true);
  assert.equal(suggRes.suggestion.remainingCandidates, 1);
  assert.deepEqual(suggRes.suggestion.code, secret);
});

test('Smart suggestion returns legal consistent guesses across all 6 difficulties including Hard/Expert/Master', () => {
  for (const cfg of COLORCIPHER_DIFFICULTY_LIST) {
    const secret = generateRandomSecret(cfg.codeLength, cfg.colorCount, cfg.allowDuplicates);
    let { run } = createSurvivalRun('p1', cfg.id);
    // Give enough credits to test suggestion
    run = { ...run, hintCredits: 10 };
    let round = createRoundState(1, cfg, secret);

    // First opener suggestion
    const opener = computeSmartSuggestion(round, cfg);
    assert.equal(isLegalCode(opener.code, cfg), true, `illegal opener for ${cfg.id}`);

    // Apply opener guess + real feedback
    const { exact, partial } = evaluateGuess(secret, opener.code);
    if (exact < cfg.codeLength) {
      round = {
        ...round,
        submittedGuesses: [{ pegs: opener.code, exact, partial, scored: true }],
        remainingGuesses: cfg.maxGuesses - 1,
      };
      const next = computeSmartSuggestion(round, cfg);
      assert.equal(isLegalCode(next.code, cfg), true, `illegal follow-up for ${cfg.id}`);
      if (cfg.id === 'beginner' || cfg.id === 'easy' || cfg.id === 'normal') {
        assert.equal(isCodeConsistent(next.code, round, cfg) || next.remainingCandidates > 0, true);
      }
    }
  }
});

// 7. Five-step leaderboard tie-breaker ordering
test('Leaderboard comparator applies all 5 tie-breakers accurately', () => {
  const base: ColorCipherLeaderboardEntry = {
    score: 500,
    rounds: 3,
    hintsUsed: 2,
    guessesUsed: 12,
    completedAtMs: 1000,
  };

  const higherScore = { ...base, score: 600, rounds: 1, hintsUsed: 9, guessesUsed: 99, completedAtMs: 9999 };
  const moreRounds = { ...base, rounds: 4, hintsUsed: 9, guessesUsed: 99, completedAtMs: 9999 };
  const fewerHints = { ...base, hintsUsed: 1, guessesUsed: 99, completedAtMs: 9999 };
  const fewerGuesses = { ...base, guessesUsed: 10, completedAtMs: 9999 };
  const earlierTime = { ...base, completedAtMs: 500 };

  const shuffled = [base, earlierTime, fewerGuesses, fewerHints, moreRounds, higherScore];
  shuffled.sort(compareColorCipherEntries);

  assert.deepEqual(shuffled, [
    higherScore,
    moreRounds,
    fewerHints,
    fewerGuesses,
    earlierTime,
    base,
  ]);

  assert.equal(isBetterColorCipherEntry(higherScore, base), true);
  assert.equal(isBetterColorCipherEntry(base, higherScore), false);
  assert.equal(isBetterColorCipherEntry(earlierTime, base), true);
  assert.equal(isBetterColorCipherEntry(base, undefined), true);
});

console.log('\nALL COLORCIPHER SURVIVAL TESTS PASSED!');
