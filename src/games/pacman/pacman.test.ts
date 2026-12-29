import assert from 'node:assert/strict';
import {
  chooseBestDirection,
  computeGhostTarget,
  getGhostComboPoints,
  getModeForSchedule,
  MODE_SCHEDULE,
} from './ai';
import {
  createFruitEntity,
  FruitComboManager,
  MazeDistanceCache,
  WanderingFruitAI,
} from './fruitAI';
import { ADVENTURE_LEVELS, WORLD_ORDER } from './levels';
import { isPassableForFruit, MAZE_DEFINITIONS, parseMaze, validateMaze } from './maze';
import {
  COLS,
  EXTRA_LIFE_SCORE,
  getFrightenedDuration,
  getSpeedConfig,
  GHOST_META,
  PacmanEntity,
  ROWS,
  TILE_SIZE,
} from './types';

// 1. Validate Classic maze layouts
for (const def of MAZE_DEFINITIONS) {
  const result = validateMaze(def);
  assert.equal(
    result.valid,
    true,
    `Maze "${def.id}" failed validation: ${result.errors.join('; ')}`,
  );
  assert.equal(def.layout.length, ROWS, `Maze "${def.id}" must have ${ROWS} rows`);
  for (const line of def.layout) {
    assert.equal(line.length, COLS, `Maze "${def.id}" row must have ${COLS} cols`);
  }
  assert.ok(result.pelletCount > 0, `Maze "${def.id}" must contain regular pellets`);
  assert.ok(result.powerPelletCount >= 4, `Maze "${def.id}" must contain at least 4 power pellets`);
  assert.equal(
    result.reachablePellets,
    result.pelletCount + result.powerPelletCount,
    `Maze "${def.id}" has unreachable pellets`,
  );
}

// 2. Validate ALL 30 Adventure levels across 6 worlds
assert.equal(ADVENTURE_LEVELS.length, 30, 'Must have exactly 30 Adventure levels');
for (const wId of WORLD_ORDER) {
  const count = ADVENTURE_LEVELS.filter((l) => l.worldId === wId).length;
  assert.equal(count, 5, `World ${wId} must contain 5 levels`);
}

for (const lvl of ADVENTURE_LEVELS) {
  const result = validateMaze(lvl.maze);
  assert.equal(
    result.valid,
    true,
    `Adventure Level ${lvl.id} (${lvl.name}) failed validation: ${result.errors.join('; ')}`,
  );
  assert.equal(
    result.reachablePellets,
    result.pelletCount + result.powerPelletCount,
    `Adventure Level ${lvl.id} (${lvl.name}) has unreachable pellets`,
  );
  assert.ok(result.powerPelletCount >= 4, `Adventure Level ${lvl.id} must have >= 4 power pellets`);

  const parsed = parseMaze(lvl.maze);
  assert.equal(parsed.tunnels.length >= 1, true, `Level ${lvl.id} must have paired tunnel`);
  assert.equal(
    parsed.teleporters.length,
    lvl.maze.teleporters?.length ?? 0,
    `Level ${lvl.id} teleporters must all sit on valid non-wall tiles`,
  );
  assert.equal(
    parsed.movingWalls.length,
    lvl.maze.movingWalls?.length ?? 0,
    `Level ${lvl.id} moving walls must all sit on valid open tiles`,
  );
}

// 3. Test tunnel wrap configuration & ghost passability
const classic = parseMaze(MAZE_DEFINITIONS[0]);
assert.ok(classic.tunnels.length >= 1, 'Classic maze must define horizontal wrap tunnel');
assert.equal(classic.tunnels[0].leftCol, 0);
assert.equal(classic.tunnels[0].rightCol, COLS - 1);

// 4. Test Blinky, Pinky, Inky, and Clyde target calculations
const dummyPacman: PacmanEntity = {
  x: 10.5 * TILE_SIZE,
  y: 10.5 * TILE_SIZE,
  dir: 'RIGHT',
  nextDir: 'RIGHT',
  mouthAngle: 0.2,
  mouthPhase: 0,
  moving: true,
  speed: 90,
  teleportCooldown: 0,
  slidingOnIce: false,
};

assert.deepEqual(
  computeGhostTarget('blinky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 5, row: 5 }, classic),
  { col: 10, row: 10 },
);
assert.deepEqual(
  computeGhostTarget('pinky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 5, row: 5 }, classic),
  { col: 14, row: 10 },
);
assert.deepEqual(
  computeGhostTarget('inky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 8, row: 10 }, classic),
  { col: 16, row: 10 },
);
assert.deepEqual(
  computeGhostTarget('clyde', 'CHASE', { col: 1, row: 1 }, dummyPacman, { col: 5, row: 5 }, classic),
  { col: 10, row: 10 },
);
assert.deepEqual(
  computeGhostTarget('clyde', 'CHASE', { col: 9, row: 10 }, dummyPacman, { col: 5, row: 5 }, classic),
  GHOST_META.clyde.scatterTile,
);

const tieDir = chooseBestDirection(classic, { col: 12, row: 11 }, 'LEFT', { col: 11, row: 10 }, false);
assert.equal(tieDir, 'UP', 'Tie-breaker must prefer UP over LEFT');

// 5. Test WanderingFruitAI
const adv3Maze = parseMaze(ADVENTURE_LEVELS[2].maze);
const deterministicAi = new WanderingFruitAI(() => 0.2);

const fruit = createFruitEntity({
  id: 'test-fruit',
  type: 'orange',
  label: 'Sinaasappel',
  points: 500,
  color: '#f97316',
  accent: '#84cc16',
  behavior: 'SMART_ESCAPE',
  spawnTile: { col: 13, row: 12 },
  normalSpeed: 65,
  fleeSpeed: 90,
  lifetime: 20,
});

// Leave SPAWNING state
deterministicAi.update(fruit, adv3Maze, { col: 2, row: 2 }, 0.5);
assert.equal(fruit.state, 'WANDERING', 'Fruit transitions to WANDERING when Pac-Man is far');

// Move for 1 second in 120Hz steps — stays on walkable tiles and moves away from spawn
const startX = fruit.x;
const startY = fruit.y;
for (let i = 0; i < 120; i++) {
  deterministicAi.update(fruit, adv3Maze, { col: 2, row: 2 }, 1 / 120);
  assert.equal(
    isPassableForFruit(adv3Maze, fruit.gridPos.col, fruit.gridPos.row),
    true,
    'Fruit must never enter a wall tile',
  );
}
assert.ok(Math.hypot(fruit.x - startX, fruit.y - startY) > 10, 'Wandering fruit must move continuously');

// Fleeing hysteresis: <= 4 tiles triggers FLEEING; >= 6 tiles returns to WANDERING
deterministicAi.update(
  fruit,
  adv3Maze,
  { col: fruit.gridPos.col + 1, row: fruit.gridPos.row },
  1 / 60,
);
assert.equal(fruit.state, 'FLEEING', 'Fruit must flee when Pac-Man is within 4 tiles');

deterministicAi.update(fruit, adv3Maze, { col: 1, row: 29 }, 1 / 60);
assert.equal(fruit.state, 'WANDERING', 'Fruit must return to WANDERING when Pac-Man is >= 6 tiles away');

// Expiration after remaining lifetime runs out
deterministicAi.update(fruit, adv3Maze, { col: 1, row: 29 }, 25);
assert.equal(fruit.state, 'EXPIRED', 'Fruit must expire after lifetime reaches 0');
assert.equal(fruit.active, false);

// 6. Test tunnel-aware BFS distance cache
const distCache = new MazeDistanceCache();
const tunnelDist = distCache.getPathDistance(adv3Maze, { col: 0, row: 15 }, { col: 27, row: 15 });
assert.equal(tunnelDist, 1, 'Tunnel endpoints on opposite sides must be 1 step apart');

// 7. Test FruitComboManager multiplier chain & 15s window
const combo = new FruitComboManager();
assert.equal(combo.getMultiplier(), 1);
assert.equal(combo.registerCollection().multiplier, 1);
assert.equal(combo.registerCollection().multiplier, 1.5);
assert.equal(combo.registerCollection().multiplier, 2);
assert.equal(combo.registerCollection().multiplier, 3);
assert.equal(combo.registerCollection().multiplier, 5);
assert.equal(combo.registerCollection().multiplier, 5, 'Combo caps at 5x');
combo.update(10);
assert.equal(combo.getMultiplier(), 5, 'Combo persists before 15s elapses');
combo.update(6);
assert.equal(combo.getMultiplier(), 1, 'Combo resets after 15s without fruit');

// 8. Test combo scoring & frightened duration / speed scaling
assert.equal(getGhostComboPoints(0), 200);
assert.equal(getGhostComboPoints(1), 400);
assert.equal(getGhostComboPoints(2), 800);
assert.equal(getGhostComboPoints(3), 1600);
assert.equal(getGhostComboPoints(4), 1600);

assert.equal(getFrightenedDuration(1), 8);
assert.equal(getFrightenedDuration(2), 7);
assert.equal(getFrightenedDuration(3), 6);
assert.equal(getFrightenedDuration(4), 5);
assert.ok(getFrightenedDuration(10) >= 3.5);

assert.equal(getSpeedConfig(1).pacmanSpeed, 90);
assert.equal(getSpeedConfig(1).ghostBaseSpeed, 80);
assert.equal(getSpeedConfig(5).pacmanSpeed, 110);
assert.ok(getSpeedConfig(10).ghostBaseSpeed <= 122);

assert.equal(MODE_SCHEDULE[0].mode, 'SCATTER');
assert.equal(getModeForSchedule(99), 'CHASE');
assert.equal(EXTRA_LIFE_SCORE, 10_000);

console.log('All 30 Pac-Man Adventure mazes, WanderingFruitAI, combos, and ghost tests passed!');
