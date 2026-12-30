import {
  createOldMaidDeck,
  shuffleCards,
  type PlayingCard,
  type Rank,
} from '../cards/types';

export type OldMaidPhase = 'playing' | 'gameOver';

export interface OldMaidPlayer {
  index: number;
  name: string;
  isHuman: boolean;
  hand: PlayingCard[];
  pairsDiscarded: number;
  finishedOrder: number | null; // 1, 2, 3 (null while still holding cards or loser)
}

export interface OldMaidState {
  phase: OldMaidPhase;
  players: OldMaidPlayer[];
  currentPlayer: number;
  drawFromPlayer: number;
  lastDrawnCard: PlayingCard | null;
  lastPairedRank: Rank | null;
  lastActor: number | null;
  loserIndex: number | null;
  removedCardLabel: string;
  turnCount: number;
  message: string;
}

export function isOldMaidCard(card: PlayingCard): boolean {
  return card.suit === 'S' && card.rank === 12;
}

/**
 * Removes all rank pairs from a hand, returning remaining unpaired cards and number of pairs formed.
 */
export function stripPairs(hand: readonly PlayingCard[]): {
  remaining: PlayingCard[];
  pairsRemoved: number;
  pairedRanks: Rank[];
} {
  const buckets = new Map<Rank, PlayingCard[]>();
  const remaining: PlayingCard[] = [];

  for (const card of hand) {
    // ♠Q (Old Maid / Zwarte Piet) must never pair with ♥Q or ♦Q
    if (isOldMaidCard(card)) {
      remaining.push(card);
      continue;
    }
    const arr = buckets.get(card.rank) ?? [];
    arr.push(card);
    buckets.set(card.rank, arr);
  }

  const pairedRanks: Rank[] = [];
  let pairsRemoved = 0;

  for (const [rank, cards] of buckets.entries()) {
    const countPairs = Math.floor(cards.length / 2);
    pairsRemoved += countPairs;
    for (let i = 0; i < countPairs; i++) {
      pairedRanks.push(rank);
    }
    if (cards.length % 2 === 1) {
      remaining.push(cards[cards.length - 1]);
    }
  }

  remaining.sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit));
  return { remaining, pairsRemoved, pairedRanks };
}

export function findNextActivePlayer(players: readonly OldMaidPlayer[], fromIndex: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIndex + step) % players.length;
    if (players[idx].hand.length > 0) return idx;
  }
  return fromIndex;
}

export function findPrevActivePlayer(players: readonly OldMaidPlayer[], fromIndex: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIndex - step + players.length) % players.length;
    if (players[idx].hand.length > 0) return idx;
  }
  return fromIndex;
}

export function createOldMaidGame(humanName = 'Jij', rng: () => number = Math.random): OldMaidState {
  const names = [humanName, 'Bas', 'Evi', 'Milan'];
  const deck = shuffleCards(createOldMaidDeck(), rng);
  const rawHands: PlayingCard[][] = [[], [], [], []];
  deck.forEach((card, i) => {
    rawHands[i % 4].push(card);
  });

  let nextFinishOrder = 1;
  const players: OldMaidPlayer[] = names.map((name, index) => {
    const stripped = stripPairs(rawHands[index]);
    const finishedOrder = stripped.remaining.length === 0 ? nextFinishOrder++ : null;
    return {
      index,
      name,
      isHuman: index === 0,
      hand: stripped.remaining,
      pairsDiscarded: stripped.pairsRemoved,
      finishedOrder,
    };
  });

  const activeCount = players.filter((p) => p.hand.length > 0).length;
  if (activeCount <= 1) {
    const loser = players.findIndex((p) => p.hand.length > 0);
    return {
      phase: 'gameOver',
      players,
      currentPlayer: 0,
      drawFromPlayer: 0,
      lastDrawnCard: null,
      lastPairedRank: null,
      lastActor: null,
      loserIndex: loser >= 0 ? loser : null,
      removedCardLabel: '♣Q',
      turnCount: 0,
      message: `${players[loser]?.name ?? 'Speler'} blijft zitten met de Zwarte Piet (♠Q)!`,
    };
  }

  const starter = players[0].hand.length > 0 ? 0 : findNextActivePlayer(players, 0);
  const target = findPrevActivePlayer(players, starter);

  return {
    phase: 'playing',
    players,
    currentPlayer: starter,
    drawFromPlayer: target,
    lastDrawnCard: null,
    lastPairedRank: null,
    lastActor: null,
    loserIndex: null,
    removedCardLabel: '♣Q',
    turnCount: 0,
    message: `Alle beginparen zijn afgelegd! ${players[starter].name} trekt een kaart bij ${players[target].name}.`,
  };
}

export function drawOldMaidCard(
  state: OldMaidState,
  sourceCardIndex: number,
  rng: () => number = Math.random,
): OldMaidState {
  if (state.phase !== 'playing') return state;

  const actorIdx = state.currentPlayer;
  const donorIdx = state.drawFromPlayer;
  const donor = state.players[donorIdx];
  if (!donor || donor.hand.length === 0 || actorIdx === donorIdx) return state;

  const safeIdx = Math.max(0, Math.min(donor.hand.length - 1, sourceCardIndex));
  const drawn = donor.hand[safeIdx];

  const nextDonorHand = donor.hand.filter((_, i) => i !== safeIdx);
  const actorHandCombined = [...state.players[actorIdx].hand, drawn];
  const stripped = stripPairs(actorHandCombined);

  let nextFinish = state.players.filter((p) => p.finishedOrder !== null).length + 1;
  const nextPlayers = state.players.map((p) => ({ ...p }));

  nextPlayers[donorIdx].hand = shuffleCards(nextDonorHand, rng);
  if (nextPlayers[donorIdx].hand.length === 0 && nextPlayers[donorIdx].finishedOrder === null) {
    nextPlayers[donorIdx].finishedOrder = nextFinish++;
  }

  nextPlayers[actorIdx].hand = stripped.remaining;
  nextPlayers[actorIdx].pairsDiscarded += stripped.pairsRemoved;
  if (nextPlayers[actorIdx].hand.length === 0 && nextPlayers[actorIdx].finishedOrder === null) {
    nextPlayers[actorIdx].finishedOrder = nextFinish++;
  }

  const remainingPlayers = nextPlayers.filter((p) => p.hand.length > 0);
  if (remainingPlayers.length <= 1) {
    const loserIdx = remainingPlayers[0]?.index ?? actorIdx;
    return {
      ...state,
      phase: 'gameOver',
      players: nextPlayers,
      lastDrawnCard: drawn,
      lastPairedRank: stripped.pairedRanks[0] ?? null,
      lastActor: actorIdx,
      loserIndex: loserIdx,
      turnCount: state.turnCount + 1,
      message: `${nextPlayers[loserIdx].name} blijft over met ♠Q (de Old Maid)!`,
    };
  }

  const nextActor = findNextActivePlayer(nextPlayers, actorIdx);
  const nextDonor = findPrevActivePlayer(nextPlayers, nextActor);
  const pairedRank = stripped.pairedRanks[0] ?? null;

  const statusParts: string[] = [];
  if (pairedRank !== null) {
    statusParts.push(`${nextPlayers[actorIdx].name} maakte een paar!`);
  } else {
    statusParts.push(`${nextPlayers[actorIdx].name} trok een kaart bij ${donor.name}.`);
  }
  statusParts.push(`Nu: ${nextPlayers[nextActor].name} trekt bij ${nextPlayers[nextDonor].name}.`);

  return {
    ...state,
    players: nextPlayers,
    currentPlayer: nextActor,
    drawFromPlayer: nextDonor,
    lastDrawnCard: drawn,
    lastPairedRank: pairedRank,
    lastActor: actorIdx,
    turnCount: state.turnCount + 1,
    message: statusParts.join(' '),
  };
}
