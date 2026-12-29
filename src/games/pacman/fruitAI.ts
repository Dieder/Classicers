import {
  getWrappedNeighbor,
  isPassableForFruit,
  isPassableForPacman,
  posToTile,
  tileCenter,
} from './maze';
import {
  CardinalDirection,
  DIR_VECTOR,
  Direction,
  FRUIT_COMBO_MULTIPLIERS,
  FRUIT_COMBO_WINDOW_SECONDS,
  FruitEntity,
  HintOverlayState,
  OPPOSITE_DIR,
  ParsedMaze,
  TILE_SIZE,
  TileCoord,
} from './types';

const FLEE_DISTANCE = 4;
const SAFE_DISTANCE = 6;
const CENTER_TOLERANCE = 1.6;
const CARDINALS: CardinalDirection[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];

function tileKey(pos: TileCoord): string {
  return `${pos.col},${pos.row}`;
}

export function getFruitValidDirections(maze: ParsedMaze, pos: TileCoord): CardinalDirection[] {
  const dirs: CardinalDirection[] = [];
  for (const dir of CARDINALS) {
    const v = DIR_VECTOR[dir];
    const wrapped = getWrappedNeighbor(maze, pos.col + v.dx, pos.row + v.dy);
    if (!wrapped) continue;
    if (isPassableForFruit(maze, wrapped.col, wrapped.row)) {
      dirs.push(dir);
    }
  }
  return dirs;
}

/**
 * Computes shortest-path distances (BFS) from a single origin across the maze,
 * supporting paired horizontal tunnels. Cached per origin tile & wall version.
 */
export class MazeDistanceCache {
  private lastOriginKey = '';
  private lastWallVersion = -1;
  private distances = new Map<string, number>();

  public invalidate(): void {
    this.lastOriginKey = '';
    this.distances.clear();
  }

  public getDistancesFrom(
    maze: ParsedMaze,
    origin: TileCoord,
    wallVersion = 0,
  ): Map<string, number> {
    const key = tileKey(origin);
    if (key === this.lastOriginKey && wallVersion === this.lastWallVersion) {
      return this.distances;
    }

    const dist = new Map<string, number>();
    if (
      origin.row < 0 ||
      origin.row >= maze.rows ||
      origin.col < 0 ||
      origin.col >= maze.cols ||
      !isPassableForFruit(maze, origin.col, origin.row)
    ) {
      this.lastOriginKey = key;
      this.lastWallVersion = wallVersion;
      this.distances = dist;
      return dist;
    }

    dist.set(key, 0);
    const queue: TileCoord[] = [origin];
    let head = 0;

    while (head < queue.length) {
      const cur = queue[head++];
      const curDist = dist.get(tileKey(cur)) ?? 0;

      for (const dir of CARDINALS) {
        const v = DIR_VECTOR[dir];
        const next = getWrappedNeighbor(maze, cur.col + v.dx, cur.row + v.dy);
        if (!next) continue;
        if (!isPassableForFruit(maze, next.col, next.row)) continue;
        const nKey = tileKey(next);
        if (dist.has(nKey)) continue;
        dist.set(nKey, curDist + 1);
        queue.push(next);
      }
    }

    this.lastOriginKey = key;
    this.lastWallVersion = wallVersion;
    this.distances = dist;
    return dist;
  }

  public getPathDistance(
    maze: ParsedMaze,
    origin: TileCoord,
    target: TileCoord,
    wallVersion = 0,
  ): number {
    const map = this.getDistancesFrom(maze, origin, wallVersion);
    return map.get(tileKey(target)) ?? Number.POSITIVE_INFINITY;
  }
}

export class WanderingFruitAI {
  private readonly cache = new MazeDistanceCache();
  private readonly rng: () => number;
  private readonly lastDecisionTile = new WeakMap<FruitEntity, string>();

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public invalidateCache(): void {
    this.cache.invalidate();
  }

  public update(
    fruit: FruitEntity,
    maze: ParsedMaze,
    pacmanPos: TileCoord,
    deltaTime: number,
    wallVersion = 0,
  ): void {
    if (!fruit.active || fruit.state === 'COLLECTED' || fruit.state === 'EXPIRED') return;
    if (deltaTime <= 0) return;

    // Brief spawn-in phase before moving (keeps static fruit pinned cleanly)
    if (fruit.state === 'SPAWNING') {
      fruit.spawnTimer -= deltaTime;
      if (fruit.spawnTimer <= 0) {
        fruit.spawnTimer = 0;
        fruit.state = 'WANDERING';
      }
      return;
    }

    // Lifetime countdown (Fruit King only counts down once shield drops in catch phase)
    if (!fruit.shielded) {
      fruit.timer -= deltaTime;
      if (fruit.timer <= 0) {
        fruit.timer = 0;
        fruit.state = 'EXPIRED';
        fruit.active = false;
        return;
      }
    }

    if (fruit.behavior === 'STATIC') {
      fruit.state = 'WANDERING';
      return;
    }

    this.updateState(fruit, maze, pacmanPos, wallVersion);
    this.moveFruit(fruit, maze, pacmanPos, deltaTime, wallVersion);
  }

  private updateState(
    fruit: FruitEntity,
    maze: ParsedMaze,
    pacmanPos: TileCoord,
    wallVersion: number,
  ): void {
    if (fruit.behavior === 'WANDERING') {
      // Gentle random wanderers flee only when very close if fleeing speed is higher
      const dist = this.cache.getPathDistance(maze, pacmanPos, fruit.gridPos, wallVersion);
      if (dist <= 3 && fruit.fleeSpeed > fruit.normalSpeed) {
        fruit.state = 'FLEEING';
      } else if (dist >= SAFE_DISTANCE) {
        fruit.state = 'WANDERING';
      }
      return;
    }

    // FLEEING / SMART_ESCAPE hysteresis: flee <= 4 tiles, calm >= 6 tiles
    const dist = this.cache.getPathDistance(maze, pacmanPos, fruit.gridPos, wallVersion);
    if (dist <= FLEE_DISTANCE) {
      fruit.state = 'FLEEING';
    } else if (dist >= SAFE_DISTANCE) {
      fruit.state = 'WANDERING';
    }
  }

  private moveFruit(
    fruit: FruitEntity,
    maze: ParsedMaze,
    pacmanPos: TileCoord,
    deltaTime: number,
    wallVersion: number,
  ): void {
    const speed =
      fruit.state === 'FLEEING'
        ? fruit.fleeSpeed
        : fruit.normalSpeed;

    let movementRemaining = speed * deltaTime;
    let safetySteps = 0;

    while (movementRemaining > 0 && safetySteps < 6) {
      safetySteps++;

      const curTileKey = tileKey(fruit.gridPos);
      const center = tileCenter(fruit.gridPos.col, fruit.gridPos.row);
      const distToCenter = Math.hypot(fruit.x - center.x, fruit.y - center.y);
      const needsDecision =
        fruit.dir === 'NONE' ||
        (distToCenter <= CENTER_TOLERANCE && this.lastDecisionTile.get(fruit) !== curTileKey);

      if (needsDecision) {
        fruit.x = center.x;
        fruit.y = center.y;
        this.lastDecisionTile.set(fruit, curTileKey);

        const nextDir = this.chooseDirection(fruit, maze, pacmanPos, wallVersion);
        fruit.dir = nextDir;
        if (nextDir === 'NONE') return;
      }

      const vec = DIR_VECTOR[fruit.dir];
      const rawNextCol = fruit.gridPos.col + vec.dx;
      const rawNextRow = fruit.gridPos.row + vec.dy;
      const wrapped = getWrappedNeighbor(maze, rawNextCol, rawNextRow);

      if (!wrapped || !isPassableForFruit(maze, wrapped.col, wrapped.row)) {
        fruit.dir = 'NONE';
        this.lastDecisionTile.delete(fruit);
        return;
      }

      // If crossing a tunnel boundary, teleport smoothly to the opposite edge tile
      const isTunnelJump = Math.abs(wrapped.col - fruit.gridPos.col) > 1;
      if (isTunnelJump) {
        const destCenter = tileCenter(wrapped.col, wrapped.row);
        fruit.gridPos = wrapped;
        fruit.x = destCenter.x;
        fruit.y = destCenter.y;
        this.lastDecisionTile.delete(fruit);
        continue;
      }

      const targetCenter = tileCenter(wrapped.col, wrapped.row);
      const dx = targetCenter.x - fruit.x;
      const dy = targetCenter.y - fruit.y;
      const distance = Math.hypot(dx, dy);

      if (distance < 0.001) {
        fruit.gridPos = wrapped;
        continue;
      }

      const step = Math.min(movementRemaining, distance);
      fruit.x += (dx / distance) * step;
      fruit.y += (dy / distance) * step;
      movementRemaining -= step;

      if (step >= distance - 0.001) {
        fruit.x = targetCenter.x;
        fruit.y = targetCenter.y;
        fruit.gridPos = wrapped;
      }
    }
  }

  public chooseDirection(
    fruit: FruitEntity,
    maze: ParsedMaze,
    pacmanPos: TileCoord,
    wallVersion = 0,
  ): Direction {
    const dirs = getFruitValidDirections(maze, fruit.gridPos);
    if (dirs.length === 0) return 'NONE';

    if (fruit.state === 'FLEEING' || (fruit.behavior === 'SMART_ESCAPE' && fruit.isKing)) {
      return this.chooseEscapeDirection(fruit, maze, pacmanPos, dirs, wallVersion);
    }

    return this.chooseWanderingDirection(fruit, dirs);
  }

  private chooseWanderingDirection(
    fruit: FruitEntity,
    dirs: CardinalDirection[],
  ): CardinalDirection {
    const reverse = fruit.dir !== 'NONE' ? OPPOSITE_DIR[fruit.dir] : null;
    let candidates = reverse ? dirs.filter((d) => d !== reverse) : dirs;
    if (candidates.length === 0) candidates = dirs;

    // 65% forward bias so fruit glides naturally down corridors instead of jittering
    if (
      fruit.dir !== 'NONE' &&
      candidates.includes(fruit.dir) &&
      this.rng() < 0.65
    ) {
      return fruit.dir;
    }

    const idx = Math.floor(this.rng() * candidates.length) % candidates.length;
    return candidates[idx];
  }

  private chooseEscapeDirection(
    fruit: FruitEntity,
    maze: ParsedMaze,
    pacmanPos: TileCoord,
    dirs: CardinalDirection[],
    wallVersion: number,
  ): CardinalDirection {
    const distMap = this.cache.getDistancesFrom(maze, pacmanPos, wallVersion);
    const reverse = fruit.dir !== 'NONE' ? OPPOSITE_DIR[fruit.dir] : null;
    const useLookahead = fruit.behavior === 'SMART_ESCAPE';

    let bestDir = dirs[0];
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const dir of dirs) {
      const vec = DIR_VECTOR[dir];
      const next = getWrappedNeighbor(maze, fruit.gridPos.col + vec.dx, fruit.gridPos.row + vec.dy);
      if (!next) continue;

      const immediateDist = distMap.get(tileKey(next)) ?? 0;
      const exits = getFruitValidDirections(maze, next).length;
      const isDeadEnd = exits <= 1;

      let score = immediateDist * 10;

      // Avoid dead ends strongly
      if (isDeadEnd) {
        score -= 32;
      } else if (exits >= 3) {
        score += 6; // Prefer open intersections with escape choices
      }

      // Smart Escape lookahead: evaluate reachable horizon 3–4 steps ahead without entering Pac-Man's tile
      if (useLookahead) {
        const lookahead = this.evaluateEscapeLookahead(maze, next, fruit.gridPos, distMap, 4);
        score += lookahead.maxSafeDistance * 4.5 + lookahead.openExits * 2.5;
        if (lookahead.deadEndPenalty) {
          score -= 18;
        }
      }

      // Prefer continuing forward and avoid constant reversal
      if (dir === fruit.dir) score += 3;
      if (reverse && dir === reverse) score -= 2.5;

      // Small tie-break variation
      score += this.rng() * 1.8;

      if (score > bestScore) {
        bestScore = score;
        bestDir = dir;
      }
    }

    return bestDir;
  }

  private evaluateEscapeLookahead(
    maze: ParsedMaze,
    start: TileCoord,
    previous: TileCoord,
    pacDistMap: Map<string, number>,
    maxDepth: number,
  ): { maxSafeDistance: number; openExits: number; deadEndPenalty: boolean } {
    const visited = new Set<string>([tileKey(previous), tileKey(start)]);
    const queue: Array<{ pos: TileCoord; depth: number }> = [{ pos: start, depth: 1 }];
    let maxSafeDistance = pacDistMap.get(tileKey(start)) ?? 0;
    let openExits = 0;
    let reachedLeafCount = 0;
    let deadEndLeafCount = 0;

    while (queue.length > 0) {
      const { pos, depth } = queue.shift()!;
      const valid = getFruitValidDirections(maze, pos);
      if (valid.length >= 3) openExits++;

      if (depth >= maxDepth) {
        reachedLeafCount++;
        const d = pacDistMap.get(tileKey(pos)) ?? 0;
        if (d > maxSafeDistance) maxSafeDistance = d;
        continue;
      }

      let expanded = false;
      for (const dir of valid) {
        const v = DIR_VECTOR[dir];
        const next = getWrappedNeighbor(maze, pos.col + v.dx, pos.row + v.dy);
        if (!next) continue;
        const nKey = tileKey(next);
        if (visited.has(nKey)) continue;
        const distFromPac = pacDistMap.get(nKey) ?? 0;
        if (distFromPac <= 1) continue; // Don't count routes that run straight into Pac-Man
        visited.add(nKey);
        expanded = true;
        if (distFromPac > maxSafeDistance) maxSafeDistance = distFromPac;
        queue.push({ pos: next, depth: depth + 1 });
      }

      if (!expanded) {
        reachedLeafCount++;
        if (valid.length <= 1) deadEndLeafCount++;
      }
    }

    return {
      maxSafeDistance,
      openExits: Math.min(openExits, 5),
      deadEndPenalty: reachedLeafCount > 0 && deadEndLeafCount === reachedLeafCount,
    };
  }
}

/**
 * Manages fruit combo multiplier chain (1× -> 1.5× -> 2× -> 3× -> 5×) with a 15s window.
 */
export class FruitComboManager {
  private count = 0;
  private timer = 0;

  public reset(): void {
    this.count = 0;
    this.timer = 0;
  }

  public update(dt: number): void {
    if (this.timer <= 0) return;
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer <= 0) {
      this.count = 0;
    }
  }

  public registerCollection(): { count: number; multiplier: number } {
    this.count += 1;
    this.timer = FRUIT_COMBO_WINDOW_SECONDS;
    const idx = Math.min(this.count - 1, FRUIT_COMBO_MULTIPLIERS.length - 1);
    return {
      count: this.count,
      multiplier: FRUIT_COMBO_MULTIPLIERS[idx],
    };
  }

  public getMultiplier(): number {
    if (this.count <= 0) return 1;
    const idx = Math.min(this.count - 1, FRUIT_COMBO_MULTIPLIERS.length - 1);
    return FRUIT_COMBO_MULTIPLIERS[idx];
  }

  public getCount(): number {
    return this.count;
  }

  public getRemaining(): number {
    return this.timer;
  }
}

/**
 * Computes a shortest BFS corridor path between two tiles (used for automatic hints).
 */
export function computeMazePath(
  maze: ParsedMaze,
  start: TileCoord,
  goal: TileCoord,
  maxSteps = 45,
): TileCoord[] {
  const sKey = tileKey(start);
  const gKey = tileKey(goal);
  if (sKey === gKey) return [];

  const visited = new Set<string>([sKey]);
  const parent = new Map<string, TileCoord>();
  const queue: Array<{ pos: TileCoord; depth: number }> = [{ pos: start, depth: 0 }];
  let head = 0;

  while (head < queue.length) {
    const { pos, depth } = queue[head++];
    if (depth >= maxSteps) continue;

    for (const dir of CARDINALS) {
      const v = DIR_VECTOR[dir];
      const next = getWrappedNeighbor(maze, pos.col + v.dx, pos.row + v.dy);
      if (!next) continue;
      if (!isPassableForPacman(maze, next.col, next.row)) continue;
      const nKey = tileKey(next);
      if (visited.has(nKey)) continue;
      visited.add(nKey);
      parent.set(nKey, pos);
      if (nKey === gKey) {
        const path: TileCoord[] = [next];
        let cur: TileCoord | undefined = pos;
        while (cur && tileKey(cur) !== sKey) {
          path.push(cur);
          cur = parent.get(tileKey(cur));
        }
        path.reverse();
        return path;
      }
      queue.push({ pos: next, depth: depth + 1 });
    }
  }

  return [];
}

/**
 * Computes automatic non-intrusive hints:
 * - Hint 1 (>=10s without collecting fruit): pulse fruit + directional arrow
 * - Hint 2 (>=15s or Radar active): route path along corridors to fruit
 * - Hint 3 (dangerous ghost <=4 tiles away): safe exit direction + nearest power pellet highlight
 */
export function computeHintOverlay(params: {
  maze: ParsedMaze;
  pacmanPos: TileCoord;
  pacmanPixelX: number;
  pacmanPixelY: number;
  activeFruits: FruitEntity[];
  dangerousGhosts: Array<{ x: number; y: number }>;
  timeWithoutFruit: number;
  radarActive: boolean;
  enabled: boolean;
}): HintOverlayState {
  const empty: HintOverlayState = {
    fruitHighlight: false,
    fruitArrowDir: null,
    routePath: [],
    dangerGhostTile: null,
    safeDir: null,
    nearestPowerPellet: null,
    timeWithoutFruit: params.timeWithoutFruit,
  };

  if (!params.enabled) return empty;

  const { maze, pacmanPos, activeFruits, dangerousGhosts, timeWithoutFruit, radarActive } = params;
  const visibleFruits = activeFruits.filter((f) => f.active && !f.shielded);

  let fruitHighlight = false;
  let fruitArrowDir: CardinalDirection | null = null;
  let routePath: TileCoord[] = [];

  if (visibleFruits.length > 0 && (radarActive || timeWithoutFruit >= 10)) {
    fruitHighlight = true;
    const targetFruit = visibleFruits[0];
    const fruitTile = posToTile(targetFruit.x, targetFruit.y);
    const dx = targetFruit.x - params.pacmanPixelX;
    const dy = targetFruit.y - params.pacmanPixelY;
    if (Math.abs(dx) > Math.abs(dy)) {
      fruitArrowDir = dx >= 0 ? 'RIGHT' : 'LEFT';
    } else if (Math.abs(dy) > 2) {
      fruitArrowDir = dy >= 0 ? 'DOWN' : 'UP';
    }

    if (radarActive || timeWithoutFruit >= 15) {
      routePath = computeMazePath(maze, pacmanPos, fruitTile, 42);
    }
  }

  // Safety hint: check if any non-frightened ghost is within 4 tiles
  let dangerGhostTile: TileCoord | null = null;
  let safeDir: CardinalDirection | null = null;
  let nearestPowerPellet: TileCoord | null = null;

  let closestGhostDist = Infinity;
  for (const g of dangerousGhosts) {
    const gt = posToTile(g.x, g.y);
    const manhattan = Math.abs(gt.col - pacmanPos.col) + Math.abs(gt.row - pacmanPos.row);
    if (manhattan <= 4 && manhattan < closestGhostDist) {
      closestGhostDist = manhattan;
      dangerGhostTile = gt;
    }
  }

  if (dangerGhostTile) {
    let bestScore = -Infinity;
    for (const dir of CARDINALS) {
      const v = DIR_VECTOR[dir];
      const next = getWrappedNeighbor(maze, pacmanPos.col + v.dx, pacmanPos.row + v.dy);
      if (!next || !isPassableForPacman(maze, next.col, next.row)) continue;
      const dist =
        Math.abs(next.col - dangerGhostTile.col) + Math.abs(next.row - dangerGhostTile.row);
      if (dist > bestScore) {
        bestScore = dist;
        safeDir = dir;
      }
    }

    // Highlight nearest remaining power pellet
    let bestPelletDist = Infinity;
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        if (maze.tiles[r][c] !== 'power') continue;
        const d = Math.abs(c - pacmanPos.col) + Math.abs(r - pacmanPos.row);
        if (d < bestPelletDist) {
          bestPelletDist = d;
          nearestPowerPellet = { col: c, row: r };
        }
      }
    }
  }

  return {
    fruitHighlight,
    fruitArrowDir,
    routePath,
    dangerGhostTile,
    safeDir,
    nearestPowerPellet,
    timeWithoutFruit,
  };
}

export function createFruitEntity(params: {
  id: string;
  type: FruitEntity['type'];
  label: string;
  points: number;
  color: string;
  accent: string;
  isGolden?: boolean;
  isKing?: boolean;
  shielded?: boolean;
  behavior: FruitEntity['behavior'];
  spawnTile: TileCoord;
  normalSpeed: number;
  fleeSpeed: number;
  lifetime: number;
}): FruitEntity {
  const center = tileCenter(params.spawnTile.col, params.spawnTile.row);
  return {
    id: params.id,
    type: params.type,
    label: params.label,
    points: params.isGolden ? params.points * 2 : params.points,
    color: params.isGolden ? '#FACC15' : params.color,
    accent: params.isGolden ? '#FEF9C3' : params.accent,
    isGolden: Boolean(params.isGolden),
    isKing: Boolean(params.isKing),
    shielded: Boolean(params.shielded),
    behavior: params.behavior,
    state: 'SPAWNING',
    gridPos: { ...params.spawnTile },
    dir: 'NONE',
    x: center.x,
    y: center.y,
    normalSpeed: params.normalSpeed,
    fleeSpeed: params.fleeSpeed,
    timer: params.lifetime,
    maxTimer: params.lifetime,
    spawnTimer: 0.45,
    active: true,
  };
}

export function pickDistanceForFruitTest(maze: ParsedMaze, a: TileCoord, b: TileCoord): number {
  const cache = new MazeDistanceCache();
  return cache.getPathDistance(maze, a, b, 0);
}

export function pickEdgeSpawnTile(maze: ParsedMaze, pacmanPos: TileCoord, rng: () => number = Math.random): TileCoord {
  const far = maze.edgeSpawns.filter(
    (s) => Math.abs(s.col - pacmanPos.col) + Math.abs(s.row - pacmanPos.row) >= 6,
  );
  const pool = far.length > 0 ? far : maze.edgeSpawns;
  if (pool.length === 0) return posToTile(maze.fruitSpawn.x, maze.fruitSpawn.y);
  return pool[Math.floor(rng() * pool.length) % pool.length];
}
