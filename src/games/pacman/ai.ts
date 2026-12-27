import {
  CardinalDirection,
  DIR_VECTOR,
  DIRECTION_PRIORITY,
  GHOST_META,
  GhostEntity,
  GhostId,
  OPPOSITE_DIR,
  PacmanEntity,
  ParsedMaze,
  TileCoord,
} from './types';
import { isPassableForGhost, posToTile } from './maze';

export interface ModeSchedulePhase {
  mode: 'SCATTER' | 'CHASE';
  duration: number; // seconds, Infinity for final chase
}

// Classic Pac-Man Scatter/Chase schedule
export const MODE_SCHEDULE: ModeSchedulePhase[] = [
  { mode: 'SCATTER', duration: 7 },
  { mode: 'CHASE', duration: 20 },
  { mode: 'SCATTER', duration: 7 },
  { mode: 'CHASE', duration: 20 },
  { mode: 'SCATTER', duration: 5 },
  { mode: 'CHASE', duration: 20 },
  { mode: 'SCATTER', duration: 5 },
  { mode: 'CHASE', duration: Infinity },
];

export function getModeForSchedule(phaseIndex: number): 'SCATTER' | 'CHASE' {
  const clamped = Math.min(Math.max(0, phaseIndex), MODE_SCHEDULE.length - 1);
  return MODE_SCHEDULE[clamped].mode;
}

export function squaredDistance(a: TileCoord, b: TileCoord): number {
  const dx = a.col - b.col;
  const dy = a.row - b.row;
  return dx * dx + dy * dy;
}

export function computeGhostTarget(
  ghostId: GhostId,
  ghostState: GhostEntity['state'],
  ghostTile: TileCoord,
  pacman: PacmanEntity,
  blinkyTile: TileCoord,
  maze: ParsedMaze
): TileCoord {
  if (ghostState === 'RETURNING_HOME' || ghostState === 'EATEN') {
    return maze.ghostExitTile;
  }

  if (ghostState === 'SCATTER') {
    return GHOST_META[ghostId].scatterTile;
  }

  const pacTile = posToTile(pacman.x, pacman.y);
  const pacDir = pacman.dir === 'NONE' ? 'LEFT' : pacman.dir;
  const vec = DIR_VECTOR[pacDir];

  switch (ghostId) {
    case 'blinky':
      // Direct chase: targets Pac-Man's current tile
      return pacTile;

    case 'pinky':
      // Ambush: 4 tiles ahead of Pac-Man
      return {
        col: pacTile.col + vec.dx * 4,
        row: pacTile.row + vec.dy * 4,
      };

    case 'inky': {
      // Unpredictable flanker: vector from Blinky to 2 tiles ahead of Pac-Man, doubled
      const ahead = {
        col: pacTile.col + vec.dx * 2,
        row: pacTile.row + vec.dy * 2,
      };
      return {
        col: ahead.col + (ahead.col - blinkyTile.col),
        row: ahead.row + (ahead.row - blinkyTile.row),
      };
    }

    case 'clyde': {
      // Shy/erratic: chase when farther than 8 tiles, otherwise retreat to scatter corner
      const distSq = squaredDistance(ghostTile, pacTile);
      if (distSq > 64) {
        return pacTile;
      }
      return GHOST_META.clyde.scatterTile;
    }
  }
}

export function chooseBestDirection(
  maze: ParsedMaze,
  currentTile: TileCoord,
  currentDir: CardinalDirection,
  targetTile: TileCoord,
  canUseGate: boolean,
  allowReverse = false
): CardinalDirection {
  const reverse = OPPOSITE_DIR[currentDir];
  const candidates: CardinalDirection[] = [];

  for (const dir of DIRECTION_PRIORITY) {
    if (!allowReverse && dir === reverse) continue;
    const vec = DIR_VECTOR[dir];
    const nextCol = currentTile.col + vec.dx;
    const nextRow = currentTile.row + vec.dy;
    if (isPassableForGhost(maze, nextCol, nextRow, canUseGate)) {
      candidates.push(dir);
    }
  }

  // Fallback: only allow reverse if trapped in a dead end
  if (candidates.length === 0) {
    const revVec = DIR_VECTOR[reverse];
    if (isPassableForGhost(maze, currentTile.col + revVec.dx, currentTile.row + revVec.dy, canUseGate)) {
      return reverse;
    }
    return currentDir;
  }

  // Pick direction minimizing squared Euclidean distance; DIRECTION_PRIORITY enforces Up -> Left -> Down -> Right tie-break
  let bestDir = candidates[0];
  let bestDist = Infinity;

  for (const dir of candidates) {
    const vec = DIR_VECTOR[dir];
    const nextTile: TileCoord = {
      col: currentTile.col + vec.dx,
      row: currentTile.row + vec.dy,
    };
    const dist = squaredDistance(nextTile, targetTile);
    if (dist < bestDist) {
      bestDist = dist;
      bestDir = dir;
    }
  }

  return bestDir;
}

export function chooseRandomValidDirection(
  maze: ParsedMaze,
  currentTile: TileCoord,
  currentDir: CardinalDirection,
  canUseGate: boolean,
  rng: () => number = Math.random
): CardinalDirection {
  const reverse = OPPOSITE_DIR[currentDir];
  const candidates: CardinalDirection[] = [];

  for (const dir of DIRECTION_PRIORITY) {
    if (dir === reverse) continue;
    const vec = DIR_VECTOR[dir];
    if (isPassableForGhost(maze, currentTile.col + vec.dx, currentTile.row + vec.dy, canUseGate)) {
      candidates.push(dir);
    }
  }

  if (candidates.length === 0) {
    return reverse;
  }

  const idx = Math.floor(rng() * candidates.length) % candidates.length;
  return candidates[idx];
}

export function getGhostComboPoints(eatenCountInChain: number): number {
  const table = [200, 400, 800, 1600];
  const index = Math.min(Math.max(0, eatenCountInChain), table.length - 1);
  return table[index];
}

export function getReleaseDelayForLevel(ghostId: GhostId, level: number): number {
  const base = GHOST_META[ghostId].releaseDelay;
  if (base === 0) return 0;
  // Ghosts leave faster on higher levels
  const scale = Math.max(0.25, 1 - (level - 1) * 0.16);
  return Number((base * scale).toFixed(2));
}
