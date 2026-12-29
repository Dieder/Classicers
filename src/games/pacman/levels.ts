import type { RawMazeDefinition } from './maze';
import type {
  ChallengeKind,
  FruitBehavior,
  FruitType,
  LevelMechanic,
  MovingWallSlot,
  TeleporterPair,
  WorldId,
} from './types';

export interface WorldThemeMeta {
  id: WorldId;
  name: string;
  subtitle: string;
  mechanic: LevelMechanic;
  mechanicLabel: string;
  wallColor: string;
  wallGlow: string;
  floorTint: string;
  accent: string;
  badgeBg: string;
}

export const WORLD_THEMES: Record<WorldId, WorldThemeMeta> = {
  1: {
    id: 1,
    name: 'Classic Maze',
    subtitle: 'Fruit & ghosts',
    mechanic: 'classic',
    mechanicLabel: 'Classic',
    wallColor: '#2563EB',
    wallGlow: '#60A5FA',
    floorTint: '#050811',
    accent: '#60A5FA',
    badgeBg: 'rgba(37, 99, 235, 0.22)',
  },
  2: {
    id: 2,
    name: 'Fruit Garden',
    subtitle: 'Moving fruit',
    mechanic: 'wandering_fruit',
    mechanicLabel: 'Wandering Fruit',
    wallColor: '#16A34A',
    wallGlow: '#4ADE80',
    floorTint: '#04120A',
    accent: '#4ADE80',
    badgeBg: 'rgba(22, 163, 74, 0.22)',
  },
  3: {
    id: 3,
    name: 'Frozen Maze',
    subtitle: 'Slippery corridors',
    mechanic: 'ice',
    mechanicLabel: 'Slippery Ice',
    wallColor: '#06B6D4',
    wallGlow: '#A5F3FC',
    floorTint: '#03121A',
    accent: '#67E8F9',
    badgeBg: 'rgba(6, 182, 212, 0.22)',
  },
  4: {
    id: 4,
    name: 'Haunted Maze',
    subtitle: 'Teleporters & phasing ghosts',
    mechanic: 'haunted',
    mechanicLabel: 'Teleporters & Phantoms',
    wallColor: '#7C3AED',
    wallGlow: '#C4B5FD',
    floorTint: '#0B0617',
    accent: '#C084FC',
    badgeBg: 'rgba(124, 58, 237, 0.24)',
  },
  5: {
    id: 5,
    name: 'Jungle Maze',
    subtitle: 'Moving walls',
    mechanic: 'moving_walls',
    mechanicLabel: 'Moving Walls',
    wallColor: '#65A30D',
    wallGlow: '#D9F99D',
    floorTint: '#0A1004',
    accent: '#A3E635',
    badgeBg: 'rgba(101, 163, 13, 0.24)',
  },
  6: {
    id: 6,
    name: 'Chaos Maze',
    subtitle: 'All mechanics combined',
    mechanic: 'chaos',
    mechanicLabel: 'Full Chaos',
    wallColor: '#EC4899',
    wallGlow: '#22D3EE',
    floorTint: '#0E0414',
    accent: '#F472B6',
    badgeBg: 'rgba(236, 72, 153, 0.24)',
  },
};

export const WORLD_ORDER: WorldId[] = [1, 2, 3, 4, 5, 6];

export interface AdventureLevelDefinition {
  id: number; // 1..30
  name: string;
  worldId: WorldId;
  mechanic: LevelMechanic;
  fruitType: FruitType;
  secondaryFruitType?: FruitType;
  fruitBehavior: FruitBehavior;
  fruitSpeed: number;
  fruitFleeSpeed: number;
  fruitLifetime: number;
  allowMultiFruit: boolean;
  hasGoldenBonus: boolean;
  ghostSpeedMultiplier: number;
  invisibilityEnabled: boolean;
  iceEnabled: boolean;
  challengeKind: ChallengeKind;
  challengeFruitTarget: number;
  challengeTimeLimitSec: number;
  description: string;
  maze: RawMazeDefinition;
}

// ===== STRICT 1-TILE-WIDE SYMMETRICAL MAZES (Levels 1–10 & Worlds 3–6) =====

// Level 1: First Chomp — classic welcoming symmetrical starter maze
const MAP_01: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.####.##.########.##.####.#', // 2
  '#.####.##.########.##.####.#', // 3
  '#.####.##.########.##.####.#', // 4
  '#..........................#', // 5
  '#.####.##.########.##.####.#', // 6
  '#.####.##.########.##.####.#', // 7
  '#.........########.........#', // 8
  '######.##.########.##.######', // 9
  '######.##.########.##.######', // 10
  '#####..##          ##..#####', // 11
  '######.## ###--### ##.######', // 12
  '######.## #      # ##.######', // 13
  'T     ... # GGGG # ...     T', // 14
  '######.## #      # ##.######', // 15
  '######.## ######## ##.######', // 16
  '######.##    F     ##.######', // 17
  '######.##.##.##.##.##.######', // 18
  '######.##.##.##.##.##.######', // 19
  '#............##............#', // 20
  '#.####.##.########.##.####.#', // 21
  '#.####.##.########.##.####.#', // 22
  '#............P ............#', // 23
  '#.####.##.##.##.##.##.####.#', // 24
  '#.####.##.##.##.##.##.####.#', // 25
  '#.........########.........#', // 26
  '#.##########.##.##########.#', // 27
  '#.##########.##.##########.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// Level 2: Strawberry Run — redesigned dense maze with strategic intersections & escape loops
const MAP_02: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.#.##.##.##.##.##.#.##.#', // 2
  '#.##.#.##.########.##.#.##.#', // 3
  '#.......#..........#.......#', // 4
  '#.####.#####.##.#####.####.#', // 5
  '#.####.#####.##.#####.####.#', // 6
  '#.##.........##.........##.#', // 7
  '#.##.#.##.##.##.##.##.#.##.#', // 8
  '#.........########.........#', // 9
  '#.##.#.##.##.##.##.##.#.##.#', // 10
  '#.##.#.##          ##.#.##.#', // 11
  '######.## ###--### ##.######', // 12
  '######.## #      # ##.######', // 13
  'T     ... # GGGG # ...     T', // 14
  '######.## #      # ##.######', // 15
  '######..# ######## #..######', // 16
  '#.##.#.##    F     ##.#.##.#', // 17
  '#.##.#.##.##.##.##.##.#.##.#', // 18
  '#............##............#', // 19
  '#.##.####.########.####.##.#', // 20
  '#.##.####.########.####.##.#', // 21
  '#....##......P ......##....#', // 22
  '#.##.#.##.##.##.##.##.#.##.#', // 23
  '#.##.#.##.##.##.##.##.#.##.#', // 24
  '#.##.........##.........##.#', // 25
  '#.####.###.#.##.#.###.####.#', // 26
  '#.####.#####.##.#####.####.#', // 27
  '#.####.#####.##.#####.####.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// Level 3: Orange Surprise — tunnel on row 15, open passage above ghost house
const MAP_03: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.####.##.########.##.####.#', // 2
  '#.####.##..######..##.####.#', // 3
  '#.####.##.########.##.####.#', // 4
  '#...##.......##.......##...#', // 5
  '#.#.##.##.#.####.#.##.##.#.#', // 6
  '#.#.##.##.#.####.#.##.##.#.#', // 7
  '#.#.##.##.#.####.#.##.##.#.#', // 8
  '#.#..........##..........#.#', // 9
  '#.#.##.##.#.####.#.##.##.#.#', // 10
  '#.#.##..#.#.####.#.#..##.#.#', // 11
  '#.#.##.##          ##.##.#.#', // 12
  '######.## ###--### ##.######', // 13
  '######.## #      # ##.######', // 14
  'T     ... # GGGG # ...     T', // 15
  '######.## #      # ##.######', // 16
  '######.## ######## ##.######', // 17
  '#.##.#.#.    F     .#.#.##.#', // 18
  '#.##.#.#.##.####.##.#.#.##.#', // 19
  '#.##.#.#.##.####.##.#.#.##.#', // 20
  '#............##............#', // 21
  '#.##.#.####.####.####.#.##.#', // 22
  '#.##.#.####.####.####.#.##.#', // 23
  '#.###........P ........###.#', // 24
  '#.####.#.##.####.##.#.####.#', // 25
  '#.####.#.##.####.##.#.####.#', // 26
  '#........##..##..##........#', // 27
  '#.##.#.#.##.####.##.#.#.##.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// Level 4: Apple Chase — fortress rings & tactical alcoves
const MAP_04: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.#.#.###.##.##.##.###.#.#.#', // 2
  '#.....###....##....###.....#', // 3
  '#.#.#####.##.##.##.#####.#.#', // 4
  '#.#.##.##.##.##.##.##.##.#.#', // 5
  '#.###..................###.#', // 6
  '#.#.#.###.########.###.#.#.#', // 7
  '#.#.#.###.########.###.#.#.#', // 8
  '#............##............#', // 9
  '#.#.#.###.##.##.##.###.#.#.#', // 10
  '#.#.#.###          ###.#.#.#', // 11
  '###.##### ###--### #####.###', // 12
  '###.##### #      # #####.###', // 13
  'T     ... # GGGG # ...     T', // 14
  '###.##### #      # #####.###', // 15
  '###.##.## ######## ##.##.###', // 16
  '#.#.##.##    F     ##.##.#.#', // 17
  '#.#.##.##.##.##.##.##.##.#.#', // 18
  '#............##............#', // 19
  '#.#.##.##.##.##.##.##.##.#.#', // 20
  '#.........########.........#', // 21
  '#.#.##.##.##.##.##.##.##.#.#', // 22
  '#.#.##.##.##.##.##.##.##.#.#', // 23
  '#............##............#', // 24
  '#.#.########.##.########.#.#', // 25
  '#.#.####.###.##.###.####.#.#', // 26
  '#...##................##...#', // 27
  '#.#.##.##.##.##.##.##.##.#.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// Level 5: Fruit Frenzy — fast perimeter loops & dual inner spines
const MAP_05: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.#.##.#####.##.#####.##.#.#', // 2
  '#.#.##.#####.##.#####.##.#.#', // 3
  '#...##.......##.......##...#', // 4
  '#.####.##.##.##.##.##.####.#', // 5
  '#.####.##.##.##.##.##.####.#', // 6
  '#......##..........##......#', // 7
  '#.#.##.##.##.##.##.##.##.#.#', // 8
  '#.#.##.##.##.##.##.##.##.#.#', // 9
  '#.#.##.##.##.##.##.##.##.#.#', // 10
  '#.#.##.##          ##.##.#.#', // 11
  '######.## ###--### ##.######', // 12
  '######.## #      # ##.######', // 13
  'T     ... # GGGG # ...     T', // 14
  '###.##.## #      # ##.##.###', // 15
  '######.## ######## ##.######', // 16
  '#.#.##.##    F     ##.##.#.#', // 17
  '#.#.##.##.##.##.##.##.##.#.#', // 18
  '#.#.##.##.##.##.##.##.##.#.#', // 19
  '#............##............#', // 20
  '#.#.#####.##.##.##.#####.#.#', // 21
  '#.#..####.##.##.##.####..#.#', // 22
  '#...##.......##.......##...#', // 23
  '#.#.##.##.########.##.##.#.#', // 24
  '#.#.##.##.########.##.##.#.#', // 25
  '#.........########.........#', // 26
  '#.####.##.##.##.##.##.####.#', // 27
  '#.####.##.##.##.##.##.####.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// Level 6: Garden Entrance — winding hedge corridors & cul-de-sac pockets
const MAP_06: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.######.##.####.##.######.#', // 2
  '#.###..................###.#', // 3
  '#.##..##.##.####.##.##..##.#', // 4
  '#.###.#####.####.#####.###.#', // 5
  '#........##..##..##........#', // 6
  '#.###.##.##########.##.###.#', // 7
  '#.###.##.##########.##.###.#', // 8
  '#.###..................###.#', // 9
  '#.###.##.##.####.##.##.###.#', // 10
  '#.##...#.          .#...##.#', // 11
  '#####.### ###--### ###.#####', // 12
  '#####.### #      # ###.#####', // 13
  'T     ... # GGGG # ...     T', // 14
  '#####.### #      # ###.#####', // 15
  '#####.### ######## ###.#####', // 16
  '#.###.##.    F     .##.###.#', // 17
  '#.###.##.##.####.##.##.###.#', // 18
  '#..........................#', // 19
  '#.###.#####.####.#####.###.#', // 20
  '#.###.#####.####.#####.###.#', // 21
  '#.###........##........###.#', // 22
  '#.###.##.##########.##.###.#', // 23
  '#.###.##.##########.##.###.#', // 24
  '#.....##.....P .....##.....#', // 25
  '#.######.##.####.##.######.#', // 26
  '#.######.##.####.##.######.#', // 27
  '#.######.##.####.##.######.#', // 28
  '#o...........##...........o#', // 29
  '############################', // 30
];

// Level 7: Moving Treats — interlocking H-beam corridors & long vertical flanks
const MAP_07: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.#.###.####.##.####.###.#.#', // 2
  '#.#.###.####.##.####.###.#.#', // 3
  '#.#.###.##.#.##.#.##.###.#.#', // 4
  '#.#..........##..........#.#', // 5
  '#.###.#.#.##.##.##.#.#.###.#', // 6
  '#..##.#.#.##.##.##.#.#.##..#', // 7
  '#.###.#.#.##.##.##.#.#.###.#', // 8
  '#.....#..............#.....#', // 9
  '#.#.#.#.#.##.##.##.#.#.#.#.#', // 10
  '#.#.#.#.#          #.#.#.#.#', // 11
  '#######.# ###--### #.#######', // 12
  '#######.# #      # #.#######', // 13
  'T     ... # GGGG # ...     T', // 14
  '#######.# #      # #.#######', // 15
  '#######.# ######## #.#######', // 16
  '#.##.##.#    F     #.##.##.#', // 17
  '#.##.##.#.##.##.##.#.##.##.#', // 18
  '#............##............#', // 19
  '#.##.##.#.########.#.##.##.#', // 20
  '#.#####.#.########.#.#####.#', // 21
  '#.#####.#.########.#.#####.#', // 22
  '#....##......P ......##....#', // 23
  '#.##.##.#.##.##.##.#.##.##.#', // 24
  '#.##.##.#.##.##.##.#.##.##.#', // 25
  '#.##.........##.........##.#', // 26
  '#.##.####.##.##.##.####.##.#', // 27
  '#.##.####.##.##.##.####.##.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// Level 8: Golden Hunt — concentric treasury rings & risk alcoves
const MAP_08: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.####.##.##.##.##.##.####.#', // 2
  '#............##............#', // 3
  '#.####.##.########.##.####.#', // 4
  '#.####................####.#', // 5
  '#..###.#####.##.#####.###..#', // 6
  '#.####.#####.##.#####.####.#', // 7
  '#.####.......##.......####.#', // 8
  '#.####.##.##.##.##.##.####.#', // 9
  '#.####.##.##.##.##.##.####.#', // 10
  '#.####.##          ##.####.#', // 11
  '######.## ###--### ##.######', // 12
  '##.###.## #      # ##.###.##', // 13
  'T     ... # GGGG # ...     T', // 14
  '######.## #      # ##.######', // 15
  '######..# ######## #..######', // 16
  '#.##.#.##    F     ##.#.##.#', // 17
  '#.##.#.##.##.##.##.##.#.##.#', // 18
  '#.##.#.##.##.##.##.##.#.##.#', // 19
  '#............##............#', // 20
  '#.####.##.##.##.##.##.####.#', // 21
  '#.####.##.##.##.##.##.####.#', // 22
  '#.##.........P .........##.#', // 23
  '#.##.#.##.##.##.##.##.#.##.#', // 24
  '#............##............#', // 25
  '#.##.#.#####.##.#####.#.##.#', // 26
  '#......##..........##......#', // 27
  '#.##.####.##.##.##.####.##.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// Level 9: Fruit Escape — tight zig-zag tactical lanes
const MAP_09: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.#.##.#.####.#.##.#.##.#', // 2
  '#.####.##.#.####.#.##.####.#', // 3
  '#....#................#....#', // 4
  '#.##.#.####.####.####.#.##.#', // 5
  '#.##.#.####.####.####.#.##.#', // 6
  '#.##.........##.........##.#', // 7
  '#.##.####.#.####.#.####.##.#', // 8
  '#......##..........##......#', // 9
  '#.##.#.##.#.####.#.##.#.##.#', // 10
  '#.#..#.##          ##.#..#.#', // 11
  '####.#### ###--### ####.####', // 12
  '####.#### #      # ####.####', // 13
  'T     ... # GGGG # ...     T', // 14
  '####.#### #      # ####.####', // 15
  '####.#### ######## ####.####', // 16
  '#.##.#.##    F     ##.#.##.#', // 17
  '#.##.#.##.#.####.#.##.#.##.#', // 18
  '#..........................#', // 19
  '#.##.#.##.########.##.#.##.#', // 20
  '#.##.........##.........##.#', // 21
  '#.####.##.#.####.#.##.####.#', // 22
  '#.####.##.#.####.#.##.####.#', // 23
  '#.........########.........#', // 24
  '#.##.#.####.####.####.#.##.#', // 25
  '#.##.#.####.####.####.#.##.#', // 26
  '#....####....##....####....#', // 27
  '#.##.#.##.#.####.#.##.#.##.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// Level 10: Fruit King — grand royal symmetrical cathedral maze
const MAP_10: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.#.##.##.##.##.##.##.##.#.#', // 2
  '#....#................#....#', // 3
  '#.####.#####.##.#####.####.#', // 4
  '#.####.#####.##.#####.####.#', // 5
  '#.........########.........#', // 6
  '#.#.##.##.########.##.##.#.#', // 7
  '#.#.##.##.##.##.##.##.##.#.#', // 8
  '#.#......................#.#', // 9
  '#.#.##.##.##.##.##.##.##.#.#', // 10
  '#.#.##.##          ##.##.#.#', // 11
  '######.## ###--### ##.######', // 12
  '######.## #      # ##.######', // 13
  'T     ... # GGGG # ...     T', // 14
  '######.## #      # ##.######', // 15
  '######.## ######## ##.######', // 16
  '#.#.##.##    F     ##.##.#.#', // 17
  '#.#.##.##.##.##.##.##.##.#.#', // 18
  '#............##............#', // 19
  '#.#.##.##.##.##.##.##.##.#.#', // 20
  '#.#.#####.##.##.##.#####.#.#', // 21
  '#...##.......P .......##...#', // 22
  '#.#.##.##.########.##.##.#.#', // 23
  '#.#.##.##.########.##.##.#.#', // 24
  '#......##....##....##......#', // 25
  '#.####.##.##.##.##.##.####.#', // 26
  '#.####................####.#', // 27
  '#.#.##.#####.##.#####.##.#.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// World 3 (Frozen Cavern) Map A — long glacial lanes
const FROZEN_MAP_A: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.###.###.##.##.##.###.###.#', // 2
  '#.###.######.##.######.###.#', // 3
  '#............##............#', // 4
  '#.#######.##.##.##.#######.#', // 5
  '#.#######.##.##.##.#######.#', // 6
  '#.###..................###.#', // 7
  '#.###.###.##.##.##.###.###.#', // 8
  '#..........................#', // 9
  '#.###.###.##.##.##.###.###.#', // 10
  '#.###.###          ###.###.#', // 11
  '#####.### ###--### ###.#####', // 12
  '#####.### #      # ###.#####', // 13
  'T     ... # GGGG # ...     T', // 14
  '#####.### #      # ###.#####', // 15
  '#####.### ######## ###.#####', // 16
  '#.###.###    F     ###.###.#', // 17
  '#.###.###.##.##.##.###.###.#', // 18
  '#............##............#', // 19
  '#.###.###.##.##.##.###.###.#', // 20
  '#.###.###.##.##.##.###.###.#', // 21
  '#.........########.........#', // 22
  '#.###.###.##.##.##.###.###.#', // 23
  '#.###.###.##.##.##.###.###.#', // 24
  '#............##............#', // 25
  '#.#######.##.##.##.#######.#', // 26
  '#.#######.########.#######.#', // 27
  '#.#######.########.#######.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// World 3 (Frozen Cavern) Map B — mirror skating rinks
const FROZEN_MAP_B: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.##.#.##.##.##.#.##.##.#', // 2
  '#.#####.#.##.##.##.#.#####.#', // 3
  '#.#####.#.##.##.##.#.#####.#', // 4
  '#....##..............##....#', // 5
  '#.##.####.##.##.##.####.##.#', // 6
  '#.##.####.##.##.##.####.##.#', // 7
  '#............##............#', // 8
  '#.##.##.#.##.##.##.#.##.##.#', // 9
  '#.##.##.#.##.##.##.#.##.##.#', // 10
  '#.##.##.#          #.##.##.#', // 11
  '####.#### ###--### ####.####', // 12
  '####.#### #      # ####.####', // 13
  'T     ... # GGGG # ...     T', // 14
  '####.#### #      # ####.####', // 15
  '####.#### ######## ####.####', // 16
  '#..#.##.#    F     #.##.#..#', // 17
  '#.##.##.#.##.##.##.#.##.##.#', // 18
  '#.##.##.#.##.##.##.#.##.##.#', // 19
  '#............##............#', // 20
  '#.##.##.#.########.#.##.##.#', // 21
  '#.##.##.#.########.#.##.##.#', // 22
  '#.##.........P .........##.#', // 23
  '#.##.##.#.##.##.##.#.##.##.#', // 24
  '#.##.##.#.##.##.##.#.##.##.#', // 25
  '#.........########.........#', // 26
  '#.##.####.##.##.##.####.##.#', // 27
  '#.##.####.##.##.##.####.##.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// World 4 (Haunted Maze) Map A — teleporter pair A verified open
const HAUNTED_MAP_A: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.####.##.##.##.####.##.#', // 2
  '#.##.####.##.##.##.####.##.#', // 3
  '#.##.####.##.##.##.####.##.#', // 4
  '#............##............#', // 5
  '#.##.##.#.########.#.##.##.#', // 6
  '#.##.##.#.########.#.##.##.#', // 7
  '#.##....................##.#', // 8
  '#.##.##.#.##.##.##.#.##.##.#', // 9
  '#.##.##.#.##.##.##.#.##.##.#', // 10
  '#.##.##.#          #.##.##.#', // 11
  '####.#### ###--### ####.####', // 12
  '####.#.## #      # ##.#.####', // 13
  'T     ... # GGGG # ...     T', // 14
  '####.#### #      # ####.####', // 15
  '####.#### ######## ####.####', // 16
  '#.##.#.#.    F     .#.#.##.#', // 17
  '#.##.#.##.##.##.##.##.#.##.#', // 18
  '#.........########.........#', // 19
  '#.##.####.##.##.##.####.##.#', // 20
  '#.##.####.##.##.##.####.##.#', // 21
  '#............##............#', // 22
  '#.##.#.##.########.##.#.##.#', // 23
  '#.##.#.##.########.##.#.##.#', // 24
  '#......##....P ....##......#', // 25
  '#.##.#.##.##.##.##.##.#.##.#', // 26
  '#.##.#.#####.##.#####.#.##.#', // 27
  '#.##.#.#####.##.#####.#.##.#', // 28
  '#o...........##...........o#', // 29
  '############################', // 30
];

// World 4 (Haunted Maze) Map B — teleporter pair B verified open
const HAUNTED_MAP_B: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.###.###.#.####.#.###.###.#', // 2
  '#..##.###.#.####.#.###.##..#', // 3
  '#.###........##........###.#', // 4
  '#.###.##.##########.##.###.#', // 5
  '#.###.##.##########.##.###.#', // 6
  '#.###.##.##########.##.###.#', // 7
  '#............##............#', // 8
  '#.###.##.##.####.##.##.###.#', // 9
  '#.###.##.##.####.##.##.###.#', // 10
  '#.###.##.          .##.###.#', // 11
  '#####.### ###--### ###.#####', // 12
  '#####.### #      # ###.#####', // 13
  'T     ... # GGGG # ...     T', // 14
  '#####.### #      # ###.#####', // 15
  '#####.### ######## ###.#####', // 16
  '#.###.##.    F     .##.###.#', // 17
  '#.###.##.##.####.##.##.###.#', // 18
  '#.###.##.##.####.##.##.###.#', // 19
  '#.###.##.##.####.##.##.###.#', // 20
  '#............##............#', // 21
  '#.######.##.####.##.######.#', // 22
  '#.######.##.####.##.######.#', // 23
  '#.....##.....P .....##.....#', // 24
  '#.###.#####.####.#####.###.#', // 25
  '#.###.#####.####.#####.###.#', // 26
  '#.###........##........###.#', // 27
  '#.###.##.##.####.##.##.###.#', // 28
  '#o........................o#', // 29
  '############################', // 30
];

// World 5 (Jungle Temple) Map A — moving walls A verified open
const JUNGLE_MAP_A: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.##.#.########.#.##.##.#', // 2
  '#.##.#..#.########.#..#.##.#', // 3
  '#....##..............##....#', // 4
  '#.#####.#.##.##.##.#.#####.#', // 5
  '#.##.##.#.##.##.##.#.##.##.#', // 6
  '#............##............#', // 7
  '#.##.##.#.##.##.##.#.##.##.#', // 8
  '#.##....................##.#', // 9
  '#.##.##.#.##.##.##.#.##.##.#', // 10
  '#.##.##.#          #.##.##.#', // 11
  '#######.# ###--### #.#######', // 12
  '#######.# #      # #.#######', // 13
  'T     ... # GGGG # ...     T', // 14
  '#######.# #      # #.#######', // 15
  '#######.# ######## #.#######', // 16
  '#.#..##.#    F     #.##..#.#', // 17
  '#.##.##.#.##.##.##.#.##.##.#', // 18
  '#..........................#', // 19
  '#.##.##.####.##.####.##.##.#', // 20
  '#.##.##.####.##.####.##.##.#', // 21
  '#.......#....##....#.......#', // 22
  '#.##.##.#.##.##.##.#.##.##.#', // 23
  '#.##.##.#.##.##.##.#.##.##.#', // 24
  '#.##.........P .........##.#', // 25
  '#.#####.#.########.#.#####.#', // 26
  '#.#####.#.########.#.#####.#', // 27
  '#.#####.#.########.#.#####.#', // 28
  '#o...........##...........o#', // 29
  '############################', // 30
];

// World 5 (Jungle Temple) Map B — moving walls B verified open
const JUNGLE_MAP_B: string[] = [
  '############################', // 0
  '#o........................o#', // 1
  '#.###.###.##.##.##.###.###.#', // 2
  '#.###........##........###.#', // 3
  '#.###.######.##.######.###.#', // 4
  '#.###.######.##.######.###.#', // 5
  '#.....###..........###.....#', // 6
  '#.###.###.########.###.###.#', // 7
  '#.###.###.########.###.###.#', // 8
  '#............##............#', // 9
  '#.###.###.##.##.##.###.###.#', // 10
  '#.###.###          ###.###.#', // 11
  '#####.### ###--### ###.#####', // 12
  '#####.### #      # ###.#####', // 13
  'T     ... # GGGG # ...     T', // 14
  '#####.### #      # ###.#####', // 15
  '#####..#. ######## .#..#####', // 16
  '#.###.###    F     ###.###.#', // 17
  '#..##.###.##.##.##.###.##..#', // 18
  '#.###.###.##.##.##.###.###.#', // 19
  '#............##............#', // 20
  '#.###.###.##.##.##.###.###.#', // 21
  '#.###.###.##.##.##.###.###.#', // 22
  '#.........########.........#', // 23
  '#.#######.##.##.##.#######.#', // 24
  '#.#######.##.##.##.#######.#', // 25
  '#.###........##........###.#', // 26
  '#.###.######.##.######.###.#', // 27
  '#.###.######.##.######.###.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// World 6 (Chaos Dimension) Map A — teleporters A + moving walls verified open
const CHAOS_MAP_A: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.#.###.#.##.##.##.#.###.#.#', // 2
  '#.#####.#.##.##.##.#.#####.#', // 3
  '#.#####.#.##.##.##.#.#####.#', // 4
  '#.......#....##....#.......#', // 5
  '#.##.##.#.########.#.##.##.#', // 6
  '#.##.##.#.########.#.##.##.#', // 7
  '#.#......................#.#', // 8
  '#.##.##.#.##.##.##.#.##.##.#', // 9
  '#.##.##.#.##.##.##.#.##.##.#', // 10
  '#.##.##.#          #.##.##.#', // 11
  '#######.# ###--### #.#######', // 12
  '#######.# #      # #.#######', // 13
  'T     ... # GGGG # ...     T', // 14
  '#######.# #      # #.#######', // 15
  '#######.# ######## #.#######', // 16
  '#.##.##.#    F     #.##.##.#', // 17
  '#.##.#..#.##.##.##.#..#.##.#', // 18
  '#.##.##.#.##.##.##.#.##.##.#', // 19
  '#.##.##.#.##.##.##.#.##.##.#', // 20
  '#............##............#', // 21
  '#.#####.#.########.#.#####.#', // 22
  '#.#####.#.########.#.#####.#', // 23
  '#.#####.#.########.#.#####.#', // 24
  '#.##....................##.#', // 25
  '#.##.##.####.##.####.##.##.#', // 26
  '#.........########.........#', // 27
  '#.##.##.#.##.##.##.#.##.##.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];

// World 6 (Chaos Dimension) Map B — teleporters B + moving walls verified open
const CHAOS_MAP_B: string[] = [
  '############################', // 0
  '#o...........##...........o#', // 1
  '#.##.##.####.##.####.##.##.#', // 2
  '#.##.##.####.##.####.##.##.#', // 3
  '#....##..............##....#', // 4
  '#.#####.#.########.#.#####.#', // 5
  '#.#####.#.########.#.#####.#', // 6
  '#.#####.#.########.#.#####.#', // 7
  '#..........######..........#', // 8
  '#.##.##.#.##.##.##.#.##.##.#', // 9
  '#.##.##.#.##.##.##.#.##.##.#', // 10
  '#.##.##.#          #.##.##.#', // 11
  '#######.# ###--### #.#######', // 12
  '#######.# #      # #.#######', // 13
  'T     ... # GGGG # ...     T', // 14
  '#######.# #      # #.#######', // 15
  '#######.# ######## #.#######', // 16
  '#.##.##.#    F     #.##.##.#', // 17
  '#.##.##.#.##.##.##.#.##.##.#', // 18
  '#.##.##.#.##.##.##.#.##.##.#', // 19
  '#.##.##.#.##.##.##.#.##.##.#', // 20
  '#............##............#', // 21
  '#.##.##.####.##.####.##.##.#', // 22
  '#.#..##.####.##.####.##..#.#', // 23
  '#.##.........##.........##.#', // 24
  '#.#####.#.########.#.#####.#', // 25
  '#.####..#.########.#..####.#', // 26
  '#....##..............##....#', // 27
  '#.##.##.#.##.##.##.#.##.##.#', // 28
  '#o...........P ...........o#', // 29
  '############################', // 30
];


// Reusable teleporter pairs placed in verified open corridor tiles
const TELEPORTERS_A: TeleporterPair[] = [
  { a: { col: 1, row: 5 }, b: { col: 26, row: 25 }, color: '#C084FC' },
  { a: { col: 26, row: 5 }, b: { col: 1, row: 25 }, color: '#38BDF8' },
];

const TELEPORTERS_B: TeleporterPair[] = [
  { a: { col: 1, row: 8 }, b: { col: 26, row: 21 }, color: '#C084FC' },
  { a: { col: 26, row: 8 }, b: { col: 1, row: 21 }, color: '#34D399' },
];

// Reusable moving wall slots placed strictly on verified open non-pellet-blocking corridor junctions
const MOVING_WALLS_A: MovingWallSlot[] = [
  { col: 7, row: 12, group: 0 },
  { col: 20, row: 12, group: 0 },
  { col: 7, row: 18, group: 1 },
  { col: 20, row: 18, group: 1 },
];

const MOVING_WALLS_B: MovingWallSlot[] = [
  { col: 5, row: 9, group: 0 },
  { col: 22, row: 9, group: 0 },
  { col: 5, row: 20, group: 1 },
  { col: 22, row: 20, group: 1 },
];

const MOVING_WALLS_CHAOS: MovingWallSlot[] = [
  { col: 7, row: 12, group: 0 },
  { col: 20, row: 12, group: 0 },
  { col: 7, row: 21, group: 1 },
  { col: 20, row: 21, group: 1 },
];

function buildMaze(
  id: string,
  name: string,
  worldId: WorldId,
  layout: string[],
  extras?: {
    iceRows?: number[];
    teleporters?: TeleporterPair[];
    movingWalls?: MovingWallSlot[];
  },
): RawMazeDefinition {
  const world = WORLD_THEMES[worldId];
  return {
    id,
    name,
    wallColor: world.wallColor,
    wallGlow: world.wallGlow,
    floorTint: world.floorTint,
    layout,
    centerOnSingleTile: true,
    iceRows: extras?.iceRows,
    teleporters: extras?.teleporters,
    movingWalls: extras?.movingWalls,
  };
}

export const ADVENTURE_LEVELS: AdventureLevelDefinition[] = [
  // ===== WORLD 1: Classic Maze (Levels 1–5, exact JSON maps 1–5) =====
  {
    id: 1,
    name: 'First Chomp',
    worldId: 1,
    mechanic: 'classic',
    fruitType: 'cherry',
    fruitBehavior: 'STATIC',
    fruitSpeed: 0,
    fruitFleeSpeed: 0,
    fruitLifetime: 10,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.0,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Basisdoolhof met klassieke kersen',
    maze: buildMaze('adv-1', 'First Chomp', 1, MAP_01),
  },
  {
    id: 2,
    name: 'Strawberry Run',
    worldId: 1,
    mechanic: 'classic',
    fruitType: 'strawberry',
    fruitBehavior: 'STATIC',
    fruitSpeed: 0,
    fruitFleeSpeed: 0,
    fruitLifetime: 10,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.055,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Snellere spoken en aardbeienbonus',
    maze: buildMaze('adv-2', 'Strawberry Run', 1, MAP_02),
  },
  {
    id: 3,
    name: 'Orange Surprise',
    worldId: 1,
    mechanic: 'wandering_fruit',
    fruitType: 'orange',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 74,
    fruitFleeSpeed: 90,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.11,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Eerste rondzwervende sinaasappel',
    maze: buildMaze('adv-3', 'Orange Surprise', 1, MAP_03),
  },
  {
    id: 4,
    name: 'Apple Chase',
    worldId: 1,
    mechanic: 'wandering_fruit',
    fruitType: 'apple',
    fruitBehavior: 'FLEEING',
    fruitSpeed: 77,
    fruitFleeSpeed: 94,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.165,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'De appel vlucht zodra je dichtbij komt',
    maze: buildMaze('adv-4', 'Apple Chase', 1, MAP_04),
  },
  {
    id: 5,
    name: 'Fruit Frenzy',
    worldId: 1,
    mechanic: 'wandering_fruit',
    fruitType: 'melon',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 80,
    fruitFleeSpeed: 98,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.22,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'FRUIT_FRENZY',
    challengeFruitTarget: 5,
    challengeTimeLimitSec: 90,
    description: 'Fruit Challenge: verzamel 5 fruitsoorten in 90 sec',
    maze: buildMaze('adv-5', 'Fruit Frenzy', 1, MAP_05),
  },

  // ===== WORLD 2: Fruit Garden (Levels 6–10, exact JSON maps 6–10) =====
  {
    id: 6,
    name: 'Garden Entrance',
    worldId: 2,
    mechanic: 'wandering_fruit',
    fruitType: 'cherry',
    secondaryFruitType: 'strawberry',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 83,
    fruitFleeSpeed: 100,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.275,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Kleurrijke tuin met kers & aardbei',
    maze: buildMaze('adv-6', 'Garden Entrance', 2, MAP_06),
  },
  {
    id: 7,
    name: 'Moving Treats',
    worldId: 2,
    mechanic: 'wandering_fruit',
    fruitType: 'orange',
    secondaryFruitType: 'apple',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 86,
    fruitFleeSpeed: 104,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.33,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Meerdere bewegende fruitsoorten tegelijk',
    maze: buildMaze('adv-7', 'Moving Treats', 2, MAP_07),
  },
  {
    id: 8,
    name: 'Golden Hunt',
    worldId: 2,
    mechanic: 'wandering_fruit',
    fruitType: 'golden',
    fruitBehavior: 'FLEEING',
    fruitSpeed: 110,
    fruitFleeSpeed: 122,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.385,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Zeldzaam Golden Fruit met dubbele punten',
    maze: buildMaze('adv-8', 'Golden Hunt', 2, MAP_08),
  },
  {
    id: 9,
    name: 'Fruit Escape',
    worldId: 2,
    mechanic: 'wandering_fruit',
    fruitType: 'apple',
    secondaryFruitType: 'melon',
    fruitBehavior: 'FLEEING',
    fruitSpeed: 92,
    fruitFleeSpeed: 108,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.44,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Slim vluchtend fruit vermijdt doodlopende gangen',
    maze: buildMaze('adv-9', 'Fruit Escape', 2, MAP_09),
  },
  {
    id: 10,
    name: 'Fruit King',
    worldId: 2,
    mechanic: 'wandering_fruit',
    fruitType: 'golden',
    fruitBehavior: 'FLEEING',
    fruitSpeed: 110,
    fruitFleeSpeed: 122,
    fruitLifetime: 30,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.495,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'FRUIT_KING',
    challengeFruitTarget: 1,
    challengeTimeLimitSec: 30,
    description: 'Pak eerst alle pellets, vang daarna de Fruit King in 30 sec',
    maze: buildMaze('adv-10', 'Fruit King', 2, MAP_10),
  },

  // ===== WORLD 3: Frozen Maze (Levels 11–15, slippery ice corridors) =====
  {
    id: 11,
    name: 'Frost Lane',
    worldId: 3,
    mechanic: 'ice',
    fruitType: 'galaxian',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 74,
    fruitFleeSpeed: 98,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.2,
    invisibilityEnabled: false,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Gladde ijsgangen geven extra snelheid en drift',
    maze: buildMaze('adv-11', 'Frost Lane', 3, FROZEN_MAP_A, { iceRows: [1, 6, 12, 21, 28] }),
  },
  {
    id: 12,
    name: 'Crystal Bell',
    worldId: 3,
    mechanic: 'ice',
    fruitType: 'bell',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 78,
    fruitFleeSpeed: 102,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.23,
    invisibilityEnabled: false,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'De Bel verschijnt vanaf level 12 (3.000 pts)',
    maze: buildMaze('adv-12', 'Crystal Bell', 3, FROZEN_MAP_B, { iceRows: [5, 8, 12, 18, 25] }),
  },
  {
    id: 13,
    name: 'Slipstream',
    worldId: 3,
    mechanic: 'ice',
    fruitType: 'bell',
    secondaryFruitType: 'melon',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 80,
    fruitFleeSpeed: 106,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.26,
    invisibilityEnabled: false,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Lange ijsbanen met dubbele fruitspawns',
    maze: buildMaze('adv-13', 'Slipstream', 3, FROZEN_MAP_A, { iceRows: [1, 4, 9, 12, 18, 21, 25, 29] }),
  },
  {
    id: 14,
    name: 'Blizzard Drift',
    worldId: 3,
    mechanic: 'ice',
    fruitType: 'bell',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 82,
    fruitFleeSpeed: 110,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.29,
    invisibilityEnabled: false,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Snelle ijsachtervolgingen met zeldzaam goud',
    maze: buildMaze('adv-14', 'Blizzard Drift', 3, FROZEN_MAP_B, { iceRows: [1, 5, 8, 12, 18, 21, 25, 28] }),
  },
  {
    id: 15,
    name: 'Glacial Frenzy',
    worldId: 3,
    mechanic: 'ice',
    fruitType: 'bell',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 84,
    fruitFleeSpeed: 108,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.28,
    invisibilityEnabled: false,
    iceEnabled: true,
    challengeKind: 'FRUIT_FRENZY',
    challengeFruitTarget: 5,
    challengeTimeLimitSec: 85,
    description: 'Fruit Challenge op ijs: 5 fruitsoorten in 85 sec',
    maze: buildMaze('adv-15', 'Glacial Frenzy', 3, FROZEN_MAP_A, { iceRows: [1, 6, 12, 18, 21, 25, 28] }),
  },

  // ===== WORLD 4: Haunted Maze (Levels 16–20, teleporters & invisible ghosts) =====
  {
    id: 16,
    name: 'Phantom Gate',
    worldId: 4,
    mechanic: 'haunted',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 80,
    fruitFleeSpeed: 106,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.24,
    invisibilityEnabled: true,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Teleporters en spoken die tijdelijk vervagen + Sleutel (5.000 pts)',
    maze: buildMaze('adv-16', 'Phantom Gate', 4, HAUNTED_MAP_A, { teleporters: TELEPORTERS_A }),
  },
  {
    id: 17,
    name: 'Spectral Warp',
    worldId: 4,
    mechanic: 'haunted',
    fruitType: 'key',
    secondaryFruitType: 'bell',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 82,
    fruitFleeSpeed: 108,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.27,
    invisibilityEnabled: true,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Gebruik de portalen om spoken af te schudden',
    maze: buildMaze('adv-17', 'Spectral Warp', 4, HAUNTED_MAP_B, { teleporters: TELEPORTERS_B }),
  },
  {
    id: 18,
    name: 'Shadow Key',
    worldId: 4,
    mechanic: 'haunted',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 86,
    fruitFleeSpeed: 112,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.3,
    invisibilityEnabled: true,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Vervagende spoken en een zeldzame gouden bonus',
    maze: buildMaze('adv-18', 'Shadow Key', 4, HAUNTED_MAP_A, { teleporters: TELEPORTERS_A }),
  },
  {
    id: 19,
    name: 'Cursed Mirrors',
    worldId: 4,
    mechanic: 'haunted',
    fruitType: 'key',
    secondaryFruitType: 'galaxian',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 88,
    fruitFleeSpeed: 114,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.32,
    invisibilityEnabled: true,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Dubbel vluchtend fruit in een spookachtig portaaldoolhof',
    maze: buildMaze('adv-19', 'Cursed Mirrors', 4, HAUNTED_MAP_B, { teleporters: TELEPORTERS_B }),
  },
  {
    id: 20,
    name: 'Phantom King',
    worldId: 4,
    mechanic: 'haunted',
    fruitType: 'golden',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 92,
    fruitFleeSpeed: 118,
    fruitLifetime: 30,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.32,
    invisibilityEnabled: true,
    iceEnabled: false,
    challengeKind: 'FRUIT_KING',
    challengeFruitTarget: 1,
    challengeTimeLimitSec: 30,
    description: 'Spookhuis einduitdaging: ruim pellets op & vang de Koning in 30 sec',
    maze: buildMaze('adv-20', 'Phantom King', 4, HAUNTED_MAP_A, { teleporters: TELEPORTERS_A }),
  },

  // ===== WORLD 5: Jungle Maze (Levels 21–25, moving walls) =====
  {
    id: 21,
    name: 'Vine Gates',
    worldId: 5,
    mechanic: 'moving_walls',
    fruitType: 'melon',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 82,
    fruitFleeSpeed: 108,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.28,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Bewegende muren openen en sluiten op een ritme',
    maze: buildMaze('adv-21', 'Vine Gates', 5, JUNGLE_MAP_A, { movingWalls: MOVING_WALLS_A }),
  },
  {
    id: 22,
    name: 'Canopy Shift',
    worldId: 5,
    mechanic: 'moving_walls',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 84,
    fruitFleeSpeed: 110,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.31,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Let op de knipperende liaanpoorten voordat ze sluiten',
    maze: buildMaze('adv-22', 'Canopy Shift', 5, JUNGLE_MAP_B, { movingWalls: MOVING_WALLS_B }),
  },
  {
    id: 23,
    name: 'Temple Trap',
    worldId: 5,
    mechanic: 'moving_walls',
    fruitType: 'bell',
    secondaryFruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 86,
    fruitFleeSpeed: 114,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.34,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Sluit vluchtend fruit in achter bewegende tempelmuren',
    maze: buildMaze('adv-23', 'Temple Trap', 5, JUNGLE_MAP_A, { movingWalls: MOVING_WALLS_A }),
  },
  {
    id: 24,
    name: 'Emerald Labyrinth',
    worldId: 5,
    mechanic: 'moving_walls',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 88,
    fruitFleeSpeed: 116,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.36,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Hoog tempo met dynamische doorgangen',
    maze: buildMaze('adv-24', 'Emerald Labyrinth', 5, JUNGLE_MAP_B, { movingWalls: MOVING_WALLS_B }),
  },
  {
    id: 25,
    name: 'Jungle Rush',
    worldId: 5,
    mechanic: 'moving_walls',
    fruitType: 'key',
    fruitBehavior: 'WANDERING',
    fruitSpeed: 90,
    fruitFleeSpeed: 114,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.35,
    invisibilityEnabled: false,
    iceEnabled: false,
    challengeKind: 'FRUIT_FRENZY',
    challengeFruitTarget: 6,
    challengeTimeLimitSec: 95,
    description: 'Jungle Challenge: verzamel 6 fruitsoorten in 95 sec',
    maze: buildMaze('adv-25', 'Jungle Rush', 5, JUNGLE_MAP_A, { movingWalls: MOVING_WALLS_A }),
  },

  // ===== WORLD 6: Chaos Maze (Levels 26–30, all mechanics combined) =====
  {
    id: 26,
    name: 'Neon Fracture',
    worldId: 6,
    mechanic: 'chaos',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 88,
    fruitFleeSpeed: 114,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.34,
    invisibilityEnabled: true,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'IJs, teleporters, spoken & bewegende muren samen',
    maze: buildMaze('adv-26', 'Neon Fracture', 6, CHAOS_MAP_A, {
      iceRows: [4, 12, 21],
      teleporters: TELEPORTERS_A,
      movingWalls: MOVING_WALLS_CHAOS,
    }),
  },
  {
    id: 27,
    name: 'Hyper Drift',
    worldId: 6,
    mechanic: 'chaos',
    fruitType: 'key',
    secondaryFruitType: 'bell',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 90,
    fruitFleeSpeed: 116,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: false,
    ghostSpeedMultiplier: 1.37,
    invisibilityEnabled: true,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Snelle chaos met dubbele fruitbeloningen',
    maze: buildMaze('adv-27', 'Hyper Drift', 6, CHAOS_MAP_B, {
      iceRows: [1, 8, 18, 28],
      teleporters: TELEPORTERS_B,
      movingWalls: MOVING_WALLS_CHAOS,
    }),
  },
  {
    id: 28,
    name: 'Quantum Ghost',
    worldId: 6,
    mechanic: 'chaos',
    fruitType: 'key',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 92,
    fruitFleeSpeed: 118,
    fruitLifetime: 20,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.4,
    invisibilityEnabled: true,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Alle mechanics op topsnelheid met gouden bonusfruit',
    maze: buildMaze('adv-28', 'Quantum Ghost', 6, CHAOS_MAP_A, {
      iceRows: [1, 6, 12, 21, 27],
      teleporters: TELEPORTERS_A,
      movingWalls: MOVING_WALLS_CHAOS,
    }),
  },
  {
    id: 29,
    name: 'Final Approach',
    worldId: 6,
    mechanic: 'chaos',
    fruitType: 'key',
    secondaryFruitType: 'galaxian',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 94,
    fruitFleeSpeed: 120,
    fruitLifetime: 20,
    allowMultiFruit: true,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.42,
    invisibilityEnabled: true,
    iceEnabled: true,
    challengeKind: 'NONE',
    challengeFruitTarget: 0,
    challengeTimeLimitSec: 0,
    description: 'Laatste test voor de ultieme Chaos Crown',
    maze: buildMaze('adv-29', 'Final Approach', 6, CHAOS_MAP_B, {
      iceRows: [1, 5, 11, 18, 26],
      teleporters: TELEPORTERS_B,
      movingWalls: MOVING_WALLS_CHAOS,
    }),
  },
  {
    id: 30,
    name: 'Chaos Crown',
    worldId: 6,
    mechanic: 'chaos',
    fruitType: 'golden',
    fruitBehavior: 'SMART_ESCAPE',
    fruitSpeed: 96,
    fruitFleeSpeed: 122,
    fruitLifetime: 30,
    allowMultiFruit: false,
    hasGoldenBonus: true,
    ghostSpeedMultiplier: 1.4,
    invisibilityEnabled: true,
    iceEnabled: true,
    challengeKind: 'FRUIT_KING',
    challengeFruitTarget: 1,
    challengeTimeLimitSec: 30,
    description: 'Finale: versla alle mechanics & vang de Chaos Crown in 30 sec',
    maze: buildMaze('adv-30', 'Chaos Crown', 6, CHAOS_MAP_A, {
      iceRows: [4, 12, 21, 27],
      teleporters: TELEPORTERS_A,
      movingWalls: MOVING_WALLS_CHAOS,
    }),
  },
];

export function getAdventureLevel(levelId: number): AdventureLevelDefinition {
  const clamped = Math.max(1, Math.min(ADVENTURE_LEVELS.length, Math.floor(levelId)));
  return ADVENTURE_LEVELS[clamped - 1];
}

export function getLevelsForWorld(worldId: WorldId): AdventureLevelDefinition[] {
  return ADVENTURE_LEVELS.filter((lvl) => lvl.worldId === worldId);
}
