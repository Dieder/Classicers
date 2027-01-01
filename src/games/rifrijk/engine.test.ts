import assert from 'node:assert/strict';
import {
  applyMove,
  canPlaceFishOnTile,
  computeFinalScores,
  createInitialState,
  isTileVisnetBlocked,
  resolvePrompt,
  runOneAiStep,
} from './engine';
import {
  createActionDeckCatalog,
  createFishDeckCatalog,
  createHazardDeckCatalog,
  createOceanTileCatalog,
  getAutoDiscardCount,
} from './constants';
import { getStartReefCoords, hexKey } from './hex';
import type { PlayerSetup } from './types';

function makePlayers(count: number): PlayerSetup[] {
  const colors = ['red', 'blue', 'yellow', 'purple'] as const;
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Speler ${i + 1}`,
    color: colors[i],
    isAi: false,
  }));
}

// 1. Authoritative component counts (Prototype 1.1)
{
  const tiles = createOceanTileCatalog();
  assert.equal(tiles.length, 40, '40 discoverable ocean tiles');
  assert.equal(tiles.filter((t) => t.type === 'ondiep_rif').length, 10);
  assert.equal(tiles.filter((t) => t.type === 'diep_rif').length, 6);
  assert.equal(tiles.filter((t) => t.type === 'zeewierbos').length, 6);
  assert.equal(tiles.filter((t) => t.type === 'open_water').length, 6);
  assert.equal(tiles.filter((t) => t.type === 'grot').length, 4);
  assert.equal(tiles.filter((t) => t.type === 'scheepswrak').length, 4);
  assert.equal(tiles.filter((t) => t.type === 'stromingsroute').length, 4);

  const fish = createFishDeckCatalog();
  assert.equal(fish.length, 36, '36 fish cards');
  assert.equal(fish.filter((f) => f.category === 'gewoon').length, 18);
  assert.equal(fish.filter((f) => f.category === 'bijzonder').length, 12);
  assert.equal(fish.filter((f) => f.category === 'zeldzaam').length, 6);

  const actions = createActionDeckCatalog();
  assert.equal(actions.length, 30, '30 action cards');

  const hazards = createHazardDeckCatalog();
  assert.equal(hazards.length, 20, '20 hazard cards');
  assert.deepEqual(
    hazards.map((h) => h.markerNumber),
    Array.from({ length: 20 }, (_, i) => i + 1),
    'Hazard markers numbered sequentially 1..20',
  );
}

// 2. Setup state invariants (2, 3, 4 players)
for (const n of [2, 3, 4]) {
  const s = createInitialState(makePlayers(n), 42 + n);
  assert.equal(s.openOffer.length, 4, 'Open offer has 4 tiles');
  assert.equal(s.openOffer.filter((t) => t.type === 'open_water').length, 2);
  assert.equal(s.openOffer.filter((t) => t.type === 'diep_rif').length, 2);
  assert.equal(s.tileDeck.length, 36, 'Face-down deck starts with 36 tiles');
  assert.equal(s.damageSupply, 60, 'v1.1 has 60 damage markers');
  assert.equal(s.fishMarket.length, 3);
  assert.equal(Object.keys(s.tiles).length, 1 + n, '1 central + N start reefs');
  assert.equal(s.coralSupply.red, 15 - n);
  assert.equal(s.coralSupply.blue, 15 - n);
  assert.equal(s.coralSupply.yellow, 15);
  assert.equal(s.coralSupply.purple, 15);
  for (const p of s.players) {
    assert.equal(p.handFish.length, 1);
    assert.equal(p.handFish[0].species, 'clownvis');
    assert.equal(p.handActions.length, 1);
    assert.equal(p.supply.red, 1);
    assert.equal(p.supply.blue, 1);
  }
  assert.equal(getAutoDiscardCount(n), n === 4 ? 4 : 3);
}

// 3. Visnet v1.1 rule: targets own tile with >=1 truly healthy coral (NOT Papegaaivis-covered)
{
  let s = createInitialState(makePlayers(2), 101);
  s.turnIndex = 0;
  s.startPlayerIndex = 0;
  const p1 = s.players[0];
  const startKey = hexKey(getStartReefCoords(2)[0].q, getStartReefCoords(2)[0].r);
  // Build 1 blue coral on p1 start reef
  const built = applyMove(s, { type: 'build_coral', placements: [{ color: 'blue', tileKey: startKey }] });
  assert.equal(built.error, undefined);
  s = built.state;
  // Force next hazard card to be visnet
  const visnetIdx = s.hazardDeck.findIndex((h) => h.type === 'visnet');
  const [visnet] = s.hazardDeck.splice(visnetIdx, 1);
  s.hazardDeck.unshift(visnet);

  // Explore open_water from openOffer next to p1 start reef
  const openWaterTile = s.openOffer.find((t) => t.type === 'open_water')!;
  const explored = applyMove(s, {
    type: 'explore',
    source: 'open',
    tileId: openWaterTile.id,
    q: 2,
    r: 0,
  });
  assert.equal(explored.error, undefined);
  s = explored.state;

  // Visnet MUST land on startKey (has 1 healthy blue coral), NOT (2,0) which is empty
  const placedVisnet = s.activeHazards.find((h) => h.type === 'visnet');
  assert.ok(placedVisnet, 'Visnet should be active');
  assert.equal(placedVisnet.tileKey, startKey, 'Visnet must target healthy coral tile');
  assert.equal(s.tiles[startKey].corals[0].damaged, true, 'Visnet immediately damages healthy coral');
  assert.equal(s.damageSupply, 59, 'Damage supply decremented');
  assert.equal(isTileVisnetBlocked(s, startKey), true, 'Visnet blocks tile while unprotected');

  // Cannot build on Visnet-blocked tile
  const badBuild = applyMove(s, { type: 'build_coral', placements: [{ color: 'red', tileKey: startKey }] });
  assert.ok(badBuild.error, 'Building blocked by active Visnet');

  // Beschermde Zone lifts block without healing damage (next turn for p1)
  s.turnIndex = 0;
  s.actionsLeft = 2;
  s.players[0].handActions = [{ id: 'bz_test', type: 'beschermde_zone' }];
  const shielded = applyMove(s, { type: 'play_action', cardId: 'bz_test', tileKey: startKey });
  assert.equal(shielded.error, undefined);
  s = shielded.state;
  assert.equal(isTileVisnetBlocked(s, startKey), false, 'Beschermde Zone suppresses Visnet block');
  assert.equal(s.tiles[startKey].corals[0].damaged, true, 'Damage remains under shield');
}

// 4. End of round auto-discard (3 for 2p, 4 for 4p)
{
  let s = createInitialState(makePlayers(2), 77);
  s.turnIndex = 0;
  s.startPlayerIndex = 0;
  const deckBefore = s.tileDeck.length;
  for (let i = 0; i < 4; i++) {
    s = applyMove(s, { type: 'pass' }).state;
  }
  assert.equal(s.round, 2, 'Advanced to round 2');
  assert.equal(s.discardedTilesCount, 3, '2p auto-discards 3 tiles per round');
  assert.equal(s.tileDeck.length, deckBefore - 3);
}

// 5. Scoring breakdown, Papegaaivis coverage, Mureen/Rifhaai stacking, & tiebreakers
{
  const s = createInitialState(makePlayers(2), 202);
  const p1 = s.players[0];
  const p2 = s.players[1];
  const k1 = hexKey(1, 0);
  const k2 = hexKey(-1, 0);

  // Give p1: 1 Clownvis on start reef (purple coral healthy), 1 Papegaaivis on open_water (2 blue + 1 damaged red covered)
  s.tiles[k1].corals = [{ id: 'c_p1_1', color: 'purple', damaged: false }];
  s.tiles[k1].fish = { id: 'f_clown', species: 'clownvis', category: 'gewoon', basePoints: 2 };

  const k1b = hexKey(2, 0);
  s.tiles[k1b] = {
    key: k1b,
    q: 2,
    r: 0,
    tileId: 'tile_23',
    tileNumber: 23,
    type: 'open_water',
    ownerId: p1.id,
    corals: [
      { id: 'c_p1_2', color: 'blue', damaged: false },
      { id: 'c_p1_3', color: 'blue', damaged: false },
      { id: 'c_p1_4', color: 'red', damaged: true }, // will be covered by Papegaaivis!
    ],
    fish: { id: 'f_pape', species: 'papegaaivis', category: 'bijzonder', basePoints: 5 },
  };
  p1.papegaaivisTargets = ['c_p1_4'];
  // Also place a Mureen on p1's Clownvis tile -> Clownvis loses -2 (becomes 0), AND loses Clownvis bonus!
  s.activeHazards.push({
    cardId: 'hazard_01',
    markerNumber: 1,
    type: 'mureen',
    causedByPlayerId: p2.id,
    tileKey: k1,
  });

  // Give p2 a healthy reef on k2 with Adelaarsrog? No, just 1 Doktersvis
  s.tiles[k2].corals = [{ id: 'c_p2_1', color: 'blue', damaged: false }];
  s.tiles[k2].fish = { id: 'f_dok', species: 'doktersvis', category: 'gewoon', basePoints: 3 };

  const scores = computeFinalScores(s);
  const s1 = scores.find((x) => x.playerId === p1.id)!;
  const s2 = scores.find((x) => x.playerId === p2.id)!;
  assert.equal(s1.fishBaseTotal, 5, 'Clownvis 2-2=0 + Papegaaivis 5 = 5');
  assert.equal(s1.damagePenalty, 0, 'Papegaaivis suppresses -1 damage penalty on covered coral');
  assert.equal(s1.diversityBonus, 3, '3 colors healthy (purple, blue, covered red) = +3');
  assert.equal(s1.largestReefSize, 2, 'Connected tiles k1 + k1b = size 2');
  assert.equal(s1.largestReefBonus, 4, 'Largest reef bonus +4');
  assert.equal(s2.fishBaseTotal, 3);
  assert.equal(s1.isWinner, true);
}

// 6. Verify Mandarijnvis & Pygmee-zeepaardje & Adelaarsrog conditions
{
  const s = createInitialState(makePlayers(2), 303);
  const p1 = s.players[0];
  const k1 = hexKey(1, 0);
  s.tiles[k1].corals = [
    { id: 'c1', color: 'purple', damaged: false },
    { id: 'c2', color: 'purple', damaged: false },
  ];
  assert.equal(
    canPlaceFishOnTile(s, p1.id, { id: 'f_pyg', species: 'pygmee_zeepaardje', category: 'zeldzaam', basePoints: 9 }, k1).ok,
    true,
    'Start reef is quiet area for Pygmee-zeepaardje',
  );
  // Adding Inktwolk blocks Pygmee-zeepaardje
  s.activeHazards.push({
    cardId: 'hazard_09',
    markerNumber: 9,
    type: 'inktwolk',
    causedByPlayerId: p1.id,
    tileKey: k1,
  });
  assert.equal(
    canPlaceFishOnTile(s, p1.id, { id: 'f_pyg', species: 'pygmee_zeepaardje', category: 'zeldzaam', basePoints: 9 }, k1).ok,
    false,
    'Inktwolk breaks quiet area',
  );
}

// 7. Full AI simulation (3 players) finishes cleanly with zero errors
{
  let s = createInitialState(
    makePlayers(3).map((p) => ({ ...p, isAi: true })),
    999,
  );
  let steps = 0;
  while (s.phase === 'playing' && steps < 400) {
    s = runOneAiStep(s);
    steps += 1;
  }
  assert.equal(s.phase, 'finished', `AI game finished within ${steps} steps`);
  assert.ok(s.finalScores && s.finalScores.length === 3);
  assert.ok(s.winnerIds.length >= 1);
  assert.ok(s.endReason === 'seven_fish' || s.endReason === 'deck_empty');
}

// 8. Planktonbloei resolution check
{
  let s = createInitialState(makePlayers(2), 555);
  s.turnIndex = 0;
  s.startPlayerIndex = 0;
  s.players[0].handActions = [{ id: 'pb_1', type: 'planktonbloei' }];
  const deckBefore = s.fishDeck.length;
  const res = applyMove(s, { type: 'play_action', cardId: 'pb_1' });
  assert.equal(res.error, undefined);
  s = res.state;
  assert.equal(s.pendingPrompt?.kind, 'planktonbloei');
  if (s.pendingPrompt?.kind === 'planktonbloei') {
    const keepId = s.pendingPrompt.drawn[0].id;
    s = resolvePrompt(s, { kind: 'planktonbloei', keepFishId: keepId }).state;
    assert.equal(s.fishDeck.length, deckBefore - 1, '1 fish kept, 1 returned to bottom');
    assert.equal(s.players[0].handFish.length, 2);
  }
}

console.log('ALL RIFRIJK PROTOTYPE 1.1 TESTS PASSED!');
