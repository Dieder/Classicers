import { buildBoardTopology, HEX_DIRS, hexKey, type BoardTopology } from './topology';
import {
  addCard,
  canBuyCityImprovement,
  canKnightChaseRobberOrPirate,
  countAllCitiesAndMetropolises,
  createProgressDecks,
  drawProgressCard,
  findDisplaceDestination,
  getActiveKnightStrength,
  getAllCardRates,
  getCardCount,
  getCityImprovementCost,
  getIntrigueTargetNodes,
  getOpenEdgeIds,
  getPlayerCityCount,
  getPlayerNonMetropolisCityNodes,
  getSafeHandLimit,
  getValidCityWallNodes,
  getValidKnightMoveTargets,
  getValidKnightPlacementNodes,
  getValidMerchantHexes,
  isCommodity,
  pickRandomCardFromPlayer,
  resolveBarbarianAttack,
  rollEventDie,
  totalAllCards,
} from './citiesKnights';
import {
  ALL_CARD_LIST,
  BUILD_COSTS,
  COMMODITY_LIST,
  NUMBER_PIPS,
  PROGRESS_CARD_META,
  RESOURCE_LIST,
  RESOURCE_META,
  TERRAIN_TO_COMMODITY,
  TERRAIN_TO_RESOURCE,
  TRACK_LIST,
  TRACK_META,
  VALID_YIELD_NUMBERS,
  type CatanCard,
  type CatanCommodity,
  type CatanDevCardKind,
  type CatanGameState,
  type CatanHarborKind,
  type CatanMapDefinition,
  type CatanMapHex,
  type CatanPlayerState,
  type CatanResource,
  type CatanStealEvent,
  type CatanStealableCard,
  type CatanTerrain,
  type CatanTrack,
  type CatanTradeOffer,
} from './types';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function emptyResources(): Record<CatanResource, number> {
  return { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 };
}

function emptyCommodities(): Record<CatanCommodity, number> {
  return { cloth: 0, paper: 0, coin: 0 };
}

export function totalResources(res: Record<CatanResource, number>): number {
  return res.brick + res.lumber + res.ore + res.grain + res.wool;
}

export function canAfford(
  res: Record<CatanResource, number>,
  cost: Partial<Record<CatanResource, number>>,
): boolean {
  for (const r of RESOURCE_LIST) {
    if ((cost[r] ?? 0) > res[r]) return false;
  }
  return true;
}

function payCost(
  res: Record<CatanResource, number>,
  cost: Partial<Record<CatanResource, number>>,
) {
  for (const r of RESOURCE_LIST) {
    res[r] = Math.max(0, res[r] - (cost[r] ?? 0));
  }
}

function createDevDeck(): CatanDevCardKind[] {
  const deck: CatanDevCardKind[] = [];
  for (let i = 0; i < 14; i++) deck.push('knight');
  for (let i = 0; i < 5; i++) deck.push('victoryPoint');
  for (let i = 0; i < 2; i++) deck.push('roadBuilding');
  for (let i = 0; i < 2; i++) deck.push('yearOfPlenty');
  for (let i = 0; i < 2; i++) deck.push('monopoly');
  return shuffle(deck);
}

function isProducingTerrain(t: CatanTerrain): boolean {
  return t !== 'sea' && t !== 'fog' && t !== 'desert';
}

function pickRandomTokenAvoidingAdjacentHot(
  hexes: Record<string, CatanMapHex>,
  q: number,
  r: number,
): number {
  const neighborHasHot = HEX_DIRS.some((d) => {
    const nb = hexes[hexKey(q + d.q, r + d.r)];
    return nb && (nb.number === 6 || nb.number === 8);
  });
  const pool = neighborHasHot
    ? VALID_YIELD_NUMBERS.filter((n) => n !== 6 && n !== 8)
    : VALID_YIELD_NUMBERS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Optional variable shuffle of land terrains & tokens (respecting non-adjacent 6/8) */
export function randomizeMapLayout(map: CatanMapDefinition): CatanMapDefinition {
  const landIndices = map.hexes
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => h.terrain !== 'sea' && h.terrain !== 'fog');
  const terrains = shuffle(landIndices.map(({ h }) => h.terrain));
  const numbers = shuffle(
    landIndices
      .map(({ h }) => h.number)
      .filter((n): n is number => n !== null),
  );

  let nIdx = 0;
  const nextHexes = map.hexes.map((h) => ({ ...h }));
  for (let k = 0; k < landIndices.length; k++) {
    const idx = landIndices[k].i;
    const t = terrains[k];
    nextHexes[idx].terrain = t;
    nextHexes[idx].hasRobber = t === 'desert';
    if (t === 'desert') {
      nextHexes[idx].number = null;
      nextHexes[idx].randomNumber = false;
    } else if (nextHexes[idx].randomNumber) {
      nextHexes[idx].number = null;
    } else {
      nextHexes[idx].number = numbers[nIdx++] ?? VALID_YIELD_NUMBERS[Math.floor(Math.random() * VALID_YIELD_NUMBERS.length)];
    }
  }
  return { ...map, hexes: nextHexes };
}

export function createCatanGame(opts: {
  map: CatanMapDefinition;
  players: { id: string; name: string; isAi: boolean }[];
  randomize?: boolean;
  citiesAndKnights?: boolean;
}): CatanGameState {
  const ck = Boolean(opts.citiesAndKnights);
  const baseMap = opts.randomize && opts.map.allowRandomize ? randomizeMapLayout(opts.map) : opts.map;
  const chosenMap: CatanMapDefinition = ck
    ? { ...baseMap, targetVp: Math.max(13, baseMap.targetVp) }
    : baseMap;
  const hexes: Record<string, CatanMapHex> = {};
  let robberHexKey: string | null = null;
  let pirateHexKey: string | null = null;

  for (const h of chosenMap.hexes) {
    const k = hexKey(h.q, h.r);
    hexes[k] = { ...h };
    if (h.hasRobber && !robberHexKey) robberHexKey = k;
    if (h.hasPirate && !pirateHexKey) pirateHexKey = k;
  }

  // Resolve any random (?) tokens or missing yield tokens on producing tiles
  for (const h of Object.values(hexes)) {
    if (!isProducingTerrain(h.terrain)) {
      if (h.terrain === 'desert') {
        h.number = null;
        h.randomNumber = false;
      }
      continue;
    }
    if (h.randomNumber || h.number === null || !VALID_YIELD_NUMBERS.includes(h.number)) {
      h.number = pickRandomTokenAvoidingAdjacentHot(hexes, h.q, h.r);
      h.randomNumber = false;
    }
  }

  if (!robberHexKey) {
    const desert = chosenMap.hexes.find((h) => h.terrain === 'desert');
    if (desert) robberHexKey = hexKey(desert.q, desert.r);
  }

  const players: CatanPlayerState[] = opts.players.slice(0, 4).map((p, idx) => ({
    id: p.id,
    name: p.name,
    colorIndex: idx,
    isAi: p.isAi,
    resources: emptyResources(),
    commodities: emptyCommodities(),
    devCards: [],
    progressCards: [],
    cityImprovements: { trade: 0, politics: 0, science: 0 },
    defenderVp: 0,
    cityWallsRemaining: 3,
    knightsRemaining: { 1: 2, 2: 2, 3: 2 },
    craneDiscountActive: false,
    medicineActive: false,
    merchantFleetCard: null,
    knightsPlayed: 0,
    bonusVp: 0,
    visitedIslands: [],
    roadsRemaining: 15,
    shipsRemaining: 15,
    settlementsRemaining: 5,
    citiesRemaining: 4,
    shipBuiltTurnByEdge: {},
  }));

  return {
    seed: Date.now() + Math.floor(Math.random() * 10000),
    map: chosenMap,
    citiesAndKnights: ck,
    hexes,
    fogTerrainDeck: shuffle<CatanTerrain>([
      'gold', 'gold', 'fields', 'fields', 'hills', 'hills', 'mountains', 'mountains',
      'pasture', 'forest', 'sea', 'sea',
    ]),
    fogNumberDeck: shuffle([3, 4, 5, 6, 8, 9, 10, 11, 11, 12]),
    players,
    currentPlayerIndex: 0,
    phase: 'setup1_settlement',
    turnNumber: 1,
    dice: null,
    eventDie: null,
    lastRollSum: null,
    robberHexKey,
    pirateHexKey,
    merchantHexKey: null,
    merchantOwner: null,
    barbarianPos: 0,
    barbariansHaveAttacked: false,
    metropolisOwner: { trade: null, politics: null, science: null },
    buildings: {},
    knights: {},
    edgePieces: {},
    devDeck: ck ? [] : createDevDeck(),
    progressDecks: ck ? createProgressDecks() : { trade: [], politics: [], science: [] },
    devCardPlayedThisTurn: false,
    shipMovedThisTurn: false,
    tradeProposedThisTurn: false,
    robberMode: chosenMap.hasPirate ? 'either' : 'robber',
    pendingBishop: false,
    stealCandidates: [],
    stealMode: 'robber',
    stealAllAffected: false,
    discardPending: [],
    goldPending: [],
    aqueductPending: [],
    barbarianTiePending: [],
    movingShipEdgeId: null,
    movingKnightNodeId: null,
    inventorFirstHexKey: null,
    alchemistDice: null,
    smithPromotionsLeft: 0,
    longestRoadOwner: null,
    longestRoadLength: 0,
    largestArmyOwner: null,
    largestArmyCount: 0,
    winnerIndex: null,
    lastSetupNodeId: null,
    pendingTrade: null,
    log: [
      `Game started on ${chosenMap.name}${ck ? ' (Cities & Knights)' : ''}. ${players[0].name}, place your first settlement.`,
    ],
    nextDevCardId: 1,
    nextProgressCardId: 1,
    postInterruptPhase: 'main',
  };
}

export function getTopology(state: CatanGameState): BoardTopology {
  return buildBoardTopology(Object.values(state.hexes), state.map.harbors);
}

function cloneState(s: CatanGameState): CatanGameState {
  return {
    ...s,
    hexes: Object.fromEntries(Object.entries(s.hexes).map(([k, h]) => [k, { ...h }])),
    fogTerrainDeck: [...s.fogTerrainDeck],
    fogNumberDeck: [...s.fogNumberDeck],
    players: s.players.map((p) => ({
      ...p,
      resources: { ...p.resources },
      commodities: { ...(p.commodities ?? emptyCommodities()) },
      devCards: p.devCards.map((c) => ({ ...c })),
      progressCards: (p.progressCards ?? []).map((c) => ({ ...c })),
      cityImprovements: { ...(p.cityImprovements ?? { trade: 0, politics: 0, science: 0 }) },
      knightsRemaining: { ...(p.knightsRemaining ?? { 1: 2, 2: 2, 3: 2 }) },
      visitedIslands: [...p.visitedIslands],
      shipBuiltTurnByEdge: { ...p.shipBuiltTurnByEdge },
    })),
    metropolisOwner: {
      trade: s.metropolisOwner?.trade ? { ...s.metropolisOwner.trade } : null,
      politics: s.metropolisOwner?.politics ? { ...s.metropolisOwner.politics } : null,
      science: s.metropolisOwner?.science ? { ...s.metropolisOwner.science } : null,
    },
    buildings: Object.fromEntries(Object.entries(s.buildings).map(([k, b]) => [k, { ...b }])),
    knights: Object.fromEntries(Object.entries(s.knights ?? {}).map(([k, kn]) => [k, { ...kn }])),
    edgePieces: Object.fromEntries(Object.entries(s.edgePieces).map(([k, e]) => [k, { ...e }])),
    devDeck: [...s.devDeck],
    progressDecks: {
      trade: [...(s.progressDecks?.trade ?? [])],
      politics: [...(s.progressDecks?.politics ?? [])],
      science: [...(s.progressDecks?.science ?? [])],
    },
    stealCandidates: [...s.stealCandidates],
    discardPending: [...s.discardPending],
    goldPending: s.goldPending.map((g) => ({ ...g })),
    aqueductPending: [...(s.aqueductPending ?? [])],
    barbarianTiePending: [...(s.barbarianTiePending ?? [])],
    pendingTrade: s.pendingTrade
      ? {
          ...s.pendingTrade,
          give: { ...s.pendingTrade.give },
          want: { ...s.pendingTrade.want },
          acceptedPlayers: s.pendingTrade.acceptedPlayers ? [...s.pendingTrade.acceptedPlayers] : undefined,
        }
      : null,
    log: [...s.log.slice(-40)],
  };
}

function addLog(s: CatanGameState, msg: string) {
  s.log.push(msg);
  if (s.log.length > 40) s.log.shift();
}

export function computePlayerVp(state: CatanGameState, playerIndex: number, includeHiddenVp = true): number {
  let vp = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.playerIndex !== playerIndex) continue;
    vp += b.kind === 'city' ? 2 : 1;
    if (b.metropolis) vp += 2;
  }
  if (state.longestRoadOwner === playerIndex) vp += 2;
  if (!state.citiesAndKnights && state.largestArmyOwner === playerIndex) vp += 2;
  const p = state.players[playerIndex];
  vp += p.bonusVp;
  if (state.citiesAndKnights) {
    vp += p.defenderVp ?? 0;
    if (state.merchantOwner === playerIndex) vp += 1;
    vp += (p.progressCards ?? []).filter((c) => c.revealed).length;
  }
  if (includeHiddenVp) {
    vp += p.devCards.filter((c) => c.kind === 'victoryPoint').length;
  }
  return vp;
}

export function checkVictory(state: CatanGameState): CatanGameState {
  const cur = state.currentPlayerIndex;
  if (computePlayerVp(state, cur, true) >= state.map.targetVp) {
    state.phase = 'game_over';
    state.winnerIndex = cur;
    addLog(state, `${state.players[cur].name} reaches ${computePlayerVp(state, cur, true)} VP and wins!`);
  }
  return state;
}

/** Longest continuous road/ship route (DFS backtracking; opponent settlements break; road-ship join requires own building) */
export function computeLongestRoad(state: CatanGameState, topo: BoardTopology, playerIndex: number): number {
  const myEdges = Object.entries(state.edgePieces)
    .filter(([, p]) => p.playerIndex === playerIndex)
    .map(([eid, p]) => ({ eid, kind: p.kind, edge: topo.edges[eid] }))
    .filter((x) => Boolean(x.edge));

  if (myEdges.length === 0) return 0;

  const adjByNode = new Map<string, { eid: string; to: string; kind: 'road' | 'ship' }[]>();
  for (const { eid, kind, edge } of myEdges) {
    if (!adjByNode.has(edge.a)) adjByNode.set(edge.a, []);
    if (!adjByNode.has(edge.b)) adjByNode.set(edge.b, []);
    adjByNode.get(edge.a)!.push({ eid, to: edge.b, kind });
    adjByNode.get(edge.b)!.push({ eid, to: edge.a, kind });
  }

  let best = 0;
  const visited = new Set<string>();

  function dfs(nodeId: string, prevKind: 'road' | 'ship' | null, len: number) {
    if (len > best) best = len;
    const bldg = state.buildings[nodeId];
    const oppKnight = state.knights?.[nodeId];
    // Opponent building or opponent knight blocks continuing through this node
    if (prevKind !== null && ((bldg && bldg.playerIndex !== playerIndex) || (oppKnight && oppKnight.playerIndex !== playerIndex))) {
      return;
    }
    const hasOwnBldg = bldg && bldg.playerIndex === playerIndex;

    const list = adjByNode.get(nodeId) ?? [];
    for (const step of list) {
      if (visited.has(step.eid)) continue;
      // Road <-> Ship switch requires own settlement/city at the junction (Sea Expeditions)
      if (prevKind !== null && prevKind !== step.kind && !hasOwnBldg) continue;
      visited.add(step.eid);
      dfs(step.to, step.kind, len + 1);
      visited.delete(step.eid);
    }
  }

  for (const nodeId of adjByNode.keys()) {
    dfs(nodeId, null, 0);
  }
  return best;
}

function updateLongestRoad(state: CatanGameState, topo: BoardTopology) {
  let maxLen = 4; // need >= 5
  const leaders: number[] = [];
  for (let i = 0; i < state.players.length; i++) {
    const l = computeLongestRoad(state, topo, i);
    if (l > maxLen) {
      maxLen = l;
      leaders.length = 0;
      leaders.push(i);
    } else if (l === maxLen && l >= 5) {
      leaders.push(i);
    }
  }
  if (maxLen < 5) {
    state.longestRoadOwner = null;
    state.longestRoadLength = 0;
    return;
  }
  state.longestRoadLength = maxLen;
  if (leaders.length === 1) {
    if (state.longestRoadOwner !== leaders[0]) {
      state.longestRoadOwner = leaders[0];
      addLog(state, `${state.players[leaders[0]].name} claims Longest Route (${maxLen})!`);
    }
  } else if (state.longestRoadOwner !== null && !leaders.includes(state.longestRoadOwner)) {
    state.longestRoadOwner = null;
  }
}

export function getPlayerTradeRates(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
): Record<CatanResource, number> {
  const rates: Record<CatanResource, number> = { brick: 4, lumber: 4, ore: 4, grain: 4, wool: 4 };
  let hasGeneric = false;
  for (const [nodeId, b] of Object.entries(state.buildings)) {
    if (b.playerIndex !== playerIndex) continue;
    const node = topo.nodes[nodeId];
    const nodeHarbors: CatanHarborKind[] =
      node?.harbors && node.harbors.length > 0
        ? node.harbors
        : node?.harbor
          ? [node.harbor]
          : [];
    for (const h of nodeHarbors) {
      if (h === 'generic') hasGeneric = true;
      else rates[h] = 2;
    }
  }
  if (hasGeneric) {
    for (const r of RESOURCE_LIST) {
      if (rates[r] > 3) rates[r] = 3;
    }
  }
  return rates;
}

export function canAffordCards(
  player: CatanPlayerState,
  cost: Partial<Record<CatanCard, number>>,
): boolean {
  return ALL_CARD_LIST.every((c) => getCardCount(player, c) >= (cost[c] ?? 0));
}

export function getValidSettlementNodes(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
  isSetup = false,
): string[] {
  const out: string[] = [];
  for (const node of Object.values(topo.nodes)) {
    if (!node.isLand) continue;
    if (state.buildings[node.id]) continue;
    if (state.knights?.[node.id]) continue;
    // Distance rule
    if (node.neighborNodeIds.some((nid) => state.buildings[nid])) continue;
    if (!isSetup) {
      const connected = node.edgeIds.some((eid) => state.edgePieces[eid]?.playerIndex === playerIndex);
      if (!connected) continue;
    }
    out.push(node.id);
  }
  return out;
}

export function getValidCityNodes(state: CatanGameState, playerIndex: number): string[] {
  return Object.entries(state.buildings)
    .filter(([, b]) => b.playerIndex === playerIndex && b.kind === 'settlement')
    .map(([nid]) => nid);
}

export function getValidEdgePlacements(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
  kind: 'road' | 'ship',
  restrictToNodeId?: string | null,
): string[] {
  const out: string[] = [];
  for (const edge of Object.values(topo.edges)) {
    if (state.edgePieces[edge.id]) continue;
    if (kind === 'road' && !edge.allowsRoad) continue;
    if (kind === 'ship') {
      if (!state.map.hasShips || !edge.allowsShip) continue;
      if (state.pirateHexKey && edge.hexKeys.includes(state.pirateHexKey)) continue;
    }
    if (restrictToNodeId) {
      if (edge.a !== restrictToNodeId && edge.b !== restrictToNodeId) continue;
      out.push(edge.id);
      continue;
    }
    const endpoints = [edge.a, edge.b];
    const ok = endpoints.some((nid) => {
      const b = state.buildings[nid];
      if (b && b.playerIndex === playerIndex) return true;
      if (b && b.playerIndex !== playerIndex) return false;
      const n = topo.nodes[nid];
      return n.edgeIds.some((eid) => {
        const piece = state.edgePieces[eid];
        return piece && piece.playerIndex === playerIndex && piece.kind === kind;
      });
    });
    if (ok) out.push(edge.id);
  }
  return out;
}

export function getMovableShipEdges(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
): string[] {
  if (!state.map.hasShips || state.shipMovedThisTurn) return [];
  const p = state.players[playerIndex];
  const out: string[] = [];
  for (const [eid, piece] of Object.entries(state.edgePieces)) {
    if (piece.playerIndex !== playerIndex || piece.kind !== 'ship') continue;
    if (p.shipBuiltTurnByEdge[eid] === state.turnNumber) continue;
    const edge = topo.edges[eid];
    if (!edge) continue;
    if (state.pirateHexKey && edge.hexKeys.includes(state.pirateHexKey)) continue;
    // Must be an "open" end (at least one endpoint has no other own ship or own building)
    const isOpen = [edge.a, edge.b].some((nid) => {
      if (state.buildings[nid]?.playerIndex === playerIndex) return false;
      return !topo.nodes[nid].edgeIds.some(
        (otherEid) => otherEid !== eid && state.edgePieces[otherEid]?.playerIndex === playerIndex && state.edgePieces[otherEid].kind === 'ship',
      );
    });
    if (isOpen) out.push(eid);
  }
  return out;
}

/** Reveal any adjacent fog or hidden tiles touched by an edge piece */
function revealAdjacentFog(state: CatanGameState, edgeId: string, topo: BoardTopology, playerIndex: number) {
  const edge = topo.edges[edgeId];
  if (!edge) return;
  for (const hk of edge.hexKeys) {
    const h = state.hexes[hk];
    if (!h) continue;
    if (h.hidden) {
      h.hidden = false;
      if (isProducingTerrain(h.terrain)) {
        const res = TERRAIN_TO_RESOURCE[h.terrain];
        if (res) state.players[playerIndex].resources[res] += 1;
        else if (h.terrain === 'gold') state.players[playerIndex].resources.grain += 1;
        addLog(state, `${state.players[playerIndex].name} uncovered ${h.terrain} (${h.number}) and earned 1 resource!`);
      } else {
        addLog(state, `${state.players[playerIndex].name} uncovered ${h.terrain}!`);
      }
      continue;
    }
    if (h.terrain !== 'fog') continue;
    const nextTerrain = state.fogTerrainDeck.pop() ?? 'sea';
    h.terrain = nextTerrain;
    if (nextTerrain === 'sea' || nextTerrain === 'desert') {
      h.number = null;
      addLog(state, `${state.players[playerIndex].name} discovered ${nextTerrain} in the fog!`);
    } else {
      h.number = state.fogNumberDeck.pop() ?? 6;
      const res = TERRAIN_TO_RESOURCE[nextTerrain];
      if (res) state.players[playerIndex].resources[res] += 1;
      else if (nextTerrain === 'gold') state.players[playerIndex].resources.grain += 1;
      addLog(state, `${state.players[playerIndex].name} discovered ${nextTerrain} (${h.number}) and earned 1 resource!`);
    }
  }
}

function awardForeignIslandBonus(state: CatanGameState, topo: BoardTopology, nodeId: string, playerIndex: number) {
  const bonus = state.map.foreignIslandBonus ?? 0;
  if (bonus <= 0) return;
  const p = state.players[playerIndex];
  const node = topo.nodes[nodeId];
  if (!node) return;
  for (const hk of node.hexKeys) {
    const h = state.hexes[hk];
    if (!h || h.terrain === 'sea' || h.terrain === 'fog') continue;
    const isl = h.islandId ?? 0;
    if (isl > 0 && !p.visitedIslands.includes(isl)) {
      p.visitedIslands.push(isl);
      p.bonusVp += bonus;
      addLog(state, `${p.name} settled a foreign island (+${bonus} VP)!`);
      break;
    }
  }
}

export function placeSettlement(state: CatanGameState, nodeId: string): CatanGameState {
  const topo = getTopology(state);
  const pIdx = state.currentPlayerIndex;
  const isSetup = state.phase === 'setup1_settlement' || state.phase === 'setup2_settlement';
  if (!isSetup && state.phase !== 'main') return state;
  if (!getValidSettlementNodes(state, topo, pIdx, isSetup).includes(nodeId)) return state;
  const next = cloneState(state);
  const p = next.players[pIdx];
  const isCkSetupCity = next.citiesAndKnights && next.phase === 'setup2_settlement';

  if (isCkSetupCity) {
    if (p.citiesRemaining <= 0) return state;
  } else if (p.settlementsRemaining <= 0) {
    return state;
  }

  if (!isSetup) {
    if (!canAfford(p.resources, BUILD_COSTS.settlement)) return state;
    payCost(p.resources, BUILD_COSTS.settlement);
  }

  if (isCkSetupCity) {
    p.citiesRemaining -= 1;
    next.buildings[nodeId] = { playerIndex: pIdx, kind: 'city' };
    addLog(next, `${p.name} placed their starting city.`);
  } else {
    p.settlementsRemaining -= 1;
    next.buildings[nodeId] = { playerIndex: pIdx, kind: 'settlement' };
    addLog(next, `${p.name} built a settlement.`);
  }
  next.lastSetupNodeId = nodeId;

  if (next.phase === 'setup2_settlement') {
    const node = topo.nodes[nodeId];
    for (const hk of node.hexKeys) {
      const h = next.hexes[hk];
      if (!h) continue;
      const res = TERRAIN_TO_RESOURCE[h.terrain];
      if (res) p.resources[res] += 1;
      else if (h.terrain === 'gold') p.resources.grain += 1;
    }
    const isl = node.hexKeys.map((hk) => next.hexes[hk]?.islandId ?? 0).find((id) => id > 0);
    if (isl && !p.visitedIslands.includes(isl)) p.visitedIslands.push(isl);
    next.phase = 'setup2_road';
  } else if (next.phase === 'setup1_settlement') {
    const isl = topo.nodes[nodeId].hexKeys.map((hk) => next.hexes[hk]?.islandId ?? 0).find((id) => id > 0);
    if (isl && !p.visitedIslands.includes(isl)) p.visitedIslands.push(isl);
    next.phase = 'setup1_road';
  } else {
    awardForeignIslandBonus(next, topo, nodeId, pIdx);
    updateLongestRoad(next, topo);
    checkVictory(next);
  }
  return next;
}

export function placeEdgePiece(
  state: CatanGameState,
  edgeId: string,
  kind: 'road' | 'ship',
): CatanGameState {
  const topo = getTopology(state);
  const pIdx = state.currentPlayerIndex;
  const isSetup = state.phase === 'setup1_road' || state.phase === 'setup2_road';
  const isFreeCard = state.phase === 'road_building_1' || state.phase === 'road_building_2';
  const isMovePlace = state.phase === 'move_ship_place';
  if (!isSetup && !isFreeCard && !isMovePlace && state.phase !== 'main') return state;

  const restrict = isSetup ? state.lastSetupNodeId : null;
  if (!getValidEdgePlacements(state, topo, pIdx, kind, restrict).includes(edgeId)) return state;

  const next = cloneState(state);
  const p = next.players[pIdx];

  if (isMovePlace && next.movingShipEdgeId) {
    delete next.edgePieces[next.movingShipEdgeId];
    delete p.shipBuiltTurnByEdge[next.movingShipEdgeId];
    next.movingShipEdgeId = null;
    next.shipMovedThisTurn = true;
    next.edgePieces[edgeId] = { playerIndex: pIdx, kind: 'ship', builtTurn: next.turnNumber };
    p.shipBuiltTurnByEdge[edgeId] = next.turnNumber;
    revealAdjacentFog(next, edgeId, topo, pIdx);
    updateLongestRoad(next, topo);
    next.phase = 'main';
    addLog(next, `${p.name} sailed a ship to a new route.`);
    checkVictory(next);
    return next;
  }

  if (kind === 'road' && p.roadsRemaining <= 0) return state;
  if (kind === 'ship' && p.shipsRemaining <= 0) return state;

  if (!isSetup && !isFreeCard) {
    const cost = kind === 'ship' ? BUILD_COSTS.ship : BUILD_COSTS.road;
    if (!canAfford(p.resources, cost)) return state;
    payCost(p.resources, cost);
  }

  if (kind === 'road') p.roadsRemaining -= 1;
  else {
    p.shipsRemaining -= 1;
    p.shipBuiltTurnByEdge[edgeId] = next.turnNumber;
  }
  next.edgePieces[edgeId] = { playerIndex: pIdx, kind, builtTurn: next.turnNumber };
  revealAdjacentFog(next, edgeId, topo, pIdx);
  addLog(next, `${p.name} placed a ${kind}.`);

  if (next.phase === 'setup1_road') {
    if (pIdx < next.players.length - 1) {
      next.currentPlayerIndex = pIdx + 1;
      next.phase = 'setup1_settlement';
    } else {
      next.phase = 'setup2_settlement';
    }
    next.lastSetupNodeId = null;
  } else if (next.phase === 'setup2_road') {
    if (pIdx > 0) {
      next.currentPlayerIndex = pIdx - 1;
      next.phase = 'setup2_settlement';
    } else {
      next.phase = 'roll';
      addLog(next, `Setup complete! ${next.players[0].name}, roll the dice to begin.`);
    }
    next.lastSetupNodeId = null;
  } else if (next.phase === 'road_building_1') {
    updateLongestRoad(next, topo);
    next.phase = 'road_building_2';
    checkVictory(next);
  } else if (next.phase === 'road_building_2') {
    updateLongestRoad(next, topo);
    next.phase = 'main';
    checkVictory(next);
  } else {
    updateLongestRoad(next, topo);
    checkVictory(next);
  }
  return next;
}

export function startMoveShip(state: CatanGameState, edgeId: string): CatanGameState {
  const topo = getTopology(state);
  if (state.phase !== 'main') return state;
  if (!getMovableShipEdges(state, topo, state.currentPlayerIndex).includes(edgeId)) return state;
  const next = cloneState(state);
  next.movingShipEdgeId = edgeId;
  next.phase = 'move_ship_place';
  return next;
}

export function cancelMoveShip(state: CatanGameState): CatanGameState {
  if (state.phase !== 'move_ship_place' && state.phase !== 'move_ship_pick') return state;
  const next = cloneState(state);
  next.movingShipEdgeId = null;
  next.phase = 'main';
  return next;
}

export function upgradeToCity(state: CatanGameState, nodeId: string): CatanGameState {
  if (state.phase !== 'main') return state;
  const pIdx = state.currentPlayerIndex;
  const b = state.buildings[nodeId];
  if (!b || b.playerIndex !== pIdx || b.kind !== 'settlement') return state;
  const next = cloneState(state);
  const p = next.players[pIdx];
  const cost = p.medicineActive ? BUILD_COSTS.medicineCity : BUILD_COSTS.city;
  if (p.citiesRemaining <= 0 || !canAfford(p.resources, cost)) return state;
  payCost(p.resources, cost);
  const usedMedicine = p.medicineActive;
  p.medicineActive = false;
  p.citiesRemaining -= 1;
  p.settlementsRemaining += 1;
  next.buildings[nodeId] = { playerIndex: pIdx, kind: 'city' };
  addLog(next, `${p.name} upgraded a settlement to a city${usedMedicine ? ' (Medicine discount)' : ''}.`);
  checkVictory(next);
  return next;
}

export function buyDevCard(state: CatanGameState): CatanGameState {
  if (state.phase !== 'main' || state.devDeck.length === 0) return state;
  const next = cloneState(state);
  const p = next.players[next.currentPlayerIndex];
  if (!canAfford(p.resources, BUILD_COSTS.devCard)) return state;
  payCost(p.resources, BUILD_COSTS.devCard);
  const kind = next.devDeck.pop()!;
  p.devCards.push({ id: next.nextDevCardId++, kind, boughtTurn: next.turnNumber, played: false });
  addLog(next, `${p.name} bought a development card.`);
  checkVictory(next);
  return next;
}

export function rollDiceAndProduce(state: CatanGameState): CatanGameState {
  if (state.phase !== 'roll') return state;
  const next = cloneState(state);
  const d1 = next.alchemistDice ? next.alchemistDice[0] : 1 + Math.floor(Math.random() * 6); // Red die
  const d2 = next.alchemistDice ? next.alchemistDice[1] : 1 + Math.floor(Math.random() * 6); // Yellow die
  next.alchemistDice = null;
  const sum = d1 + d2;
  next.dice = [d1, d2];
  next.lastRollSum = sum;

  if (next.citiesAndKnights) {
    const ev = rollEventDie();
    next.eventDie = ev;
    addLog(
      next,
      `${next.players[next.currentPlayerIndex].name} rolled ${sum} (Red ${d1}, Yellow ${d2}, Event: ${ev}).`,
    );

    if (ev === 'barbarian') {
      next.barbarianPos += 1;
      addLog(next, `Barbarian ship advances (${next.barbarianPos}/7).`);
      if (next.barbarianPos >= 7) {
        resolveBarbarianAttack(next, addLog);
      }
    } else {
      // City gate rolled: eligible players with level + 1 >= red die draw a progress card
      const n = next.players.length;
      for (let off = 0; off < n; off++) {
        const idx = (next.currentPlayerIndex + off) % n;
        const lvl = next.players[idx].cityImprovements[ev];
        if (lvl >= 1 && d1 <= lvl + 1) {
          drawProgressCard(next, idx, ev, addLog);
        }
      }
    }
  } else {
    next.eventDie = null;
    addLog(next, `${next.players[next.currentPlayerIndex].name} rolled ${sum} (${d1} + ${d2}).`);
  }

  if (next.barbarianTiePending.length > 0) {
    next.postInterruptPhase = 'main';
    // Continue resolving roll after handling discard/tie below
  }

  if (sum === 7) {
    next.discardPending = next.players
      .map((p, idx) => ({
        idx,
        total: next.citiesAndKnights ? totalAllCards(p) : totalResources(p.resources),
        limit: getSafeHandLimit(next, idx),
      }))
      .filter((x) => x.total > x.limit)
      .map((x) => x.idx);
    next.robberMode = next.map.hasPirate ? 'either' : 'robber';
    // Rolling a 7 allows stealing from ONE opponent only (Bishop still sets stealAllAffected = true)
    next.stealAllAffected = false;
    next.stealMode = 'robber';
    // In C&K, robber cannot be moved or steal until after the first barbarian attack (p.5)
    const canMoveRobber = !next.citiesAndKnights || next.barbariansHaveAttacked;
    next.postInterruptPhase = 'main';
    if (next.discardPending.length > 0) {
      next.phase = 'discard';
      addLog(next, 'Seven rolled! Players above their hand limit must discard half.');
    } else if (canMoveRobber) {
      next.phase = 'move_robber';
    } else {
      next.stealAllAffected = false;
      addLog(next, 'Seven rolled — robber sleeps until the first barbarian attack!');
      next.phase = next.barbarianTiePending.length > 0 ? 'barbarian_tie_pick' : 'main';
    }
    return next;
  }

  const topo = getTopology(next);
  const goldQueue = new Map<number, number>();
  const producedForPlayer = new Set<number>();

  for (const [hk, h] of Object.entries(next.hexes)) {
    if (h.number !== sum || hk === next.robberHexKey || h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert') continue;
    const nodeIds = topo.hexNodeIdsByKey[hk] ?? [];
    for (const nid of nodeIds) {
      const b = next.buildings[nid];
      if (!b) continue;
      producedForPlayer.add(b.playerIndex);
      if (h.terrain === 'gold') {
        const amt = b.kind === 'city' ? 2 : 1;
        goldQueue.set(b.playerIndex, (goldQueue.get(b.playerIndex) ?? 0) + amt);
      } else if (next.citiesAndKnights && b.kind === 'city') {
        // C&K City Production (rulebook p.5 & p.20)
        const res = TERRAIN_TO_RESOURCE[h.terrain];
        const comm = TERRAIN_TO_COMMODITY[h.terrain];
        if (comm && res) {
          next.players[b.playerIndex].resources[res] += 1;
          next.players[b.playerIndex].commodities[comm] += 1;
        } else if (res) {
          next.players[b.playerIndex].resources[res] += 2;
        }
      } else {
        const amt = b.kind === 'city' ? 2 : 1;
        const res = TERRAIN_TO_RESOURCE[h.terrain];
        if (res) next.players[b.playerIndex].resources[res] += amt;
      }
    }
  }

  // C&K Science lvl 3 (Aqueduct): 0 production on non-7 roll => +1 free resource!
  if (next.citiesAndKnights) {
    for (let i = 0; i < next.players.length; i++) {
      if (next.players[i].cityImprovements.science >= 3 && !producedForPlayer.has(i)) {
        next.aqueductPending.push(i);
      }
    }
  }

  if (goldQueue.size > 0) {
    next.goldPending = Array.from(goldQueue.entries()).map(([playerIndex, count]) => ({ playerIndex, count }));
    next.postInterruptPhase = next.aqueductPending.length > 0 ? 'aqueduct_pick' : next.barbarianTiePending.length > 0 ? 'barbarian_tie_pick' : 'main';
    next.phase = 'gold_pick';
  } else if (next.aqueductPending.length > 0) {
    next.phase = 'aqueduct_pick';
  } else if (next.barbarianTiePending.length > 0) {
    next.phase = 'barbarian_tie_pick';
  } else {
    next.phase = 'main';
  }
  return next;
}

export function discardHalfForPlayer(
  state: CatanGameState,
  playerIndex: number,
  chosen: Partial<Record<CatanCard, number>>,
): CatanGameState {
  if (state.phase !== 'discard') return state;
  const next = cloneState(state);
  const p = next.players[playerIndex];
  const total = next.citiesAndKnights ? totalAllCards(p) : totalResources(p.resources);
  const need = Math.floor(total / 2);
  const poolList: CatanCard[] = next.citiesAndKnights ? ALL_CARD_LIST : RESOURCE_LIST;
  let removed = 0;
  for (const r of poolList) {
    const have = getCardCount(p, r);
    const take = Math.min(have, Math.max(0, chosen[r] ?? 0), need - removed);
    addCard(p, r, -take);
    removed += take;
  }
  while (removed < need) {
    const avail = poolList.filter((r) => getCardCount(p, r) > 0);
    if (avail.length === 0) break;
    const pick = avail[Math.floor(Math.random() * avail.length)];
    addCard(p, pick, -1);
    removed += 1;
  }
  next.discardPending = next.discardPending.filter((i) => i !== playerIndex);
  addLog(next, `${p.name} discarded ${removed} card(s).`);
  if (next.discardPending.length === 0) {
    const canMoveRobber = !next.citiesAndKnights || next.barbariansHaveAttacked;
    next.phase = canMoveRobber
      ? 'move_robber'
      : next.barbarianTiePending.length > 0
        ? 'barbarian_tie_pick'
        : 'main';
  }
  return next;
}

export function pickGoldResources(
  state: CatanGameState,
  playerIndex: number,
  resource: CatanResource,
): CatanGameState {
  if (state.phase !== 'gold_pick') return state;
  const next = cloneState(state);
  const entry = next.goldPending.find((g) => g.playerIndex === playerIndex);
  if (!entry) return state;
  next.players[playerIndex].resources[resource] += 1;
  entry.count -= 1;
  if (entry.count <= 0) {
    next.goldPending = next.goldPending.filter((g) => g.playerIndex !== playerIndex);
  }
  if (next.goldPending.length === 0) {
    next.phase = next.aqueductPending.length > 0 ? 'aqueduct_pick' : next.barbarianTiePending.length > 0 ? 'barbarian_tie_pick' : 'main';
  }
  return next;
}

const DEV_CARD_LABELS: Record<CatanDevCardKind, string> = {
  knight: 'Knight',
  roadBuilding: 'Road Building',
  yearOfPlenty: 'Year of Plenty',
  monopoly: 'Monopoly',
  victoryPoint: 'Victory Point',
};

/**
 * Enumerate cards a player can lose:
 * - 'robber' (default): ONLY resource & commodity cards (robber / pirate / 7 / bishop).
 * - 'spy': ONLY unrevealed progress cards & unplayed development cards (Spy card only).
 */
export function getStealableCards(
  p: CatanPlayerState,
  mode: 'robber' | 'spy' = 'robber',
): CatanStealableCard[] {
  const out: CatanStealableCard[] = [];
  if (mode === 'robber') {
    for (const r of RESOURCE_LIST) {
      for (let i = 0; i < (p.resources[r] ?? 0); i++) {
        out.push({ kind: 'resource', resource: r, key: `res-${r}-${i}`, label: RESOURCE_META[r].label });
      }
    }
    for (const c of COMMODITY_LIST) {
      for (let i = 0; i < (p.commodities?.[c] ?? 0); i++) {
        out.push({ kind: 'resource', resource: c, key: `com-${c}-${i}`, label: RESOURCE_META[c].label });
      }
    }
    return out;
  }

  for (const dc of p.devCards ?? []) {
    if (!dc.played) {
      out.push({
        kind: 'dev',
        cardId: dc.id,
        devKind: dc.kind,
        key: `dev-${dc.id}`,
        label: DEV_CARD_LABELS[dc.kind],
      });
    }
  }
  for (const pc of p.progressCards ?? []) {
    if (!pc.revealed) {
      out.push({
        kind: 'progress',
        cardId: pc.id,
        progressKind: pc.kind,
        track: pc.track,
        key: `prog-${pc.id}`,
        label: PROGRESS_CARD_META[pc.kind].label,
      });
    }
  }
  return out;
}

export function clearLastStealEvent(state: CatanGameState): CatanGameState {
  if (!state.lastStealEvent) return state;
  return { ...state, lastStealEvent: null };
}

export function clearLastDevCardEvent(state: CatanGameState): CatanGameState {
  if (!state.lastDevCardEvent) return state;
  return { ...state, lastDevCardEvent: null };
}

export function moveRobberOrPirate(state: CatanGameState, targetHexKey: string): CatanGameState {
  if (state.phase !== 'move_robber') return state;
  const h = state.hexes[targetHexKey];
  if (!h || h.terrain === 'fog') return state;
  const isSea = h.terrain === 'sea';
  if (isSea && !state.map.hasPirate) return state;
  if (!isSea && targetHexKey === state.robberHexKey) return state;
  if (isSea && targetHexKey === state.pirateHexKey) return state;

  const next = cloneState(state);
  const topo = getTopology(next);
  const cur = next.currentPlayerIndex;

  if (isSea) {
    next.pirateHexKey = targetHexKey;
    addLog(next, `${next.players[cur].name} moved the Pirate.`);
    const eIds = topo.hexEdgeIdsByKey[targetHexKey] ?? [];
    const victims = new Set<number>();
    for (const eid of eIds) {
      const piece = next.edgePieces[eid];
      if (
        piece &&
        piece.kind === 'ship' &&
        piece.playerIndex !== cur &&
        getStealableCards(next.players[piece.playerIndex], 'robber').length > 0
      ) {
        victims.add(piece.playerIndex);
      }
    }
    next.stealCandidates = Array.from(victims);
  } else {
    next.robberHexKey = targetHexKey;
    addLog(next, `${next.players[cur].name} moved the Robber.`);
    const nIds = topo.hexNodeIdsByKey[targetHexKey] ?? [];
    const victims = new Set<number>();
    for (const nid of nIds) {
      const b = next.buildings[nid];
      if (b && b.playerIndex !== cur && getStealableCards(next.players[b.playerIndex], 'robber').length > 0) {
        victims.add(b.playerIndex);
      }
    }
    next.stealCandidates = Array.from(victims);
  }

  next.stealMode = 'robber';

  // Bishop progress card: allow picking 1 resource/commodity card from EACH affected opponent
  if (next.pendingBishop) {
    next.pendingBishop = false;
    next.stealAllAffected = true;
  }

  if (next.stealCandidates.length === 0) {
    next.stealAllAffected = false;
    next.phase = next.postInterruptPhase;
    return next;
  }

  const thiefIsAi = Boolean(next.players[cur]?.isAi);
  if (next.stealCandidates.length === 1 && thiefIsAi) {
    return stealFromPlayer(next, next.stealCandidates[0], true);
  }
  next.phase = 'steal';
  return next;
}

export function stealFromPlayer(
  state: CatanGameState,
  victimIdx: number,
  bypassPhase = false,
  targetCard?: CatanStealableCard,
): CatanGameState {
  if (!bypassPhase && state.phase !== 'steal') return state;
  const next = cloneState(state);
  const mode: 'robber' | 'spy' = next.stealMode ?? 'robber';
  const thiefIdx = next.currentPlayerIndex;
  const thief = next.players[thiefIdx];
  const victim = next.players[victimIdx];
  if (!victim || !thief) {
    next.stealCandidates = [];
    next.stealAllAffected = false;
    next.stealMode = 'robber';
    next.phase = next.postInterruptPhase;
    return next;
  }

  const available = getStealableCards(victim, mode);
  let chosen: CatanStealableCard | null = null;
  if (targetCard) {
    chosen =
      available.find((c) => {
        if (targetCard.kind === 'resource' && c.kind === 'resource') return c.resource === targetCard.resource;
        if (targetCard.kind === 'dev' && c.kind === 'dev') return c.cardId === targetCard.cardId;
        if (targetCard.kind === 'progress' && c.kind === 'progress') return c.cardId === targetCard.cardId;
        return false;
      }) ?? null;
  }
  if (!chosen && available.length > 0) {
    chosen = available[Math.floor(Math.random() * available.length)];
  }

  if (chosen) {
    if (chosen.kind === 'resource') {
      addCard(victim, chosen.resource, -1);
      addCard(thief, chosen.resource, 1);
    } else if (chosen.kind === 'dev') {
      const idx = victim.devCards.findIndex((c) => c.id === chosen!.cardId && !c.played);
      if (idx >= 0) {
        const [removed] = victim.devCards.splice(idx, 1);
        thief.devCards.push({ ...removed, boughtTurn: next.turnNumber });
      }
    } else if (chosen.kind === 'progress') {
      const idx = victim.progressCards.findIndex((c) => c.id === chosen!.cardId && !c.revealed);
      if (idx >= 0) {
        const [removed] = victim.progressCards.splice(idx, 1);
        thief.progressCards.push({ ...removed });
      }
    }
    const eventId = next.nextStealEventId ?? 1;
    next.nextStealEventId = eventId + 1;
    next.lastStealEvent = {
      id: eventId,
      thiefIndex: thiefIdx,
      victimIndex: victimIdx,
      card: chosen,
    } satisfies CatanStealEvent;
    addLog(
      next,
      mode === 'spy'
        ? `${thief.name} (Spy) stole ${chosen.label} from ${victim.name}.`
        : `${thief.name} stole ${chosen.label} from ${victim.name}.`,
    );
  }

  if (next.stealAllAffected && mode === 'robber') {
    const remaining = next.stealCandidates.filter(
      (idx) => idx !== victimIdx && getStealableCards(next.players[idx], 'robber').length > 0,
    );
    next.stealCandidates = remaining;
    if (remaining.length > 0) {
      next.phase = 'steal';
      return next;
    }
  }

  next.stealCandidates = [];
  next.stealAllAffected = false;
  next.stealMode = 'robber';
  next.phase = next.postInterruptPhase;
  return next;
}

export function maritimeTrade(
  state: CatanGameState,
  give: CatanCard,
  receive: CatanCard,
): CatanGameState {
  if (state.phase !== 'main' || give === receive) return state;
  if (!state.citiesAndKnights && (isCommodity(give) || isCommodity(receive))) return state;
  const topo = getTopology(state);
  const baseRates = getPlayerTradeRates(state, topo, state.currentPlayerIndex);
  const allRates = getAllCardRates(state, baseRates, state.currentPlayerIndex, topo);
  const rate = allRates[give];
  const p = state.players[state.currentPlayerIndex];
  if (getCardCount(p, give) < rate) return state;
  const next = cloneState(state);
  addCard(next.players[next.currentPlayerIndex], give, -rate);
  addCard(next.players[next.currentPlayerIndex], receive, 1);
  addLog(next, `${p.name} traded ${rate} ${give} for 1 ${receive}.`);
  return next;
}

export function proposeDomesticTrade(
  state: CatanGameState,
  offer: Omit<CatanTradeOffer, 'fromPlayerIndex'>,
): CatanGameState {
  if (state.phase !== 'main' || state.tradeProposedThisTurn) return state;
  const from = state.currentPlayerIndex;
  const p = state.players[from];
  const cardList: CatanCard[] = state.citiesAndKnights ? ALL_CARD_LIST : RESOURCE_LIST;

  const giveEntries = cardList
    .map((c) => [c, offer.give[c] ?? 0] as const)
    .filter(([, n]) => n > 0);
  const wantEntries = cardList
    .map((c) => [c, offer.want[c] ?? 0] as const)
    .filter(([, n]) => n > 0);

  if (giveEntries.length === 0 || wantEntries.length === 0) return state;
  // Requirement: proposer must hold every card offered
  if (!canAffordCards(p, offer.give)) return state;

  const topo = getTopology(state);
  const baseRates = getPlayerTradeRates(state, topo, from);
  const allRates = getAllCardRates(state, baseRates, from, topo);

  // If the bank/harbor already meets this exact trade condition, fulfill it directly via bank/harbor!
  if (giveEntries.length === 1 && wantEntries.length === 1) {
    const [giveCard, giveAmt] = giveEntries[0];
    const [wantCard, wantAmt] = wantEntries[0];
    const rate = allRates[giveCard];
    if (giveCard !== wantCard && wantAmt === 1 && giveAmt === rate) {
      const next = cloneState(state);
      addCard(next.players[from], giveCard, -rate);
      addCard(next.players[from], wantCard, 1);
      next.pendingTrade = {
        fromPlayerIndex: from,
        give: { [giveCard]: rate },
        want: { [wantCard]: 1 },
        status: 'bank',
        acceptedPlayers: [],
      };
      addLog(next, `${p.name} traded ${rate} ${giveCard} for 1 ${wantCard} with the Bank/Harbor.`);
      return next;
    }
  }

  // Otherwise, each user may propose ONE player-to-player trade per turn
  const next = cloneState(state);
  next.tradeProposedThisTurn = true;
  const giveTotal = giveEntries.reduce((s, [, n]) => s + n, 0);
  const wantTotal = wantEntries.reduce((s, [, n]) => s + n, 0);

  const acceptedPlayers: number[] = [];
  for (let i = 0; i < next.players.length; i++) {
    if (i === from || !next.players[i].isAi) continue;
    const bot = next.players[i];
    // Requirement: accepting player must actually hold every requested item
    if (!canAffordCards(bot, offer.want)) continue;
    const givesNeeded = giveEntries.some(([c]) => getCardCount(bot, c) === 0);
    if (giveTotal > wantTotal || (giveTotal === wantTotal && givesNeeded)) {
      acceptedPlayers.push(i);
    }
  }

  if (acceptedPlayers.length > 0) {
    next.pendingTrade = {
      fromPlayerIndex: from,
      give: { ...offer.give },
      want: { ...offer.want },
      acceptedPlayers,
      status: 'pending',
    };
    const names = acceptedPlayers.map((i) => next.players[i].name).join(', ');
    addLog(next, `${p.name} proposed a trade. Accepted by: ${names}!`);
  } else {
    next.pendingTrade = {
      fromPlayerIndex: from,
      give: { ...offer.give },
      want: { ...offer.want },
      acceptedPlayers: [],
      status: 'rejected',
    };
    addLog(next, `No opponents had the cards or accepted ${p.name}'s trade offer.`);
  }
  return next;
}

export function acceptPendingTrade(state: CatanGameState, acceptorIndex: number): CatanGameState {
  const offer = state.pendingTrade;
  if (!offer || offer.status !== 'pending') return state;
  if (!offer.acceptedPlayers?.includes(acceptorIndex)) return state;
  const from = offer.fromPlayerIndex;
  const proposer = state.players[from];
  const acceptor = state.players[acceptorIndex];
  if (!canAffordCards(proposer, offer.give) || !canAffordCards(acceptor, offer.want)) return state;

  const next = cloneState(state);
  const np = next.players[from];
  const na = next.players[acceptorIndex];
  for (const c of ALL_CARD_LIST) {
    const g = offer.give[c] ?? 0;
    const w = offer.want[c] ?? 0;
    if (g > 0) {
      addCard(np, c, -g);
      addCard(na, c, g);
    }
    if (w > 0) {
      addCard(na, c, -w);
      addCard(np, c, w);
    }
  }
  next.pendingTrade = { ...offer, acceptedBy: acceptorIndex, status: 'accepted' };
  addLog(next, `${np.name} completed trade with ${na.name}!`);
  return next;
}

export function declinePendingTrade(state: CatanGameState): CatanGameState {
  if (!state.pendingTrade) return state;
  const next = cloneState(state);
  next.pendingTrade = null;
  return next;
}

export function playDevCard(
  state: CatanGameState,
  cardId: number,
  options?: { monopolyResource?: CatanResource; plentyResources?: [CatanResource, CatanResource] },
): CatanGameState {
  if ((state.phase !== 'main' && state.phase !== 'roll') || state.devCardPlayedThisTurn) return state;
  const next = cloneState(state);
  const pIdx = next.currentPlayerIndex;
  const p = next.players[pIdx];
  const card = p.devCards.find((c) => c.id === cardId && !c.played && c.boughtTurn < next.turnNumber);
  if (!card || card.kind === 'victoryPoint') return state;

  card.played = true;
  next.devCardPlayedThisTurn = true;

  const emitDevEvent = (cardName: string, detail: string) => {
    const id = next.nextDevCardEventId ?? 1;
    next.nextDevCardEventId = id + 1;
    next.lastDevCardEvent = {
      id,
      playerIndex: pIdx,
      playerName: p.name,
      cardName,
      detail,
    };
  };

  if (card.kind === 'knight') {
    p.knightsPlayed += 1;
    addLog(next, `${p.name} played a Knight!`);
    if (p.knightsPlayed >= 3 && p.knightsPlayed > next.largestArmyCount) {
      next.largestArmyCount = p.knightsPlayed;
      next.largestArmyOwner = pIdx;
      addLog(next, `${p.name} claims Largest Army (${p.knightsPlayed})!`);
    }
    emitDevEvent('Ridder (Knight)', `${p.name} verplaatst de struikrover.`);
    next.postInterruptPhase = next.phase;
    next.robberMode = next.map.hasPirate ? 'either' : 'robber';
    next.stealAllAffected = false;
    next.stealMode = 'robber';
    next.phase = 'move_robber';
    checkVictory(next);
  } else if (card.kind === 'roadBuilding') {
    addLog(next, `${p.name} played Road Building (2 free roads/ships)!`);
    emitDevEvent('Stratenbouw (Road Building)', `${p.name} bouwt 2 gratis wegen of schepen.`);
    next.phase = 'road_building_1';
  } else if (card.kind === 'yearOfPlenty') {
    const [r1, r2] = options?.plentyResources ?? ['brick', 'lumber'];
    p.resources[r1] += 1;
    p.resources[r2] += 1;
    addLog(next, `${p.name} played Year of Plenty (+1 ${r1}, +1 ${r2}).`);
    emitDevEvent('Uitvinding (Year of Plenty)', `${p.name} nam +1 ${r1} en +1 ${r2} uit de bank.`);
  } else if (card.kind === 'monopoly') {
    const target = options?.monopolyResource ?? 'ore';
    let gained = 0;
    for (let i = 0; i < next.players.length; i++) {
      if (i === pIdx) continue;
      gained += next.players[i].resources[target];
      next.players[i].resources[target] = 0;
    }
    p.resources[target] += gained;
    addLog(next, `${p.name} played Monopoly on ${target} (took ${gained})!`);
    emitDevEvent('Monopolie (Monopoly)', `${p.name} stal alle ${target} (${gained} kaarten)!`);
  }
  return next;
}

export function endTurn(state: CatanGameState): CatanGameState {
  if (state.phase !== 'main') return state;
  const next = cloneState(state);
  const curP = next.players[next.currentPlayerIndex];
  curP.merchantFleetCard = null;
  curP.craneDiscountActive = false;
  curP.medicineActive = false;
  next.smithPromotionsLeft = 0;
  next.alchemistDice = null;
  next.movingKnightNodeId = null;
  next.inventorFirstHexKey = null;
  next.currentPlayerIndex = (next.currentPlayerIndex + 1) % next.players.length;
  if (next.currentPlayerIndex === 0) next.turnNumber += 1;
  next.phase = 'roll';
  next.devCardPlayedThisTurn = false;
  next.shipMovedThisTurn = false;
  next.tradeProposedThisTurn = false;
  next.pendingTrade = null;
  addLog(next, `${next.players[next.currentPlayerIndex].name}'s turn.`);
  return next;
}

/** Score a node intersection for AI placement using pip odds + diversity + harbor */
function scoreNodeForAi(state: CatanGameState, topo: BoardTopology, nodeId: string): number {
  const node = topo.nodes[nodeId];
  let score = 0;
  const seenRes = new Set<string>();
  for (const hk of node.hexKeys) {
    const h = state.hexes[hk];
    if (!h || h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert') continue;
    const pips = h.number ? (NUMBER_PIPS[h.number] ?? 0) : 0;
    score += pips * (h.terrain === 'gold' ? 1.5 : 1);
    seenRes.add(h.terrain);
    if ((state.map.foreignIslandBonus ?? 0) > 0 && (h.islandId ?? 0) > 0) score += 2.5;
  }
  score += seenRes.size * 1.4;
  if (node.harbor) score += node.harbor === 'generic' ? 1.2 : 1.6;
  return score;
}

/** Perform one step for the currently active AI player */
export function runCatanAiStep(state: CatanGameState): CatanGameState {
  if (state.phase === 'game_over') return state;
  const topo = getTopology(state);

  if (state.phase === 'discard') {
    const botIdx = state.discardPending.find((i) => state.players[i].isAi);
    if (botIdx !== undefined) return discardHalfForPlayer(state, botIdx, {});
    return state;
  }
  if (state.phase === 'gold_pick') {
    const g = state.goldPending.find((x) => state.players[x.playerIndex].isAi);
    if (g) {
      const bot = state.players[g.playerIndex];
      const rarest = [...RESOURCE_LIST].sort((a, b) => bot.resources[a] - bot.resources[b])[0];
      return pickGoldResources(state, g.playerIndex, rarest);
    }
    return state;
  }

  const pIdx = state.currentPlayerIndex;
  const p = state.players[pIdx];
  if (!p.isAi) return state;

  if (state.phase === 'setup1_settlement' || state.phase === 'setup2_settlement') {
    const nodes = getValidSettlementNodes(state, topo, pIdx, true);
    if (nodes.length === 0) return state;
    const best = nodes.sort((a, b) => scoreNodeForAi(state, topo, b) - scoreNodeForAi(state, topo, a))[0];
    return placeSettlement(state, best);
  }

  if (state.phase === 'setup1_road' || state.phase === 'setup2_road') {
    const roadEdges = getValidEdgePlacements(state, topo, pIdx, 'road', state.lastSetupNodeId);
    const shipEdges = getValidEdgePlacements(state, topo, pIdx, 'ship', state.lastSetupNodeId);
    if (roadEdges.length > 0) return placeEdgePiece(state, roadEdges[0], 'road');
    if (shipEdges.length > 0) return placeEdgePiece(state, shipEdges[0], 'ship');
    return state;
  }

  if (state.phase === 'roll') {
    // Optionally play Knight before rolling if robber is blocking own hex
    const playableKnight = p.devCards.find((c) => c.kind === 'knight' && !c.played && c.boughtTurn < state.turnNumber);
    if (playableKnight && !state.devCardPlayedThisTurn && state.robberHexKey && Math.random() < 0.35) {
      const ownOnRobber = (topo.hexNodeIdsByKey[state.robberHexKey] ?? []).some((nid) => state.buildings[nid]?.playerIndex === pIdx);
      if (ownOnRobber) return playDevCard(state, playableKnight.id);
    }
    return rollDiceAndProduce(state);
  }

  if (state.phase === 'move_robber') {
    const hexCandidates = Object.entries(state.hexes)
      .filter(([hk, h]) => h.terrain !== 'sea' && h.terrain !== 'fog' && h.terrain !== 'desert' && hk !== state.robberHexKey)
      .map(([hk, h]) => {
        const nIds = topo.hexNodeIdsByKey[hk] ?? [];
        const own = nIds.filter((nid) => state.buildings[nid]?.playerIndex === pIdx).length;
        const opp = nIds.filter((nid) => state.buildings[nid] && state.buildings[nid].playerIndex !== pIdx).length;
        const pips = h.number ? (NUMBER_PIPS[h.number] ?? 0) : 0;
        return { hk, score: opp * 3 + pips - own * 6 };
      })
      .sort((a, b) => b.score - a.score);
    return moveRobberOrPirate(state, hexCandidates[0]?.hk ?? Object.keys(state.hexes)[0]);
  }

  if (state.phase === 'steal') {
    return stealFromPlayer(state, state.stealCandidates[0]);
  }

  if (state.phase === 'road_building_1' || state.phase === 'road_building_2') {
    const roads = getValidEdgePlacements(state, topo, pIdx, 'road');
    const ships = getValidEdgePlacements(state, topo, pIdx, 'ship');
    if (roads.length > 0) return placeEdgePiece(state, roads[0], 'road');
    if (ships.length > 0) return placeEdgePiece(state, ships[0], 'ship');
    const next = cloneState(state);
    next.phase = 'main';
    return next;
  }

  // Handle C&K AI interrupts gracefully
  if (state.phase === 'aqueduct_pick') {
    const aiIdx = state.aqueductPending.find((i) => state.players[i].isAi);
    if (aiIdx !== undefined) {
      const bot = state.players[aiIdx];
      const rarest = [...RESOURCE_LIST].sort((a, b) => bot.resources[a] - bot.resources[b])[0];
      return pickAqueductResource(state, aiIdx, rarest);
    }
    return state;
  }
  if (state.phase === 'barbarian_tie_pick') {
    const aiIdx = state.barbarianTiePending.find((i) => state.players[i].isAi);
    if (aiIdx !== undefined) {
      const tr = TRACK_LIST.find((t) => state.progressDecks[t].length > 0) ?? 'trade';
      return pickBarbarianTieTrack(state, aiIdx, tr);
    }
    return state;
  }
  if (state.phase === 'place_merchant') {
    const hexes = getValidMerchantHexes(state, topo, pIdx);
    if (hexes.length > 0) return placeMerchant(state, hexes[0]);
    const next = cloneState(state);
    next.phase = 'main';
    return next;
  }
  if (state.phase === 'place_knight') {
    const nodes = getValidKnightPlacementNodes(state, topo, pIdx);
    if (nodes.length > 0) return placeKnight(state, nodes[0]);
    const next = cloneState(state);
    next.phase = 'main';
    return next;
  }
  if (state.phase === 'place_city_wall') {
    const nodes = getValidCityWallNodes(state, pIdx);
    if (nodes.length > 0) return placeCityWall(state, nodes[0]);
    const next = cloneState(state);
    next.phase = 'main';
    return next;
  }

  if (state.phase === 'main') {
    // 0. C&K AI: buy city improvements, hire/activate/promote knights, build city walls
    if (state.citiesAndKnights) {
      // City improvement if affordable
      for (const tr of TRACK_LIST) {
        if (canBuyCityImprovement(state, pIdx, tr).ok) {
          return buyCityImprovement(state, tr);
        }
      }
      // Hire knight if barbarians getting close and we lack active knights
      const knightStr = getActiveKnightStrength(state, pIdx);
      if (
        p.knightsRemaining[1] > 0 &&
        canAfford(p.resources, BUILD_COSTS.knight) &&
        (state.barbarianPos >= 3 || knightStr < 1)
      ) {
        const kNodes = getValidKnightPlacementNodes(state, topo, pIdx);
        if (kNodes.length > 0) return placeKnight(state, kNodes[0]);
      }
      // Activate an inactive knight when barbarians are approaching
      if (canAfford(p.resources, BUILD_COSTS.knightActivate) && (state.barbarianPos >= 4 || getActiveKnightStrength(state) < countAllCitiesAndMetropolises(state))) {
        const inactive = Object.entries(state.knights).find(
          ([, k]) => k.playerIndex === pIdx && !k.active,
        );
        if (inactive) return activateKnight(state, inactive[0]);
      }
      // Play non-interactive helpful progress cards
      const simpleCard = p.progressCards.find(
        (c) =>
          !c.revealed &&
          (c.kind === 'irrigation' ||
            c.kind === 'mining' ||
            c.kind === 'warlord' ||
            c.kind === 'crane' ||
            c.kind === 'saboteur' ||
            c.kind === 'wedding'),
      );
      if (simpleCard) {
        return playProgressCard(state, simpleCard.id);
      }
      // Build a city wall if holding > 7 cards and owning a wall-less city
      if (totalAllCards(p) >= 6 && canAfford(p.resources, BUILD_COSTS.cityWall)) {
        const wallNodes = getValidCityWallNodes(state, pIdx);
        if (wallNodes.length > 0) return placeCityWall(state, wallNodes[0]);
      }
    }

    // 1. Upgrade city
    const cityCost = p.medicineActive ? BUILD_COSTS.medicineCity : BUILD_COSTS.city;
    if (p.citiesRemaining > 0 && canAfford(p.resources, cityCost)) {
      const cNodes = getValidCityNodes(state, pIdx);
      if (cNodes.length > 0) {
        const best = cNodes.sort((a, b) => scoreNodeForAi(state, topo, b) - scoreNodeForAi(state, topo, a))[0];
        return upgradeToCity(state, best);
      }
    }
    // 2. Build settlement
    if (p.settlementsRemaining > 0 && canAfford(p.resources, BUILD_COSTS.settlement)) {
      const sNodes = getValidSettlementNodes(state, topo, pIdx, false);
      if (sNodes.length > 0) {
        const best = sNodes.sort((a, b) => scoreNodeForAi(state, topo, b) - scoreNodeForAi(state, topo, a))[0];
        return placeSettlement(state, best);
      }
    }
    // 3. Build road or ship
    if (p.roadsRemaining > 0 && canAfford(p.resources, BUILD_COSTS.road)) {
      const roads = getValidEdgePlacements(state, topo, pIdx, 'road');
      if (roads.length > 0) return placeEdgePiece(state, roads[Math.floor(Math.random() * roads.length)], 'road');
    }
    if (state.map.hasShips && p.shipsRemaining > 0 && canAfford(p.resources, BUILD_COSTS.ship)) {
      const ships = getValidEdgePlacements(state, topo, pIdx, 'ship');
      if (ships.length > 0) return placeEdgePiece(state, ships[0], 'ship');
    }
    // 4. Buy dev card (Base / Sea Expeditions only)
    if (!state.citiesAndKnights && state.devDeck.length > 0 && canAfford(p.resources, BUILD_COSTS.devCard)) {
      return buyDevCard(state);
    }
    // 5. Maritime trade excess resource if it helps reach a build
    const baseRates = getPlayerTradeRates(state, topo, pIdx);
    const allRates = getAllCardRates(state, baseRates, pIdx, topo);
    const pool: CatanCard[] = state.citiesAndKnights ? ALL_CARD_LIST : RESOURCE_LIST;
    const excess = pool.find((r) => getCardCount(p, r) >= allRates[r] + 1);
    const deficit = RESOURCE_LIST.find((r) => p.resources[r] === 0);
    if (excess && deficit) {
      return maritimeTrade(state, excess, deficit);
    }
    return endTurn(state);
  }

  return state;
}

// ---------------------------------------------------------------------------
// Cities & Knights (Steden en Ridders) Action Exports
// ---------------------------------------------------------------------------

export function buyCityImprovement(state: CatanGameState, track: CatanTrack): CatanGameState {
  const pIdx = state.currentPlayerIndex;
  const check = canBuyCityImprovement(state, pIdx, track);
  if (!check.ok) return state;
  const next = cloneState(state);
  const p = next.players[pIdx];
  const info = getCityImprovementCost(next, pIdx, track);
  if (!info) return state;

  p.commodities[info.commodity] = Math.max(0, p.commodities[info.commodity] - info.amount);
  p.craneDiscountActive = false;
  p.cityImprovements[track] = info.nextLevel;
  const buildingName = TRACK_META[track].levels[info.nextLevel];
  addLog(next, `${p.name} upgraded ${TRACK_META[track].label} to Level ${info.nextLevel} (${buildingName})!`);

  // Assign or steal Metropolis on level 4 / 5
  const existing = next.metropolisOwner[track];
  if (info.nextLevel === 4 && !existing) {
    const openCities = getPlayerNonMetropolisCityNodes(next, pIdx);
    if (openCities.length > 0) {
      const nodeId = openCities[0];
      next.buildings[nodeId].metropolis = track;
      next.metropolisOwner[track] = { playerIndex: pIdx, nodeId };
      addLog(next, `${p.name} founded the ${TRACK_META[track].label} Metropolis (+2 VP)!`);
    }
  } else if (info.nextLevel === 5 && existing && existing.playerIndex !== pIdx) {
    const prevOwner = next.players[existing.playerIndex];
    if (prevOwner.cityImprovements[track] < 5) {
      const openCities = getPlayerNonMetropolisCityNodes(next, pIdx);
      if (openCities.length > 0) {
        if (next.buildings[existing.nodeId]) next.buildings[existing.nodeId].metropolis = null;
        const nodeId = openCities[0];
        next.buildings[nodeId].metropolis = track;
        next.metropolisOwner[track] = { playerIndex: pIdx, nodeId };
        addLog(next, `${p.name} stole the ${TRACK_META[track].label} Metropolis from ${prevOwner.name}!`);
      }
    }
  }

  checkVictory(next);
  return next;
}

export function placeCityWall(state: CatanGameState, nodeId: string, free = false): CatanGameState {
  if (!state.citiesAndKnights) return state;
  if (state.phase !== 'main' && state.phase !== 'place_city_wall') return state;
  const pIdx = state.currentPlayerIndex;
  const p = state.players[pIdx];
  const valid = getValidCityWallNodes(state, pIdx);
  if (!valid.includes(nodeId)) return state;
  const isFree = free || state.phase === 'place_city_wall';
  if (!isFree && !canAfford(p.resources, BUILD_COSTS.cityWall)) return state;

  const next = cloneState(state);
  const np = next.players[pIdx];
  if (!isFree) payCost(np.resources, BUILD_COSTS.cityWall);
  np.cityWallsRemaining -= 1;
  next.buildings[nodeId].hasWall = true;
  if (next.phase === 'place_city_wall') next.phase = 'main';
  addLog(next, `${np.name} built a City Wall (+2 safe hand limit).`);
  return next;
}

export function placeKnight(state: CatanGameState, nodeId: string, free = false): CatanGameState {
  if (!state.citiesAndKnights) return state;
  if (state.phase !== 'main' && state.phase !== 'place_knight') return state;
  const topo = getTopology(state);
  const pIdx = state.currentPlayerIndex;
  const valid = getValidKnightPlacementNodes(state, topo, pIdx);
  if (!valid.includes(nodeId)) return state;
  const isFree = free || state.phase === 'place_knight';
  const p = state.players[pIdx];
  if (!isFree && !canAfford(p.resources, BUILD_COSTS.knight)) return state;

  const next = cloneState(state);
  const np = next.players[pIdx];
  if (!isFree) payCost(np.resources, BUILD_COSTS.knight);
  np.knightsRemaining[1] -= 1;
  next.knights[nodeId] = {
    playerIndex: pIdx,
    strength: 1,
    active: false,
    builtTurn: next.turnNumber,
    activatedTurn: -1,
    promotedTurn: -1,
  };
  if (next.phase === 'place_knight') next.phase = 'main';
  updateLongestRoad(next, topo);
  addLog(next, `${np.name} hired a Basic Knight.`);
  return next;
}

export function activateKnight(state: CatanGameState, nodeId: string): CatanGameState {
  if (!state.citiesAndKnights || state.phase !== 'main') return state;
  const pIdx = state.currentPlayerIndex;
  const k = state.knights[nodeId];
  if (!k || k.playerIndex !== pIdx || k.active) return state;
  const p = state.players[pIdx];
  if (!canAfford(p.resources, BUILD_COSTS.knightActivate)) return state;
  const next = cloneState(state);
  payCost(next.players[pIdx].resources, BUILD_COSTS.knightActivate);
  next.knights[nodeId].active = true;
  next.knights[nodeId].activatedTurn = next.turnNumber;
  addLog(next, `${next.players[pIdx].name} activated a Knight (strength ${k.strength}).`);
  return next;
}

export function promoteKnight(state: CatanGameState, nodeId: string, free = false): CatanGameState {
  if (!state.citiesAndKnights || state.phase !== 'main') return state;
  const pIdx = state.currentPlayerIndex;
  const k = state.knights[nodeId];
  if (!k || k.playerIndex !== pIdx || k.strength >= 3) return state;
  if (k.promotedTurn === state.turnNumber) return state;
  const targetStr = (k.strength + 1) as 2 | 3;
  const p = state.players[pIdx];
  if (targetStr === 3 && p.cityImprovements.politics < 3) return state;
  if (p.knightsRemaining[targetStr] <= 0) return state;
  const useSmith = free || state.smithPromotionsLeft > 0;
  if (!useSmith && !canAfford(p.resources, BUILD_COSTS.knightPromote)) return state;

  const next = cloneState(state);
  const np = next.players[pIdx];
  if (!useSmith) payCost(np.resources, BUILD_COSTS.knightPromote);
  else if (!free) next.smithPromotionsLeft = Math.max(0, next.smithPromotionsLeft - 1);
  np.knightsRemaining[k.strength] += 1;
  np.knightsRemaining[targetStr] -= 1;
  next.knights[nodeId].strength = targetStr;
  next.knights[nodeId].promotedTurn = next.turnNumber;
  addLog(next, `${np.name} promoted a Knight to ${targetStr === 3 ? 'Mighty' : 'Strong'}!`);
  return next;
}

export function startMoveKnight(state: CatanGameState, nodeId: string): CatanGameState {
  if (!state.citiesAndKnights || state.phase !== 'main') return state;
  const k = state.knights[nodeId];
  if (!k || k.playerIndex !== state.currentPlayerIndex || !k.active || k.activatedTurn === state.turnNumber) return state;
  const topo = getTopology(state);
  if (getValidKnightMoveTargets(state, topo, nodeId).length === 0) return state;
  const next = cloneState(state);
  next.movingKnightNodeId = nodeId;
  next.phase = 'move_knight_place';
  return next;
}

export function cancelKnightMove(state: CatanGameState): CatanGameState {
  if (
    state.phase !== 'move_knight_place' &&
    state.phase !== 'place_knight' &&
    state.phase !== 'place_city_wall'
  ) {
    return state;
  }
  const next = cloneState(state);
  next.movingKnightNodeId = null;
  next.phase = 'main';
  return next;
}

export function moveKnight(state: CatanGameState, toNodeId: string): CatanGameState {
  if (state.phase !== 'move_knight_place' || !state.movingKnightNodeId) return state;
  const topo = getTopology(state);
  const fromNodeId = state.movingKnightNodeId;
  if (!getValidKnightMoveTargets(state, topo, fromNodeId).includes(toNodeId)) return state;
  const next = cloneState(state);
  const moving = { ...next.knights[fromNodeId], active: false };
  delete next.knights[fromNodeId];

  const targetOcc = next.knights[toNodeId];
  if (targetOcc) {
    // Displace opponent's weaker knight
    const oppIdx = targetOcc.playerIndex;
    const dest = findDisplaceDestination(next, topo, toNodeId, oppIdx);
    if (dest) {
      next.knights[dest] = { ...targetOcc };
      addLog(next, `${next.players[moving.playerIndex].name} displaced ${next.players[oppIdx].name}'s knight!`);
    } else {
      next.players[oppIdx].knightsRemaining[targetOcc.strength] += 1;
      addLog(next, `${next.players[moving.playerIndex].name} removed ${next.players[oppIdx].name}'s trapped knight!`);
    }
  } else {
    addLog(next, `${next.players[moving.playerIndex].name} moved a Knight along their route.`);
  }

  next.knights[toNodeId] = moving;
  next.movingKnightNodeId = null;
  next.phase = 'main';
  updateLongestRoad(next, topo);
  return next;
}

export function knightChaseRobberOrPirate(state: CatanGameState, nodeId: string): CatanGameState {
  if (!state.citiesAndKnights || state.phase !== 'main') return state;
  const topo = getTopology(state);
  const k = state.knights[nodeId];
  if (!k || k.playerIndex !== state.currentPlayerIndex) return state;
  if (!canKnightChaseRobberOrPirate(state, topo, nodeId)) return state;
  const next = cloneState(state);
  next.knights[nodeId].active = false;
  next.postInterruptPhase = 'main';
  next.robberMode = next.map.hasPirate ? 'either' : 'robber';
  next.stealAllAffected = false;
  next.stealMode = 'robber';
  next.phase = 'move_robber';
  addLog(next, `${next.players[next.currentPlayerIndex].name}'s knight chases away the robber/pirate!`);
  return next;
}

export function placeMerchant(state: CatanGameState, hexKeyStr: string): CatanGameState {
  if (state.phase !== 'place_merchant') return state;
  const topo = getTopology(state);
  const pIdx = state.currentPlayerIndex;
  if (!getValidMerchantHexes(state, topo, pIdx).includes(hexKeyStr)) return state;
  const next = cloneState(state);
  next.merchantHexKey = hexKeyStr;
  next.merchantOwner = pIdx;
  next.phase = 'main';
  addLog(next, `${next.players[pIdx].name} placed the Merchant (+1 VP & 2:1 trade)!`);
  checkVictory(next);
  return next;
}

export function pickAqueductResource(
  state: CatanGameState,
  playerIndex: number,
  resource: CatanResource,
): CatanGameState {
  if (state.phase !== 'aqueduct_pick') return state;
  if (!state.aqueductPending.includes(playerIndex)) return state;
  const next = cloneState(state);
  next.players[playerIndex].resources[resource] += 1;
  next.aqueductPending = next.aqueductPending.filter((i) => i !== playerIndex);
  addLog(next, `${next.players[playerIndex].name} used Aqueduct (+1 ${resource}).`);
  if (next.aqueductPending.length === 0) {
    next.phase = next.barbarianTiePending.length > 0 ? 'barbarian_tie_pick' : 'main';
  }
  return next;
}

export function pickBarbarianTieTrack(
  state: CatanGameState,
  playerIndex: number,
  track: CatanTrack,
): CatanGameState {
  if (state.phase !== 'barbarian_tie_pick') return state;
  if (!state.barbarianTiePending.includes(playerIndex)) return state;
  const next = cloneState(state);
  drawProgressCard(next, playerIndex, track, addLog);
  next.barbarianTiePending = next.barbarianTiePending.filter((i) => i !== playerIndex);
  if (next.barbarianTiePending.length === 0) {
    next.phase = 'main';
  }
  return next;
}

export function swapInventorTokens(state: CatanGameState, targetHexKey: string): CatanGameState {
  const h = state.hexes[targetHexKey];
  if (!h || h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert' || h.number === null) return state;
  if (h.number === 2 || h.number === 6 || h.number === 8 || h.number === 12) return state;
  const next = cloneState(state);
  if (next.phase === 'inventor_pick_1') {
    next.inventorFirstHexKey = targetHexKey;
    next.phase = 'inventor_pick_2';
    return next;
  }
  if (next.phase === 'inventor_pick_2' && next.inventorFirstHexKey && next.inventorFirstHexKey !== targetHexKey) {
    const a = next.hexes[next.inventorFirstHexKey];
    const b = next.hexes[targetHexKey];
    const tmp = a.number;
    a.number = b.number;
    b.number = tmp;
    addLog(next, `Inventor swapped number tokens ${a.number} ↔ ${b.number}!`);
    next.inventorFirstHexKey = null;
    next.phase = 'main';
    return next;
  }
  return state;
}

export function diplomatRemoveEdge(state: CatanGameState, edgeId: string): CatanGameState {
  if (state.phase !== 'diplomat_pick') return state;
  const topo = getTopology(state);
  if (!getOpenEdgeIds(state, topo).includes(edgeId)) return state;
  const next = cloneState(state);
  const ep = next.edgePieces[edgeId];
  delete next.edgePieces[edgeId];
  if (ep.kind === 'road') next.players[ep.playerIndex].roadsRemaining += 1;
  else next.players[ep.playerIndex].shipsRemaining += 1;
  addLog(next, `Diplomat removed an open ${ep.kind}.`);
  updateLongestRoad(next, topo);
  if (ep.playerIndex === next.currentPlayerIndex) {
    next.phase = 'road_building_2'; // free replacement!
  } else {
    next.phase = 'main';
  }
  return next;
}

export function intrigueDisplaceKnight(state: CatanGameState, nodeId: string): CatanGameState {
  if (state.phase !== 'intrigue_pick') return state;
  const topo = getTopology(state);
  if (!getIntrigueTargetNodes(state, topo, state.currentPlayerIndex).includes(nodeId)) return state;
  const next = cloneState(state);
  const k = next.knights[nodeId];
  delete next.knights[nodeId];
  const dest = findDisplaceDestination(next, topo, nodeId, k.playerIndex);
  if (dest) next.knights[dest] = k;
  else next.players[k.playerIndex].knightsRemaining[k.strength] += 1;
  addLog(next, `Intrigue displaced ${next.players[k.playerIndex].name}'s knight!`);
  next.phase = 'main';
  updateLongestRoad(next, topo);
  return next;
}

export function playProgressCard(
  state: CatanGameState,
  cardId: number,
  opts?: {
    targetResource?: CatanResource;
    targetCommodity?: CatanCommodity;
    targetCard?: CatanCard;
    targetPlayerIndex?: number;
    alchemistDice?: [number, number];
  },
): CatanGameState {
  if (!state.citiesAndKnights) return state;
  const pIdx = state.currentPlayerIndex;
  const p = state.players[pIdx];
  const card = p.progressCards.find((c) => c.id === cardId && !c.revealed);
  if (!card) return state;
  if (card.kind === 'alchemist') {
    if (state.phase !== 'roll') return state;
  } else if (state.phase !== 'main') {
    return state;
  }

  const next = cloneState(state);
  const np = next.players[pIdx];
  np.progressCards = np.progressCards.filter((c) => c.id !== cardId);
  next.progressDecks[card.track].unshift(card.kind); // return to bottom
  const topo = getTopology(next);

  switch (card.kind) {
    case 'alchemist':
      next.alchemistDice = opts?.alchemistDice ?? [3, 3];
      addLog(next, `${np.name} played Alchemist (dice set to ${next.alchemistDice[0]} + ${next.alchemistDice[1]}).`);
      break;
    case 'crane':
      np.craneDiscountActive = true;
      addLog(next, `${np.name} played Crane (next city improvement costs 1 less).`);
      break;
    case 'engineer':
      next.phase = 'place_city_wall';
      addLog(next, `${np.name} played Engineer (place 1 free City Wall).`);
      break;
    case 'inventor':
      next.phase = 'inventor_pick_1';
      addLog(next, `${np.name} played Inventor (pick 2 tokens to swap).`);
      break;
    case 'irrigation': {
      const hexSet = new Set<string>();
      for (const [nid, b] of Object.entries(next.buildings)) {
        if (b.playerIndex !== pIdx) continue;
        for (const hk of topo.nodes[nid]?.hexKeys ?? []) {
          if (next.hexes[hk]?.terrain === 'fields') hexSet.add(hk);
        }
      }
      const gain = hexSet.size * 2;
      np.resources.grain += gain;
      addLog(next, `${np.name} played Irrigation (+${gain} Grain).`);
      break;
    }
    case 'mining': {
      const hexSet = new Set<string>();
      for (const [nid, b] of Object.entries(next.buildings)) {
        if (b.playerIndex !== pIdx) continue;
        for (const hk of topo.nodes[nid]?.hexKeys ?? []) {
          if (next.hexes[hk]?.terrain === 'mountains') hexSet.add(hk);
        }
      }
      const gain = hexSet.size * 2;
      np.resources.ore += gain;
      addLog(next, `${np.name} played Mining (+${gain} Ore).`);
      break;
    }
    case 'medicine':
      np.medicineActive = true;
      addLog(next, `${np.name} played Medicine (next city costs 2 Ore + 1 Grain).`);
      break;
    case 'roadBuilding':
      next.phase = 'road_building_1';
      addLog(next, `${np.name} played Road Building (2 free roads/ships).`);
      break;
    case 'smith':
      next.smithPromotionsLeft = 2;
      addLog(next, `${np.name} played Smith (promote up to 2 knights free!).`);
      break;
    case 'bishop':
      if (!next.barbariansHaveAttacked) {
        addLog(next, `Bishop cannot move the robber before the first barbarian attack.`);
      } else {
        next.pendingBishop = true;
        next.stealAllAffected = true;
        next.stealMode = 'robber';
        next.postInterruptPhase = 'main';
        next.robberMode = next.map.hasPirate ? 'either' : 'robber';
        next.phase = 'move_robber';
        addLog(next, `${np.name} played Bishop! Move the robber and take 1 resource from each affected player.`);
      }
      break;
    case 'deserter': {
      const oppIdx =
        opts?.targetPlayerIndex ??
        next.players.findIndex((_, i) => i !== pIdx && Object.values(next.knights).some((k) => k.playerIndex === i));
      if (oppIdx >= 0) {
        const oppKnights = Object.entries(next.knights).filter(([, k]) => k.playerIndex === oppIdx);
        if (oppKnights.length > 0) {
          const [knid, k] = oppKnights[0];
          delete next.knights[knid];
          next.players[oppIdx].knightsRemaining[k.strength] += 1;
          addLog(next, `${np.name} (Deserter) removed ${next.players[oppIdx].name}'s knight.`);
          next.phase = 'place_knight';
        }
      }
      break;
    }
    case 'diplomat':
      if (getOpenEdgeIds(next, topo).length > 0) {
        next.phase = 'diplomat_pick';
        addLog(next, `${np.name} played Diplomat (pick an open road or ship).`);
      }
      break;
    case 'intrigue':
      if (getIntrigueTargetNodes(next, topo, pIdx).length > 0) {
        next.phase = 'intrigue_pick';
        addLog(next, `${np.name} played Intrigue (pick an opponent knight on your route).`);
      }
      break;
    case 'saboteur': {
      const myVp = computePlayerVp(next, pIdx, true);
      for (let i = 0; i < next.players.length; i++) {
        if (i === pIdx) continue;
        if (computePlayerVp(next, i, true) >= myVp) {
          const drop = Math.floor(totalAllCards(next.players[i]) / 2);
          for (let d = 0; d < drop; d++) {
            const c = pickRandomCardFromPlayer(next.players[i]);
            if (c) addCard(next.players[i], c, -1);
          }
          addLog(next, `${next.players[i].name} discarded ${drop} card(s) to Saboteur!`);
        }
      }
      break;
    }
    case 'spy': {
      const spyVictims = next.players
        .map((pl, i) => ({ pl, i }))
        .filter(({ pl, i }) => i !== pIdx && getStealableCards(pl, 'spy').length > 0)
        .map(({ i }) => i);
      if (spyVictims.length === 0) {
        addLog(next, `${np.name} played Spy, but no opponent has a progress/development card to steal.`);
        break;
      }
      if (opts?.targetPlayerIndex !== undefined && spyVictims.includes(opts.targetPlayerIndex)) {
        next.stealMode = 'spy';
        next.stealAllAffected = false;
        next.stealCandidates = [opts.targetPlayerIndex];
        next.postInterruptPhase = 'main';
        return stealFromPlayer(next, opts.targetPlayerIndex, true);
      }
      if (np.isAi) {
        next.stealMode = 'spy';
        next.stealAllAffected = false;
        next.stealCandidates = [spyVictims[0]];
        next.postInterruptPhase = 'main';
        return stealFromPlayer(next, spyVictims[0], true);
      }
      next.stealMode = 'spy';
      next.stealAllAffected = false;
      next.stealCandidates = spyVictims;
      next.postInterruptPhase = 'main';
      next.phase = 'steal';
      addLog(next, `${np.name} played Spy — pick a development/progress card from an opponent!`);
      break;
    }
    case 'warlord':
      for (const k of Object.values(next.knights)) {
        if (k.playerIndex === pIdx) k.active = true;
      }
      addLog(next, `${np.name} played Warlord (all knights activated free!).`);
      break;
    case 'wedding': {
      const myVp = computePlayerVp(next, pIdx, true);
      for (let i = 0; i < next.players.length; i++) {
        if (i === pIdx) continue;
        if (computePlayerVp(next, i, true) > myVp) {
          let taken = 0;
          for (let t = 0; t < 2; t++) {
            const c = pickRandomCardFromPlayer(next.players[i]);
            if (c) {
              addCard(next.players[i], c, -1);
              addCard(np, c, 1);
              taken++;
            }
          }
          if (taken > 0) addLog(next, `${next.players[i].name} gifted ${taken} card(s) for Wedding!`);
        }
      }
      break;
    }
    case 'commercialHarbor': {
      for (let i = 0; i < next.players.length; i++) {
        if (i === pIdx) continue;
        const comm = COMMODITY_LIST.find((cm) => next.players[i].commodities[cm] > 0);
        const res = RESOURCE_LIST.find((rs) => np.resources[rs] > 0);
        if (comm && res) {
          np.resources[res] -= 1;
          next.players[i].resources[res] += 1;
          next.players[i].commodities[comm] -= 1;
          np.commodities[comm] += 1;
          addLog(next, `${np.name} swapped 1 ${res} for 1 ${comm} with ${next.players[i].name}.`);
        }
      }
      break;
    }
    case 'masterMerchant': {
      const myVp = computePlayerVp(next, pIdx, true);
      const target =
        opts?.targetPlayerIndex ??
        next.players.findIndex((_, i) => i !== pIdx && computePlayerVp(next, i, true) > myVp);
      if (target >= 0 && computePlayerVp(next, target, true) > myVp) {
        let taken = 0;
        for (let t = 0; t < 2; t++) {
          const c = pickRandomCardFromPlayer(next.players[target]);
          if (c) {
            addCard(next.players[target], c, -1);
            addCard(np, c, 1);
            taken++;
          }
        }
        addLog(next, `${np.name} (Master Merchant) took ${taken} card(s) from ${next.players[target].name}!`);
      }
      break;
    }
    case 'merchant':
      if (getValidMerchantHexes(next, topo, pIdx).length > 0) {
        next.phase = 'place_merchant';
        addLog(next, `${np.name} played Merchant (choose a hex next to your settlement/city).`);
      }
      break;
    case 'merchantFleet':
      np.merchantFleetCard = opts?.targetCard ?? 'grain';
      addLog(next, `${np.name} played Merchant Fleet (2:1 ${np.merchantFleetCard} this turn).`);
      break;
    case 'resourceMonopoly': {
      const res = opts?.targetResource ?? 'ore';
      let gained = 0;
      for (let i = 0; i < next.players.length; i++) {
        if (i === pIdx) continue;
        const take = Math.min(2, next.players[i].resources[res]);
        next.players[i].resources[res] -= take;
        gained += take;
      }
      np.resources[res] += gained;
      addLog(next, `${np.name} played Resource Monopoly on ${res} (+${gained}).`);
      break;
    }
    case 'tradeMonopoly': {
      const comm = opts?.targetCommodity ?? 'cloth';
      let gained = 0;
      for (let i = 0; i < next.players.length; i++) {
        if (i === pIdx) continue;
        const take = Math.min(1, next.players[i].commodities[comm]);
        next.players[i].commodities[comm] -= take;
        gained += take;
      }
      np.commodities[comm] += gained;
      addLog(next, `${np.name} played Trade Monopoly on ${comm} (+${gained}).`);
      break;
    }
  }

  checkVictory(next);
  return next;
}
