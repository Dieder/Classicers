import { createSeededRng, getDailySeed, shuffleWithRng } from './rng';
import { analyzeComplexity, findSolutions } from './solver';
import {
  CIRCLE_DEFINITIONS,
  DIFFICULTY_CONFIG,
  GENERATOR_VERSION,
  REGION_META,
  type SukoCircleSum,
  type SukoDifficulty,
  type SukoPuzzle,
  type SukoRegion,
} from './types';

// Orthogonal neighbors in a 3x3 grid
const GRID_NEIGHBORS: number[][] = [
  [1, 3], // 0
  [0, 2, 4], // 1
  [1, 5], // 2
  [0, 4, 6], // 3
  [1, 3, 5, 7], // 4
  [2, 4, 8], // 5
  [3, 7], // 6
  [4, 6, 8], // 7
  [5, 7], // 8
];

// Generate 3 nonempty connected regions partitioning indices 0..8
function generateConnectedRegions(rng: () => number, preferBalanced: boolean): Array<0 | 1 | 2> {
  // Region size templates (must sum to 9)
  const templates: Array<[number, number, number]> = preferBalanced
    ? [
        [3, 3, 3],
        [3, 3, 3],
        [2, 3, 4],
      ]
    : [
        [3, 3, 3],
        [2, 3, 4],
        [2, 4, 3],
        [4, 3, 2],
        [2, 2, 5],
      ];

  for (let attempt = 0; attempt < 80; attempt++) {
    const sizes = shuffleWithRng(templates[Math.floor(rng() * templates.length)], rng);
    const assigned: Array<number> = new Array(9).fill(-1);
    const cellsByRegion: number[][] = [[], [], []];

    let failed = false;
    for (let reg = 0; reg < 3; reg++) {
      const targetSize = sizes[reg];
      const unassigned = [];
      for (let i = 0; i < 9; i++) {
        if (assigned[i] === -1) unassigned.push(i);
      }
      if (unassigned.length < targetSize) {
        failed = true;
        break;
      }

      const start = unassigned[Math.floor(rng() * unassigned.length)];
      assigned[start] = reg;
      cellsByRegion[reg].push(start);

      while (cellsByRegion[reg].length < targetSize) {
        const frontier = new Set<number>();
        for (const c of cellsByRegion[reg]) {
          for (const nb of GRID_NEIGHBORS[c]) {
            if (assigned[nb] === -1) frontier.add(nb);
          }
        }
        if (frontier.size === 0) {
          failed = true;
          break;
        }
        const options = Array.from(frontier);
        const pick = options[Math.floor(rng() * options.length)];
        assigned[pick] = reg;
        cellsByRegion[reg].push(pick);
      }
      if (failed) break;
    }

    if (!failed && assigned.every((v) => v !== -1)) {
      return assigned as Array<0 | 1 | 2>;
    }
  }

  // Fallback classic 3-row stripes (always connected and valid)
  return [0, 0, 0, 1, 1, 1, 2, 2, 2];
}

function buildCluesFromSolution(
  solution: number[],
  regionMap: Array<0 | 1 | 2>
): { circleSums: SukoCircleSum[]; regions: SukoRegion[] } {
  const circleSums: SukoCircleSum[] = CIRCLE_DEFINITIONS.map((def) => ({
    position: def.id,
    target: def.cells.reduce((sum, idx) => sum + solution[idx], 0),
  }));

  const regions: SukoRegion[] = ([0, 1, 2] as const).map((regId) => {
    const cells: number[] = [];
    let target = 0;
    for (let i = 0; i < 9; i++) {
      if (regionMap[i] === regId) {
        cells.push(i);
        target += solution[i];
      }
    }
    const meta = REGION_META[regId];
    return {
      id: regId,
      name: meta.name,
      symbol: meta.symbol,
      color: meta.swatch,
      target,
      cells,
    };
  });

  return { circleSums, regions };
}

function buildCandidatePuzzle(
  difficulty: SukoDifficulty,
  seed: number,
  dailyDate?: string,
  ignoreComplexityWindow = false
): SukoPuzzle | null {
  const rng = createSeededRng(seed);
  const cfg = DIFFICULTY_CONFIG[difficulty];

  const solution = shuffleWithRng([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  const preferBalanced = difficulty === 'BEGINNER' || difficulty === 'EASY';
  const regionMap = generateConnectedRegions(rng, preferBalanced);
  const { circleSums, regions } = buildCluesFromSolution(solution, regionMap);

  const givens: Array<number | null> = new Array(9).fill(null);
  if (cfg.startingNumbers > 0) {
    const indices = shuffleWithRng([0, 1, 2, 3, 4, 5, 6, 7, 8], rng);
    for (let i = 0; i < cfg.startingNumbers; i++) {
      const idx = indices[i];
      givens[idx] = solution[idx];
    }
  }

  // Must have EXACTLY ONE valid solution
  const sols = findSolutions({ circleSums, regions }, givens, 2);
  if (sols.length !== 1) return null;

  const complexity = analyzeComplexity({ circleSums, regions, givens, solution });

  if (!ignoreComplexityWindow) {
    if (complexity.score < cfg.minComplexityScore || complexity.score > cfg.maxComplexityScore) {
      return null;
    }
  }

  return {
    id: dailyDate
      ? `daily-${dailyDate}-${difficulty.toLowerCase()}`
      : `suko-${difficulty.toLowerCase()}-${seed.toString(36)}`,
    difficulty,
    size: 3,
    seed,
    generatorVersion: GENERATOR_VERSION,
    dailyDate,
    givens,
    solution,
    regionMap,
    circleSums,
    regions,
    complexity,
  };
}

export interface GeneratePuzzleOptions {
  difficulty: SukoDifficulty;
  seed?: number;
  dailyDate?: string;
  excludeIds?: Set<string>;
  maxAttempts?: number;
}

export function generateSukoPuzzle(options: GeneratePuzzleOptions): SukoPuzzle {
  const {
    difficulty,
    seed = Math.floor(Math.random() * 2_000_000_000) + 1,
    dailyDate,
    excludeIds,
    maxAttempts = 450,
  } = options;

  // Phase 1: Try matching both strict uniqueness AND logical complexity window
  for (let i = 0; i < maxAttempts; i++) {
    const attemptSeed = (seed + Math.imul(i, 2654435761)) >>> 0;
    const candidate = buildCandidatePuzzle(difficulty, attemptSeed, dailyDate, false);
    if (candidate && (!excludeIds || !excludeIds.has(candidate.id))) {
      return candidate;
    }
  }

  // Phase 2: Relax complexity window while keeping strict uniqueness guaranteed
  for (let i = 0; i < 600; i++) {
    const attemptSeed = (seed + Math.imul(i + maxAttempts, 2246822519)) >>> 0;
    const candidate = buildCandidatePuzzle(difficulty, attemptSeed, dailyDate, true);
    if (candidate) {
      return candidate;
    }
  }

  // Guaranteed deterministic fallback (pre-searched unique seeds per difficulty)
  const fallbackSeed = getDailySeed('2026-01-01', difficulty, GENERATOR_VERSION);
  for (let i = 0; i < 2000; i++) {
    const attemptSeed = (fallbackSeed + Math.imul(i, 2654435761)) >>> 0;
    const candidate = buildCandidatePuzzle(difficulty, attemptSeed, dailyDate, true);
    if (candidate) return candidate;
  }

  throw new Error(`Could not generate a unique Suko puzzle for difficulty ${difficulty}.`);
}

export function generateDailySukoPuzzle(dateStr: string, difficulty: SukoDifficulty): SukoPuzzle {
  const seed = getDailySeed(dateStr, difficulty, GENERATOR_VERSION);
  return generateSukoPuzzle({
    difficulty,
    seed,
    dailyDate: dateStr,
    maxAttempts: 300,
  });
}

export function verifyRegionConnectivity(regionMap: Array<0 | 1 | 2>): boolean {
  for (const regId of [0, 1, 2] as const) {
    const cells: number[] = [];
    for (let i = 0; i < 9; i++) {
      if (regionMap[i] === regId) cells.push(i);
    }
    if (cells.length === 0) return false;
    const cellSet = new Set(cells);
    const visited = new Set<number>([cells[0]]);
    const queue = [cells[0]];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of GRID_NEIGHBORS[cur]) {
        if (cellSet.has(nb) && !visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    if (visited.size !== cells.length) return false;
  }
  return true;
}
