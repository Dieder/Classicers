export type Suit = 'S' | 'H' | 'D' | 'C' | 'J';

/**
 * 2..10 = face numbers, 11 = J, 12 = Q, 13 = K, 14 = A, 15 = Small Joker, 16 = Big Joker
 */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;

export interface PlayingCard {
  id: string;
  suit: Suit;
  rank: Rank;
  deckIndex?: number;
}

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
  J: '★',
};

export const SUIT_NAME_NL: Record<Suit, string> = {
  S: 'Schoppen',
  H: 'Harten',
  D: 'Ruiten',
  C: 'Klaveren',
  J: 'Joker',
};

export const SUIT_ORDER: Record<Suit, number> = {
  C: 0,
  D: 1,
  S: 2,
  H: 3,
  J: 4,
};

export const RANK_LABEL: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: 'SJ',
  16: 'BJ',
};

export const RANK_LABEL_NL: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'B',
  12: 'V',
  13: 'H',
  14: 'A',
  15: 'KJ',
  16: 'GJ',
};

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function cardLabel(card: PlayingCard): string {
  if (card.rank === 15) return 'Kleine Joker';
  if (card.rank === 16) return 'Grote Joker';
  return `${SUIT_SYMBOL[card.suit]}${RANK_LABEL[card.rank]}`;
}

export function makeCard(suit: Suit, rank: Rank, deckIndex = 0): PlayingCard {
  const suffix = deckIndex > 0 ? `_d${deckIndex}` : '';
  return {
    id: `${suit}${rank}${suffix}`,
    suit,
    rank,
    deckIndex,
  };
}

export function createStandardDeck(deckIndex = 0): PlayingCard[] {
  const suits: Suit[] = ['C', 'D', 'S', 'H'];
  const cards: PlayingCard[] = [];
  for (const suit of suits) {
    for (let r = 2; r <= 14; r++) {
      cards.push(makeCard(suit, r as Rank, deckIndex));
    }
  }
  return cards;
}

/**
 * Old Maid / Zwarte Piet deck: standard 52 cards minus Q♣ (51 cards),
 * leaving Q♠ as the lone unmatched Old Maid (since Q♥ and Q♦ form a pair).
 */
export function createOldMaidDeck(): PlayingCard[] {
  return createStandardDeck(0).filter((c) => !(c.suit === 'C' && c.rank === 12));
}

/**
 * Pao De Kuai (Run Fast) 16-card 3-player deck: 48 cards total.
 * Removes 2♣, 2♦, 2♥ and A♠ so each of the 3 players gets 16 cards.
 */
export function createPaoDeKuaiDeck(): PlayingCard[] {
  return createStandardDeck(0).filter(
    (c) =>
      !(c.rank === 2 && c.suit !== 'S') &&
      !(c.rank === 14 && c.suit === 'S'),
  );
}

/**
 * Guan Dan double deck: 2 full 52-card decks + 2 Small Jokers + 2 Big Jokers = 108 cards.
 */
export function createDoubleDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (let d = 0; d < 2; d++) {
    deck.push(...createStandardDeck(d));
    deck.push(makeCard('J', 15, d));
    deck.push(makeCard('J', 16, d));
  }
  return deck;
}

export function shuffleCards<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function sortBySuitThenRank(cards: readonly PlayingCard[]): PlayingCard[] {
  return [...cards].sort((a, b) => {
    const sd = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (sd !== 0) return sd;
    return a.rank - b.rank;
  });
}

/**
 * Rank order where 3 is lowest and 2 is highest (used in Pao De Kuai).
 */
export function pdkRankValue(rank: Rank): number {
  if (rank === 2) return 15;
  return rank;
}

export function sortByPdkOrder(cards: readonly PlayingCard[]): PlayingCard[] {
  return [...cards].sort((a, b) => {
    const rd = pdkRankValue(a.rank) - pdkRankValue(b.rank);
    if (rd !== 0) return rd;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

/**
 * Rank order for Guan Dan: 2 < 3 < ... < A < Level Card < Small Joker < Big Joker.
 */
export function guandanRankValue(rank: Rank, levelRank: Rank): number {
  if (rank === 16) return 100;
  if (rank === 15) return 90;
  if (rank === levelRank) return 80;
  return rank;
}

export function sortByGuandanOrder(cards: readonly PlayingCard[], levelRank: Rank): PlayingCard[] {
  return [...cards].sort((a, b) => {
    const rd = guandanRankValue(a.rank, levelRank) - guandanRankValue(b.rank, levelRank);
    if (rd !== 0) return rd;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}
