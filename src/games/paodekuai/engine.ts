import {
  createPaoDeKuaiDeck,
  pdkRankValue,
  shuffleCards,
  sortByPdkOrder,
  type PlayingCard,
  type Rank,
} from '../cards/types';

export type PdkComboType =
  | 'single'
  | 'pair'
  | 'triple'
  | 'triplePlus1'
  | 'triplePlus2'
  | 'straight'
  | 'consecutivePairs'
  | 'airplane'
  | 'bomb';

export interface PdkCombo {
  type: PdkComboType;
  mainRank: number; // pdkRankValue
  length: number; // card count
  sequenceLen?: number; // for straight / consecutivePairs / airplane
  cards: PlayingCard[];
  label: string;
}

export interface PdkPlayer {
  index: number;
  name: string;
  isHuman: boolean;
  hand: PlayingCard[];
  playedCount: number;
  score: number;
  lastRoundDelta: number;
}

export type PdkPhase = 'playing' | 'roundEnd';

export interface PdkState {
  phase: PdkPhase;
  round: number;
  players: PdkPlayer[];
  currentPlayer: number;
  leadPlayer: number;
  lastCombo: PdkCombo | null;
  lastComboPlayer: number | null;
  passStreak: number;
  mustInclude3Spades: boolean;
  lastActionByPlayer: Array<string>;
  bombBonuses: number[];
  winnerIndex: number | null;
  message: string;
}

export const PDK_PLAYER_NAMES = ['Jij', 'Lin', 'Mei'];

function countByRankVal(cards: readonly PlayingCard[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of cards) {
    const v = pdkRankValue(c.rank);
    m.set(v, (m.get(v) ?? 0) + 1);
  }
  return m;
}

function isConsecutive(values: readonly number[]): boolean {
  if (values.length < 2) return false;
  for (let i = 1; i < values.length; i++) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return true;
}

export function classifyPdkCombo(cards: readonly PlayingCard[]): PdkCombo | null {
  if (cards.length === 0) return null;
  const sorted = sortByPdkOrder(cards);
  const counts = countByRankVal(sorted);
  const entries = Array.from(counts.entries()).sort((a, b) => a[0] - b[0]);
  const n = sorted.length;

  // Single
  if (n === 1) {
    return { type: 'single', mainRank: entries[0][0], length: 1, cards: sorted, label: 'Enkele kaart' };
  }

  // Pair
  if (n === 2 && entries.length === 1) {
    return { type: 'pair', mainRank: entries[0][0], length: 2, cards: sorted, label: 'Paar' };
  }

  // Bomb (4 of a kind)
  if (n === 4 && entries.length === 1 && entries[0][1] === 4) {
    return { type: 'bomb', mainRank: entries[0][0], length: 4, cards: sorted, label: 'BOM!' };
  }

  // Triple
  if (n === 3 && entries.length === 1) {
    return { type: 'triple', mainRank: entries[0][0], length: 3, cards: sorted, label: 'Drie gelijke' };
  }

  // Triple + 1
  if (n === 4) {
    const triple = entries.find(([, cnt]) => cnt === 3);
    if (triple) {
      return { type: 'triplePlus1', mainRank: triple[0], length: 4, cards: sorted, label: 'Drie + 1' };
    }
  }

  // Triple + 2
  if (n === 5) {
    const triple = entries.find(([, cnt]) => cnt === 3);
    if (triple) {
      return { type: 'triplePlus2', mainRank: triple[0], length: 5, cards: sorted, label: 'Drie + 2' };
    }
  }

  // Straight (5+ consecutive singles, max rank A=14, no 2=15)
  if (
    n >= 5 &&
    entries.length === n &&
    entries.every(([val, cnt]) => cnt === 1 && val <= 14) &&
    isConsecutive(entries.map(([val]) => val))
  ) {
    return {
      type: 'straight',
      mainRank: entries[0][0],
      length: n,
      sequenceLen: n,
      cards: sorted,
      label: `Straat (${n})`,
    };
  }

  // Consecutive Pairs (2+ pairs, no 2=15)
  if (
    n >= 4 &&
    n % 2 === 0 &&
    entries.length === n / 2 &&
    entries.every(([val, cnt]) => cnt === 2 && val <= 14) &&
    isConsecutive(entries.map(([val]) => val))
  ) {
    return {
      type: 'consecutivePairs',
      mainRank: entries[0][0],
      length: n,
      sequenceLen: entries.length,
      cards: sorted,
      label: `Opeenvolgende paren (${entries.length})`,
    };
  }

  // Airplane (2+ consecutive triples, with 0 or 2×k wings)
  const triples = entries.filter(([val, cnt]) => cnt >= 3 && val <= 14).map(([val]) => val);
  if (triples.length >= 2) {
    // Check largest consecutive run of triples
    for (let start = 0; start < triples.length; start++) {
      let end = start;
      while (end + 1 < triples.length && triples[end + 1] === triples[end] + 1) end++;
      const seqLen = end - start + 1;
      if (seqLen >= 2) {
        const wingCount = n - seqLen * 3;
        if (wingCount === 0 || wingCount === seqLen * 2) {
          return {
            type: 'airplane',
            mainRank: triples[start],
            length: n,
            sequenceLen: seqLen,
            cards: sorted,
            label: `Vliegtuig (${seqLen})`,
          };
        }
      }
    }
  }

  return null;
}

export function canBeatPdk(candidate: PdkCombo, target: PdkCombo | null): boolean {
  if (!target) return true;
  if (candidate.type === 'bomb' && target.type !== 'bomb') return true;
  if (candidate.type === 'bomb' && target.type === 'bomb') {
    return candidate.mainRank > target.mainRank;
  }
  if (candidate.type !== target.type) return false;
  if (candidate.length !== target.length) return false;
  if (candidate.sequenceLen !== target.sequenceLen) return false;
  return candidate.mainRank > target.mainRank;
}

/**
 * Generates candidate legal plays for a hand against the current table combo.
 */
export function findLegalPdkMoves(
  hand: readonly PlayingCard[],
  target: PdkCombo | null,
  mustInclude3Spades: boolean,
  nextPlayerHasOneCard: boolean,
): PdkCombo[] {
  const byVal = new Map<number, PlayingCard[]>();
  for (const c of hand) {
    const v = pdkRankValue(c.rank);
    const arr = byVal.get(v) ?? [];
    arr.push(c);
    byVal.set(v, arr);
  }
  const vals = Array.from(byVal.keys()).sort((a, b) => a - b);
  const candidates: PdkCombo[] = [];

  const pushIfValid = (cards: PlayingCard[]) => {
    if (mustInclude3Spades && !cards.some((c) => c.suit === 'S' && c.rank === 3)) return;
    const combo = classifyPdkCombo(cards);
    if (!combo) return;
    if (!canBeatPdk(combo, target)) return;
    if (nextPlayerHasOneCard && combo.type === 'single') {
      const maxVal = Math.max(...hand.map((c) => pdkRankValue(c.rank)));
      if (combo.mainRank < maxVal) return;
    }
    candidates.push(combo);
  };

  // Singles
  if (!target || target.type === 'single') {
    for (const v of vals) {
      pushIfValid([byVal.get(v)![0]]);
    }
  }

  // Pairs
  if (!target || target.type === 'pair') {
    for (const v of vals) {
      const grp = byVal.get(v)!;
      if (grp.length >= 2) pushIfValid(grp.slice(0, 2));
    }
  }

  // Triples (+ optional 1 or 2 wings)
  for (const v of vals) {
    const grp = byVal.get(v)!;
    if (grp.length < 3) continue;
    const tri = grp.slice(0, 3);
    if (!target || target.type === 'triple') pushIfValid(tri);
    const rest = hand.filter((c) => pdkRankValue(c.rank) !== v);
    if ((!target || target.type === 'triplePlus1') && rest.length >= 1) {
      pushIfValid([...tri, rest[0]]);
    }
    if ((!target || target.type === 'triplePlus2') && rest.length >= 2) {
      pushIfValid([...tri, rest[0], rest[1]]);
    }
  }

  // Straights
  if (!target || target.type === 'straight') {
    const seqVals = vals.filter((v) => v <= 14);
    const reqLen = target?.type === 'straight' ? target.length : 5;
    for (let i = 0; i <= seqVals.length - reqLen; i++) {
      const slice = seqVals.slice(i, i + reqLen);
      if (isConsecutive(slice)) {
        pushIfValid(slice.map((v) => byVal.get(v)![0]));
      }
    }
  }

  // Consecutive pairs
  if (!target || target.type === 'consecutivePairs') {
    const pairVals = vals.filter((v) => v <= 14 && (byVal.get(v)?.length ?? 0) >= 2);
    const reqSeq = target?.type === 'consecutivePairs' ? target.sequenceLen ?? 2 : 2;
    for (let i = 0; i <= pairVals.length - reqSeq; i++) {
      const slice = pairVals.slice(i, i + reqSeq);
      if (isConsecutive(slice)) {
        pushIfValid(slice.flatMap((v) => byVal.get(v)!.slice(0, 2)));
      }
    }
  }

  // Bombs (always valid beating option unless 3♠ opening blocks non-3♠ bomb)
  for (const v of vals) {
    const grp = byVal.get(v)!;
    if (grp.length === 4) {
      pushIfValid(grp.slice(0, 4));
    }
  }

  // Deduplicate by sorted IDs
  const seen = new Set<string>();
  return candidates.filter((c) => {
    const key = c.cards.map((x) => x.id).sort().join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createPdkGame(humanName = 'Jij', rng: () => number = Math.random): PdkState {
  const players: PdkPlayer[] = [humanName, 'Lin', 'Mei'].map((name, index) => ({
    index,
    name,
    isHuman: index === 0,
    hand: [],
    playedCount: 0,
    score: 0,
    lastRoundDelta: 0,
  }));
  return dealPdkRound({
    phase: 'playing',
    round: 1,
    players,
    currentPlayer: 0,
    leadPlayer: 0,
    lastCombo: null,
    lastComboPlayer: null,
    passStreak: 0,
    mustInclude3Spades: true,
    lastActionByPlayer: ['', '', ''],
    bombBonuses: [0, 0, 0],
    winnerIndex: null,
    message: '',
  }, 1, 0, rng);
}

export function dealPdkRound(
  prev: PdkState,
  roundNumber: number,
  forcedStarter: number | null,
  rng: () => number = Math.random,
): PdkState {
  const deck = shuffleCards(createPaoDeKuaiDeck(), rng);
  const players: PdkPlayer[] = prev.players.map((p, idx) => ({
    ...p,
    hand: sortByPdkOrder(deck.slice(idx * 16, idx * 16 + 16)),
    playedCount: 0,
    lastRoundDelta: 0,
  }));

  const threeSpadesOwner = players.findIndex((p) =>
    p.hand.some((c) => c.suit === 'S' && c.rank === 3),
  );
  const mustInclude = roundNumber === 1 || forcedStarter === null;
  const starter = mustInclude
    ? threeSpadesOwner >= 0
      ? threeSpadesOwner
      : 0
    : forcedStarter;

  return {
    ...prev,
    phase: 'playing',
    round: roundNumber,
    players,
    currentPlayer: starter,
    leadPlayer: starter,
    lastCombo: null,
    lastComboPlayer: null,
    passStreak: 0,
    mustInclude3Spades: mustInclude,
    lastActionByPlayer: ['', '', ''],
    bombBonuses: [0, 0, 0],
    winnerIndex: null,
    message: mustInclude
      ? `${players[starter].name} heeft ♠3 en opent de ronde!`
      : `${players[starter].name} won de vorige ronde en opent.`,
  };
}

export function playPdkCards(state: PdkState, playerIndex: number, cardIds: string[]): {
  state: PdkState;
  error?: string;
} {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) {
    return { state, error: 'Niet jouw beurt.' };
  }
  const player = state.players[playerIndex];
  const idSet = new Set(cardIds);
  const chosen = player.hand.filter((c) => idSet.has(c.id));
  if (chosen.length === 0 || chosen.length !== cardIds.length) {
    return { state, error: 'Ongeldige kaartselectie.' };
  }
  if (state.mustInclude3Spades && !chosen.some((c) => c.suit === 'S' && c.rank === 3)) {
    return { state, error: 'De opening moet ♠3 bevatten!' };
  }
  const combo = classifyPdkCombo(chosen);
  if (!combo) {
    return { state, error: 'Geen geldige combinatie.' };
  }
  if (!canBeatPdk(combo, state.lastCombo)) {
    return { state, error: 'Deze combinatie slaat de tafel niet.' };
  }

  // Single-card warning rule (报单)
  const nextPlayerIdx = (playerIndex + 1) % 3;
  if (state.players[nextPlayerIdx].hand.length === 1 && combo.type === 'single') {
    const maxHandVal = Math.max(...player.hand.map((c) => pdkRankValue(c.rank)));
    if (combo.mainRank < maxHandVal) {
      return { state, error: 'Volgende speler heeft 1 kaart! Speel je hoogste enkele kaart.' };
    }
  }

  const nextPlayers = state.players.map((p, idx) =>
    idx === playerIndex
      ? {
          ...p,
          hand: p.hand.filter((c) => !idSet.has(c.id)),
          playedCount: p.playedCount + 1,
        }
      : p,
  );
  const nextActions = [...state.lastActionByPlayer];
  nextActions[playerIndex] = combo.label;

  const nextBombBonuses = [...state.bombBonuses];
  if (combo.type === 'bomb') {
    nextBombBonuses[playerIndex] += 20;
    for (let i = 0; i < 3; i++) {
      if (i !== playerIndex) nextBombBonuses[i] -= 10;
    }
  }

  // Check round win
  if (nextPlayers[playerIndex].hand.length === 0) {
    let winCardPts = 0;
    const scoredPlayers = nextPlayers.map((p, idx) => {
      if (idx === playerIndex) return p;
      const mult = p.playedCount === 0 ? 2 : 1;
      const penalty = p.hand.length * mult;
      winCardPts += penalty;
      const delta = -penalty + nextBombBonuses[idx];
      return { ...p, lastRoundDelta: delta, score: p.score + delta };
    });
    const winnerDelta = winCardPts + nextBombBonuses[playerIndex];
    scoredPlayers[playerIndex] = {
      ...scoredPlayers[playerIndex],
      lastRoundDelta: winnerDelta,
      score: scoredPlayers[playerIndex].score + winnerDelta,
    };

    return {
      state: {
        ...state,
        phase: 'roundEnd',
        players: scoredPlayers,
        lastCombo: combo,
        lastComboPlayer: playerIndex,
        passStreak: 0,
        mustInclude3Spades: false,
        lastActionByPlayer: nextActions,
        bombBonuses: nextBombBonuses,
        winnerIndex: playerIndex,
        message: `${scoredPlayers[playerIndex].name} is als eerste leeg en wint ronde ${state.round}!`,
      },
    };
  }

  return {
    state: {
      ...state,
      players: nextPlayers,
      currentPlayer: nextPlayerIdx,
      lastCombo: combo,
      lastComboPlayer: playerIndex,
      passStreak: 0,
      mustInclude3Spades: false,
      lastActionByPlayer: nextActions,
      bombBonuses: nextBombBonuses,
      message: `${player.name} speelt ${combo.label}. ${nextPlayers[nextPlayerIdx].name} is aan de beurt.`,
    },
  };
}

export function passPdkTurn(state: PdkState, playerIndex: number): {
  state: PdkState;
  error?: string;
} {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) {
    return { state, error: 'Niet jouw beurt.' };
  }
  if (!state.lastCombo) {
    return { state, error: 'Je mag niet passen wanneer je de ronde opent.' };
  }

  // Mandatory play rule: cannot pass if player has a legal beating move
  const nextPlayerIdx = (playerIndex + 1) % 3;
  const legalMoves = findLegalPdkMoves(
    state.players[playerIndex].hand,
    state.lastCombo,
    false,
    state.players[nextPlayerIdx].hand.length === 1,
  );
  if (legalMoves.length > 0) {
    return { state, error: 'Je moet spelen als je de tafel kunt slaan!' };
  }

  const nextActions = [...state.lastActionByPlayer];
  nextActions[playerIndex] = 'Pas';
  const nextPassStreak = state.passStreak + 1;

  if (nextPassStreak >= 2 && state.lastComboPlayer !== null) {
    const newLead = state.lastComboPlayer;
    return {
      state: {
        ...state,
        currentPlayer: newLead,
        leadPlayer: newLead,
        lastCombo: null,
        passStreak: 0,
        lastActionByPlayer: ['', '', ''],
        message: `Iedereen past! ${state.players[newLead].name} mag vrij uitkomen.`,
      },
    };
  }

  return {
    state: {
      ...state,
      currentPlayer: nextPlayerIdx,
      passStreak: nextPassStreak,
      lastActionByPlayer: nextActions,
      message: `${state.players[playerIndex].name} past. ${state.players[nextPlayerIdx].name} is aan de beurt.`,
    },
  };
}

export function chooseAiPdkMove(state: PdkState, playerIndex: number): string[] | null {
  const nextIdx = (playerIndex + 1) % 3;
  const moves = findLegalPdkMoves(
    state.players[playerIndex].hand,
    state.lastCombo,
    state.mustInclude3Spades,
    state.players[nextIdx].hand.length === 1,
  );
  if (moves.length === 0) return null;

  // Prefer emptying hand or longer non-bomb combos first, saving bombs for beating
  moves.sort((a, b) => {
    const aWins = a.length === state.players[playerIndex].hand.length ? 1 : 0;
    const bWins = b.length === state.players[playerIndex].hand.length ? 1 : 0;
    if (aWins !== bWins) return bWins - aWins;

    const aIsBomb = a.type === 'bomb' ? 1 : 0;
    const bIsBomb = b.type === 'bomb' ? 1 : 0;
    if (aIsBomb !== bIsBomb) return aIsBomb - bIsBomb;

    if (state.lastCombo === null && a.length !== b.length) {
      return b.length - a.length;
    }
    return a.mainRank - b.mainRank;
  });

  return moves[0].cards.map((c) => c.id);
}

export function getPdkHintCards(state: PdkState, playerIndex: number): string[] | null {
  return chooseAiPdkMove(state, playerIndex);
}

export type { Rank };
