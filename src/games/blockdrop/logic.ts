import {
  BOARD_COLS,
  BOARD_HIDDEN_ROWS,
  BOARD_TOTAL_ROWS,
  I_KICKS,
  JLSTZ_KICKS,
  PIECE_COLORS,
  SPECIAL_COLORS,
  TETROMINO_KINDS,
  TETROMINO_SHAPES,
  type ActivePiece,
  type Board,
  type Cell,
  type ExplosionEvent,
  type ExplosionResult,
  type PlacementHint,
  type Point,
  type PresetTile,
  type RotationState,
  type SpecialBlockKind,
  type TetrominoKind,
} from './types';

// ---------- Deterministic Mulberry32-style PRNG (saveable state) ----------
export function nextRand(rngState: number): { value: number; state: number } {
  let t = (rngState + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  const value = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  return { value, state: t };
}

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_TOTAL_ROWS }, () => Array<Cell | null>(BOARD_COLS).fill(null));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function applyPresetTiles(board: Board, presets: PresetTile[]): Board {
  const next = cloneBoard(board);
  for (const tile of presets) {
    const r = BOARD_HIDDEN_ROWS + tile.visRow;
    if (r < 0 || r >= BOARD_TOTAL_ROWS || tile.col < 0 || tile.col >= BOARD_COLS) continue;
    next[r][tile.col] = {
      color: tile.color ?? SPECIAL_COLORS[tile.special],
      kind: 'SPECIAL',
      special: tile.special,
      hp: tile.special === 'STONE' ? 2 : tile.special === 'CORE' ? 2 : 1,
      wasFrozen: tile.special === 'FROZEN',
    };
  }
  return next;
}

// ---------- 7-Bag Randomizer ----------
export function createShuffledBag(rngState: number): { bag: TetrominoKind[]; state: number } {
  const bag: TetrominoKind[] = [...TETROMINO_KINDS];
  let s = rngState >>> 0;
  for (let i = bag.length - 1; i > 0; i--) {
    const rnd = nextRand(s);
    s = rnd.state;
    const j = Math.floor(rnd.value * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return { bag, state: s };
}

export function drawFromBag(
  bag: TetrominoKind[],
  rngState: number,
): { piece: TetrominoKind; bag: TetrominoKind[]; state: number } {
  let working = [...bag];
  let s = rngState >>> 0;
  if (working.length === 0) {
    const refill = createShuffledBag(s);
    working = refill.bag;
    s = refill.state;
  }
  const piece = working.shift()!;
  return { piece, bag: working, state: s };
}

export function spawnPiece(
  kind: TetrominoKind,
  specialOverride?: SpecialBlockKind,
  specialCellIndex = 1,
): ActivePiece {
  return {
    kind,
    x: 3, // standard spawn col in 4x4 matrix centers piece nicely on 10 cols
    y: 0, // hidden spawn rows 0..1
    rotation: 0,
    specialOverride,
    specialCellIndex,
    lastActionWasRotate: false,
    lastKickIndex: 0,
  };
}

export function getPieceCells(piece: ActivePiece): Point[] {
  return TETROMINO_SHAPES[piece.kind][piece.rotation].map((p) => ({
    x: piece.x + p.x,
    y: piece.y + p.y,
  }));
}

export function isValidPosition(board: Board, piece: ActivePiece): boolean {
  const cells = getPieceCells(piece);
  for (const c of cells) {
    if (c.x < 0 || c.x >= BOARD_COLS || c.y >= BOARD_TOTAL_ROWS) return false;
    if (c.y >= 0 && board[c.y][c.x] !== null) return false;
  }
  return true;
}

export function tryMovePiece(board: Board, piece: ActivePiece, dx: number, dy: number): ActivePiece | null {
  const moved: ActivePiece = {
    ...piece,
    x: piece.x + dx,
    y: piece.y + dy,
    lastActionWasRotate: false,
    lastKickIndex: 0,
  };
  return isValidPosition(board, moved) ? moved : null;
}

export function tryRotatePiece(
  board: Board,
  piece: ActivePiece,
  dir: 1 | -1,
): ActivePiece | null {
  if (piece.kind === 'O') {
    const nextRot = ((piece.rotation + dir + 4) % 4) as RotationState;
    return { ...piece, rotation: nextRot, lastActionWasRotate: true, lastKickIndex: 0 };
  }
  const from = piece.rotation;
  const to = ((from + dir + 4) % 4) as RotationState;
  const key = `${from}>${to}`;
  const kicks = piece.kind === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];
  if (!kicks) return null;

  for (let i = 0; i < kicks.length; i++) {
    const k = kicks[i];
    const candidate: ActivePiece = {
      ...piece,
      x: piece.x + k.x,
      y: piece.y + k.y,
      rotation: to,
      lastActionWasRotate: true,
      lastKickIndex: i,
    };
    if (isValidPosition(board, candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getGhostPieceY(board: Board, piece: ActivePiece): number {
  let y = piece.y;
  while (isValidPosition(board, { ...piece, y: y + 1 })) {
    y++;
  }
  return y;
}

export function detectTSpin(board: Board, piece: ActivePiece): 'NONE' | 'MINI' | 'FULL' {
  if (piece.kind !== 'T' || !piece.lastActionWasRotate) return 'NONE';
  // Center of T in 4x4 grid is (x+1, y+1)
  const cx = piece.x + 1;
  const cy = piece.y + 1;
  const corners: Point[] = [
    { x: cx - 1, y: cy - 1 }, // TL
    { x: cx + 1, y: cy - 1 }, // TR
    { x: cx - 1, y: cy + 1 }, // BL
    { x: cx + 1, y: cy + 1 }, // BR
  ];
  const filled = corners.map((c) => {
    if (c.x < 0 || c.x >= BOARD_COLS || c.y >= BOARD_TOTAL_ROWS) return true;
    if (c.y < 0) return false;
    return board[c.y][c.x] !== null;
  });
  const count = filled.filter(Boolean).length;
  if (count < 3) return 'NONE';

  // Front two corners depend on rotation state
  const frontIdx =
    piece.rotation === 0
      ? [0, 1]
      : piece.rotation === 1
        ? [1, 3]
        : piece.rotation === 2
          ? [2, 3]
          : [0, 2];
  const frontCount = (filled[frontIdx[0]] ? 1 : 0) + (filled[frontIdx[1]] ? 1 : 0);
  if (frontCount === 2 || piece.lastKickIndex === 4) {
    return 'FULL';
  }
  return 'MINI';
}

export function lockPieceToBoard(
  board: Board,
  piece: ActivePiece,
): { board: Board; overflowed: boolean } {
  const next = cloneBoard(board);
  const cells = getPieceCells(piece);
  let overflowed = false;
  cells.forEach((pt, idx) => {
    if (pt.y < BOARD_HIDDEN_ROWS) overflowed = true;
    if (pt.y < 0 || pt.y >= BOARD_TOTAL_ROWS || pt.x < 0 || pt.x >= BOARD_COLS) return;
    const isSpecial =
      piece.specialOverride &&
      piece.specialOverride !== 'NONE' &&
      idx === (piece.specialCellIndex ?? 1);
    const special = isSpecial ? piece.specialOverride! : 'NONE';
    next[pt.y][pt.x] = {
      color: isSpecial ? SPECIAL_COLORS[special] : PIECE_COLORS[piece.kind],
      kind: isSpecial ? 'SPECIAL' : piece.kind,
      special,
      hp: special === 'STONE' ? 2 : 1,
    };
  });
  return { board: next, overflowed };
}

export function getFullLineIndices(board: Board): number[] {
  const full: number[] = [];
  for (let r = 0; r < BOARD_TOTAL_ROWS; r++) {
    let ok = true;
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (!cell || cell.special === 'FROZEN' || cell.special === 'STONE') {
        ok = false;
        break;
      }
    }
    if (ok) full.push(r);
  }
  return full;
}

export function isBoardEmpty(board: Board): boolean {
  for (let r = 0; r < BOARD_TOTAL_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (board[r][c] !== null) return false;
    }
  }
  return true;
}

export function getChainMultiplier(chainDepth: number): number {
  if (chainDepth <= 1) return 1;
  if (chainDepth === 2) return 1.5;
  if (chainDepth === 3) return 2;
  if (chainDepth === 4) return 3;
  return 5;
}

export function getChainBonusScore(chainDepth: number): number {
  if (chainDepth <= 0) return 0;
  if (chainDepth === 1) return 200;
  if (chainDepth === 2) return 500;
  if (chainDepth === 3) return 1000;
  if (chainDepth === 4) return 1750;
  return 3000;
}

function getExplosionEventForCell(
  x: number,
  y: number,
  special: SpecialBlockKind,
  chainDepth: number,
  bombRadius: 1 | 2 = 1,
): ExplosionEvent | null {
  switch (special) {
    case 'BOMB':
      return { x, y, radius: bombRadius, kind: bombRadius === 2 ? 'MEGA_BOMB' : 'BOMB', chainDepth };
    case 'MEGA_BOMB':
      return { x, y, radius: 2, kind: 'MEGA_BOMB', chainDepth };
    case 'LINE_BOMB':
      return { x, y, radius: 0, kind: 'LINE_BOMB', chainDepth };
    case 'COLUMN_BOMB':
      return { x, y, radius: 0, kind: 'COLUMN_BOMB', chainDepth };
    case 'ELECTRIC':
      return { x, y, radius: 1, kind: 'ELECTRIC', chainDepth };
    default:
      return null;
  }
}

export function resolveExplosionQueue(
  inputBoard: Board,
  seedEvents: ExplosionEvent[],
  bombRadius: 1 | 2 = 1,
): ExplosionResult {
  const board = cloneBoard(inputBoard);
  const queue: ExplosionEvent[] = [...seedEvents];
  const triggeredKeys = new Set<string>();
  const clearedCells: ExplosionResult['clearedCells'] = [];
  const executed: ExplosionEvent[] = [];

  let maxChainDepth = 0;
  let bombedCount = 0;
  let thawedCount = 0;
  let frozenDestroyed = 0;
  let stoneDamaged = 0;
  let stoneDestroyed = 0;
  let coreHits = 0;
  let megaBombCoreHits = 0;
  let fireCleared = 0;
  let electricCleared = 0;
  let scoreBonus = 0;

  while (queue.length > 0) {
    const evt = queue.shift()!;
    const key = `${evt.x},${evt.y}`;
    if (triggeredKeys.has(key)) continue;
    triggeredKeys.add(key);

    executed.push(evt);
    if (evt.chainDepth > maxChainDepth) maxChainDepth = evt.chainDepth;

    const targets: Point[] = [];
    if (evt.kind === 'LINE_BOMB') {
      for (let c = 0; c < BOARD_COLS; c++) targets.push({ x: c, y: evt.y });
    } else if (evt.kind === 'COLUMN_BOMB') {
      for (let r = BOARD_HIDDEN_ROWS; r < BOARD_TOTAL_ROWS; r++) targets.push({ x: evt.x, y: r });
    } else {
      for (let dy = -evt.radius; dy <= evt.radius; dy++) {
        for (let dx = -evt.radius; dx <= evt.radius; dx++) {
          targets.push({ x: evt.x + dx, y: evt.y + dy });
        }
      }
    }

    // Remove the epicenter cell if it still exists
    if (
      evt.y >= 0 &&
      evt.y < BOARD_TOTAL_ROWS &&
      evt.x >= 0 &&
      evt.x < BOARD_COLS &&
      board[evt.y][evt.x]
    ) {
      const origin = board[evt.y][evt.x]!;
      if (origin.special === 'ELECTRIC') electricCleared++;
      if (origin.wasFrozen) frozenDestroyed++;
      clearedCells.push({ x: evt.x, y: evt.y, color: origin.color, special: origin.special });
      board[evt.y][evt.x] = null;
      bombedCount++;
    }

    const mult = getChainMultiplier(evt.chainDepth);
    scoreBonus += Math.round(120 * mult);

    for (const pt of targets) {
      if (pt.x < 0 || pt.x >= BOARD_COLS || pt.y < 0 || pt.y >= BOARD_TOTAL_ROWS) continue;
      if (pt.x === evt.x && pt.y === evt.y) continue;
      const cell = board[pt.y][pt.x];
      if (!cell) continue;

      if (cell.special === 'FROZEN') {
        // Thaw frozen block to a normal block so it can be cleared cleanly; keep wasFrozen=true!
        board[pt.y][pt.x] = {
          color: '#38BDF8',
          kind: 'SPECIAL',
          special: 'NONE',
          hp: 1,
          wasFrozen: true,
        };
        thawedCount++;
        scoreBonus += Math.round(100 * mult);
        continue;
      }

      if (cell.special === 'CORE') {
        if (evt.kind === 'MEGA_BOMB') {
          megaBombCoreHits++;
          scoreBonus += 500;
          clearedCells.push({ x: pt.x, y: pt.y, color: cell.color, special: cell.special });
          board[pt.y][pt.x] = null;
          bombedCount++;
        } else {
          coreHits++;
          scoreBonus += 500;
          if (cell.hp > 1) {
            board[pt.y][pt.x] = { ...cell, hp: cell.hp - 1 };
          } else {
            clearedCells.push({ x: pt.x, y: pt.y, color: cell.color, special: cell.special });
            board[pt.y][pt.x] = null;
            bombedCount++;
          }
        }
        continue;
      }

      if (cell.special === 'STONE') {
        if (cell.hp > 1) {
          board[pt.y][pt.x] = { ...cell, hp: cell.hp - 1 };
          stoneDamaged++;
          scoreBonus += Math.round(50 * mult);
          continue;
        }
        stoneDestroyed++;
        scoreBonus += Math.round(300 * mult);
      }

      // Check chain-reaction triggers
      const nextEvt = getExplosionEventForCell(pt.x, pt.y, cell.special, evt.chainDepth + 1, bombRadius);
      if (nextEvt && !triggeredKeys.has(`${pt.x},${pt.y}`)) {
        queue.push(nextEvt);
        continue;
      }

      if (cell.wasFrozen) frozenDestroyed++;
      if (cell.special === 'FIRE') fireCleared++;
      if (cell.special === 'ELECTRIC') electricCleared++;
      if (cell.special === 'RAINBOW' || cell.special === 'WILD') {
        scoreBonus += Math.round(200 * mult);
      }

      clearedCells.push({ x: pt.x, y: pt.y, color: cell.color, special: cell.special });
      board[pt.y][pt.x] = null;
      bombedCount++;
      scoreBonus += Math.round(25 * mult);
    }

    // Electric arcs jump to connected orthogonal ELECTRIC cells anywhere adjacent
    if (evt.kind === 'ELECTRIC') {
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of dirs) {
        const nx = evt.x + dx;
        const ny = evt.y + dy;
        if (nx < 0 || nx >= BOARD_COLS || ny < 0 || ny >= BOARD_TOTAL_ROWS) continue;
        const neighbor = board[ny][nx];
        if (neighbor?.special === 'ELECTRIC' && !triggeredKeys.has(`${nx},${ny}`)) {
          queue.push({ x: nx, y: ny, radius: 1, kind: 'ELECTRIC', chainDepth: evt.chainDepth + 1 });
        }
      }
    }
  }

  return {
    board,
    clearedCells,
    explosions: executed,
    maxChainDepth,
    bombedCount,
    thawedCount,
    frozenDestroyed,
    stoneDamaged,
    stoneDestroyed,
    coreHits,
    megaBombCoreHits,
    fireCleared,
    electricCleared,
    scoreBonus,
  };
}

export function clearLinesAndResolveChains(
  inputBoard: Board,
  lineIndices: number[],
  bombRadius: 1 | 2 = 1,
): {
  board: Board;
  clearedLineCount: number;
  frozenLinesCleared: number;
  frozenDestroyedInLines: number;
  rainbowMultiplier: number;
  fireCleared: number;
  electricCleared: number;
  wildCleared: number;
  explosionResult: ExplosionResult;
} {
  const board = cloneBoard(inputBoard);
  const seedEvents: ExplosionEvent[] = [];
  let rainbowMultiplier = 1;
  let fireCleared = 0;
  let electricCleared = 0;
  let wildCleared = 0;
  let frozenLinesCleared = 0;
  let frozenDestroyedInLines = 0;

  for (const r of lineIndices) {
    let rowHadFrozen = false;
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell.wasFrozen) {
        rowHadFrozen = true;
        frozenDestroyedInLines++;
      }
      if (cell.special === 'RAINBOW') rainbowMultiplier = 2;
      if (cell.special === 'FIRE') fireCleared++;
      if (cell.special === 'ELECTRIC') electricCleared++;
      if (cell.special === 'WILD') wildCleared++;
      const evt = getExplosionEventForCell(c, r, cell.special, 1, bombRadius);
      if (evt) seedEvents.push(evt);
    }
    if (rowHadFrozen) frozenLinesCleared++;
  }

  // Collapse cleared lines first
  const lineSet = new Set(lineIndices);
  const remaining: (Cell | null)[][] = [];
  for (let r = 0; r < BOARD_TOTAL_ROWS; r++) {
    if (!lineSet.has(r)) remaining.push(board[r]);
  }
  while (remaining.length < BOARD_TOTAL_ROWS) {
    remaining.unshift(Array<Cell | null>(BOARD_COLS).fill(null));
  }

  // Shift seed explosion row indices after collapsing rows
  const shiftedSeeds: ExplosionEvent[] = [];
  for (const evt of seedEvents) {
    const rowsBelowRemoved = lineIndices.filter((lr) => lr > evt.y).length;
    const ny = Math.min(BOARD_TOTAL_ROWS - 1, Math.max(0, evt.y + rowsBelowRemoved));
    shiftedSeeds.push({ ...evt, y: ny });
  }

  const explosionResult =
    shiftedSeeds.length > 0
      ? resolveExplosionQueue(remaining, shiftedSeeds, bombRadius)
      : {
          board: remaining,
          clearedCells: [],
          explosions: [],
          maxChainDepth: 0,
          bombedCount: 0,
          thawedCount: 0,
          frozenDestroyed: 0,
          stoneDamaged: 0,
          stoneDestroyed: 0,
          coreHits: 0,
          megaBombCoreHits: 0,
          fireCleared: 0,
          electricCleared: 0,
          scoreBonus: 0,
        };

  return {
    board: explosionResult.board,
    clearedLineCount: lineIndices.length,
    frozenLinesCleared,
    frozenDestroyedInLines: frozenDestroyedInLines + explosionResult.frozenDestroyed,
    rainbowMultiplier,
    fireCleared: fireCleared + explosionResult.fireCleared,
    electricCleared: electricCleared + explosionResult.electricCleared,
    wildCleared,
    explosionResult,
  };
}

export function triggerAdjacentSpecialsOnLock(
  inputBoard: Board,
  piece: ActivePiece,
  bombRadius: 1 | 2 = 1,
): ExplosionResult | null {
  const seeds: ExplosionEvent[] = [];
  const cells = getPieceCells(piece);
  for (const pt of cells) {
    if (pt.y < 0 || pt.y >= BOARD_TOTAL_ROWS || pt.x < 0 || pt.x >= BOARD_COLS) continue;
    const cell = inputBoard[pt.y][pt.x];
    if (!cell) continue;
    if (cell.special === 'BOMB' || cell.special === 'MEGA_BOMB') {
      const evt = getExplosionEventForCell(pt.x, pt.y, cell.special, 1, bombRadius);
      if (evt) seeds.push(evt);
    }
  }
  // If piece had a bomb and landed adjacent to a special/frozen/stone/core cell, detonate it!
  const activeSeeds = seeds.filter((s) => {
    for (let dy = -s.radius; dy <= s.radius; dy++) {
      for (let dx = -s.radius; dx <= s.radius; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = s.x + dx;
        const ny = s.y + dy;
        if (nx < 0 || nx >= BOARD_COLS || ny < 0 || ny >= BOARD_TOTAL_ROWS) continue;
        const adj = inputBoard[ny][nx];
        if (adj && adj.special !== 'NONE') return true;
      }
    }
    return false;
  });
  if (activeSeeds.length === 0) return null;
  return resolveExplosionQueue(inputBoard, activeSeeds, bombRadius);
}

export function freezeRandomNormalCells(
  inputBoard: Board,
  count: number,
  rngState: number,
): { board: Board; frozenCount: number; state: number; positions: Point[] } {
  const board = cloneBoard(inputBoard);
  const candidates: Point[] = [];
  for (let r = BOARD_HIDDEN_ROWS + 2; r < BOARD_TOTAL_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (cell && cell.special === 'NONE') {
        candidates.push({ x: c, y: r });
      }
    }
  }
  let s = rngState >>> 0;
  let frozenCount = 0;
  const positions: Point[] = [];
  while (frozenCount < count && candidates.length > 0) {
    const rnd = nextRand(s);
    s = rnd.state;
    const idx = Math.floor(rnd.value * candidates.length);
    const pt = candidates.splice(idx, 1)[0];
    const cur = board[pt.y][pt.x];
    if (cur && cur.special === 'NONE') {
      board[pt.y][pt.x] = {
        ...cur,
        color: SPECIAL_COLORS.FROZEN,
        special: 'FROZEN',
        hp: 1,
        wasFrozen: true,
      };
      frozenCount++;
      positions.push(pt);
    }
  }
  return { board, frozenCount, state: s, positions };
}

export function pushGarbageRow(board: Board, holeCol: number, special?: SpecialBlockKind): { board: Board; overflowed: boolean } {
  const overflowed = board[BOARD_HIDDEN_ROWS].some((c) => c !== null);
  const next = cloneBoard(board);
  next.shift();
  const row: (Cell | null)[] = Array.from({ length: BOARD_COLS }, (_, c) => {
    if (c === holeCol) return null;
    const sp = special && c === (holeCol + 1) % BOARD_COLS ? special : 'NONE';
    return {
      color: sp === 'NONE' ? '#6B7280' : SPECIAL_COLORS[sp],
      kind: 'SPECIAL',
      special: sp,
      hp: sp === 'STONE' ? 2 : 1,
      wasFrozen: sp === 'FROZEN',
    };
  });
  next.push(row);
  return { board: next, overflowed };
}

export function computeLineClearScore(params: {
  linesCleared: number;
  level: number;
  combo: number;
  backToBack: boolean;
  tSpin: 'NONE' | 'MINI' | 'FULL';
  perfectClear: boolean;
  rainbowMultiplier?: number;
  scoreBoostMultiplier?: number;
  customLineScores?: { single?: number; double?: number; triple?: number; tetris?: number };
}): {
  points: number;
  isDifficult: boolean;
  label: string;
} {
  const {
    linesCleared,
    level,
    combo,
    backToBack,
    tSpin,
    perfectClear,
    rainbowMultiplier = 1,
    scoreBoostMultiplier = 1,
    customLineScores,
  } = params;

  let base = 0;
  let isDifficult = false;
  let label = '';

  if (tSpin === 'FULL') {
    isDifficult = linesCleared > 0;
    if (linesCleared === 0) {
      base = 400 * level;
      label = 'T-Spin';
    } else if (linesCleared === 1) {
      base = 800 * level;
      label = 'T-Spin Single';
    } else if (linesCleared === 2) {
      base = 1200 * level;
      label = 'T-Spin Double';
    } else {
      base = 1600 * level;
      label = 'T-Spin Triple';
    }
  } else if (tSpin === 'MINI') {
    isDifficult = linesCleared > 0;
    base = linesCleared === 0 ? 100 * level : 200 * level;
    label = linesCleared === 0 ? 'T-Spin Mini' : 'Mini T-Spin Single';
  } else if (linesCleared === 1) {
    base = customLineScores?.single ?? 100 * level;
    label = 'Single';
  } else if (linesCleared === 2) {
    base = customLineScores?.double ?? 300 * level;
    label = 'DOUBLE!';
  } else if (linesCleared === 3) {
    base = customLineScores?.triple ?? 500 * level;
    label = 'TRIPLE!';
  } else if (linesCleared >= 4) {
    base = customLineScores?.tetris ?? 800 * level;
    isDifficult = true;
    label = 'QUAD CLEAR!';
  }

  let total = base;
  if (isDifficult && backToBack) {
    total = Math.round(total * 1.5);
    label = `B2B ${label}`;
  }
  if (combo > 0 && linesCleared > 0) {
    total += 50 * combo * level;
  }
  if (perfectClear && linesCleared > 0) {
    total += 2000 * level;
    label = 'PERFECT CLEAR!';
  }
  total = Math.round(total * rainbowMultiplier * scoreBoostMultiplier);

  return { points: total, isDifficult, label };
}

export function getTimeAttackBonusSeconds(params: {
  linesCleared: number;
  perfectClear: boolean;
  explosions: number;
  maxChain: number;
}): number {
  let bonus = 0;
  if (params.linesCleared === 1) bonus += 1;
  else if (params.linesCleared === 2) bonus += 3;
  else if (params.linesCleared === 3) bonus += 5;
  else if (params.linesCleared >= 4) bonus += 8;
  if (params.perfectClear) bonus += 10;
  if (params.explosions > 0) bonus += 2;
  if (params.maxChain >= 3) bonus += 5;
  return bonus;
}

// ---------- Smart Placement Hint Engine ----------
function evaluateBoard(board: Board): { holes: number; height: number; bumpiness: number } {
  const heights = new Array<number>(BOARD_COLS).fill(0);
  let holes = 0;

  for (let c = 0; c < BOARD_COLS; c++) {
    let seenBlock = false;
    for (let r = BOARD_HIDDEN_ROWS; r < BOARD_TOTAL_ROWS; r++) {
      if (board[r][c] !== null) {
        if (!seenBlock) {
          heights[c] = BOARD_TOTAL_ROWS - r;
          seenBlock = true;
        }
      } else if (seenBlock) {
        holes++;
      }
    }
  }

  const height = heights.reduce((a, b) => a + b, 0);
  let bumpiness = 0;
  for (let c = 0; c < BOARD_COLS - 1; c++) {
    bumpiness += Math.abs(heights[c] - heights[c + 1]);
  }
  return { holes, height, bumpiness };
}

export function computeSmartHint(
  board: Board,
  piece: ActivePiece,
  hintLevel: 1 | 2 | 3 | 4 = 3,
): PlacementHint | null {
  const uniqueRotations: RotationState[] = piece.kind === 'O' ? [0] : [0, 1, 2, 3];
  let best: PlacementHint | null = null;

  for (const rot of uniqueRotations) {
    for (let x = -2; x <= BOARD_COLS - 1; x++) {
      const candidate: ActivePiece = {
        ...piece,
        x,
        y: Math.max(0, piece.y),
        rotation: rot,
        lastActionWasRotate: false,
      };
      if (!isValidPosition(board, candidate)) continue;
      const dropY = getGhostPieceY(board, candidate);
      const placed: ActivePiece = { ...candidate, y: dropY };

      const { board: afterLock, overflowed } = lockPieceToBoard(board, placed);
      if (overflowed) continue;

      const fullLines = getFullLineIndices(afterLock);
      const evalBoard = fullLines.length > 0
        ? clearLinesAndResolveChains(afterLock, fullLines).board
        : afterLock;
      const { holes, height, bumpiness } = evaluateBoard(evalBoard);

      // Core formula from specification:
      // LinesCleared * 100 - HolesCreated * 50 - AggregateHeight * 5 - Bumpiness * 10
      let score = fullLines.length * 100 - holes * 50 - height * 5 - bumpiness * 10;

      // Adventure bonus: reward placing bombs near special tiles
      let reason =
        fullLines.length >= 4
          ? '4-lijns knal'
          : fullLines.length >= 2
            ? `${fullLines.length} lijnen vrij`
            : fullLines.length === 1
              ? '1 lijn vrij'
              : 'Strakke stapel';

      if (piece.specialOverride && piece.specialOverride !== 'NONE') {
        const pts = getPieceCells(placed);
        let nearSpecial = 0;
        for (const p of pts) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = p.x + dx;
              const ny = p.y + dy;
              if (nx < 0 || nx >= BOARD_COLS || ny < 0 || ny >= BOARD_TOTAL_ROWS) continue;
              if (board[ny][nx] && board[ny][nx]!.special !== 'NONE') nearSpecial++;
            }
          }
        }
        if (nearSpecial > 0) {
          score += nearSpecial * 35;
          reason = 'Activeert kettingreactie';
        }
      }

      if (!best || score > best.score) {
        best = {
          rotation: rot,
          x,
          y: dropY,
          score,
          linesCleared: fullLines.length,
          reason,
          level: hintLevel,
        };
      }
    }
  }
  return best;
}

export function getGravityIntervalMs(
  baseMs: number,
  level: number,
  speedMultiplier: number,
  slowMotionActive: boolean,
): number {
  const scaled = Math.max(55, (baseMs * Math.pow(0.87, Math.max(0, level - 1))) / speedMultiplier);
  return slowMotionActive ? scaled * 2.1 : scaled;
}
