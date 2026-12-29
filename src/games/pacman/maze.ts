import {
  COLS,
  GhostId,
  MovingWallSlot,
  ParsedMaze,
  ROWS,
  TeleporterPair,
  TILE_SIZE,
  TileCoord,
  TileKind,
} from './types';

export interface RawMazeDefinition {
  id: string;
  name: string;
  wallColor: string;
  wallGlow: string;
  floorTint?: string;
  layout: string[];
  centerOnSingleTile?: boolean;
  iceTiles?: Array<{ col: number; row: number }>;
  iceRows?: number[]; // Mark all non-wall corridor tiles in these rows as ice
  teleporters?: TeleporterPair[];
  movingWalls?: MovingWallSlot[];
}

// Classic 28x31 Pac-Man maze
// Legend: # wall, ' ' empty, . pellet, o power pellet, - gate, P Pac-Man spawn, G ghost spawn, F fruit spawn, T tunnel
export const CLASSIC_MAZE: RawMazeDefinition = {
  id: 'classic',
  name: 'Classic Arcade',
  wallColor: '#2563EB',
  wallGlow: '#60A5FA',
  floorTint: '#050811',
  layout: [
    '############################', // 0
    '#............##............#', // 1
    '#.####.#####.##.#####.####.#', // 2
    '#o####.#####.##.#####.####o#', // 3
    '#.####.#####.##.#####.####.#', // 4
    '#..........................#', // 5
    '#.####.##.########.##.####.#', // 6
    '#.####.##.########.##.####.#', // 7
    '#......##....##....##......#', // 8
    '######.##### ## #####.######', // 9
    '######.##### ## #####.######', // 10
    '######.##          ##.######', // 11
    '######.## ###--### ##.######', // 12
    '######.## #      # ##.######', // 13
    'T     .   # GGGG #   .     T', // 14
    '######.## #      # ##.######', // 15
    '######.## ######## ##.######', // 16
    '######.##    F     ##.######', // 17
    '######.## ######## ##.######', // 18
    '######.## ######## ##.######', // 19
    '#............##............#', // 20
    '#.####.#####.##.#####.####.#', // 21
    '#.####.#####.##.#####.####.#', // 22
    '#o..##.......P .......##..o#', // 23
    '###.##.##.########.##.##.###', // 24
    '###.##.##.########.##.##.###', // 25
    '#......##....##....##......#', // 26
    '#.##########.##.##########.#', // 27
    '#.##########.##.##########.#', // 28
    '#..........................#', // 29
    '############################', // 30
  ],
};

// Alternate layout retained for Classic mode milestone levels & legacy tests
export const CITADEL_MAZE: RawMazeDefinition = {
  id: 'citadel',
  name: 'Emerald Citadel',
  wallColor: '#10B981',
  wallGlow: '#6EE7B7',
  floorTint: '#04110D',
  layout: [
    '############################', // 0
    '#o..........####..........o#', // 1
    '#.##.#.##.########.##.#.##.#', // 2
    '#.##.#.##.########.##.#.##.#', // 3
    '#.........########.........#', // 4
    '#.##.#.##.##.##.##.##.#.##.#', // 5
    '#.#..#.##.##.##.##.##.#..#.#', // 6
    '#.##.#.##.##.##.##.##.#.##.#', // 7
    '#..........................#', // 8
    '#.##.#.##.##.##.##.##.#.##.#', // 9
    '#.##.#.##.##.##.##.##.#.##.#', // 10
    '#.##.#.##          ##.#.##.#', // 11
    '####.#### ###--### ####.####', // 12
    '####.#### #      # ####.####', // 13
    'T     ... # GGGG # ...     T', // 14
    '####.#### #      # ####.####', // 15
    '####.#### ######## ####.####', // 16
    '####.##.#    F     #.##.####', // 17
    '####.##..##.####.##..##.####', // 18
    '####.##.###.####.###.##.####', // 19
    '#####........##........#####', // 20
    '#######.###.####.###.#######', // 21
    '#######.###.####.###.#######', // 22
    '####.........P .........####', // 23
    '####.##.###.####.###.##.####', // 24
    '####.##.###.####.###.##.####', // 25
    '#.......###..##..###.......#', // 26
    '#.##.##.###.####.###.##.##.#', // 27
    '#.##.##.###.####.###.##.##.#', // 28
    '#o........................o#', // 29
    '############################', // 30
  ],
};

export const MAZE_DEFINITIONS: RawMazeDefinition[] = [CLASSIC_MAZE, CITADEL_MAZE];

export function getMazeDefinitionForLevel(level: number): RawMazeDefinition {
  if (level >= 3 && level % 3 === 0) {
    return CITADEL_MAZE;
  }
  return CLASSIC_MAZE;
}

export function tileCenter(col: number, row: number): { x: number; y: number } {
  return {
    x: (col + 0.5) * TILE_SIZE,
    y: (row + 0.5) * TILE_SIZE,
  };
}

export function posToTile(x: number, y: number): TileCoord {
  return {
    col: Math.floor(x / TILE_SIZE),
    row: Math.floor(y / TILE_SIZE),
  };
}

export function parseMaze(def: RawMazeDefinition): ParsedMaze {
  const rows = def.layout.length;
  const cols = def.layout[0]?.length ?? 0;
  const tiles: TileKind[][] = [];
  let totalPellets = 0;
  let totalPowerPellets = 0;

  let pacmanSpawnTile: TileCoord = { col: 13, row: 23 };
  let fruitSpawnTile: TileCoord = { col: 13, row: 17 };
  const gateCols: number[] = [];
  let ghostGateRow = 12;
  const ghostTiles: TileCoord[] = [];
  const tunnelRows = new Map<number, number[]>();

  for (let r = 0; r < rows; r++) {
    const line = def.layout[r];
    const rowArr: TileKind[] = [];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      switch (ch) {
        case '#':
          rowArr.push('wall');
          break;
        case '.':
          rowArr.push('pellet');
          totalPellets++;
          break;
        case 'o':
          rowArr.push('power');
          totalPowerPellets++;
          break;
        case '-':
          rowArr.push('gate');
          ghostGateRow = r;
          gateCols.push(c);
          break;
        case 'P':
          rowArr.push('empty');
          pacmanSpawnTile = { col: c, row: r };
          break;
        case 'G':
          rowArr.push('empty');
          ghostTiles.push({ col: c, row: r });
          break;
        case 'F':
          rowArr.push('empty');
          fruitSpawnTile = { col: c, row: r };
          break;
        case 'T':
          rowArr.push('tunnel');
          {
            const existing = tunnelRows.get(r) ?? [];
            existing.push(c);
            tunnelRows.set(r, existing);
          }
          break;
        default:
          rowArr.push('empty');
          break;
      }
    }
    tiles.push(rowArr);
  }

  const gateCenterCol =
    gateCols.length > 0
      ? gateCols.reduce((a, b) => a + b, 0) / gateCols.length
      : 13.5;

  const ghostExitTile: TileCoord = {
    col: Math.floor(gateCenterCol),
    row: Math.max(0, ghostGateRow - 1),
  };

  const ghostHomeCenter = {
    x: (gateCenterCol + 0.5) * TILE_SIZE,
    y: (ghostGateRow + 2) * TILE_SIZE,
  };

  const sortedGhosts = [...ghostTiles].sort((a, b) => a.col - b.col);
  const houseY =
    sortedGhosts.length > 0
      ? (sortedGhosts[0].row + 0.5) * TILE_SIZE
      : (ghostGateRow + 2.5) * TILE_SIZE;

  const ghostSpawns: Record<GhostId, { x: number; y: number }> = {
    blinky: {
      x: (gateCenterCol + 0.5) * TILE_SIZE,
      y: (ghostGateRow - 1 + 0.5) * TILE_SIZE,
    },
    pinky: {
      x: (gateCenterCol + 0.5) * TILE_SIZE,
      y: houseY,
    },
    inky: {
      x: sortedGhosts[0] ? (sortedGhosts[0].col + 0.5) * TILE_SIZE : (gateCenterCol - 1.5) * TILE_SIZE,
      y: houseY,
    },
    clyde: {
      x: sortedGhosts[sortedGhosts.length - 1]
        ? (sortedGhosts[sortedGhosts.length - 1].col + 0.5) * TILE_SIZE
        : (gateCenterCol + 2.5) * TILE_SIZE,
      y: houseY,
    },
  };

  const tunnels: Array<{ row: number; leftCol: number; rightCol: number }> = [];
  tunnelRows.forEach((colsArr, row) => {
    if (colsArr.length >= 2) {
      tunnels.push({
        row,
        leftCol: Math.min(...colsArr),
        rightCol: Math.max(...colsArr),
      });
    }
  });

  // Compute safe edge/outer corridor spawn candidates for Wandering Fruit
  const edgeSpawns: TileCoord[] = [];
  const candidateRows = [1, 2, rows - 2, rows - 3];
  for (const r of candidateRows) {
    if (r < 0 || r >= rows) continue;
    for (const c of [1, 2, 5, cols - 6, cols - 3, cols - 2]) {
      if (c >= 0 && c < cols && tiles[r][c] !== 'wall' && tiles[r][c] !== 'gate') {
        edgeSpawns.push({ col: c, row: r });
      }
    }
  }
  for (const t of tunnels) {
    if (t.leftCol + 1 < cols && tiles[t.row][t.leftCol + 1] !== 'wall') {
      edgeSpawns.push({ col: t.leftCol + 1, row: t.row });
    }
    if (t.rightCol - 1 >= 0 && tiles[t.row][t.rightCol - 1] !== 'wall') {
      edgeSpawns.push({ col: t.rightCol - 1, row: t.row });
    }
  }

  // Exact single-tile centering for custom Adventure maps; classic centerline offset otherwise
  const pacmanSpawn = def.centerOnSingleTile
    ? tileCenter(pacmanSpawnTile.col, pacmanSpawnTile.row)
    : {
        x: (pacmanSpawnTile.col + 1) * TILE_SIZE,
        y: (pacmanSpawnTile.row + 0.5) * TILE_SIZE,
      };
  const fruitSpawn = def.centerOnSingleTile
    ? tileCenter(fruitSpawnTile.col, fruitSpawnTile.row)
    : {
        x: (fruitSpawnTile.col + 1) * TILE_SIZE,
        y: (fruitSpawnTile.row + 0.5) * TILE_SIZE,
      };

  const teleporters: TeleporterPair[] = (def.teleporters ?? []).filter(
    (tp) =>
      tp.a.row >= 0 &&
      tp.a.row < rows &&
      tp.a.col >= 0 &&
      tp.a.col < cols &&
      tp.b.row >= 0 &&
      tp.b.row < rows &&
      tp.b.col >= 0 &&
      tp.b.col < cols &&
      tiles[tp.a.row][tp.a.col] !== 'wall' &&
      tiles[tp.b.row][tp.b.col] !== 'wall',
  );

  // Moving walls only occupy non-pellet, non-spawn, non-gate walkable tiles
  const movingWalls: MovingWallSlot[] = (def.movingWalls ?? []).filter((mw) => {
    if (mw.row < 1 || mw.row >= rows - 1 || mw.col < 1 || mw.col >= cols - 1) return false;
    const t = tiles[mw.row][mw.col];
    if (t === 'wall' || t === 'gate' || t === 'tunnel') return false;
    // Never block Pac-Man or fruit spawn directly
    if (mw.col === pacmanSpawnTile.col && mw.row === pacmanSpawnTile.row) return false;
    if (mw.col === fruitSpawnTile.col && mw.row === fruitSpawnTile.row) return false;
    return true;
  });

  // Track visual ice tile coordinates inside ParsedMaze via Set-free lookup on `tiles`?
  // Note: we keep pellet/power on tiles so ice is queried separately via helper or non-destructive overlay.
  const parsed: ParsedMaze = {
    id: def.id,
    name: def.name,
    cols,
    rows,
    tiles,
    wallColor: def.wallColor,
    wallGlow: def.wallGlow,
    floorTint: def.floorTint ?? '#050811',
    pacmanSpawn,
    ghostHomeCenter,
    ghostExitTile,
    ghostGateRow,
    ghostSpawns,
    fruitSpawn,
    edgeSpawns: edgeSpawns.length > 0 ? edgeSpawns : [fruitSpawnTile],
    tunnels,
    teleporters,
    movingWalls,
    movingWallsClosed: false,
    totalPellets,
    totalPowerPellets,
  };

  // Register ice overlays in a WeakMap keyed by ParsedMaze instance so pellets still sit on top cleanly
  const iceSet = new Set<string>();
  if (def.iceRows) {
    for (const r of def.iceRows) {
      if (r < 0 || r >= rows) continue;
      for (let c = 0; c < cols; c++) {
        const t = tiles[r][c];
        if (t !== 'wall' && t !== 'gate' && t !== 'tunnel') {
          iceSet.add(`${c},${r}`);
        }
      }
    }
  }
  if (def.iceTiles) {
    for (const pos of def.iceTiles) {
      if (pos.row >= 0 && pos.row < rows && pos.col >= 0 && pos.col < cols) {
        if (tiles[pos.row][pos.col] !== 'wall') {
          iceSet.add(`${pos.col},${pos.row}`);
        }
      }
    }
  }
  if (iceSet.size > 0) {
    iceOverlayMap.set(parsed, iceSet);
  }

  return parsed;
}

const iceOverlayMap = new WeakMap<ParsedMaze, Set<string>>();

export function isIceTile(maze: ParsedMaze, col: number, row: number): boolean {
  const set = iceOverlayMap.get(maze);
  if (!set) return false;
  return set.has(`${col},${row}`);
}

export function getIceTiles(maze: ParsedMaze): TileCoord[] {
  const set = iceOverlayMap.get(maze);
  if (!set) return [];
  const out: TileCoord[] = [];
  set.forEach((key) => {
    const [c, r] = key.split(',').map(Number);
    out.push({ col: c, row: r });
  });
  return out;
}

export function isActiveMovingWall(maze: ParsedMaze, col: number, row: number): boolean {
  if (maze.movingWalls.length === 0) return false;
  for (const mw of maze.movingWalls) {
    if (mw.col === col && mw.row === row) {
      const closed = mw.group === 0 ? maze.movingWallsClosed : !maze.movingWallsClosed;
      return closed;
    }
  }
  return false;
}

export function getTeleporterDestination(maze: ParsedMaze, col: number, row: number): { dest: TileCoord; color: string } | null {
  for (const tp of maze.teleporters) {
    if (tp.a.col === col && tp.a.row === row) return { dest: tp.b, color: tp.color };
    if (tp.b.col === col && tp.b.row === row) return { dest: tp.a, color: tp.color };
  }
  return null;
}

export interface MazeValidationResult {
  valid: boolean;
  errors: string[];
  pelletCount: number;
  powerPelletCount: number;
  reachablePellets: number;
}

export function validateMaze(def: RawMazeDefinition): MazeValidationResult {
  const errors: string[] = [];

  if (def.layout.length !== ROWS) {
    errors.push(`Expected ${ROWS} rows, got ${def.layout.length}`);
  }

  let pacmanCount = 0;
  let ghostCount = 0;
  let gateCount = 0;
  let fruitCount = 0;
  let start: TileCoord | null = null;
  const pelletCoords: TileCoord[] = [];
  const tunnelRows = new Map<number, number[]>();

  for (let r = 0; r < def.layout.length; r++) {
    const row = def.layout[r];
    if (row.length !== COLS) {
      errors.push(`Row ${r} has length ${row.length}, expected ${COLS}`);
    }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === 'P') {
        pacmanCount++;
        start = { col: c, row: r };
      } else if (ch === 'G') {
        ghostCount++;
      } else if (ch === '-') {
        gateCount++;
      } else if (ch === 'F') {
        fruitCount++;
      } else if (ch === '.' || ch === 'o') {
        pelletCoords.push({ col: c, row: r });
      } else if (ch === 'T') {
        const list = tunnelRows.get(r) ?? [];
        list.push(c);
        tunnelRows.set(r, list);
      } else if (ch !== '#' && ch !== ' ') {
        errors.push(`Unknown tile '${ch}' at (${c}, ${r})`);
      }
    }
  }

  if (pacmanCount !== 1) errors.push(`Expected exactly 1 Pac-Man spawn (P), found ${pacmanCount}`);
  if (ghostCount < 1) errors.push(`Expected at least 1 ghost spawn (G), found ${ghostCount}`);
  if (gateCount < 1) errors.push(`Expected ghost house gate (-), found ${gateCount}`);
  if (fruitCount !== 1) errors.push(`Expected 1 fruit spawn (F), found ${fruitCount}`);
  if (pelletCoords.length === 0) errors.push('Maze has zero collectible pellets');

  tunnelRows.forEach((colsArr, row) => {
    if (colsArr.length !== 2) {
      errors.push(`Tunnel on row ${row} must have exactly 2 endpoints, found ${colsArr.length}`);
    }
  });

  let reachablePellets = 0;
  if (start && def.layout.length === ROWS) {
    const visited = new Set<string>();
    const queue: TileCoord[] = [start];
    visited.add(`${start.col},${start.row}`);
    const dirs = [
      { dc: 0, dr: -1 },
      { dc: 0, dr: 1 },
      { dc: -1, dr: 0 },
      { dc: 1, dr: 0 },
    ];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const { dc, dr } of dirs) {
        let nc = cur.col + dc;
        const nr = cur.row + dr;
        if (nr < 0 || nr >= ROWS) continue;
        // Tunnel wrap check
        if (nc < 0 || nc >= COLS) {
          const rowTunnels = tunnelRows.get(nr);
          if (rowTunnels && rowTunnels.length === 2) {
            nc = nc < 0 ? rowTunnels[1] : rowTunnels[0];
          } else {
            continue;
          }
        }
        const ch = def.layout[nr][nc];
        if (ch === '#' || ch === '-') continue;
        const key = `${nc},${nr}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ col: nc, row: nr });
        }
      }
    }

    for (const p of pelletCoords) {
      if (visited.has(`${p.col},${p.row}`)) {
        reachablePellets++;
      } else {
        errors.push(`Unreachable pellet at (${p.col}, ${p.row})`);
      }
    }
  }

  // Enforce strictly 1-tile-wide corridors outside the ghost house interior (no double pellet rows / wide open spaces)
  const gateCols: number[] = [];
  let ghostGateRow = -1;
  const ghostRows: number[] = [];
  for (let r = 0; r < def.layout.length; r++) {
    for (let c = 0; c < def.layout[r].length; c++) {
      if (def.layout[r][c] === '-') {
        ghostGateRow = r;
        gateCols.push(c);
      } else if (def.layout[r][c] === 'G') {
        ghostRows.push(r);
      }
    }
  }
  const houseMinCol = gateCols.length > 0 ? Math.min(...gateCols) - 3 : 10;
  const houseMaxCol = gateCols.length > 0 ? Math.max(...gateCols) + 2 : 16;
  const houseMinRow = ghostGateRow >= 0 ? ghostGateRow : 12;
  const houseMaxRow = ghostRows.length > 0 ? Math.max(...ghostRows) + 1 : houseMinRow + 3;

  if (def.layout.length === ROWS) {
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const a = def.layout[r][c];
        const b = def.layout[r][c + 1];
        const d = def.layout[r + 1][c];
        const e = def.layout[r + 1][c + 1];
        const allPellet =
          (a === '.' || a === 'o') &&
          (b === '.' || b === 'o') &&
          (d === '.' || d === 'o') &&
          (e === '.' || e === 'o');
        if (allPellet) {
          errors.push(`Parallel pellet block (2x2) at (${c}, ${r})`);
          continue;
        }
        const allWalkable =
          a !== '#' && a !== '-' &&
          b !== '#' && b !== '-' &&
          d !== '#' && d !== '-' &&
          e !== '#' && e !== '-';
        const insideGhostHouse =
          c >= houseMinCol && c <= houseMaxCol && r >= houseMinRow && r <= houseMaxRow;
        if (allWalkable && !insideGhostHouse) {
          errors.push(`Wide corridor (2x2) outside ghost house at (${c}, ${r})`);
        }
      }
    }
  }

  let pelletCount = 0;
  let powerPelletCount = 0;
  for (const row of def.layout) {
    for (const ch of row) {
      if (ch === '.') pelletCount++;
      if (ch === 'o') powerPelletCount++;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    pelletCount,
    powerPelletCount,
    reachablePellets,
  };
}

export function isWallTile(maze: ParsedMaze, col: number, row: number): boolean {
  if (row < 0 || row >= maze.rows) return true;
  if (col < 0 || col >= maze.cols) {
    return !maze.tunnels.some((t) => t.row === row);
  }
  return maze.tiles[row][col] === 'wall';
}

export function isPassableForPacman(maze: ParsedMaze, col: number, row: number): boolean {
  if (row < 0 || row >= maze.rows) return false;
  if (col < 0 || col >= maze.cols) {
    return maze.tunnels.some((t) => t.row === row);
  }
  const tile = maze.tiles[row][col];
  if (tile === 'wall' || tile === 'gate') return false;
  if (isActiveMovingWall(maze, col, row)) return false;
  return true;
}

export function isPassableForFruit(maze: ParsedMaze, col: number, row: number): boolean {
  if (row < 0 || row >= maze.rows) return false;
  if (col < 0 || col >= maze.cols) {
    return maze.tunnels.some((t) => t.row === row);
  }
  const tile = maze.tiles[row][col];
  if (tile === 'wall' || tile === 'gate') return false;
  if (isActiveMovingWall(maze, col, row)) return false;
  return true;
}

export function isPassableForGhost(
  maze: ParsedMaze,
  col: number,
  row: number,
  canUseGate: boolean,
): boolean {
  if (row < 0 || row >= maze.rows) return false;
  if (col < 0 || col >= maze.cols) {
    return maze.tunnels.some((t) => t.row === row);
  }
  const tile = maze.tiles[row][col];
  if (tile === 'wall') return false;
  if (tile === 'gate' && !canUseGate) return false;
  if (!canUseGate && isActiveMovingWall(maze, col, row)) return false;
  return true;
}

export function isTunnelTile(maze: ParsedMaze, col: number, row: number): boolean {
  if (row < 0 || row >= maze.rows) return false;
  const tunnel = maze.tunnels.find((t) => t.row === row);
  if (!tunnel) return false;
  return col <= tunnel.leftCol + 4 || col >= tunnel.rightCol - 4;
}

export function getWrappedNeighbor(maze: ParsedMaze, col: number, row: number): TileCoord | null {
  if (row < 0 || row >= maze.rows) return null;
  if (col < 0) {
    const t = maze.tunnels.find((tn) => tn.row === row);
    return t ? { col: t.rightCol, row } : null;
  }
  if (col >= maze.cols) {
    const t = maze.tunnels.find((tn) => tn.row === row);
    return t ? { col: t.leftCol, row } : null;
  }
  return { col, row };
}
