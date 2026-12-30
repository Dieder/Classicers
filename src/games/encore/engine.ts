import {
  ENCORE_COL_LABELS,
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COL_SCORES_OTHER,
  ENCORE_COLORS,
  ENCORE_COLOR_LABELS,
  ENCORE_COLS,
  ENCORE_LEVELS,
  ENCORE_ROW_BONUSES,
  ENCORE_ROW_LABELS,
  ENCORE_ROWS,
  ENCORE_SPECIAL_LABELS,
  ENCORE_START_COL,
  getLevelConfig,
} from './config/levels';
import { generateRandomBoard } from './boards/generator';
import { getPresetBoardForLevel } from './boards/layouts';
import { validateBoard } from './boards/validator';
import {
  computeScoresOnBoard,
  getContiguousColorBlockOnBoard,
  getSoloRank,
  validateSelectionOnBoard,
} from './rules/classic';
import { rollColorAndNumberDice, rollPassCombo } from './rules/dice';
import { computeEncoreHint } from './rules/hints';
import { applyV2HeartSpecial, getSpecialDieAvailability, resolveV2RowCompletion } from './rules/v2';
import {
  advanceDiamondProgress,
  advancePassTrack,
  checkV3Intersections,
  countPassMatches,
  createInitialXTokens,
  getJokerProgressionStats,
  getRemainingXTokens,
  getRemovedXTokens,
  removeOneXToken,
} from './rules/v3';
import type {
  EncoreAnimationState,
  EncoreBoardCell,
  EncoreBoardData,
  EncoreColor,
  EncoreColorDie,
  EncoreColorDieFace,
  EncoreEvent,
  EncoreHintSuggestion,
  EncoreHistorySnapshot,
  EncoreLevelConfig,
  EncoreLevelId,
  EncoreNumberDie,
  EncorePlayer,
  EncoreRowBonus,
  EncoreRuleset,
  EncoreSelectionMode,
  EncoreSheet,
  EncoreSpecialFace,
  EncoreState,
  EncoreVariant,
} from './types';

export {
  ENCORE_COL_LABELS,
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COL_SCORES_OTHER,
  ENCORE_COLORS,
  ENCORE_COLOR_LABELS,
  ENCORE_COLS,
  ENCORE_LEVELS,
  ENCORE_ROW_BONUSES,
  ENCORE_ROW_LABELS,
  ENCORE_ROWS,
  ENCORE_SPECIAL_LABELS,
  ENCORE_START_COL,
  getLevelConfig,
  generateRandomBoard,
  getPresetBoardForLevel,
  validateBoard,
  getSpecialDieAvailability,
  getJokerProgressionStats,
  getRemainingXTokens,
  getRemovedXTokens,
  countPassMatches,
};

export type {
  EncoreAnimationState,
  EncoreBoardCell,
  EncoreBoardData,
  EncoreColor,
  EncoreColorDie,
  EncoreColorDieFace,
  EncoreEvent,
  EncoreHintSuggestion,
  EncoreLevelConfig,
  EncoreLevelId,
  EncoreNumberDie,
  EncorePlayer,
  EncoreRowBonus,
  EncoreRuleset,
  EncoreSelectionMode,
  EncoreSheet,
  EncoreSpecialFace,
  EncoreState,
  EncoreVariant,
};

/** Legacy preset reference (Level 3 Keer op Keer 2 board, keeps existing tests passing). */
export const ENCORE_BOARD: EncoreBoardCell[][] = getPresetBoardForLevel(3).cells;

/** Legacy metadata kept for compatibility (UI now shows 7 levels directly). */
export const ENCORE_VARIANT_META = ENCORE_LEVELS.map((l) => ({
  id: l.ruleset === 'classic' ? ('classic' as const) : ('encore2' as const),
  levelId: l.id,
  title: `Level ${l.id} · ${l.nameNl}`,
  subtitle: l.rulesetLabel,
  description: l.description,
}));

function cloneSheet(s: EncoreSheet): EncoreSheet {
  return {
    ...s,
    checked: s.checked.map((r) => [...r]),
    colHeartBonus: [...s.colHeartBonus],
    completedColors: { ...s.completedColors },
    completedCols: [...s.completedCols],
    completedRows: [...s.completedRows],
    claimedRowBonus: [...s.claimedRowBonus],
    xTokens: s.xTokens.map((t) => ({ ...t })),
    passMilestonesClaimed: [...s.passMilestonesClaimed],
    diamondMilestonesClaimed: [...s.diamondMilestonesClaimed],
    completedIntersections: [...s.completedIntersections],
    completedIntersectionCategories: { ...s.completedIntersectionCategories },
  };
}

function clonePlayers(players: EncorePlayer[]): EncorePlayer[] {
  return players.map((p) => ({ ...p, sheet: cloneSheet(p.sheet) }));
}

function createSnapshot(st: EncoreState): EncoreHistorySnapshot {
  return {
    players: clonePlayers(st.players),
    firstPlayerIndex: st.firstPlayerIndex,
    currentPlayerIndex: st.currentPlayerIndex,
    turnOffset: st.turnOffset,
    turn: st.turn,
    colorDice: st.colorDice.map((d) => ({ ...d })),
    numberDice: st.numberDice.map((d) => ({ ...d })),
    specialDie: st.specialDie,
    specialUsedByActive: st.specialUsedByActive,
    claimedColsFirst: [...st.claimedColsFirst],
    claimedColorsFirst: { ...st.claimedColorsFirst },
    claimedRowsFirst: [...st.claimedRowsFirst],
    roundColsClaimed: [...st.roundColsClaimed],
    roundColorsClaimed: [...st.roundColorsClaimed],
    roundRowsClaimed: [...st.roundRowsClaimed],
    pendingBombBonus: st.pendingBombBonus,
    pendingFreeCrosses: st.pendingFreeCrosses,
    lastMessage: st.lastMessage,
  };
}

export function createEncoreSheet(
  levelOrVariant: EncoreLevelId | EncoreVariant = 1,
  playerSeed = 101,
): EncoreSheet {
  const levelId: EncoreLevelId =
    typeof levelOrVariant === 'number'
      ? levelOrVariant
      : levelOrVariant === 'encore2'
        ? 3
        : 1;
  const level = getLevelConfig(levelId);

  return {
    checked: Array.from({ length: ENCORE_ROWS }, () => Array(ENCORE_COLS).fill(false)),
    jokersRemaining: level.startingJokersAvailable,
    jokersUnlocked: level.startingJokersAvailable,
    jokersUsed: 0,
    specialUnlocked: level.startingSpecialDice,
    specialUsed: 0,
    hearts: 0,
    colHeartBonus: Array(ENCORE_COLS).fill(null),
    completedColors: { green: null, yellow: null, blue: null, pink: null, orange: null },
    completedCols: Array(ENCORE_COLS).fill(null),
    completedRows: Array(ENCORE_ROWS).fill(false),
    claimedRowBonus: Array(ENCORE_ROWS).fill(false),
    xTokens: level.hasXTokens ? createInitialXTokens(playerSeed, level.xTokenCount) : [],
    passTrack: 0,
    passMilestonesClaimed: [],
    diamonds: 0,
    diamondMilestonesClaimed: [],
    completedIntersections: [],
    completedIntersectionCategories: { I: false, II: false, III: false },
    freeCrossesPending: 0,
    opponentShieldHits: 0,
  };
}

export function createEncoreGame(params: {
  levelId?: EncoreLevelId;
  variant?: EncoreVariant; // legacy support
  players: { id: string; name: string; isAi: boolean }[];
  seed?: number;
  randomizeBoard?: boolean;
  boardSeed?: number;
}): EncoreState {
  const levelId: EncoreLevelId =
    params.levelId ?? (params.variant === 'encore2' ? 3 : 1);
  const level = getLevelConfig(levelId);
  const isSolo = params.players.length <= 1;
  const seed = params.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const boardSeed = params.boardSeed ?? seed;
  const randomizedBoard = Boolean(params.randomizeBoard);

  const board = randomizedBoard
    ? generateRandomBoard(levelId, boardSeed)
    : getPresetBoardForLevel(levelId);

  let rngState = seed >>> 0;
  let passCombo = null;
  if (level.hasPassTrack) {
    const rolled = rollPassCombo(rngState);
    rngState = rolled.rngState;
    passCombo = rolled.combo;
  }

  const st: EncoreState = {
    levelId,
    ruleset: level.ruleset,
    variant: level.ruleset === 'classic' ? 'classic' : 'encore2',
    mode: isSolo ? 'solo' : 'multi',
    seed,
    boardSeed,
    randomizedBoard,
    board,
    rngState,
    players: params.players.map((p, idx) => ({
      ...p,
      sheet: createEncoreSheet(levelId, seed + (idx + 1) * 7919),
      endedByColors: false,
      endedByXTokens: false,
    })),
    firstPlayerIndex: 0,
    currentPlayerIndex: 0,
    turnOffset: 0,
    turn: 0,
    maxTurns: isSolo ? level.soloMaxTurns : 999,
    colorDice: [],
    numberDice: [],
    specialDie: 'bomb',
    specialUsedByActive: false,
    passCombo,
    claimedColsFirst: Array(ENCORE_COLS).fill(false),
    claimedColorsFirst: { green: false, yellow: false, blue: false, pink: false, orange: false },
    claimedRowsFirst: Array(ENCORE_ROWS).fill(false),
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    pendingBombBonus: false,
    pendingFreeCrosses: 0,
    gameOver: false,
    winnerIds: [],
    latestEvent: null,
    lastAnimation: null,
    lastMessage: '',
    history: [],
  };
  return rollEncoreDice(st);
}

/** First 3 turns in multiplayer: everyone may use all dice without removal. */
export function isAllDiceSharedTurn(st: EncoreState): boolean {
  return st.mode === 'multi' && st.turn < 3;
}

export function rollEncoreDice(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  const level = getLevelConfig(st.levelId);
  const dieCount = st.mode === 'solo' ? 2 : 3;
  const rolled = rollColorAndNumberDice({
    rngState: st.rngState,
    dieCount,
    includeSpecialDie: level.hasSpecialDie,
  });

  const curName = st.players[st.currentPlayerIndex]?.name ?? 'Speler';
  const msg =
    st.turn === 0
      ? `${curName}: kies 1 kleur + 1 getal en start in kolom H${level.hasSpecialDie ? ' (of gebruik de speciale steen!)' : level.hasXTokens ? ' — speel alle 10 X-fiches weg!' : '.'}`
      : isAllDiceSharedTurn(st)
        ? `Beurt ${st.turn + 1}: alle spelers mogen uit alle dobbelstenen kiezen!`
        : `${curName}: kies 1 kleur + 1 getal${level.hasSpecialDie ? ', of zet de speciale steen in!' : '.'}`;

  return {
    ...st,
    rngState: rolled.rngState,
    colorDice: rolled.colorDice,
    numberDice: rolled.numberDice,
    specialDie: rolled.specialDie,
    specialUsedByActive: false,
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    lastAnimation: { kind: 'dice', timestamp: Date.now() },
    lastMessage: msg,
  };
}

export function getContiguousColorBlock(
  sheet: EncoreSheet,
  r: number,
  c: number,
  boardCells: EncoreBoardCell[][] = ENCORE_BOARD,
): [number, number][] {
  return getContiguousColorBlockOnBoard(boardCells, sheet, r, c);
}

export function validateEncoreSelection(
  sheet: EncoreSheet,
  cells: [number, number][],
  mode: EncoreSelectionMode,
  boardCells: EncoreBoardCell[][] = ENCORE_BOARD,
): { valid: boolean; reason?: string } {
  return validateSelectionOnBoard(boardCells, sheet, cells, mode);
}

export function computeEncoreScores(
  sheet: EncoreSheet,
  rulesetOrVariant: EncoreRuleset | EncoreVariant,
  unusedTurns = 0,
  endedByColors = false,
  boardCells: EncoreBoardCell[][] = ENCORE_BOARD,
) {
  return computeScoresOnBoard(boardCells, sheet, rulesetOrVariant, unusedTurns, endedByColors);
}

export function getEncoreSoloRank(score: number, rulesetOrVariant: EncoreRuleset | EncoreVariant) {
  return getSoloRank(score, rulesetOrVariant);
}

function finalizeSheetChecks(params: {
  st: EncoreState;
  level: EncoreLevelConfig;
  sheet: EncoreSheet;
  playerIdx: number;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
  triggerRowBomb: { flag: boolean };
  roundCols: Set<number>;
  roundColors: Set<EncoreColor>;
  roundRows: Set<number>;
  animRef: { anim: EncoreAnimationState | null };
  opponentDelays: { count: number };
}) {
  const { st, level, sheet, playerName, events, nextId, triggerRowBomb, roundCols, roundColors, roundRows, animRef, opponentDelays } = params;
  const cells = st.board.cells;

  // Check completed colors
  for (const color of ENCORE_COLORS) {
    if (sheet.completedColors[color] !== null) continue;
    let allDone = true;
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (cells[r][c].color === color && !sheet.checked[r][c]) allDone = false;
      }
    }
    if (allDone) {
      const isFirst = !st.claimedColorsFirst[color];
      const pts = isFirst ? 5 : 3;
      sheet.completedColors[color] = pts;
      roundColors.add(color);
      animRef.anim = { kind: 'color', timestamp: Date.now() };
      events.push({
        id: nextId(),
        icon: 'colorBlock',
        label: `${playerName}: kleur ${ENCORE_COLOR_LABELS[color]} vol!`,
        detail: level.hasXTokens ? '1 X-fiche wordt verwijderd!' : `+${pts} bonuspunten!`,
      });
      if (level.hasXTokens) {
        const xr = removeOneXToken({
          sheet,
          level,
          playerName,
          events,
          nextId,
          reason: `Kleur ${ENCORE_COLOR_LABELS[color]}`,
        });
        if (xr.opponentDelayTriggered) opponentDelays.count += 1;
        animRef.anim = { kind: 'xtoken', timestamp: Date.now() };
      }
    }
  }

  // Keer op Keer 2 ONLY: Check completed rows (bonus BEFORE points)
  if (level.hasRowBonuses) {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      if (sheet.completedRows[r]) continue;
      if (sheet.checked[r].every(Boolean)) {
        const res = resolveV2RowCompletion({
          sheet,
          row: r,
          claimedRowsFirst: st.claimedRowsFirst,
          roundRows,
          playerName,
          events,
          nextId,
          maxSpecialDice: level.maxSpecialDice,
        });
        if (res.triggerBomb) triggerRowBomb.flag = true;
        animRef.anim = { kind: 'row', timestamp: Date.now() };
      }
    }
  }

  // Check completed columns
  for (let c = 0; c < ENCORE_COLS; c++) {
    if (sheet.completedCols[c] !== null) continue;
    if (sheet.checked.every((row) => row[c])) {
      const isFirst = !st.claimedColsFirst[c];
      const pts = isFirst ? ENCORE_COL_SCORES_FIRST[c] : ENCORE_COL_SCORES_OTHER[c];
      sheet.completedCols[c] = pts;
      sheet.colHeartBonus[c] = level.hasHeartTrack ? sheet.hearts : 0;
      roundCols.add(c);
      animRef.anim = animRef.anim ?? { kind: 'column', timestamp: Date.now() };
      events.push({
        id: nextId(),
        icon: level.hasHeartTrack && sheet.hearts > 0 ? 'heart' : 'points',
        label: `${playerName}: kolom ${ENCORE_COL_LABELS[c]} vol!`,
        detail: level.hasXTokens
          ? isFirst
            ? 'Eerste! X-fiche verwijderd!'
            : 'Kolom afgerond!'
          : `+${pts} pt${level.hasHeartTrack && sheet.hearts > 0 ? ` + ${sheet.hearts} hart-pt` : ''}`,
      });
      if (level.hasXTokens && (isFirst || getRemainingXTokens(sheet) > 0)) {
        const xr = removeOneXToken({
          sheet,
          level,
          playerName,
          events,
          nextId,
          reason: `Kolom ${ENCORE_COL_LABELS[c]}`,
        });
        if (xr.opponentDelayTriggered) opponentDelays.count += 1;
        animRef.anim = { kind: 'xtoken', timestamp: Date.now() };
      }
    }
  }

  // Keer op Keer 3 ONLY: Check intersections (I, II, III)
  if (level.hasIntersections) {
    const ir = checkV3Intersections({
      sheet,
      intersections: st.board.intersections,
      level,
      playerName,
      events,
      nextId,
    });
    if (ir.newlyCompleted.length > 0) {
      animRef.anim = { kind: 'intersection', timestamp: Date.now() };
    }
    if (ir.opponentDelayTriggered) opponentDelays.count += 1;
  }
}

function advanceAfterPlayerAction(
  next: EncoreState,
  roundCols: Set<number>,
  roundColors: Set<EncoreColor>,
  roundRows: Set<number>,
): EncoreState {
  const isLastInRound = next.turnOffset >= next.players.length - 1;
  if (!isLastInRound) {
    const nextOffset = next.turnOffset + 1;
    const nextPlayerIndex = (next.firstPlayerIndex + nextOffset) % next.players.length;
    return {
      ...next,
      turnOffset: nextOffset,
      currentPlayerIndex: nextPlayerIndex,
      roundColsClaimed: roundCols,
      roundColorsClaimed: roundColors,
      roundRowsClaimed: roundRows,
      lastMessage: `${next.players[nextPlayerIndex].name} is aan de beurt.`,
    };
  }

  // Commit simultaneous first-claimer flags at the end of the round
  const claimedColsFirst = [...next.claimedColsFirst];
  roundCols.forEach((c) => {
    claimedColsFirst[c] = true;
  });
  const claimedColorsFirst = { ...next.claimedColorsFirst };
  roundColors.forEach((col) => {
    claimedColorsFirst[col] = true;
  });
  const claimedRowsFirst = [...next.claimedRowsFirst];
  roundRows.forEach((r) => {
    claimedRowsFirst[r] = true;
  });

  const nextTurn = next.turn + 1;
  const level = getLevelConfig(next.levelId);

  const anyTwoColors =
    !level.hasXTokens &&
    next.players.some(
      (p) => ENCORE_COLORS.filter((c) => p.sheet.completedColors[c] !== null).length >= 2,
    );
  const anyAllXRemoved =
    level.hasXTokens && next.players.some((p) => getRemainingXTokens(p.sheet) === 0);
  const soloTurnLimit = next.mode === 'solo' && nextTurn >= next.maxTurns;
  const ended = anyTwoColors || anyAllXRemoved || soloTurnLimit;

  if (ended) {
    let winnerIds: string[];
    let msg: string;
    if (level.hasXTokens) {
      const stats = next.players.map((p) => ({
        id: p.id,
        removed: getRemovedXTokens(p.sheet),
        diamonds: p.sheet.diamonds,
      }));
      const bestRemoved = Math.max(...stats.map((s) => s.removed));
      const tied = stats.filter((s) => s.removed === bestRemoved);
      const bestDiamonds = Math.max(...tied.map((s) => s.diamonds));
      winnerIds = tied.filter((s) => s.diamonds === bestDiamonds).map((s) => s.id);
      msg = anyAllXRemoved
        ? 'Alle 10 X-fiches verwijderd! Overwinning!'
        : `${next.maxTurns} beurten gespeeld! ${bestRemoved}/10 X-fiches verwijderd.`;
    } else {
      const scored = next.players.map((p) => ({
        id: p.id,
        total: computeScoresOnBoard(
          next.board.cells,
          p.sheet,
          next.ruleset,
          Math.max(0, next.maxTurns - nextTurn),
          p.endedByColors,
        ).total,
      }));
      const best = Math.max(...scored.map((s) => s.total));
      winnerIds = scored.filter((s) => s.total === best).map((s) => s.id);
      msg = anyTwoColors
        ? '2 kleuren compleet! Spel afgelopen.'
        : `${next.maxTurns} beurten gespeeld! Spel afgelopen.`;
    }

    return {
      ...next,
      claimedColsFirst,
      claimedColorsFirst,
      claimedRowsFirst,
      roundColsClaimed: new Set<number>(),
      roundColorsClaimed: new Set<EncoreColor>(),
      roundRowsClaimed: new Set<number>(),
      turn: nextTurn,
      gameOver: true,
      winnerIds,
      pendingBombBonus: false,
      pendingFreeCrosses: 0,
      lastMessage: msg,
    };
  }

  const nextFirst = (next.firstPlayerIndex + 1) % next.players.length;
  return rollEncoreDice({
    ...next,
    claimedColsFirst,
    claimedColorsFirst,
    claimedRowsFirst,
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    turn: nextTurn,
    firstPlayerIndex: nextFirst,
    currentPlayerIndex: nextFirst,
    turnOffset: 0,
    pendingBombBonus: false,
    pendingFreeCrosses: 0,
  });
}

export function applyEncoreMove(
  st: EncoreState,
  cells: [number, number][],
  options: {
    colorDieIdx?: number | null;
    numDieIdx?: number | null;
    jokersUsed?: number;
    useSpecialDie?: boolean;
    isHeartSpecial?: boolean;
    isRowBombBonus?: boolean;
    isFreeCrossBonus?: boolean;
  },
): EncoreState {
  if (st.gameOver) return st;
  const level = getLevelConfig(st.levelId);
  const pIdx = st.currentPlayerIndex;
  const player = st.players[pIdx];
  const sheet = cloneSheet(player.sheet);
  let eid = (st.latestEvent?.id ?? 0) + 1;
  const events: EncoreEvent[] = [];
  const animRef: { anim: EncoreAnimationState | null } = { anim: null };
  const opponentDelays = { count: 0 };

  const history = [...st.history.slice(-15), createSnapshot(st)];

  if (options.jokersUsed) {
    if (sheet.jokersRemaining < options.jokersUsed) return st;
    sheet.jokersRemaining -= options.jokersUsed;
    sheet.jokersUsed += options.jokersUsed;
  }

  if (options.useSpecialDie) {
    if (!level.hasSpecialDie || sheet.specialUnlocked - sheet.specialUsed <= 0) return st;
    sheet.specialUsed += 1;
    if (st.specialDie === 'bomb') {
      animRef.anim = { kind: 'bomb', cells, timestamp: Date.now() };
    }
  }

  if (options.isRowBombBonus) {
    animRef.anim = { kind: 'bomb', cells, timestamp: Date.now() };
  }

  if (options.isFreeCrossBonus) {
    if (sheet.freeCrossesPending <= 0) return st;
    sheet.freeCrossesPending -= 1;
  }

  if (options.isHeartSpecial) {
    if (!level.hasHeartTrack) return st;
    applyV2HeartSpecial({ sheet, playerName: player.name, events, nextId: () => eid++ });
    animRef.anim = { kind: 'heart', timestamp: Date.now() };
  } else {
    for (const [r, c] of cells) {
      sheet.checked[r][c] = true;
      const bCell = st.board.cells[r][c];
      if (level.hasSpecialDie && bCell.hasGoldenDie && sheet.specialUnlocked < level.maxSpecialDice) {
        sheet.specialUnlocked += 1;
        events.push({
          id: eid++,
          icon: 'specialDie',
          label: `${player.name}: gouden steen!`,
          detail: `Speciale steen vrijgespeeld (${sheet.specialUnlocked - sheet.specialUsed} klaar)`,
        });
      }
      if (level.hasDiamonds && bCell.hasDiamond) {
        const dr = advanceDiamondProgress({
          sheet,
          level,
          playerName: player.name,
          events,
          nextId: () => eid++,
        });
        if (dr.opponentDelayTriggered) opponentDelays.count += 1;
        animRef.anim = { kind: 'diamond', cells: [[r, c]], timestamp: Date.now() };
      }
    }
  }

  const bombTrigger = { flag: false };
  const roundCols = new Set(st.roundColsClaimed);
  const roundColors = new Set(st.roundColorsClaimed);
  const roundRows = new Set(st.roundRowsClaimed);

  finalizeSheetChecks({
    st,
    level,
    sheet,
    playerIdx: pIdx,
    playerName: player.name,
    events,
    nextId: () => eid++,
    triggerRowBomb: bombTrigger,
    roundCols,
    roundColors,
    roundRows,
    animRef,
    opponentDelays,
  });

  const completedColorCount = ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length;
  const xDone = level.hasXTokens && getRemainingXTokens(sheet) === 0;
  const nextPlayers = st.players.map((p, idx) => {
    if (idx === pIdx) {
      return {
        ...p,
        sheet,
        endedByColors: completedColorCount >= 2,
        endedByXTokens: xDone,
      };
    }
    if (opponentDelays.count > 0 && level.hasXTokens) {
      const oppSheet = cloneSheet(p.sheet);
      oppSheet.opponentShieldHits += opponentDelays.count;
      return { ...p, sheet: oppSheet };
    }
    return p;
  });

  const isFirstActive = st.turnOffset === 0;
  const isBonusOnly = Boolean(options.isRowBombBonus || options.isFreeCrossBonus);
  const shouldRemove = st.mode === 'multi' && isFirstActive && !isAllDiceSharedTurn(st) && !isBonusOnly;
  const colorDice = st.colorDice.map((d, i) =>
    shouldRemove && !options.useSpecialDie && options.colorDieIdx === i ? { ...d, usedByActive: true } : d,
  );
  const numberDice = st.numberDice.map((d, i) =>
    shouldRemove && !options.useSpecialDie && options.numDieIdx === i ? { ...d, usedByActive: true } : d,
  );
  const specialUsedByActive = st.specialUsedByActive || (shouldRemove && Boolean(options.useSpecialDie));

  const next: EncoreState = {
    ...st,
    players: nextPlayers,
    colorDice,
    numberDice,
    specialUsedByActive,
    roundColsClaimed: roundCols,
    roundColorsClaimed: roundColors,
    roundRowsClaimed: roundRows,
    latestEvent: events.length > 0 ? events[events.length - 1] : st.latestEvent,
    lastAnimation: animRef.anim ?? st.lastAnimation,
    history,
  };

  if (bombTrigger.flag && !player.isAi) {
    return {
      ...next,
      pendingBombBonus: true,
      lastMessage: `${player.name}: GRATIS BOM verdiend! Kies tot 4 vakjes in een 2×2 blok.`,
    };
  }

  if (level.hasXTokens && sheet.freeCrossesPending > 0 && !player.isAi && !xDone) {
    return {
      ...next,
      pendingFreeCrosses: sheet.freeCrossesPending,
      lastMessage: `${player.name}: GRATIS KRUISJE verdiend! Kies 1 aangrenzend vakje.`,
    };
  }

  // AI consumes free crosses silently or saves cleanly (no infinite loop)
  return advanceAfterPlayerAction(
    { ...next, pendingBombBonus: false, pendingFreeCrosses: 0 },
    roundCols,
    roundColors,
    roundRows,
  );
}

export function passEncoreTurn(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  const level = getLevelConfig(st.levelId);
  const pIdx = st.currentPlayerIndex;
  const player = st.players[pIdx];
  const history = [...st.history.slice(-15), createSnapshot(st)];
  let eid = (st.latestEvent?.id ?? 0) + 1;
  const events: EncoreEvent[] = [];
  let nextPlayers = st.players;
  let lastMessage = `${player.name} past.`;
  let lastAnim: EncoreAnimationState | null = st.lastAnimation;

  if (level.hasPassTrack && st.passCombo) {
    const sheet = cloneSheet(player.sheet);
    const matches = countPassMatches(st.passCombo, st.colorDice, st.numberDice);
    if (matches.total > 0) {
      const res = advancePassTrack({
        sheet,
        level,
        steps: matches.total,
        playerName: player.name,
        events,
        nextId: () => eid++,
      });
      lastMessage = `${player.name} past: ${matches.total} pass-match${matches.total > 1 ? 'es' : ''}! Passpoor → ${sheet.passTrack}/${level.passTrackLength}.`;
      if (res.freeCrossesGranted > 0 && !player.isAi) {
        const nextSt: EncoreState = {
          ...st,
          players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet } : p)),
          pendingBombBonus: false,
          pendingFreeCrosses: sheet.freeCrossesPending,
          latestEvent: events.length > 0 ? events[events.length - 1] : st.latestEvent,
          lastAnimation: { kind: 'xtoken', timestamp: Date.now() },
          lastMessage: `${lastMessage} Gratis kruisje klaar!`,
          history,
        };
        return nextSt;
      }
      if (events.length > 0) {
        lastAnim = { kind: 'xtoken', timestamp: Date.now() };
      }
      nextPlayers = st.players.map((p, i) => (i === pIdx ? { ...p, sheet } : p));
    } else {
      lastMessage = `${player.name} past (0 matches met pass-dobbelstenen).`;
    }
  }

  const next: EncoreState = {
    ...st,
    players: nextPlayers,
    pendingBombBonus: false,
    pendingFreeCrosses: 0,
    latestEvent: events.length > 0 ? events[events.length - 1] : st.latestEvent,
    lastAnimation: lastAnim,
    lastMessage,
    history,
  };
  return advanceAfterPlayerAction(
    next,
    new Set(st.roundColsClaimed),
    new Set(st.roundColorsClaimed),
    new Set(st.roundRowsClaimed),
  );
}

/** Undo last human action within the current session history stack. */
export function undoEncoreMove(st: EncoreState): EncoreState {
  if (st.history.length === 0 || st.gameOver) return st;
  const prev = st.history[st.history.length - 1];
  return {
    ...st,
    players: clonePlayers(prev.players),
    firstPlayerIndex: prev.firstPlayerIndex,
    currentPlayerIndex: prev.currentPlayerIndex,
    turnOffset: prev.turnOffset,
    turn: prev.turn,
    colorDice: prev.colorDice.map((d) => ({ ...d })),
    numberDice: prev.numberDice.map((d) => ({ ...d })),
    specialDie: prev.specialDie,
    specialUsedByActive: prev.specialUsedByActive,
    claimedColsFirst: [...prev.claimedColsFirst],
    claimedColorsFirst: { ...prev.claimedColorsFirst },
    claimedRowsFirst: [...prev.claimedRowsFirst],
    roundColsClaimed: new Set(prev.roundColsClaimed),
    roundColorsClaimed: new Set(prev.roundColorsClaimed),
    roundRowsClaimed: new Set(prev.roundRowsClaimed),
    pendingBombBonus: prev.pendingBombBonus,
    pendingFreeCrosses: prev.pendingFreeCrosses,
    lastMessage: 'Laatste zet ongedaan gemaakt.',
    history: st.history.slice(0, -1),
  };
}

export function getEncoreHint(st: EncoreState): EncoreHintSuggestion | null {
  return computeEncoreHint(st, isAllDiceSharedTurn(st));
}

export function pickEncoreAiMove(st: EncoreState): {
  cells: [number, number][];
  colorDieIdx: number | null;
  numDieIdx: number | null;
  jokersUsed: number;
} | null {
  const hint = computeEncoreHint(st, isAllDiceSharedTurn(st));
  if (!hint) return null;
  return {
    cells: hint.cells,
    colorDieIdx: hint.colorDieIdx,
    numDieIdx: hint.numDieIdx,
    jokersUsed: hint.jokersUsed,
  };
}
