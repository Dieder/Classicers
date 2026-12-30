import {
  ALL_CARD_LIST,
  COMMODITY_LIST,
  NUMBER_PIPS,
  RESOURCE_LIST,
  TRACK_LIST,
  TRACK_META,
  TRACK_TO_COMMODITY,
  type CatanCard,
  type CatanCommodity,
  type CatanEventDie,
  type CatanGameState,
  type CatanProgressCardKind,
  type CatanResource,
  type CatanTrack,
} from './types';
import type { BoardTopology } from './topology';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function isCommodity(card: CatanCard): card is CatanCommodity {
  return card === 'cloth' || card === 'paper' || card === 'coin';
}

export function getCardCount(
  p: { resources: Record<CatanResource, number>; commodities: Record<CatanCommodity, number> },
  card: CatanCard,
): number {
  return isCommodity(card) ? (p.commodities[card] ?? 0) : (p.resources[card] ?? 0);
}

export function addCard(
  p: { resources: Record<CatanResource, number>; commodities: Record<CatanCommodity, number> },
  card: CatanCard,
  delta: number,
) {
  if (isCommodity(card)) {
    p.commodities[card] = Math.max(0, (p.commodities[card] ?? 0) + delta);
  } else {
    p.resources[card] = Math.max(0, (p.resources[card] ?? 0) + delta);
  }
}

export function totalCommodities(c: Record<CatanCommodity, number>): number {
  return (c.cloth ?? 0) + (c.paper ?? 0) + (c.coin ?? 0);
}

export function totalAllCards(p: {
  resources: Record<CatanResource, number>;
  commodities: Record<CatanCommodity, number>;
}): number {
  return (
    p.resources.brick +
    p.resources.lumber +
    p.resources.ore +
    p.resources.grain +
    p.resources.wool +
    totalCommodities(p.commodities)
  );
}

export function getSafeHandLimit(state: CatanGameState, playerIndex: number): number {
  if (!state.citiesAndKnights) return 7;
  const wallCount = Object.values(state.buildings).filter(
    (b) => b.playerIndex === playerIndex && b.kind === 'city' && b.hasWall,
  ).length;
  return 7 + wallCount * 2;
}

export function createProgressDecks(): Record<CatanTrack, CatanProgressCardKind[]> {
  const science: CatanProgressCardKind[] = [
    'alchemist', 'alchemist',
    'crane', 'crane',
    'engineer',
    'inventor', 'inventor',
    'irrigation', 'irrigation',
    'medicine', 'medicine',
    'mining', 'mining',
    'printer',
    'roadBuilding', 'roadBuilding',
    'smith', 'smith',
  ];
  const politics: CatanProgressCardKind[] = [
    'bishop', 'bishop',
    'constitution',
    'deserter', 'deserter',
    'diplomat', 'diplomat',
    'intrigue', 'intrigue',
    'saboteur', 'saboteur',
    'spy', 'spy', 'spy',
    'warlord', 'warlord',
    'wedding', 'wedding',
  ];
  const trade: CatanProgressCardKind[] = [
    'commercialHarbor', 'commercialHarbor',
    'masterMerchant', 'masterMerchant',
    'merchant', 'merchant', 'merchant', 'merchant', 'merchant', 'merchant',
    'merchantFleet', 'merchantFleet',
    'resourceMonopoly', 'resourceMonopoly', 'resourceMonopoly', 'resourceMonopoly',
    'tradeMonopoly', 'tradeMonopoly',
  ];
  return {
    science: shuffle(science),
    politics: shuffle(politics),
    trade: shuffle(trade),
  };
}

export function rollEventDie(): CatanEventDie {
  const r = Math.floor(Math.random() * 6);
  if (r < 3) return 'barbarian';
  if (r === 3) return 'trade';
  if (r === 4) return 'politics';
  return 'science';
}

export function countAllCitiesAndMetropolises(state: CatanGameState): number {
  let total = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.kind === 'city') total += 1;
  }
  return total;
}

export function getActiveKnightStrength(state: CatanGameState, playerIndex?: number): number {
  let sum = 0;
  for (const k of Object.values(state.knights)) {
    if (!k.active) continue;
    if (playerIndex !== undefined && k.playerIndex !== playerIndex) continue;
    sum += k.strength;
  }
  return sum;
}

export function getPlayerCityCount(state: CatanGameState, playerIndex: number): number {
  return Object.values(state.buildings).filter(
    (b) => b.playerIndex === playerIndex && b.kind === 'city',
  ).length;
}

export function getPlayerNonMetropolisCityNodes(state: CatanGameState, playerIndex: number): string[] {
  return Object.entries(state.buildings)
    .filter(([, b]) => b.playerIndex === playerIndex && b.kind === 'city' && !b.metropolis)
    .map(([nid]) => nid);
}

/** Valid intersections to hire a new knight: empty, connected to own road OR ship (Sea Expeditions) */
export function getValidKnightPlacementNodes(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
): string[] {
  if (!state.citiesAndKnights) return [];
  const p = state.players[playerIndex];
  if (p.knightsRemaining[1] <= 0) return [];
  const out: string[] = [];
  for (const node of Object.values(topo.nodes)) {
    if (state.buildings[node.id]) continue;
    if (state.knights[node.id]) continue;
    const connected = node.edgeIds.some((eid) => state.edgePieces[eid]?.playerIndex === playerIndex);
    if (!connected) continue;
    out.push(node.id);
  }
  return out;
}

/** Valid destinations for moving an active knight along own connected roads AND/OR ships (Sea Expeditions). */
export function getValidKnightMoveTargets(
  state: CatanGameState,
  topo: BoardTopology,
  fromNodeId: string,
): string[] {
  const k = state.knights[fromNodeId];
  if (!k || !k.active) return [];
  const pIdx = k.playerIndex;
  const visited = new Set<string>([fromNodeId]);
  const queue: string[] = [fromNodeId];
  const targets: string[] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const node = topo.nodes[cur];
    if (!node) continue;
    for (const eid of node.edgeIds) {
      const ep = state.edgePieces[eid];
      if (!ep || ep.playerIndex !== pIdx) continue; // road OR ship connects!
      const edge = topo.edges[eid];
      if (!edge) continue;
      const nxt = edge.a === cur ? edge.b : edge.a;
      if (visited.has(nxt)) continue;
      visited.add(nxt);

      const oppBldg = state.buildings[nxt];
      if (oppBldg && oppBldg.playerIndex !== pIdx) continue; // blocked by opponent building

      const occupant = state.knights[nxt];
      if (!occupant) {
        if (!state.buildings[nxt]) targets.push(nxt);
        queue.push(nxt); // can pass through empty intersections
      } else if (occupant.playerIndex === pIdx) {
        queue.push(nxt); // can pass through own knights
      } else if (occupant.strength < k.strength) {
        // Can displace weaker opponent knight (cannot pass through)
        targets.push(nxt);
      }
    }
  }
  return targets;
}

/** Nodes where a knight can be displaced (empty intersection along displaced knight's owner's roads/ships). */
export function findDisplaceDestination(
  state: CatanGameState,
  topo: BoardTopology,
  fromNodeId: string,
  ownerIndex: number,
): string | null {
  const visited = new Set<string>([fromNodeId]);
  const queue: string[] = [fromNodeId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const node = topo.nodes[cur];
    if (!node) continue;
    for (const eid of node.edgeIds) {
      const ep = state.edgePieces[eid];
      if (!ep || ep.playerIndex !== ownerIndex) continue;
      const edge = topo.edges[eid];
      if (!edge) continue;
      const nxt = edge.a === cur ? edge.b : edge.a;
      if (visited.has(nxt)) continue;
      visited.add(nxt);
      const bldg = state.buildings[nxt];
      if (bldg && bldg.playerIndex !== ownerIndex) continue;
      const occ = state.knights[nxt];
      if (!occ && !bldg) return nxt;
      if (!occ || occ.playerIndex === ownerIndex) queue.push(nxt);
    }
  }
  return null;
}

/** Can an active knight chase away the robber (or pirate on sea intersection, Seafarers p.13)? */
export function canKnightChaseRobberOrPirate(
  state: CatanGameState,
  topo: BoardTopology,
  nodeId: string,
): boolean {
  const k = state.knights[nodeId];
  if (!k || !k.active || k.activatedTurn === state.turnNumber) return false;
  if (!state.barbariansHaveAttacked) return false;
  const node = topo.nodes[nodeId];
  if (!node) return false;
  return (
    (Boolean(state.robberHexKey) && node.hexKeys.includes(state.robberHexKey!)) ||
    (Boolean(state.pirateHexKey) && node.hexKeys.includes(state.pirateHexKey!))
  );
}

/** Valid open road/ship edges for Diplomat card (end of chain with no piece/knight on at least one endpoint). */
export function getOpenEdgeIds(state: CatanGameState, topo: BoardTopology): string[] {
  const out: string[] = [];
  for (const [eid, ep] of Object.entries(state.edgePieces)) {
    const edge = topo.edges[eid];
    if (!edge) continue;
    const isOpen = [edge.a, edge.b].some((nid) => {
      if (state.buildings[nid]?.playerIndex === ep.playerIndex) return false;
      if (state.knights[nid]?.playerIndex === ep.playerIndex) return false;
      return !topo.nodes[nid].edgeIds.some(
        (other) => other !== eid && state.edgePieces[other]?.playerIndex === ep.playerIndex,
      );
    });
    if (isOpen) out.push(eid);
  }
  return out;
}

/** Valid opponent knight nodes touching one of current player's roads/ships (Intrigue card). */
export function getIntrigueTargetNodes(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
): string[] {
  const out: string[] = [];
  for (const [nid, k] of Object.entries(state.knights)) {
    if (k.playerIndex === playerIndex) continue;
    const node = topo.nodes[nid];
    if (!node) continue;
    const touchesOwn = node.edgeIds.some((eid) => state.edgePieces[eid]?.playerIndex === playerIndex);
    if (touchesOwn) out.push(nid);
  }
  return out;
}

/** Valid land hexes where current player can place the Merchant (adjacent to own settlement or city). */
export function getValidMerchantHexes(
  state: CatanGameState,
  topo: BoardTopology,
  playerIndex: number,
): string[] {
  const out = new Set<string>();
  for (const [nid, b] of Object.entries(state.buildings)) {
    if (b.playerIndex !== playerIndex) continue;
    const node = topo.nodes[nid];
    if (!node) continue;
    for (const hk of node.hexKeys) {
      const h = state.hexes[hk];
      if (!h || h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert') continue;
      out.add(hk);
    }
  }
  return Array.from(out);
}

/** Valid cities eligible for a new City Wall. */
export function getValidCityWallNodes(state: CatanGameState, playerIndex: number): string[] {
  const p = state.players[playerIndex];
  if (p.cityWallsRemaining <= 0) return [];
  return Object.entries(state.buildings)
    .filter(([, b]) => b.playerIndex === playerIndex && b.kind === 'city' && !b.hasWall)
    .map(([nid]) => nid);
}

/** Cost in commodities for the next improvement on a given track (respects Crane discount). */
export function getCityImprovementCost(
  state: CatanGameState,
  playerIndex: number,
  track: CatanTrack,
): { commodity: CatanCommodity; amount: number; nextLevel: number } | null {
  const p = state.players[playerIndex];
  const cur = p.cityImprovements[track];
  if (cur >= 5) return null;
  const nextLevel = cur + 1;
  const amount = Math.max(0, nextLevel - (p.craneDiscountActive ? 1 : 0));
  return { commodity: TRACK_TO_COMMODITY[track], amount, nextLevel };
}

export function canBuyCityImprovement(
  state: CatanGameState,
  playerIndex: number,
  track: CatanTrack,
): { ok: boolean; reason?: string; cost?: number } {
  if (!state.citiesAndKnights || state.phase !== 'main') return { ok: false };
  const p = state.players[playerIndex];
  if (getPlayerCityCount(state, playerIndex) === 0) return { ok: false, reason: 'Need a city' };
  const info = getCityImprovementCost(state, playerIndex, track);
  if (!info) return { ok: false, reason: 'Maxed' };
  // To buy level 4+ you need a non-metropolis city (unless stealing level 5 from someone else!)
  const owner = state.metropolisOwner[track];
  if (info.nextLevel === 4 && !owner && getPlayerNonMetropolisCityNodes(state, playerIndex).length === 0) {
    return { ok: false, reason: 'Need open city' };
  }
  if (info.nextLevel === 5 && owner && owner.playerIndex !== playerIndex && getPlayerNonMetropolisCityNodes(state, playerIndex).length === 0) {
    return { ok: false, reason: 'Need open city' };
  }
  const have = p.commodities[info.commodity] ?? 0;
  if (have < info.amount) return { ok: false, cost: info.amount, reason: `Need ${info.amount} ${info.commodity}` };
  return { ok: true, cost: info.amount };
}

export function drawProgressCard(
  state: CatanGameState,
  playerIndex: number,
  track: CatanTrack,
  addLog: (s: CatanGameState, msg: string) => void,
) {
  const deck = state.progressDecks[track];
  if (!deck || deck.length === 0) return;
  const kind = deck.pop()!;
  const p = state.players[playerIndex];
  const isVp = kind === 'printer' || kind === 'constitution';
  const card = {
    id: state.nextProgressCardId++,
    kind,
    track,
    revealed: isVp,
  };
  p.progressCards.push(card);
  if (isVp) {
    addLog(state, `${p.name} revealed ${kind === 'printer' ? 'Printer' : 'Constitution'} (+1 VP)!`);
  } else {
    addLog(state, `${p.name} drew a ${TRACK_META[track].label} progress card.`);
    // Enforce 4-card hand limit for non-VP progress cards
    const playable = p.progressCards.filter((c) => !c.revealed);
    if (playable.length > 4) {
      // Auto-discard oldest non-VP card back to bottom of deck if off-turn/bot
      const drop = playable[0];
      p.progressCards = p.progressCards.filter((c) => c.id !== drop.id);
      state.progressDecks[drop.track].unshift(drop.kind);
      addLog(state, `${p.name} returned 1 excess progress card (hand limit 4).`);
    }
  }
}

export function resolveBarbarianAttack(
  state: CatanGameState,
  addLog: (s: CatanGameState, msg: string) => void,
) {
  const barbStr = countAllCitiesAndMetropolises(state);
  const knightStr = getActiveKnightStrength(state);
  state.barbarianPos = 0;
  state.barbariansHaveAttacked = true;

  addLog(state, `Barbarians attack! Strength ${barbStr} vs Island Knights ${knightStr}.`);

  if (knightStr >= barbStr) {
    // Defenders win! Find highest active knight strength
    let best = 0;
    const leaders: number[] = [];
    for (let i = 0; i < state.players.length; i++) {
      const s = getActiveKnightStrength(state, i);
      if (s > best) {
        best = s;
        leaders.length = 0;
        leaders.push(i);
      } else if (s === best && best > 0) {
        leaders.push(i);
      }
    }
    if (leaders.length === 1) {
      state.players[leaders[0]].defenderVp += 1;
      addLog(state, `${state.players[leaders[0]].name} saved the islands and earns Island Defender (+1 VP)!`);
    } else if (leaders.length > 1) {
      addLog(state, `Tied for Island Defender! Tied players each draw 1 Progress Card.`);
      for (const idx of leaders) {
        const tracks = TRACK_LIST.filter((tr) => state.progressDecks[tr].length > 0);
        if (tracks.length > 0) {
          if (state.players[idx].isAi) {
            drawProgressCard(state, idx, tracks[Math.floor(Math.random() * tracks.length)], addLog);
          } else {
            state.barbarianTiePending.push(idx);
          }
        }
      }
    }
  } else {
    // Barbarians win! Exclude players with 0 non-metropolis cities
    const eligible: { idx: number; str: number }[] = [];
    for (let i = 0; i < state.players.length; i++) {
      const vulnerable = getPlayerNonMetropolisCityNodes(state, i);
      if (vulnerable.length === 0) continue;
      eligible.push({ idx: i, str: getActiveKnightStrength(state, i) });
    }
    if (eligible.length > 0) {
      const minStr = Math.min(...eligible.map((e) => e.str));
      const losers = eligible.filter((e) => e.str === minStr).map((e) => e.idx);
      for (const idx of losers) {
        const cityNodes = getPlayerNonMetropolisCityNodes(state, idx);
        const target = cityNodes[0];
        if (!target) continue;
        const b = state.buildings[target];
        const hadWall = Boolean(b.hasWall);
        state.buildings[target] = { playerIndex: idx, kind: 'settlement' };
        state.players[idx].citiesRemaining += 1;
        state.players[idx].settlementsRemaining = Math.max(0, state.players[idx].settlementsRemaining - 1);
        if (hadWall) {
          state.players[idx].cityWallsRemaining = Math.min(3, state.players[idx].cityWallsRemaining + 1);
        }
        addLog(
          state,
          `Barbarians pillaged ${state.players[idx].name}'s city${hadWall ? ' and destroyed its wall' : ''}!`,
        );
      }
    } else {
      addLog(state, 'All cities were protected metropolises — nothing was pillaged!');
    }
  }

  // All knights become inactive after attack
  for (const k of Object.values(state.knights)) {
    k.active = false;
  }
}

export function getBestSwapCandidatesForInventor(state: CatanGameState): string[] {
  return Object.entries(state.hexes)
    .filter(([, h]) => {
      if (h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert') return false;
      if (h.number === null) return false;
      return h.number !== 2 && h.number !== 6 && h.number !== 8 && h.number !== 12;
    })
    .map(([hk]) => hk);
}

/** Pick best card for AI discard/steal/trade in C&K mode */
export function getAllCardRates(
  state: CatanGameState,
  baseResourceRates: Record<CatanResource, number>,
  playerIndex: number,
  topo: BoardTopology,
): Record<CatanCard, number> {
  const hasGeneric = Object.entries(state.buildings).some(([nid, b]) => {
    if (b.playerIndex !== playerIndex) return false;
    const node = topo.nodes[nid];
    return Boolean(node?.harbors?.includes('generic') || node?.harbor === 'generic');
  });
  const hasTradingHouse = state.citiesAndKnights && state.players[playerIndex].cityImprovements.trade >= 3;
  const fleet = state.players[playerIndex].merchantFleetCard;
  const out: Record<CatanCard, number> = {
    brick: baseResourceRates.brick,
    lumber: baseResourceRates.lumber,
    ore: baseResourceRates.ore,
    grain: baseResourceRates.grain,
    wool: baseResourceRates.wool,
    cloth: hasTradingHouse ? 2 : hasGeneric ? 3 : 4,
    paper: hasTradingHouse ? 2 : hasGeneric ? 3 : 4,
    coin: hasTradingHouse ? 2 : hasGeneric ? 3 : 4,
  };
  // Merchant cone 2:1 on that hex's resource
  if (state.citiesAndKnights && state.merchantOwner === playerIndex && state.merchantHexKey) {
    const mh = state.hexes[state.merchantHexKey];
    const mapRes: Partial<Record<string, CatanResource>> = {
      hills: 'brick',
      forest: 'lumber',
      mountains: 'ore',
      fields: 'grain',
      pasture: 'wool',
    };
    const r = mh ? mapRes[mh.terrain] : undefined;
    if (r) out[r] = Math.min(out[r], 2);
  }
  if (fleet) {
    out[fleet] = 2;
  }
  return out;
}

export function pickRandomCardFromPlayer(
  p: { resources: Record<CatanResource, number>; commodities: Record<CatanCommodity, number> },
): CatanCard | null {
  const bag: CatanCard[] = [];
  for (const r of RESOURCE_LIST) {
    for (let i = 0; i < p.resources[r]; i++) bag.push(r);
  }
  for (const c of COMMODITY_LIST) {
    for (let i = 0; i < (p.commodities[c] ?? 0); i++) bag.push(c);
  }
  if (bag.length === 0) return null;
  return bag[Math.floor(Math.random() * bag.length)];
}

export function scoreNodeForCkAi(state: CatanGameState, topo: BoardTopology, nodeId: string): number {
  const node = topo.nodes[nodeId];
  let score = 0;
  for (const hk of node.hexKeys) {
    const h = state.hexes[hk];
    if (!h || h.terrain === 'sea' || h.terrain === 'fog' || h.terrain === 'desert') continue;
    const pips = h.number ? (NUMBER_PIPS[h.number] ?? 0) : 0;
    // Slight preference for commodity-producing hexes when placing initial city
    const commBonus = h.terrain === 'forest' || h.terrain === 'pasture' || h.terrain === 'mountains' ? 1.25 : 1;
    score += pips * commBonus;
  }
  return score;
}

export { ALL_CARD_LIST };
