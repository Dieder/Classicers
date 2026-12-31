import assert from 'node:assert/strict';
import { getChickenSkin, isSkinUnlocked } from './data/chickens';
import { DIFFICULTY_CONFIGS } from './data/difficulty';
import { getLevelConfig, LEVELS } from './data/levels';
import { evaluateNewAchievements } from './game/AchievementSystem';
import {
  checkChickenCollectible,
  checkChickenNearMiss,
  checkChickenObstacleHit,
  checkEggBossHit,
  checkEggObstacleHit,
} from './game/CollisionSystem';
import { ObstacleSpawner } from './game/ObstacleSpawner';
import { stepChickenPhysics } from './game/PhysicsSystem';
import { getComboMilestoneLabel, getComboMultiplier, ScoreSystem } from './game/ScoreSystem';
import { createDefaultSave, parseSaveData, serializeSaveData } from './game/storage';
import { GestureRecognizer, isPlausibleHandLandmarks, type HandLandmarkPoint } from './input/GestureRecognizer';
import type { BossState, ChickenState, ObstacleEntity } from './types';

function makeHand(wristX: number, wristY: number, opennessRatio: number): HandLandmarkPoint[] {
  const pts: HandLandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: wristX, y: wristY }));
  pts[0] = { x: wristX, y: wristY };
  pts[9] = { x: wristX, y: wristY - 0.1 }; // palmSize = 0.1
  for (const tip of [8, 12, 16, 20]) {
    pts[tip] = { x: wristX, y: wristY - 0.1 * opennessRatio };
  }
  return pts;
}

// 1. Gesture recognizer: low confidence ignored
{
  const gr = new GestureRecognizer({ confidenceThreshold: 0.6 });
  const out = gr.processFrame([{ landmarks: makeHand(0.5, 0.5, 2.0), confidence: 0.3 }], 0.05, 0.1);
  assert.equal(out.control.flapPulse, false);
  assert.equal(out.snapshot.handsDetected, 0);
}

// 2. Gesture recognizer: flapping cycle triggers flapPulse
{
  const gr = new GestureRecognizer({ confidenceThreshold: 0.5, flapSensitivity: 1.5 });
  let flapped = false;
  let t = 0;
  for (const y of [0.35, 0.52, 0.68, 0.50, 0.30, 0.22]) {
    t += 0.05;
    const out = gr.processFrame([{ landmarks: makeHand(0.5, y, 1.8), confidence: 0.9 }], 0.05, t);
    if (out.control.flapPulse) flapped = true;
  }
  assert.equal(flapped, true, 'Expected down-to-up hand motion to trigger flapPulse');
}

// 3. Gesture recognizer: closed fist triggers eggPulse & suppresses flap
{
  const gr = new GestureRecognizer({ confidenceThreshold: 0.5 });
  let egged = false;
  let t = 0;
  for (let i = 0; i < 6; i++) {
    t += 0.05;
    const out = gr.processFrame([{ landmarks: makeHand(0.5, 0.55, 0.9), confidence: 0.92 }], 0.05, t);
    if (out.control.eggPulse) {
      egged = true;
      assert.equal(out.control.flapPulse, false, 'Fist must not trigger flapPulse');
    }
  }
  assert.equal(egged, true, 'Expected sustained fist to trigger eggPulse');
}

// 4. Gesture recognizer: both hands high triggers turbo after 0.8s
{
  const gr = new GestureRecognizer({ confidenceThreshold: 0.5 });
  let turbo = false;
  let t = 0;
  for (let i = 0; i < 20; i++) {
    t += 0.05;
    const out = gr.processFrame(
      [
        { landmarks: makeHand(0.35, 0.18, 1.8), confidence: 0.9 },
        { landmarks: makeHand(0.65, 0.18, 1.8), confidence: 0.9 },
      ],
      0.05,
      t,
    );
    if (out.control.turboActive) turbo = true;
  }
  assert.equal(turbo, true, 'Expected two raised hands for >0.8s to trigger turboActive');
}

// 5. Gesture recognizer: single open hand held still triggers pause after 2s
{
  const gr = new GestureRecognizer({ confidenceThreshold: 0.5 });
  let paused = false;
  let t = 0;
  for (let i = 0; i < 48; i++) {
    t += 0.05;
    const out = gr.processFrame([{ landmarks: makeHand(0.5, 0.5, 1.9), confidence: 0.9 }], 0.05, t);
    if (out.control.pausePulse) paused = true;
  }
  assert.equal(paused, true, 'Expected single steady open hand for 2s to trigger pausePulse');
}

// 6. Physics: flap lifts chicken upward & space level has lower gravity
{
  const baseChicken: ChickenState = {
    x: 0, y: 4, vx: 0, vy: 0, tilt: 0, wobble: 0, wingAngle: 0, wingVelocity: 0,
    squashX: 1, squashY: 1, scaredLevel: 0, beakOpen: 0, happyTimer: 0, strainTimer: 0,
    hurtSpinTimer: 0, invincibleTimer: 0, turboActive: false, turboEnergy: 100,
    superSeedTimer: 0, goldenFeatherTimer: 0, panicModeTimer: 0, panicMeter: 0,
    eggAmmo: 5, maxEggAmmo: 5, eggCooldown: 0, activeEggUpgrade: 'normal', eggUpgradeTimer: 0,
    lives: 3, maxLives: 3, lowSkimTime: 0, wasDangerouslyLow: false,
  };
  const c1 = { ...baseChicken };
  stepChickenPhysics({
    chicken: c1, dt: 1 / 60, flapPulse: true, flapStrength: 1, steer: 0, windStrength: 0,
    elapsedTime: 0, level: getLevelConfig(1), difficulty: DIFFICULTY_CONFIGS.NORMAL, skin: getChickenSkin('classic'),
  });
  assert.ok(c1.vy > 3.5, 'Flap should add positive upward velocity');

  const earth = { ...baseChicken };
  const space = { ...baseChicken };
  stepChickenPhysics({
    chicken: earth, dt: 0.05, flapPulse: false, flapStrength: 1, steer: 0, windStrength: 0,
    elapsedTime: 0, level: getLevelConfig(1), difficulty: DIFFICULTY_CONFIGS.NORMAL, skin: getChickenSkin('classic'),
  });
  stepChickenPhysics({
    chicken: space, dt: 0.05, flapPulse: false, flapStrength: 1, steer: 0, windStrength: 0,
    elapsedTime: 0, level: getLevelConfig(9), difficulty: DIFFICULTY_CONFIGS.NORMAL, skin: getChickenSkin('classic'),
  });
  assert.ok(space.vy > earth.vy, 'Space level (Level 9) should have lower gravity');
}

// 7. Collisions & near-miss
{
  const obs: ObstacleEntity = {
    id: 1, kind: 'fence', x: 0, y: 4, w: 1, h: 2, vx: 0, vy: 0, baseY: 4,
    phase: 0, destructible: true, hp: 1, broken: false, nearMissed: false, isDangerous: true, spinSpeed: 0,
    wobbleAmp: 0, passed: false, swoopTargetY: null, zapTimer: 2, zapWarning: false, zapActive: false,
  };
  assert.equal(checkChickenObstacleHit(0.1, 4, obs), true);
  assert.equal(checkChickenObstacleHit(2.5, 4, obs), false);
  assert.equal(checkChickenNearMiss(1.3, 4, obs), true);

  assert.equal(
    checkEggObstacleHit(
      { id: 2, kind: 'normal', x: 0, y: 4, vx: 5, vy: 0, radius: 0.3, rot: 0, active: true, bouncesLeft: 0, pierceLeft: 0, hitIds: [] },
      obs,
    ),
    true,
  );
  assert.equal(
    checkChickenCollectible(0, 4, { id: 3, kind: 'corn', x: 0.4, y: 4, radius: 0.5, phase: 0, collected: false }),
    true,
  );
  const boss: BossState = {
    kind: 'angry_rooster', name: 'Angry Rooster', x: 7, y: 4, targetY: 4, hp: 3, maxHp: 3,
    phase: 1, attackTimer: 1, telegraphTimer: 0, attackType: 'idle', weakPointOffsetY: 0.35,
    hitFlash: 0, defeated: false, defeatTimer: 0,
  };
  assert.equal(
    checkEggBossHit(
      { id: 4, kind: 'golden', x: 6.5, y: 4.3, vx: 10, vy: 0, radius: 0.34, rot: 0, active: true, bouncesLeft: 0, pierceLeft: 0, hitIds: [] },
      boss,
    ),
    true,
  );
}

// 8. Scoring, combo milestones & timer extension
{
  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(3), 2);
  assert.equal(getComboMultiplier(6), 3);
  assert.equal(getComboMultiplier(10), 5);
  assert.equal(getComboMultiplier(15), 6);
  assert.equal(getComboMultiplier(20), 8);

  assert.equal(getComboMilestoneLabel(3), 'NICE FLAP!');
  assert.equal(getComboMilestoneLabel(6), 'UNHINGED!');
  assert.equal(getComboMilestoneLabel(10), 'BARNSTORMER!');
  assert.equal(getComboMilestoneLabel(15), 'ABSOLUTE POULTRY!');
  assert.equal(getComboMilestoneLabel(20), 'FEATHERED LEGEND!');

  const s = new ScoreSystem();
  s.addCorn(100, 1);
  s.addCorn(100, 1);
  const third = s.addCorn(100, 1);
  assert.equal(third.points, 200, '3rd corn should apply 2x multiplier');
  assert.equal(third.milestone, 'NICE FLAP!', '3rd corn should trigger NICE FLAP! milestone');

  s.tick(3.0);
  const ratioBefore = s.timerRatio;
  s.addNearMiss(1);
  assert.ok(s.timerRatio > ratioBefore, 'Near miss should extend combo timer');

  const hit = s.addEnemyHit(1, 3);
  assert.equal(hit.milestone, 'UNHINGED!', 'Egg hit combo boost to 6 should trigger UNHINGED!');

  s.addBossDefeat(2);
  assert.equal(s.bossPoints, 4000);
  s.resetCombo();
  assert.equal(s.combo, 0);
  assert.equal(s.timerRatio, 0);
}

// 9. Levels & Achievements & Skins
{
  assert.equal(LEVELS.length, 10, 'Game must have 10 progressive levels');
  assert.equal(LEVELS[4].boss, 'angry_rooster', 'Level 5 must be Angry Rooster boss');
  assert.equal(LEVELS[9].boss, 'mega_rooster', 'Level 10 must be Mega Rooster boss');

  const unlocked = evaluateNewAchievements([], {
    totalDistance: 120,
    totalCorn: 60,
    totalEggsHit: 20,
    completedLevelWithoutHit: true,
    triggeredPanicMode: true,
    defeatedBosses: ['angry_rooster'],
    reachedSpace: true,
    completedGame: false,
  });
  assert.ok(unlocked.length >= 6);

  const save = createDefaultSave();
  save.stats.highScore = 12500;
  save.stats.totalCorn = 55;
  assert.equal(isSkinUnlocked(getChickenSkin('grandpa'), save.stats), true);
  assert.equal(isSkinUnlocked(getChickenSkin('disco'), save.stats), true);
  assert.equal(getChickenSkin('ninja').perk.steerMult, 1.35);
  assert.equal(getChickenSkin('pirate').perk.defaultEggKind, 'explosive');
  assert.equal(getChickenSkin('super').perk.defaultEggKind, 'golden');
  assert.equal(getChickenSkin('disco').perk.comboTimerBonus, 1.4);
  assert.equal(getChickenSkin('robot').perk.startingLivesBonus, 1);
  assert.equal(getChickenSkin('grandpa').perk.gravityMult, 0.84);
}

// 9b. Spawner defaults, egg upgrade crates & motivational sky banners
{
  const spawner = new ObstacleSpawner();
  const obs = spawner.spawnObstacle(getLevelConfig(1), 15, () => 0.2);
  assert.equal(obs.wobbleAmp, 0);
  assert.equal(obs.passed, false);
  assert.equal(obs.swoopTargetY, null);
  assert.equal(obs.zapWarning, false);
  assert.equal(obs.zapActive, false);

  // Force collectible power-up branch -> egg_upgrade
  let calls = 0;
  const seq = [0.8, 0.1, 0.2, 0.5];
  const crate = spawner.spawnCollectibleArc(15, () => seq[calls++ % seq.length]);
  assert.equal(crate[0].kind, 'egg_upgrade');
  assert.ok(crate[0].eggUpgradeKind, 'egg_upgrade crate should specify an egg kind');

  // Force humor event -> banner (last index of 5)
  const banner = spawner.spawnHumorEvent(() => 0.95);
  assert.equal(banner.kind, 'banner');
  assert.ok(banner.bannerText && banner.bannerText.length > 0, 'Banner humor event should include text');
}

// 10. Save/Load persistence & resilience
{
  const save = createDefaultSave();
  save.settings.difficulty = 'HARD';
  save.settings.sfxVolume = 0.4;
  save.stats.highScore = 9876;
  save.stats.levelStars[1] = 3;
  const parsed = parseSaveData(serializeSaveData(save));
  assert.equal(parsed.settings.difficulty, 'HARD');
  assert.equal(parsed.settings.sfxVolume, 0.4);
  assert.equal(parsed.stats.highScore, 9876);
  assert.equal(parsed.stats.levelStars[1], 3);

  const corrupted = parseSaveData('{not-valid-json');
  assert.equal(corrupted.settings.difficulty, 'NORMAL');
  assert.equal(corrupted.stats.highScore, 0);
}

// 11. Direct Game Over transition (no replay)
{
  const { GameEngine } = await import('./game/GameEngine');
  const engine = new GameEngine();
  let lastPhase = engine.phase;
  const unsub = engine.subscribe((snap) => {
    lastPhase = snap.phase;
  });

  engine.startLevel(1, true);
  assert.equal(lastPhase, 'playing');

  // Place a fence right on the chicken with 1 life remaining
  engine.chicken.lives = 1;
  engine.chicken.invincibleTimer = 0;
  engine.obstacles.push({
    id: 99999,
    kind: 'fence',
    x: engine.chicken.x,
    y: engine.chicken.y,
    w: 1.5,
    h: 2.5,
    vx: 0,
    vy: 0,
    baseY: engine.chicken.y,
    phase: 0,
    destructible: true,
    hp: 1,
    broken: false,
    nearMissed: false,
    isDangerous: true,
    spinSpeed: 0,
    wobbleAmp: 0,
    passed: false,
    swoopTargetY: null,
    zapTimer: 2,
    zapWarning: false,
    zapActive: false,
  });

  engine.tick(0.05, { flapPulse: false, flapStrength: 1, steer: 0, eggPulse: false, turboActive: false, pausePulse: false });
  assert.equal(engine.phase, 'gameover');
  assert.equal(lastPhase, 'gameover', 'Final hit must immediately transition to gameover and emit snapshot');

  unsub();
  engine.dispose();
}

// 12. Continuous level progression (no next-level popup) & ground fences
{
  const { GameEngine } = await import('./game/GameEngine');
  const engine = new GameEngine();
  let lastPhase = engine.phase;
  const unsub = engine.subscribe((snap) => {
    lastPhase = snap.phase;
  });

  engine.startLevel(1, true);
  engine.completeLevel();
  assert.equal(engine.level.id, 2, 'Clearing level 1 must advance straight to level 2');
  assert.equal(engine.phase, 'playing', 'Intermediate level clear must keep phase playing (no popup)');
  assert.equal(lastPhase, 'playing');

  const spawner = new ObstacleSpawner();
  const fence = spawner.spawnGroundFence(15, () => 0.5);
  assert.equal(fence.kind, 'fence');
  assert.ok(fence.h >= 2.3, 'Ground fence should have solid height');

  // Fence hits should deal normal 1 life of damage
  engine.startLevel(1, true);
  engine.chicken.lives = 3;
  engine.chicken.invincibleTimer = 0;
  engine.obstacles.push({
    ...fence,
    id: 88888,
    x: engine.chicken.x,
    y: engine.chicken.y,
  });
  engine.tick(0.05, { flapPulse: false, flapStrength: 1, steer: 0, eggPulse: false, turboActive: false, pausePulse: false });
  assert.equal(engine.chicken.lives, 2, 'Hitting a ground fence must cost 1 life');

  // Doing nothing on the ground on land levels must cost a life
  engine.startLevel(1, true);
  engine.chicken.lives = 3;
  engine.chicken.invincibleTimer = 0;
  engine.obstacles = [];
  for (let i = 0; i < 45; i++) {
    engine.tick(0.05, { flapPulse: false, flapStrength: 1, steer: 0, eggPulse: false, turboActive: false, pausePulse: false });
  }
  assert.ok(engine.chicken.lives < 3, 'Idling on the ground on land must lose lives');

  // Geometric hand sanity check rejects collapsed face-like blobs & accepts real hand proportions
  const fakeBlob = makeHand(0.5, 0.5, 1.8); // collapsed knuckles (index MCP == pinky MCP)
  assert.equal(isPlausibleHandLandmarks(fakeBlob), false);

  const realHand = makeHand(0.5, 0.5, 1.8);
  realHand[5] = { x: 0.46, y: 0.41 };
  realHand[17] = { x: 0.54, y: 0.42 };
  assert.equal(isPlausibleHandLandmarks(realHand), true);

  unsub();
  engine.dispose();
}

console.log('All Chicken Panic unit tests passed!');
