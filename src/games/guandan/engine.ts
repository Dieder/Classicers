import {
  createDoubleDeck,
  guandanRankValue,
  shuffleCards,
  sortByGuandanOrder,
  type PlayingCard,
  type Rank,
} from '../cards/types';

export type GuandanComboType =
  | 'single'
  | 'pair'
  | 'triple'
  | 'fullHouse'
  | 'straight'
  | 'tube'
  | 'plate'
  | 'bomb'
  | 'straightFlush'
  | 'heavenlyBomb';

export interface GuandanCombo {
  type: GuandanComboType;
  tier: number; // 0 = normal combo, 1 = 4-bomb, 2 = 5-bomb, 3 = straightFlush, 4 = 6-bomb, 5 = 7-bomb, 6 = 8-bomb, 7 = 4 Jokers
  mainRank: number;
  cards: PlayingCard[];
  label: string;
}

export interface GuandanPlayer {
  index: number;
  name: string;
  team: 0 | 1; // 0 = You + North (0, 2), 1 = West + East (1, 3)
  isHuman: boolean;
  hand: PlayingCard[];
  finishOrder: number | null; // 1..4
}

export type GuandanPhase = 'playing' | 'roundEnd' | 'matchOver';

export interface GuandanState {
  phase: GuandanPhase;
  round: number;
  teamLevels: [Rank, Rank]; // 2..14 (A)
  declarerTeam: 0 | 1;
  levelRank: Rank;
  players: GuandanPlayer[];
  currentPlayer: number;
  lastCombo: GuandanCombo | null;
  lastComboPlayer: number | null;
  passStreak: number;
  finishedOrder: number[]; // player indices in order of finishing
  lastActionByPlayer: string[];
  tributeSummary: string;
  lastRoundSummary: string;
  winnerTeam: 0 | 1 | null;
  message: string;
}

export function isGuandanWildcard(card: PlayingCard, levelRank: Rank): boolean {
  return card.suit === 'H' && card.rank === levelRank;
}

export function isLevelCard(card: PlayingCard, levelRank: Rank): boolean {
  return card.rank === levelRank;
}

function isBombTier(type: GuandanComboType): boolean {
  return type === 'bomb' || type === 'straightFlush' || type === 'heavenlyBomb';
}

function checkStraightSequence(ranks: number[]): number | null {
  // Exact 5 distinct ranks in 2..14, with A-2-3-4-5 low allowed
  if (ranks.length !== 5) return null;
  const unique = Array.from(new Set(ranks)).sort((a, b) => a - b);
  if (unique.length !== 5) return null;
  if (unique.every((r, i) => i === 0 || r === unique[i - 1] + 1)) {
    return unique[0];
  }
  // Wheel straight A-2-3-4-5
  if (unique.join(',') === '2,3,4,5,14') {
    return 1;
  }
  return null;
}

function checkConsecutiveRanks(ranks: number[]): number | null {
  const unique = Array.from(new Set(ranks)).sort((a, b) => a - b);
  if (unique.length !== ranks.length) return null;
  if (unique.every((r, i) => i === 0 || r === unique[i - 1] + 1)) {
    return unique[0];
  }
  // Ace-low wrap for Tube (A-2-3) or Plate (A-2)
  const lowMapped = unique.map((r) => (r === 14 ? 1 : r)).sort((a, b) => a - b);
  if (lowMapped.every((r, i) => i === 0 || r === lowMapped[i - 1] + 1)) {
    return lowMapped[0];
  }
  return null;
}

export function classifyGuandanCombo(
  cards: readonly PlayingCard[],
  levelRank: Rank,
): GuandanCombo | null {
  if (cards.length === 0) return null;
  const sorted = sortByGuandanOrder(cards, levelRank);
  const n = sorted.length;

  // Heavenly Bomb: 4 Jokers
  if (n === 4 && sorted.every((c) => c.suit === 'J')) {
    return {
      type: 'heavenlyBomb',
      tier: 7,
      mainRank: 200,
      cards: sorted,
      label: 'Hemelse Bom (4 Jokers)!',
    };
  }

  const wildcards = sorted.filter((c) => isGuandanWildcard(c, levelRank));
  const nonWild = sorted.filter((c) => !isGuandanWildcard(c, levelRank));
  const wildCount = wildcards.length;
  const hasJoker = nonWild.some((c) => c.suit === 'J');

  const countMap = new Map<number, number>();
  for (const c of nonWild) {
    const v = guandanRankValue(c.rank, levelRank);
    countMap.set(v, (countMap.get(v) ?? 0) + 1);
  }
  const uniqueNonWildRanks = Array.from(countMap.keys());

  // Single
  if (n === 1) {
    return {
      type: 'single',
      tier: 0,
      mainRank: guandanRankValue(sorted[0].rank, levelRank),
      cards: sorted,
      label: 'Enkel',
    };
  }

  // Pair (wildcards can substitute for non-jokers)
  if (n === 2) {
    if (uniqueNonWildRanks.length === 0) {
      return { type: 'pair', tier: 0, mainRank: 80, cards: sorted, label: 'Paar' };
    }
    if (uniqueNonWildRanks.length === 1 && (!hasJoker || wildCount === 0)) {
      return { type: 'pair', tier: 0, mainRank: uniqueNonWildRanks[0], cards: sorted, label: 'Paar' };
    }
  }

  // Triple
  if (n === 3) {
    if (uniqueNonWildRanks.length === 0) {
      return { type: 'triple', tier: 0, mainRank: 80, cards: sorted, label: 'Triple' };
    }
    if (uniqueNonWildRanks.length === 1 && (!hasJoker || wildCount === 0)) {
      return { type: 'triple', tier: 0, mainRank: uniqueNonWildRanks[0], cards: sorted, label: 'Triple' };
    }
  }

  // Straight Flush & Regular Bomb (4..8 cards of same rank, wildcards can match non-joker)
  if (n >= 4 && !hasJoker) {
    if (uniqueNonWildRanks.length <= 1) {
      const rankVal = uniqueNonWildRanks[0] ?? 80;
      const tier = n === 4 ? 1 : n === 5 ? 2 : n === 6 ? 4 : n === 7 ? 5 : 6;
      return {
        type: 'bomb',
        tier,
        mainRank: rankVal,
        cards: sorted,
        label: `Bom (${n})!`,
      };
    }
  }

  // Full House (Triple + Pair = 5 cards)
  if (n === 5 && uniqueNonWildRanks.length === 2) {
    const counts = Array.from(countMap.entries()).sort((a, b) => b[1] - a[1]);
    const canFill = !hasJoker || wildCount === 0;
    if (canFill) {
      const [hiVal, hiCnt] = counts[0];
      const [loVal, loCnt] = counts[1];
      if (hiCnt <= 3 && loCnt <= 2 && hiCnt + loCnt + wildCount === 5) {
        // Assign wildcards to maximize triple rank when possible
        const mainVal = hiCnt === 3 ? hiVal : loCnt + wildCount >= 3 ? Math.max(hiVal, loVal) : hiVal;
        return {
          type: 'fullHouse',
          tier: 0,
          mainRank: mainVal,
          cards: sorted,
          label: 'Full House',
        };
      }
    }
  }

  // Straight & Straight Flush (exact 5 cards, no Jokers)
  if (n === 5 && !hasJoker) {
    const nonWildFaceRanks = nonWild.map((c) => c.rank);
    const sameSuitSet = new Set(nonWild.map((c) => c.suit));
    const isFlushCandidate = sameSuitSet.size <= 1;

    // Without wildcards: fast exact check
    if (wildCount === 0) {
      const start = checkStraightSequence(nonWildFaceRanks);
      if (start !== null) {
        if (isFlushCandidate) {
          return {
            type: 'straightFlush',
            tier: 3,
            mainRank: start,
            cards: sorted,
            label: 'Straight Flush!',
          };
        }
        return {
          type: 'straight',
          tier: 0,
          mainRank: start,
          cards: sorted,
          label: 'Straat (5)',
        };
      }
    } else {
      // With wildcards: try every valid 5-card sequence window 1..10 (1=A-2-3-4-5)
      for (let start = 10; start >= 1; start--) {
        const needed = new Set<number>();
        for (let k = 0; k < 5; k++) {
          const r = start + k === 1 ? 14 : start + k;
          needed.add(r);
        }
        const uniqueFace = new Set(nonWildFaceRanks);
        if (uniqueFace.size !== nonWildFaceRanks.length) continue;
        const allInside = nonWildFaceRanks.every((r) => needed.has(r));
        if (allInside && nonWildFaceRanks.length + wildCount === 5) {
          if (isFlushCandidate) {
            return {
              type: 'straightFlush',
              tier: 3,
              mainRank: start,
              cards: sorted,
              label: 'Straight Flush!',
            };
          }
          return {
            type: 'straight',
            tier: 0,
            mainRank: start,
            cards: sorted,
            label: 'Straat (5)',
          };
        }
      }
    }
  }

  // Tube (3 consecutive pairs = 6 cards, no jokers)
  if (n === 6 && !hasJoker) {
    for (let start = 12; start >= 1; start--) {
      const req = [start, start + 1, start + 2].map((x) => (x === 1 ? 14 : x));
      let neededWild = 0;
      let valid = true;
      for (const c of nonWild) {
        if (!req.includes(c.rank)) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      for (const r of req) {
        const cnt = nonWild.filter((c) => c.rank === r).length;
        if (cnt > 2) {
          valid = false;
          break;
        }
        neededWild += 2 - cnt;
      }
      if (valid && neededWild === wildCount) {
        return {
          type: 'tube',
          tier: 0,
          mainRank: start,
          cards: sorted,
          label: 'Tube (3 paren)',
        };
      }
    }
  }

  // Steel Plate (2 consecutive triples = 6 cards, no jokers)
  if (n === 6 && !hasJoker) {
    for (let start = 13; start >= 1; start--) {
      const req = [start, start + 1].map((x) => (x === 1 ? 14 : x));
      let neededWild = 0;
      let valid = true;
      for (const c of nonWild) {
        if (!req.includes(c.rank)) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      for (const r of req) {
        const cnt = nonWild.filter((c) => c.rank === r).length;
        if (cnt > 3) {
          valid = false;
          break;
        }
        neededWild += 3 - cnt;
      }
      if (valid && neededWild === wildCount) {
        return {
          type: 'plate',
          tier: 0,
          mainRank: start,
          cards: sorted,
          label: 'Steel Plate (2×3)',
        };
      }
    }
  }

  return null;
}

export function canBeatGuandan(candidate: GuandanCombo, target: GuandanCombo | null): boolean {
  if (!target) return true;

  if (isBombTier(candidate.type)) {
    if (!isBombTier(target.type)) return true;
    if (candidate.tier !== target.tier) return candidate.tier > target.tier;
    return candidate.mainRank > target.mainRank;
  }

  if (isBombTier(target.type)) return false;
  if (candidate.type !== target.type) return false;
  return candidate.mainRank > target.mainRank;
}

export function findNextGuandanActivePlayer(
  players: readonly GuandanPlayer[],
  fromIndex: number,
): number {
  for (let step = 1; step <= 4; step++) {
    const idx = (fromIndex + step) % 4;
    if (players[idx].hand.length > 0) return idx;
  }
  return fromIndex;
}

export function findLegalGuandanMoves(
  hand: readonly PlayingCard[],
  levelRank: Rank,
  target: GuandanCombo | null,
): GuandanCombo[] {
  const byVal = new Map<number, PlayingCard[]>();
  for (const c of hand) {
    const v = guandanRankValue(c.rank, levelRank);
    const arr = byVal.get(v) ?? [];
    arr.push(c);
    byVal.set(v, arr);
  }
  const vals = Array.from(byVal.keys()).sort((a, b) => a - b);
  const candidates: GuandanCombo[] = [];

  const push = (cards: PlayingCard[]) => {
    const combo = classifyGuandanCombo(cards, levelRank);
    if (combo && canBeatGuandan(combo, target)) {
      candidates.push(combo);
    }
  };

  if (!target || target.type === 'single') {
    for (const v of vals) push([byVal.get(v)![0]]);
  }
  if (!target || target.type === 'pair') {
    for (const v of vals) {
      const g = byVal.get(v)!;
      if (g.length >= 2) push(g.slice(0, 2));
    }
  }
  if (!target || target.type === 'triple') {
    for (const v of vals) {
      const g = byVal.get(v)!;
      if (g.length >= 3) push(g.slice(0, 3));
    }
  }
  if (!target || target.type === 'fullHouse') {
    const triples = vals.filter((v) => byVal.get(v)!.length >= 3);
    const pairs = vals.filter((v) => byVal.get(v)!.length >= 2);
    for (const tv of triples) {
      for (const pv of pairs) {
        if (pv !== tv) push([...byVal.get(tv)!.slice(0, 3), ...byVal.get(pv)!.slice(0, 2)]);
      }
    }
  }

  // Natural 5-card straights & straight flushes
  if (!target || target.type === 'straight' || isBombTier(target.type)) {
    const nonWild = hand.filter((c) => c.suit !== 'J');
    for (let start = 1; start <= 10; start++) {
      const req = [0, 1, 2, 3, 4].map((k) => (start + k === 1 ? 14 : start + k));
      const picked = req.map((r) => nonWild.find((c) => c.rank === r));
      if (picked.every(Boolean)) {
        push(picked as PlayingCard[]);
      }
    }
  }

  // Bombs (4..8 same rank)
  for (const v of vals) {
    const g = byVal.get(v)!;
    if (g.length >= 4 && g[0].suit !== 'J') {
      push(g.slice(0, Math.min(g.length, 4)));
      if (g.length >= 5) push(g.slice(0, 5));
      if (g.length >= 6) push(g.slice(0, 6));
    }
  }

  // 4 Jokers Heavenly bomb
  const jokers = hand.filter((c) => c.suit === 'J');
  if (jokers.length === 4) push(jokers);

  const seen = new Set<string>();
  return candidates.filter((c) => {
    const key = c.cards.map((x) => x.id).sort().join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createGuandanGame(humanName = 'Jij', rng: () => number = Math.random): GuandanState {
  const players: GuandanPlayer[] = [
    { index: 0, name: humanName, team: 0, isHuman: true, hand: [], finishOrder: null },
    { index: 1, name: 'Wei', team: 1, isHuman: false, hand: [], finishOrder: null },
    { index: 2, name: 'Noord (maat)', team: 0, isHuman: false, hand: [], finishOrder: null },
    { index: 3, name: 'Xiao', team: 1, isHuman: false, hand: [], finishOrder: null },
  ];

  return dealGuandanRound(
    {
      phase: 'playing',
      round: 1,
      teamLevels: [2, 2],
      declarerTeam: 0,
      levelRank: 2,
      players,
      currentPlayer: 0,
      lastCombo: null,
      lastComboPlayer: null,
      passStreak: 0,
      finishedOrder: [],
      lastActionByPlayer: ['', '', '', ''],
      tributeSummary: '',
      lastRoundSummary: '',
      winnerTeam: null,
      message: '',
    },
    null,
    rng,
  );
}

export function dealGuandanRound(
  prev: GuandanState,
  lastFinishedOrder: number[] | null,
  rng: () => number = Math.random,
): GuandanState {
  const deck = shuffleCards(createDoubleDeck(), rng);
  const levelRank = prev.teamLevels[prev.declarerTeam];
  const players: GuandanPlayer[] = prev.players.map((p, idx) => ({
    ...p,
    hand: sortByGuandanOrder(deck.slice(idx * 27, idx * 27 + 27), levelRank),
    finishOrder: null,
  }));

  let tributeSummary = '';
  let starter = 0;

  // Tribute flow after round 1
  if (lastFinishedOrder && lastFinishedOrder.length >= 2) {
    const firstIdx = lastFinishedOrder[0];
    const lastIdx = lastFinishedOrder[3] ?? lastFinishedOrder[lastFinishedOrder.length - 1];
    const bigJokerCount = players[lastIdx].hand.filter((c) => c.rank === 16).length;

    if (bigJokerCount >= 2) {
      tributeSummary = `Anti-tribut! ${players[lastIdx].name} heeft 2 Grote Jokers.`;
      starter = firstIdx;
    } else {
      const candidates = players[lastIdx].hand
        .filter((c) => !isGuandanWildcard(c, levelRank))
        .sort((a, b) => guandanRankValue(b.rank, levelRank) - guandanRankValue(a.rank, levelRank));
      const given = candidates[0];
      const returnPool = players[firstIdx].hand
        .filter((c) => c.rank <= 10)
        .sort((a, b) => a.rank - b.rank);
      const returned = returnPool[0] ?? players[firstIdx].hand[0];

      if (given && returned) {
        players[lastIdx].hand = sortByGuandanOrder(
          [...players[lastIdx].hand.filter((c) => c.id !== given.id), returned],
          levelRank,
        );
        players[firstIdx].hand = sortByGuandanOrder(
          [...players[firstIdx].hand.filter((c) => c.id !== returned.id), given],
          levelRank,
        );
        tributeSummary = `Tribut: ${players[lastIdx].name} gaf hoogste kaart aan ${players[firstIdx].name} en kreeg lage kaart terug.`;
      }
      starter = lastIdx;
    }
  }

  return {
    ...prev,
    phase: 'playing',
    levelRank,
    players,
    currentPlayer: starter,
    lastCombo: null,
    lastComboPlayer: null,
    passStreak: 0,
    finishedOrder: [],
    lastActionByPlayer: ['', '', '', ''],
    tributeSummary,
    message: `Ronde ${prev.round} · Level ${levelRank === 11 ? 'J' : levelRank === 12 ? 'Q' : levelRank === 13 ? 'K' : levelRank === 14 ? 'A' : levelRank}. ${players[starter].name} opent!`,
  };
}

function finalizeGuandanRound(state: GuandanState, nextPlayers: GuandanPlayer[], order: number[]): GuandanState {
  // Append remaining unfinished player(s)
  const fullOrder = [...order];
  for (let i = 0; i < 4; i++) {
    if (!fullOrder.includes(i)) fullOrder.push(i);
  }
  const winnerIdx = fullOrder[0];
  const winTeam = nextPlayers[winnerIdx].team;
  const partnerIdx = winnerIdx === 0 ? 2 : winnerIdx === 2 ? 0 : winnerIdx === 1 ? 3 : 1;
  const partnerPlace = fullOrder.indexOf(partnerIdx) + 1;

  const levelJump = partnerPlace === 2 ? 3 : partnerPlace === 3 ? 2 : 1;
  const label =
    partnerPlace === 2
      ? 'Dubbele overwinning (+3 levels)!'
      : partnerPlace === 3
        ? '1e + 3e plaats (+2 levels)!'
        : '1e + 4e plaats (+1 level)';

  const nextLevels: [Rank, Rank] = [...state.teamLevels] as [Rank, Rank];
  const oldLv = nextLevels[winTeam];
  const wonMatch = oldLv === 14 && partnerPlace <= 3;
  nextLevels[winTeam] = Math.min(14, oldLv + levelJump) as Rank;

  const teamName = winTeam === 0 ? 'Jouw team (Jij + Noord)' : 'Team West + Oost';

  return {
    ...state,
    phase: wonMatch ? 'matchOver' : 'roundEnd',
    players: nextPlayers,
    teamLevels: nextLevels,
    declarerTeam: winTeam,
    finishedOrder: fullOrder,
    winnerTeam: wonMatch ? winTeam : null,
    lastRoundSummary: `${teamName}: ${label}`,
    message: wonMatch
      ? `${teamName} wint de hele match door Level A te halen!`
      : `${teamName} stijgt ${label}`,
  };
}

export function playGuandanCards(
  state: GuandanState,
  playerIndex: number,
  cardIds: string[],
): { state: GuandanState; error?: string } {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex) {
    return { state, error: 'Niet jouw beurt.' };
  }
  const player = state.players[playerIndex];
  const idSet = new Set(cardIds);
  const chosen = player.hand.filter((c) => idSet.has(c.id));
  if (chosen.length === 0 || chosen.length !== cardIds.length) {
    return { state, error: 'Ongeldige kaartselectie.' };
  }
  const combo = classifyGuandanCombo(chosen, state.levelRank);
  if (!combo) {
    return { state, error: 'Geen geldige Guan Dan-combinatie.' };
  }
  if (!canBeatGuandan(combo, state.lastCombo)) {
    return { state, error: 'Deze combinatie is niet hoog genoeg.' };
  }

  const nextOrder = [...state.finishedOrder];
  const nextPlayers = state.players.map((p, idx) => {
    if (idx !== playerIndex) return p;
    const rem = p.hand.filter((c) => !idSet.has(c.id));
    let finishOrder = p.finishOrder;
    if (rem.length === 0 && finishOrder === null) {
      finishOrder = nextOrder.length + 1;
      nextOrder.push(idx);
    }
    return { ...p, hand: rem, finishOrder };
  });

  const nextActions = [...state.lastActionByPlayer];
  nextActions[playerIndex] = combo.label;

  // Check if winning team both finished (1st + 2nd) or 3 players finished
  const team0Finished = nextOrder.filter((i) => nextPlayers[i].team === 0).length;
  const team1Finished = nextOrder.filter((i) => nextPlayers[i].team === 1).length;
  if (team0Finished === 2 || team1Finished === 2 || nextOrder.length >= 3) {
    return {
      state: finalizeGuandanRound(
        { ...state, lastCombo: combo, lastComboPlayer: playerIndex, lastActionByPlayer: nextActions },
        nextPlayers,
        nextOrder,
      ),
    };
  }

  const nextActive = findNextGuandanActivePlayer(nextPlayers, playerIndex);
  return {
    state: {
      ...state,
      players: nextPlayers,
      currentPlayer: nextActive,
      lastCombo: combo,
      lastComboPlayer: playerIndex,
      passStreak: 0,
      finishedOrder: nextOrder,
      lastActionByPlayer: nextActions,
      message: `${player.name} speelt ${combo.label}. ${nextPlayers[nextActive].name} is aan de beurt.`,
    },
  };
}

export function passGuandanTurn(state: GuandanState, playerIndex: number): GuandanState {
  if (state.phase !== 'playing' || state.currentPlayer !== playerIndex || !state.lastCombo) {
    return state;
  }

  const nextActions = [...state.lastActionByPlayer];
  nextActions[playerIndex] = 'Pas';

  const activeOthersCount = state.players.filter(
    (p, idx) => idx !== state.lastComboPlayer && p.hand.length > 0,
  ).length;
  const nextPassStreak = state.passStreak + 1;

  if (nextPassStreak >= activeOthersCount && state.lastComboPlayer !== null) {
    // Jie Feng: if lastComboPlayer has finished, lead passes to their partner!
    const lastP = state.players[state.lastComboPlayer];
    let nextLead = state.lastComboPlayer;
    if (lastP.hand.length === 0) {
      const partner = (state.lastComboPlayer + 2) % 4;
      nextLead = state.players[partner].hand.length > 0 ? partner : findNextGuandanActivePlayer(state.players, partner);
    }

    return {
      ...state,
      currentPlayer: nextLead,
      lastCombo: null,
      lastComboPlayer: null,
      passStreak: 0,
      lastActionByPlayer: ['', '', '', ''],
      message:
        lastP.hand.length === 0
          ? `Jie Feng! De beurt gaat naar partner ${state.players[nextLead].name}.`
          : `Iedereen past! ${state.players[nextLead].name} opent vrij.`,
    };
  }

  const nextActive = findNextGuandanActivePlayer(state.players, playerIndex);
  return {
    ...state,
    currentPlayer: nextActive,
    passStreak: nextPassStreak,
    lastActionByPlayer: nextActions,
    message: `${state.players[playerIndex].name} past.`,
  };
}

export function chooseAiGuandanMove(state: GuandanState, playerIndex: number): string[] | null {
  const moves = findLegalGuandanMoves(
    state.players[playerIndex].hand,
    state.levelRank,
    state.lastCombo,
  );
  if (moves.length === 0) return null;

  // Avoid over-beating partner when partner already controls the trick
  if (
    state.lastCombo !== null &&
    state.lastComboPlayer !== null &&
    state.players[state.lastComboPlayer].team === state.players[playerIndex].team &&
    state.players[state.lastComboPlayer].hand.length > 0
  ) {
    const canFinish = moves.find((m) => m.cards.length === state.players[playerIndex].hand.length);
    if (!canFinish) return null;
  }

  moves.sort((a, b) => {
    const aBomb = isBombTier(a.type) ? 1 : 0;
    const bBomb = isBombTier(b.type) ? 1 : 0;
    if (aBomb !== bBomb) return aBomb - bBomb;
    if (!state.lastCombo && a.cards.length !== b.cards.length) {
      return b.cards.length - a.cards.length;
    }
    return a.mainRank - b.mainRank;
  });

  return moves[0].cards.map((c) => c.id);
}

export { checkConsecutiveRanks };
