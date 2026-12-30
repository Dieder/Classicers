import {
  createStandardDeck,
  shuffleCards,
  sortBySuitThenRank,
  type PlayingCard,
} from '../cards/types';

export type HeartsPassDir = 'left' | 'right' | 'across' | 'keep';
export type HeartsPhase = 'passing' | 'playing' | 'trickEnd' | 'roundEnd' | 'gameOver';

export interface HeartsPlayer {
  index: number;
  name: string;
  isHuman: boolean;
  hand: PlayingCard[];
  tricksWon: PlayingCard[];
  roundPoints: number;
  totalPoints: number;
}

export interface HeartsTrickCard {
  playerIndex: number;
  card: PlayingCard;
}

export interface HeartsState {
  phase: HeartsPhase;
  round: number;
  passDir: HeartsPassDir;
  players: HeartsPlayer[];
  currentPlayer: number;
  trick: HeartsTrickCard[];
  trickNumber: number; // 1..13
  heartsBroken: boolean;
  lastTrickWinner: number | null;
  lastTrickCards: HeartsTrickCard[];
  moonShooter: number | null;
  message: string;
  humanPassSelection: string[]; // card IDs
  pendingPasses: string[][]; // length 4
  targetScore: number;
}

const PASS_CYCLE: HeartsPassDir[] = ['left', 'right', 'across', 'keep'];

export const HEARTS_PLAYER_NAMES = ['Jij', 'Anna', 'Bram', 'Clara'];

export function isQueenOfSpades(c: PlayingCard): boolean {
  return c.suit === 'S' && c.rank === 12;
}

export function cardPenaltyPoints(c: PlayingCard): number {
  if (isQueenOfSpades(c)) return 13;
  if (c.suit === 'H') return 1;
  return 0;
}

export function getPassDirection(round: number): HeartsPassDir {
  return PASS_CYCLE[(round - 1) % 4];
}

export function getPassTarget(fromIndex: number, dir: HeartsPassDir): number {
  if (dir === 'left') return (fromIndex + 1) % 4;
  if (dir === 'right') return (fromIndex + 3) % 4;
  if (dir === 'across') return (fromIndex + 2) % 4;
  return fromIndex;
}

export function createHeartsGame(humanName = 'Jij', targetScore = 100): HeartsState {
  const names = [humanName, 'Anna', 'Bram', 'Clara'];
  const players: HeartsPlayer[] = names.map((name, index) => ({
    index,
    name,
    isHuman: index === 0,
    hand: [],
    tricksWon: [],
    roundPoints: 0,
    totalPoints: 0,
  }));
  return dealHeartsRound({
    phase: 'passing',
    round: 1,
    passDir: 'left',
    players,
    currentPlayer: 0,
    trick: [],
    trickNumber: 1,
    heartsBroken: false,
    lastTrickWinner: null,
    lastTrickCards: [],
    moonShooter: null,
    message: '',
    humanPassSelection: [],
    pendingPasses: [[], [], [], []],
    targetScore,
  });
}

export function dealHeartsRound(prev: HeartsState, roundNumber = prev.round, rng: () => number = Math.random): HeartsState {
  const deck = shuffleCards(createStandardDeck(0), rng);
  const passDir = getPassDirection(roundNumber);
  const players: HeartsPlayer[] = prev.players.map((p, idx) => ({
    ...p,
    hand: sortBySuitThenRank(deck.slice(idx * 13, idx * 13 + 13)),
    tricksWon: [],
    roundPoints: 0,
  }));

  const twoClubsOwner = players.findIndex((p) => p.hand.some((c) => c.suit === 'C' && c.rank === 2));

  return {
    ...prev,
    phase: passDir === 'keep' ? 'playing' : 'passing',
    round: roundNumber,
    passDir,
    players,
    currentPlayer: twoClubsOwner >= 0 ? twoClubsOwner : 0,
    trick: [],
    trickNumber: 1,
    heartsBroken: false,
    lastTrickWinner: null,
    lastTrickCards: [],
    moonShooter: null,
    humanPassSelection: [],
    pendingPasses: [[], [], [], []],
    message:
      passDir === 'keep'
        ? `Ronde ${roundNumber} (bewaarronde): ${players[twoClubsOwner]?.name ?? 'Speler'} begint met ♣2.`
        : `Kies 3 kaarten om door te geven (${
            passDir === 'left' ? 'naar links' : passDir === 'right' ? 'naar rechts' : 'naar overkant'
          }).`,
  };
}

export function chooseAiPassCards(hand: readonly PlayingCard[]): string[] {
  const ranked = [...hand].sort((a, b) => {
    const score = (c: PlayingCard) => {
      if (isQueenOfSpades(c)) return 100;
      if (c.suit === 'S' && c.rank >= 13) return 85 + c.rank;
      if (c.suit === 'H') return 60 + c.rank;
      return c.rank;
    };
    return score(b) - score(a);
  });
  return ranked.slice(0, 3).map((c) => c.id);
}

export function applyHeartsPassing(state: HeartsState, humanCardIds: string[]): HeartsState {
  if (state.phase !== 'passing' || humanCardIds.length !== 3) return state;

  const passes: string[][] = state.players.map((p, idx) =>
    idx === 0 ? [...humanCardIds] : chooseAiPassCards(p.hand),
  );

  const removed: PlayingCard[][] = state.players.map((p, idx) => {
    const set = new Set(passes[idx]);
    return p.hand.filter((c) => set.has(c.id));
  });

  const nextPlayers: HeartsPlayer[] = state.players.map((p, idx) => {
    const set = new Set(passes[idx]);
    const remaining = p.hand.filter((c) => !set.has(c.id));
    return { ...p, hand: remaining };
  });

  for (let from = 0; from < 4; from++) {
    const to = getPassTarget(from, state.passDir);
    nextPlayers[to] = {
      ...nextPlayers[to],
      hand: sortBySuitThenRank([...nextPlayers[to].hand, ...removed[from]]),
    };
  }

  const starter = nextPlayers.findIndex((p) => p.hand.some((c) => c.suit === 'C' && c.rank === 2));
  return {
    ...state,
    phase: 'playing',
    players: nextPlayers,
    currentPlayer: starter >= 0 ? starter : 0,
    humanPassSelection: [],
    pendingPasses: [[], [], [], []],
    message: `${nextPlayers[starter >= 0 ? starter : 0].name} heeft ♣2 en begint slag 1.`,
  };
}

export function getLegalHeartsCards(state: HeartsState, playerIndex: number): PlayingCard[] {
  const hand = state.players[playerIndex].hand;
  if (hand.length === 0) return [];

  // Trick 1 lead must be 2 of Clubs
  if (state.trickNumber === 1 && state.trick.length === 0) {
    const twoClubs = hand.filter((c) => c.suit === 'C' && c.rank === 2);
    if (twoClubs.length > 0) return twoClubs;
  }

  // Leading a trick
  if (state.trick.length === 0) {
    if (state.heartsBroken) return hand;
    const nonHearts = hand.filter((c) => c.suit !== 'H');
    return nonHearts.length > 0 ? nonHearts : hand;
  }

  // Following suit
  const leadSuit = state.trick[0].card.suit;
  const matching = hand.filter((c) => c.suit === leadSuit);
  if (matching.length > 0) return matching;

  // Cannot dump penalty cards on trick 1 unless hand has only penalty cards
  if (state.trickNumber === 1) {
    const safe = hand.filter((c) => cardPenaltyPoints(c) === 0);
    if (safe.length > 0) return safe;
  }

  return hand;
}

export function determineTrickWinner(trick: readonly HeartsTrickCard[]): number {
  const leadSuit = trick[0].card.suit;
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const item = trick[i];
    if (item.card.suit === leadSuit && item.card.rank > best.card.rank) {
      best = item;
    }
  }
  return best.playerIndex;
}

export function chooseAiHeartsCard(state: HeartsState, playerIndex: number): PlayingCard {
  const legal = getLegalHeartsCards(state, playerIndex);
  if (legal.length === 1) return legal[0];

  // Leading: avoid leading high spades if Q♠ is still out; play low safe card
  if (state.trick.length === 0) {
    const sorted = [...legal].sort((a, b) => {
      const aPen = isQueenOfSpades(a) ? 50 : a.suit === 'H' ? 20 : 0;
      const bPen = isQueenOfSpades(b) ? 50 : b.suit === 'H' ? 20 : 0;
      if (aPen !== bPen) return aPen - bPen;
      return a.rank - b.rank;
    });
    return sorted[0];
  }

  const leadSuit = state.trick[0].card.suit;
  const following = legal.some((c) => c.suit === leadSuit);
  const currentHigh = Math.max(
    ...state.trick.filter((t) => t.card.suit === leadSuit).map((t) => t.card.rank),
  );
  const trickPoints = state.trick.reduce((sum, t) => sum + cardPenaltyPoints(t.card), 0);

  if (following) {
    const under = legal.filter((c) => c.rank < currentHigh).sort((a, b) => b.rank - a.rank);
    if (under.length > 0) {
      // Duck safely using highest card below current high
      return under[0];
    }
    // Must win trick: play lowest if trick has points, or dump lowest safe winning card
    if (trickPoints > 0 || state.trick.length < 3) {
      return [...legal].sort((a, b) => a.rank - b.rank)[0];
    }
    // Last to play on a clean trick: shed highest safe card
    const nonQs = legal.filter((c) => !isQueenOfSpades(c));
    return (nonQs.length > 0 ? nonQs : legal).sort((a, b) => b.rank - a.rank)[0];
  }

  // Void in lead suit: dump Q♠ immediately, else highest Heart, else highest card
  const qs = legal.find(isQueenOfSpades);
  if (qs) return qs;
  const hearts = legal.filter((c) => c.suit === 'H').sort((a, b) => b.rank - a.rank);
  if (hearts.length > 0) return hearts[0];
  const highSpade = legal.filter((c) => c.suit === 'S' && c.rank >= 13).sort((a, b) => b.rank - a.rank);
  if (highSpade.length > 0) return highSpade[0];
  return [...legal].sort((a, b) => b.rank - a.rank)[0];
}

export function playHeartsCard(state: HeartsState, playerIndex: number, cardId: string): HeartsState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) return state;

  const legal = getLegalHeartsCards(state, playerIndex);
  const card = legal.find((c) => c.id === cardId);
  if (!card) return state;

  const nextPlayers = state.players.map((p, idx) =>
    idx === playerIndex ? { ...p, hand: p.hand.filter((c) => c.id !== cardId) } : p,
  );
  const nextTrick: HeartsTrickCard[] = [...state.trick, { playerIndex, card }];
  const heartsBroken = state.heartsBroken || card.suit === 'H' || isQueenOfSpades(card);

  if (nextTrick.length < 4) {
    const nextPlayer = (playerIndex + 1) % 4;
    return {
      ...state,
      players: nextPlayers,
      trick: nextTrick,
      heartsBroken,
      currentPlayer: nextPlayer,
      message: `${nextPlayers[nextPlayer].name} is aan de beurt.`,
    };
  }

  // Trick complete
  const winnerIdx = determineTrickWinner(nextTrick);
  const wonCards = nextTrick.map((t) => t.card);
  const pts = wonCards.reduce((sum, c) => sum + cardPenaltyPoints(c), 0);

  nextPlayers[winnerIdx] = {
    ...nextPlayers[winnerIdx],
    tricksWon: [...nextPlayers[winnerIdx].tricksWon, ...wonCards],
    roundPoints: nextPlayers[winnerIdx].roundPoints + pts,
  };

  return {
    ...state,
    phase: 'trickEnd',
    players: nextPlayers,
    trick: nextTrick,
    lastTrickCards: nextTrick,
    lastTrickWinner: winnerIdx,
    heartsBroken,
    currentPlayer: winnerIdx,
    message:
      pts > 0
        ? `${nextPlayers[winnerIdx].name} wint de slag (+${pts} strafpunt${pts === 1 ? '' : 'en'}).`
        : `${nextPlayers[winnerIdx].name} wint de slag (0 punten).`,
  };
}

export function advanceAfterHeartsTrick(state: HeartsState): HeartsState {
  if (state.phase !== 'trickEnd' || state.lastTrickWinner === null) return state;

  const allEmpty = state.players.every((p) => p.hand.length === 0);
  if (!allEmpty) {
    return {
      ...state,
      phase: 'playing',
      trick: [],
      trickNumber: state.trickNumber + 1,
      currentPlayer: state.lastTrickWinner,
      message: `${state.players[state.lastTrickWinner].name} komt uit.`,
    };
  }

  // Round over: check Shoot the Moon (26 pts in one round)
  const shooter = state.players.findIndex((p) => p.roundPoints === 26);
  const scoredPlayers = state.players.map((p, idx) => {
    const added = shooter >= 0 ? (idx === shooter ? 0 : 26) : p.roundPoints;
    return {
      ...p,
      roundPoints: added,
      totalPoints: p.totalPoints + added,
    };
  });

  const reachedLimit = scoredPlayers.some((p) => p.totalPoints >= state.targetScore);
  return {
    ...state,
    phase: reachedLimit ? 'gameOver' : 'roundEnd',
    players: scoredPlayers,
    trick: [],
    moonShooter: shooter >= 0 ? shooter : null,
    message:
      shooter >= 0
        ? `${scoredPlayers[shooter].name} haalt de Maan! Alle anderen krijgen +26 strafpunten.`
        : reachedLimit
          ? 'Spel afgelopen! De speler met de minste strafpunten wint.'
          : `Ronde ${state.round} afgelopen.`,
  };
}

export function getHeartsWinnerIndex(state: HeartsState): number {
  let best = 0;
  for (let i = 1; i < state.players.length; i++) {
    if (state.players[i].totalPoints < state.players[best].totalPoints) {
      best = i;
    }
  }
  return best;
}
