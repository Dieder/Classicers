import {
  GRID_COLS,
  GRID_ROWS,
  LANGUAGE_CONFIGS,
  MAX_TILE_MULTIPLIER,
  type BookwormLanguage,
  type HintLevel,
  type HintResult,
  type TileData,
  type WordMatch,
} from './types';

interface TrieNode {
  children: Record<string, TrieNode>;
  isWord: boolean;
}

export class BookwormDictionary {
  public readonly language: BookwormLanguage;
  public readonly source: string;
  public readonly words: Set<string>;
  private readonly root: TrieNode = { children: {}, isWord: false };

  constructor(language: BookwormLanguage, wordsList: Iterable<string>, source?: string) {
    this.language = language;
    this.source = source ?? LANGUAGE_CONFIGS[language].sourceLabel;
    this.words = new Set<string>();

    for (const raw of wordsList) {
      const w = raw.trim().toUpperCase();
      if (w.length < 3 || w.length > 14) continue;
      if (!/^[A-Z]+$/.test(w)) continue;
      if (this.words.has(w)) continue;
      this.words.add(w);
      this.insertIntoTrie(w);
    }
  }

  private insertIntoTrie(word: string): void {
    let node = this.root;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      let next = node.children[ch];
      if (!next) {
        next = { children: {}, isWord: false };
        node.children[ch] = next;
      }
      node = next;
    }
    node.isWord = true;
  }

  public hasWord(word: string): boolean {
    return this.words.has(word.trim().toUpperCase());
  }

  public getRoot(): TrieNode {
    return this.root;
  }

  public get size(): number {
    return this.words.size;
  }
}

const dictCache = new Map<BookwormLanguage, BookwormDictionary>();

export async function loadLanguageDictionary(
  language: BookwormLanguage,
): Promise<BookwormDictionary> {
  const cached = dictCache.get(language);
  if (cached) return cached;

  const response = await fetch(`/dictionaries/${language}.txt`);
  if (!response.ok) {
    throw new Error(`Failed to load ${language} dictionary (${response.status})`);
  }
  const text = await response.text();
  const lines = text.split(/\r?\n/);
  const dict = new BookwormDictionary(language, lines);
  dictCache.set(language, dict);
  return dict;
}

function estimateWordPoints(path: Array<{ row: number; col: number }>, board: TileData[][]): number {
  let letterSum = 0;
  let tileMult = 1;
  for (const pos of path) {
    const t = board[pos.row][pos.col];
    letterSum += t.baseValue;
    tileMult *= t.multiplier;
  }
  tileMult = Math.min(MAX_TILE_MULTIPLIER, tileMult);
  const len = path.length;
  const lenMult = len >= 8 ? 5 : len === 7 ? 4 : len === 6 ? 3 : len === 5 ? 2 : len === 4 ? 1.5 : 1;
  return Math.round(letterSum * lenMult * tileMult);
}

/**
 * Depth-first search over 8-connected neighbors pruned by the Trie.
 */
export function findWordsOnBoard(
  board: TileData[][],
  dict: BookwormDictionary,
  minLength = 3,
  options?: { maxResults?: number; maxVisits?: number; mustIncludeBurning?: boolean },
): WordMatch[] {
  const maxResults = options?.maxResults ?? 60;
  const maxVisits = options?.maxVisits ?? 22000;
  const rows = board.length || GRID_ROWS;
  const cols = board[0]?.length || GRID_COLS;

  const visited: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
  const bestByWord = new Map<string, WordMatch>();
  const path: Array<{ row: number; col: number }> = [];
  let visits = 0;

  const root = dict.getRoot();

  const dfs = (
    r: number,
    c: number,
    node: TrieNode,
    word: string,
    burningCount: number,
    specialCount: number,
  ) => {
    if (visits >= maxVisits || word.length >= 10) return;
    visits++;

    visited[r][c] = true;
    path.push({ row: r, col: c });

    if (node.isWord && word.length >= minLength) {
      if (!options?.mustIncludeBurning || burningCount > 0) {
        const estimatedScore = estimateWordPoints(path, board);
        const existing = bestByWord.get(word);
        if (
          !existing ||
          burningCount > existing.burningCount ||
          (burningCount === existing.burningCount && estimatedScore > existing.estimatedScore)
        ) {
          bestByWord.set(word, {
            word,
            path: path.map((p) => ({ row: p.row, col: p.col })),
            estimatedScore,
            burningCount,
            specialCount,
          });
        }
      }
    }

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (visited[nr][nc]) continue;
        const nextTile = board[nr][nc];
        const nextNode = node.children[nextTile.letter];
        if (!nextNode) continue;
        const isSpecial =
          nextTile.type === 'GREEN' ||
          nextTile.type === 'GOLD' ||
          nextTile.type === 'SAPPHIRE' ||
          nextTile.type === 'DIAMOND';
        dfs(
          nr,
          nc,
          nextNode,
          word + nextTile.letter,
          burningCount + (nextTile.burning ? 1 : 0),
          specialCount + (isSpecial ? 1 : 0),
        );
      }
    }

    path.pop();
    visited[r][c] = false;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = board[r][c];
      const nextNode = root.children[t.letter];
      if (!nextNode) continue;
      const isSpecial =
        t.type === 'GREEN' || t.type === 'GOLD' || t.type === 'SAPPHIRE' || t.type === 'DIAMOND';
      dfs(r, c, nextNode, t.letter, t.burning ? 1 : 0, isSpecial ? 1 : 0);
      if (visits >= maxVisits) break;
    }
    if (visits >= maxVisits) break;
  }

  const list = Array.from(bestByWord.values());
  list.sort((a, b) => {
    if (b.burningCount !== a.burningCount) return b.burningCount - a.burningCount;
    if (b.word.length !== a.word.length) return b.word.length - a.word.length;
    if (b.specialCount !== a.specialCount) return b.specialCount - a.specialCount;
    return b.estimatedScore - a.estimatedScore;
  });

  return list.slice(0, maxResults);
}

/**
 * Smart progressive 4-level hint selector.
 * Prioritizes: burning tiles -> length >= 5 -> special tiles -> highest score.
 * Avoids 3-letter words unless no longer valid words exist on the board.
 */
export function pickProgressiveHint(
  board: TileData[][],
  dict: BookwormDictionary,
  minLength: number,
  level: HintLevel,
  targetWord?: string,
  options?: { isAuto?: boolean; preferMinLength?: number },
): HintResult | null {
  const candidates = findWordsOnBoard(board, dict, minLength, { maxResults: 40, maxVisits: 22000 });
  if (candidates.length === 0) return null;

  const preferLen = options?.preferMinLength ?? 5;
  const nonThree = candidates.filter((c) => c.word.length >= 4);
  const longPool = candidates.filter((c) => c.word.length >= preferLen);
  const burningPool = candidates.filter((c) => c.burningCount > 0);

  let chosen = targetWord ? candidates.find((c) => c.word === targetWord) : undefined;
  if (!chosen) {
    if (burningPool.length > 0) chosen = burningPool[0];
    else if (longPool.length > 0) chosen = longPool[0];
    else if (nonThree.length > 0) chosen = nonThree[0];
    else chosen = candidates[0];
  }

  if (level === 1) {
    return {
      level: 1,
      word: chosen.word,
      message: `Hint: Start with "${chosen.word[0]}" (row ${chosen.path[0].row + 1}, col ${chosen.path[0].col + 1}).`,
      highlightedCoords: [chosen.path[0]],
      isAuto: options?.isAuto,
    };
  }
  if (level === 2) {
    const startPair = chosen.path.slice(0, Math.min(2, chosen.path.length));
    return {
      level: 2,
      word: chosen.word,
      message: `Hint: Begins with "${chosen.word.slice(0, startPair.length)}…"`,
      highlightedCoords: startPair,
      isAuto: options?.isAuto,
    };
  }
  if (level === 3) {
    const startPair = chosen.path.slice(0, Math.min(2, chosen.path.length));
    return {
      level: 3,
      word: chosen.word,
      message: `A ${chosen.word.length}-letter word is available!`,
      highlightedCoords: startPair,
      isAuto: options?.isAuto,
    };
  }
  return {
    level: 4,
    word: chosen.word,
    message: `Word found: ${chosen.word} (~${chosen.estimatedScore} pts) — select it to claim!`,
    highlightedCoords: chosen.path,
    isAuto: options?.isAuto,
  };
}

/**
 * Picks a long, achievable bonus word (prefers 6–10 letters, falling back to 5 then 4)
 * that is currently formable on the board.
 */
export function findBonusWordCandidate(
  board: TileData[][],
  dict: BookwormDictionary,
  minLength = 5,
  excludeWord?: string,
): WordMatch | null {
  const tryMin = (len: number, maxVisits: number) =>
    findWordsOnBoard(board, dict, len, { maxResults: 40, maxVisits }).filter(
      (c) => c.word !== excludeWord,
    );

  let candidates = tryMin(Math.max(6, minLength), 34000);
  if (candidates.length === 0) {
    candidates = tryMin(Math.max(5, minLength), 28000);
  }
  if (candidates.length === 0) {
    candidates = tryMin(Math.max(4, minLength), 22000);
  }
  if (candidates.length === 0) {
    candidates = tryMin(3, 14000);
  }
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.word.length !== a.word.length) return b.word.length - a.word.length;
    if (b.estimatedScore !== a.estimatedScore) return b.estimatedScore - a.estimatedScore;
    return a.word.localeCompare(b.word);
  });

  return candidates[0] ?? null;
}

export function isWordStillOnBoard(
  board: TileData[][],
  word: string,
  dict: BookwormDictionary,
): boolean {
  if (!word || word.length < 3 || !dict.hasWord(word)) return false;
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const visited: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));

  const dfs = (r: number, c: number, idx: number): boolean => {
    if (board[r][c].letter !== word[idx]) return false;
    if (idx === word.length - 1) return true;
    visited[r][c] = true;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || visited[nr][nc]) continue;
        if (dfs(nr, nc, idx + 1)) {
          visited[r][c] = false;
          return true;
        }
      }
    }
    visited[r][c] = false;
    return false;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (dfs(r, c, 0)) return true;
    }
  }
  return false;
}
