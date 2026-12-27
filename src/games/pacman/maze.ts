import {
  COLS,
  GhostId,
  ParsedMaze,
  ROWS,
  TILE_SIZE,
  TileCoord,
  TileKind,
} from './types';

export interface RawMazeDefinition {
  id: string;
  name: string;
  wallColor: string;
  wallGlow: string;
  layout: string[];
}

// Classic 28x31 Pac-Man maze
// Legend: # wall, ' ' empty, . pellet, o power pellet, - gate, P Pac-Man spawn, G ghost spawn, F fruit spawn, T tunnel
export const CLASSIC_MAZE: RawMazeDefinition = {
  id: 'classic',
  name: 'Classic Arcade',
  wallColor: '#2563EB',
  wallGlow: '#60A5FA',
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

// Alternate layout introduced on milestone levels (e.g. level 3, 6, 9...)
export const CITADEL_MAZE: RawMazeDefinition = {
  id: 'citadel',
  name: 'Emerald Citadel',
  wallColor: '#10B981',
  wallGlow: '#6EE7B7',
  layout: [
    '############################', // 0
    '#o..........####..........o#', // 1
    '#.####.####.####.####.####.#', // 2
    '#.#  #.#  #......#  #.#  #.#', // 3
    '#.####.####.####.####.####.#', // 4
    '#..........................#', // 5
    '#.####.##.########.##.####.#', // 6
    '#......##....##....##......#', // 7
    '######.##### ## #####.######', // 8
    '######.##### ## #####.######', // 9
    '######.##          ##.######', // 10
    '######.##          ##.######', // 11
    '######.## ###--### ##.######', // 12
    '######.## #      # ##.######', // 13
    'T     .   # GGGG #   .     T', // 14
    '######.## #      # ##.######', // 15
    '######.## ######## ##.######', // 16
    '######.##    F     ##.######', // 17
    '######.## ######## ##.######', // 18
    '#..........##..##..........#', // 19
    '#.###.####.##..##.####.###.#', // 20
    '#.###.####.##..##.####.###.#', // 21
    '#...#........P ........#...#', // 22
    '###.#.##.##########.##.#.###', // 23
    '###.#.##.##########.##.#.###', // 24
    '#o....##.....##.....##....o#', // 25
    '#.######.###.##.###.######.#', // 26
    '#.######.###.##.###.######.#', // 27
    '#..........................#', // 28
    '#..........................#', // 29
    '############################', // 30
  ],
};

// Keep inner voids in citadel maze sealed so players can't enter closed rooms — actually let's make row 3 solid walls!
CITADEL_MAZE.layout[3] = '#.####.####......####.####.#';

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
  let gateCols: number[] = [];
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
    y: (ghostGateRow + 2.5) * TILE_SIZE,
  };

  // Blinky begins centered just above the ghost house gate; others inside the house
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

  // Align Pac-Man & fruit nicely on corridor centerline between center columns 13 and 14
  const pacmanSpawn = {
    x: (pacmanSpawnTile.col + 1) * TILE_SIZE,
    y: (pacmanSpawnTile.row + 0.5) * TILE_SIZE,
  };
  const fruitSpawn = {
    x: (fruitSpawnTile.col + 1) * TILE_SIZE,
    y: (fruitSpawnTile.row + 0.5) * TILE_SIZE,
  };

  return {
    id: def.id,
    name: def.name,
    cols,
    rows,
    tiles,
    wallColor: def.wallColor,
    wallGlow: def.wallGlow,
    pacmanSpawn,
    ghostHomeCenter,
    ghostExitTile,
    ghostGateRow,
    ghostSpawns,
    fruitSpawn,
    tunnels,
    totalPellets,
    totalPowerPellets,
  };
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
  let pelletCoords: TileCoord[] = [];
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
    // Allow horizontal travel through tunnel rows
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
  return tile !== 'wall' && tile !== 'gate';
}

export function isPassableForGhost(
  maze: ParsedMaze,
  col: number,
  row: number,
  canUseGate: boolean
): boolean {
  if (row < 0 || row >= maze.rows) return false;
  if (col < 0 || col >= maze.cols) {
    return maze.tunnels.some((t) => t.row === row);
  }
  const tile = maze.tiles[row][col];
  if (tile === 'wall') return false;
  if (tile === 'gate' && !canUseGate) return false;
  return true;
}

export function isTunnelTile(maze: ParsedMaze, col: number, row: number): boolean {
  if (row < 0 || row >= maze.rows) return false;
  const tunnel = maze.tunnels.find((t) => t.row === row);
  if (!tunnel) return false;
  return col <= tunnel.leftCol + 4 || col >= tunnel.rightCol - 4;
}
