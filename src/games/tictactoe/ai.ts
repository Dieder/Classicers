import type { Difficulty } from '../../types/game';

export const WINNING_LINES: readonly number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export interface TttCheckResult {
  winner: 'X' | 'O' | 'draw' | null;
  line: number[];
}

export function checkTttWinner(board: string[]): TttCheckResult {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as 'X' | 'O', line };
    }
  }
  if (board.every((cell) => cell !== '')) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function minimax(board: string[], isMaximizing: boolean, aiMark: 'X' | 'O', humanMark: 'X' | 'O', depth: number): number {
  const { winner } = checkTttWinner(board);
  if (winner === aiMark) return 10 - depth;
  if (winner === humanMark) return depth - 10;
  if (winner === 'draw') return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === '') {
        board[i] = aiMark;
        const score = minimax(board, false, aiMark, humanMark, depth + 1);
        board[i] = '';
        if (score > best) best = score;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === '') {
        board[i] = humanMark;
        const score = minimax(board, true, aiMark, humanMark, depth + 1);
        board[i] = '';
        if (score < best) best = score;
      }
    }
    return best;
  }
}

export function chooseTttAiMove(
  board: string[],
  difficulty: Difficulty,
  aiMark: 'X' | 'O' = 'O',
): number {
  const humanMark: 'X' | 'O' = aiMark === 'X' ? 'O' : 'X';
  const empty = board
    .map((val, idx) => (val === '' ? idx : -1))
    .filter((idx) => idx >= 0);
  if (empty.length === 0) return -1;

  if (difficulty === 'easy') {
    // 70% random, 30% smart
    if (Math.random() < 0.7) {
      return empty[Math.floor(Math.random() * empty.length)];
    }
  }

  if (difficulty === 'medium') {
    // Take immediate win
    for (const idx of empty) {
      const next = [...board];
      next[idx] = aiMark;
      if (checkTttWinner(next).winner === aiMark) return idx;
    }
    // Block immediate loss
    for (const idx of empty) {
      const next = [...board];
      next[idx] = humanMark;
      if (checkTttWinner(next).winner === humanMark) return idx;
    }
    // 40% random among remaining, else prefer center/corners
    if (Math.random() < 0.4) {
      return empty[Math.floor(Math.random() * empty.length)];
    }
    if (board[4] === '') return 4;
    const corners = [0, 2, 6, 8].filter((c) => board[c] === '');
    if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
    return empty[0];
  }

  // Hard: optimal Minimax
  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  const scratch = [...board];
  for (const idx of empty) {
    scratch[idx] = aiMark;
    const score = minimax(scratch, false, aiMark, humanMark, 0);
    scratch[idx] = '';
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
