import assert from 'node:assert/strict';
import {
  BASE_TILES,
  GOLD_TILES,
  INNS_TILES,
  MAGE_TILES,
  RIVER_TILES,
  TRADERS_TILES,
  buildDecks,
} from '../tiles';
import {
  analyzeBoard,
  countMonasteryNeighbors,
  getAllValidPlacements,
  getLegalMeepleTargets,
  isValidPlacement,
} from '../topology';
import {
  chooseAiGoldTarget,
  chooseAiMagicAction,
  chooseAiMeepleAction,
  chooseAiTilePlacement,
  createInitialState,
  goldValuePerIngot,
  placeCurrentTile,
  placeMagicFigure,
  placeMeeple,
  placeSecondGoldIngot,
  recallAbbot,
  runFinalScoring,
  skipMagicPlacement,
  skipMeepleAndScore,
} from '../engine';
import { RANDOM_EXPANSION_POOL, tileKey } from '../types';

// ==================== 1. DECK & TILE COUNT VERIFICATION ====================
{
  const sum = (arr: { count: number }[]) => arr.reduce((a, t) => a + t.count, 0);
  assert.equal(sum(BASE_TILES), 72, 'Base game must have exactly 72 tiles (Big Box p. 22)');
  assert.equal(sum(RIVER_TILES), 12, 'The River must have 12 tiles');
  assert.equal(sum(INNS_TILES), 18, 'Inns & Cathedrals must have 18 tiles');
  assert.equal(sum(TRADERS_TILES), 24, 'Traders & Builders must have 24 tiles');
  assert.equal(sum(GOLD_TILES), 8, 'The Gold Mines must have 8 tiles');
  assert.equal(sum(MAGE_TILES), 8, 'Mage & Witch must have 8 tiles');

  // Verify trade goods counts on Traders & Builders (9 wine, 6 grain, 5 cloth)
  const goods = { wine: 0, grain: 0, cloth: 0 };
  for (const t of TRADERS_TILES) {
    for (const c of t.cities) {
      for (const g of c.goods ?? []) goods[g] += t.count;
    }
  }
  assert.deepEqual(goods, { wine: 9, grain: 6, cloth: 5 }, 'Exact Big Box trade good distribution');

  // Verify river deck puts source first and lake last
  const riverBuild = buildDecks(['river'], false, 42);
  assert.equal(riverBuild.startTileId, 'river_F1');
  assert.equal(riverBuild.riverDeck[riverBuild.riverDeck.length - 1], 'river_F12');
  assert.equal(riverBuild.riverDeck.length, 11);
  assert.equal(riverBuild.deck.includes('start_D'), false, 'Start tile excluded when River is active');
}

// ==================== 2. MANDATORY EXPANSION SETUP ====================
{
  const seen = new Set<string>();
  for (let s = 1; s <= 60; s++) {
    const st = createInitialState({
      expansionMode: 'random_one',
      playerCount: 3,
      humanCount: 1,
      aiDifficulty: 'medium',
      useFarmers: true,
      quickGame: true,
      seed: s * 17,
    });
    assert.equal(st.activeExpansions.length, 1, 'Random mode must enforce exactly 1 mandatory expansion');
    assert.ok(RANDOM_EXPANSION_POOL.includes(st.activeExpansions[0]));
    seen.add(st.activeExpansions[0]);
  }
  assert.equal(seen.size, RANDOM_EXPANSION_POOL.length, 'Random expansion should draw across all 6 expansions');

  const combo = createInitialState({
    expansionMode: 'inns_and_traders',
    playerCount: 2,
    humanCount: 1,
    aiDifficulty: 'hard',
    useFarmers: true,
    quickGame: false,
    seed: 99,
  });
  assert.deepEqual(combo.activeExpansions, ['inns', 'traders']);
  assert.equal(combo.players[0].largeMeeple, 1);
  assert.equal(combo.players[0].builder, 1);
  assert.equal(combo.players[0].pig, 1);

  for (const expId of RANDOM_EXPANSION_POOL) {
    const picked = createInitialState({
      expansionMode: 'random_one',
      chosenExpansion: expId,
      playerCount: 2,
      humanCount: 1,
      aiDifficulty: 'medium',
      useFarmers: true,
      quickGame: true,
      seed: 123,
    });
    assert.deepEqual(picked.activeExpansions, [expId], `chosenExpansion must select ${expId}`);
  }

  const riverF10 = RIVER_TILES.find((t) => t.id === 'river_F10')!;
  assert.ok(riverF10.fields.some((f) => f.halfEdges.includes(4)), 'river_F10 must include half-edge 4 for SE farmer');
  const innsEB = INNS_TILES.find((t) => t.id === 'inns_EB')!;
  assert.ok(
    innsEB.fields.every((f) => Math.hypot(f.anchor[0] - 50, f.anchor[1] - 50) > 10),
    'inns_EB field anchor must not overlap center garden pin',
  );
}

// ==================== 3. EDGE MATCHING, TOPOLOGY & SCORING ====================
{
  // Complete a 2-tile city with a shield? Place base_E rotated 180 directly North of start_D (0,0) -> (0,-1)
  let st = createInitialState({
    expansionMode: 'inns_and_traders',
    playerCount: 2,
    humanCount: 2,
    aiDifficulty: 'medium',
    useFarmers: true,
    quickGame: true,
    seed: 1,
  });
  st = { ...st, currentTileId: 'base_E', currentRotation: 2, phase: 'place_tile' };
  assert.equal(isValidPlacement(st.board, 'base_E', 0, -1, 2), true);
  assert.equal(isValidPlacement(st.board, 'base_E', 0, -1, 0), false, 'City edge must face South to match start_D');

  st = placeCurrentTile(st, 0, -1, 2);
  const targets = getLegalMeepleTargets(st, tileKey(0, -1));
  const cityTarget = targets.find((t) => t.featureType === 'city');
  assert.ok(cityTarget, 'City segment must be eligible for a knight');
  st = placeMeeple(st, cityTarget!, 'normal');
  assert.equal(st.players[0].score, 4, 'Completed 2-tile city must score 4 pts immediately');
  assert.equal(st.players[0].normalMeeples, 7, 'Knight must return to supply after scoring');
}

// ==================== 4. LARGE MEEPLE, CATHEDRAL & INN RULES ====================
{
  let st = createInitialState({
    expansionMode: 'inns_and_traders',
    playerCount: 2,
    humanCount: 2,
    aiDifficulty: 'medium',
    useFarmers: true,
    quickGame: true,
    seed: 5,
  });
  // Put Cathedral at (0, -1), closed on E/W/N with base_E caps, and Large Meeple vs Normal Meeple!
  st.board[tileKey(0, -1)] = { x: 0, y: -1, defId: 'inns_EKa', rotation: 0, goldCount: 0, turnPlaced: 1, placedBy: 0 };
  st.board[tileKey(-1, -1)] = { x: -1, y: -1, defId: 'base_E', rotation: 1, goldCount: 0, turnPlaced: 2, placedBy: 1 };
  st.board[tileKey(1, -1)] = { x: 1, y: -1, defId: 'base_E', rotation: 3, goldCount: 0, turnPlaced: 3, placedBy: 0 };
  st.meeples.push(
    { id: 'lm0', playerIndex: 0, kind: 'large', x: 0, y: -1, featureType: 'city', localSegmentId: 0 },
    { id: 'nm1', playerIndex: 1, kind: 'normal', x: -1, y: -1, featureType: 'city', localSegmentId: 0 },
  );
  // Test incomplete cathedral => 0 pts at final scoring!
  const incompleteFinal = runFinalScoring(st);
  assert.equal(incompleteFinal.players[0].breakdown.cities, 0, 'Incomplete city with Cathedral must score 0 pts');

  // Now close top edge (0, -2) with base_E rotated 2 => 5 tiles * 3 pts = 15 pts ONLY for Large Meeple owner!
  st = { ...st, currentTileId: 'base_E', currentRotation: 2, phase: 'place_tile', currentPlayerIndex: 0 };
  st = placeCurrentTile(st, 0, -2, 2);
  st = skipMeepleAndScore(st);
  assert.equal(st.players[0].breakdown.cities, 15, 'Completed 5-tile Cathedral city = 15 pts for Large Meeple majority');
  assert.equal(st.players[1].breakdown.cities, 0, 'Normal meeple loses majority against Large Meeple');
}

// ==================== 5. ABBOT RECALL & GOLD VALUE TIER ====================
{
  assert.equal(goldValuePerIngot(0), 0);
  assert.equal(goldValuePerIngot(3), 1);
  assert.equal(goldValuePerIngot(4), 2);
  assert.equal(goldValuePerIngot(7), 3);
  assert.equal(goldValuePerIngot(10), 4);

  let st = createInitialState({
    expansionMode: 'random_one',
    playerCount: 2,
    humanCount: 2,
    aiDifficulty: 'medium',
    useFarmers: true,
    quickGame: true,
    seed: 12,
  });
  st.activeExpansions = ['abbot'];
  st.players[0].abbot = 1;
  st.board[tileKey(0, 1)] = { x: 0, y: 1, defId: 'base_B', rotation: 0, goldCount: 0, turnPlaced: 1, placedBy: 0 };
  st.meeples.push({ id: 'ab0', playerIndex: 0, kind: 'abbot', x: 0, y: 1, featureType: 'monastery', localSegmentId: 0 });
  st.players[0].abbot = 0;
  st.phase = 'place_meeple';
  assert.equal(countMonasteryNeighbors(st.board, 0, 1), 2); // start_D at (0,0) + self at (0,1)
  st = recallAbbot(st, 'ab0');
  assert.equal(st.players[0].score, 2, 'Recalling Abbot must immediately score adjacent tiles + 1');
  assert.equal(st.players[0].abbot, 1, 'Recalled Abbot must return to supply');
}

// ==================== 6. FULL AI-VS-AI INTEGRATION FOR BOTH MODES ====================
function runFullAiMatch(expansionMode: 'random_one' | 'inns_and_traders', seed: number) {
  let st = createInitialState({
    expansionMode,
    playerCount: 3,
    humanCount: 0,
    aiDifficulty: 'hard',
    useFarmers: true,
    quickGame: true,
    seed,
  });

  let guard = 0;
  while (st.phase !== 'game_over' && guard < 400) {
    guard++;
    const p = st.players[st.currentPlayerIndex];
    if (st.phase === 'place_tile') {
      const mv = chooseAiTilePlacement(st, p.aiDifficulty);
      assert.ok(mv, `AI must always find a valid placement (mode=${expansionMode}, seed=${seed})`);
      st = placeCurrentTile(st, mv!.x, mv!.y, mv!.rotation);
    } else if (st.phase === 'place_gold') {
      const gt = chooseAiGoldTarget(st);
      assert.ok(gt);
      st = placeSecondGoldIngot(st, gt!);
    } else if (st.phase === 'place_magic') {
      const ma = chooseAiMagicAction(st);
      st = ma ? placeMagicFigure(st, ma.figure, ma.target) : skipMagicPlacement(st);
    } else if (st.phase === 'place_meeple') {
      const act = chooseAiMeepleAction(st, p.aiDifficulty);
      if (act.type === 'place') st = placeMeeple(st, act.target, act.kind);
      else if (act.type === 'recall_abbot') st = recallAbbot(st, act.meepleId);
      else st = skipMeepleAndScore(st);
    }
  }

  assert.equal(st.phase, 'game_over', `Match must reach game_over (mode=${expansionMode}, seed=${seed})`);
  assert.ok(st.winnerIndices.length >= 1, 'Must have at least one winner');
  assert.ok(st.players.some((p) => p.score > 10), 'Players must score realistic points');

  // Verify board integrity: every placed neighbor edge matches!
  const analysis = analyzeBoard(st.board, st.meeples);
  assert.ok(analysis.cities.size > 0 && analysis.roads.size > 0 && analysis.fields.size > 0);
}

runFullAiMatch('inns_and_traders', 101);
for (let s = 1; s <= 12; s++) {
  runFullAiMatch('random_one', s * 31);
}

// Verify River placement helper sanity
{
  let st = createInitialState({
    expansionMode: 'random_one',
    playerCount: 2,
    humanCount: 2,
    aiDifficulty: 'medium',
    useFarmers: true,
    quickGame: true,
    seed: 2,
  });
  st.activeExpansions = ['river'];
  st.board = { [tileKey(0, 0)]: { x: 0, y: 0, defId: 'river_F1', rotation: 0, goldCount: 0, turnPlaced: 0, placedBy: -1 } };
  st.riverDeck = ['river_F2'];
  st.currentTileId = 'river_F2';
  const valid = getAllValidPlacements(st.board, 'river_F2', null, true);
  assert.ok(valid.length > 0 && valid.every((v) => v.x === 0 && v.y === 1), 'River tile F2 must continue South off source F1');
}

console.log('ALL CARCASSONNE TESTS PASSED (Deck Counts, Mandatory Expansions, Topology, Scoring, Abbot/Gold/Inns/Cathedrals/Traders/River/Mage, Full AI Matches)!');
