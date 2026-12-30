import assert from 'node:assert/strict';
import {
  canPlayerSlipstream,
  chooseHumanGear,
  confirmHumanPlayCards,
  createHeatRace,
  getAllowedGears,
  getFinishDistance,
  humanCooldownOneHeat,
  humanEndTurn,
  humanFinishReactAndCheckCorners,
  humanUseSlipstream,
} from '../engine';
import { HEAT_TRACKS } from '../tracks';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1. Setup deck composition matches rulebook (12 base + 3 starter upgrades + 3 stress = 18; 6 engine Heat; 7 drawn)
{
  const rng = mulberry32(42);
  const state = createHeatRace({
    trackId: 'usa',
    laps: 1,
    humanName: 'Tester',
    humanLiveryId: 'green',
    aiCount: 3,
    rng,
  });

  assert.equal(state.players.length, 4, 'Should have 4 cars');
  for (const p of state.players) {
    assert.equal(p.hand.length, 7, 'Each player starts with 7 cards in hand');
    assert.equal(p.deck.length, 11, '18 total deck cards minus 7 drawn = 11');
    assert.equal(p.engine.length, 6, 'Engine starts with 6 Heat cards');
    assert.equal(p.gear, 1, 'Starts in gear 1');
    const all = [...p.hand, ...p.deck];
    assert.equal(all.filter((c) => c.kind === 'speed').length, 12, '12 base speed cards');
    assert.equal(all.filter((c) => c.kind === 'upgrade').length, 2, '2 numbered upgrade cards (0 and 5)');
    assert.equal(all.filter((c) => c.kind === 'heat').length, 1, '1 extra Heat upgrade in deck');
    assert.equal(all.filter((c) => c.kind === 'stress').length, 3, '3 starting Stress cards');
  }
}

// 2. Gear shift legality (±1 free, ±2 costs 1 Heat, ±3 blocked)
{
  const rng = mulberry32(7);
  let state = createHeatRace({
    trackId: 'usa',
    laps: 1,
    humanName: 'Tester',
    humanLiveryId: 'red',
    aiCount: 3,
    rng,
  });
  const allowedFrom1 = getAllowedGears(state.players[0]);
  assert.deepEqual(
    allowedFrom1.map((o) => ({ g: o.gear, c: o.heatCost })),
    [
      { g: 1, c: 0 },
      { g: 2, c: 0 },
      { g: 3, c: 1 },
    ],
    'From Gear 1: G1/G2 free, G3 costs 1 Heat, G4 forbidden',
  );

  // Choose Gear 3 -> deducts 1 Heat
  state = chooseHumanGear(state, 3);
  assert.equal(state.players[0].gear, 3);
  assert.equal(state.players[0].engine.length, 5, 'Shifting +2 deducted 1 Heat from engine');
  assert.equal(state.phase, 'playCards');
}

// 3. Slipstream must never cross the finish line
{
  const rng = mulberry32(19);
  const state = createHeatRace({
    trackId: 'usa',
    laps: 1,
    humanName: 'Tester',
    humanLiveryId: 'yellow',
    aiCount: 3,
    rng,
  });
  const finishDist = getFinishDistance(HEAT_TRACKS.usa, 1);
  state.phase = 'react';
  state.players[0].position = finishDist - 1;
  state.players[1].position = finishDist - 1;
  assert.equal(canPlayerSlipstream(state.players[0], state.players, finishDist), true);
  const after = humanUseSlipstream(state);
  assert.equal(after.players[0].position, finishDist - 1, 'Slipstream cannot move onto/past finish line');
}

// 4. Full race simulation on USA (1 lap) finishes cleanly with ranked podium
{
  const rng = mulberry32(2026);
  let state = createHeatRace({
    trackId: 'usa',
    laps: 1,
    humanName: 'Tester',
    humanLiveryId: 'blue',
    aiCount: 3,
    rng,
  });

  let guard = 0;
  while (state.phase !== 'finished' && guard < 180) {
    guard++;
    if (state.phase === 'gear') {
      const allowed = getAllowedGears(state.players[0]);
      const playableCount = state.players[0].hand.filter((c) => c.kind !== 'heat').length;
      const heatCount = state.players[0].hand.filter((c) => c.kind === 'heat').length;
      // Pick Gear 1/2 to cool down if clogged with Heat; otherwise pick a legal playable gear
      const candidates = allowed.filter((a) => a.gear <= playableCount);
      const pick =
        heatCount >= 2 || state.players[0].engine.length === 0
          ? (candidates.sort((a, b) => a.gear - b.gear)[0]?.gear ?? allowed[0].gear)
          : (candidates.sort((a, b) => b.gear - a.gear)[0]?.gear ?? allowed[0].gear);
      state = chooseHumanGear(state, pick);
    } else if (state.phase === 'playCards') {
      const playable = state.players[0].hand.filter((c) => c.kind !== 'heat');
      // confirmHumanPlayCards also handles "Onmogelijke hand" when playable < gear
      const cardIds =
        playable.length < state.players[0].gear
          ? []
          : playable
              .slice()
              .sort((a, b) => a.value - b.value)
              .slice(0, state.players[0].gear)
              .map((c) => c.id);
      state = confirmHumanPlayCards(state, cardIds, rng);
    } else if (state.phase === 'react') {
      // Cool down available Heat cards before corner check
      let cooled = state;
      for (let k = 0; k < 4; k++) {
        const next = humanCooldownOneHeat(cooled);
        if (next === cooled) break;
        cooled = next;
      }
      state = humanFinishReactAndCheckCorners(cooled);
    } else if (state.phase === 'discard') {
      state = humanEndTurn(state, rng);
    }
  }

  assert.equal(state.phase, 'finished', `Race should finish cleanly (got ${state.phase} at round ${state.round})`);
  assert.ok(state.players.every((p) => p.finished), 'All cars must finish');
  const ranks = state.players.map((p) => p.finishRank).sort((a, b) => (a ?? 0) - (b ?? 0));
  assert.deepEqual(ranks, [1, 2, 3, 4], 'Podium ranks must be 1..4');
  assert.equal(HEAT_TRACKS.usa.corners.length, 3, 'USA has 3 corners');
  console.log(`Race finished cleanly in ${state.round} rounds (${guard} steps).`);
}

console.log('ALL_HEAT_TESTS_PASSED');
