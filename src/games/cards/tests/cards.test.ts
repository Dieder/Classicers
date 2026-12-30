import assert from 'node:assert/strict';
import {
  createDoubleDeck,
  createOldMaidDeck,
  createPaoDeKuaiDeck,
  createSeededRng,
  createStandardDeck,
  makeCard,
} from '../types';
import {
  advanceAfterHeartsTrick,
  applyHeartsPassing,
  chooseAiHeartsCard,
  chooseAiPassCards,
  createHeartsGame,
  dealHeartsRound,
  getLegalHeartsCards,
  playHeartsCard,
} from '../../hearts/engine';
import {
  createOldMaidGame,
  drawOldMaidCard,
  isOldMaidCard,
} from '../../oldmaid/engine';
import {
  canBeatPdk,
  chooseAiPdkMove,
  classifyPdkCombo,
  createPdkGame,
  passPdkTurn,
  playPdkCards,
} from '../../paodekuai/engine';
import {
  canBeatGuandan,
  chooseAiGuandanMove,
  classifyGuandanCombo,
  createGuandanGame,
  dealGuandanRound,
  passGuandanTurn,
  playGuandanCards,
} from '../../guandan/engine';

// 1. Deck sanity checks
assert.equal(createStandardDeck().length, 52, 'Standard deck must have 52 cards');
assert.equal(createOldMaidDeck().length, 51, 'Old Maid deck must have 51 cards (Q♣ removed)');
assert.equal(
  createOldMaidDeck().some((c) => c.suit === 'C' && c.rank === 12),
  false,
  'Q♣ must be removed in Old Maid',
);
assert.equal(createPaoDeKuaiDeck().length, 48, 'Pao De Kuai deck must have 48 cards');
assert.equal(createDoubleDeck().length, 108, 'Guan Dan double deck must have 108 cards');

// 2. Hearts full round simulation + rules
{
  const rng = createSeededRng(42);
  let h = dealHeartsRound(createHeartsGame('Tester'), 1, rng);
  assert.equal(h.phase, 'passing');
  assert.equal(h.players.every((p) => p.hand.length === 13), true);

  const passIds = chooseAiPassCards(h.players[0].hand);
  h = applyHeartsPassing(h, passIds);
  assert.equal(h.phase, 'playing');

  // First legal card must be 2 of clubs
  const firstLegal = getLegalHeartsCards(h, h.currentPlayer);
  assert.equal(firstLegal.length, 1);
  assert.equal(firstLegal[0].suit, 'C');
  assert.equal(firstLegal[0].rank, 2);

  let steps = 0;
  while (h.phase === 'playing' || h.phase === 'trickEnd') {
    if (h.phase === 'playing') {
      const card = chooseAiHeartsCard(h, h.currentPlayer);
      h = playHeartsCard(h, h.currentPlayer, card.id);
    } else {
      h = advanceAfterHeartsTrick(h);
    }
    steps++;
    assert.ok(steps < 200, 'Hearts round should terminate quickly');
  }
  const totalPts = h.players.reduce((sum, p) => sum + p.roundPoints, 0);
  assert.ok(totalPts === 26 || totalPts === 78, `Hearts total points must be 26 or 78 (Shoot the Moon), got ${totalPts}`);
}

// 3. Old Maid full round simulation
{
  const rng = createSeededRng(101);
  let om = createOldMaidGame('Tester', rng);
  let turns = 0;
  while (om.phase === 'playing') {
    const donorLen = om.players[om.drawFromPlayer].hand.length;
    om = drawOldMaidCard(om, Math.floor(rng() * donorLen), rng);
    turns++;
    assert.ok(turns < 300, 'Old Maid game must finish cleanly');
  }
  assert.notEqual(om.loserIndex, null);
  const loserHand = om.players[om.loserIndex!].hand;
  assert.equal(loserHand.length, 1, 'Loser must hold exactly 1 card');
  assert.equal(isOldMaidCard(loserHand[0]), true, 'Loser card must be Q♠ (Old Maid)');
}

// 4. Pao De Kuai combo classification + full AI round
{
  const straight = classifyPdkCombo([
    makeCard('C', 5),
    makeCard('D', 6),
    makeCard('H', 7),
    makeCard('S', 8),
    makeCard('C', 9),
  ]);
  assert.equal(straight?.type, 'straight');

  const bomb = classifyPdkCombo([
    makeCard('C', 4),
    makeCard('D', 4),
    makeCard('H', 4),
    makeCard('S', 4),
  ]);
  assert.equal(bomb?.type, 'bomb');
  assert.equal(canBeatPdk(bomb!, straight!), true, 'Bomb must beat straight');

  const rng = createSeededRng(7);
  let pdk = createPdkGame('Tester', rng);
  assert.equal(pdk.players.every((p) => p.hand.length === 16), true);

  let steps = 0;
  while (pdk.phase === 'playing') {
    const move = chooseAiPdkMove(pdk, pdk.currentPlayer);
    if (move) {
      const res = playPdkCards(pdk, pdk.currentPlayer, move);
      assert.equal(res.error, undefined, `Unexpected PDK error: ${res.error}`);
      pdk = res.state;
    } else {
      const res = passPdkTurn(pdk, pdk.currentPlayer);
      assert.equal(res.error, undefined, `Unexpected PDK pass error: ${res.error}`);
      pdk = res.state;
    }
    steps++;
    assert.ok(steps < 400, 'PDK round must finish');
  }
  assert.equal(pdk.players[pdk.winnerIndex!].hand.length, 0);
}

// 5. Guan Dan wildcard, Straight Flush, Heavenly Bomb + full AI round
{
  const sf = classifyGuandanCombo(
    [
      makeCard('S', 6),
      makeCard('S', 7),
      makeCard('S', 8),
      makeCard('S', 9),
      makeCard('S', 10),
    ],
    2,
  );
  assert.equal(sf?.type, 'straightFlush');

  const fiveBomb = classifyGuandanCombo(
    [
      makeCard('C', 14, 0),
      makeCard('D', 14, 0),
      makeCard('H', 14, 0),
      makeCard('S', 14, 0),
      makeCard('H', 2, 0), // Heart Level 2 wildcard!
    ],
    2,
  );
  assert.equal(fiveBomb?.type, 'bomb');
  assert.equal(fiveBomb?.tier, 2);
  assert.equal(canBeatGuandan(sf!, fiveBomb!), true, 'Straight flush must beat 5-of-a-kind bomb');

  const heavenly = classifyGuandanCombo(
    [
      makeCard('J', 15, 0),
      makeCard('J', 15, 1),
      makeCard('J', 16, 0),
      makeCard('J', 16, 1),
    ],
    2,
  );
  assert.equal(heavenly?.type, 'heavenlyBomb');
  assert.equal(canBeatGuandan(heavenly!, sf!), true, 'Heavenly bomb must beat Straight Flush');

  // Wheel straight A-2-3-4-5
  const wheel = classifyGuandanCombo(
    [
      makeCard('C', 14),
      makeCard('D', 2),
      makeCard('H', 3),
      makeCard('S', 4),
      makeCard('C', 5),
    ],
    7,
  );
  assert.equal(wheel?.type, 'straight');

  const rng = createSeededRng(99);
  let gd = createGuandanGame('Tester', rng);
  assert.equal(gd.players.every((p) => p.hand.length === 27), true);

  let steps = 0;
  while (gd.phase === 'playing') {
    const move = chooseAiGuandanMove(gd, gd.currentPlayer);
    if (move) {
      const res = playGuandanCards(gd, gd.currentPlayer, move);
      assert.equal(res.error, undefined, `Unexpected Guan Dan error: ${res.error}`);
      gd = res.state;
    } else {
      gd = passGuandanTurn(gd, gd.currentPlayer);
    }
    steps++;
    assert.ok(steps < 800, 'Guan Dan round must finish');
  }
  assert.ok(gd.teamLevels[gd.declarerTeam] >= 3, 'Winning team must level up after round 1');

  // Round 2 tribute check
  const round2 = dealGuandanRound({ ...gd, round: 2 }, gd.finishedOrder, rng);
  assert.equal(round2.players.every((p) => p.hand.length === 27), true);
}

console.log('ALL_CARD_GAME_TESTS_PASSED');
