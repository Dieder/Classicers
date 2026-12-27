import {
  CIRCLE_DEFINITIONS,
  type SukoComplexityReport,
  type SukoDifficulty,
  type SukoPuzzle,
} from './types';

export interface ConstraintGroup {
  id: string; // e.g. 'circle-TOP_LEFT' or 'region-0'
  kind: 'circle' | 'region';
  label: string;
  cells: number[];
  target: number;
}

export function getConstraints(puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions'>): ConstraintGroup[] {
  const groups: ConstraintGroup[] = [];
  for (const def of CIRCLE_DEFINITIONS) {
    const clue = puzzle.circleSums.find((c) => c.position === def.id);
    if (clue) {
      groups.push({
        id: `circle-${def.id}`,
        kind: 'circle',
        label: def.label,
        cells: [...def.cells],
        target: clue.target,
      });
    }
  }
  for (const region of puzzle.regions) {
    groups.push({
      id: `region-${region.id}`,
      kind: 'region',
      label: `${region.name} region`,
      cells: [...region.cells],
      target: region.target,
    });
  }
  return groups;
}

// Check if there exists at least one subset of `available` digits of size `count` summing to `targetSum`
export function canFormSum(available: number[], count: number, targetSum: number): boolean {
  if (count === 0) return targetSum === 0;
  if (count < 0 || available.length < count) return false;
  if (targetSum < 0) return false;

  const sorted = available;
  // Fast min/max bound check
  let minSum = 0;
  let maxSum = 0;
  for (let i = 0; i < count; i++) {
    minSum += sorted[i];
    maxSum += sorted[sorted.length - 1 - i];
  }
  if (targetSum < minSum || targetSum > maxSum) return false;

  function dfs(idx: number, left: number, sumLeft: number): boolean {
    if (left === 0) return sumLeft === 0;
    if (sorted.length - idx < left || sumLeft < 0) return false;
    for (let i = idx; i <= sorted.length - left; i++) {
      if (sorted[i] > sumLeft) break;
      if (dfs(i + 1, left - 1, sumLeft - sorted[i])) return true;
    }
    return false;
  }
  return dfs(0, count, targetSum);
}

// Enumerate all distinct subsets of `available` of size `count` summing to `targetSum`
export function findSumCombinations(
  available: number[],
  count: number,
  targetSum: number
): number[][] {
  const results: number[][] = [];
  if (count === 0) return targetSum === 0 ? [[]] : [];
  if (count < 0 || available.length < count) return results;

  const sorted = [...available].sort((a, b) => a - b);
  const current: number[] = [];

  function dfs(idx: number, left: number, sumLeft: number): void {
    if (left === 0) {
      if (sumLeft === 0) results.push([...current]);
      return;
    }
    if (sorted.length - idx < left || sumLeft < 0) return;
    for (let i = idx; i <= sorted.length - left; i++) {
      const val = sorted[i];
      if (val > sumLeft) break;
      current.push(val);
      dfs(i + 1, left - 1, sumLeft - val);
      current.pop();
    }
  }
  dfs(0, count, targetSum);
  return results;
}

export interface BoardValidationResult {
  validPartial: boolean;
  complete: boolean;
  solved: boolean;
  duplicateCells: number[];
  violatedConstraints: Array<{
    id: string;
    label: string;
    cells: number[];
    reason: 'EXCEEDED' | 'MISMATCH' | 'IMPOSSIBLE';
    message: string;
  }>;
  errorCells: number[];
}

export function validateBoard(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions'>,
  entries: Array<number | null>
): BoardValidationResult {
  const duplicateCells = new Set<number>();
  const valueToIndices = new Map<number, number[]>();

  let filledCount = 0;
  for (let i = 0; i < 9; i++) {
    const v = entries[i];
    if (v !== null && v >= 1 && v <= 9) {
      filledCount++;
      const list = valueToIndices.get(v) ?? [];
      list.push(i);
      valueToIndices.set(v, list);
    }
  }

  valueToIndices.forEach((idxs) => {
    if (idxs.length > 1) {
      idxs.forEach((idx) => duplicateCells.add(idx));
    }
  });

  const usedSet = new Set<number>(valueToIndices.keys());
  const available: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if (!usedSet.has(d)) available.push(d);
  }

  const violatedConstraints: BoardValidationResult['violatedConstraints'] = [];
  const errorCells = new Set<number>(duplicateCells);

  const constraints = getConstraints(puzzle);
  for (const group of constraints) {
    let sum = 0;
    let emptyCount = 0;
    for (const c of group.cells) {
      const val = entries[c];
      if (val === null) emptyCount++;
      else sum += val;
    }

    if (emptyCount === 0) {
      if (sum !== group.target) {
        violatedConstraints.push({
          id: group.id,
          label: group.label,
          cells: group.cells,
          reason: 'MISMATCH',
          message: `${group.label} sums to ${sum}, but needs ${group.target}.`,
        });
        group.cells.forEach((c) => errorCells.add(c));
      }
    } else {
      const remaining = group.target - sum;
      if (remaining <= 0) {
        violatedConstraints.push({
          id: group.id,
          label: group.label,
          cells: group.cells,
          reason: 'EXCEEDED',
          message: `${group.label} already reaches ${sum} with empty cells left (target ${group.target}).`,
        });
        group.cells.forEach((c) => {
          if (entries[c] !== null) errorCells.add(c);
        });
      } else if (!canFormSum(available, emptyCount, remaining)) {
        violatedConstraints.push({
          id: group.id,
          label: group.label,
          cells: group.cells,
          reason: 'IMPOSSIBLE',
          message: `${group.label} needs ${remaining} across ${emptyCount} cell${emptyCount === 1 ? '' : 's'}, which cannot be formed with remaining digits.`,
        });
        group.cells.forEach((c) => {
          if (entries[c] !== null) errorCells.add(c);
        });
      }
    }
  }

  const complete = filledCount === 9;
  const validPartial = duplicateCells.size === 0 && violatedConstraints.length === 0;
  const solved = complete && validPartial;

  return {
    validPartial,
    complete,
    solved,
    duplicateCells: Array.from(duplicateCells),
    violatedConstraints,
    errorCells: Array.from(errorCells),
  };
}

// Fast exact backtracking solver with partial sum pruning; returns up to `maxSolutions` solutions
export function findSolutions(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions'>,
  entries: Array<number | null>,
  maxSolutions = 2
): number[][] {
  const solutions: number[][] = [];
  const constraints = getConstraints(puzzle);

  // Map cell index -> constraints touching it for fast incremental pruning
  const cellToConstraints: ConstraintGroup[][] = Array.from({ length: 9 }, () => []);
  for (const g of constraints) {
    for (const c of g.cells) {
      cellToConstraints[c].push(g);
    }
  }

  const board = [...entries];
  const used = new Array<boolean>(10).fill(false);
  const emptyCells: number[] = [];

  for (let i = 0; i < 9; i++) {
    const v = board[i];
    if (v !== null) {
      if (used[v]) return []; // Duplicate entry contradicts uniqueness
      used[v] = true;
    } else {
      emptyCells.push(i);
    }
  }

  // Order empty cells by most constrained first (highest constraint degree)
  emptyCells.sort((a, b) => cellToConstraints[b].length - cellToConstraints[a].length);

  function checkPartial(): boolean {
    for (const g of constraints) {
      let sum = 0;
      let empties = 0;
      for (const c of g.cells) {
        const val = board[c];
        if (val === null) empties++;
        else sum += val;
      }
      if (empties === 0) {
        if (sum !== g.target) return false;
      } else {
        const rem = g.target - sum;
        // Min possible sum of `empties` unused digits and max possible sum
        let minPossible = 0;
        let maxPossible = 0;
        let picked = 0;
        for (let d = 1; d <= 9 && picked < empties; d++) {
          if (!used[d]) {
            minPossible += d;
            picked++;
          }
        }
        picked = 0;
        for (let d = 9; d >= 1 && picked < empties; d--) {
          if (!used[d]) {
            maxPossible += d;
            picked++;
          }
        }
        if (rem < minPossible || rem > maxPossible) return false;
      }
    }
    return true;
  }

  if (!checkPartial()) return [];

  function backtrack(pos: number): void {
    if (solutions.length >= maxSolutions) return;
    if (pos === emptyCells.length) {
      solutions.push(board.map((v) => v as number));
      return;
    }

    const cell = emptyCells[pos];
    for (let d = 1; d <= 9; d++) {
      if (used[d]) continue;
      board[cell] = d;
      used[d] = true;

      let ok = true;
      for (const g of cellToConstraints[cell]) {
        let sum = 0;
        let empties = 0;
        for (const c of g.cells) {
          const val = board[c];
          if (val === null) empties++;
          else sum += val;
        }
        if (empties === 0) {
          if (sum !== g.target) {
            ok = false;
            break;
          }
        } else {
          const rem = g.target - sum;
          let minP = 0;
          let maxP = 0;
          let k = 0;
          for (let x = 1; x <= 9 && k < empties; x++) {
            if (!used[x]) {
              minP += x;
              k++;
            }
          }
          k = 0;
          for (let x = 9; x >= 1 && k < empties; x--) {
            if (!used[x]) {
              maxP += x;
              k++;
            }
          }
          if (rem < minP || rem > maxP) {
            ok = false;
            break;
          }
        }
      }

      if (ok) backtrack(pos + 1);
      used[d] = false;
      board[cell] = null;
      if (solutions.length >= maxSolutions) return;
    }
  }

  backtrack(0);
  return solutions;
}

export function getExactCandidates(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions'>,
  entries: Array<number | null>
): number[][] {
  const candidates: Set<number>[] = Array.from({ length: 9 }, () => new Set<number>());
  const solutions = findSolutions(puzzle, entries, 40);
  for (const sol of solutions) {
    for (let i = 0; i < 9; i++) {
      if (entries[i] === null) candidates[i].add(sol[i]);
    }
  }
  return candidates.map((s) => Array.from(s).sort((a, b) => a - b));
}

// Local constraint-based candidates (fast, explainable)
export function getLocalCandidates(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions'>,
  entries: Array<number | null>
): number[][] {
  const used = new Set<number>();
  for (const v of entries) if (v !== null) used.add(v);
  const available: number[] = [];
  for (let d = 1; d <= 9; d++) if (!used.has(d)) available.push(d);

  const constraints = getConstraints(puzzle);
  const cellCands: Set<number>[] = Array.from({ length: 9 }, (_, i) =>
    entries[i] === null ? new Set<number>(available) : new Set<number>()
  );

  for (const g of constraints) {
    let sum = 0;
    const empties: number[] = [];
    for (const c of g.cells) {
      const val = entries[c];
      if (val === null) empties.push(c);
      else sum += val;
    }
    if (empties.length === 0) continue;
    const rem = g.target - sum;
    const combos = findSumCombinations(available, empties.length, rem);
    const allowedInGroup = new Set<number>();
    for (const combo of combos) combo.forEach((d) => allowedInGroup.add(d));
    for (const c of empties) {
      for (const d of Array.from(cellCands[c])) {
        if (!allowedInGroup.has(d)) cellCands[c].delete(d);
      }
    }
  }

  return cellCands.map((s) => Array.from(s).sort((a, b) => a - b));
}

export interface LogicalDeduction {
  technique: SukoComplexityReport['hardestTechnique'];
  targetCells: number[];
  relatedConstraints: string[];
  candidates: number[];
  revealCell: number | null;
  revealValue: number | null;
  highlightMessage: string;
  explanationMessage: string;
  candidateMessage: string;
}

function cellCoordLabel(index: number): string {
  const r = Math.floor(index / 3) + 1;
  const c = (index % 3) + 1;
  return `R${r}C${c}`;
}

export function findNextLogicalDeduction(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions' | 'solution'>,
  entries: Array<number | null>
): LogicalDeduction | null {
  const empties: number[] = [];
  const used = new Set<number>();
  for (let i = 0; i < 9; i++) {
    if (entries[i] === null) empties.push(i);
    else used.add(entries[i]!);
  }
  if (empties.length === 0) return null;

  const available: number[] = [];
  for (let d = 1; d <= 9; d++) if (!used.has(d)) available.push(d);

  // Strategy 1: Single remaining digit on the whole board
  if (empties.length === 1 && available.length === 1) {
    const idx = empties[0];
    const val = available[0];
    return {
      technique: 'SINGLE_DIGIT',
      targetCells: [idx],
      relatedConstraints: [],
      candidates: [val],
      revealCell: idx,
      revealValue: val,
      highlightMessage: `Only one empty cell remains (${cellCoordLabel(idx)}).`,
      explanationMessage: `Every digit from 1 to 9 is used once, so ${cellCoordLabel(idx)} must be the single remaining digit.`,
      candidateMessage: `Only ${val} is unused, so ${cellCoordLabel(idx)} can only be ${val}.`,
    };
  }

  const constraints = getConstraints(puzzle);

  // Strategy 2: Single remaining empty cell in a circle or region sum
  for (const g of constraints) {
    const emptyInGroup = g.cells.filter((c) => entries[c] === null);
    if (emptyInGroup.length === 1) {
      const idx = emptyInGroup[0];
      const currentSum = g.cells.reduce((acc, c) => acc + (entries[c] ?? 0), 0);
      const needed = g.target - currentSum;
      return {
        technique: 'SINGLE_IN_SUM',
        targetCells: [idx, ...g.cells.filter((c) => c !== idx)],
        relatedConstraints: [g.id],
        candidates: [needed],
        revealCell: idx,
        revealValue: needed,
        highlightMessage: `Look at the ${g.label}. It only has one empty cell left.`,
        explanationMessage: `The ${g.label} sums to ${g.target}. The filled cells already add up to ${currentSum}, which uniquely determines ${cellCoordLabel(idx)}.`,
        candidateMessage: `Subtract ${currentSum} from ${g.target}: ${cellCoordLabel(idx)} can only be ${needed}.`,
      };
    }
  }

  // Strategy 3: Unique digit combination for a constraint (forces candidate set)
  const localCands = getLocalCandidates(puzzle, entries);
  for (const g of constraints) {
    const emptyInGroup = g.cells.filter((c) => entries[c] === null);
    if (emptyInGroup.length >= 2) {
      const currentSum = g.cells.reduce((acc, c) => acc + (entries[c] ?? 0), 0);
      const needed = g.target - currentSum;
      const combos = findSumCombinations(available, emptyInGroup.length, needed);
      if (combos.length === 1) {
        const combo = combos[0];
        const targetCell = emptyInGroup[0];
        const solVal = puzzle.solution[targetCell];
        return {
          technique: 'UNIQUE_COMBINATION',
          targetCells: emptyInGroup,
          relatedConstraints: [g.id],
          candidates: combo,
          revealCell: targetCell,
          revealValue: solVal,
          highlightMessage: `Focus on the ${g.label}. Its target sum of ${g.target} tightly restricts its empty cells.`,
          explanationMessage: `The ${g.label} needs ${needed} across ${emptyInGroup.length} empty cells. With the unused digits left, those cells must contain {${combo.join(', ')}}.`,
          candidateMessage: `${cellCoordLabel(targetCell)} must come from {${localCands[targetCell].filter((d) => combo.includes(d)).join(', ') || combo.join(', ')}}. Compare overlapping clues to place it.`,
        };
      }
    }
  }

  // Strategy 4: Single candidate cell from local constraint elimination
  for (const idx of empties) {
    if (localCands[idx].length === 1) {
      const val = localCands[idx][0];
      const touching = constraints.filter((g) => g.cells.includes(idx)).map((g) => g.id);
      return {
        technique: 'CANDIDATE_ELIMINATION',
        targetCells: [idx],
        relatedConstraints: touching,
        candidates: [val],
        revealCell: idx,
        revealValue: val,
        highlightMessage: `Check ${cellCoordLabel(idx)} — its surrounding clues eliminate almost every digit.`,
        explanationMessage: `Checking all valid sum combinations touching ${cellCoordLabel(idx)} leaves only one digit that fits every constraint.`,
        candidateMessage: `After eliminating impossible digits, ${cellCoordLabel(idx)} can only be ${val}.`,
      };
    }
  }

  // Strategy 5: Overlapping circle difference comparison (pairs sharing 2 cells)
  const circlePairs: Array<[string, string, number[], number[]]> = [
    ['circle-TOP_LEFT', 'circle-TOP_RIGHT', [0, 3], [2, 5]],
    ['circle-BOTTOM_LEFT', 'circle-BOTTOM_RIGHT', [6, 3], [8, 5]],
    ['circle-TOP_LEFT', 'circle-BOTTOM_LEFT', [0, 1], [6, 7]],
    ['circle-TOP_RIGHT', 'circle-BOTTOM_RIGHT', [1, 2], [7, 8]],
  ];
  for (const [idA, idB, onlyA, onlyB] of circlePairs) {
    const gA = constraints.find((g) => g.id === idA);
    const gB = constraints.find((g) => g.id === idB);
    if (!gA || !gB) continue;
    const diff = gA.target - gB.target;
    const hasEmpty = [...onlyA, ...onlyB].some((c) => entries[c] === null);
    if (!hasEmpty) continue;
    const chosenCell = [...onlyA, ...onlyB].find((c) => entries[c] === null) ?? empties[0];
    const cands = localCands[chosenCell].slice(0, 3);
    const solVal = puzzle.solution[chosenCell];
    const sideText =
      diff === 0
        ? `must have equal sums`
        : diff > 0
        ? `differs by +${diff} (${onlyA.map(cellCoordLabel).join('+')} is ${diff} higher than ${onlyB.map(cellCoordLabel).join('+')})`
        : `differs by ${Math.abs(diff)} (${onlyB.map(cellCoordLabel).join('+')} is ${Math.abs(diff)} higher than ${onlyA.map(cellCoordLabel).join('+')})`;
    return {
      technique: 'CONSTRAINT_DIFF',
      targetCells: [...onlyA, ...onlyB],
      relatedConstraints: [idA, idB],
      candidates: cands.length > 0 ? cands : [solVal],
      revealCell: chosenCell,
      revealValue: solVal,
      highlightMessage: `Compare ${gA.label} (${gA.target}) and ${gB.label} (${gB.target}). They share two middle cells.`,
      explanationMessage: `Subtracting the two overlapping circles cancels their shared cells, so the outer pairs ${sideText}.`,
      candidateMessage: `Using that difference, ${cellCoordLabel(chosenCell)} narrows down to {${cands.length > 0 ? cands.join(', ') : solVal}}.`,
    };
  }

  // Strategy 6: Fewest candidates cell via paired constraint intersection
  let bestCell = empties[0];
  let bestCands = localCands[bestCell];
  for (const idx of empties) {
    if (localCands[idx].length > 0 && localCands[idx].length < bestCands.length) {
      bestCell = idx;
      bestCands = localCands[idx];
    }
  }
  const exact = getExactCandidates(puzzle, entries)[bestCell];
  const displayCands = exact.length > 0 ? exact : bestCands;
  const touching = constraints.filter((g) => g.cells.includes(bestCell)).map((g) => g.id);

  return {
    technique: 'PAIRING',
    targetCells: [bestCell],
    relatedConstraints: touching.slice(0, 2),
    candidates: displayCands,
    revealCell: bestCell,
    revealValue: puzzle.solution[bestCell],
    highlightMessage: `Look closely at ${cellCoordLabel(bestCell)}. It interacts with multiple circle and region clues.`,
    explanationMessage: `Test combinations across the overlapping clues touching ${cellCoordLabel(bestCell)} to eliminate conflicting digits.`,
    candidateMessage: `${cellCoordLabel(bestCell)} can be narrowed to {${displayCands.join(', ')}} by pairing its neighbouring sums.`,
  };
}

const TECHNIQUE_WEIGHT: Record<SukoComplexityReport['hardestTechnique'], number> = {
  SINGLE_DIGIT: 1,
  SINGLE_IN_SUM: 2,
  UNIQUE_COMBINATION: 5,
  CANDIDATE_ELIMINATION: 7,
  CONSTRAINT_DIFF: 10,
  PAIRING: 14,
};

export function analyzeComplexity(
  puzzle: Pick<SukoPuzzle, 'circleSums' | 'regions' | 'givens' | 'solution'>
): SukoComplexityReport {
  const board = [...puzzle.givens];
  let steps = 0;
  let directDeductions = 0;
  let eliminations = 0;
  let hardest: SukoComplexityReport['hardestTechnique'] = 'SINGLE_DIGIT';
  let score = 0;

  while (board.some((v) => v === null) && steps < 12) {
    const deduction = findNextLogicalDeduction(puzzle, board);
    if (!deduction) break;
    steps++;
    if (deduction.technique === 'SINGLE_DIGIT' || deduction.technique === 'SINGLE_IN_SUM') {
      directDeductions++;
    } else {
      eliminations++;
    }
    if (TECHNIQUE_WEIGHT[deduction.technique] > TECHNIQUE_WEIGHT[hardest]) {
      hardest = deduction.technique;
    }
    score += TECHNIQUE_WEIGHT[deduction.technique];
    if (deduction.revealCell !== null && deduction.revealValue !== null) {
      board[deduction.revealCell] = deduction.revealValue;
    } else {
      break;
    }
  }

  // Factor in empty cells so logical branching reflects actual mental workload
  const emptyCount = puzzle.givens.filter((v) => v === null).length;
  score += Math.max(0, emptyCount - 5) * 3;

  let estimatedDifficulty: SukoDifficulty = 'BEGINNER';
  if (score >= 46) estimatedDifficulty = 'EXPERT';
  else if (score >= 34) estimatedDifficulty = 'HARD';
  else if (score >= 22) estimatedDifficulty = 'MEDIUM';
  else if (score >= 12) estimatedDifficulty = 'EASY';

  return {
    score,
    steps,
    hardestTechnique: hardest,
    directDeductions,
    eliminations,
    estimatedDifficulty,
  };
}
