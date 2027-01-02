import {
  ACTION_META,
  CORAL_COLORS,
  FISH_META,
  FISH_MARKET_SIZE,
  HAZARD_META,
  MAX_ACTION_HAND,
  MAX_CORAL_PER_COLOR,
  MAX_CORAL_PER_TILE,
  MAX_DISCOVERED_TILES_PER_PLAYER,
  MAX_FISH_HAND,
  RACE_END_FISH_COUNT,
  TILE_META,
  TOTAL_DAMAGE_MARKERS,
  createActionDeckCatalog,
  createFishDeckCatalog,
  createHazardDeckCatalog,
  createOceanTileCatalog,
  getAutoDiscardCount,
} from './constants';
import {
  areAdjacent,
  getLargestHealthyReefSize,
  getNeighbors,
  getStartReefCoords,
  getValidExploreCoords,
  hexKey,
  parseHexKey,
} from './hex';
import type {
  ActionCard,
  ActionCardType,
  ActiveHazard,
  BoardTile,
  CoralColor,
  CoralPiece,
  FishCard,
  FishScoreDetail,
  GameEndReason,
  HazardCard,
  HazardType,
  OceanTileDef,
  PlayerSetup,
  RifrijkMove,
  RifrijkPlayer,
  RifrijkState,
  ScoreBreakdown,
  TileType,
} from './types';

function nextRand(state: { rngSeed: number }): number {
  // Deterministic Mulberry32 step
  let t = (state.rngSeed = (state.rngSeed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(arr: T[], rng: { rngSeed: number }): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(rng) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function cloneState(s: RifrijkState): RifrijkState {
  return {
    ...s,
    tiles: Object.fromEntries(
      Object.entries(s.tiles).map(([k, t]) => [
        k,
        {
          ...t,
          corals: t.corals.map((c) => ({ ...c })),
          fish: t.fish ? { ...t.fish } : null,
        },
      ]),
    ),
    openOffer: [...s.openOffer],
    tileDeck: [...s.tileDeck],
    coralSupply: { ...s.coralSupply },
    fishDeck: [...s.fishDeck],
    fishMarket: [...s.fishMarket],
    actionDeck: [...s.actionDeck],
    actionDiscard: [...s.actionDiscard],
    hazardDeck: [...s.hazardDeck],
    hazardDiscard: [...s.hazardDiscard],
    activeHazards: s.activeHazards.map((h) => ({ ...h })),
    players: s.players.map((p) => ({
      ...p,
      supply: { ...p.supply },
      handFish: [...p.handFish],
      handActions: [...p.handActions],
      papegaaivisTargets: [...p.papegaaivisTargets],
    })),
    pendingPrompt: s.pendingPrompt ? { ...s.pendingPrompt } : null,
    log: [...s.log],
    finalScores: s.finalScores ? s.finalScores.map((fs) => ({ ...fs })) : null,
    winnerIds: [...s.winnerIds],
  };
}

function addLog(state: RifrijkState, playerId: string | null, text: string): void {
  state.log.push({
    id: state.nextLogId++,
    round: state.round,
    playerId,
    text,
  });
  if (state.log.length > 80) {
    state.log = state.log.slice(state.log.length - 80);
  }
}

export function getActivePlayer(state: RifrijkState): RifrijkPlayer {
  return state.players[state.turnIndex];
}

export function getPlayerById(state: RifrijkState, playerId: string): RifrijkPlayer | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function getPlayerTiles(state: RifrijkState, playerId: string): BoardTile[] {
  return Object.values(state.tiles).filter((t) => t.ownerId === playerId);
}

export function getPlayerFishCount(state: RifrijkState, playerId: string): number {
  return Object.values(state.tiles).filter((t) => t.ownerId === playerId && t.fish !== null).length;
}

export function getPlayerPapegaaivisCount(state: RifrijkState, playerId: string): number {
  return Object.values(state.tiles).filter(
    (t) => t.ownerId === playerId && t.fish?.species === 'papegaaivis',
  ).length;
}

/** Auto-keep valid Papegaaivis coverage on damaged corals up to the player's Papegaaivis count. */
export function syncPapegaaivisTargets(state: RifrijkState, playerId: string): void {
  const player = getPlayerById(state, playerId);
  if (!player) return;
  const capacity = getPlayerPapegaaivisCount(state, playerId);
  const damagedIds: string[] = [];
  for (const tile of Object.values(state.tiles)) {
    if (tile.ownerId !== playerId) continue;
    for (const c of tile.corals) {
      if (c.damaged) damagedIds.push(c.id);
    }
  }
  const damagedSet = new Set(damagedIds);
  const validExisting = player.papegaaivisTargets.filter((id) => damagedSet.has(id));
  const unique = Array.from(new Set(validExisting)).slice(0, capacity);
  for (const id of damagedIds) {
    if (unique.length >= capacity) break;
    if (!unique.includes(id)) unique.push(id);
  }
  player.papegaaivisTargets = unique;
}

export function getCoveredCoralIdSet(state: RifrijkState, playerId: string): Set<string> {
  const player = getPlayerById(state, playerId);
  if (!player) return new Set();
  const capacity = getPlayerPapegaaivisCount(state, playerId);
  if (capacity <= 0) return new Set();
  const out = new Set<string>();
  for (const id of player.papegaaivisTargets) {
    if (out.size >= capacity) break;
    // Verify coral still exists on player's tile and is damaged
    for (const t of Object.values(state.tiles)) {
      if (t.ownerId !== playerId) continue;
      const found = t.corals.find((c) => c.id === id && c.damaged);
      if (found) {
        out.add(id);
        break;
      }
    }
  }
  return out;
}

export function isTileProtected(state: RifrijkState, tileKey: string): boolean {
  const tile = state.tiles[tileKey];
  if (!tile || !tile.ownerId) return false;
  const owner = getPlayerById(state, tile.ownerId);
  return owner?.shieldTileKey === tileKey;
}

export function getTileHazards(state: RifrijkState, tileKey: string): ActiveHazard[] {
  return state.activeHazards.filter((h) => h.tileKey === tileKey);
}

export function hasActiveHazardType(
  state: RifrijkState,
  tileKey: string,
  type: HazardType,
): boolean {
  return state.activeHazards.some((h) => h.tileKey === tileKey && h.type === type);
}

export function hasUnprotectedHazardType(
  state: RifrijkState,
  tileKey: string,
  type: HazardType,
): boolean {
  if (isTileProtected(state, tileKey)) return false;
  return hasActiveHazardType(state, tileKey, type);
}

export function isTileVisnetBlocked(state: RifrijkState, tileKey: string): boolean {
  return hasUnprotectedHazardType(state, tileKey, 'visnet');
}

export function isTileBlockedBySidderaal(state: RifrijkState, tileKey: string): boolean {
  if (isTileProtected(state, tileKey)) return false;
  if (hasActiveHazardType(state, tileKey, 'sidderaal')) return true;
  const { q, r } = parseHexKey(tileKey);
  for (const n of getNeighbors(q, r)) {
    if (hasActiveHazardType(state, hexKey(n.q, n.r), 'sidderaal')) {
      return true;
    }
  }
  return false;
}

export function hasActiveUnprotectedInktwolk(state: RifrijkState, tileKey: string): boolean {
  return hasUnprotectedHazardType(state, tileKey, 'inktwolk');
}

export function hasAdjacentUnprotectedMureen(state: RifrijkState, tileKey: string): boolean {
  if (hasUnprotectedHazardType(state, tileKey, 'mureen')) return true;
  const { q, r } = parseHexKey(tileKey);
  for (const n of getNeighbors(q, r)) {
    if (hasUnprotectedHazardType(state, hexKey(n.q, n.r), 'mureen')) {
      return true;
    }
  }
  return false;
}

export function getEffectiveHabitatType(tile: BoardTile): TileType {
  // Start reef counts as ondiep_rif for habitat requirements (§9)
  return tile.type === 'start_reef' ? 'ondiep_rif' : tile.type;
}

/** Own habitat check: tile itself or directly adjacent OWN tile without active unprotected Inktwolk. */
export function hasOwnHabitatNearby(
  state: RifrijkState,
  tileKey: string,
  playerId: string,
  habitat: TileType,
): boolean {
  const tile = state.tiles[tileKey];
  if (!tile) return false;
  const check = (t: BoardTile | undefined, isAdjacentNeighbor: boolean): boolean => {
    if (!t || t.ownerId !== playerId) return false;
    if (isAdjacentNeighbor && hasActiveUnprotectedInktwolk(state, t.key)) return false;
    return getEffectiveHabitatType(t) === habitat;
  };
  if (check(tile, false)) return true;
  const { q, r } = parseHexKey(tileKey);
  for (const n of getNeighbors(q, r)) {
    if (check(state.tiles[hexKey(n.q, n.r)], true)) return true;
  }
  return false;
}

export function countHealthyCoralsOnTile(
  state: RifrijkState,
  tileKey: string,
  playerId: string,
): Record<CoralColor, number> {
  const counts: Record<CoralColor, number> = { red: 0, blue: 0, yellow: 0, purple: 0 };
  const tile = state.tiles[tileKey];
  if (!tile) return counts;
  const covered = getCoveredCoralIdSet(state, playerId);
  for (const c of tile.corals) {
    if (!c.damaged || covered.has(c.id)) {
      counts[c.color] += 1;
    }
  }
  return counts;
}

export function canPlaceFishOnTile(
  state: RifrijkState,
  playerId: string,
  fish: FishCard,
  tileKey: string,
): { ok: boolean; reason?: string } {
  const tile = state.tiles[tileKey];
  if (!tile) return { ok: false, reason: 'Ongeldige tegel.' };
  if (tile.ownerId !== playerId) return { ok: false, reason: 'Alleen op eigen tegels.' };
  if (tile.fish) return { ok: false, reason: 'Er woont al een vis op deze tegel.' };

  // Blocking hazards (suppressed if tile has active Beschermde Zone)
  if (isTileVisnetBlocked(state, tileKey)) {
    return { ok: false, reason: 'Geblokkeerd door actief Visnet.' };
  }
  if (isTileBlockedBySidderaal(state, tileKey)) {
    return { ok: false, reason: 'Geblokkeerd door Sidderaal.' };
  }
  if (hasActiveUnprotectedInktwolk(state, tileKey)) {
    return { ok: false, reason: 'Geblokkeerd door Inktwolk.' };
  }
  if (fish.category === 'gewoon') {
    if (hasUnprotectedHazardType(state, tileKey, 'mureen')) {
      return { ok: false, reason: 'Mureen blokkeert gewone vis.' };
    }
    if (
      tile.type === 'open_water' &&
      hasUnprotectedHazardType(state, tileKey, 'rifhaai')
    ) {
      return { ok: false, reason: 'Rifhaai blokkeert gewone vis op Open water.' };
    }
  }

  const healthy = countHealthyCoralsOnTile(state, tileKey, playerId);
  const effType = getEffectiveHabitatType(tile);

  switch (fish.species) {
    case 'clownvis':
      if (healthy.purple < 1 && healthy.yellow < 1) {
        return { ok: false, reason: 'Vereist 1 gezond paars of geel koraal.' };
      }
      return { ok: true };
    case 'doktersvis':
      if (healthy.blue < 1) return { ok: false, reason: 'Vereist 1 gezond blauw koraal.' };
      return { ok: true };
    case 'kardinaalbaars':
      if (healthy.red < 1) return { ok: false, reason: 'Vereist 1 gezond rood koraal.' };
      if (!hasOwnHabitatNearby(state, tileKey, playerId, 'ondiep_rif')) {
        return { ok: false, reason: 'Vereist eigen Ondiep rif (of startrif) op/naast tegel.' };
      }
      return { ok: true };
    case 'vlindervis':
      if (healthy.yellow < 1 || healthy.blue < 1) {
        return { ok: false, reason: 'Vereist 1 geel + 1 blauw gezond koraal.' };
      }
      return { ok: true };
    case 'papegaaivis':
      if (healthy.blue < 2) return { ok: false, reason: 'Vereist 2 gezonde blauwe koralen.' };
      return { ok: true };
    case 'zeepaardje':
      if (healthy.purple < 1) return { ok: false, reason: 'Vereist 1 gezond paars koraal.' };
      if (!hasOwnHabitatNearby(state, tileKey, playerId, 'zeewierbos')) {
        return { ok: false, reason: 'Vereist eigen Zeewierbos op/naast tegel.' };
      }
      return { ok: true };
    case 'mandarijnvis':
      if (healthy.purple < 1 || healthy.yellow < 1) {
        return { ok: false, reason: 'Vereist 1 paars + 1 geel gezond koraal.' };
      }
      if (hasAdjacentUnprotectedMureen(state, tileKey)) {
        return { ok: false, reason: 'Geen werkzame Mureen toegestaan op/naast tegel.' };
      }
      return { ok: true };
    case 'koraalduivel':
      if (healthy.red < 1) return { ok: false, reason: 'Vereist 1 gezond rood koraal.' };
      if (!hasOwnHabitatNearby(state, tileKey, playerId, 'diep_rif')) {
        return { ok: false, reason: 'Vereist eigen Diep rif op/naast tegel.' };
      }
      return { ok: true };
    case 'pygmee_zeepaardje':
      if (healthy.purple < 2) return { ok: false, reason: 'Vereist 2 gezonde paarse koralen.' };
      if (effType !== 'ondiep_rif' && effType !== 'zeewierbos') {
        return { ok: false, reason: 'Vereist rustig gebied (Startrif, Ondiep rif of Zeewierbos).' };
      }
      // Inktwolk is already checked above
      return { ok: true };
    case 'adelaarsrog':
      if (healthy.red < 1 || healthy.blue < 1 || healthy.yellow < 1 || healthy.purple < 1) {
        return { ok: false, reason: 'Vereist 1 rood + 1 blauw + 1 geel + 1 paars gezond koraal.' };
      }
      if (
        !hasOwnHabitatNearby(state, tileKey, playerId, 'open_water') ||
        !hasOwnHabitatNearby(state, tileKey, playerId, 'diep_rif')
      ) {
        return { ok: false, reason: 'Vereist zowel Open water als Diep rif (eigen, op/naast tegel).' };
      }
      return { ok: true };
  }
}

export function getMoveHazardTargets(state: RifrijkState, hazardCardId: string): string[] {
  const hz = state.activeHazards.find((h) => h.cardId === hazardCardId);
  if (!hz) return [];
  const { q, r } = parseHexKey(hz.tileKey);
  const targets: string[] = [];
  for (const n of getNeighbors(q, r)) {
    const nk = hexKey(n.q, n.r);
    const tile = state.tiles[nk];
    if (!tile || tile.type === 'central') continue;
    const occupied = state.activeHazards.some((other) => other.tileKey === nk);
    if (!occupied) targets.push(nk);
  }
  return targets;
}

export function canPlayActionCard(
  state: RifrijkState,
  playerId: string,
  cardType: ActionCardType,
): boolean {
  const player = getPlayerById(state, playerId);
  if (!player) return false;
  switch (cardType) {
    case 'rifherstel':
      return Object.values(state.tiles).some(
        (t) =>
          t.ownerId === playerId &&
          !isTileVisnetBlocked(state, t.key) &&
          t.corals.some((c) => c.damaged),
      );
    case 'beschermde_zone':
      return Object.values(state.tiles).some((t) => t.ownerId === playerId);
    case 'planktonbloei':
      return state.fishDeck.length > 0;
    case 'sterke_stroming':
      return state.activeHazards.some((hz) => getMoveHazardTargets(state, hz.cardId).length > 0);
    case 'net_verwijderen':
      return state.activeHazards.some((hz) => hz.type === 'visnet');
  }
}

export function createInitialState(playersSetup: PlayerSetup[], seed = Date.now()): RifrijkState {
  if (playersSetup.length < 2 || playersSetup.length > 4) {
    throw new Error('Rifrijk ondersteunt 2 tot 4 spelers.');
  }
  const rng = { rngSeed: seed | 0 };

  // Build 40 ocean tiles, separate open discovery offer (2× open_water + 2× diep_rif) BEFORE shuffling
  const allOcean = createOceanTileCatalog();
  const openOffer: OceanTileDef[] = [];
  const rest: OceanTileDef[] = [];
  let openWaterTaken = 0;
  let deepReefTaken = 0;
  for (const t of allOcean) {
    if (t.type === 'open_water' && openWaterTaken < 2) {
      openOffer.push(t);
      openWaterTaken += 1;
    } else if (t.type === 'diep_rif' && deepReefTaken < 2) {
      openOffer.push(t);
      deepReefTaken += 1;
    } else {
      rest.push(t);
    }
  }
  const tileDeck = shuffle(rest, rng);

  // Fish deck: give 1 Clownvis to each player, shuffle rest, deal 3 to market
  const allFish = createFishDeckCatalog();
  const remainingFish: FishCard[] = [];
  const clownPool: FishCard[] = [];
  for (const f of allFish) {
    if (f.species === 'clownvis' && clownPool.length < playersSetup.length) {
      clownPool.push(f);
    } else {
      remainingFish.push(f);
    }
  }
  const fishDeck = shuffle(remainingFish, rng);
  const fishMarket = fishDeck.splice(0, FISH_MARKET_SIZE);

  // Action deck: shuffle 30, deal 1 to each player
  const actionDeck = shuffle(createActionDeckCatalog(), rng);

  // Hazard deck: shuffle 20
  const hazardDeck = shuffle(createHazardDeckCatalog(), rng);

  // Board: central neutral tile + evenly spaced personal start reefs
  const tiles: Record<string, BoardTile> = {
    [hexKey(0, 0)]: {
      key: hexKey(0, 0),
      q: 0,
      r: 0,
      tileId: 'central',
      tileNumber: null,
      type: 'central',
      ownerId: null,
      corals: [],
      fish: null,
    },
  };
  const startCoords = getStartReefCoords(playersSetup.length);
  const coralSupply: Record<CoralColor, number> = {
    red: MAX_CORAL_PER_COLOR,
    blue: MAX_CORAL_PER_COLOR,
    yellow: MAX_CORAL_PER_COLOR,
    purple: MAX_CORAL_PER_COLOR,
  };

  const players: RifrijkPlayer[] = playersSetup.map((ps, idx) => {
    const coord = startCoords[idx];
    const k = hexKey(coord.q, coord.r);
    tiles[k] = {
      key: k,
      q: coord.q,
      r: coord.r,
      tileId: `start_${ps.id}`,
      tileNumber: null,
      type: 'start_reef',
      ownerId: ps.id,
      corals: [],
      fish: null,
      isStartReef: true,
    };
    coralSupply.red -= 1;
    coralSupply.blue -= 1;
    const starterAction = actionDeck.shift();
    return {
      id: ps.id,
      name: ps.name,
      color: ps.color,
      isAi: ps.isAi,
      aiDifficulty: ps.aiDifficulty ?? 'medium',
      supply: { red: 1, blue: 1, yellow: 0, purple: 0 },
      handFish: [clownPool[idx]],
      handActions: starterAction ? [starterAction] : [],
      savedNetRemovalPoints: 0,
      shieldTileKey: null,
      papegaaivisTargets: [],
      discoveredCount: 0,
    };
  });

  const startPlayerIndex = Math.floor(nextRand(rng) * players.length);

  const state: RifrijkState = {
    phase: 'playing',
    endReason: null,
    round: 1,
    turnIndex: startPlayerIndex,
    startPlayerIndex,
    actionsLeft: 2,
    endTriggeredBy: null,
    tiles,
    openOffer,
    tileDeck,
    discardedTilesCount: 0,
    coralSupply,
    damageSupply: TOTAL_DAMAGE_MARKERS,
    fishDeck,
    fishMarket,
    actionDeck,
    actionDiscard: [],
    hazardDeck,
    hazardDiscard: [],
    activeHazards: [],
    players,
    pendingPrompt: null,
    nextCoralSeq: 1,
    nextLogId: 1,
    log: [],
    finalScores: null,
    winnerIds: [],
    rngSeed: rng.rngSeed,
  };

  addLog(
    state,
    null,
    `Rifrijk gestart met ${players.length} spelers. ${players[startPlayerIndex].name} begint!`,
  );
  return state;
}

function refillFishMarket(state: RifrijkState): void {
  while (state.fishMarket.length < FISH_MARKET_SIZE && state.fishDeck.length > 0) {
    state.fishMarket.push(state.fishDeck.shift()!);
  }
}

function drawActionCardInternal(state: RifrijkState, player: RifrijkPlayer): ActionCard | null {
  if (state.actionDeck.length === 0 && state.actionDiscard.length > 0) {
    state.actionDeck = shuffle(state.actionDiscard, state);
    state.actionDiscard = [];
  }
  const card = state.actionDeck.shift() ?? null;
  if (card) {
    player.handActions.push(card);
  }
  return card;
}

function drawHazardCardInternal(state: RifrijkState): HazardCard | null {
  if (state.hazardDeck.length === 0 && state.hazardDiscard.length > 0) {
    state.hazardDeck = shuffle(state.hazardDiscard, state);
    state.hazardDiscard = [];
  }
  return state.hazardDeck.shift() ?? null;
}

function applyDamageToCoral(state: RifrijkState, coral: CoralPiece): boolean {
  if (coral.damaged || state.damageSupply <= 0) return false;
  coral.damaged = true;
  state.damageSupply -= 1;
  return true;
}

function removeDamageFromCoral(state: RifrijkState, coral: CoralPiece): boolean {
  if (!coral.damaged) return false;
  coral.damaged = false;
  state.damageSupply += 1;
  return true;
}

function getTrulyHealthyCorals(tile: BoardTile): CoralPiece[] {
  // IMPORTANT v1.1 rule (§11.5): Papegaaivis does NOT count as healthy for Visnet targeting!
  return tile.corals.filter((c) => !c.damaged);
}

function triggerVisnetDamage(
  state: RifrijkState,
  player: RifrijkPlayer,
  tileKey: string,
  nextPhase: 'after_explore' | 'after_action',
): void {
  const tile = state.tiles[tileKey];
  if (!tile) return;
  if (isTileProtected(state, tileKey)) {
    addLog(state, player.id, `Beschermde Zone voorkomt schade van Visnet op ${TILE_META[tile.type].label}.`);
    return;
  }
  const healthy = getTrulyHealthyCorals(tile);
  if (healthy.length === 0 || state.damageSupply <= 0) {
    return;
  }
  const maxDamage = Math.min(2, healthy.length, state.damageSupply);
  if (healthy.length <= maxDamage || player.isAi) {
    // Auto-apply if no real choice or AI
    let dealt = 0;
    for (const c of healthy) {
      if (dealt >= maxDamage) break;
      if (applyDamageToCoral(state, c)) dealt += 1;
    }
    syncPapegaaivisTargets(state, player.id);
    addLog(state, player.id, `Visnet beschadigt ${dealt} koraal op ${TILE_META[tile.type].label}.`);
  } else {
    state.pendingPrompt = {
      kind: 'visnet_damage',
      playerId: player.id,
      tileKey,
      remaining: maxDamage,
      nextPhase,
    };
  }
}

function placeHazardFromCard(
  state: RifrijkState,
  player: RifrijkPlayer,
  hazard: HazardCard,
  sourceTileKey: string,
  fromManualDraw = false,
): void {
  if (hazard.type === 'mureen') {
    const { q, r } = parseHexKey(sourceTileKey);
    const caves = getNeighbors(q, r)
      .map((n) => state.tiles[hexKey(n.q, n.r)])
      .filter((t): t is BoardTile => Boolean(t && t.ownerId === player.id && t.type === 'grot'))
      .map((t) => t.key);
    if (caves.length > 1 && !player.isAi) {
      state.pendingPrompt = {
        kind: 'mureen_cave',
        playerId: player.id,
        hazard,
        sourceTileKey,
        caveTileKeys: caves,
      };
      return;
    }
    const targetKey = caves.length >= 1 ? caves[0] : sourceTileKey;
    const redirectedReason = caves.length >= 1 ? 'mureen_cave' : undefined;
    state.activeHazards.push({
      cardId: hazard.id,
      markerNumber: hazard.markerNumber,
      type: hazard.type,
      causedByPlayerId: player.id,
      tileKey: targetKey,
    });
    const label = caves.length >= 1 ? 'aangrenzende Grot' : TILE_META[state.tiles[targetKey].type].label;
    addLog(state, player.id, `Gevaar #${String(hazard.markerNumber).padStart(2, '0')} Mureen verschijnt op ${label}!`);
    if (fromManualDraw && !player.isAi) {
      state.pendingPrompt = {
        kind: 'hazard_reveal',
        playerId: player.id,
        hazard,
        sourceTileKey,
        placedTileKey: targetKey,
        redirectedReason,
      };
    }
    return;
  }

  if (hazard.type === 'visnet') {
    // Prototype 1.1 (§11.5): prefer own tile with >=1 truly healthy coral and NO active Visnet
    const candidates = Object.values(state.tiles)
      .filter(
        (t) =>
          t.ownerId === player.id &&
          getTrulyHealthyCorals(t).length > 0 &&
          !hasActiveHazardType(state, t.key, 'visnet'),
      )
      .map((t) => t.key);

    if (candidates.length > 1 && !player.isAi) {
      state.pendingPrompt = {
        kind: 'visnet_target',
        playerId: player.id,
        hazard,
        sourceTileKey,
        candidateTileKeys: candidates,
      };
      return;
    }
    const targetKey = candidates.length >= 1 ? candidates[0] : sourceTileKey;
    const redirectedReason = targetKey !== sourceTileKey ? 'visnet_target' : undefined;
    state.activeHazards.push({
      cardId: hazard.id,
      markerNumber: hazard.markerNumber,
      type: 'visnet',
      causedByPlayerId: player.id,
      tileKey: targetKey,
    });
    addLog(
      state,
      player.id,
      `Gevaar #${String(hazard.markerNumber).padStart(2, '0')} Verloren Visnet strijkt neer op ${TILE_META[state.tiles[targetKey].type].label}!`,
    );
    if (fromManualDraw && !player.isAi) {
      // Wait to trigger Visnet damage until the player acknowledges the revealed card
      state.pendingPrompt = {
        kind: 'hazard_reveal',
        playerId: player.id,
        hazard,
        sourceTileKey,
        placedTileKey: targetKey,
        redirectedReason,
      };
      return;
    }
    triggerVisnetDamage(state, player, targetKey, 'after_explore');
    return;
  }

  // Sidderaal, Inktwolk, Rifhaai land on the newly discovered tile
  state.activeHazards.push({
    cardId: hazard.id,
    markerNumber: hazard.markerNumber,
    type: hazard.type,
    causedByPlayerId: player.id,
    tileKey: sourceTileKey,
  });
  addLog(
    state,
    player.id,
    `Gevaar #${String(hazard.markerNumber).padStart(2, '0')} ${HAZARD_META[hazard.type].shortName} verschijnt op ${TILE_META[state.tiles[sourceTileKey].type].label}!`,
  );
  if (fromManualDraw && !player.isAi) {
    state.pendingPrompt = {
      kind: 'hazard_reveal',
      playerId: player.id,
      hazard,
      sourceTileKey,
      placedTileKey: sourceTileKey,
    };
  }
}

function triggerHazardIfNeeded(
  state: RifrijkState,
  player: RifrijkPlayer,
  tileKey: string,
): void {
  const tile = state.tiles[tileKey];
  if (!tile || !TILE_META[tile.type].hasHazard) return;
  if (!player.isAi) {
    // §10: Human players explicitly draw the hazard card after resolving the discovery bonus
    state.pendingPrompt = {
      kind: 'hazard_draw',
      playerId: player.id,
      tileKey,
    };
    return;
  }
  const hazard = drawHazardCardInternal(state);
  if (!hazard) {
    addLog(state, null, 'Alle 20 gevaren liggen al actief op het bord — geen nieuw gevaar.');
    return;
  }
  placeHazardFromCard(state, player, hazard, tileKey, false);
}

function consumeActionAndMaybeAdvance(state: RifrijkState): void {
  if (state.pendingPrompt || state.phase === 'finished') return;
  const player = getActivePlayer(state);

  // Check race end trigger immediately when 7th fish attracted (round still finishes!)
  if (getPlayerFishCount(state, player.id) >= RACE_END_FISH_COUNT && !state.endTriggeredBy) {
    state.endTriggeredBy = 'seven_fish';
    addLog(state, player.id, `${player.name} heeft zijn 7e vis aangetrokken! Dit is de laatste ronde.`);
  }
  if (state.tileDeck.length === 0 && !state.endTriggeredBy) {
    state.endTriggeredBy = 'deck_empty';
    addLog(state, null, 'De gedekte oceaantegelstapel is leeg! Dit is de laatste ronde.');
  }

  state.actionsLeft -= 1;
  if (state.actionsLeft > 0) return;

  // End of turn hand limits (§7 Step 3)
  enforceHandLimitsAndAdvance(state);
}

function enforceHandLimitsAndAdvance(state: RifrijkState): void {
  const player = getActivePlayer(state);
  if (player.handFish.length > MAX_FISH_HAND) {
    if (player.isAi) {
      while (player.handFish.length > MAX_FISH_HAND) {
        const drop = player.handFish.pop()!;
        state.fishDeck.push(drop);
      }
    } else {
      state.pendingPrompt = {
        kind: 'discard_fish',
        playerId: player.id,
        excessCount: player.handFish.length - MAX_FISH_HAND,
      };
      return;
    }
  }
  if (player.handActions.length > MAX_ACTION_HAND) {
    if (player.isAi) {
      while (player.handActions.length > MAX_ACTION_HAND) {
        const drop = player.handActions.pop()!;
        state.actionDiscard.push(drop);
      }
    } else {
      state.pendingPrompt = {
        kind: 'discard_action',
        playerId: player.id,
        excessCount: player.handActions.length - MAX_ACTION_HAND,
      };
      return;
    }
  }
  advanceToNextTurn(state);
}

function advanceToNextTurn(state: RifrijkState): void {
  const nextIndex = (state.turnIndex + 1) % state.players.length;
  const roundComplete = nextIndex === state.startPlayerIndex;

  if (roundComplete) {
    // End of round checks (§7 v1.1)
    const someoneHasSeven = state.players.some(
      (p) => getPlayerFishCount(state, p.id) >= RACE_END_FISH_COUNT,
    );
    if (someoneHasSeven) {
      finishGame(state, 'seven_fish');
      return;
    }
    if (state.tileDeck.length === 0) {
      finishGame(state, 'deck_empty');
      return;
    }

    // Auto-discard 3 (2–3p) or 4 (4p) tiles from face-down deck
    const discardCount = Math.min(getAutoDiscardCount(state.players.length), state.tileDeck.length);
    if (discardCount > 0) {
      state.tileDeck.splice(0, discardCount);
      state.discardedTilesCount += discardCount;
      addLog(state, null, `Einde ronde ${state.round}: ${discardCount} gedekte tegel(s) afgelegd.`);
    }
    if (state.tileDeck.length === 0) {
      finishGame(state, 'deck_empty');
      return;
    }
    state.round += 1;
  }

  state.turnIndex = nextIndex;
  state.actionsLeft = 2;

  // Step 1 of new turn: expire temporary effects caused by the newly active player
  const active = getActivePlayer(state);
  const expired = state.activeHazards.filter(
    (h) =>
      h.causedByPlayerId === active.id &&
      (h.type === 'sidderaal' || h.type === 'inktwolk'),
  );
  if (expired.length > 0) {
    state.activeHazards = state.activeHazards.filter((h) => !expired.includes(h));
    state.hazardDiscard.push(
      ...expired.map((h) => ({ id: h.cardId, markerNumber: h.markerNumber, type: h.type })),
    );
    addLog(state, active.id, `${expired.length} tijdelijk gevaar van ${active.name} is verlopen.`);
  }
  if (active.shieldTileKey) {
    active.shieldTileKey = null;
    addLog(state, active.id, `Beschermde Zone van ${active.name} is verlopen.`);
  }
  syncPapegaaivisTargets(state, active.id);
}

function finishGame(state: RifrijkState, reason: GameEndReason): void {
  // §16: remove all temporary effects before scoring
  const temps = state.activeHazards.filter((h) => h.type === 'sidderaal' || h.type === 'inktwolk');
  if (temps.length > 0) {
    state.activeHazards = state.activeHazards.filter(
      (h) => h.type !== 'sidderaal' && h.type !== 'inktwolk',
    );
    state.hazardDiscard.push(
      ...temps.map((h) => ({ id: h.cardId, markerNumber: h.markerNumber, type: h.type })),
    );
  }
  for (const p of state.players) {
    p.shieldTileKey = null;
    syncPapegaaivisTargets(state, p.id);
  }

  state.phase = 'finished';
  state.endReason = reason;
  state.pendingPrompt = null;
  const scores = computeFinalScores(state);
  state.finalScores = scores;
  state.winnerIds = scores.filter((s) => s.isWinner).map((s) => s.playerId);
  const winners = scores.filter((s) => s.isWinner).map((s) => s.playerName).join(' & ');
  addLog(
    state,
    null,
    `Speleinde (${reason === 'seven_fish' ? '7e vis aangetrokken' : 'tegelstapel leeg'})! Winnaar: ${winners}.`,
  );
}

export function computeFinalScores(state: RifrijkState): ScoreBreakdown[] {
  const anyActiveHazardOnBoard = state.activeHazards.length > 0;

  // Pre-compute raw stats per player
  const raw = state.players.map((p) => {
    const ownedTiles = getPlayerTiles(state, p.id);
    const covered = getCoveredCoralIdSet(state, p.id);
    const playerHasActiveHazard = state.activeHazards.some(
      (h) => state.tiles[h.tileKey]?.ownerId === p.id,
    );

    const attractedFishTiles = ownedTiles.filter((t) => t.fish !== null);
    const commonFishCount = attractedFishTiles.filter((t) => t.fish!.category === 'gewoon').length;
    const rareFishCount = attractedFishTiles.filter((t) => t.fish!.category === 'zeldzaam').length;

    const healthyColors = new Set<CoralColor>();
    let totalDamageMarkers = 0;
    let unprotectedDamagedCount = 0;
    for (const t of ownedTiles) {
      for (const c of t.corals) {
        if (c.damaged) {
          totalDamageMarkers += 1;
          if (!covered.has(c.id)) {
            unprotectedDamagedCount += 1;
          } else {
            healthyColors.add(c.color);
          }
        } else {
          healthyColors.add(c.color);
        }
      }
    }

    const fishDetails: FishScoreDetail[] = [];
    let fishBaseTotal = 0;
    let fishBonusTotal = 0;

    for (const t of attractedFishTiles) {
      const f = t.fish!;
      let penalty = 0;
      if (f.category === 'gewoon') {
        if (hasActiveHazardType(state, t.key, 'mureen')) penalty += 2;
        if (t.type === 'open_water' && hasActiveHazardType(state, t.key, 'rifhaai')) penalty += 1;
      }
      const effectiveBase = Math.max(0, f.basePoints - penalty);
      let endBonus = 0;
      let endBonusReason: string | null = null;
      if (f.species === 'clownvis' && !playerHasActiveHazard) {
        endBonus = 1;
        endBonusReason = 'Geen actief gevaar in reservaat';
      } else if (f.species === 'kardinaalbaars' && commonFishCount >= 2) {
        endBonus = 1;
        endBonusReason = '≥1 andere gewone vis';
      } else if (f.species === 'mandarijnvis' && healthyColors.size >= 3) {
        endBonus = 1;
        endBonusReason = '≥3 gezonde koraalkleuren';
      } else if (f.species === 'koraalduivel' && anyActiveHazardOnBoard) {
        endBonus = 1;
        endBonusReason = 'Actief gevaar op het bord';
      } else if (f.species === 'adelaarsrog' && totalDamageMarkers === 0) {
        endBonus = 2;
        endBonusReason = 'Geen enkele schademarker in reservaat';
      }
      fishDetails.push({
        fishId: f.id,
        species: f.species,
        category: f.category,
        tileKey: t.key,
        base: f.basePoints,
        hazardPenalty: penalty,
        effectiveBase,
        endBonus,
        endBonusReason,
      });
      fishBaseTotal += effectiveBase;
      fishBonusTotal += endBonus;
    }

    const diversityBonus = healthyColors.size >= 4 ? 5 : healthyColors.size === 3 ? 3 : 0;
    const largestReefSize = getLargestHealthyReefSize(state.tiles, p.id, covered);
    const activeVisnetCount = state.activeHazards.filter(
      (h) => h.type === 'visnet' && state.tiles[h.tileKey]?.ownerId === p.id,
    ).length;

    return {
      player: p,
      fishDetails,
      fishBaseTotal,
      fishBonusTotal,
      healthyColorCount: healthyColors.size,
      diversityBonus,
      largestReefSize,
      rareFishCount,
      netRemovalBonus: p.savedNetRemovalPoints,
      unprotectedDamagedCount,
      damagePenalty: unprotectedDamagedCount,
      activeVisnetCount,
      visnetPenalty: activeVisnetCount * 2,
      totalFishCount: attractedFishTiles.length,
      totalDamageMarkers,
    };
  });

  // Largest healthy reef (+4 / tied +2, 0 if max === 0)
  const maxReef = Math.max(0, ...raw.map((r) => r.largestReefSize));
  const reefLeaders = raw.filter((r) => maxReef > 0 && r.largestReefSize === maxReef).length;

  // Most rare fish (+4 / tied +2, 0 if max === 0)
  const maxRare = Math.max(0, ...raw.map((r) => r.rareFishCount));
  const rareLeaders = raw.filter((r) => maxRare > 0 && r.rareFishCount === maxRare).length;

  const list: ScoreBreakdown[] = raw.map((r) => {
    const largestReefBonus =
      maxReef > 0 && r.largestReefSize === maxReef ? (reefLeaders > 1 ? 2 : 4) : 0;
    const mostRareFishBonus =
      maxRare > 0 && r.rareFishCount === maxRare ? (rareLeaders > 1 ? 2 : 4) : 0;
    const total =
      r.fishBaseTotal +
      r.fishBonusTotal +
      r.diversityBonus +
      largestReefBonus +
      mostRareFishBonus +
      r.netRemovalBonus -
      r.damagePenalty -
      r.visnetPenalty;
    return {
      playerId: r.player.id,
      playerName: r.player.name,
      color: r.player.color,
      fishDetails: r.fishDetails,
      fishBaseTotal: r.fishBaseTotal,
      fishBonusTotal: r.fishBonusTotal,
      healthyColorCount: r.healthyColorCount,
      diversityBonus: r.diversityBonus,
      largestReefSize: r.largestReefSize,
      largestReefBonus,
      rareFishCount: r.rareFishCount,
      mostRareFishBonus,
      netRemovalBonus: r.netRemovalBonus,
      unprotectedDamagedCount: r.unprotectedDamagedCount,
      damagePenalty: r.damagePenalty,
      activeVisnetCount: r.activeVisnetCount,
      visnetPenalty: r.visnetPenalty,
      total,
      totalFishCount: r.totalFishCount,
      totalDamageMarkers: r.totalDamageMarkers,
      rank: 1,
      isWinner: false,
    };
  });

  // Sort by §18 tiebreakers
  const cmp = (a: ScoreBreakdown, b: ScoreBreakdown) => {
    if (b.total !== a.total) return b.total - a.total;
    if (b.rareFishCount !== a.rareFishCount) return b.rareFishCount - a.rareFishCount;
    if (b.totalFishCount !== a.totalFishCount) return b.totalFishCount - a.totalFishCount;
    return a.totalDamageMarkers - b.totalDamageMarkers;
  };
  list.sort(cmp);
  list.forEach((item, idx) => {
    if (idx === 0) {
      item.rank = 1;
      item.isWinner = true;
    } else if (cmp(list[0], item) === 0) {
      item.rank = 1;
      item.isWinner = true;
    } else {
      item.rank = cmp(list[idx - 1], item) === 0 ? list[idx - 1].rank : idx + 1;
    }
  });
  return list;
}

export function setPapegaaivisTargets(
  state: RifrijkState,
  playerId: string,
  coralIds: string[],
): RifrijkState {
  const next = cloneState(state);
  const player = getPlayerById(next, playerId);
  if (!player) return state;
  const capacity = getPlayerPapegaaivisCount(next, playerId);
  const validIds: string[] = [];
  for (const id of coralIds) {
    if (validIds.length >= capacity || validIds.includes(id)) continue;
    const exists = Object.values(next.tiles).some(
      (t) => t.ownerId === playerId && t.corals.some((c) => c.id === id && c.damaged),
    );
    if (exists) validIds.push(id);
  }
  player.papegaaivisTargets = validIds;
  return next;
}

export function applyMove(state: RifrijkState, move: RifrijkMove): {
  state: RifrijkState;
  error?: string;
} {
  if (state.phase === 'finished') return { state, error: 'Het spel is al afgelopen.' };
  if (state.pendingPrompt) return { state, error: 'Rond eerst de openstaande keuze af.' };

  const next = cloneState(state);
  const player = getActivePlayer(next);

  switch (move.type) {
    case 'explore': {
      if (player.discoveredCount >= MAX_DISCOVERED_TILES_PER_PLAYER) {
        return { state, error: 'Maximaal 10 ontdekte oceaantegels bereikt.' };
      }
      const validCoords = getValidExploreCoords(next.tiles, player.id);
      if (!validCoords.some((c) => c.q === move.q && c.r === move.r)) {
        return { state, error: 'Tegel moet grenzen aan een eigen tegel.' };
      }
      let tileDef: OceanTileDef | undefined;
      if (move.source === 'open') {
        const idx = next.openOffer.findIndex((t) => t.id === move.tileId);
        if (idx === -1) return { state, error: 'Gekozen open tegel niet beschikbaar.' };
        [tileDef] = next.openOffer.splice(idx, 1);
      } else {
        tileDef = next.tileDeck.shift();
        if (!tileDef) return { state, error: 'De gedekte tegelstapel is leeg.' };
      }

      const key = hexKey(move.q, move.r);
      next.tiles[key] = {
        key,
        q: move.q,
        r: move.r,
        tileId: tileDef.id,
        tileNumber: tileDef.number,
        type: tileDef.type,
        ownerId: player.id,
        corals: [],
        fish: null,
      };
      player.discoveredCount += 1;
      addLog(
        next,
        player.id,
        `${player.name} ontdekt ${TILE_META[tileDef.type].label} (#${String(tileDef.number).padStart(2, '0')}).`,
      );

      // Resolve discovery bonus, then hazard
      if (tileDef.type === 'ondiep_rif') {
        const anyLeft = CORAL_COLORS.some((c) => next.coralSupply[c] > 0);
        if (anyLeft) {
          next.pendingPrompt = {
            kind: 'ondiep_bonus',
            playerId: player.id,
            tileKey: key,
            triggerHazard: false,
          };
          return { state: next };
        }
      } else if (tileDef.type === 'zeewierbos') {
        if (next.coralSupply.purple > 0 || next.coralSupply.yellow > 0) {
          next.pendingPrompt = {
            kind: 'zeewierbos_bonus',
            playerId: player.id,
            tileKey: key,
            triggerHazard: false,
          };
          return { state: next };
        }
      } else if (tileDef.type === 'diep_rif') {
        if (next.fishDeck.length > 0) {
          const peeked = next.fishDeck.shift()!;
          next.pendingPrompt = {
            kind: 'diep_peek',
            playerId: player.id,
            tileKey: key,
            peekedCard: peeked,
            triggerHazard: true,
          };
          return { state: next };
        }
      } else if (tileDef.type === 'scheepswrak') {
        const drawn = drawActionCardInternal(next, player);
        if (drawn) {
          addLog(next, player.id, `${player.name} trekt actiekaart ${ACTION_META[drawn.type].name}.`);
        }
      } else if (tileDef.type === 'stromingsroute') {
        const canTake = CORAL_COLORS.some((c) => next.coralSupply[c] > 0);
        const canBuild =
          CORAL_COLORS.some((c) => player.supply[c] > 0) &&
          Object.values(next.tiles).some(
            (t) =>
              t.ownerId === player.id &&
              !isTileVisnetBlocked(next, t.key) &&
              t.corals.length < MAX_CORAL_PER_TILE,
          );
        if (canTake || canBuild) {
          next.pendingPrompt = {
            kind: 'stromingsroute_bonus',
            playerId: player.id,
            tileKey: key,
            triggerHazard: false,
          };
          return { state: next };
        }
      }

      if (tileDef.hasHazard) {
        triggerHazardIfNeeded(next, player, key);
      }
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'collect_coral': {
      if (move.colors.length < 1 || move.colors.length > 2) {
        return { state, error: 'Kies 1 of 2 koralen.' };
      }
      const need: Record<CoralColor, number> = { red: 0, blue: 0, yellow: 0, purple: 0 };
      for (const c of move.colors) need[c] += 1;
      for (const c of CORAL_COLORS) {
        if (need[c] > next.coralSupply[c]) {
          return { state, error: `Niet genoeg ${c} koraal in voorraad.` };
        }
      }
      for (const c of move.colors) {
        next.coralSupply[c] -= 1;
        player.supply[c] += 1;
      }
      addLog(next, player.id, `${player.name} verzamelt ${move.colors.length} koraal.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'build_coral': {
      if (move.placements.length < 1 || move.placements.length > 2) {
        return { state, error: 'Plaats 1 of 2 koralen.' };
      }
      const spend: Record<CoralColor, number> = { red: 0, blue: 0, yellow: 0, purple: 0 };
      const addedPerTile: Record<string, number> = {};
      for (const pl of move.placements) {
        const tile = next.tiles[pl.tileKey];
        if (!tile || tile.ownerId !== player.id) {
          return { state, error: 'Je mag alleen bouwen op eigen tegels.' };
        }
        if (isTileVisnetBlocked(next, pl.tileKey)) {
          return { state, error: 'Actief Visnet blokkeert bouwen op deze tegel.' };
        }
        spend[pl.color] += 1;
        addedPerTile[pl.tileKey] = (addedPerTile[pl.tileKey] ?? 0) + 1;
        if (tile.corals.length + addedPerTile[pl.tileKey] > MAX_CORAL_PER_TILE) {
          return { state, error: 'Maximaal 4 koralen per tegel.' };
        }
      }
      for (const c of CORAL_COLORS) {
        if (spend[c] > player.supply[c]) {
          return { state, error: 'Niet genoeg koraal in je losse voorraad.' };
        }
      }
      for (const pl of move.placements) {
        player.supply[pl.color] -= 1;
        next.tiles[pl.tileKey].corals.push({
          id: `coral_${next.nextCoralSeq++}`,
          color: pl.color,
          damaged: false,
        });
      }
      addLog(next, player.id, `${player.name} bouwt ${move.placements.length} koraal.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'attract_fish': {
      let fish: FishCard | undefined;
      if (move.source === 'market') {
        const idx = next.fishMarket.findIndex((f) => f.id === move.fishId);
        if (idx === -1) return { state, error: 'Vis niet in markt.' };
        fish = next.fishMarket[idx];
      } else {
        const idx = player.handFish.findIndex((f) => f.id === move.fishId);
        if (idx === -1) return { state, error: 'Vis niet in hand.' };
        fish = player.handFish[idx];
      }
      const check = canPlaceFishOnTile(next, player.id, fish, move.tileKey);
      if (!check.ok) return { state, error: check.reason };

      if (move.source === 'market') {
        next.fishMarket = next.fishMarket.filter((f) => f.id !== fish!.id);
        refillFishMarket(next);
      } else {
        player.handFish = player.handFish.filter((f) => f.id !== fish!.id);
      }
      next.tiles[move.tileKey].fish = fish;
      if (fish.species === 'papegaaivis') {
        syncPapegaaivisTargets(next, player.id);
      }
      addLog(
        next,
        player.id,
        `${player.name} trekt ${FISH_META[fish.species].name} (+${fish.basePoints}) aan!`,
      );
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'reserve_fish': {
      if (player.handFish.length >= MAX_FISH_HAND) {
        return { state, error: 'Handlimiet van 3 gereserveerde vissen bereikt.' };
      }
      const idx = next.fishMarket.findIndex((f) => f.id === move.fishId);
      if (idx === -1) return { state, error: 'Vis niet in markt.' };
      const [fish] = next.fishMarket.splice(idx, 1);
      player.handFish.push(fish);
      refillFishMarket(next);
      addLog(next, player.id, `${player.name} reserveert ${FISH_META[fish.species].name}.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'draw_action': {
      const drawn = drawActionCardInternal(next, player);
      if (!drawn) return { state, error: 'Geen actiekaarten meer over.' };
      addLog(next, player.id, `${player.name} trekt een actiekaart.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'play_action': {
      const idx = player.handActions.findIndex((a) => a.id === move.cardId);
      if (idx === -1) return { state, error: 'Actiekaart niet in hand.' };
      const card = player.handActions[idx];
      if (!canPlayActionCard(next, player.id, card.type)) {
        return { state, error: 'Geen geldig doel voor deze actiekaart.' };
      }

      if (card.type === 'rifherstel') {
        const ids = (move.coralIds ?? []).slice(0, 2);
        if (ids.length === 0) return { state, error: 'Kies minstens 1 beschadigd koraal.' };
        let repaired = 0;
        for (const cid of ids) {
          for (const t of Object.values(next.tiles)) {
            if (t.ownerId !== player.id || isTileVisnetBlocked(next, t.key)) continue;
            const c = t.corals.find((piece) => piece.id === cid && piece.damaged);
            if (c && removeDamageFromCoral(next, c)) {
              repaired += 1;
            }
          }
        }
        if (repaired === 0) return { state, error: 'Geen geldig beschadigd koraal gekozen.' };
        player.handActions.splice(idx, 1);
        next.actionDiscard.push(card);
        syncPapegaaivisTargets(next, player.id);
        addLog(next, player.id, `${player.name} speelt Rifherstel (${repaired} hersteld).`);
        consumeActionAndMaybeAdvance(next);
        return { state: next };
      }

      if (card.type === 'beschermde_zone') {
        if (!move.tileKey || next.tiles[move.tileKey]?.ownerId !== player.id) {
          return { state, error: 'Kies 1 eigen tegel om te beschermen.' };
        }
        player.shieldTileKey = move.tileKey;
        player.handActions.splice(idx, 1);
        next.actionDiscard.push(card);
        addLog(
          next,
          player.id,
          `${player.name} speelt Beschermde Zone op ${TILE_META[next.tiles[move.tileKey].type].label}.`,
        );
        consumeActionAndMaybeAdvance(next);
        return { state: next };
      }

      if (card.type === 'planktonbloei') {
        const drawn = next.fishDeck.splice(0, 2);
        if (drawn.length === 0) return { state, error: 'Visstapel is leeg.' };
        player.handActions.splice(idx, 1);
        next.actionDiscard.push(card);
        if (drawn.length === 1) {
          player.handFish.push(drawn[0]);
          addLog(next, player.id, `${player.name} speelt Planktonbloei (+${FISH_META[drawn[0].species].name}).`);
          consumeActionAndMaybeAdvance(next);
          return { state: next };
        }
        next.pendingPrompt = {
          kind: 'planktonbloei',
          playerId: player.id,
          drawn,
        };
        return { state: next };
      }

      if (card.type === 'sterke_stroming') {
        const hz = next.activeHazards.find((h) => h.cardId === move.hazardCardId);
        if (!hz) return { state, error: 'Kies een actief gevaar.' };
        const validTargets = getMoveHazardTargets(next, hz.cardId);
        if (!move.targetTileKey || !validTargets.includes(move.targetTileKey)) {
          return { state, error: 'Ongeldige doeltegel (moet aangrenzend, niet-neutraal en zonder gevaar zijn).' };
        }
        hz.tileKey = move.targetTileKey;
        player.handActions.splice(idx, 1);
        next.actionDiscard.push(card);
        addLog(
          next,
          player.id,
          `${player.name} verplaatst ${HAZARD_META[hz.type].shortName} #${String(hz.markerNumber).padStart(2, '0')} met Sterke Stroming.`,
        );
        if (hz.type === 'visnet') {
          const targetTile = next.tiles[move.targetTileKey];
          const targetOwner = targetTile.ownerId ? getPlayerById(next, targetTile.ownerId) : undefined;
          if (targetOwner) {
            triggerVisnetDamage(next, targetOwner, move.targetTileKey, 'after_action');
          }
        }
        if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
        return { state: next };
      }

      if (card.type === 'net_verwijderen') {
        const hzIdx = next.activeHazards.findIndex(
          (h) => h.cardId === move.hazardCardId && h.type === 'visnet',
        );
        if (hzIdx === -1) return { state, error: 'Kies een actief Visnet.' };
        const [hz] = next.activeHazards.splice(hzIdx, 1);
        next.hazardDiscard.push({ id: hz.cardId, markerNumber: hz.markerNumber, type: hz.type });
        player.handActions.splice(idx, 1);
        const tile = next.tiles[hz.tileKey];
        if (tile?.fish) {
          player.savedNetRemovalPoints += 1;
          addLog(
            next,
            player.id,
            `${player.name} verwijdert Visnet op een visteget (+1 bonuspunt bewaard!).`,
          );
        } else {
          next.actionDiscard.push(card);
          addLog(next, player.id, `${player.name} verwijdert Visnet.`);
        }
        consumeActionAndMaybeAdvance(next);
        return { state: next };
      }
      return { state, error: 'Onbekende actiekaart.' };
    }

    case 'remove_hazard': {
      const hzIdx = next.activeHazards.findIndex((h) => h.cardId === move.hazardCardId);
      if (hzIdx === -1) return { state, error: 'Gevaar niet gevonden.' };
      const [hz] = next.activeHazards.splice(hzIdx, 1);
      next.hazardDiscard.push({ id: hz.cardId, markerNumber: hz.markerNumber, type: hz.type });
      addLog(
        next,
        player.id,
        `${player.name} bestrijdt ${HAZARD_META[hz.type].shortName} #${String(hz.markerNumber).padStart(2, '0')}.`,
      );
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'repair_coral': {
      let fixed = false;
      for (const t of Object.values(next.tiles)) {
        if (t.ownerId !== player.id) continue;
        const c = t.corals.find((piece) => piece.id === move.coralId && piece.damaged);
        if (!c) continue;
        if (isTileVisnetBlocked(next, t.key)) {
          return { state, error: 'Actief Visnet blokkeert herstel op deze tegel.' };
        }
        fixed = removeDamageFromCoral(next, c);
        break;
      }
      if (!fixed) return { state, error: 'Beschadigd koraal niet gevonden.' };
      syncPapegaaivisTargets(next, player.id);
      addLog(next, player.id, `${player.name} herstelt 1 beschadigd koraal.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'trade_coral': {
      if (move.give === move.receive) return { state, error: 'Kies een andere kleur om te ontvangen.' };
      if (player.supply[move.give] < 2) return { state, error: 'Je hebt 2 gelijke losse koralen nodig.' };
      if (next.coralSupply[move.receive] < 1) return { state, error: 'Die kleur is niet meer in de voorraad.' };
      player.supply[move.give] -= 2;
      next.coralSupply[move.give] += 2;
      next.coralSupply[move.receive] -= 1;
      player.supply[move.receive] += 1;
      addLog(next, player.id, `${player.name} ruilt 2 ${move.give} → 1 ${move.receive}.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }

    case 'pass': {
      addLog(next, player.id, `${player.name} past.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
  }
}

export type PromptResolution =
  | { kind: 'pick_coral'; color: CoralColor }
  | { kind: 'diep_peek'; position: 'top' | 'bottom' }
  | { kind: 'stromingsroute_take'; color: CoralColor }
  | { kind: 'stromingsroute_build'; color: CoralColor; tileKey: string }
  | { kind: 'stromingsroute_skip' }
  | { kind: 'draw_hazard' }
  | { kind: 'confirm_hazard_reveal' }
  | { kind: 'mureen_cave'; tileKey: string }
  | { kind: 'visnet_target'; tileKey: string }
  | { kind: 'visnet_damage'; coralId: string }
  | { kind: 'planktonbloei'; keepFishId: string }
  | { kind: 'discard_fish'; fishId: string }
  | { kind: 'discard_action'; cardId: string };

export function resolvePrompt(state: RifrijkState, resolution: PromptResolution): {
  state: RifrijkState;
  error?: string;
} {
  const prompt = state.pendingPrompt;
  if (!prompt) return { state, error: 'Geen openstaande keuze.' };
  const next = cloneState(state);
  const player = getPlayerById(next, prompt.playerId)!;

  switch (prompt.kind) {
    case 'ondiep_bonus': {
      if (resolution.kind !== 'pick_coral') return { state, error: 'Kies 1 koraal.' };
      if (next.coralSupply[resolution.color] <= 0) return { state, error: 'Kleur is op.' };
      next.coralSupply[resolution.color] -= 1;
      player.supply[resolution.color] += 1;
      next.pendingPrompt = null;
      addLog(next, player.id, `Ondiep rif bonus: +1 ${resolution.color} koraal.`);
      if (prompt.triggerHazard) triggerHazardIfNeeded(next, player, prompt.tileKey);
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'zeewierbos_bonus': {
      if (resolution.kind !== 'pick_coral') return { state, error: 'Kies paars of geel.' };
      if (resolution.color !== 'purple' && resolution.color !== 'yellow') {
        return { state, error: 'Zeewierbos geeft alleen paars of geel.' };
      }
      if (next.coralSupply[resolution.color] <= 0) return { state, error: 'Kleur is op.' };
      next.coralSupply[resolution.color] -= 1;
      player.supply[resolution.color] += 1;
      next.pendingPrompt = null;
      addLog(next, player.id, `Zeewierbos bonus: +1 ${resolution.color} koraal.`);
      if (prompt.triggerHazard) triggerHazardIfNeeded(next, player, prompt.tileKey);
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'diep_peek': {
      if (resolution.kind !== 'diep_peek') return { state, error: 'Kies boven- of onderop.' };
      if (resolution.position === 'top') {
        next.fishDeck.unshift(prompt.peekedCard);
      } else {
        next.fishDeck.push(prompt.peekedCard);
      }
      next.pendingPrompt = null;
      addLog(next, player.id, `Diep rif: bekeken viskaart ${resolution.position === 'top' ? 'bovenop' : 'onderop'} teruggelegd.`);
      if (prompt.triggerHazard) triggerHazardIfNeeded(next, player, prompt.tileKey);
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'stromingsroute_bonus': {
      if (resolution.kind === 'stromingsroute_take') {
        if (next.coralSupply[resolution.color] <= 0) return { state, error: 'Kleur is op.' };
        next.coralSupply[resolution.color] -= 1;
        player.supply[resolution.color] += 1;
        next.pendingPrompt = null;
        addLog(next, player.id, `Stromingsroute bonus: +1 ${resolution.color} koraal genomen.`);
      } else if (resolution.kind === 'stromingsroute_build') {
        const tile = next.tiles[resolution.tileKey];
        if (!tile || tile.ownerId !== player.id) return { state, error: 'Alleen op eigen tegel.' };
        if (isTileVisnetBlocked(next, resolution.tileKey)) {
          return { state, error: 'Actief Visnet blokkeert bouwen.' };
        }
        if (tile.corals.length >= MAX_CORAL_PER_TILE) return { state, error: 'Tegel is vol.' };
        if (player.supply[resolution.color] <= 0) return { state, error: 'Geen koraal in voorraad.' };
        player.supply[resolution.color] -= 1;
        tile.corals.push({
          id: `coral_${next.nextCoralSeq++}`,
          color: resolution.color,
          damaged: false,
        });
        next.pendingPrompt = null;
        addLog(next, player.id, `Stromingsroute bonus: 1 ${resolution.color} koraal gebouwd.`);
      } else if (resolution.kind === 'stromingsroute_skip') {
        next.pendingPrompt = null;
      } else {
        return { state, error: 'Ongeldige bonuskeuze.' };
      }
      if (prompt.triggerHazard) triggerHazardIfNeeded(next, player, prompt.tileKey);
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'hazard_draw': {
      if (resolution.kind !== 'draw_hazard') return { state, error: 'Trek eerst een gevaarkaart.' };
      next.pendingPrompt = null;
      const hazard = drawHazardCardInternal(next);
      if (!hazard) {
        addLog(next, null, 'Alle 20 gevaren liggen al actief op het bord — geen nieuw gevaar.');
        if (!player.isAi) {
          next.pendingPrompt = {
            kind: 'hazard_reveal',
            playerId: player.id,
            hazard: null,
            sourceTileKey: prompt.tileKey,
            placedTileKey: null,
            allActive: true,
          };
        } else {
          consumeActionAndMaybeAdvance(next);
        }
        return { state: next };
      }
      placeHazardFromCard(next, player, hazard, prompt.tileKey, true);
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'hazard_reveal': {
      if (resolution.kind !== 'confirm_hazard_reveal') {
        return { state, error: 'Bevestig het gevaar om verder te gaan.' };
      }
      next.pendingPrompt = null;
      if (prompt.hazard?.type === 'visnet' && prompt.placedTileKey) {
        triggerVisnetDamage(next, player, prompt.placedTileKey, 'after_explore');
      }
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'mureen_cave': {
      if (resolution.kind !== 'mureen_cave' || !prompt.caveTileKeys.includes(resolution.tileKey)) {
        return { state, error: 'Kies een aangrenzende eigen Grot.' };
      }
      next.activeHazards.push({
        cardId: prompt.hazard.id,
        markerNumber: prompt.hazard.markerNumber,
        type: 'mureen',
        causedByPlayerId: player.id,
        tileKey: resolution.tileKey,
      });
      next.pendingPrompt = null;
      addLog(next, player.id, `Mureen #${String(prompt.hazard.markerNumber).padStart(2, '0')} geplaatst in gekozen Grot.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'visnet_target': {
      if (
        resolution.kind !== 'visnet_target' ||
        !prompt.candidateTileKeys.includes(resolution.tileKey)
      ) {
        return { state, error: 'Kies een geldige doeltegel voor het Visnet.' };
      }
      next.activeHazards.push({
        cardId: prompt.hazard.id,
        markerNumber: prompt.hazard.markerNumber,
        type: 'visnet',
        causedByPlayerId: player.id,
        tileKey: resolution.tileKey,
      });
      next.pendingPrompt = null;
      addLog(
        next,
        player.id,
        `Verloren Visnet #${String(prompt.hazard.markerNumber).padStart(2, '0')} geplaatst op ${TILE_META[next.tiles[resolution.tileKey].type].label}.`,
      );
      triggerVisnetDamage(next, player, resolution.tileKey, 'after_explore');
      if (!next.pendingPrompt) consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'visnet_damage': {
      if (resolution.kind !== 'visnet_damage') return { state, error: 'Kies een gezond koraal.' };
      const tile = next.tiles[prompt.tileKey];
      const coral = tile?.corals.find((c) => c.id === resolution.coralId && !c.damaged);
      if (!coral) return { state, error: 'Kies een onbeschadigd koraal op die tegel.' };
      applyDamageToCoral(next, coral);
      syncPapegaaivisTargets(next, player.id);
      const stillHealthy = getTrulyHealthyCorals(tile).length;
      const left = prompt.remaining - 1;
      if (left > 0 && stillHealthy > 0 && next.damageSupply > 0) {
        next.pendingPrompt = { ...prompt, remaining: left };
      } else {
        next.pendingPrompt = null;
        if (prompt.nextPhase === 'after_explore' || prompt.nextPhase === 'after_action') {
          consumeActionAndMaybeAdvance(next);
        }
      }
      return { state: next };
    }
    case 'planktonbloei': {
      if (resolution.kind !== 'planktonbloei') return { state, error: 'Kies 1 viskaart om te houden.' };
      const chosen = prompt.drawn.find((f) => f.id === resolution.keepFishId);
      if (!chosen) return { state, error: 'Ongeldige viskaart.' };
      player.handFish.push(chosen);
      for (const other of prompt.drawn) {
        if (other.id !== chosen.id) next.fishDeck.push(other);
      }
      next.pendingPrompt = null;
      addLog(next, player.id, `Planktonbloei: ${FISH_META[chosen.species].name} gereserveerd.`);
      consumeActionAndMaybeAdvance(next);
      return { state: next };
    }
    case 'discard_fish': {
      if (resolution.kind !== 'discard_fish') return { state, error: 'Kies een viskaart om terug te leggen.' };
      const idx = player.handFish.findIndex((f) => f.id === resolution.fishId);
      if (idx === -1) return { state, error: 'Viskaart niet in hand.' };
      const [dropped] = player.handFish.splice(idx, 1);
      next.fishDeck.push(dropped);
      next.pendingPrompt = null;
      enforceHandLimitsAndAdvance(next);
      return { state: next };
    }
    case 'discard_action': {
      if (resolution.kind !== 'discard_action') return { state, error: 'Kies een actiekaart om af te leggen.' };
      const idx = player.handActions.findIndex((a) => a.id === resolution.cardId);
      if (idx === -1) return { state, error: 'Actiekaart niet in hand.' };
      const [dropped] = player.handActions.splice(idx, 1);
      next.actionDiscard.push(dropped);
      next.pendingPrompt = null;
      enforceHandLimitsAndAdvance(next);
      return { state: next };
    }
  }
}

/** Smart heuristic AI step (handles both pending prompts and normal moves). */
export function runOneAiStep(state: RifrijkState): RifrijkState {
  if (state.phase === 'finished') return state;

  // Handle pending prompt for AI player
  if (state.pendingPrompt) {
    const p = state.pendingPrompt;
    const player = getPlayerById(state, p.playerId);
    if (!player) return state;

    if (p.kind === 'ondiep_bonus') {
      const pick = pickNeededCoralColor(state, player, CORAL_COLORS);
      return resolvePrompt(state, { kind: 'pick_coral', color: pick }).state;
    }
    if (p.kind === 'zeewierbos_bonus') {
      const pick = pickNeededCoralColor(state, player, ['purple', 'yellow']);
      return resolvePrompt(state, { kind: 'pick_coral', color: pick }).state;
    }
    if (p.kind === 'diep_peek') {
      const keepTop = p.peekedCard.basePoints >= 6;
      return resolvePrompt(state, { kind: 'diep_peek', position: keepTop ? 'top' : 'bottom' }).state;
    }
    if (p.kind === 'stromingsroute_bonus') {
      const buildable = findBestCoralBuildPlacement(state, player);
      if (buildable) {
        return resolvePrompt(state, {
          kind: 'stromingsroute_build',
          color: buildable.color,
          tileKey: buildable.tileKey,
        }).state;
      }
      const available = CORAL_COLORS.filter((c) => state.coralSupply[c] > 0);
      if (available.length > 0) {
        return resolvePrompt(state, {
          kind: 'stromingsroute_take',
          color: pickNeededCoralColor(state, player, available),
        }).state;
      }
      return resolvePrompt(state, { kind: 'stromingsroute_skip' }).state;
    }
    if (p.kind === 'hazard_draw') {
      return resolvePrompt(state, { kind: 'draw_hazard' }).state;
    }
    if (p.kind === 'hazard_reveal') {
      return resolvePrompt(state, { kind: 'confirm_hazard_reveal' }).state;
    }
    if (p.kind === 'mureen_cave') {
      return resolvePrompt(state, { kind: 'mureen_cave', tileKey: p.caveTileKeys[0] }).state;
    }
    if (p.kind === 'visnet_target') {
      return resolvePrompt(state, { kind: 'visnet_target', tileKey: p.candidateTileKeys[0] }).state;
    }
    if (p.kind === 'visnet_damage') {
      const tile = state.tiles[p.tileKey];
      const healthy = getTrulyHealthyCorals(tile);
      return resolvePrompt(state, { kind: 'visnet_damage', coralId: healthy[0].id }).state;
    }
    if (p.kind === 'planktonbloei') {
      const best = [...p.drawn].sort((a, b) => b.basePoints - a.basePoints)[0];
      return resolvePrompt(state, { kind: 'planktonbloei', keepFishId: best.id }).state;
    }
    if (p.kind === 'discard_fish') {
      const worst = [...player.handFish].sort((a, b) => a.basePoints - b.basePoints)[0];
      return resolvePrompt(state, { kind: 'discard_fish', fishId: worst.id }).state;
    }
    if (p.kind === 'discard_action') {
      return resolvePrompt(state, { kind: 'discard_action', cardId: player.handActions[0].id }).state;
    }
  }

  const player = getActivePlayer(state);
  const move = pickAiMove(state, player);
  const res = applyMove(state, move);
  if (res.error) {
    return applyMove(state, { type: 'pass' }).state;
  }
  return res.state;
}

function getDesiredCoralNeeds(state: RifrijkState, player: RifrijkPlayer): Record<CoralColor, number> {
  const needs: Record<CoralColor, number> = { red: 1, blue: 1, yellow: 1, purple: 1 };
  const targets = [...player.handFish, ...state.fishMarket];
  for (const f of targets) {
    const w = player.handFish.some((hf) => hf.id === f.id) ? 3 : 1;
    switch (f.species) {
      case 'clownvis': needs.purple += w; needs.yellow += w; break;
      case 'doktersvis': needs.blue += w; break;
      case 'kardinaalbaars': needs.red += w; break;
      case 'vlindervis': needs.yellow += w; needs.blue += w; break;
      case 'papegaaivis': needs.blue += w * 2; break;
      case 'zeepaardje': needs.purple += w; break;
      case 'mandarijnvis': needs.purple += w; needs.yellow += w; break;
      case 'koraalduivel': needs.red += w; break;
      case 'pygmee_zeepaardje': needs.purple += w * 2; break;
      case 'adelaarsrog':
        needs.red += w; needs.blue += w; needs.yellow += w; needs.purple += w; break;
    }
  }
  return needs;
}

function pickNeededCoralColor(
  state: RifrijkState,
  player: RifrijkPlayer,
  allowed: CoralColor[],
): CoralColor {
  const available = allowed.filter((c) => state.coralSupply[c] > 0);
  if (available.length === 0) return allowed[0];
  const needs = getDesiredCoralNeeds(state, player);
  available.sort((a, b) => (needs[b] - player.supply[b] * 2) - (needs[a] - player.supply[a] * 2));
  return available[0];
}

function findBestCoralBuildPlacement(
  state: RifrijkState,
  player: RifrijkPlayer,
): { color: CoralColor; tileKey: string } | null {
  const openTiles = Object.values(state.tiles).filter(
    (t) =>
      t.ownerId === player.id &&
      !isTileVisnetBlocked(state, t.key) &&
      t.corals.length < MAX_CORAL_PER_TILE &&
      !t.fish,
  );
  const anyTiles = openTiles.length > 0
    ? openTiles
    : Object.values(state.tiles).filter(
        (t) =>
          t.ownerId === player.id &&
          !isTileVisnetBlocked(state, t.key) &&
          t.corals.length < MAX_CORAL_PER_TILE,
      );
  if (anyTiles.length === 0) return null;
  const availColors = CORAL_COLORS.filter((c) => player.supply[c] > 0);
  if (availColors.length === 0) return null;

  const targetFish = [...player.handFish, ...state.fishMarket];
  for (const t of anyTiles) {
    for (const c of availColors) {
      // Simulate placing coral c on t and check if any fish becomes immediately attractable
      const testState = cloneState(state);
      testState.tiles[t.key].corals.push({ id: 'sim', color: c, damaged: false });
      for (const f of targetFish) {
        if (canPlaceFishOnTile(testState, player.id, f, t.key).ok) {
          return { color: c, tileKey: t.key };
        }
      }
    }
  }
  const color = availColors.sort((a, b) => player.supply[b] - player.supply[a])[0];
  return { color, tileKey: anyTiles[0].key };
}

function pickAiMove(state: RifrijkState, player: RifrijkPlayer): RifrijkMove {
  const ownedTiles = getPlayerTiles(state, player.id);

  // 1. Attract the highest-value legal fish immediately!
  let bestAttract: { move: RifrijkMove; score: number } | null = null;
  const candidateFish: { source: 'market' | 'hand'; fish: FishCard }[] = [
    ...player.handFish.map((fish) => ({ source: 'hand' as const, fish })),
    ...state.fishMarket.map((fish) => ({ source: 'market' as const, fish })),
  ];
  for (const item of candidateFish) {
    for (const tile of ownedTiles) {
      if (canPlaceFishOnTile(state, player.id, item.fish, tile.key).ok) {
        const sc = item.fish.basePoints + (item.source === 'market' ? 0.5 : 0);
        if (!bestAttract || sc > bestAttract.score) {
          bestAttract = {
            score: sc,
            move: {
              type: 'attract_fish',
              source: item.source,
              fishId: item.fish.id,
              tileKey: tile.key,
            },
          };
        }
      }
    }
  }
  if (bestAttract) return bestAttract.move;

  // 2. Remove an own active Visnet using Net Verwijderen or Gevaar bestrijden
  const ownVisnet = state.activeHazards.find(
    (h) => h.type === 'visnet' && state.tiles[h.tileKey]?.ownerId === player.id,
  );
  if (ownVisnet) {
    const netCard = player.handActions.find((a) => a.type === 'net_verwijderen');
    if (netCard) {
      return { type: 'play_action', cardId: netCard.id, hazardCardId: ownVisnet.cardId };
    }
    return { type: 'remove_hazard', hazardCardId: ownVisnet.cardId };
  }

  // 3. Build coral from loose supply onto own tiles
  const looseTotal = CORAL_COLORS.reduce((sum, c) => sum + player.supply[c], 0);
  if (looseTotal >= 2 || (looseTotal === 1 && player.handFish.length > 0)) {
    const placements: { color: CoralColor; tileKey: string }[] = [];
    const sim = cloneState(state);
    for (let i = 0; i < Math.min(2, looseTotal); i++) {
      const simPlayer = getPlayerById(sim, player.id)!;
      const pick = findBestCoralBuildPlacement(sim, simPlayer);
      if (!pick) break;
      placements.push(pick);
      simPlayer.supply[pick.color] -= 1;
      sim.tiles[pick.tileKey].corals.push({ id: `sim_${i}`, color: pick.color, damaged: false });
    }
    if (placements.length > 0) {
      return { type: 'build_coral', placements };
    }
  }

  // 4. Play Rifherstel if 2+ damaged corals unblocked
  const damagedCorals = ownedTiles
    .filter((t) => !isTileVisnetBlocked(state, t.key))
    .flatMap((t) => t.corals.filter((c) => c.damaged));
  if (damagedCorals.length > 0) {
    const healCard = player.handActions.find((a) => a.type === 'rifherstel');
    if (healCard) {
      return {
        type: 'play_action',
        cardId: healCard.id,
        coralIds: damagedCorals.slice(0, 2).map((c) => c.id),
      };
    }
  }

  // 5. Explore if under cap and space available
  if (
    player.discoveredCount < MAX_DISCOVERED_TILES_PER_PLAYER &&
    (state.tileDeck.length > 0 || state.openOffer.length > 0)
  ) {
    const coords = getValidExploreCoords(state.tiles, player.id);
    if (coords.length > 0 && ownedTiles.length < 5) {
      const coord = coords[0];
      if (state.tileDeck.length > 0) {
        return { type: 'explore', source: 'deck', q: coord.q, r: coord.r };
      }
      return { type: 'explore', source: 'open', tileId: state.openOffer[0].id, q: coord.q, r: coord.r };
    }
  }

  // 6. Collect up to 2 needed corals
  const availColors = CORAL_COLORS.filter((c) => state.coralSupply[c] > 0);
  if (availColors.length > 0) {
    const needs = getDesiredCoralNeeds(state, player);
    const sorted = [...availColors].sort(
      (a, b) => (needs[b] - player.supply[b] * 2) - (needs[a] - player.supply[a] * 2),
    );
    const picked: CoralColor[] = [];
    for (const c of sorted) {
      if (picked.length >= 2) break;
      picked.push(c);
    }
    if (picked.length === 1 && state.coralSupply[picked[0]] >= 2) {
      picked.push(picked[0]);
    }
    return { type: 'collect_coral', colors: picked };
  }

  // 7. Reserve a good fish if room in hand
  if (player.handFish.length < MAX_FISH_HAND && state.fishMarket.length > 0) {
    const best = [...state.fishMarket].sort((a, b) => b.basePoints - a.basePoints)[0];
    return { type: 'reserve_fish', fishId: best.id };
  }

  // 8. Explore any remaining tile
  if (
    player.discoveredCount < MAX_DISCOVERED_TILES_PER_PLAYER &&
    (state.tileDeck.length > 0 || state.openOffer.length > 0)
  ) {
    const coords = getValidExploreCoords(state.tiles, player.id);
    if (coords.length > 0) {
      const coord = coords[0];
      if (state.tileDeck.length > 0) {
        return { type: 'explore', source: 'deck', q: coord.q, r: coord.r };
      }
      return { type: 'explore', source: 'open', tileId: state.openOffer[0].id, q: coord.q, r: coord.r };
    }
  }

  // 9. Remove any own blocking hazard
  const ownHazard = state.activeHazards.find(
    (h) => state.tiles[h.tileKey]?.ownerId === player.id,
  );
  if (ownHazard) {
    return { type: 'remove_hazard', hazardCardId: ownHazard.cardId };
  }

  // 10. Draw action card if available
  if (state.actionDeck.length > 0 || state.actionDiscard.length > 0) {
    return { type: 'draw_action' };
  }

  return { type: 'pass' };
}

export { areAdjacent };
