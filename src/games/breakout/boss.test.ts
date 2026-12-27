import assert from 'node:assert/strict';
import { executeBossAttack } from './bosses/BossAttackController';
import { applyPartDamage } from './bosses/BossDamageSystem';
import { BossEventDispatcher } from './bosses/BossEventDispatcher';
import { BossManager } from './bosses/BossManager';
import { updateBossMovement } from './bosses/BossMovementController';
import {
  canTransition,
  determineBossPhase,
  transitionBossState,
} from './bosses/BossStateMachine';
import { ICE_MONSTER_CONFIG, STONE_GUARDIAN_CONFIG } from './bosses/configs';
import type { BossEvent } from './bosses/types';
import { PADDLE_DEFAULT_WIDTH, PADDLE_HEIGHT, PADDLE_SPEED, PADDLE_Y, type Paddle } from './types';

function makePaddle(): Paddle {
  return {
    x: 640,
    y: PADDLE_Y,
    width: PADDLE_DEFAULT_WIDTH,
    baseWidth: PADDLE_DEFAULT_WIDTH,
    height: PADDLE_HEIGHT,
    speed: PADDLE_SPEED,
    glowTimer: 0,
    laserCooldown: 0,
    slowTimer: 0,
    frozenShrinkTimer: 0,
  };
}

// 1. State Machine valid transitions & Dying priority
{
  assert.equal(canTransition('Spawning', 'Intro'), true);
  assert.equal(canTransition('Intro', 'Active'), true);
  assert.equal(canTransition('Active', 'Attacking'), true);
  assert.equal(canTransition('Attacking', 'Recovering'), true);
  assert.equal(canTransition('Recovering', 'Active'), true);
  assert.equal(canTransition('Active', 'Dying'), true);
  assert.equal(canTransition('PhaseTransition', 'Dying'), true);
  assert.equal(canTransition('Attacking', 'Dying'), true);
  assert.equal(canTransition('Dying', 'Attacking'), false, 'Dying cannot start new attack');
  assert.equal(canTransition('Dying', 'Defeated'), true);
  assert.equal(canTransition('Defeated', 'Active'), false);
}

// 2. BossManager spawning, Intro -> Active, Stone Guardian phase thresholds (66 -> P2, 33 -> P3)
{
  const mgr = new BossManager();
  const events: BossEvent[] = [];
  mgr.events.subscribe((e) => events.push(e));
  const boss = mgr.spawn('stone_guardian');
  assert.equal(boss.state, 'Intro');
  assert.equal(boss.maxHealth, 100);
  assert.equal(boss.parts.filter((p) => p.type === 'Shield').length, 2);
  assert.equal(boss.parts.filter((p) => p.type === 'WeakPoint').length, 2);
  assert.equal(boss.parts.filter((p) => p.type === 'Weapon').length, 2);

  // Advance past intro (1.1s)
  const paddle = makePaddle();
  for (let i = 0; i < 80; i++) mgr.update(1 / 60, false, paddle);
  assert.equal(boss.state, 'Active');

  const core = boss.parts.find((p) => p.isCore)!;
  // Deal 34 damage -> 66 HP -> Phase 2
  const r1 = applyPartDamage(boss, core, 'Ball', 'hit-1', mgr.events, 34);
  assert.equal(r1.applied, true);
  assert.equal(boss.health, 66);
  assert.equal(determineBossPhase(boss), 2);
  assert.equal(boss.currentPhase, 2);
  assert.equal(r1.phaseChanged, true);

  // Duplicate collision-ID inside cooldown must be rejected
  const dup = applyPartDamage(boss, core, 'Ball', 'hit-1', mgr.events, 10);
  assert.equal(dup.applied, false);
  assert.equal(boss.health, 66);

  // Wait past PhaseTransition
  for (let i = 0; i < 65; i++) mgr.update(1 / 60, false, paddle);
  assert.equal(boss.state, 'Active');

  // Deal 33 damage -> 33 HP -> Phase 3
  const r2 = applyPartDamage(boss, core, 'Explosion', 'hit-2', mgr.events, 33);
  assert.equal(boss.health, 33);
  assert.equal(boss.currentPhase, 3);
  assert.equal(r2.phaseChanged, true);
  // Wait past PhaseTransition invulnerability
  for (let i = 0; i < 65; i++) mgr.update(1 / 60, false, paddle);
  assert.equal(boss.state, 'Active');

  // Overkill damage clamps health to 0 and immediately sets Dying
  const r3 = applyPartDamage(boss, core, 'Explosion', 'hit-3', mgr.events, 99);
  assert.equal(boss.health, 0);
  assert.equal(boss.state, 'Dying');
  assert.equal(r3.defeated, true);

  // Invulnerable / dying blocks further damage
  const afterDead = applyPartDamage(boss, core, 'Ball', 'hit-4', mgr.events, 5);
  assert.equal(afterDead.applied, false);

  // Finish Dying animation -> Defeated event dispatched exactly once
  let defeatedCount = 0;
  mgr.events.subscribe((e) => {
    if (e.type === 'BossDefeated') defeatedCount++;
  });
  for (let i = 0; i < 100; i++) mgr.update(1 / 60, false, paddle);
  assert.equal(boss.state, 'Defeated');
  assert.equal(defeatedCount, 1);

  // Deterministic event order check
  const dmgIdx = events.findIndex((e) => e.type === 'BossDamaged');
  const phIdx = events.findIndex((e) => e.type === 'BossPhaseChanged');
  const defIdx = events.findIndex((e) => e.type === 'BossDefeated');
  assert.ok(dmgIdx >= 0 && phIdx > dmgIdx && defIdx > phIdx, 'Events must fire Damaged -> PhaseChanged -> Defeated');
}

// 3. Stone Guardian WeakPoints trigger 4s Stun
{
  const mgr = new BossManager();
  const boss = mgr.spawn(STONE_GUARDIAN_CONFIG);
  transitionBossState(boss, 'Active', 0);
  const wps = boss.parts.filter((p) => p.type === 'WeakPoint');
  assert.equal(wps.length, 2);

  applyPartDamage(boss, wps[0], 'Explosion', 'wp1', mgr.events, 10);
  assert.equal(wps[0].isActive, false);
  assert.equal(boss.state, 'Active');

  const res = applyPartDamage(boss, wps[1], 'Explosion', 'wp2', mgr.events, 10);
  assert.equal(wps[1].isActive, false);
  assert.equal(res.stunTriggered, true);
  assert.equal(boss.state, 'Stunned');
  assert.equal(boss.stateTimer, 4);
}

// 4. Ice Monster: 4 Ice Shields trigger 5s Stun; phases 100 -> P2, 50 -> P3; IceRain fires 5 projectiles across 60°
{
  const mgr = new BossManager();
  const boss = mgr.spawn(ICE_MONSTER_CONFIG);
  transitionBossState(boss, 'Active', 0);
  assert.equal(boss.maxHealth, 150);

  const shields = boss.parts.filter((p) => p.type === 'Shield');
  assert.equal(shields.length, 4);
  for (let i = 0; i < 3; i++) {
    applyPartDamage(boss, shields[i], 'Explosion', `sh-${i}`, mgr.events, 15);
    assert.equal(shields[i].isActive, false);
    assert.equal(boss.state, 'Active');
  }
  const stunRes = applyPartDamage(boss, shields[3], 'Explosion', 'sh-3', mgr.events, 15);
  assert.equal(stunRes.stunTriggered, true);
  assert.equal(boss.state, 'Stunned');
  assert.equal(boss.stateTimer, 5);

  // IceRain exact spec: 5 projectiles, 60 deg spread, 250 px/sec
  transitionBossState(boss, 'Active', 0);
  const iceRainAttack = ICE_MONSTER_CONFIG.phases[0].attacks.find((a) => a.type === 'IceRain')!;
  executeBossAttack(boss, iceRainAttack);
  assert.equal(boss.projectiles.length, 5, 'IceRain must spawn 5 projectiles');
  const leftVx = boss.projectiles[0].velocityX;
  const rightVx = boss.projectiles[4].velocityX;
  assert.ok(leftVx < -100 && rightVx > 100, 'Projectiles must spread across 60 degrees');
  const speed0 = Math.hypot(boss.projectiles[0].velocityX, boss.projectiles[0].velocityY);
  assert.ok(Math.abs(speed0 - 250) < 0.5, 'IceRain speed must be 250 px/sec');

  // Phase thresholds for Ice Monster (150 HP): 100 -> P2, 50 -> P3
  const core = boss.parts.find((p) => p.isCore)!;
  applyPartDamage(boss, core, 'Fireball', 'im-1', mgr.events, 50);
  assert.equal(boss.health, 100);
  assert.equal(boss.currentPhase, 2);
  transitionBossState(boss, 'Active', 0);
  applyPartDamage(boss, core, 'Fireball', 'im-2', mgr.events, 50);
  assert.equal(boss.health, 50);
  assert.equal(boss.currentPhase, 3);
}

// 5. Horizontal & SineWave movement stay strictly within playfield bounds
{
  const dispatcher = new BossEventDispatcher();
  const mgr1 = new BossManager();
  const sg = mgr1.spawn('stone_guardian');
  transitionBossState(sg, 'Active', 0);
  for (let i = 0; i < 600; i++) updateBossMovement(sg, 1 / 60);
  assert.ok(sg.x >= (sg.definition.movement.minX ?? 0));
  assert.ok(sg.x <= (sg.definition.movement.maxX ?? 1280));

  const mgr2 = new BossManager();
  const im = mgr2.spawn('ice_monster');
  transitionBossState(im, 'Active', 0);
  for (let i = 0; i < 600; i++) updateBossMovement(im, 1 / 60);
  assert.ok(im.x >= (im.definition.movement.minX ?? 0));
  assert.ok(im.x <= (im.definition.movement.maxX ?? 1280));
  assert.ok(im.y >= 44 && im.y <= 150);
  dispatcher.clear();
}

console.log('All Breakout Extreme Boss Engine tests passed!');
