import { findNextLogicalDeduction, findSolutions, validateBoard } from './solver';
import {
  HINT_PENALTIES,
  type SukoHint,
  type SukoHintLevel,
  type SukoPuzzle,
} from './types';

export interface HintRequestResult {
  hint: SukoHint | null;
  nextLevel: SukoHintLevel | 0;
  targetKey: string;
}

export function requestProgressiveHint(params: {
  puzzle: SukoPuzzle;
  entries: Array<number | null>;
  currentHintLevel: SukoHintLevel | 0;
  currentTargetKey: string;
}): HintRequestResult {
  const { puzzle, entries, currentHintLevel, currentTargetKey } = params;

  const validation = validateBoard(puzzle, entries);

  // If completed, no hint needed
  if (validation.solved) {
    return { hint: null, nextLevel: 0, targetKey: '' };
  }

  // Invalid board check: never invent a deduction from contradictory entries!
  if (!validation.validPartial) {
    const firstViolation = validation.violatedConstraints[0];
    const targetCells =
      firstViolation?.cells ?? validation.duplicateCells;
    const relatedConstraints = firstViolation ? [firstViolation.id] : [];
    const message =
      validation.duplicateCells.length > 0
        ? `Duplicate digits are placed on the board. Each digit from 1 to 9 can only appear once.`
        : firstViolation?.message ??
          'The current entries cannot all be correct together. Review your latest numbers or run Check.';

    return {
      hint: {
        id: `hint-contradiction-${Date.now()}`,
        type: 'CONTRADICTION',
        level: 1,
        targetCells,
        relatedConstraints,
        message,
        scorePenalty: 0,
      },
      nextLevel: 0,
      targetKey: '',
    };
  }

  // Deeper check: valid partial sums yet no complete solution exists from current guesses
  const remainingSolutions = findSolutions(puzzle, entries, 1);
  if (remainingSolutions.length === 0) {
    const wrongCells: number[] = [];
    for (let i = 0; i < 9; i++) {
      if (entries[i] !== null && entries[i] !== puzzle.solution[i]) {
        wrongCells.push(i);
      }
    }
    return {
      hint: {
        id: `hint-deadend-${Date.now()}`,
        type: 'CONTRADICTION',
        level: 1,
        targetCells: wrongCells.length > 0 ? wrongCells : [],
        relatedConstraints: [],
        message:
          'These entries satisfy individual sums right now, but lead to no valid full solution. Try using Check to spot the conflicting cell.',
        scorePenalty: 0,
      },
      nextLevel: 0,
      targetKey: '',
    };
  }

  const deduction = findNextLogicalDeduction(puzzle, entries);
  if (!deduction) {
    return { hint: null, nextLevel: 0, targetKey: '' };
  }

  const targetKey = `${deduction.technique}:${deduction.targetCells.join(',')}`;
  const isSameStep = targetKey === currentTargetKey && currentHintLevel > 0;
  const level: SukoHintLevel = isSameStep
    ? (Math.min(4, currentHintLevel + 1) as SukoHintLevel)
    : 1;

  let type: SukoHint['type'] = 'HIGHLIGHT';
  let message = deduction.highlightMessage;
  let candidates: number[] | undefined;
  let revealCell: number | undefined;
  let revealValue: number | undefined;

  if (level === 2) {
    type = 'LOGICAL_EXPLANATION';
    message = deduction.explanationMessage;
  } else if (level === 3) {
    type = 'CANDIDATE_REDUCTION';
    message = deduction.candidateMessage;
    candidates = deduction.candidates;
  } else if (level === 4) {
    type = 'REVEAL_NUMBER';
    revealCell = deduction.revealCell ?? undefined;
    revealValue = deduction.revealValue ?? undefined;
    if (revealCell !== undefined && revealValue !== undefined) {
      const r = Math.floor(revealCell / 3) + 1;
      const c = (revealCell % 3) + 1;
      message = `Revealed digit ${revealValue} in row ${r}, column ${c} (R${r}C${c}).`;
    } else {
      message = deduction.candidateMessage;
    }
  }

  return {
    hint: {
      id: `hint-${level}-${Date.now()}`,
      type,
      level,
      targetCells: deduction.targetCells,
      relatedConstraints: deduction.relatedConstraints,
      candidates,
      revealCell,
      revealValue,
      message,
      scorePenalty: HINT_PENALTIES[level],
    },
    nextLevel: level,
    targetKey,
  };
}
