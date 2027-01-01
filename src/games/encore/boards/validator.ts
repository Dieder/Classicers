import { ENCORE_COLORS, ENCORE_COLS, ENCORE_ROWS, ENCORE_START_COL } from '../config/levels';
import type { BoardValidationResult, EncoreBoardData, EncoreColor, EncoreLevelConfig } from '../types';

export function validateBoard(board: EncoreBoardData, level: EncoreLevelConfig): BoardValidationResult {
  const errors: string[] = [];
  const colorCounts: Record<EncoreColor, number> = {
    green: 0,
    yellow: 0,
    blue: 0,
    pink: 0,
    orange: 0,
  };

  if (board.cells.length !== ENCORE_ROWS) {
    errors.push(`Expected ${ENCORE_ROWS} rows, got ${board.cells.length}`);
  }

  let starCount = 0;
  let goldenDieCount = 0;
  let diamondCount = 0;
  let treasureCount = 0;
  let explosionCount = 0;
  let bonusJokerCount = 0;
  let mysteryCount = 0;
  const startColors = new Set<EncoreColor>();

  for (let r = 0; r < board.cells.length; r++) {
    const row = board.cells[r];
    if (row.length !== ENCORE_COLS) {
      errors.push(`Row ${r} has ${row.length} columns, expected ${ENCORE_COLS}`);
    }
    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (!ENCORE_COLORS.includes(cell.color)) {
        errors.push(`Invalid color at (${r},${c}): ${String(cell.color)}`);
      } else {
        colorCounts[cell.color] += 1;
        if (c === ENCORE_START_COL) startColors.add(cell.color);
      }
      if (cell.hasStar) starCount += 1;
      if (cell.hasGoldenDie) goldenDieCount += 1;
      if (cell.hasDiamond) diamondCount += 1;
      if (cell.treasure) treasureCount += 1;
      if (cell.hasExplosion) explosionCount += 1;
      if (cell.hasBonusJoker) bonusJokerCount += 1;
      if (cell.hasMystery) mysteryCount += 1;
    }
  }

  for (const col of ENCORE_COLORS) {
    if (colorCounts[col] !== 21) {
      errors.push(`Color ${col} has ${colorCounts[col]} cells, expected exactly 21`);
    }
  }

  if (startColors.size < 2) {
    errors.push(`Start column H must contain at least 2 distinct colors (got ${startColors.size})`);
  }

  // Flood fill reachability from all cells in column H
  const seen = new Set<string>();
  const stack: [number, number][] = [];
  for (let r = 0; r < Math.min(ENCORE_ROWS, board.cells.length); r++) {
    if (board.cells[r]?.[ENCORE_START_COL]) {
      const k = `${r},${ENCORE_START_COL}`;
      seen.add(k);
      stack.push([r, ENCORE_START_COL]);
    }
  }
  while (stack.length > 0) {
    const [cr, cc] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= ENCORE_ROWS || nc < 0 || nc >= ENCORE_COLS) continue;
      const k = `${nr},${nc}`;
      if (!seen.has(k) && board.cells[nr]?.[nc]) {
        seen.add(k);
        stack.push([nr, nc]);
      }
    }
  }
  if (seen.size !== ENCORE_ROWS * ENCORE_COLS) {
    errors.push(`Only ${seen.size}/${ENCORE_ROWS * ENCORE_COLS} cells reachable from column H`);
  }

  if (starCount !== 15) {
    errors.push(`Expected 15 stars, got ${starCount}`);
  }

  // Rule compatibility checks
  if (level.hasSpecialDie && goldenDieCount < 4) {
    errors.push(`Level ${level.id} (Keer op Keer 2) requires at least 4 golden dice (got ${goldenDieCount})`);
  }
  if (!level.hasSpecialDie && goldenDieCount > 0) {
    errors.push(`Level ${level.id} (${level.ruleset}) must not contain v2 golden dice (got ${goldenDieCount})`);
  }

  if (level.hasDiamonds && diamondCount < 6) {
    errors.push(`Level ${level.id} (Keer op Keer 3) requires at least 6 diamonds (got ${diamondCount})`);
  }
  if (!level.hasDiamonds && diamondCount > 0) {
    errors.push(`Level ${level.id} (${level.ruleset}) must not contain v3 diamonds (got ${diamondCount})`);
  }

  if (level.hasTreasures && treasureCount < 7) {
    errors.push(`Level ${level.id} requires 7 treasures (got ${treasureCount})`);
  }
  if (level.hasExplosions && explosionCount !== 2) {
    errors.push(`Level ${level.id} requires 2 explosion tiles (got ${explosionCount})`);
  }
  if (level.hasBonusJokers && bonusJokerCount !== 2) {
    errors.push(`Level ${level.id} requires 2 bonus joker tiles (got ${bonusJokerCount})`);
  }
  if (level.hasMysteryTiles && mysteryCount !== 4) {
    errors.push(`Level ${level.id} requires 4 mystery tiles (got ${mysteryCount})`);
  }

  // Intersection validation
  const seenIntersections = new Set<string>();
  for (const inter of board.intersections) {
    if (inter.row < 0 || inter.row >= ENCORE_ROWS - 1 || inter.col < 0 || inter.col >= ENCORE_COLS - 1) {
      errors.push(`Intersection ${inter.id} out of bounds at (${inter.row},${inter.col})`);
    }
    const key = `${inter.row},${inter.col}`;
    if (seenIntersections.has(key)) {
      errors.push(`Duplicate intersection at (${inter.row},${inter.col})`);
    }
    seenIntersections.add(key);
  }
  if (level.hasIntersections && board.intersections.length < 3) {
    errors.push(`Level ${level.id} requires at least 3 intersections (got ${board.intersections.length})`);
  }
  if (!level.hasIntersections && board.intersections.length > 0) {
    errors.push(`Level ${level.id} (${level.ruleset}) must not contain intersections`);
  }

  return {
    valid: errors.length === 0,
    errors,
    colorCounts,
    starCount,
    goldenDieCount,
    diamondCount,
    intersectionCount: board.intersections.length,
    treasureCount,
    explosionCount,
    bonusJokerCount,
    mysteryCount,
    reachableFromH: seen.size,
  };
}
