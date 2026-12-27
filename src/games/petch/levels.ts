import {
  DIR_DELTAS,
  GRID_COLS,
  GRID_ROWS,
  type Direction,
  type IceBlockEntity,
  type LevelDefinition,
} from './types';

const VALID_SYMBOLS = new Set(['.', '#', 'I', 'D', 'P', 'E', 'U', 'X']);

const BASE_LAYOUTS: Array<{ name: string; timeLimit: number; layout: string[] }> = [
  {
    name: 'Frozen Beginning',
    timeLimit: 120,
    layout: [
      '###############',
      '#P..I...I...E.#',
      '#.II..I..II...#',
      '#...D...D.....#',
      '#I...II...I...#',
      '#...I.....I...#',
      '#.II...D...II.#',
      '#...I.....I...#',
      '#I...II...I...#',
      '#E...........E#',
      '###############',
    ],
  },
  {
    name: 'Crystal Lanes',
    timeLimit: 115,
    layout: [
      '###############',
      '#E...I...I...E#',
      '#.I.I.I.I.I.I.#',
      '#..D..I.I..D..#',
      '#I...I.P.I...I#',
      '#..I...D...I..#',
      '#I...I...I...I#',
      '#.I.I.III.I.I.#',
      '#...I.....I...#',
      '#E.....I.....E#',
      '###############',
    ],
  },
  {
    name: 'Glacier Cross',
    timeLimit: 115,
    layout: [
      '###############',
      '#P..I..E..I..E#',
      '#..II..I..II..#',
      '#I..D..I..D..I#',
      '#...I..X..I...#',
      '#E.III...III.E#',
      '#...I..X..I...#',
      '#I..I..D..I..I#',
      '#..II..I..II..#',
      '#E.....I.....E#',
      '###############',
    ],
  },
  {
    name: 'Diamond Courtyard',
    timeLimit: 110,
    layout: [
      '###############',
      '#E..II...II..E#',
      '#.I...I.I...I.#',
      '#..I.D...D.I..#',
      '#...I..P..I...#',
      '#II...I.I...II#',
      '#...I..D..I...#',
      '#.I...III...I.#',
      '#..I..I.I..I..#',
      '#E..II...II..E#',
      '###############',
    ],
  },
  {
    name: 'Driftwood Pass',
    timeLimit: 110,
    layout: [
      '###############',
      '#P.I..I.I..I.E#',
      '#..I..I.I..I..#',
      '#I...D...D...I#',
      '#..II.X.X.II..#',
      '#E....I.I....E#',
      '#..II.I.I.II..#',
      '#I...I.D.I...I#',
      '#..I..I.I..I..#',
      '#E.I..I.I..I.E#',
      '###############',
    ],
  },
];

// Generate 20 deterministic handcrafted-style Classic levels by transforming/augmenting the 5 templates
export const CLASSIC_LEVELS: LevelDefinition[] = Array.from({ length: 20 }, (_, i) => {
  const base = BASE_LAYOUTS[i % BASE_LAYOUTS.length];
  const tier = Math.floor(i / BASE_LAYOUTS.length);
  const flipX = tier % 2 === 1;
  const flipY = tier >= 2;

  let rows = [...base.layout];
  if (flipX) {
    rows = rows.map((row) => row.split('').reverse().join(''));
  }
  if (flipY) {
    rows = [...rows].reverse();
  }

  // Add subtle extra ice blocks in higher tiers without blocking spawns
  if (tier > 0) {
    rows = rows.map((row, r) => {
      if (r <= 1 || r >= GRID_ROWS - 2) return row;
      return row
        .split('')
        .map((ch, c) => {
          if (ch === '.' && (r + c + tier) % 7 === 0) return 'I';
          return ch;
        })
        .join('');
    });
  }

  const names = [
    base.name,
    `${base.name} II`,
    `${base.name} III`,
    `${base.name} IV`,
  ];

  return {
    id: i + 1,
    name: names[tier] ?? `Ice Sector ${i + 1}`,
    width: GRID_COLS,
    height: GRID_ROWS,
    timeLimit: Math.max(75, base.timeLimit - tier * 8),
    layout: rows,
  };
});

export function validateLevelDefinition(level: LevelDefinition): { valid: boolean; error?: string } {
  if (level.height !== level.layout.length || level.height !== GRID_ROWS) {
    return { valid: false, error: `Expected ${GRID_ROWS} rows` };
  }
  let playerCount = 0;
  let enemyCount = 0;
  for (const row of level.layout) {
    if (row.length !== level.width || row.length !== GRID_COLS) {
      return { valid: false, error: `Expected ${GRID_COLS} cols per row` };
    }
    for (const ch of row) {
      if (!VALID_SYMBOLS.has(ch)) {
        return { valid: false, error: `Invalid symbol: ${ch}` };
      }
      if (ch === 'P') playerCount++;
      if (ch === 'E') enemyCount++;
    }
  }
  if (playerCount < 1) return { valid: false, error: 'Missing player spawn P' };
  if (enemyCount < 1) return { valid: false, error: 'Missing enemy spawn E' };
  return { valid: true };
}

export function generateEndlessLevel(levelNumber: number, seed = Date.now()): LevelDefinition {
  let s = (seed + levelNumber * 7919) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };

  const grid: string[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
    Array.from({ length: GRID_COLS }, (_, c) =>
      r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1 ? '#' : '.',
    ),
  );

  // Place player safely near center
  const px = 7;
  const py = 5;
  grid[py][px] = 'P';

  // Ensure open cross corridor around player
  const density = Math.min(0.38, 0.24 + levelNumber * 0.012);
  for (let r = 1; r < GRID_ROWS - 1; r++) {
    for (let c = 1; c < GRID_COLS - 1; c++) {
      if (Math.abs(r - py) + Math.abs(c - px) <= 1) continue;
      if (r === 1 || r === GRID_ROWS - 2) {
        if (c === 1 || c === GRID_COLS - 2) continue;
      }
      const v = rand();
      if (v < 0.035 && levelNumber >= 2) {
        grid[r][c] = 'X';
      } else if (v < density) {
        grid[r][c] = 'I';
      }
    }
  }

  // Place exactly 3 diamond blocks separated across the maze
  const diamondCandidates = [
    [2, 3],
    [2, 11],
    [8, 7],
    [3, 5],
    [7, 11],
    [6, 3],
  ];
  let placedDiamonds = 0;
  for (const [r, c] of diamondCandidates) {
    if (placedDiamonds >= 3) break;
    if (grid[r][c] !== 'P' && grid[r][c] !== 'X') {
      grid[r][c] = 'D';
      placedDiamonds++;
    }
  }

  // Corner enemy spawns (always open & away from player)
  const spawns: Array<[number, number]> = [
    [1, 1],
    [1, GRID_COLS - 2],
    [GRID_ROWS - 2, 1],
    [GRID_ROWS - 2, GRID_COLS - 2],
    [1, 7],
    [GRID_ROWS - 2, 7],
  ];
  for (const [r, c] of spawns) {
    if (grid[r][c] !== 'P') grid[r][c] = 'E';
  }

  return {
    id: levelNumber,
    name: `Glacier Drift #${levelNumber}`,
    width: GRID_COLS,
    height: GRID_ROWS,
    timeLimit: Math.max(70, 120 - Math.min(45, levelNumber * 3)),
    layout: grid.map((row) => row.join('')),
  };
}

export function getClassicLevel(levelNumber: number): LevelDefinition {
  const idx = (Math.max(1, Math.floor(levelNumber)) - 1) % CLASSIC_LEVELS.length;
  return CLASSIC_LEVELS[idx];
}

export function findDiamondAlignment(blocks: IceBlockEntity[]): {
  key: string;
  coords: Array<{ x: number; y: number }>;
} | null {
  const diamonds = blocks.filter((b) => b.kind === 'DIAMOND' && b.state === 'IDLE');
  if (diamonds.length < 3) return null;

  const byPos = new Map<string, IceBlockEntity>();
  for (const d of diamonds) {
    byPos.set(`${d.gridX},${d.gridY}`, d);
  }

  for (const d of diamonds) {
    // Horizontal 3-in-a-row
    if (byPos.has(`${d.gridX + 1},${d.gridY}`) && byPos.has(`${d.gridX + 2},${d.gridY}`)) {
      const coords = [
        { x: d.gridX, y: d.gridY },
        { x: d.gridX + 1, y: d.gridY },
        { x: d.gridX + 2, y: d.gridY },
      ];
      return {
        key: `H:${d.gridX},${d.gridY}`,
        coords,
      };
    }
    // Vertical 3-in-a-row
    if (byPos.has(`${d.gridX},${d.gridY + 1}`) && byPos.has(`${d.gridX},${d.gridY + 2}`)) {
      const coords = [
        { x: d.gridX, y: d.gridY },
        { x: d.gridX, y: d.gridY + 1 },
        { x: d.gridX, y: d.gridY + 2 },
      ];
      return {
        key: `V:${d.gridX},${d.gridY}`,
        coords,
      };
    }
  }
  return null;
}

export function getComboMultiplier(killsBySingleBlock: number): number {
  if (killsBySingleBlock >= 4) return 4;
  if (killsBySingleBlock === 3) return 3;
  if (killsBySingleBlock === 2) return 2;
  return 1;
}

export function getNextExtraLifeScore(currentThreshold: number): number {
  if (currentThreshold < 5000) return 5000;
  return currentThreshold + 10000;
}

/**
 * A* pathfinding on the 15x11 ice maze grid.
 * Returns the first step direction toward (goalX, goalY), or null if unreachable.
 */
export function findNextDirectionAStar(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  isBlocked: (x: number, y: number) => boolean,
  dangerCells?: Set<string>,
): Direction | null {
  if (startX === goalX && startY === goalY) return null;

  interface Node {
    x: number;
    y: number;
    g: number;
    f: number;
    firstDir: Direction | null;
  }

  const dirs: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  const heuristic = (x: number, y: number) => Math.abs(goalX - x) + Math.abs(goalY - y);

  const open: Node[] = [{ x: startX, y: startY, g: 0, f: heuristic(startX, startY), firstDir: null }];
  const bestG = new Map<string, number>();
  bestG.set(`${startX},${startY}`, 0);

  let steps = 0;
  while (open.length > 0 && steps < 220) {
    steps++;
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;

    if (cur.x === goalX && cur.y === goalY) {
      return cur.firstDir;
    }

    for (const dir of dirs) {
      const { dx, dy } = DIR_DELTAS[dir];
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 1 || nx >= GRID_COLS - 1 || ny < 1 || ny >= GRID_ROWS - 1) continue;
      if (isBlocked(nx, ny)) continue;

      const penalty = dangerCells?.has(`${nx},${ny}`) ? 4 : 0;
      const ng = cur.g + 1 + penalty;
      const key = `${nx},${ny}`;
      const prev = bestG.get(key);
      if (prev !== undefined && ng >= prev) continue;
      bestG.set(key, ng);
      open.push({
        x: nx,
        y: ny,
        g: ng,
        f: ng + heuristic(nx, ny),
        firstDir: cur.firstDir ?? dir,
      });
    }
  }

  return null;
}
