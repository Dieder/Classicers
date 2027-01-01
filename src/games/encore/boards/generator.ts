import { ENCORE_COLORS, ENCORE_COLS, ENCORE_ROWS, ENCORE_START_COL, getLevelConfig } from '../config/levels';
import type {
  EncoreBoardCell,
  EncoreBoardData,
  EncoreColor,
  EncoreIntersection,
  EncoreLevelId,
  IntersectionCategory,
  TreasureType,
} from '../types';
import { getPresetBoardForLevel } from './layouts';
import { validateBoard } from './validator';

function createMulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deterministic seeded scorecard generator.
 * Guarantees exact 21 cells of each of the 5 colors, varied connected clusters
 * scaled to level difficulty, 15 balanced stars (3 per color), and rule-compatible
 * symbols (golden dice for v2, diamonds & intersections for v3).
 */
export function generateRandomBoard(levelId: EncoreLevelId, seed: number): EncoreBoardData {
  const level = getLevelConfig(levelId);
  const rand = createMulberry32(seed ^ (levelId * 2654435761));

  // Region growth target cluster size decreases with difficulty -> more fragmented/tactical boards
  const clusterSizeMap: Record<EncoreLevelId, [number, number]> = {
    1: [4, 7],
    2: [2, 5],
    3: [3, 6],
    4: [2, 5],
    5: [2, 4],
    6: [2, 4],
    7: [1, 3],
    8: [3, 6],
    9: [2, 5],
  };
  const [minCluster, maxCluster] = clusterSizeMap[levelId];

  // Start with a flat grid of nulls and grow random connected blobs while respecting 21/color cap
  const grid: (EncoreColor | null)[][] = Array.from({ length: ENCORE_ROWS }, () =>
    Array<EncoreColor | null>(ENCORE_COLS).fill(null),
  );
  const remaining: Record<EncoreColor, number> = {
    green: 21,
    yellow: 21,
    blue: 21,
    pink: 21,
    orange: 21,
  };

  // Seed 5 colors onto column H first so every start option is colorful and fair
  const startRows = shuffle(Array.from({ length: ENCORE_ROWS }, (_, i) => i), rand);
  const shuffledColors = shuffle(ENCORE_COLORS, rand);
  for (let i = 0; i < 5; i++) {
    const r = startRows[i];
    const col = shuffledColors[i];
    grid[r][ENCORE_START_COL] = col;
    remaining[col] -= 1;
  }

  const allCoords: [number, number][] = [];
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (grid[r][c] === null) allCoords.push([r, c]);
    }
  }
  const order = shuffle(allCoords, rand);

  for (const [sr, sc] of order) {
    if (grid[sr][sc] !== null) continue;
    const availColors = ENCORE_COLORS.filter((c) => remaining[c] > 0);
    if (availColors.length === 0) break;
    // Pick a color with higher remaining count slightly more often to stay balanced
    availColors.sort((a, b) => remaining[b] - remaining[a]);
    const pool = availColors.slice(0, Math.min(3, availColors.length));
    const chosenColor = pool[Math.floor(rand() * pool.length)];

    const targetSize = Math.min(
      remaining[chosenColor],
      minCluster + Math.floor(rand() * (maxCluster - minCluster + 1)),
    );

    const queue: [number, number][] = [[sr, sc]];
    let placed = 0;
    while (queue.length > 0 && placed < targetSize) {
      const idx = Math.floor(rand() * queue.length);
      const [cr, cc] = queue.splice(idx, 1)[0];
      if (grid[cr][cc] !== null) continue;
      grid[cr][cc] = chosenColor;
      remaining[chosenColor] -= 1;
      placed += 1;

      const dirs = shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]], rand);
      for (const [dr, dc] of dirs) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (nr >= 0 && nr < ENCORE_ROWS && nc >= 0 && nc < ENCORE_COLS && grid[nr][nc] === null) {
          queue.push([nr, nc]);
        }
      }
    }
  }

  // Fill any leftover isolated nulls deterministically with remaining colors
  const leftPool: EncoreColor[] = [];
  for (const c of ENCORE_COLORS) {
    for (let i = 0; i < remaining[c]; i++) leftPool.push(c);
  }
  let lpIdx = 0;
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (grid[r][c] === null) {
        grid[r][c] = leftPool[lpIdx++] ?? 'green';
      }
    }
  }

  // Pick 15 stars: exactly 3 per color, spread out across columns
  const starSet = new Set<string>();
  const usedCols = new Map<number, number>();
  for (const color of ENCORE_COLORS) {
    const candidates: [number, number][] = [];
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (grid[r][c] === color) candidates.push([r, c]);
      }
    }
    const shuffled = shuffle(candidates, rand);
    // Prefer columns with fewer stars already
    shuffled.sort((a, b) => (usedCols.get(a[1]) ?? 0) - (usedCols.get(b[1]) ?? 0));
    let picked = 0;
    for (const [r, c] of shuffled) {
      if (picked >= 3) break;
      const key = `${r},${c}`;
      if (!starSet.has(key)) {
        starSet.add(key);
        usedCols.set(c, (usedCols.get(c) ?? 0) + 1);
        picked += 1;
      }
    }
  }

  // Golden dice (L3–4 only): 6 cells across varied rows/cols, avoiding stars
  const goldenSet = new Set<string>();
  if (level.hasSpecialDie) {
    const candidates = shuffle(
      Array.from({ length: ENCORE_ROWS * ENCORE_COLS }, (_, idx) => [
        Math.floor(idx / ENCORE_COLS),
        idx % ENCORE_COLS,
      ] as [number, number]).filter(([r, c]) => !starSet.has(`${r},${c}`)),
      rand,
    );
    // Always place one near column H for immediate discovery
    const hCand = candidates.find(([, c]) => c === ENCORE_START_COL);
    if (hCand) goldenSet.add(`${hCand[0]},${hCand[1]}`);
    for (const [r, c] of candidates) {
      if (goldenSet.size >= 6) break;
      const key = `${r},${c}`;
      if (goldenSet.has(key)) continue;
      // Space them apart slightly
      const tooClose = [...goldenSet].some((k) => {
        const [gr, gc] = k.split(',').map(Number);
        return Math.abs(gr - r) + Math.abs(gc - c) < 3;
      });
      if (!tooClose) goldenSet.add(key);
    }
    // Backfill if spacing was too strict
    for (const [r, c] of candidates) {
      if (goldenSet.size >= 6) break;
      goldenSet.add(`${r},${c}`);
    }
  }

  // Diamonds (L5–7 only): 8 cells avoiding stars
  const diamondSet = new Set<string>();
  if (level.hasDiamonds) {
    const candidates = shuffle(
      Array.from({ length: ENCORE_ROWS * ENCORE_COLS }, (_, idx) => [
        Math.floor(idx / ENCORE_COLS),
        idx % ENCORE_COLS,
      ] as [number, number]).filter(([r, c]) => !starSet.has(`${r},${c}`)),
      rand,
    );
    const hCand = candidates.find(([, c]) => c === ENCORE_START_COL);
    if (hCand) diamondSet.add(`${hCand[0]},${hCand[1]}`);
    for (const [r, c] of candidates) {
      if (diamondSet.size >= 8) break;
      const key = `${r},${c}`;
      if (diamondSet.has(key)) continue;
      const tooClose = [...diamondSet].some((k) => {
        const [dr, dc] = k.split(',').map(Number);
        return Math.abs(dr - r) + Math.abs(dc - c) < 2;
      });
      if (!tooClose) diamondSet.add(key);
    }
    for (const [r, c] of candidates) {
      if (diamondSet.size >= 8) break;
      diamondSet.add(`${r},${c}`);
    }
  }

  // Intersections I, II, III (L6–7 only): 6 non-overlapping 2×2 corners (2 per category)
  const intersections: EncoreIntersection[] = [];
  if (level.hasIntersections) {
    const categories: IntersectionCategory[] = ['I', 'I', 'II', 'II', 'III', 'III'];
    const pool = shuffle(
      Array.from({ length: (ENCORE_ROWS - 1) * (ENCORE_COLS - 1) }, (_, idx) => [
        Math.floor(idx / (ENCORE_COLS - 1)),
        idx % (ENCORE_COLS - 1),
      ] as [number, number]),
      rand,
    );
    let idxCat = 0;
    for (const [r, c] of pool) {
      if (idxCat >= categories.length) break;
      const overlaps = intersections.some(
        (existing) => Math.abs(existing.row - r) <= 1 && Math.abs(existing.col - c) <= 1,
      );
      if (!overlaps) {
        const cat = categories[idxCat++];
        intersections.push({
          id: `${cat}-${idxCat}`,
          row: r,
          col: c,
          category: cat,
        });
      }
    }
  }

  // Level 8 & 9: Treasures, Explosions, Bonus Jokers, Mystery Tiles
  const treasureMap = new Map<string, TreasureType>();
  const explosionSet = new Set<string>();
  const bonusJokerSet = new Set<string>();
  const mysterySet = new Set<string>();

  const pickRowInCol = (col: number, blocked: Set<string>): number => {
    const avail = shuffle(Array.from({ length: ENCORE_ROWS }, (_, r) => r), rand);
    return avail.find((r) => !blocked.has(`${r},${col}`)) ?? 0;
  };

  if (level.hasTreasures) {
    const used = new Set<string>(starSet);
    const goldFirst = rand() < 0.5;
    const goldCol = goldFirst ? 0 : ENCORE_COLS - 1;
    const magicCol = goldFirst ? ENCORE_COLS - 1 : 0;

    const place = (col: number, type: TreasureType) => {
      const r = pickRowInCol(col, used);
      const k = `${r},${col}`;
      treasureMap.set(k, type);
      used.add(k);
    };
    place(goldCol, 'gold');
    place(magicCol, 'magic');
    place(1, 'silver');
    place(ENCORE_COLS - 2, 'silver');
    place(ENCORE_START_COL - 1, 'bronze');
    place(ENCORE_START_COL, 'bronze');
    place(ENCORE_START_COL + 1, 'bronze');

    if (level.hasExplosions) {
      const eCands = shuffle(
        Array.from({ length: ENCORE_ROWS * ENCORE_COLS }, (_, idx) => [
          Math.floor(idx / ENCORE_COLS),
          idx % ENCORE_COLS,
        ] as [number, number]).filter(([r, c]) => c >= 2 && c <= ENCORE_COLS - 3 && !used.has(`${r},${c}`)),
        rand,
      );
      for (const [r, c] of eCands) {
        if (explosionSet.size >= 2) break;
        const k = `${r},${c}`;
        const colTaken = [...explosionSet].some((ek) => Number(ek.split(',')[1]) === c);
        if (!colTaken) {
          explosionSet.add(k);
          used.add(k);
        }
      }
    }

    if (level.hasBonusJokers) {
      const jCands = shuffle(
        Array.from({ length: ENCORE_ROWS * ENCORE_COLS }, (_, idx) => [
          Math.floor(idx / ENCORE_COLS),
          idx % ENCORE_COLS,
        ] as [number, number]).filter(([r, c]) => c >= 1 && c <= ENCORE_COLS - 2 && !used.has(`${r},${c}`)),
        rand,
      );
      for (const [r, c] of jCands) {
        if (bonusJokerSet.size >= 2) break;
        const k = `${r},${c}`;
        bonusJokerSet.add(k);
        used.add(k);
      }
    }

    if (level.hasMysteryTiles) {
      const mCands = shuffle(
        Array.from({ length: ENCORE_ROWS * ENCORE_COLS }, (_, idx) => [
          Math.floor(idx / ENCORE_COLS),
          idx % ENCORE_COLS,
        ] as [number, number]).filter(([r, c]) => c >= 1 && c <= ENCORE_COLS - 2 && !used.has(`${r},${c}`)),
        rand,
      );
      for (const [r, c] of mCands) {
        if (mysterySet.size >= 4) break;
        const k = `${r},${c}`;
        mysterySet.add(k);
        used.add(k);
      }
    }
  }

  const cells: EncoreBoardCell[][] = Array.from({ length: ENCORE_ROWS }, (_, r) =>
    Array.from({ length: ENCORE_COLS }, (__, c) => {
      const k = `${r},${c}`;
      return {
        row: r,
        col: c,
        color: grid[r][c] ?? 'green',
        hasStar: starSet.has(k),
        hasGoldenDie: goldenSet.has(k),
        hasDiamond: diamondSet.has(k),
        treasure: treasureMap.get(k) ?? null,
        hasExplosion: explosionSet.has(k),
        hasBonusJoker: bonusJokerSet.has(k),
        hasMystery: mysterySet.has(k),
      };
    }),
  );

  const board: EncoreBoardData = {
    layoutId: `random-l${levelId}-${seed}`,
    levelId,
    ruleset: level.ruleset,
    seed,
    randomized: true,
    cells,
    intersections,
  };

  // Safety net: always validate before returning
  const validation = validateBoard(board, level);
  if (!validation.valid) {
    return getPresetBoardForLevel(levelId);
  }
  return board;
}
