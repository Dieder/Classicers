import { findWordsOnBoard, type BookwormDictionary } from './dictionary';
import { hashStringToSeed, type SeededRng } from './rng';
import {
  DIFFICULTY_CONFIGS,
  GRID_COLS,
  GRID_ROWS,
  LANGUAGE_CONFIGS,
  MAX_TILE_MULTIPLIER,
  POWERUP_ORDER,
  TILE_TYPE_META,
  type BookwormDifficulty,
  type BookwormLanguage,
  type BookwormMode,
  type BookwormTileType,
  type BurningKind,
  type DailyObjective,
  type PowerUpType,
  type TileData,
} from './types';

let tileSeq = 1;

export function makeTileId(prefix = 't'): string {
  tileSeq += 1;
  return `${prefix}-${tileSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

export function pickWeightedLetter(
  language: BookwormLanguage,
  rng: SeededRng,
  vowelBoost = 1,
): string {
  const weights = LANGUAGE_CONFIGS[language].weights;
  const vowels = new Set(['A', 'E', 'I', 'O', 'U']);
  let total = 0;
  const entries = Object.entries(weights).map(([ch, w]) => {
    const adj = vowels.has(ch) ? w * vowelBoost : w;
    total += adj;
    return [ch, adj] as const;
  });
  let r = rng.next() * total;
  for (const [ch, w] of entries) {
    r -= w;
    if (r <= 0) return ch;
  }
  return 'E';
}

export function getLetterValue(letter: string, language: BookwormLanguage): number {
  return LANGUAGE_CONFIGS[language].values[letter.toUpperCase()] ?? 1;
}

/**
 * Maps a tile's Scrabble-like letter scarcity value to yellow dot count (0..4).
 */
export function getScarcityDotCount(baseValue: number): number {
  if (baseValue >= 8) return 4;
  if (baseValue >= 4) return 3;
  if (baseValue >= 3) return 2;
  if (baseValue === 2) return 1;
  return 0;
}

export function createTile(
  letter: string,
  row: number,
  column: number,
  language: BookwormLanguage,
  type: BookwormTileType = 'NORMAL',
  graceTurns = 3,
  burningKind?: BurningKind,
): TileData {
  const upper = letter.toUpperCase();
  const isBurning = type === 'BURNING';
  return {
    id: makeTileId(),
    letter: upper,
    row,
    column,
    type,
    baseValue: getLetterValue(upper, language),
    multiplier: TILE_TYPE_META[type].multiplier,
    selected: false,
    burning: isBurning,
    burningKind: isBurning ? (burningKind ?? 'RED') : undefined,
    dangerLevel: isBurning ? 1 : 0,
    remainingTurns: isBurning ? graceTurns : 0,
  };
}

export function isAdjacent(
  a: { row: number; col: number },
  b: { row: number; col: number },
): boolean {
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  return dr <= 1 && dc <= 1 && !(dr === 0 && dc === 0);
}

export function getWordLengthMultiplier(length: number): number {
  if (length >= 8) return 5;
  if (length === 7) return 4;
  if (length === 6) return 3;
  if (length === 5) return 2;
  if (length === 4) return 1.5;
  return 1;
}

export function getLevelMultiplier(level: number): number {
  return 1 + (Math.max(1, level) - 1) * 0.1;
}

/**
 * Combo multiplier: 1 -> 1x, 2 -> 1.5x, 3 -> 2x, 4 -> 2.5x, 5+ -> 3x
 */
export function getComboMultiplier(comboCount: number): number {
  if (comboCount >= 5) return 3;
  if (comboCount === 4) return 2.5;
  if (comboCount === 3) return 2;
  if (comboCount === 2) return 1.5;
  return 1;
}

/**
 * Time Attack / Survival progressive difficulty profile.
 */
export function getProgressiveParams(level: number): {
  hintBaseDelay: number;
  timeRewardFactor: number;
  burningFactor: number;
} {
  if (level <= 3) return { hintBaseDelay: 7, timeRewardFactor: 1.0, burningFactor: 0.7 };
  if (level <= 6) return { hintBaseDelay: 9, timeRewardFactor: 1.0, burningFactor: 1.0 };
  if (level <= 10) return { hintBaseDelay: 11, timeRewardFactor: 0.8, burningFactor: 1.35 };
  if (level <= 15) return { hintBaseDelay: 13, timeRewardFactor: 0.7, burningFactor: 1.7 };
  return { hintBaseDelay: 15, timeRewardFactor: 0.6, burningFactor: 2.1 };
}

/**
 * Time reward for a valid word scaled by level progress.
 */
export function getExtraSecondsForWord(wordLength: number, level: number): number {
  let base = 0;
  if (wordLength >= 8) base = 12;
  else if (wordLength === 7) base = 8;
  else if (wordLength === 6) base = 5;
  else if (wordLength === 5) base = 3;
  else if (wordLength === 4) base = 1;
  if (base === 0) return 0;
  return Math.max(1, Math.round(base * getProgressiveParams(level).timeRewardFactor));
}

export function calculateWordScore(
  tiles: TileData[],
  level: number,
  options?: { comboCount?: number; doubleScoreActive?: boolean; isBonusWord?: boolean },
): {
  total: number;
  letterSum: number;
  lengthMult: number;
  tileMult: number;
  levelMult: number;
  comboMult: number;
  bonusWordMult: number;
} {
  let letterSum = 0;
  let tileMult = 1;
  for (const t of tiles) {
    letterSum += t.baseValue;
    tileMult *= t.multiplier;
  }
  tileMult = Math.min(MAX_TILE_MULTIPLIER, tileMult);
  const lengthMult = getWordLengthMultiplier(tiles.length);
  const levelMult = getLevelMultiplier(level);
  const comboMult = getComboMultiplier(options?.comboCount ?? 1);
  const doubleMult = options?.doubleScoreActive ? 2 : 1;
  const bonusWordMult = options?.isBonusWord ? 2 : 1;
  const total = Math.round(
    letterSum * lengthMult * tileMult * levelMult * comboMult * doubleMult * bonusWordMult,
  );
  return { total, letterSum, lengthMult, tileMult, levelMult, comboMult, bonusWordMult };
}

export function xpRequiredForLevel(level: number): number {
  return Math.round(1000 * Math.pow(Math.max(1, level), 1.5));
}

export function computeLevelFromScore(score: number): number {
  let level = 1;
  let threshold = 0;
  while (level < 99) {
    threshold += xpRequiredForLevel(level);
    if (score < threshold) break;
    level++;
  }
  return level;
}

export function validateWordSelection(
  board: TileData[][],
  path: Array<{ row: number; col: number }>,
  dict: BookwormDictionary,
  minLength: number,
): { valid: boolean; word: string; reason?: string } {
  if (path.length === 0) return { valid: false, word: '', reason: 'Select adjacent letters.' };

  const seen = new Set<string>();
  let word = '';
  for (let i = 0; i < path.length; i++) {
    const pos = path[i];
    if (pos.row < 0 || pos.row >= board.length || pos.col < 0 || pos.col >= board[0].length) {
      return { valid: false, word: '', reason: 'Tile out of bounds.' };
    }
    const key = `${pos.row},${pos.col}`;
    if (seen.has(key)) {
      return { valid: false, word: '', reason: 'Cannot reuse the same tile.' };
    }
    seen.add(key);
    if (i > 0 && !isAdjacent(path[i - 1], pos)) {
      return { valid: false, word: '', reason: 'Tiles must be adjacent.' };
    }
    word += board[pos.row][pos.col].letter;
  }

  if (word.length < minLength) {
    return { valid: false, word, reason: `Minimum ${minLength} letters required.` };
  }
  if (!dict.hasWord(word)) {
    return {
      valid: false,
      word,
      reason: `"${word}" is not in the ${dict.language.toUpperCase()} dictionary.`,
    };
  }
  return { valid: true, word };
}

export function generatePlayableBoard(
  language: BookwormLanguage,
  rng: SeededRng,
  dict: BookwormDictionary,
  minWordLength: number,
  options?: { rows?: number; cols?: number; initialGreenCount?: number; seedPrefix?: string },
): TileData[][] {
  const rows = options?.rows ?? GRID_ROWS;
  const cols = options?.cols ?? GRID_COLS;
  const vowels = new Set(['A', 'E', 'I', 'O', 'U']);

  let bestBoard: TileData[][] = [];
  for (let attempt = 0; attempt < 18; attempt++) {
    const board: TileData[][] = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        const ch = pickWeightedLetter(language, rng);
        const tile = createTile(ch, r, c, language, 'NORMAL');
        if (options?.seedPrefix) tile.id = `${options.seedPrefix}-${r}-${c}`;
        return tile;
      }),
    );

    let vowelCount = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (vowels.has(board[r][c].letter)) vowelCount++;
      }
    }
    const targetVowels = Math.floor(rows * cols * 0.35);
    const vowelList = ['A', 'E', 'I', 'O', 'U'];
    while (vowelCount < targetVowels) {
      const rr = rng.nextInt(rows);
      const cc = rng.nextInt(cols);
      if (!vowels.has(board[rr][cc].letter)) {
        const v = vowelList[rng.nextInt(vowelList.length)];
        board[rr][cc].letter = v;
        board[rr][cc].baseValue = getLetterValue(v, language);
        vowelCount++;
      }
    }

    bestBoard = board;
    const found = findWordsOnBoard(board, dict, minWordLength, { maxResults: 8, maxVisits: 10000 });
    if (found.length >= 4 || (attempt >= 8 && found.length >= 1)) {
      break;
    }
  }

  const greenCount = options?.initialGreenCount ?? 0;
  for (let i = 0; i < greenCount; i++) {
    const rr = rng.nextInt(rows);
    const cc = rng.nextInt(cols);
    const t = bestBoard[rr][cc];
    if (t.type === 'NORMAL') {
      t.type = 'GREEN';
      t.multiplier = TILE_TYPE_META.GREEN.multiplier;
    }
  }

  return bestBoard;
}

/**
 * Bookworm special tile rewards:
 * - 2+ Gold or Green tiles in the submitted word -> Diamond or Sapphire tile!
 * - 5+ letter word -> Gold tile
 * - Otherwise random chance of a Green bonus tile throughout the game.
 */
export function determineBonusTileType(
  wordLength: number,
  goldOrGreenCountOrUsedSpecial: number | boolean,
  difficulty: BookwormDifficulty,
  rng: SeededRng,
): BookwormTileType | null {
  const goldOrGreenCount =
    typeof goldOrGreenCountOrUsedSpecial === 'number' ? goldOrGreenCountOrUsedSpecial : 0;

  if (goldOrGreenCount >= 2) {
    const diamondChance = goldOrGreenCount >= 3 || wordLength >= 6 ? 0.65 : 0.4;
    return rng.next() < diamondChance ? 'DIAMOND' : 'SAPPHIRE';
  }
  if (wordLength >= 8) return 'DIAMOND';
  if (wordLength >= 5) return 'GOLD';
  if (rng.next() < DIFFICULTY_CONFIGS[difficulty].greenBonusChance) return 'GREEN';
  return null;
}

export function maybeAwardPowerUp(
  wordLength: number,
  comboCount: number,
  burningRemoved: number,
  level: number,
  rng: SeededRng,
): PowerUpType | null {
  if (level < 2) return null;
  if (comboCount === 5 || burningRemoved >= 3) {
    return POWERUP_ORDER[rng.nextInt(POWERUP_ORDER.length)];
  }
  if (wordLength >= 7 && rng.next() < 0.5) {
    return POWERUP_ORDER[rng.nextInt(POWERUP_ORDER.length)];
  }
  return null;
}

export function applyGravityAndRefill(
  board: TileData[][],
  removedCoords: Array<{ row: number; col: number }>,
  language: BookwormLanguage,
  rng: SeededRng,
  bonusTypeToSpawn?: BookwormTileType | null,
  vowelBoost = 1,
): { nextBoard: TileData[][]; newTileIds: string[] } {
  const rows = board.length;
  const cols = board[0].length;
  const removedSet = new Set(removedCoords.map((p) => `${p.row},${p.col}`));

  const nextBoard: TileData[][] = Array.from({ length: rows }, () => new Array<TileData>(cols));
  const newTileIds: string[] = [];
  let bonusAssigned = false;

  for (let c = 0; c < cols; c++) {
    const survivors: TileData[] = [];
    for (let r = rows - 1; r >= 0; r--) {
      if (!removedSet.has(`${r},${c}`)) {
        survivors.push({
          ...board[r][c],
          selected: false,
          isNew: false,
          fallDistance: 0,
        });
      }
    }

    let writeRow = rows - 1;
    for (const s of survivors) {
      const fall = writeRow - s.row;
      nextBoard[writeRow][c] = {
        ...s,
        row: writeRow,
        column: c,
        fallDistance: Math.max(0, fall),
      };
      writeRow--;
    }

    const refillCount = writeRow + 1;
    while (writeRow >= 0) {
      const ch = pickWeightedLetter(language, rng, vowelBoost);
      const tType: BookwormTileType =
        bonusTypeToSpawn && !bonusAssigned ? bonusTypeToSpawn : 'NORMAL';
      if (tType !== 'NORMAL') bonusAssigned = true;
      const fresh = createTile(ch, writeRow, c, language, tType);
      fresh.isNew = true;
      fresh.fallDistance = Math.max(1, refillCount);
      nextBoard[writeRow][c] = fresh;
      newTileIds.push(fresh.id);
      writeRow--;
    }
  }

  return { nextBoard, newTileIds };
}

/**
 * Advances burning tiles according to their hazard kind:
 * - RED: advances on turn ticks (filterKind: 'RED' | 'ALL')
 * - ORANGE: advances every 10s real-time tick (filterKind: 'ORANGE' | 'ALL')
 * - PURPLE: accelerates all other burning tiles (decrements extra grace turns)
 */
/**
 * Longer words dramatically reduce the chance of spawning a new burning tile.
 */
export function getLongWordFireFactor(wordLength?: number): number {
  if (wordLength === undefined) return 1;
  if (wordLength <= 3) return 1.15;
  if (wordLength === 4) return 0.85;
  if (wordLength === 5) return 0.5;
  if (wordLength === 6) return 0.25;
  return 0.08;
}

export function advanceBurningTiles(
  board: TileData[][],
  difficulty: BookwormDifficulty,
  level: number,
  rng: SeededRng,
  options?: { allowSpawn?: boolean; kindFilter?: 'ALL' | 'TURN' | 'TIMER'; lastWordLength?: number },
): { nextBoard: TileData[][]; gameOver: boolean; spawnedNew: boolean } {
  const rows = board.length;
  const cols = board[0].length;
  const nextBoard: TileData[][] = board.map((row) => row.map((t) => ({ ...t })));
  const grace = DIFFICULTY_CONFIGS[difficulty].burningGraceTurns;
  const filter = options?.kindFilter ?? 'ALL';

  let gameOver = false;
  let purpleCount = 0;

  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const t = nextBoard[r][c];
      if (!t.burning) continue;
      const bKind: BurningKind = t.burningKind ?? 'RED';
      if (bKind === 'PURPLE') purpleCount++;

      const shouldAdvance =
        filter === 'ALL' ||
        (filter === 'TURN' && (bKind === 'RED' || bKind === 'PURPLE')) ||
        (filter === 'TIMER' && bKind === 'ORANGE');

      if (!shouldAdvance) continue;

      if (r === rows - 1) {
        t.remainingTurns = Math.max(0, t.remainingTurns - 1);
        t.dangerLevel = 3;
        if (t.remainingTurns <= 0) gameOver = true;
      } else {
        const below = nextBoard[r + 1][c];
        if (!below.burning) {
          t.burning = false;
          t.burningKind = undefined;
          t.type = 'NORMAL';
          t.multiplier = 1;
          t.dangerLevel = 0;
          t.remainingTurns = 0;

          below.burning = true;
          below.burningKind = bKind;
          below.type = 'BURNING';
          below.multiplier = 1;
          below.dangerLevel = r + 1 >= rows - 2 ? 3 : r + 1 >= rows - 4 ? 2 : 1;
          below.remainingTurns = r + 1 === rows - 1 ? grace : 0;
        } else {
          t.dangerLevel = Math.min(3, t.dangerLevel + 1);
        }
      }
    }
  }

  // Purple burning tiles accelerate other bottom-row burning tiles!
  if (purpleCount > 0 && !gameOver) {
    for (let c = 0; c < cols; c++) {
      const b = nextBoard[rows - 1][c];
      if (b.burning && b.burningKind !== 'PURPLE') {
        b.remainingTurns = Math.max(0, b.remainingTurns - 1);
        if (b.remainingTurns <= 0) gameOver = true;
      }
    }
  }

  let spawnedNew = false;
  if (options?.allowSpawn !== false && !gameOver) {
    const cfg = DIFFICULTY_CONFIGS[difficulty];
    const prog = getProgressiveParams(level);
    const wordLenFactor = getLongWordFireFactor(options?.lastWordLength);
    const prob = Math.min(0.48, cfg.burningSpawnProbability * prog.burningFactor * wordLenFactor);
    const activeBurning = nextBoard.flat().filter((t) => t.burning).length;
    if (activeBurning < 5 && rng.next() < prob) {
      const candidates: TileData[] = [];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          if (nextBoard[r][c].type === 'NORMAL' && !nextBoard[r][c].burning) {
            candidates.push(nextBoard[r][c]);
          }
        }
      }
      if (candidates.length > 0) {
        const chosen = candidates[rng.nextInt(candidates.length)];
        const roll = rng.next();
        const kind: BurningKind =
          level >= 5 && roll < 0.2 ? 'PURPLE' : roll < 0.55 ? 'ORANGE' : 'RED';
        chosen.burning = true;
        chosen.burningKind = kind;
        chosen.type = 'BURNING';
        chosen.multiplier = 1;
        chosen.dangerLevel = 1;
        chosen.remainingTurns = grace;
        spawnedNew = true;
      }
    }
  }

  return { nextBoard, gameOver, spawnedNew };
}

export function extinguishOneBurningTile(board: TileData[][]): {
  nextBoard: TileData[][];
  removed: boolean;
} {
  const nextBoard = board.map((r) => r.map((t) => ({ ...t })));
  // Prioritize lowest (most dangerous) burning tile
  for (let r = nextBoard.length - 1; r >= 0; r--) {
    for (let c = 0; c < nextBoard[r].length; c++) {
      const t = nextBoard[r][c];
      if (t.burning) {
        t.burning = false;
        t.burningKind = undefined;
        t.type = 'NORMAL';
        t.multiplier = 1;
        t.dangerLevel = 0;
        t.remainingTurns = 0;
        return { nextBoard, removed: true };
      }
    }
  }
  return { nextBoard, removed: false };
}

export function scrambleBoardLetters(
  board: TileData[][],
  language: BookwormLanguage,
  dict: BookwormDictionary,
  minWordLength: number,
  rng: SeededRng,
): TileData[][] {
  const rows = board.length;
  const cols = board[0].length;
  const letters = board.flat().map((t) => t.letter);

  for (let attempt = 0; attempt < 15; attempt++) {
    const pool = [...letters];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const candidate: TileData[][] = board.map((row, r) =>
      row.map((t, c) => {
        const letter = pool[r * cols + c];
        return {
          ...t,
          letter,
          baseValue: getLetterValue(letter, language),
          selected: false,
          isNew: false,
          fallDistance: 0,
        };
      }),
    );

    const words = findWordsOnBoard(candidate, dict, minWordLength, {
      maxResults: 4,
      maxVisits: 9000,
    });
    if (words.length >= 2 || attempt === 14) {
      return candidate;
    }
  }

  return generatePlayableBoard(language, rng, dict, minWordLength);
}

export function buildDailyChallengeConfig(
  dateStr: string,
  language: BookwormLanguage,
): { seed: number; difficulty: BookwormDifficulty; objectives: DailyObjective[] } {
  const seed = hashStringToSeed(`bookworm-daily-${dateStr}-${language}`);
  const objectives: DailyObjective[] = [
    {
      id: 'daily-words',
      label: 'Form 15 valid words',
      target: 15,
      progress: 0,
      completed: false,
      kind: 'words',
    },
    {
      id: 'daily-score',
      label: 'Reach 1,500 points',
      target: 1500,
      progress: 0,
      completed: false,
      kind: 'score',
    },
    {
      id: 'daily-long',
      label: 'Form 2 words of 6+ letters',
      target: 2,
      progress: 0,
      completed: false,
      kind: 'longWords',
    },
  ];
  return { seed, difficulty: 'NORMAL', objectives };
}

export function isModeWithBurning(mode: BookwormMode): boolean {
  return mode !== 'RELAXED';
}

export function isTimedMode(mode: BookwormMode): boolean {
  return mode === 'TIME_ATTACK' || mode === 'SURVIVAL';
}

export function getRareLetters(): Set<string> {
  return new Set(['J', 'K', 'Q', 'V', 'W', 'X', 'Y', 'Z']);
}
