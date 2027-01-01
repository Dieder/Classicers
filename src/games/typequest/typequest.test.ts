import assert from 'node:assert/strict';
import { ACHIEVEMENTS, OPTIONAL_MODES, WORLDS } from './data/achievements';
import { FINGER_META, resolveTargetKey } from './data/keyboard';
import { LESSONS } from './data/lessons';
import {
  buildFullLearnedKeyPool,
  generateAdaptiveExercise,
  generateDailyBossPrompt,
  generateLearnedCode,
  getCoachAdvice,
  getWeakKeys,
  pickGoldenWord,
} from './learning/adaptiveEngine';
import {
  createDefaultSave,
  evaluateAchievements,
  markWeeklyProgress,
  recordKeyAttempt,
  recordOptionalModeResult,
  syncWorldUnlocks,
} from './learning/storage';

// 1. Curriculum integrity: 30 progressive lessons, 6 worlds, 10 achievements
assert.equal(LESSONS.length, 30, 'TypeQuest must have 30 lessons');
assert.equal(WORLDS.length, 6, 'TypeQuest must have 6 game worlds');
assert.ok(ACHIEVEMENTS.length >= 8, 'TypeQuest must have achievements');
for (let i = 0; i < LESSONS.length; i++) {
  assert.equal(LESSONS[i].id, i + 1, 'Lessons must be numbered 1..30');
  assert.equal(LESSONS[i].targetAccuracy, 95, 'Every lesson enforces 95% accuracy');
  assert.ok(LESSONS[i].exercises.nl.length > 0 && LESSONS[i].exercises.en.length > 0);
}

// 2. Fixed finger colors & opposite-hand Shift resolution
assert.equal(FINGER_META.leftPinky.colorHex, '#A855F7');
assert.equal(FINGER_META.leftRing.colorHex, '#3B82F6');
assert.equal(FINGER_META.leftMiddle.colorHex, '#10B981');
assert.equal(FINGER_META.leftIndex.colorHex, '#EAB308');
assert.equal(FINGER_META.rightIndex.colorHex, '#F97316');
assert.equal(FINGER_META.thumb.colorHex, '#64748B');

const upperA = resolveTargetKey('A');
assert.ok(upperA?.needsShift && upperA.shiftSide === 'ShiftRight', 'Left-hand capital A uses right Shift');
const upperJ = resolveTargetKey('J');
assert.ok(upperJ?.needsShift && upperJ.shiftSide === 'ShiftLeft', 'Right-hand capital J uses left Shift');

// 3. Adaptive weakness tracking & drill generator
const save = createDefaultSave();
for (let i = 0; i < 6; i++) {
  recordKeyAttempt(save, 'r', 't', 420);
  recordKeyAttempt(save, 't', 'r', 410);
  recordKeyAttempt(save, 'y', 'u', 500);
}
const weak = getWeakKeys(save.keyStats, 3);
assert.ok(weak.length === 3, 'Should identify top 3 weak keys');
const drill = generateAdaptiveExercise(save.keyStats, 'nl');
assert.ok(drill.targetKeys.includes('r') && drill.targetKeys.includes('t'));
assert.ok(drill.text.length > 10, 'Adaptive drill should contain generated pairs and words');

// 4. AI Coach rushing detection (high WPM, low accuracy)
save.recentSessions = [
  { timestamp: Date.now(), kind: 'lesson', label: 'Les 4', accuracy: 89, wpm: 28, passed: false },
];
const rushAdvice = getCoachAdvice(save);
assert.equal(rushAdvice.tone, 'warning');
assert.equal(rushAdvice.action.type, 'adaptive');

// 5. World unlocks & achievements
save.lessons[1] = { completed: true, bestAccuracy: 97, bestWpm: 22, stars: 3, attempts: 1 };
save.lessons[2] = { completed: true, bestAccuracy: 96, bestWpm: 24, stars: 2, attempts: 1 };
save.lessons[3] = { completed: true, bestAccuracy: 98, bestWpm: 25, stars: 3, attempts: 1 };
save.bestWpm = 25;
save.maxCombo = 26;
const unlocked = syncWorldUnlocks(save);
assert.ok(unlocked.includes('woordenbos'), 'Clearing lesson 3 must unlock Woordenbos');

const earned = evaluateAchievements(save).map((a) => a.id);
assert.ok(earned.includes('first_lesson'));
assert.ok(earned.includes('gold_accuracy'));
assert.ok(earned.includes('combo_master'));
assert.ok(earned.includes('wpm_20'));

// 6. Optional modes, learned-key codes, daily boss, golden words, weekly expedition & new achievements
assert.equal(OPTIONAL_MODES.length, 6, 'TypeQuest must have 6 optional modes');
const learnedPool = buildFullLearnedKeyPool(save);
assert.ok(learnedPool.letters.length > 0, 'Learned key pool should never be empty');
const code = generateLearnedCode(save, 5);
assert.equal(code.length, 5, 'Generated learned code must match requested length');
const allowedSet = new Set([...learnedPool.letters, ';']);
for (const ch of code) {
  assert.ok(
    allowedSet.has(ch.toLowerCase()),
    `Code character '${ch}' must be strictly from learned key pool`,
  );
}
const bossPrompt = generateDailyBossPrompt(save);
assert.ok(bossPrompt.text.length > 10 && bossPrompt.focusKeys.length > 0);
const golden = pickGoldenWord(save, 'nl');
assert.ok(golden.length >= 2, 'Golden word must be non-empty');

save.ghostTypistEarned = true;
save.forgedGear = [
  {
    id: 'test_gear',
    name: { nl: 'Test Kling', en: 'Test Blade' },
    quality: 'meesterwerk',
    accuracy: 96,
    effectHex: '#10B981',
    createdAt: Date.now(),
  },
];
recordOptionalModeResult(save, 'typedetective', 500, 96, 30, 18, true);
markWeeklyProgress(save, 'letterland');
markWeeklyProgress(save, 'ritmerun');
markWeeklyProgress(save, 'schaduwmissie');
markWeeklyProgress(save, 'duodefense');
markWeeklyProgress(save, 'glitchlab');
assert.ok(save.weeklyExpedition.rewardClaimed, 'Completing all 5 weekly items claims reward');

const earnedBonus = evaluateAchievements(save).map((a) => a.id);
assert.ok(earnedBonus.includes('ghost_typist'), 'Ghost Typist badge should unlock');
assert.ok(earnedBonus.includes('master_smith'), 'Master Smith badge should unlock');
assert.ok(earnedBonus.includes('case_closed'), 'Case Closed badge should unlock');
assert.ok(earnedBonus.includes('weekly_expedition'), 'Weekly Expedition badge should unlock');

console.log('All TypeQuest unit tests passed!');
