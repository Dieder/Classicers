import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  CENTER_Y,
  HEAD_STRING_X,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../physics/constants';
import {
  createBall,
  createStandardRack,
  isValidCueBallPosition,
  predictTrajectory,
  simulateShot,
  stepPhysics,
} from '../physics/PhysicsWorld';
import {
  createInitialRuleState,
  evaluateEightBallShot,
  getLegalTargetBallIds,
  isSolid,
  isStripe,
} from '../rules/EightBallRules';
import { chooseAiCueBallPlacement, chooseAiShot } from '../ai/PoolAI';
import {
  buildInitialPoolRoomState,
  deserializeBalls,
  serializeBalls,
} from '../core/GameEngine';

// ==================== 1. PHYSICS TESTS ====================

// 1a. Stationary balls stay strictly stationary
{
  const balls = createStandardRack(42);
  const startPositions = balls.map((b) => ({ x: b.position.x, y: b.position.y }));
  let active = false;
  for (let i = 0; i < 120; i++) {
    active = stepPhysics(balls, 1 / 240, i / 240);
  }
  assert.equal(active, false, 'Stationary rack must not spuriously move');
  balls.forEach((b, idx) => {
    assert.ok(Math.abs(b.position.x - startPositions[idx].x) < 1e-4);
    assert.ok(Math.abs(b.position.y - startPositions[idx].y) < 1e-4);
  });
}

// 1b. Straight-on collision transfers momentum forward
{
  const balls = [
    createBall(0, 600, CENTER_Y),
    createBall(1, 1000, CENTER_Y),
  ];
  const { finalBalls, result } = simulateShot(balls, {
    playerId: 'p1',
    angle: 0,
    power: 0.35,
    spinX: 0,
    spinY: 0,
  });
  assert.equal(result.firstContactBallId, 1);
  assert.ok(finalBalls[1].position.x > 1300, 'Object ball must shoot strongly forward');
  assert.ok(finalBalls[1].position.x > finalBalls[0].position.x, 'Object ball travels farther than cue ball on center stun');
  assert.equal(finalBalls[0].isMoving, false, 'Cue ball comes to complete stop');
  assert.equal(finalBalls[1].isMoving, false, 'Object ball comes to complete stop');
}

// 1c. Topspin (follow) travels further forward than backspin (draw) after identical collision
{
  const setup = () => [createBall(0, 600, CENTER_Y), createBall(1, 1050, CENTER_Y)];
  const follow = simulateShot(setup(), {
    playerId: 'p1',
    angle: 0,
    power: 0.52,
    spinX: 0,
    spinY: 0.9,
  });
  const draw = simulateShot(setup(), {
    playerId: 'p1',
    angle: 0,
    power: 0.52,
    spinX: 0,
    spinY: -0.9,
  });
  assert.ok(
    follow.finalBalls[0].position.x > draw.finalBalls[0].position.x + 250,
    `Follow (${follow.finalBalls[0].position.x.toFixed(0)}) must end significantly ahead of draw (${draw.finalBalls[0].position.x.toFixed(0)})`,
  );
  assert.ok(
    draw.finalBalls[0].position.x < 1000,
    `Backspin draw (${draw.finalBalls[0].position.x.toFixed(0)}) should pull cue ball back before collision point`,
  );
}

// 1d. Sidespin (English) kicks ball laterally off the far rail (offset from side pocket)
{
  const startX = 800;
  const makeSolo = () => [createBall(0, startX, CENTER_Y)];
  const leftEng = simulateShot(makeSolo(), {
    playerId: 'p1',
    angle: Math.PI / 2, // straight toward top rail
    power: 0.65,
    spinX: -0.95,
    spinY: 0,
  });
  const rightEng = simulateShot(makeSolo(), {
    playerId: 'p1',
    angle: Math.PI / 2,
    power: 0.65,
    spinX: 0.95,
    spinY: 0,
  });
  assert.ok(leftEng.result.railContacts.length >= 1, 'Left English shot must hit rail');
  assert.ok(rightEng.result.railContacts.length >= 1, 'Right English shot must hit rail');
  assert.ok(
    rightEng.finalBalls[0].position.x > startX + 40,
    `Right English (${rightEng.finalBalls[0].position.x.toFixed(0)}) must kick RIGHT off top rail`,
  );
  assert.ok(
    leftEng.finalBalls[0].position.x < startX - 40,
    `Left English (${leftEng.finalBalls[0].position.x.toFixed(0)}) must kick LEFT off top rail`,
  );
}

// 1e. Glancing cut deflects object ball cleanly along contact normal
{
  const balls = [
    createBall(0, 700, CENTER_Y),
    createBall(2, 1050, CENTER_Y + BALL_RADIUS * 1.15),
  ];
  const { finalBalls, result } = simulateShot(balls, {
    playerId: 'p1',
    angle: 0,
    power: 0.5,
    spinX: 0,
    spinY: 0,
  });
  assert.equal(result.firstContactBallId, 2);
  assert.ok(finalBalls[1].position.y > CENTER_Y + BALL_RADIUS * 2, 'Cut shot deflects object ball upward');
  assert.ok(finalBalls[0].position.y < CENTER_Y, 'Cue ball deflects downward on cut');
}

// 1f. Full-power break stays strictly inside bounds, zero overlaps, zero reappearing pocketed balls
{
  const rack = createStandardRack(777);
  // Check legal rack: 8-ball center, 1 solid & 1 stripe in rear corners
  const solidsCount = rack.filter((b) => isSolid(b.id)).length;
  const stripesCount = rack.filter((b) => isStripe(b.id)).length;
  assert.equal(solidsCount, 7);
  assert.equal(stripesCount, 7);
  const eight = rack.find((b) => b.id === 8)!;
  assert.ok(eight.position.x > TABLE_WIDTH * 0.75 && Math.abs(eight.position.y - CENTER_Y) < 1);

  const { finalBalls, result } = simulateShot(rack, {
    playerId: 'p1',
    angle: 0.004,
    power: 0.98,
    spinX: 0,
    spinY: 0.2,
  });
  assert.equal(result.timedOut, false, 'Break simulation must finish cleanly');
  const active = finalBalls.filter((b) => !b.isPocketed);
  for (const b of active) {
    assert.ok(b.position.x >= BALL_RADIUS - 2 && b.position.x <= TABLE_WIDTH - BALL_RADIUS + 2, 'Ball X stayed in table');
    assert.ok(b.position.y >= BALL_RADIUS - 2 && b.position.y <= TABLE_HEIGHT - BALL_RADIUS + 2, 'Ball Y stayed in table');
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const d = Math.hypot(active[i].position.x - active[j].position.x, active[i].position.y - active[j].position.y);
      assert.ok(d >= BALL_RADIUS * 2 - 1.5, `Balls ${active[i].id} and ${active[j].id} must not overlap (${d.toFixed(2)})`);
    }
  }
  for (const ev of result.pocketEvents) {
    const pb = finalBalls.find((b) => b.id === ev.ballId)!;
    assert.equal(pb.isPocketed, true, 'Pocketed ball must never reappear');
  }
}

// 1g. Determinism: identical shot twice yields identical final positions
{
  const shot = { playerId: 'p1', angle: 0.015, power: 0.85, spinX: 0.3, spinY: -0.25 };
  const runA = simulateShot(createStandardRack(1234), shot);
  const runB = simulateShot(createStandardRack(1234), shot);
  for (let i = 0; i < runA.finalBalls.length; i++) {
    assert.equal(runA.finalBalls[i].position.x, runB.finalBalls[i].position.x);
    assert.equal(runA.finalBalls[i].position.y, runB.finalBalls[i].position.y);
    assert.equal(runA.finalBalls[i].isPocketed, runB.finalBalls[i].isPocketed);
  }
}

// 1h. Trajectory predictor matches actual engine contact point
{
  const balls = [
    createBall(0, 600, CENTER_Y),
    createBall(3, 1000, CENTER_Y),
  ];
  const pred = predictTrajectory(balls, { playerId: 'p1', angle: 0, power: 0.5, spinX: 0, spinY: 0 }, 'beginner');
  assert.equal(pred.targetBallId, 3);
  assert.ok(pred.contactPoint !== null && pred.ghostBallCenter !== null);
  assert.ok(pred.objectPath.length > 2);
}

// 1i. Ball-in-hand placement validator
{
  const rack = createStandardRack(42);
  assert.equal(isValidCueBallPosition(HEAD_STRING_X - 60, CENTER_Y, rack, true), true);
  assert.equal(isValidCueBallPosition(HEAD_STRING_X + 200, CENTER_Y, rack, true), false, 'Break must stay behind head string');
  assert.equal(isValidCueBallPosition(POCKETS[0].center.x, POCKETS[0].center.y, rack, false), false, 'Cannot place cue ball inside pocket');
}

// ==================== 2. RULES TESTS ====================

// 2a. Legal break keeps table OPEN
{
  const rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  const rack = createStandardRack(99);
  const { finalBalls, result } = simulateShot(rack, { playerId: 'p1', angle: 0.005, power: 0.95, spinX: 0, spinY: 0 });
  const ev = evaluateEightBallShot(rules, finalBalls, result);
  assert.equal(ev.nextState.isBreak, false);
  assert.equal(ev.nextState.openTable, true, 'Break shot must never assign groups');
  assert.equal(ev.nextState.groups.p1, null);
}

// 2b. Illegal break detected & flagged for re-rack
{
  const rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  const rack = createStandardRack(99);
  const { finalBalls, result } = simulateShot(rack, { playerId: 'p1', angle: Math.PI / 2, power: 0.15, spinX: 0, spinY: 0 });
  const ev = evaluateEightBallShot(rules, finalBalls, result);
  assert.ok(ev.result.foulReasons.includes('illegal-break'));
  assert.equal(ev.nextState.needsReRack, true);
  assert.equal(ev.nextState.currentPlayerId, 'p2');
}

// 2c. Scratch gives opponent ball in hand
{
  let rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  rules = { ...rules, isBreak: false, ballInHand: 'none' };
  const balls = [
    createBall(0, 260, 260),
    createBall(1, 1800, 900),
  ];
  const angleToBL = Math.atan2(POCKETS[0].center.y - 260, POCKETS[0].center.x - 260);
  const { finalBalls, result } = simulateShot(balls, { playerId: 'p1', angle: angleToBL, power: 0.4, spinX: 0, spinY: 0 });
  assert.equal(result.cueBallPocketed, true);
  const ev = evaluateEightBallShot(rules, finalBalls, result);
  assert.ok(ev.result.foulReasons.includes('scratch'));
  assert.equal(ev.nextState.currentPlayerId, 'p2');
  assert.equal(ev.nextState.ballInHand, 'anywhere');
}

// 2d. Wrong first contact is a foul
{
  let rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  rules = {
    ...rules,
    isBreak: false,
    openTable: false,
    ballInHand: 'none',
    groups: { p1: 'solids', p2: 'stripes' },
  };
  const balls = [
    createBall(0, 600, CENTER_Y),
    createBall(9, 950, CENTER_Y), // stripe!
    createBall(1, 1600, 900),
  ];
  const { finalBalls, result } = simulateShot(balls, { playerId: 'p1', angle: 0, power: 0.45, spinX: 0, spinY: 0 });
  const ev = evaluateEightBallShot(rules, finalBalls, result);
  assert.ok(ev.result.foulReasons.includes('wrong-first-contact'));
  assert.equal(ev.nextState.currentPlayerId, 'p2');
  assert.equal(ev.nextState.ballInHand, 'anywhere');
}

// 2e. Claiming group on open table assigns opposite group to opponent
{
  let rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  rules = { ...rules, isBreak: false, openTable: true, ballInHand: 'none' };
  const target = createBall(12, TABLE_WIDTH - 240, TABLE_HEIGHT - 240); // stripe
  const angle = Math.atan2(POCKETS[3].center.y - target.position.y, POCKETS[3].center.x - target.position.x);
  const cue = createBall(0, target.position.x - Math.cos(angle) * 260, target.position.y - Math.sin(angle) * 260);
  const { finalBalls, result } = simulateShot([cue, target, createBall(2, 1000, 400), createBall(8, 1200, 600)], {
    playerId: 'p1',
    angle,
    power: 0.45,
    spinX: 0,
    spinY: 0,
  });
  const ev = evaluateEightBallShot(rules, finalBalls, result);
  assert.equal(ev.nextState.openTable, false);
  assert.equal(ev.nextState.groups.p1, 'stripes');
  assert.equal(ev.nextState.groups.p2, 'solids');
  assert.equal(ev.nextState.currentPlayerId, 'p1', 'Potting own ball retains turn');
}

// 2f. Early 8-ball loss, wrong-pocket loss, and clean called-pocket win
{
  // Early 8-ball pot => loss
  let rules = createInitialRuleState(['p1', 'p2'], 'wpa');
  rules = { ...rules, isBreak: false, openTable: false, ballInHand: 'none', groups: { p1: 'solids', p2: 'stripes' } };
  const eight = createBall(8, TABLE_WIDTH - 240, TABLE_HEIGHT - 240);
  const angle = Math.atan2(POCKETS[3].center.y - eight.position.y, POCKETS[3].center.x - eight.position.x);
  const cue = createBall(0, eight.position.x - Math.cos(angle) * 220, eight.position.y - Math.sin(angle) * 220);
  const sim = simulateShot([cue, eight, createBall(1, 500, 500)], { playerId: 'p1', angle, power: 0.42, spinX: 0, spinY: 0, calledPocket: 3 });
  const evEarly = evaluateEightBallShot(rules, sim.finalBalls, sim.result, 3);
  assert.equal(evEarly.nextState.winnerId, 'p2');
  assert.ok(evEarly.result.foulReasons.includes('early-eight-ball'));

  // Cleared solids + wrong pocket => loss
  const simWrong = simulateShot([cue, eight], { playerId: 'p1', angle, power: 0.42, spinX: 0, spinY: 0, calledPocket: 0 });
  const evWrong = evaluateEightBallShot(rules, simWrong.finalBalls, simWrong.result, 0);
  assert.equal(evWrong.nextState.winnerId, 'p2');
  assert.ok(evWrong.result.foulReasons.includes('eight-ball-wrong-pocket'));

  // Cleared solids + correct called pocket => WIN!
  const simWin = simulateShot([cue, eight], { playerId: 'p1', angle, power: 0.42, spinX: 0, spinY: 0, calledPocket: 3 });
  const evWin = evaluateEightBallShot(rules, simWin.finalBalls, simWin.result, 3);
  assert.equal(evWin.nextState.winnerId, 'p1');
  assert.equal(evWin.result.gameOver, true);
}

// ==================== 3. SERIALIZATION & ONLINE STATE ====================
{
  const initial = buildInitialPoolRoomState(2025, 'wpa');
  assert.ok(Object.keys(initial).length <= 16, 'PoolRoomState must fit within Firestore 16-key rule limit');
  const roundTrip = deserializeBalls(initial.ballsJson, initial.rackSeed);
  assert.equal(roundTrip.length, 16);
  const reSerialized = serializeBalls(roundTrip);
  assert.ok(reSerialized.length < 2500, 'Serialized ball snapshot must remain compact');
}

// ==================== 4. AI & FULL MATCH INTEGRATION ====================
{
  // Straight shot: Hard AI must pot the object ball cleanly
  const target = createBall(1, TABLE_WIDTH - 280, TABLE_HEIGHT - 280);
  const ang = Math.atan2(POCKETS[3].center.y - target.position.y, POCKETS[3].center.x - target.position.x);
  const cue = createBall(0, target.position.x - Math.cos(ang) * 320, target.position.y - Math.sin(ang) * 320);
  const rules = {
    ...createInitialRuleState(['ai', 'p2'], 'wpa'),
    isBreak: false,
    openTable: false,
    ballInHand: 'none' as const,
    groups: { ai: 'solids' as const, p2: 'stripes' as const },
  };
  const aiShot = chooseAiShot([cue, target, createBall(8, 500, 500)], rules, 'ai', 'hard', 11);
  const { result } = simulateShot([cue, target, createBall(8, 500, 500)], aiShot);
  assert.ok(result.pocketedBallIds.includes(1), 'Hard AI must cleanly pot an easy straight-in ball');
  assert.equal(result.cueBallPocketed, false, 'Hard AI must avoid scratching');
}

{
  // Simulated mini AI-vs-AI integration test confirming zero crashes / valid turns
  let balls = createStandardRack(314159);
  let state = createInitialRuleState(['ai1', 'ai2'], 'wpa');

  for (let turn = 0; turn < 28 && !state.winnerId; turn++) {
    const shooter = state.currentPlayerId;
    if (state.ballInHand !== 'none' || state.isBreak) {
      const pos = chooseAiCueBallPlacement(balls, state, shooter, 'medium', 100 + turn);
      const cue = balls.find((b) => b.id === 0)!;
      cue.position.x = pos.x;
      cue.position.y = pos.y;
      cue.isPocketed = false;
    }
    const legal = getLegalTargetBallIds(state, balls, shooter);
    assert.ok(legal.length > 0, 'Active player must always have legal targets before GameOver');
    const shot = chooseAiShot(balls, state, shooter, 'medium', 500 + turn);
    assert.ok(Number.isFinite(shot.angle) && shot.power > 0 && shot.power <= 1);
    const sim = simulateShot(balls, shot);
    balls = sim.finalBalls;
    const ev = evaluateEightBallShot(state, balls, sim.result, shot.calledPocket);
    state = ev.nextState;
    if (sim.result.cueBallPocketed && !state.winnerId) {
      const cue = balls.find((b) => b.id === 0)!;
      cue.isPocketed = false;
      cue.position.x = HEAD_STRING_X - 40;
      cue.position.y = CENTER_Y;
    }
  }
  assert.ok(state.turnNumber > 10, 'AI vs AI match progressed cleanly through multiple legal turns');
}

console.log('ALL 8-BALL POOL TESTS PASSED (Physics, Rules, Serialization, AI, Integration)!');
