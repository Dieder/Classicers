import assert from 'node:assert/strict';
import {
  chooseBestDirection,
  computeGhostTarget,
  getGhostComboPoints,
  getModeForSchedule,
  MODE_SCHEDULE,
} from './ai';
import { MAZE_DEFINITIONS, parseMaze, validateMaze } from './maze';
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

// 1. Validate every maze layout
for (const def of MAZE_DEFINITIONS) {
  const result = validateMaze(def);
  assert.equal(
    result.valid,
    true,
    `Maze "${def.id}" failed validation: ${result.errors.join('; ')}`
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
    `Maze "${def.id}" has unreachable pellets`
  );
}

// 2. Test tunnel wrap configuration & ghost passability
const classic = parseMaze(MAZE_DEFINITIONS[0]);
assert.ok(classic.tunnels.length >= 1, 'Classic maze must define horizontal wrap tunnel');
assert.equal(classic.tunnels[0].leftCol, 0);
assert.equal(classic.tunnels[0].rightCol, COLS - 1);

// 3. Test Blinky, Pinky, Inky, and Clyde target calculations
const dummyPacman: PacmanEntity = {
  x: 10.5 * TILE_SIZE,
  y: 10.5 * TILE_SIZE,
  dir: 'RIGHT',
  nextDir: 'RIGHT',
  mouthAngle: 0.2,
  mouthPhase: 0,
  moving: true,
  speed: 90,
};

const blinkyTarget = computeGhostTarget('blinky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 5, row: 5 }, classic);
assert.deepEqual(blinkyTarget, { col: 10, row: 10 }, 'Blinky targets Pac-Man directly');

const pinkyTarget = computeGhostTarget('pinky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 5, row: 5 }, classic);
assert.deepEqual(pinkyTarget, { col: 14, row: 10 }, 'Pinky targets 4 tiles ahead of Pac-Man');

const inkyTarget = computeGhostTarget('inky', 'CHASE', { col: 5, row: 5 }, dummyPacman, { col: 8, row: 10 }, classic);
// 2 ahead = (12,10); vector from Blinky (8,10) = (+4,0); doubled = (16,10)
assert.deepEqual(inkyTarget, { col: 16, row: 10 }, 'Inky doubles vector from Blinky to 2 tiles ahead');

const clydeFarTarget = computeGhostTarget('clyde', 'CHASE', { col: 1, row: 1 }, dummyPacman, { col: 5, row: 5 }, classic);
assert.deepEqual(clydeFarTarget, { col: 10, row: 10 }, 'Clyde chases when farther than 8 tiles');

const clydeCloseTarget = computeGhostTarget('clyde', 'CHASE', { col: 9, row: 10 }, dummyPacman, { col: 5, row: 5 }, classic);
assert.deepEqual(clydeCloseTarget, GHOST_META.clyde.scatterTile, 'Clyde scatters when within 8 tiles');

// 4. Test Up -> Left -> Down -> Right tie-breaking on equal distance
// At (10,11) facing LEFT, target (10,11)? No, use a symmetric open intersection or check tie:
// In classic maze row 11 col 12..15 is open; facing LEFT at (12, 11), UP (12,10) and LEFT (11,11) are both legal and equidistant to (11,10)
const tieDir = chooseBestDirection(classic, { col: 12, row: 11 }, 'LEFT', { col: 11, row: 10 }, false);
assert.equal(tieDir, 'UP', 'Tie-breaker must prefer UP over LEFT');

// 5. Test combo scoring & frightened duration / speed scaling
assert.equal(getGhostComboPoints(0), 200);
assert.equal(getGhostComboPoints(1), 400);
assert.equal(getGhostComboPoints(2), 800);
assert.equal(getGhostComboPoints(3), 1600);
assert.equal(getGhostComboPoints(4), 1600);

assert.equal(getFrightenedDuration(1), 8);
assert.equal(getFrightenedDuration(2), 7);
assert.equal(getFrightenedDuration(3), 6);
assert.equal(getFrightenedDuration(4), 5);
assert.equal(getFrightenedDuration(5), 4);
assert.equal(getFrightenedDuration(10), 4);

assert.equal(getSpeedConfig(1).pacmanSpeed, 90);
assert.equal(getSpeedConfig(1).ghostBaseSpeed, 80);
assert.equal(getSpeedConfig(5).pacmanSpeed, 110);
assert.ok(getSpeedConfig(10).ghostBaseSpeed <= 120);

assert.equal(MODE_SCHEDULE[0].mode, 'SCATTER');
assert.equal(getModeForSchedule(99), 'CHASE');
assert.equal(EXTRA_LIFE_SCORE, 10_000);

console.log('All Pac-Man maze, AI, combo, and scaling tests passed!');
