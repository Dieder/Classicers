import { HEAT_TRACKS } from './tracks';
import {
  CAR_LIVERIES,
  getCooldownForGear,
  type CornerDef,
  type HeatCard,
  type HeatGear,
  type HeatPlayer,
  type HeatState,
  type TrackDef,
  type TrackId,
} from './types';

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

let cardSeq = 1;
function makeCard(kind: HeatCard['kind'], value: number, label: string, ownerIdx: number, discardOnFlip = false): HeatCard {
  return {
    id: `p${ownerIdx}_${kind}_${value}_${cardSeq++}`,
    kind,
    value,
    label,
    discardOnFlip,
  };
}

function buildStartingDeck(ownerIdx: number, track: TrackDef, rng: () => number): {
  deck: HeatCard[];
  engine: HeatCard[];
} {
  const deck: HeatCard[] = [];
  // 12 base speed cards (3 each of 1, 2, 3, 4)
  for (let v = 1; v <= 4; v++) {
    for (let c = 0; c < 3; c++) {
      deck.push(makeCard('speed', v, String(v), ownerIdx));
    }
  }
  // 3 starting upgrade cards (0, 5, 1 extra Heat in deck)
  deck.push(makeCard('upgrade', 0, '0', ownerIdx, true));
  deck.push(makeCard('upgrade', 5, '5', ownerIdx, true));
  deck.push(makeCard('heat', 0, 'HEAT', ownerIdx));

  // Starting stress cards
  for (let s = 0; s < track.startingStress; s++) {
    deck.push(makeCard('stress', 0, '+', ownerIdx));
  }

  // Starting heat cards on the Engine
  const engine: HeatCard[] = [];
  for (let h = 0; h < track.startingHeat; h++) {
    engine.push(makeCard('heat', 0, 'HEAT', ownerIdx));
  }

  return { deck: shuffle(deck, rng), engine };
}

function drawCards(player: HeatPlayer, count: number, rng: () => number): HeatCard[] {
  const drawn: HeatCard[] = [];
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffle(player.discard, rng);
      player.discard = [];
    }
    const top = player.deck.pop();
    if (top) drawn.push(top);
  }
  return drawn;
}

/**
 * Flip cards from player's deck until a base 'speed' card (value 1..4) is found.
 * Other flipped cards (stress, heat, upgrade 0/5) go to discard per page 5 & 7 of rulebook.
 */
function flipPlusSymbol(player: HeatPlayer, rng: () => number): {
  speedCard: HeatCard | null;
  discarded: HeatCard[];
} {
  const discarded: HeatCard[] = [];
  let safety = 0;
  while (safety < 40) {
    safety++;
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffle(player.discard, rng);
      player.discard = [];
    }
    const card = player.deck.pop();
    if (!card) break;
    if (card.kind === 'speed') {
      return { speedCard: card, discarded };
    }
    discarded.push(card);
    player.discard.push(card);
  }
  return { speedCard: null, discarded };
}

export function getFinishDistance(track: TrackDef, laps: number): number {
  return track.spaces * laps;
}

export function getLapForPosition(position: number, track: TrackDef): number {
  if (position < 0) return 1;
  return Math.floor(position / track.spaces) + 1;
}

export function getSpaceOnLap(position: number, track: TrackDef): number {
  const mod = position % track.spaces;
  return mod < 0 ? mod + track.spaces : mod;
}

export function getRaceOrder(players: readonly HeatPlayer[]): number[] {
  return [...players]
    .sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishRank ?? 99) - (b.finishRank ?? 99);
      }
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.position !== b.position) return b.position - a.position;
      return a.lane - b.lane; // lane 0 = racing line (ahead on tie)
    })
    .map((p) => p.index);
}

function getCrossedCorners(
  fromPos: number,
  toPos: number,
  track: TrackDef,
  finishDist: number,
): CornerDef[] {
  const crossed: CornerDef[] = [];
  const start = Math.max(-5, fromPos);
  const effectiveEnd = Math.min(toPos, finishDist - 1); // Ignore corners past finish line!
  if (effectiveEnd <= start) return crossed;

  for (let lap = 0; lap <= Math.ceil(finishDist / track.spaces); lap++) {
    const lapOffset = lap * track.spaces;
    for (const c of track.corners) {
      const globalCornerPos = lapOffset + c.spaceIndex;
      if (globalCornerPos >= finishDist) continue;
      if (fromPos <= globalCornerPos && toPos > globalCornerPos) {
        crossed.push(c);
      }
    }
  }
  crossed.sort((a, b) => {
    const aMod = a.spaceIndex;
    const bMod = b.spaceIndex;
    return aMod - bMod;
  });
  return crossed;
}

export function getNextCornerAhead(position: number, track: TrackDef, finishDist: number): {
  corner: CornerDef;
  distance: number;
} | null {
  let best: { corner: CornerDef; distance: number } | null = null;
  const maxLap = Math.ceil(finishDist / track.spaces);
  for (let lap = 0; lap <= maxLap; lap++) {
    const offset = lap * track.spaces;
    for (const c of track.corners) {
      const pos = offset + c.spaceIndex;
      if (pos >= finishDist) continue;
      if (pos >= position) {
        const dist = pos - position;
        if (!best || dist < best.distance) {
          best = { corner: c, distance: dist };
        }
      }
    }
  }
  return best;
}

function placeCarWithBlocking(
  player: HeatPlayer,
  targetPos: number,
  players: readonly HeatPlayer[],
): { pos: number; lane: 0 | 1 } {
  let candidate = targetPos;
  while (candidate > -20) {
    const occupied = players.filter((p) => p.index !== player.index && !p.finished && p.position === candidate);
    if (occupied.length === 0) {
      return { pos: candidate, lane: 0 };
    }
    if (occupied.length === 1) {
      const takenLane = occupied[0].lane;
      return { pos: candidate, lane: takenLane === 0 ? 1 : 0 };
    }
    // Both lanes full -> blocked, move back one space
    candidate -= 1;
  }
  return { pos: targetPos, lane: 0 };
}

export function canPlayerSlipstream(player: HeatPlayer, players: readonly HeatPlayer[], finishDist: number): boolean {
  if (player.slipstreamUsedThisTurn || player.finished || player.position >= finishDist) return false;
  return players.some(
    (other) =>
      other.index !== player.index &&
      !other.finished &&
      (other.position === player.position || other.position === player.position + 1),
  );
}

const AI_NAMES = ['Verstappen AI', 'Senna AI', 'Lauda AI', 'Clark AI', 'Prost AI', 'Fangio AI'];

export function createHeatRace(opts: {
  trackId: TrackId;
  laps?: number;
  humanName: string;
  humanLiveryId: string;
  aiCount: number;
  rng?: () => number;
}): HeatState {
  const rng = opts.rng ?? Math.random;
  const track = HEAT_TRACKS[opts.trackId];
  const laps = opts.laps ?? track.defaultLaps;
  const totalPlayers = Math.min(6, Math.max(2, opts.aiCount + 1));

  const humanLivery = CAR_LIVERIES.find((l) => l.id === opts.humanLiveryId) ?? CAR_LIVERIES[2];
  const otherLiveries = CAR_LIVERIES.filter((l) => l.id !== humanLivery.id);
  const usedLiveries = [humanLivery, ...otherLiveries.slice(0, totalPlayers - 1)];

  const players: HeatPlayer[] = usedLiveries.map((livery, idx) => {
    const { deck, engine } = buildStartingDeck(idx, track, rng);
    const p: HeatPlayer = {
      index: idx,
      name: idx === 0 ? opts.humanName : AI_NAMES[(idx - 1) % AI_NAMES.length],
      isHuman: idx === 0,
      livery,
      gear: 1,
      position: -(Math.floor(idx / 2) + 1),
      lane: (idx % 2) as 0 | 1,
      deck,
      hand: [],
      discard: [],
      engine,
      playArea: [],
      flippedCards: [],
      totalSpeedThisTurn: 0,
      hasAdrenaline: false,
      adrenalineSpeedUsed: false,
      adrenalineCooldownUsed: false,
      cooldownRemaining: 0,
      boostUsedThisTurn: false,
      slipstreamUsedThisTurn: false,
      spinOutThisTurn: false,
      pendingCorners: [],
      finished: false,
      finishRound: null,
      finishRank: null,
      lastAction: 'Startopstelling',
    };
    p.hand = drawCards(p, 7, rng);
    return p;
  });

  // Shuffle starting grid slots fairly
  const gridSlots = shuffle(
    players.map((p) => ({ pos: p.position, lane: p.lane })),
    rng,
  );
  players.forEach((p, idx) => {
    p.position = gridSlots[idx].pos;
    p.lane = gridSlots[idx].lane;
  });

  const order = getRaceOrder(players);
  assignAdrenaline(players, order);

  return {
    phase: 'gear',
    trackId: opts.trackId,
    targetLaps: laps,
    round: 1,
    players,
    turnOrder: order,
    activeOrderPos: 0,
    stressSupply: Math.max(0, 37 - totalPlayers * track.startingStress),
    log: [`Start op ${track.name} (${laps} ${laps === 1 ? 'ronde' : 'rondes'}).`],
    message: 'Stap 1: Kies je versnelling (±1 gratis, ±2 kost 1 Heat).',
    humanGearShiftPaid: false,
    selectedCardIds: [],
    fxEvent: null,
  };
}

function assignAdrenaline(players: HeatPlayer[], order: number[]): void {
  const active = order.filter((idx) => !players[idx].finished);
  const countAdrenaline = players.length >= 5 ? 2 : 1;
  players.forEach((p) => {
    p.hasAdrenaline = false;
    p.adrenalineSpeedUsed = false;
    p.adrenalineCooldownUsed = false;
  });
  for (let i = 0; i < countAdrenaline; i++) {
    const idx = active[active.length - 1 - i];
    if (idx !== undefined) {
      players[idx].hasAdrenaline = true;
    }
  }
}

function cloneState(s: HeatState): HeatState {
  return {
    ...s,
    players: s.players.map((p) => ({
      ...p,
      deck: [...p.deck],
      hand: [...p.hand],
      discard: [...p.discard],
      engine: [...p.engine],
      playArea: [...p.playArea],
      flippedCards: [...p.flippedCards],
      pendingCorners: [...p.pendingCorners],
    })),
    turnOrder: [...s.turnOrder],
    log: [...s.log],
    selectedCardIds: [...s.selectedCardIds],
  };
}

function addLog(s: HeatState, line: string): void {
  s.log = [line, ...s.log].slice(0, 14);
}

function nextFx(s: HeatState, kind: NonNullable<HeatState['fxEvent']>['kind'], playerIndex: number): void {
  s.fxEvent = { seq: (s.fxEvent?.seq ?? 0) + 1, kind, playerIndex };
}

function isShiftLegal(from: HeatGear, to: HeatGear, engineHeat: number): { ok: boolean; heatCost: number } {
  const diff = Math.abs(to - from);
  if (diff <= 1) return { ok: true, heatCost: 0 };
  if (diff === 2) {
    return { ok: engineHeat >= 1, heatCost: 1 };
  }
  return { ok: false, heatCost: 0 };
}

export function getAllowedGears(player: HeatPlayer): Array<{ gear: HeatGear; heatCost: number }> {
  const res: Array<{ gear: HeatGear; heatCost: number }> = [];
  for (let g = 1; g <= 4; g++) {
    const check = isShiftLegal(player.gear, g as HeatGear, player.engine.length);
    if (check.ok) res.push({ gear: g as HeatGear, heatCost: check.heatCost });
  }
  return res;
}

export function chooseHumanGear(state: HeatState, targetGear: HeatGear): HeatState {
  if (state.phase !== 'gear') return state;
  const s = cloneState(state);
  const human = s.players[0];
  const check = isShiftLegal(human.gear, targetGear, human.engine.length);
  if (!check.ok) return state;

  if (check.heatCost > 0) {
    const paid = human.engine.pop();
    if (paid) human.discard.push(paid);
    nextFx(s, 'heat', 0);
    addLog(s, `${human.name} schakelt 2 stappen naar versnelling ${targetGear} (−1 Heat).`);
  } else {
    addLog(s, `${human.name} kiest versnelling ${targetGear}.`);
  }

  human.gear = targetGear;
  human.cooldownRemaining = getCooldownForGear(targetGear);
  s.humanGearShiftPaid = check.heatCost > 0;
  s.selectedCardIds = [];
  s.phase = 'playCards';
  s.message = `Stap 2: Speel precies ${targetGear} ${targetGear === 1 ? 'kaart' : 'kaarten'} (geen Heat-kaarten).`;
  return s;
}

function chooseAiGearAndCards(player: HeatPlayer, track: TrackDef, finishDist: number): {
  gear: HeatGear;
  cardIds: string[];
  heatCost: number;
} {
  const playable = player.hand.filter((c) => c.kind !== 'heat');
  const nextCorner = getNextCornerAhead(player.position, track, finishDist);
  const distToCorner = nextCorner?.distance ?? 99;
  const limit = nextCorner?.corner.speedLimit ?? 99;

  const allowed = getAllowedGears(player).filter((a) => a.gear <= playable.length || playable.length === 0);
  if (allowed.length === 0) {
    return { gear: player.gear, cardIds: playable.map((c) => c.id), heatCost: 0 };
  }

  // Prefer higher gear on straights, lower gear approaching tight corners or when low on Heat
  let best = allowed[0];
  let bestScore = -999;

  for (const opt of allowed) {
    let sc = opt.gear * 12;
    const avgSpeed = opt.gear * 2.5;
    if (distToCorner <= 8 && avgSpeed > limit + 1) sc -= (avgSpeed - limit) * 10;
    if (distToCorner <= 5 && avgSpeed > limit + player.engine.length) sc -= 50;
    if (player.engine.length <= 1 && opt.gear >= 3) sc -= 18;
    if (player.hand.filter((c) => c.kind === 'heat').length >= 3 && opt.gear === 1) sc += 28;
    sc -= opt.heatCost * 14;
    if (sc > bestScore) {
      bestScore = sc;
      best = opt;
    }
  }

  // Pick cards to match best gear
  const sorted = [...playable].sort((a, b) => {
    const valA = a.kind === 'stress' ? 2.5 : a.value;
    const valB = b.kind === 'stress' ? 2.5 : b.value;
    if (distToCorner <= 7 && avgSpeedFor(best.gear) > limit) {
      return valA - valB; // slow down safely for corner
    }
    return valB - valA; // push speed on straight
  });

  return {
    gear: best.gear,
    cardIds: sorted.slice(0, best.gear).map((c) => c.id),
    heatCost: best.heatCost,
  };
}

function avgSpeedFor(gear: number): number {
  return gear * 2.6;
}

export function confirmHumanPlayCards(
  state: HeatState,
  cardIds: string[],
  rng: () => number = Math.random,
): HeatState {
  if (state.phase !== 'playCards') return state;
  const s = cloneState(state);
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const human = s.players[0];

  const playableCount = human.hand.filter((c) => c.kind !== 'heat').length;

  // "Onmogelijke hand": not enough playable cards for chosen gear!
  if (playableCount < human.gear) {
    human.gear = 1;
    human.lastAction = 'Onmogelijke hand (reset naar 1)';
    addLog(s, `${human.name} had een onmogelijke hand en blijft staan (versnelling 1).`);
    // AI pick simultaneously
    setupAiPlans(s, track, finishDist);
    // Skip straight to round turn order
    s.turnOrder = getRaceOrder(s.players);
    s.activeOrderPos = 0;
    s.selectedCardIds = [];
    s.phase = 'react';
    return advanceToHumanOrFinish(s, rng);
  }

  if (cardIds.length !== human.gear) return state;
  const idSet = new Set(cardIds);
  const chosen = human.hand.filter((c) => idSet.has(c.id));
  if (chosen.some((c) => c.kind === 'heat') || chosen.length !== human.gear) return state;

  human.hand = human.hand.filter((c) => !idSet.has(c.id));
  human.playArea = chosen;
  human.flippedCards = [];
  human.totalSpeedThisTurn = 0;
  human.boostUsedThisTurn = false;
  human.slipstreamUsedThisTurn = false;
  human.spinOutThisTurn = false;
  human.pendingCorners = [];
  human.cooldownRemaining = getCooldownForGear(human.gear);

  // AI pick simultaneously
  setupAiPlans(s, track, finishDist);

  s.turnOrder = getRaceOrder(s.players);
  s.activeOrderPos = 0;
  s.selectedCardIds = [];
  s.phase = 'react';

  return advanceToHumanOrFinish(s, rng);
}

function setupAiPlans(s: HeatState, track: TrackDef, finishDist: number): void {
  for (let i = 1; i < s.players.length; i++) {
    const ai = s.players[i];
    if (ai.finished) continue;
    const plan = chooseAiGearAndCards(ai, track, finishDist);
    if (plan.heatCost > 0) {
      const paid = ai.engine.pop();
      if (paid) ai.discard.push(paid);
    }
    ai.gear = plan.gear;
    ai.cooldownRemaining = getCooldownForGear(plan.gear);
    const idSet = new Set(plan.cardIds);
    ai.playArea = ai.hand.filter((c) => idSet.has(c.id));
    ai.hand = ai.hand.filter((c) => !idSet.has(c.id));
    ai.flippedCards = [];
    ai.totalSpeedThisTurn = 0;
    ai.boostUsedThisTurn = false;
    ai.slipstreamUsedThisTurn = false;
    ai.spinOutThisTurn = false;
    ai.pendingCorners = [];
  }
}

function revealAndMovePlayer(s: HeatState, playerIdx: number, rng: () => number): void {
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const p = s.players[playerIdx];
  if (p.finished || p.playArea.length === 0) return;

  let speed = 0;
  const flipped: HeatCard[] = [];
  for (const c of p.playArea) {
    if (c.kind === 'stress') {
      const res = flipPlusSymbol(p, rng);
      if (res.speedCard) {
        speed += res.speedCard.value;
        flipped.push(res.speedCard);
      }
    } else {
      speed += c.value;
    }
  }
  p.flippedCards = flipped;
  p.totalSpeedThisTurn = speed;

  const fromPos = p.position;
  const placed = placeCarWithBlocking(p, fromPos + speed, s.players);
  p.position = placed.pos;
  p.lane = placed.lane;
  p.pendingCorners = getCrossedCorners(fromPos, p.position, track, finishDist);
  p.lastAction = `Snelheid ${speed}`;
  nextFx(s, 'move', playerIdx);

  addLog(
    s,
    `${p.name} (V${p.gear}) rijdt +${speed}${flipped.length > 0 ? ` (stress +${flipped.map((f) => f.value).join('+')})` : ''}.`,
  );
  checkFinish(s, p, finishDist);
}

function checkFinish(s: HeatState, p: HeatPlayer, finishDist: number): void {
  if (!p.finished && p.position >= finishDist) {
    const rank = s.players.filter((x) => x.finished).length + 1;
    p.finished = true;
    p.finishRound = s.round;
    p.finishRank = rank;
    p.pendingCorners = [];
    nextFx(s, 'finish', p.index);
    addLog(s, `🏁 ${p.name} finisht op plaats #${rank}!`);
  }
}

function resolveAiFullTurn(s: HeatState, playerIdx: number, rng: () => number): void {
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const p = s.players[playerIdx];
  if (p.finished) return;

  revealAndMovePlayer(s, playerIdx, rng);
  if (p.finished) {
    finishPlayerTurn(s, p, rng);
    return;
  }

  // Adrenaline speed +1 if behind and safe before next corner
  if (p.hasAdrenaline && !p.adrenalineSpeedUsed) {
    const nextC = getNextCornerAhead(p.position, track, finishDist);
    if (!nextC || nextC.distance > 1 || p.totalSpeedThisTurn + 1 <= nextC.corner.speedLimit) {
      p.adrenalineSpeedUsed = true;
      p.totalSpeedThisTurn += 1;
      const fromPos = p.position;
      const placed = placeCarWithBlocking(p, fromPos + 1, s.players);
      p.position = placed.pos;
      p.lane = placed.lane;
      p.pendingCorners.push(...getCrossedCorners(fromPos, p.position, track, finishDist));
      checkFinish(s, p, finishDist);
    }
  }

  // Cooldown Heat cards from hand
  let cools = p.cooldownRemaining + (p.hasAdrenaline && !p.adrenalineCooldownUsed ? 1 : 0);
  while (cools > 0) {
    const heatIdx = p.hand.findIndex((c) => c.kind === 'heat');
    if (heatIdx < 0) break;
    const [heatCard] = p.hand.splice(heatIdx, 1);
    p.engine.push(heatCard);
    cools--;
  }

  // AI Boost on long straight if plenty of Heat left
  if (!p.finished && !p.boostUsedThisTurn && p.engine.length >= 3) {
    const nextC = getNextCornerAhead(p.position, track, finishDist);
    if (!nextC || nextC.distance > 5) {
      const heatCard = p.engine.pop();
      if (heatCard) {
        p.discard.push(heatCard);
        p.boostUsedThisTurn = true;
        const res = flipPlusSymbol(p, rng);
        const bonus = res.speedCard?.value ?? 0;
        if (res.speedCard) p.flippedCards.push(res.speedCard);
        p.totalSpeedThisTurn += bonus;
        const fromPos = p.position;
        const placed = placeCarWithBlocking(p, fromPos + bonus, s.players);
        p.position = placed.pos;
        p.lane = placed.lane;
        p.pendingCorners.push(...getCrossedCorners(fromPos, p.position, track, finishDist));
        addLog(s, `${p.name} gebruikt Boost (+${bonus}!).`);
        checkFinish(s, p, finishDist);
      }
    }
  }

  // AI Slipstream
  if (!p.finished && canPlayerSlipstream(p, s.players, finishDist)) {
    const fromPos = p.position;
    const target = Math.min(finishDist - 1, fromPos + 2);
    if (target > fromPos) {
      const placed = placeCarWithBlocking(p, target, s.players);
      p.position = placed.pos;
      p.lane = placed.lane;
      p.slipstreamUsedThisTurn = true;
      p.pendingCorners.push(...getCrossedCorners(fromPos, p.position, track, finishDist));
      addLog(s, `${p.name} pakt Slipstream (+2 vakken).`);
    }
  }

  // Corner check
  resolveCorners(s, p);

  // Replenish
  finishPlayerTurn(s, p, rng);
}

function resolveCorners(s: HeatState, p: HeatPlayer): void {
  const track = HEAT_TRACKS[s.trackId];
  if (p.finished || p.pendingCorners.length === 0) return;

  for (const corner of p.pendingCorners) {
    if (p.totalSpeedThisTurn <= corner.speedLimit) continue;
    const excess = p.totalSpeedThisTurn - corner.speedLimit;
    if (p.engine.length >= excess) {
      for (let i = 0; i < excess; i++) {
        const h = p.engine.pop();
        if (h) p.discard.push(h);
      }
      nextFx(s, 'heat', p.index);
      addLog(s, `${p.name} rijdt ${p.totalSpeedThisTurn} in ${corner.name} (limiet ${corner.speedLimit}) → −${excess} Heat.`);
    } else {
      // SPIN-OUT! (Uit de bocht vliegen)
      while (p.engine.length > 0) {
        const h = p.engine.pop();
        if (h) p.discard.push(h);
      }
      const stressPenalty = p.gear <= 2 ? 1 : 2;
      for (let i = 0; i < stressPenalty && s.stressSupply > 0; i++) {
        p.hand.push(makeCard('stress', 0, '+', p.index));
        s.stressSupply--;
      }
      const lapBase = Math.floor((p.position - 1) / track.spaces) * track.spaces;
      const beforeCorner = Math.max(0, lapBase + corner.spaceIndex);
      const placed = placeCarWithBlocking(p, beforeCorner, s.players);
      p.position = placed.pos;
      p.lane = placed.lane;
      p.gear = 1;
      p.spinOutThisTurn = true;
      p.lastAction = `Uit de bocht! (+${stressPenalty} Stress)`;
      nextFx(s, 'spinout', p.index);
      addLog(
        s,
        `💥 ${p.name} vliegt uit ${corner.name}! Teruggezet, versnelling 1, +${stressPenalty} Stress.`,
      );
      break;
    }
  }
  p.pendingCorners = [];
}

function finishPlayerTurn(s: HeatState, p: HeatPlayer, rng: () => number): void {
  p.discard.push(...p.playArea, ...p.flippedCards);
  p.playArea = [];
  p.flippedCards = [];
  const need = Math.max(0, 7 - p.hand.length);
  if (need > 0) {
    p.hand.push(...drawCards(p, need, rng));
  }
}

function advanceToHumanOrFinish(s: HeatState, rng: () => number): HeatState {
  while (s.activeOrderPos < s.turnOrder.length) {
    const idx = s.turnOrder[s.activeOrderPos];
    const p = s.players[idx];
    if (p.finished) {
      s.activeOrderPos++;
      continue;
    }
    if (p.isHuman) {
      revealAndMovePlayer(s, 0, rng);
      if (p.finished) {
        finishPlayerTurn(s, p, rng);
        s.activeOrderPos++;
        continue;
      }
      s.phase = 'react';
      s.message = `Stap 4–6: Gebruik Afkoeling (${p.cooldownRemaining}), Boost, Adrenaline of Slipstream.`;
      return s;
    }
    resolveAiFullTurn(s, idx, rng);
    s.activeOrderPos++;
  }

  // Round complete!
  if (s.players.every((p) => p.finished)) {
    s.phase = 'finished';
    s.message = 'Alle auto’s hebben de finish bereikt!';
    return s;
  }

  s.round += 1;
  s.turnOrder = getRaceOrder(s.players);
  s.activeOrderPos = 0;
  assignAdrenaline(s.players, s.turnOrder);

  if (s.players[0].finished) {
    // Auto-run remaining AI rounds quickly until all finish
    const track = HEAT_TRACKS[s.trackId];
    const finishDist = getFinishDistance(track, s.targetLaps);
    let safety = 0;
    while (!s.players.every((p) => p.finished) && safety < 40) {
      safety++;
      setupAiPlans(s, track, finishDist);
      const order = getRaceOrder(s.players);
      for (const aiIdx of order) {
        if (!s.players[aiIdx].finished) {
          resolveAiFullTurn(s, aiIdx, rng);
        }
      }
      if (!s.players.every((p) => p.finished)) {
        s.round += 1;
      }
    }
    s.phase = 'finished';
    s.message = 'Race afgelopen! Bekijk de Eregalerij.';
    return s;
  }

  s.phase = 'gear';
  s.message = `Ronde ${s.round}: Kies je nieuwe versnelling.`;
  return s;
}

export function humanCooldownOneHeat(state: HeatState): HeatState {
  if (state.phase !== 'react') return state;
  const s = cloneState(state);
  const h = s.players[0];
  const hasAvail = h.cooldownRemaining > 0 || (h.hasAdrenaline && !h.adrenalineCooldownUsed);
  if (!hasAvail) return state;

  const idx = h.hand.findIndex((c) => c.kind === 'heat');
  if (idx < 0) return state;
  const [heatCard] = h.hand.splice(idx, 1);
  h.engine.push(heatCard);

  if (h.cooldownRemaining > 0) h.cooldownRemaining--;
  else h.adrenalineCooldownUsed = true;

  nextFx(s, 'cool', 0);
  addLog(s, `${h.name} koelt 1 Heat af terug naar de motor.`);
  return s;
}

export function humanUseAdrenalineSpeed(state: HeatState): HeatState {
  if (state.phase !== 'react') return state;
  const s = cloneState(state);
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const h = s.players[0];
  if (!h.hasAdrenaline || h.adrenalineSpeedUsed || h.finished) return state;

  h.adrenalineSpeedUsed = true;
  h.totalSpeedThisTurn += 1;
  const fromPos = h.position;
  const placed = placeCarWithBlocking(h, fromPos + 1, s.players);
  h.position = placed.pos;
  h.lane = placed.lane;
  h.pendingCorners.push(...getCrossedCorners(fromPos, h.position, track, finishDist));
  checkFinish(s, h, finishDist);
  nextFx(s, 'boost', 0);
  addLog(s, `${h.name} gebruikt Adrenaline (+1 snelheid).`);
  return s;
}

export function humanUseBoost(state: HeatState, rng: () => number = Math.random): HeatState {
  if (state.phase !== 'react') return state;
  const s = cloneState(state);
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const h = s.players[0];
  if (h.boostUsedThisTurn || h.engine.length === 0 || h.finished) return state;

  const heatCard = h.engine.pop();
  if (!heatCard) return state;
  h.discard.push(heatCard);
  h.boostUsedThisTurn = true;

  const res = flipPlusSymbol(h, rng);
  const bonus = res.speedCard?.value ?? 0;
  if (res.speedCard) h.flippedCards.push(res.speedCard);
  h.totalSpeedThisTurn += bonus;

  const fromPos = h.position;
  const placed = placeCarWithBlocking(h, fromPos + bonus, s.players);
  h.position = placed.pos;
  h.lane = placed.lane;
  h.pendingCorners.push(...getCrossedCorners(fromPos, h.position, track, finishDist));
  checkFinish(s, h, finishDist);
  nextFx(s, 'boost', 0);
  addLog(s, `${h.name} activeert Boost (−1 Heat → +${bonus} snelheid)!`);
  s.message = `Boost gaf +${bonus}! Totale snelheid: ${h.totalSpeedThisTurn}.`;
  return s;
}

export function humanUseSlipstream(state: HeatState): HeatState {
  if (state.phase !== 'react') return state;
  const s = cloneState(state);
  const track = HEAT_TRACKS[s.trackId];
  const finishDist = getFinishDistance(track, s.targetLaps);
  const h = s.players[0];
  if (!canPlayerSlipstream(h, s.players, finishDist)) return state;

  const fromPos = h.position;
  const target = Math.min(finishDist - 1, fromPos + 2);
  if (target <= fromPos) return state;
  const placed = placeCarWithBlocking(h, target, s.players);
  h.position = placed.pos;
  h.lane = placed.lane;
  h.slipstreamUsedThisTurn = true;
  h.pendingCorners.push(...getCrossedCorners(fromPos, h.position, track, finishDist));
  nextFx(s, 'slipstream', 0);
  addLog(s, `${h.name} pakt Slipstream (+2 vakken, snelheid blijft ${h.totalSpeedThisTurn}).`);
  return s;
}

export function humanFinishReactAndCheckCorners(state: HeatState): HeatState {
  if (state.phase !== 'react') return state;
  const s = cloneState(state);
  const h = s.players[0];
  resolveCorners(s, h);
  s.selectedCardIds = [];
  s.phase = 'discard';
  s.message = 'Stap 8: Leg optioneel snelheids-/upgradekaarten af, en rond af om aan te vullen tot 7.';
  return s;
}

export function humanToggleDiscardCard(state: HeatState, cardId: string): HeatState {
  if (state.phase !== 'discard') return state;
  const c = state.players[0].hand.find((x) => x.id === cardId);
  if (!c || c.kind === 'heat' || c.kind === 'stress') return state;
  const has = state.selectedCardIds.includes(cardId);
  return {
    ...state,
    selectedCardIds: has
      ? state.selectedCardIds.filter((id) => id !== cardId)
      : [...state.selectedCardIds, cardId],
  };
}

export function humanEndTurn(state: HeatState, rng: () => number = Math.random): HeatState {
  if (state.phase !== 'discard') return state;
  const s = cloneState(state);
  const h = s.players[0];
  if (s.selectedCardIds.length > 0) {
    const idSet = new Set(s.selectedCardIds);
    const discarded = h.hand.filter((c) => idSet.has(c.id) && c.kind !== 'heat' && c.kind !== 'stress');
    h.hand = h.hand.filter((c) => !discarded.includes(c));
    h.discard.push(...discarded);
    if (discarded.length > 0) {
      addLog(s, `${h.name} legt ${discarded.length} ${discarded.length === 1 ? 'kaart' : 'kaarten'} af.`);
    }
  }
  s.selectedCardIds = [];
  finishPlayerTurn(s, h, rng);
  s.activeOrderPos += 1;
  return advanceToHumanOrFinish(s, rng);
}
