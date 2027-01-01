import {
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COLORS,
  ENCORE_COLS,
  ENCORE_ROWS,
} from '../config/levels';
import type {
  EncoreBoardCell,
  EncoreColor,
  EncoreHintSuggestion,
  EncoreSheet,
  EncoreState,
} from '../types';
import {
  getCellKey,
  getColorCountChecked,
  isAdjacentToCheckedOrStart,
  validateSelectionOnBoard,
} from './classic';

/** Enumerate up to `limit` valid connected shapes of exact size `count` for `color`. */
export function findCandidateShapes(
  boardCells: EncoreBoardCell[][],
  sheet: EncoreSheet,
  color: EncoreColor,
  count: number,
  limit = 28,
): [number, number][][] {
  const results: [number, number][][] = [];
  const seenSig = new Set<string>();
  const anchors: [number, number][] = [];

  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (!sheet.checked[r][c] && boardCells[r][c].color === color && isAdjacentToCheckedOrStart(sheet, r, c)) {
        anchors.push([r, c]);
      }
    }
  }
  if (anchors.length === 0) return results;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function dfs(cells: [number, number][], cellSet: Set<string>) {
    if (results.length >= limit) return;
    if (cells.length === count) {
      const sig = [...cellSet].sort().join('|');
      if (!seenSig.has(sig)) {
        seenSig.add(sig);
        results.push(cells.map((x) => [x[0], x[1]]));
      }
      return;
    }
    const frontier = new Set<string>();
    for (const [r, c] of cells) {
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= ENCORE_ROWS || nc < 0 || nc >= ENCORE_COLS) continue;
        const k = getCellKey(nr, nc);
        if (cellSet.has(k) || sheet.checked[nr][nc] || boardCells[nr][nc].color !== color) continue;
        frontier.add(k);
      }
    }
    for (const k of frontier) {
      if (results.length >= limit) return;
      const [nr, nc] = k.split(',').map(Number);
      cellSet.add(k);
      cells.push([nr, nc]);
      dfs(cells, cellSet);
      cells.pop();
      cellSet.delete(k);
    }
  }

  for (const [ar, ac] of anchors) {
    if (results.length >= limit) break;
    dfs([[ar, ac]], new Set([getCellKey(ar, ac)]));
  }
  return results;
}

/**
 * Adaptive Hint Engine:
 * - Always returns a strictly legal move verified via validateSelectionOnBoard (or null if none exist).
 * - L1–4 prioritizes expected points (columns, rows, colours, stars, golden dice).
 * - L5–7 prioritizes X-token removal progress (columns, colours, diamonds, intersections).
 */
export function computeEncoreHint(state: EncoreState, isAllShared: boolean): EncoreHintSuggestion | null {
  const player = state.players[state.currentPlayerIndex];
  if (!player || state.gameOver) return null;
  const sheet = player.sheet;
  const boardCells = state.board.cells;

  // Pending arbitrary free cross (L8–9 Bonus Joker / Mystery reward)
  if (state.pendingAnyFreeCrosses > 0) {
    let bestCell: [number, number] | null = null;
    let bestVal = -999;
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (sheet.checked[r][c]) continue;
        let val =
          (boardCells[r][c].hasStar ? 6 : 0) +
          (boardCells[r][c].treasure && !state.claimedColsFirst[c] ? 18 : 0) +
          (boardCells[r][c].hasBonusJoker ? 14 : 0) +
          (boardCells[r][c].hasMystery && !state.claimedColsFirst[c] ? 10 : 0) +
          (sheet.checked.filter((row) => row[c]).length / ENCORE_ROWS) * 5 +
          ENCORE_COL_SCORES_FIRST[c];
        if (val > bestVal) {
          bestVal = val;
          bestCell = [r, c];
        }
      }
    }
    if (bestCell) {
      return {
        cells: [bestCell],
        colorDieIdx: null,
        numDieIdx: null,
        jokersUsed: 0,
        reason: 'Zet je gratis kruisje in op een schat, joker of kansrijke kolom!',
        score: bestVal,
      };
    }
  }

  // Pending Explosion Bonus crosses (L8–9 adjacent columns, up to 3 cells)
  if (state.pendingExplosionCount > 0 && state.pendingExplosionCols.length > 0) {
    const cands: { cell: [number, number]; val: number }[] = [];
    for (const c of state.pendingExplosionCols) {
      for (let r = 0; r < ENCORE_ROWS; r++) {
        if (sheet.checked[r][c]) continue;
        const val =
          (boardCells[r][c].hasStar ? 6 : 0) +
          (boardCells[r][c].treasure && !state.claimedColsFirst[c] ? 18 : 0) +
          (boardCells[r][c].hasBonusJoker ? 14 : 0) +
          (boardCells[r][c].hasMystery && !state.claimedColsFirst[c] ? 10 : 0) +
          ENCORE_COL_SCORES_FIRST[c];
        cands.push({ cell: [r, c], val });
      }
    }
    cands.sort((a, b) => b.val - a.val);
    const chosen = cands.slice(0, Math.min(3, state.pendingExplosionCount)).map((x) => x.cell);
    if (chosen.length > 0) {
      return {
        cells: chosen,
        colorDieIdx: null,
        numDieIdx: null,
        jokersUsed: 0,
        reason: `Explosie actief! Kies tot ${Math.min(3, state.pendingExplosionCount)} vakjes in de gemarkeerde kolommen.`,
        score: 20,
      };
    }
  }

  // Pending free cross bonus (v3)
  if (state.pendingFreeCrosses > 0) {
    let bestCell: [number, number] | null = null;
    let bestVal = -999;
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (sheet.checked[r][c] || !isAdjacentToCheckedOrStart(sheet, r, c)) continue;
        const val =
          (boardCells[r][c].hasDiamond ? 8 : 0) +
          (sheet.checked.filter((row) => row[c]).length / ENCORE_ROWS) * 4 +
          ENCORE_COL_SCORES_FIRST[c];
        if (val > bestVal) {
          bestVal = val;
          bestCell = [r, c];
        }
      }
    }
    if (bestCell) {
      return {
        cells: [bestCell],
        colorDieIdx: null,
        numDieIdx: null,
        jokersUsed: 0,
        reason: 'Zet je gratis kruisje in op een kansrijk vakje.',
        score: bestVal,
      };
    }
  }

  // Pending free 2×2 bomb bonus (v2)
  if (state.pendingBombBonus) {
    let bestBomb: [number, number][] | null = null;
    let bestVal = -999;
    for (let r = 0; r < ENCORE_ROWS - 1; r++) {
      for (let c = 0; c < ENCORE_COLS - 1; c++) {
        const block: [number, number][] = [
          [r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1],
        ].filter(([br, bc]) => !sheet.checked[br][bc]) as [number, number][];
        if (block.length === 0) continue;
        let val = block.length * 4;
        for (const [br, bc] of block) {
          if (boardCells[br][bc].hasStar) val += 4;
          if (boardCells[br][bc].hasGoldenDie) val += 3.5;
        }
        if (val > bestVal) {
          bestVal = val;
          bestBomb = block;
        }
      }
    }
    if (bestBomb) {
      return {
        cells: bestBomb,
        colorDieIdx: null,
        numDieIdx: null,
        jokersUsed: 0,
        reason: 'Plaats je gratis bom (2×2) om meerdere vakjes en symbolen mee te pakken.',
        score: bestVal,
      };
    }
  }

  const isFirstActive = state.turnOffset === 0;
  const availColors = state.colorDice
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => isFirstActive || isAllShared || !d.usedByActive);
  const availNums = state.numberDice
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => isFirstActive || isAllShared || !d.usedByActive);

  let best: EncoreHintSuggestion | null = null;

  for (const cEntry of availColors) {
    const colorOptions: EncoreColor[] = cEntry.d.face === 'joker' ? ENCORE_COLORS : [cEntry.d.face];
    const cJoker = cEntry.d.face === 'joker' ? 1 : 0;
    for (const nEntry of availNums) {
      const numOptions: number[] = nEntry.d.value === 0 ? [5, 4, 3, 2, 1] : [nEntry.d.value];
      const nJoker = nEntry.d.value === 0 ? 1 : 0;
      const jokersNeeded = cJoker + nJoker;
      if (jokersNeeded > sheet.jokersRemaining) continue;

      for (const color of colorOptions) {
        for (const count of numOptions) {
          const shapes = findCandidateShapes(boardCells, sheet, color, count, 18);
          for (const cells of shapes) {
            if (!validateSelectionOnBoard(boardCells, sheet, cells, { kind: 'normal', color, count }).valid) {
              continue;
            }

            let val = 0;
            const reasons: string[] = [];

            if (state.ruleset === 'keeropkeer3') {
              val = cells.length * 3.0 - jokersNeeded * 3.8;
              for (const [r, c] of cells) {
                if (boardCells[r][c].hasDiamond) {
                  val += 7.5;
                  reasons.push('diamant');
                }
                for (const inter of state.board.intersections) {
                  if (sheet.completedIntersections.includes(inter.id)) continue;
                  const inInter =
                    r >= inter.row && r <= inter.row + 1 && c >= inter.col && c <= inter.col + 1;
                  if (inInter) {
                    val += 3.2;
                    reasons.push(`kruispunt ${inter.category}`);
                  }
                }
                const colFilled = sheet.checked.filter((row) => row[c]).length;
                const addingInCol = cells.filter(([, cc]) => cc === c).length;
                if (colFilled + addingInCol === ENCORE_ROWS) {
                  val += 14;
                  reasons.push('volledige kolom → X-fiche weg');
                } else {
                  val += (colFilled / ENCORE_ROWS) * 2.0;
                }
              }
              const colorChecked = getColorCountChecked(boardCells, sheet, color);
              if (colorChecked + cells.length >= 21) {
                val += 18;
                reasons.push('volledige kleur → X-fiche weg');
              } else {
                val += (colorChecked / 21) * 4;
              }
            } else {
              val = cells.length * 3.2 - jokersNeeded * 2.8;
              for (const [r, c] of cells) {
                if (boardCells[r][c].hasStar) {
                  val += 3.8;
                  reasons.push('ster');
                }
                if (state.ruleset === 'keeropkeer2' && boardCells[r][c].hasGoldenDie) {
                  val += 3.2;
                  reasons.push('gouden steen');
                }
                if (state.ruleset === 'treasure') {
                  if (boardCells[r][c].treasure && !state.claimedColsFirst[c]) {
                    val += 12;
                    reasons.push('schatkist');
                  }
                  if (boardCells[r][c].hasBonusJoker) {
                    val += 9;
                    reasons.push('bonusjoker');
                  }
                  if (boardCells[r][c].hasMystery && !state.claimedColsFirst[c]) {
                    val += 7;
                    reasons.push('mysterie');
                  }
                }
                const colFilled = sheet.checked.filter((row) => row[c]).length;
                const addingInCol = cells.filter(([, cc]) => cc === c).length;
                const colBonus = ENCORE_COL_SCORES_FIRST[c];
                if (colFilled + addingInCol === ENCORE_ROWS) {
                  val += colBonus * 2.8 + 5;
                  reasons.push('volledige kolom');
                } else {
                  val += (colFilled / ENCORE_ROWS) * 1.4;
                }
                if (state.ruleset === 'keeropkeer2' || state.ruleset === 'treasure') {
                  const rowFilled = sheet.checked[r].filter(Boolean).length;
                  const addingInRow = cells.filter(([rr]) => rr === r).length;
                  if (rowFilled + addingInRow === ENCORE_COLS) {
                    val += 10;
                    reasons.push('volledige rij');
                  }
                }
              }
              const colorChecked = getColorCountChecked(boardCells, sheet, color);
              val += (colorChecked / 21) * 3;
              if (colorChecked + cells.length >= 21) {
                val += state.ruleset === 'treasure' ? 22 : 15;
                reasons.push('volledige kleur');
              }
            }

            if (!best || val > best.score) {
              const uniqueReasons = [...new Set(reasons)].slice(0, 2);
              best = {
                cells,
                colorDieIdx: cEntry.i,
                numDieIdx: nEntry.i,
                jokersUsed: jokersNeeded,
                jokerColorPick: cEntry.d.face === 'joker' ? color : undefined,
                jokerNumPick: nEntry.d.value === 0 ? count : undefined,
                reason:
                  uniqueReasons.length > 0
                    ? `Aanbevolen zet: ${count}× ${color} (${uniqueReasons.join(' + ')}).`
                    : `Aanbevolen zet: ${count}× ${color} voor maximale aansluiting.`,
                score: val,
              };
            }
          }
        }
      }
    }
  }

  // Also consider the Power Die if available!
  const powerBlocked = state.mode === 'multi' && !isFirstActive && !isAllShared && state.powerDieUsedByActive;
  if (!powerBlocked && !best) {
    const face = state.powerDie;
    if (face === 'freeze') {
      for (let r = 0; r < ENCORE_ROWS; r++) {
        for (let c = 0; c < ENCORE_COLS; c++) {
          if (!sheet.checked[r][c]) {
            const val = 5 + (boardCells[r][c].hasStar ? 4 : 0) + (boardCells[r][c].treasure ? 10 : 0);
            if (!best || val > best.score) {
              best = {
                cells: [[r, c]],
                colorDieIdx: null,
                numDieIdx: null,
                jokersUsed: 0,
                usePowerDie: true,
                reason: 'Power Die Freeze: pak dit waardevolle vakje!',
                score: val,
              };
            }
          }
        }
      }
    }
  }

  return best;
}
