import { buildDecks, createSeededRng, getRotatedEdge, getTileDef } from './tiles';
import {
  analyzeBoard,
  countMonasteryNeighbors,
  didTriggerBuilder,
  DIR_DX,
  DIR_DY,
  getAllValidPlacements,
  getLegalMagicTargets,
  getLegalMeepleTargets,
  getMajorityPlayerIndices,
  getRiverBendDirection,
  isValidPlacement,
} from './topology';
import {
  type AiDifficulty,
  type CarcassonneSetupOptions,
  type CarcassonneState,
  type Direction,
  EXPANSION_INFO,
  type ExpansionId,
  type MagicFigure,
  type MagicTarget,
  type MeepleKind,
  type MeepleTarget,
  PLAYER_COLOR_ORDER,
  PLAYER_COLORS,
  type PlayerState,
  RANDOM_EXPANSION_POOL,
  type ScoreEvent,
  type TradeGood,
  tileKey,
} from './types';

function createEmptyBreakdown() {
  return {
    roads: 0,
    cities: 0,
    monasteries: 0,
    gardens: 0,
    fields: 0,
    goods: 0,
    gold: 0,
    total: 0,
  };
}

function makeScoreEvent(
  turn: number,
  playerIndex: number,
  featureType: ScoreEvent['featureType'],
  points: number,
  label: string,
  x?: number,
  y?: number,
): ScoreEvent {
  return {
    id: `${turn}-${playerIndex}-${featureType}-${Math.random().toString(36).slice(2, 7)}`,
    turn,
    playerIndex,
    featureType,
    points,
    label,
    x,
    y,
    timestamp: Date.now(),
  };
}

export function cloneState(state: CarcassonneState): CarcassonneState {
  return {
    ...state,
    activeExpansions: [...state.activeExpansions],
    players: state.players.map((p) => ({
      ...p,
      goods: { ...p.goods },
      breakdown: { ...p.breakdown },
    })),
    board: Object.fromEntries(
      Object.entries(state.board).map(([k, v]) => [k, { ...v }]),
    ),
    meeples: state.meeples.map((m) => ({ ...m })),
    deck: [...state.deck],
    riverDeck: [...state.riverDeck],
    discardedTiles: [...state.discardedTiles],
    scoreLog: [...state.scoreLog],
    magePos: state.magePos ? { ...state.magePos } : null,
    witchPos: state.witchPos ? { ...state.witchPos } : null,
    winnerIndices: [...state.winnerIndices],
  };
}

export function goldValuePerIngot(count: number): number {
  if (count >= 10) return 4;
  if (count >= 7) return 3;
  if (count >= 4) return 2;
  if (count >= 1) return 1;
  return 0;
}

function addPoints(
  player: PlayerState,
  category: keyof Omit<PlayerState['breakdown'], 'total'>,
  points: number,
): void {
  if (points <= 0) return;
  player.score += points;
  player.breakdown[category] += points;
  player.breakdown.total = player.score;
}

/**
 * Create a brand-new Carcassonne match.
 * Enforces mandatory expansion selection:
 * - 'random_one': randomly picks 1 expansion from the 6 Big Box expansions.
 * - 'inns_and_traders': activates BOTH Inns & Cathedrals and Traders & Builders.
 */
export function createInitialState(options: CarcassonneSetupOptions): CarcassonneState {
  const seed = options.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const rng = createSeededRng(seed + 1337);

  let activeExpansions: ExpansionId[];
  if (options.expansionMode === 'inns_and_traders') {
    activeExpansions = ['inns', 'traders'];
  } else if (options.chosenExpansion && RANDOM_EXPANSION_POOL.includes(options.chosenExpansion)) {
    activeExpansions = [options.chosenExpansion];
  } else {
    const picked = RANDOM_EXPANSION_POOL[Math.floor(rng() * RANDOM_EXPANSION_POOL.length)];
    activeExpansions = [picked];
  }

  const decks = buildDecks(activeExpansions, options.quickGame, seed);
  const playerCount = Math.max(2, Math.min(4, Math.round(options.playerCount)));
  const humanCount = Math.max(0, Math.min(playerCount, Math.round(options.humanCount)));

  const hasInns = activeExpansions.includes('inns');
  const hasAbbot = activeExpansions.includes('abbot');
  const hasTraders = activeExpansions.includes('traders');
  const hasGold = activeExpansions.includes('gold');

  const players: PlayerState[] = [];
  for (let i = 0; i < playerCount; i++) {
    const color = PLAYER_COLOR_ORDER[i];
    const isAi = i >= humanCount;
    const defaultName = isAi
      ? `Bot ${PLAYER_COLORS[color].dutch}`
      : humanCount === 1
        ? options.playerNames?.[0] || 'Jij'
        : options.playerNames?.[i] || `Speler ${i + 1}`;
    players.push({
      index: i,
      name: defaultName,
      color,
      isAi,
      aiDifficulty: options.aiDifficulty,
      score: 0,
      normalMeeples: 7,
      largeMeeple: hasInns ? 1 : 0,
      abbot: hasAbbot ? 1 : 0,
      builder: hasTraders ? 1 : 0,
      pig: hasTraders ? 1 : 0,
      goods: { wine: 0, grain: 0, cloth: 0 },
      goldIngots: 0,
      breakdown: createEmptyBreakdown(),
    });
  }

  const expSummary = activeExpansions.map((e) => EXPANSION_INFO[e].dutchName).join(' + ');

  const initial: CarcassonneState = {
    expansionMode: options.expansionMode,
    activeExpansions,
    useFarmers: options.useFarmers,
    quickGame: options.quickGame,
    seed,
    players,
    currentPlayerIndex: 0,
    phase: 'place_tile',
    turnNumber: 1,
    board: {
      [tileKey(0, 0)]: {
        x: 0,
        y: 0,
        defId: decks.startTileId,
        rotation: 0,
        goldCount: 0,
        turnPlaced: 0,
        placedBy: -1,
      },
    },
    meeples: [],
    deck: decks.deck,
    riverDeck: decks.riverDeck,
    currentTileId: null,
    currentRotation: 0,
    lastPlacedKey: tileKey(0, 0),
    lastRiverBendDir: null,
    builderTriggeredThisTile: false,
    isBonusTurn: false,
    goldSupply: hasGold ? 16 : 0,
    magePos: null,
    witchPos: null,
    discardedTiles: [],
    scoreLog: [],
    lastMessage: `Spel gestart met: ${expSummary}. Plaats de eerste tegel!`,
    winnerIndices: [],
  };

  return drawNextPlayableTile(initial);
}

/** Pulls the next tile that has at least one legal placement (River deck first). */
export function drawNextPlayableTile(raw: CarcassonneState): CarcassonneState {
  const state = cloneState(raw);
  const hasRiver = state.activeExpansions.includes('river');

  while (state.riverDeck.length > 0 || state.deck.length > 0) {
    const isFromRiver = state.riverDeck.length > 0;
    const nextId = isFromRiver ? state.riverDeck.shift()! : state.deck.shift()!;
    const valid = getAllValidPlacements(
      state.board,
      nextId,
      state.lastRiverBendDir,
      hasRiver && isFromRiver,
    );
    if (valid.length > 0) {
      state.currentTileId = nextId;
      state.currentRotation = valid[0].rotation;
      state.phase = 'place_tile';
      return state;
    }
    state.discardedTiles.push(nextId);
  }

  // No tiles left anywhere -> run final scoring!
  state.currentTileId = null;
  return runFinalScoring(state);
}

/** Rotate the current drawn tile 90° clockwise. */
export function rotateCurrentTile(state: CarcassonneState, delta: 1 | -1 = 1): CarcassonneState {
  if (state.phase !== 'place_tile' || !state.currentTileId) return state;
  const next = cloneState(state);
  next.currentRotation = ((next.currentRotation + delta + 4) % 4) as Direction;
  return next;
}

/** Adjacent placed tile keys around (x, y) for Gold Mines second ingot placement. */
export function getGoldTargetKeys(state: CarcassonneState, centerKey: string): string[] {
  const tile = state.board[centerKey];
  if (!tile) return [];
  const keys: string[] = [];
  for (let d = 0; d < 4; d++) {
    const k = tileKey(tile.x + DIR_DX[d], tile.y + DIR_DY[d]);
    if (state.board[k]) keys.push(k);
  }
  return keys;
}

/** Check if Mage & Witch ended up on the exact same feature after placing a tile. */
function resolveMagicOverlap(state: CarcassonneState): boolean {
  if (!state.magePos || !state.witchPos) return false;
  const analysis = analyzeBoard(state.board, state.meeples);
  const mk = tileKey(state.magePos.x, state.magePos.y);
  const wk = tileKey(state.witchPos.x, state.witchPos.y);
  const mRoot =
    state.magePos.featureType === 'city'
      ? analysis.cityRoot(mk, state.magePos.localSegmentId)
      : analysis.roadRoot(mk, state.magePos.localSegmentId);
  const wRoot =
    state.witchPos.featureType === 'city'
      ? analysis.cityRoot(wk, state.witchPos.localSegmentId)
      : analysis.roadRoot(wk, state.witchPos.localSegmentId);
  return mRoot === wRoot;
}

/** Place the current tile at (x, y, rotation) and transition to the next required step. */
export function placeCurrentTile(
  raw: CarcassonneState,
  x: number,
  y: number,
  rotation?: Direction,
): CarcassonneState {
  if (raw.phase !== 'place_tile' || !raw.currentTileId) return raw;
  const rot = rotation ?? raw.currentRotation;
  const hasRiver = raw.activeExpansions.includes('river');
  const def = getTileDef(raw.currentTileId);

  if (
    !isValidPlacement(
      raw.board,
      raw.currentTileId,
      x,
      y,
      rot,
      raw.lastRiverBendDir,
      hasRiver && def.source === 'river',
    )
  ) {
    return raw;
  }

  const state = cloneState(raw);
  const key = tileKey(x, y);

  // Track River bend direction to prevent U-turns
  if (hasRiver && def.source === 'river' && !def.riverStart && !def.riverEnd) {
    for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
      if (getRotatedEdge(def, rot, d) === 'river') {
        const nb = state.board[tileKey(x + DIR_DX[d], y + DIR_DY[d])];
        if (nb) {
          const bend = getRiverBendDirection(def.id, rot, d);
          if (bend) state.lastRiverBendDir = bend;
          break;
        }
      }
    }
  }

  const newTile = {
    x,
    y,
    defId: def.id,
    rotation: rot,
    goldCount: 0,
    turnPlaced: state.turnNumber,
    placedBy: state.currentPlayerIndex,
  };

  state.board[key] = newTile;
  state.lastPlacedKey = key;

  // Check Builder double-turn trigger (max 1 bonus turn per regular turn, rulebook p. 13)
  state.builderTriggeredThisTile =
    !state.isBonusTurn &&
    state.activeExpansions.includes('traders') &&
    didTriggerBuilder(state.board, state.meeples, key, state.currentPlayerIndex);

  const player = state.players[state.currentPlayerIndex];

  // Gold Mines: automatically place 1 ingot on the new tile, then ask where to place the 2nd
  if (state.activeExpansions.includes('gold') && def.hasGoldSymbol && state.goldSupply > 0) {
    state.board[key].goldCount += 1;
    state.goldSupply -= 1;
    if (state.goldSupply > 0 && getGoldTargetKeys(state, key).length > 0) {
      state.phase = 'place_gold';
      state.lastMessage = `${player.name}: plaats een 2e goudstaaf op een aangrenzende tegel.`;
      return state;
    }
  }

  // Mage & Witch: placing a magic tile (or merging Mage & Witch onto same feature) requires moving/placing one
  const magicOverlap = state.activeExpansions.includes('mage') && resolveMagicOverlap(state);
  if (state.activeExpansions.includes('mage') && (def.hasMagicSymbol || magicOverlap)) {
    const canMage = getLegalMagicTargets(state, 'mage').length > 0;
    const canWitch = getLegalMagicTargets(state, 'witch').length > 0;
    if (canMage || canWitch) {
      state.phase = 'place_magic';
      state.lastMessage = magicOverlap
        ? `${player.name}: Tovenaar & Heks staan in hetzelfde gebied! Verplaats er één.`
        : `${player.name}: plaats of verplaats de Tovenaar of Heks op een onvoltooide weg/stad.`;
      return state;
    }
  }

  state.phase = 'place_meeple';
  const msg = state.builderTriggeredThisTile
    ? `${player.name}: Bouwmeester geactiveerd (dubbele beurt!). Plaats evt. een horige.`
    : `${player.name}: plaats een horige of sla over.`;
  state.lastMessage = msg;
  return state;
}

/** Gold Mines step: place the 2nd gold ingot onto an adjacent tile. */
export function placeSecondGoldIngot(raw: CarcassonneState, targetKey: string): CarcassonneState {
  if (raw.phase !== 'place_gold' || !raw.lastPlacedKey) return raw;
  const validKeys = getGoldTargetKeys(raw, raw.lastPlacedKey);
  if (!validKeys.includes(targetKey)) return raw;

  const state = cloneState(raw);
  if (state.goldSupply > 0) {
    state.board[targetKey].goldCount += 1;
    state.goldSupply -= 1;
  }

  const lastKey = raw.lastPlacedKey;
  const def = getTileDef(state.board[lastKey].defId);
  if (state.activeExpansions.includes('mage') && (def.hasMagicSymbol || resolveMagicOverlap(state))) {
    const canMage = getLegalMagicTargets(state, 'mage').length > 0;
    const canWitch = getLegalMagicTargets(state, 'witch').length > 0;
    if (canMage || canWitch) {
      state.phase = 'place_magic';
      return state;
    }
  }

  state.phase = 'place_meeple';
  state.lastMessage = `${state.players[state.currentPlayerIndex].name}: goud geplaatst! Plaats evt. een horige.`;
  return state;
}

/** Mage & Witch step: place or move Mage/Witch onto an incomplete city or road. */
export function placeMagicFigure(
  raw: CarcassonneState,
  figure: MagicFigure,
  target: MagicTarget,
): CarcassonneState {
  if (raw.phase !== 'place_magic') return raw;
  const state = cloneState(raw);
  const pos = {
    x: target.x,
    y: target.y,
    featureType: target.featureType,
    localSegmentId: target.localSegmentId,
  };
  if (figure === 'mage') state.magePos = pos;
  else state.witchPos = pos;

  state.phase = 'place_meeple';
  const label = figure === 'mage' ? 'Tovenaar (+1/tegel)' : 'Heks (÷2)';
  state.lastMessage = `${state.players[state.currentPlayerIndex].name} plaatste de ${label}. Plaats evt. een horige.`;
  return state;
}

export function skipMagicPlacement(raw: CarcassonneState): CarcassonneState {
  if (raw.phase !== 'place_magic') return raw;
  const state = cloneState(raw);
  state.phase = 'place_meeple';
  return state;
}

/** Place a meeple / special figure on the just-placed tile and advance to scoring. */
export function placeMeeple(
  raw: CarcassonneState,
  target: MeepleTarget,
  kind: MeepleKind,
): CarcassonneState {
  if (raw.phase !== 'place_meeple' || !raw.lastPlacedKey) return raw;
  const lastKey = raw.lastPlacedKey;
  const state = cloneState(raw);
  const tile = state.board[lastKey];
  const player = state.players[state.currentPlayerIndex];

  // Validate supply
  if (kind === 'normal' && player.normalMeeples <= 0) return raw;
  if (kind === 'large' && player.largeMeeple <= 0) return raw;
  if (kind === 'abbot' && player.abbot <= 0) return raw;
  if (kind === 'builder' && player.builder <= 0) return raw;
  if (kind === 'pig' && player.pig <= 0) return raw;

  if (kind === 'normal') player.normalMeeples -= 1;
  else if (kind === 'large') player.largeMeeple -= 1;
  else if (kind === 'abbot') player.abbot -= 1;
  else if (kind === 'builder') player.builder -= 1;
  else if (kind === 'pig') player.pig -= 1;

  state.meeples.push({
    id: `m-${state.turnNumber}-${player.index}-${kind}-${Date.now().toString(36)}`,
    playerIndex: player.index,
    kind,
    x: tile.x,
    y: tile.y,
    featureType: target.featureType,
    localSegmentId: target.localSegmentId,
  });

  return resolveScoringAndAdvance(state);
}

/** The Abbot special action (p. 9): recall your Abbot instead of placing a figure and score it immediately. */
export function recallAbbot(raw: CarcassonneState, meepleId: string): CarcassonneState {
  if (raw.phase !== 'place_meeple') return raw;
  const abbotIdx = raw.meeples.findIndex(
    (m) => m.id === meepleId && m.kind === 'abbot' && m.playerIndex === raw.currentPlayerIndex,
  );
  if (abbotIdx === -1) return raw;

  const state = cloneState(raw);
  const abbot = state.meeples.splice(abbotIdx, 1)[0];
  const player = state.players[abbot.playerIndex];
  player.abbot += 1;

  const pts = countMonasteryNeighbors(state.board, abbot.x, abbot.y);
  const cat = abbot.featureType === 'garden' ? 'gardens' : 'monasteries';
  addPoints(player, cat, pts);
  state.scoreLog.unshift(
    makeScoreEvent(
      state.turnNumber,
      player.index,
      'abbot_recall',
      pts,
      `Abt teruggehaald (+${pts})`,
      abbot.x,
      abbot.y,
    ),
  );

  return resolveScoringAndAdvance(state);
}

export function skipMeepleAndScore(raw: CarcassonneState): CarcassonneState {
  if (raw.phase !== 'place_meeple') return raw;
  return resolveScoringAndAdvance(cloneState(raw));
}

function returnMeepleToSupply(player: PlayerState, kind: MeepleKind): void {
  if (kind === 'normal') player.normalMeeples += 1;
  else if (kind === 'large') player.largeMeeple += 1;
  else if (kind === 'abbot') player.abbot += 1;
  else if (kind === 'builder') player.builder += 1;
  else if (kind === 'pig') player.pig += 1;
}

/** Collect all gold ingots on the given tiles and distribute them to winners (alternating on ties per p. 18). */
function distributeGold(
  state: CarcassonneState,
  tileKeys: Iterable<string>,
  winners: number[],
): void {
  if (!state.activeExpansions.includes('gold') || winners.length === 0) return;
  let totalGold = 0;
  for (const tk of tileKeys) {
    const t = state.board[tk];
    if (t && t.goldCount > 0) {
      totalGold += t.goldCount;
      t.goldCount = 0;
    }
  }
  if (totalGold <= 0) return;

  // Order winners starting with current player for fair tie distribution
  const ordered = [...winners].sort((a, b) => {
    const da = (a - state.currentPlayerIndex + state.players.length) % state.players.length;
    const db = (b - state.currentPlayerIndex + state.players.length) % state.players.length;
    return da - db;
  });

  for (let i = 0; i < totalGold; i++) {
    const pIdx = ordered[i % ordered.length];
    state.players[pIdx].goldIngots += 1;
  }

  for (const pIdx of ordered) {
    const got = Math.ceil(
      (totalGold - ordered.indexOf(pIdx)) / ordered.length,
    );
    if (got > 0) {
      state.scoreLog.unshift(
        makeScoreEvent(
          state.turnNumber,
          pIdx,
          'gold',
          got,
          `+${got} goudsta${got === 1 ? 'af' : 'ven'}`,
        ),
      );
    }
  }
}

function getMagicRoot(
  analysis: ReturnType<typeof analyzeBoard>,
  pos: CarcassonneState['magePos'],
): string | null {
  if (!pos) return null;
  const k = tileKey(pos.x, pos.y);
  return pos.featureType === 'city'
    ? analysis.cityRoot(k, pos.localSegmentId)
    : analysis.roadRoot(k, pos.localSegmentId);
}

/**
 * Step 3: Score all completed features (Roads, Cities, Monasteries, Gardens),
 * distribute Trade Goods & Gold Ingots, apply Mage/Witch modifiers,
 * and advance to either the Builder double turn or the next player.
 */
function resolveScoringAndAdvance(state: CarcassonneState): CarcassonneState {
  const analysis = analyzeBoard(state.board, state.meeples);
  const mageRoot = getMagicRoot(analysis, state.magePos);
  const witchRoot = getMagicRoot(analysis, state.witchPos);
  const activePlayer = state.players[state.currentPlayerIndex];
  const meepleIdsToRemove = new Set<string>();
  const scoredSummaries: string[] = [];

  // 1. Completed Roads
  for (const road of analysis.roads.values()) {
    if (!road.completed) continue;
    const hasMage = mageRoot === road.key;
    const hasWitch = witchRoot === road.key;
    if (road.meeples.length === 0 && !hasMage && !hasWitch) continue;

    const winners = getMajorityPlayerIndices(road.meeples);
    if (winners.length > 0) {
      const tileCount = road.tiles.size;
      let pts = tileCount * (road.hasInn ? 2 : 1);
      if (hasMage) pts += tileCount;
      if (hasWitch) pts = Math.ceil(pts / 2);

      const sampleKey = [...road.tiles][0];
      const sampleTile = state.board[sampleKey];

      for (const pIdx of winners) {
        addPoints(state.players[pIdx], 'roads', pts);
        state.scoreLog.unshift(
          makeScoreEvent(
            state.turnNumber,
            pIdx,
            'road',
            pts,
            `Weg voltooid (${tileCount}${road.hasInn ? ', Herberg' : ''}${hasMage ? ', Tov.' : ''}${hasWitch ? ', Heks' : ''})`,
            sampleTile?.x,
            sampleTile?.y,
          ),
        );
        scoredSummaries.push(`${state.players[pIdx].name} +${pts} weg`);
      }

      distributeGold(state, road.tiles, winners);
    }

    // Remove all meeples & builders on this completed road
    for (const m of road.meeples) {
      meepleIdsToRemove.add(m.id);
      returnMeepleToSupply(state.players[m.playerIndex], m.kind);
    }

    if (hasMage) state.magePos = null;
    if (hasWitch) state.witchPos = null;
  }

  // 2. Completed Cities
  for (const city of analysis.cities.values()) {
    if (!city.completed) continue;
    const hasMage = mageRoot === city.key;
    const hasWitch = witchRoot === city.key;
    const hasGoods = city.goods.wine + city.goods.grain + city.goods.cloth > 0;
    if (city.meeples.length === 0 && !hasMage && !hasWitch && !hasGoods) continue;

    const winners = getMajorityPlayerIndices(city.meeples);
    const tileCount = city.tiles.size;

    if (winners.length > 0) {
      const mult = city.hasCathedral ? 3 : 2;
      let pts = tileCount * mult + city.shields * mult;
      if (hasMage) pts += tileCount;
      if (hasWitch) pts = Math.ceil(pts / 2);

      const sampleKey = [...city.tiles][0];
      const sampleTile = state.board[sampleKey];

      for (const pIdx of winners) {
        addPoints(state.players[pIdx], 'cities', pts);
        state.scoreLog.unshift(
          makeScoreEvent(
            state.turnNumber,
            pIdx,
            'city',
            pts,
            `Stad voltooid (${tileCount}${city.shields ? `, ${city.shields} schild` : ''}${city.hasCathedral ? ', Kathedraal' : ''}${hasMage ? ', Tov.' : ''}${hasWitch ? ', Heks' : ''})`,
            sampleTile?.x,
            sampleTile?.y,
          ),
        );
        scoredSummaries.push(`${state.players[pIdx].name} +${pts} stad`);
      }

      distributeGold(state, city.tiles, winners);
    }

    // Trade Goods always go to the player who COMPLETED the city (even without knights!) — p. 12
    if (state.activeExpansions.includes('traders') && hasGoods && city.tiles.has(state.lastPlacedKey ?? '')) {
      const gotParts: string[] = [];
      (['wine', 'grain', 'cloth'] as TradeGood[]).forEach((g) => {
        if (city.goods[g] > 0) {
          activePlayer.goods[g] += city.goods[g];
          gotParts.push(`${city.goods[g]} ${g === 'wine' ? 'wijn' : g === 'grain' ? 'graan' : 'stof'}`);
        }
      });
      if (gotParts.length > 0) {
        state.scoreLog.unshift(
          makeScoreEvent(
            state.turnNumber,
            activePlayer.index,
            'goods',
            city.goods.wine + city.goods.grain + city.goods.cloth,
            `Handelswaren: ${gotParts.join(', ')}`,
          ),
        );
        scoredSummaries.push(`${activePlayer.name} kreeg ${gotParts.join(', ')}`);
      }
    }

    // Remove all meeples & builders on this completed city
    for (const m of city.meeples) {
      meepleIdsToRemove.add(m.id);
      returnMeepleToSupply(state.players[m.playerIndex], m.kind);
    }

    if (hasMage) state.magePos = null;
    if (hasWitch) state.witchPos = null;
  }

  // 3. Completed Monasteries & Gardens
  for (const m of state.meeples) {
    if (m.featureType !== 'monastery' && m.featureType !== 'garden') continue;
    const count = countMonasteryNeighbors(state.board, m.x, m.y);
    if (count < 9) continue;

    const p = state.players[m.playerIndex];
    const cat = m.featureType === 'garden' ? 'gardens' : 'monasteries';
    addPoints(p, cat, 9);
    state.scoreLog.unshift(
      makeScoreEvent(
        state.turnNumber,
        m.playerIndex,
        m.featureType,
        9,
        `${m.featureType === 'garden' ? 'Tuin' : 'Klooster'} voltooid (9 pnt)`,
        m.x,
        m.y,
      ),
    );
    scoredSummaries.push(`${p.name} +9 ${m.featureType === 'garden' ? 'tuin' : 'klooster'}`);

    // Collect gold ingots from all 9 tiles
    const surroundKeys: string[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        surroundKeys.push(tileKey(m.x + dx, m.y + dy));
      }
    }
    distributeGold(state, surroundKeys, [m.playerIndex]);

    meepleIdsToRemove.add(m.id);
    returnMeepleToSupply(p, m.kind);
  }

  if (meepleIdsToRemove.size > 0) {
    state.meeples = state.meeples.filter((m) => !meepleIdsToRemove.has(m.id));
  }

  // Trim score log neatly
  if (state.scoreLog.length > 60) state.scoreLog.length = 60;

  // Decide next turn (Builder double turn grants the SAME player one bonus tile!)
  if (state.builderTriggeredThisTile && !state.isBonusTurn && (state.riverDeck.length > 0 || state.deck.length > 0)) {
    state.isBonusTurn = true;
    state.builderTriggeredThisTile = false;
    state.turnNumber += 1;
    const next = drawNextPlayableTile(state);
    if (next.phase !== 'game_over') {
      next.lastMessage = `${activePlayer.name} krijgt een dubbele beurt dankzij de Bouwmeester!${scoredSummaries.length ? ` (${scoredSummaries.join(' · ')})` : ''}`;
    }
    return next;
  }

  state.isBonusTurn = false;
  state.builderTriggeredThisTile = false;
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.turnNumber += 1;

  const next = drawNextPlayableTile(state);
  if (next.phase !== 'game_over') {
    const nxtPlayer = next.players[next.currentPlayerIndex];
    next.lastMessage = scoredSummaries.length
      ? `${scoredSummaries.join(' · ')} — ${nxtPlayer.name} is aan de beurt.`
      : `${nxtPlayer.name} is aan de beurt.`;
  }
  return next;
}

/** Final game-end scoring per Carcassonne Big Box rulebook (pp. 7–8, 10, 13–14, 18–19). */
export function runFinalScoring(raw: CarcassonneState): CarcassonneState {
  const state = cloneState(raw);
  state.phase = 'game_over';
  const analysis = analyzeBoard(state.board, state.meeples);
  const mageRoot = getMagicRoot(analysis, state.magePos);
  const witchRoot = getMagicRoot(analysis, state.witchPos);

  // 1. Incomplete Roads
  for (const road of analysis.roads.values()) {
    if (road.completed || road.meeples.length === 0) continue;
    const winners = getMajorityPlayerIndices(road.meeples);
    if (winners.length === 0) continue;

    const tileCount = road.tiles.size;
    // Inn makes incomplete road worth 0 pts per tile; Mage STILL adds +1/tile (p. 19)!
    let pts = road.hasInn ? 0 : tileCount;
    if (mageRoot === road.key) pts += tileCount;
    if (witchRoot === road.key) pts = Math.ceil(pts / 2);

    if (pts > 0) {
      for (const pIdx of winners) {
        addPoints(state.players[pIdx], 'roads', pts);
        state.scoreLog.unshift(
          makeScoreEvent(state.turnNumber, pIdx, 'road', pts, `Eind: onvoltooide weg (${pts} pnt)`),
        );
      }
    }
  }

  // 2. Incomplete Cities
  for (const city of analysis.cities.values()) {
    if (city.completed || city.meeples.length === 0) continue;
    const winners = getMajorityPlayerIndices(city.meeples);
    if (winners.length === 0) continue;

    const tileCount = city.tiles.size;
    // Cathedral makes incomplete city worth 0 pts (p. 10); Mage STILL adds +1/tile (p. 19)!
    let pts = city.hasCathedral ? 0 : tileCount + city.shields;
    if (mageRoot === city.key) pts += tileCount;
    if (witchRoot === city.key) pts = Math.ceil(pts / 2);

    if (pts > 0) {
      for (const pIdx of winners) {
        addPoints(state.players[pIdx], 'cities', pts);
        state.scoreLog.unshift(
          makeScoreEvent(state.turnNumber, pIdx, 'city', pts, `Eind: onvoltooide stad (${pts} pnt)`),
        );
      }
    }
  }

  // 3. Incomplete Monasteries & Gardens
  for (const m of state.meeples) {
    if (m.featureType !== 'monastery' && m.featureType !== 'garden') continue;
    const pts = countMonasteryNeighbors(state.board, m.x, m.y);
    const cat = m.featureType === 'garden' ? 'gardens' : 'monasteries';
    addPoints(state.players[m.playerIndex], cat, pts);
    state.scoreLog.unshift(
      makeScoreEvent(
        state.turnNumber,
        m.playerIndex,
        m.featureType,
        pts,
        `Eind: ${m.featureType === 'garden' ? 'tuin' : 'klooster'} (${pts} pnt)`,
      ),
    );
  }

  // 4. Fields (Farmers & Pigs!)
  if (state.useFarmers) {
    for (const field of analysis.fields.values()) {
      const farmerMeeples = field.meeples.filter((m) => m.kind === 'normal' || m.kind === 'large');
      if (farmerMeeples.length === 0) continue;
      const winners = getMajorityPlayerIndices(farmerMeeples);
      if (winners.length === 0) continue;

      let completedCities = 0;
      for (const ck of field.adjacentCityKeys) {
        if (analysis.cities.get(ck)?.completed) completedCities += 1;
      }
      if (completedCities === 0) continue;

      for (const pIdx of winners) {
        const hasPig = field.meeples.some((m) => m.playerIndex === pIdx && m.kind === 'pig');
        const perCity = hasPig ? 4 : 3;
        const pts = completedCities * perCity;
        addPoints(state.players[pIdx], 'fields', pts);
        state.scoreLog.unshift(
          makeScoreEvent(
            state.turnNumber,
            pIdx,
            'field',
            pts,
            `Eind: weide (${completedCities} steden${hasPig ? ', Varken!' : ''})`,
          ),
        );
      }
    }
  }

  // 5. Traders Goods (+10 pts per good majority, ties both score 10) — p. 13
  if (state.activeExpansions.includes('traders')) {
    (['wine', 'grain', 'cloth'] as TradeGood[]).forEach((good) => {
      let maxVal = 0;
      for (const p of state.players) {
        if (p.goods[good] > maxVal) maxVal = p.goods[good];
      }
      if (maxVal === 0) return;
      const goodLabel = good === 'wine' ? 'Wijn' : good === 'grain' ? 'Graan' : 'Stof';
      for (const p of state.players) {
        if (p.goods[good] === maxVal) {
          addPoints(p, 'goods', 10);
          state.scoreLog.unshift(
            makeScoreEvent(
              state.turnNumber,
              p.index,
              'goods',
              10,
              `Eind: meeste ${goodLabel} (${maxVal})`,
            ),
          );
        }
      }
    });
  }

  // 6. Gold Ingots (p. 18 table: 1-3 -> 1, 4-6 -> 2, 7-9 -> 3, 10+ -> 4)
  if (state.activeExpansions.includes('gold')) {
    for (const p of state.players) {
      if (p.goldIngots > 0) {
        const val = goldValuePerIngot(p.goldIngots);
        const pts = p.goldIngots * val;
        addPoints(p, 'gold', pts);
        state.scoreLog.unshift(
          makeScoreEvent(
            state.turnNumber,
            p.index,
            'gold',
            pts,
            `Eind: ${p.goldIngots} goudstaven × ${val}`,
          ),
        );
      }
    }
  }

  // Determine winner(s)
  let topScore = -1;
  for (const p of state.players) {
    if (p.score > topScore) topScore = p.score;
  }
  state.winnerIndices = state.players.filter((p) => p.score === topScore).map((p) => p.index);
  const winNames = state.winnerIndices.map((i) => state.players[i].name).join(' & ');
  state.lastMessage = `Einde spel! ${winNames} wint met ${topScore} punten!`;

  return state;
}

// ==================== HEURISTIC AI ====================

export function chooseAiTilePlacement(
  state: CarcassonneState,
  difficulty: AiDifficulty,
): { x: number; y: number; rotation: Direction } | null {
  if (!state.currentTileId) return null;
  const hasRiver = state.activeExpansions.includes('river');
  const def = getTileDef(state.currentTileId);
  const options = getAllValidPlacements(
    state.board,
    state.currentTileId,
    state.lastRiverBendDir,
    hasRiver && def.source === 'river',
  );
  if (options.length === 0) return null;
  if (difficulty === 'easy') {
    // 55% random, 45% greedy
    if (Math.random() < 0.55) {
      return options[Math.floor(Math.random() * options.length)];
    }
  }

  let best = options[0];
  let bestScore = -Infinity;

  const limit = difficulty === 'hard' ? options.length : Math.min(options.length, 24);
  for (let i = 0; i < limit; i++) {
    const opt = options[i];
    const sim = cloneState(state);
    sim.board[tileKey(opt.x, opt.y)] = {
      x: opt.x,
      y: opt.y,
      defId: state.currentTileId,
      rotation: opt.rotation,
      goldCount: 0,
      turnPlaced: state.turnNumber,
      placedBy: state.currentPlayerIndex,
    };

    const analysis = analyzeBoard(sim.board, sim.meeples);
    const tk = tileKey(opt.x, opt.y);
    let score = Math.random() * (difficulty === 'hard' ? 0.5 : 3);

    // Reward completing our own cities/roads and collecting trade goods
    for (const c of def.cities) {
      const feat = analysis.cities.get(analysis.cityRoot(tk, c.id));
      if (!feat) continue;
      const winners = getMajorityPlayerIndices(feat.meeples);
      const isMine = winners.includes(state.currentPlayerIndex);
      if (feat.completed) {
        const val = feat.tiles.size * (feat.hasCathedral ? 3 : 2) + feat.shields * 2;
        if (isMine) score += val * 3.5;
        else if (winners.length > 0) score -= val * 1.4;
        if (state.activeExpansions.includes('traders')) {
          score += (feat.goods.wine + feat.goods.grain + feat.goods.cloth) * 4.5;
        }
      } else if (isMine) {
        score += 3.2 - Math.min(feat.openEdges, 4) * 0.4;
      }
    }

    for (const r of def.roads) {
      const feat = analysis.roads.get(analysis.roadRoot(tk, r.id));
      if (!feat) continue;
      const winners = getMajorityPlayerIndices(feat.meeples);
      const isMine = winners.includes(state.currentPlayerIndex);
      if (feat.completed) {
        const val = feat.tiles.size * (feat.hasInn ? 2 : 1);
        if (isMine) score += val * 2.8;
        else if (winners.length > 0) score -= val * 1.0;
      } else if (isMine) {
        score += 1.6;
      }
    }

    // Reward surrounding own monasteries / gardens
    for (const m of state.meeples) {
      if (m.featureType === 'monastery' || m.featureType === 'garden') {
        if (Math.abs(m.x - opt.x) <= 1 && Math.abs(m.y - opt.y) <= 1) {
          score += m.playerIndex === state.currentPlayerIndex ? 3.5 : -1.1;
        }
      }
    }

    // Reward triggering Builder double turn
    if (
      state.activeExpansions.includes('traders') &&
      !state.isBonusTurn &&
      didTriggerBuilder(sim.board, sim.meeples, tk, state.currentPlayerIndex)
    ) {
      score += 9.5;
    }

    // Compactness bonus (surrounding more neighbors makes monastery spots stronger)
    let neighbors = 0;
    for (let d = 0; d < 4; d++) {
      if (state.board[tileKey(opt.x + DIR_DX[d], opt.y + DIR_DY[d])]) neighbors++;
    }
    score += neighbors * 0.7;

    if (score > bestScore) {
      bestScore = score;
      best = opt;
    }
  }

  return best;
}

export function chooseAiGoldTarget(state: CarcassonneState): string | null {
  if (!state.lastPlacedKey) return null;
  const targets = getGoldTargetKeys(state, state.lastPlacedKey);
  if (targets.length === 0) return null;
  // Prefer tile with active player's own meeple
  const owned = targets.filter((k) => {
    const t = state.board[k];
    return state.meeples.some((m) => m.x === t.x && m.y === t.y && m.playerIndex === state.currentPlayerIndex);
  });
  return owned[0] ?? targets[0];
}

export function chooseAiMagicAction(
  state: CarcassonneState,
): { figure: MagicFigure; target: MagicTarget } | null {
  const analysis = analyzeBoard(state.board, state.meeples);
  const mageTargets = getLegalMagicTargets(state, 'mage');
  const witchTargets = getLegalMagicTargets(state, 'witch');

  let best: { figure: MagicFigure; target: MagicTarget } | null = null;
  let bestScore = -Infinity;

  for (const t of mageTargets) {
    const feat =
      t.featureType === 'city' ? analysis.cities.get(t.featureKey) : analysis.roads.get(t.featureKey);
    if (!feat) continue;
    const winners = getMajorityPlayerIndices(feat.meeples);
    const s = winners.includes(state.currentPlayerIndex) ? feat.tiles.size * 2.5 + 3 : -1;
    if (s > bestScore) {
      bestScore = s;
      best = { figure: 'mage', target: t };
    }
  }

  for (const t of witchTargets) {
    const feat =
      t.featureType === 'city' ? analysis.cities.get(t.featureKey) : analysis.roads.get(t.featureKey);
    if (!feat) continue;
    const winners = getMajorityPlayerIndices(feat.meeples);
    const isOpp = winners.length > 0 && !winners.includes(state.currentPlayerIndex);
    const s = isOpp ? feat.tiles.size * 2.2 + 2 : -2;
    if (s > bestScore) {
      bestScore = s;
      best = { figure: 'witch', target: t };
    }
  }

  return best ?? (mageTargets[0] ? { figure: 'mage', target: mageTargets[0] } : witchTargets[0] ? { figure: 'witch', target: witchTargets[0] } : null);
}

export function chooseAiMeepleAction(
  state: CarcassonneState,
  difficulty: AiDifficulty,
):
  | { type: 'place'; target: MeepleTarget; kind: MeepleKind }
  | { type: 'recall_abbot'; meepleId: string }
  | { type: 'skip' } {
  if (!state.lastPlacedKey) return { type: 'skip' };
  const player = state.players[state.currentPlayerIndex];
  const targets = getLegalMeepleTargets(state, state.lastPlacedKey);

  // Check if Abbot should be recalled for juicy points
  const myAbbot = state.meeples.find(
    (m) => m.kind === 'abbot' && m.playerIndex === player.index,
  );
  if (myAbbot && targets.length === 0) {
    const pts = countMonasteryNeighbors(state.board, myAbbot.x, myAbbot.y);
    if (pts >= 5 || state.deck.length <= 6) {
      return { type: 'recall_abbot', meepleId: myAbbot.id };
    }
  }

  if (targets.length === 0) return { type: 'skip' };

  if (difficulty === 'easy' && Math.random() < 0.35) {
    return { type: 'skip' };
  }

  // Keep a reserve of normal meeples unless late game
  const reserve = state.deck.length <= 10 ? 0 : 2;
  const analysis = analyzeBoard(state.board, state.meeples);

  let best: { target: MeepleTarget; kind: MeepleKind } | null = null;
  let bestScore = 0; // threshold: skip if nothing attractive enough

  for (const t of targets) {
    // Builder / Pig cost zero normal meeples — high priority!
    if (t.allowedKinds.includes('builder')) {
      const s = 12;
      if (s > bestScore) {
        bestScore = s;
        best = { target: t, kind: 'builder' };
      }
    }
    if (t.allowedKinds.includes('pig')) {
      const s = 8;
      if (s > bestScore) {
        bestScore = s;
        best = { target: t, kind: 'pig' };
      }
    }
    if (t.featureType === 'garden' && t.allowedKinds.includes('abbot')) {
      const s = 10;
      if (s > bestScore) {
        bestScore = s;
        best = { target: t, kind: 'abbot' };
      }
    }
    if (t.featureType === 'monastery') {
      const kind: MeepleKind = t.allowedKinds.includes('abbot')
        ? 'abbot'
        : t.allowedKinds.includes('normal') && player.normalMeeples > 0
          ? 'normal'
          : 'large';
      if (t.allowedKinds.includes(kind)) {
        const s = kind === 'abbot' ? 11.5 : 10.5;
        if (s > bestScore) {
          bestScore = s;
          best = { target: t, kind };
        }
      }
    }

    if (t.featureType === 'city' && !t.alreadyOccupiedBySelf) {
      const feat = analysis.cities.get(analysis.cityRoot(state.lastPlacedKey, t.localSegmentId));
      const base = feat ? (feat.completed ? 14 : 7.5 + (feat.shields * 1.5)) : 5;
      const useLarge =
        t.allowedKinds.includes('large') &&
        ((feat && (feat.hasCathedral || feat.shields > 0 || feat.tiles.size >= 2)) ||
          player.normalMeeples <= reserve);
      const kind: MeepleKind = useLarge
        ? 'large'
        : t.allowedKinds.includes('normal') && player.normalMeeples > (feat?.completed ? 0 : reserve)
          ? 'normal'
          : t.allowedKinds.includes('large')
            ? 'large'
            : 'normal';
      if (t.allowedKinds.includes(kind) && base > bestScore) {
        bestScore = base;
        best = { target: t, kind };
      }
    }

    if (t.featureType === 'road' && !t.alreadyOccupiedBySelf) {
      const feat = analysis.roads.get(analysis.roadRoot(state.lastPlacedKey, t.localSegmentId));
      const base = feat ? (feat.completed ? 11 : feat.hasInn ? 6.5 : 4.2) : 3;
      const kind: MeepleKind = 'normal';
      if (
        t.allowedKinds.includes(kind) &&
        (player.normalMeeples > (feat?.completed ? 0 : reserve)) &&
        base > bestScore
      ) {
        bestScore = base;
        best = { target: t, kind };
      }
    }

    if (t.featureType === 'field' && !t.alreadyOccupiedBySelf && difficulty !== 'easy') {
      const feat = analysis.fields.get(analysis.fieldRoot(state.lastPlacedKey, t.localSegmentId));
      let adjCompleted = 0;
      if (feat) {
        for (const ck of feat.adjacentCityKeys) {
          if (analysis.cities.get(ck)?.completed) adjCompleted++;
        }
      }
      // Farmers tie up a meeple all game, so only place when touching good cities and enough supply!
      if (player.normalMeeples >= 4 && adjCompleted >= 2) {
        const s = adjCompleted * 2.4;
        if (s > bestScore && t.allowedKinds.includes('normal')) {
          bestScore = s;
          best = { target: t, kind: 'normal' };
        }
      }
    }
  }

  return best ? { type: 'place', target: best.target, kind: best.kind } : { type: 'skip' };
}
