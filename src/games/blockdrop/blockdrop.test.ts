import assert from 'node:assert/strict';
import { ADVENTURE_LEVELS, WORLD_THEMES } from './levels';
import {
  clearLinesAndResolveChains,
  computeLineClearScore,
  computeSmartHint,
  createEmptyBoard,
  createShuffledBag,
  detectTSpin,
  drawFromBag,
  freezeRandomNormalCells,
  getFullLineIndices,
  getGhostPieceY,
  getTimeAttackBonusSeconds,
  lockPieceToBoard,
  resolveExplosionQueue,
  spawnPiece,
  tryMovePiece,
  tryRotatePiece,
} from './logic';
import { BOARD_COLS, BOARD_HIDDEN_ROWS, BOARD_TOTAL_ROWS, TETROMINO_KINDS } from './types';

function fillRow(board: ReturnType<typeof createEmptyBoard>, visRow: number, excludeCols: number[] = []) {
  const r = BOARD_HIDDEN_ROWS + visRow;
  for (let c = 0; c < BOARD_COLS; c++) {
    if (excludeCols.includes(c)) continue;
    board[r][c] = { color: '#3B82F6', kind: 'J', special: 'NONE', hp: 1 };
  }
}

// 1. 7-bag contains each tetromino exactly once per bag
{
  const first = createShuffledBag(42);
  assert.equal(first.bag.length, 7);
  assert.deepEqual([...first.bag].sort(), [...TETROMINO_KINDS].sort());
  const drawn = drawFromBag([], first.state);
  assert.ok(TETROMINO_KINDS.includes(drawn.piece));
  assert.equal(drawn.bag.length, 6);
}

// 2. Movement & wall bounds
{
  const board = createEmptyBoard();
  const piece = spawnPiece('T');
  const left = tryMovePiece(board, piece, -1, 0);
  assert.ok(left && left.x === piece.x - 1);
  // Try pushing far out of bounds
  const invalid = tryMovePiece(board, piece, -20, 0);
  assert.equal(invalid, null);
}

// 3. SRS rotation & wall kick on I piece near right wall
{
  const board = createEmptyBoard();
  const iVertical = { ...spawnPiece('I'), x: 7, y: 10, rotation: 1 as const };
  const kicked = tryRotatePiece(board, iVertical, 1);
  assert.ok(kicked, 'Expected SRS wall kick to keep I piece inside board');
  assert.equal(kicked.rotation, 2);
}

// 4. Ghost piece lands at bottom on empty board
{
  const board = createEmptyBoard();
  const oPiece = spawnPiece('O');
  const ghostY = getGhostPieceY(board, oPiece);
  // O occupies rows y+0 and y+1, bottom row is 21 -> y = 20
  assert.equal(ghostY, BOARD_TOTAL_ROWS - 2);
}

// 5. Line clear & Frozen blocks prevent direct clear
{
  const board = createEmptyBoard();
  fillRow(board, 19);
  assert.deepEqual(getFullLineIndices(board), [BOARD_HIDDEN_ROWS + 19]);

  // Mark one cell frozen -> row cannot clear directly
  board[BOARD_HIDDEN_ROWS + 19][4] = {
    color: '#7DD3FC',
    kind: 'SPECIAL',
    special: 'FROZEN',
    hp: 1,
  };
  assert.deepEqual(getFullLineIndices(board), []);
}

// 6. Scoring: Single, Double, Triple, Tetris, B2B, Combo, Perfect Clear, T-Spin
{
  assert.equal(
    computeLineClearScore({ linesCleared: 1, level: 2, combo: 0, backToBack: false, tSpin: 'NONE', perfectClear: false }).points,
    200,
  );
  assert.equal(
    computeLineClearScore({ linesCleared: 4, level: 1, combo: 0, backToBack: true, tSpin: 'NONE', perfectClear: false }).points,
    1200,
  );
  assert.equal(
    computeLineClearScore({ linesCleared: 2, level: 1, combo: 0, backToBack: false, tSpin: 'FULL', perfectClear: false }).points,
    1200,
  );
  assert.ok(
    computeLineClearScore({ linesCleared: 1, level: 1, combo: 2, backToBack: false, tSpin: 'NONE', perfectClear: true }).points > 2000,
  );
}

// 7. T-Spin detection (3+ corners filled after rotation)
{
  const board = createEmptyBoard();
  const r = BOARD_HIDDEN_ROWS + 18;
  // Place corners around center (4, r) -> T piece at x=3, y=r-1
  board[r - 1][3] = { color: '#94A3B8', kind: 'J', special: 'NONE', hp: 1 }; // TL
  board[r - 1][5] = { color: '#94A3B8', kind: 'J', special: 'NONE', hp: 1 }; // TR
  board[r + 1][3] = { color: '#94A3B8', kind: 'J', special: 'NONE', hp: 1 }; // BL
  const tPiece = { ...spawnPiece('T'), x: 3, y: r - 1, rotation: 0 as const, lastActionWasRotate: true, lastKickIndex: 0 };
  assert.equal(detectTSpin(board, tPiece), 'FULL');
}

// 8. Queue-based chain reaction deduplication + Frozen thaw + Stone 2-HP damage
{
  const board = createEmptyBoard();
  const r = BOARD_HIDDEN_ROWS + 18;
  board[r][4] = { color: '#F59E0B', kind: 'SPECIAL', special: 'BOMB', hp: 1 };
  board[r][5] = { color: '#F59E0B', kind: 'SPECIAL', special: 'BOMB', hp: 1 };
  board[r][3] = { color: '#7DD3FC', kind: 'SPECIAL', special: 'FROZEN', hp: 1 };
  board[r + 1][4] = { color: '#64748B', kind: 'SPECIAL', special: 'STONE', hp: 2 };

  const res = resolveExplosionQueue(board, [{ x: 4, y: r, radius: 1, kind: 'BOMB', chainDepth: 1 }]);
  assert.equal(res.explosions.length, 2, 'Each bomb must detonate exactly once per chain');
  assert.equal(res.maxChainDepth, 2);
  assert.equal(res.thawedCount, 1, 'Frozen tile should thaw to normal');
  assert.equal(res.board[r][3]?.special, 'NONE', 'Thawed tile becomes NONE');
  assert.equal(res.stoneDamaged, 1, 'Stone should take damage on first explosion');
  assert.equal(res.board[r + 1][4], null, 'Second chained bomb destroys cracked stone');
  assert.equal(res.stoneDestroyed, 1);
}

// 9. Line bomb clears full row via clearLinesAndResolveChains
{
  const board = createEmptyBoard();
  fillRow(board, 19);
  board[BOARD_HIDDEN_ROWS + 19][2] = { color: '#EC4899', kind: 'SPECIAL', special: 'LINE_BOMB', hp: 1 };
  board[BOARD_HIDDEN_ROWS + 18][0] = { color: '#EF4444', kind: 'Z', special: 'NONE', hp: 1 };
  const cleared = clearLinesAndResolveChains(board, [BOARD_HIDDEN_ROWS + 19]);
  assert.equal(cleared.clearedLineCount, 1);
  assert.ok(cleared.explosionResult.explosions.length >= 1);
}

// 10. Time Attack bonus seconds
{
  assert.equal(getTimeAttackBonusSeconds({ linesCleared: 1, perfectClear: false, explosions: 0, maxChain: 0 }), 1);
  assert.equal(getTimeAttackBonusSeconds({ linesCleared: 2, perfectClear: false, explosions: 0, maxChain: 0 }), 3);
  assert.equal(getTimeAttackBonusSeconds({ linesCleared: 4, perfectClear: true, explosions: 1, maxChain: 3 }), 25);
}

// 11. Smart Hint Engine recommends completing a nearly full row
{
  const board = createEmptyBoard();
  fillRow(board, 19, [4, 5, 6, 7]);
  const iPiece = spawnPiece('I');
  const hint = computeSmartHint(board, iPiece, 3);
  assert.ok(hint, 'Hint must return a valid placement');
  assert.equal(hint.linesCleared, 1, 'Hint should recognize the single line clear');
  const lockCheck = lockPieceToBoard(board, { ...iPiece, x: hint.x, y: hint.y, rotation: hint.rotation });
  assert.equal(lockCheck.overflowed, false);
}

// 12. All 30 Adventure levels across 6 worlds are valid and have bosses
{
  assert.equal(ADVENTURE_LEVELS.length, 30);
  assert.equal(Object.keys(WORLD_THEMES).length, 6);
  const ids = new Set(ADVENTURE_LEVELS.map((l) => l.id));
  assert.equal(ids.size, 30);
  const bosses = ADVENTURE_LEVELS.filter((l) => l.isBoss);
  assert.equal(bosses.length, 5, 'Expected bosses on levels 10, 15, 20, 25, 30');
}

// 13. Level 1–10 exact configuration checks
{
  const l1 = ADVENTURE_LEVELS[0];
  assert.deepEqual(l1.introSequence, ['I', 'O', 'T']);
  assert.equal(l1.fallIntervalMs, 1000);
  assert.equal(l1.primaryMission.target, 5);

  const l4 = ADVENTURE_LEVELS[3];
  assert.equal(l4.primaryMission.type, 'CHAIN');
  assert.equal(l4.primaryMission.target, 3);
  assert.equal(l4.presetTiles.filter((t) => t.special === 'BOMB').length, 3);

  const l5 = ADVENTURE_LEVELS[4];
  assert.equal(l5.timeLimitSec, 180);
  assert.equal(l5.chain3TimeBonusSec, 5);

  const l6 = ADVENTURE_LEVELS[5];
  assert.equal(l6.presetTiles.filter((t) => t.special === 'FROZEN').length, 10);

  const l8 = ADVENTURE_LEVELS[7];
  assert.equal(l8.bombRadius, 2);
  assert.equal(l8.presetTiles.filter((t) => t.special === 'FROZEN').length, 15);

  const l9 = ADVENTURE_LEVELS[8];
  assert.equal(l9.snowstormIntervalSec, 20);
  assert.equal(l9.timeLimitSec, 180);

  const l10 = ADVENTURE_LEVELS[9];
  assert.equal(l10.bossMaxHp, 100);
  assert.equal(l10.timeLimitSec, 300);
  assert.ok(l10.presetTiles.some((t) => t.special === 'CORE'));
}

// 14. Frozen Line & Frozen Destroyed tracking (Level 7 & Level 8)
{
  const board = createEmptyBoard();
  fillRow(board, 19);
  board[BOARD_HIDDEN_ROWS + 19][3] = {
    color: '#38BDF8',
    kind: 'SPECIAL',
    special: 'NONE',
    hp: 1,
    wasFrozen: true,
  };
  const cleared = clearLinesAndResolveChains(board, [BOARD_HIDDEN_ROWS + 19]);
  assert.equal(cleared.frozenLinesCleared, 1, 'Row with thawed cell counts as Frozen Line');
  assert.equal(cleared.frozenDestroyedInLines, 1, 'Thawed cell cleared counts as destroyed frozen block');
}

// 15. Level 8 bombRadius 2 (5×5 area) reaches 2 cells away
{
  const board = createEmptyBoard();
  const r = BOARD_HIDDEN_ROWS + 18;
  board[r][4] = { color: '#F59E0B', kind: 'SPECIAL', special: 'BOMB', hp: 1 };
  board[r][6] = { color: '#7DD3FC', kind: 'SPECIAL', special: 'FROZEN', hp: 1, wasFrozen: true };
  const res = resolveExplosionQueue(
    board,
    [{ x: 4, y: r, radius: 2, kind: 'MEGA_BOMB', chainDepth: 1 }],
    2,
  );
  assert.equal(res.thawedCount, 1, 'Radius 2 blast must reach and thaw frozen cell 2 tiles away');
}

// 16. Level 9 Snowstorm freezes only valid normal locked blocks
{
  const board = createEmptyBoard();
  fillRow(board, 19);
  board[BOARD_HIDDEN_ROWS + 19][0] = { color: '#7DD3FC', kind: 'SPECIAL', special: 'FROZEN', hp: 1, wasFrozen: true };
  const fr = freezeRandomNormalCells(board, 2, 1009);
  assert.equal(fr.frozenCount, 2, 'Snowstorm must freeze 2 valid normal cells');
  assert.equal(fr.positions.length, 2);
}

// 17. Level 10 Ice Boss CORE hits (normal bomb vs Mega Bomb)
{
  const board = createEmptyBoard();
  const r = BOARD_HIDDEN_ROWS + 18;
  board[r][4] = { color: '#E0F2FE', kind: 'SPECIAL', special: 'CORE', hp: 2 };
  const mega = resolveExplosionQueue(board, [{ x: 3, y: r, radius: 2, kind: 'MEGA_BOMB', chainDepth: 1 }]);
  assert.equal(mega.megaBombCoreHits, 1, 'Mega Bomb hits and shatters Ice Boss core for 20 damage');
  assert.equal(mega.board[r][4], null);
}

console.log('All Block Drop Extreme tests passed!');
