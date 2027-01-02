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

  // Human player must explicitly draw the hazard card after exploring a hazard tile
  assert.equal(s.pendingPrompt?.kind, 'hazard_draw', 'Should prompt human to draw a hazard card');
  s = resolvePrompt(s, { kind: 'draw_hazard' }).state;

  // Visnet MUST land on startKey (has 1 healthy blue coral), NOT (2,0) which is empty
  assert.equal(s.pendingPrompt?.kind, 'hazard_reveal', 'Should reveal drawn Visnet card');
  if (s.pendingPrompt?.kind === 'hazard_reveal') {
    assert.equal(s.pendingPrompt.redirectedReason, 'visnet_target');
  }
  const placedVisnet = s.activeHazards.find((h) => h.type === 'visnet');
  assert.ok(placedVisnet, 'Visnet should be active');
  assert.equal(placedVisnet.tileKey, startKey, 'Visnet must target healthy coral tile');
  // Confirming the revealed Visnet card applies immediate coral damage
  s = resolvePrompt(s, { kind: 'confirm_hazard_reveal' }).state;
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

// 9. §10 & §11 Hazard draw flow, Mureen redirect, Sidderaal expiry, Inktwolk, Rifhaai, & all-20 edge case
{
  let s = createInitialState(makePlayers(2), 808);
  s.turnIndex = 0;
  s.startPlayerIndex = 0;
  const p1 = s.players[0];

  // Put a diep_rif offer tile next to p1 start reef (1,0) at (2,0)
  const diepTile = s.openOffer.find((t) => t.type === 'diep_rif')!;
  const sidIdx = s.hazardDeck.findIndex((h) => h.type === 'sidderaal');
  const [sidCard] = s.hazardDeck.splice(sidIdx, 1);
  s.hazardDeck.unshift(sidCard);

  const ex = applyMove(s, { type: 'explore', source: 'open', tileId: diepTile.id, q: 2, r: 0 });
  assert.equal(ex.error, undefined);
  s = ex.state;

  // Discovery bonus FIRST (diep_peek), THEN hazard_draw!
  assert.equal(s.pendingPrompt?.kind, 'diep_peek');
  s = resolvePrompt(s, { kind: 'diep_peek', position: 'bottom' }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_draw');
  s = resolvePrompt(s, { kind: 'draw_hazard' }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_reveal');
  if (s.pendingPrompt?.kind === 'hazard_reveal') {
    assert.equal(s.pendingPrompt.hazard?.type, 'sidderaal');
    assert.equal(s.pendingPrompt.placedTileKey, hexKey(2, 0));
  }
  s = resolvePrompt(s, { kind: 'confirm_hazard_reveal' }).state;
  assert.equal(s.pendingPrompt, null);
  assert.equal(s.actionsLeft, 1, 'Action consumed after confirming hazard reveal');

  // Sidderaal on (2,0) blocks attracting fish on adjacent (1,0)
  s.tiles[hexKey(1, 0)].corals = [{ id: 'c_sid_1', color: 'blue', damaged: false }];
  assert.equal(
    canPlaceFishOnTile(s, p1.id, { id: 'f_sid', species: 'doktersvis', category: 'gewoon', basePoints: 3 }, hexKey(1, 0)).ok,
    false,
    'Sidderaal blocks new fish on directly adjacent tile',
  );

  // Pass remaining action of p1 and both actions of p2 -> at start of p1's next turn, Sidderaal expires
  s = applyMove(s, { type: 'pass' }).state; // ends p1 turn (0 actions left)
  s = applyMove(s, { type: 'pass' }).state; // p2 action 1
  s = applyMove(s, { type: 'pass' }).state; // p2 action 2 -> p1 next turn begins
  assert.equal(s.turnIndex, 0, 'Should now be p1 turn again');
  assert.equal(s.activeHazards.some((h) => h.type === 'sidderaal'), false, 'Sidderaal expires at start of causer next turn');
  assert.equal(
    canPlaceFishOnTile(s, p1.id, { id: 'f_sid', species: 'doktersvis', category: 'gewoon', basePoints: 3 }, hexKey(1, 0)).ok,
    true,
    'Fish placement allowed again after Sidderaal expires',
  );

  // Mureen redirect: 1 adjacent own grot auto-redirects with redirectedReason='mureen_cave'
  s.tiles[hexKey(2, -1)] = {
    key: hexKey(2, -1),
    q: 2,
    r: -1,
    tileId: 'tile_29',
    tileNumber: 29,
    type: 'grot',
    ownerId: p1.id,
    corals: [],
    fish: null,
  };
  const openWaterTile = s.openOffer.find((t) => t.type === 'open_water')!;
  const murIdx = s.hazardDeck.findIndex((h) => h.type === 'mureen');
  const [murCard] = s.hazardDeck.splice(murIdx, 1);
  s.hazardDeck.unshift(murCard);
  s = applyMove(s, { type: 'explore', source: 'open', tileId: openWaterTile.id, q: 1, r: -1 }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_draw');
  s = resolvePrompt(s, { kind: 'draw_hazard' }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_reveal');
  if (s.pendingPrompt?.kind === 'hazard_reveal') {
    assert.equal(s.pendingPrompt.placedTileKey, hexKey(2, -1), 'Mureen redirects to adjacent own Grot');
    assert.equal(s.pendingPrompt.redirectedReason, 'mureen_cave');
  }
  s = resolvePrompt(s, { kind: 'confirm_hazard_reveal' }).state;

  // Empty hazardDeck with discard reshuffles cleanly; empty both shows allActive=true
  s.hazardDiscard = [s.hazardDeck.pop()!];
  s.hazardDeck = [];
  s.openOffer = [{ id: 'tile_30', number: 30, type: 'grot', hasHazard: true }];
  s = applyMove(s, { type: 'explore', source: 'open', tileId: 'tile_30', q: 1, r: 1 }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_draw');
  s = resolvePrompt(s, { kind: 'draw_hazard' }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_reveal');
  if (s.pendingPrompt?.kind === 'hazard_reveal') {
    assert.ok(s.pendingPrompt.hazard !== null, 'Reshuffled hazard card drawn from discard');
  }
  s = resolvePrompt(s, { kind: 'confirm_hazard_reveal' }).state;

  // All 20 active -> no new hazard, explicit allActive reveal
  s.turnIndex = 0;
  s.actionsLeft = 2;
  s.hazardDeck = [];
  s.hazardDiscard = [];
  s.openOffer = [{ id: 'tile_31', number: 31, type: 'grot', hasHazard: true }];
  s = applyMove(s, { type: 'explore', source: 'open', tileId: 'tile_31', q: 2, r: 1 }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_draw');
  s = resolvePrompt(s, { kind: 'draw_hazard' }).state;
  assert.equal(s.pendingPrompt?.kind, 'hazard_reveal');
  if (s.pendingPrompt?.kind === 'hazard_reveal') {
    assert.equal(s.pendingPrompt.allActive, true);
    assert.equal(s.pendingPrompt.hazard, null);
  }
  s = resolvePrompt(s, { kind: 'confirm_hazard_reveal' }).state;
  assert.equal(s.pendingPrompt, null);

  // Rifhaai on non-open_water tile has NO penalty on common fish, but still breaks Clownvis bonus
  const rs = createInitialState(makePlayers(2), 909);
  const rp1 = rs.players[0];
  const rk = hexKey(1, 0);
  rs.tiles[rk].corals = [{ id: 'rc1', color: 'purple', damaged: false }];
  rs.tiles[rk].fish = { id: 'rf1', species: 'clownvis', category: 'gewoon', basePoints: 2 };
  rs.activeHazards.push({
    cardId: 'hazard_13',
    markerNumber: 13,
    type: 'rifhaai',
    causedByPlayerId: rs.players[1].id,
    tileKey: rk, // start_reef, NOT open_water
  });
  const rScores = computeFinalScores(rs);
  const rs1 = rScores.find((x) => x.playerId === rp1.id)!;
  assert.equal(rs1.fishBaseTotal, 2, 'Rifhaai does not penalize Clownvis on non-open_water tile');
  assert.equal(rs1.fishBonusTotal, 0, 'Rifhaai still counts as active hazard and blocks Clownvis bonus');

  // Inktwolk suppresses adjacent habitat contribution (e.g. Zeewierbos next to Startrif)
  const is = createInitialState(makePlayers(2), 910);
  const ip1 = is.players[0];
  is.tiles[hexKey(1, 0)].corals = [{ id: 'ic1', color: 'purple', damaged: false }];
  is.tiles[hexKey(2, 0)] = {
    key: hexKey(2, 0),
    q: 2,
    r: 0,
    tileId: 'tile_17',
    tileNumber: 17,
    type: 'zeewierbos',
    ownerId: ip1.id,
    corals: [],
    fish: null,
  };
  assert.equal(
    canPlaceFishOnTile(is, ip1.id, { id: 'if_z', species: 'zeepaardje', category: 'bijzonder', basePoints: 6 }, hexKey(1, 0)).ok,
    true,
    'Adjacent Zeewierbos supplies habitat for Zeepaardje',
  );
  is.activeHazards.push({
    cardId: 'hazard_09',
    markerNumber: 9,
    type: 'inktwolk',
    causedByPlayerId: ip1.id,
    tileKey: hexKey(2, 0),
  });
  assert.equal(
    canPlaceFishOnTile(is, ip1.id, { id: 'if_z', species: 'zeepaardje', category: 'bijzonder', basePoints: 6 }, hexKey(1, 0)).ok,
    false,
    'Inktwolk suppresses adjacent habitat contribution',
  );
}

console.log('ALL RIFRIJK PROTOTYPE 1.1 TESTS PASSED!');
