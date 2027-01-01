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
  ENCORE_ROW_SCORES_FIRST,
  ENCORE_ROW_SCORES_OTHER,
  ENCORE_ROWS,
  ENCORE_SPECIAL_LABELS,
  ENCORE_START_COL,
  POWER_DIE_FACES,
  POWER_DIE_META,
  TREASURE_META,
  TREASURE_SET_BONUS,
  getChainBonusForStep,
  getComboMultiplier,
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
import { rollColorAndNumberDice, rollMysteryReward, rollPassCombo } from './rules/dice';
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
  ChainReactionEvent,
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
  MysteryRevealEvent,
  PowerDieFace,
  TreasureType,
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
  ENCORE_ROW_SCORES_FIRST,
  ENCORE_ROW_SCORES_OTHER,
  ENCORE_ROWS,
  ENCORE_SPECIAL_LABELS,
  ENCORE_START_COL,
  POWER_DIE_FACES,
  POWER_DIE_META,
  TREASURE_META,
  TREASURE_SET_BONUS,
  getChainBonusForStep,
  getComboMultiplier,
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
  ChainReactionEvent,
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
  MysteryRevealEvent,
  PowerDieFace,
  TreasureType,
};

/** Legacy preset reference (Level 3 Keer op Keer 2 board, keeps existing tests passing). */
export const ENCORE_BOARD: EncoreBoardCell[][] = getPresetBoardForLevel(3).cells;

/** Legacy metadata kept for compatibility (UI now shows 9 levels directly). */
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
    collectedTreasures: [...(s.collectedTreasures ?? [])],
    claimedTreasureCells: [...(s.claimedTreasureCells ?? [])],
    triggeredExplosions: [...(s.triggeredExplosions ?? [])],
    triggeredBonusJokers: [...(s.triggeredBonusJokers ?? [])],
    triggeredMystery: [...(s.triggeredMystery ?? [])],
    rowPoints: [...(s.rowPoints ?? Array(ENCORE_ROWS).fill(null))],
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
    powerDie: st.powerDie,
    powerDieUsedByActive: st.powerDieUsedByActive,
    claimedColsFirst: [...st.claimedColsFirst],
    claimedColorsFirst: { ...st.claimedColorsFirst },
    claimedRowsFirst: [...st.claimedRowsFirst],
    roundColsClaimed: [...st.roundColsClaimed],
    roundColorsClaimed: [...st.roundColorsClaimed],
    roundRowsClaimed: [...st.roundRowsClaimed],
    pendingBombBonus: st.pendingBombBonus,
    pendingFreeCrosses: st.pendingFreeCrosses,
    pendingAnyFreeCrosses: st.pendingAnyFreeCrosses,
    pendingExplosionCols: [...st.pendingExplosionCols],
    pendingExplosionCount: st.pendingExplosionCount,
    activeChainCount: st.activeChainCount,
    activeChainBonus: st.activeChainBonus,
    turnBonusPointsAccum: st.turnBonusPointsAccum,
    turnHadCompletion: st.turnHadCompletion,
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
    collectedTreasures: [],
    claimedTreasureCells: [],
    triggeredExplosions: [],
    triggeredBonusJokers: [],
    triggeredMystery: [],
    rowPoints: Array(ENCORE_ROWS).fill(null),
    treasurePoints: 0,
    treasureSetBonus: 0,
    chainBonusPoints: 0,
    comboStreak: 0,
    comboBonusPoints: 0,
    mysteryBonusPoints: 0,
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
    powerDie: 'bomb',
    powerDieUsedByActive: false,
    passCombo,
    claimedColsFirst: Array(ENCORE_COLS).fill(false),
    claimedColorsFirst: { green: false, yellow: false, blue: false, pink: false, orange: false },
    claimedRowsFirst: Array(ENCORE_ROWS).fill(false),
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    pendingBombBonus: false,
    pendingFreeCrosses: 0,
    pendingAnyFreeCrosses: 0,
    pendingExplosionCols: [],
    pendingExplosionCount: 0,
    activeChainCount: 0,
    activeChainBonus: 0,
    turnBonusPointsAccum: 0,
    turnHadCompletion: false,
    chainEvent: null,
    mysteryReveal: null,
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
  // New core concept starting from Level 1: ALWAYS 2 color dice + 2 number dice + 1 Power Die!
  const rolled = rollColorAndNumberDice({
    rngState: st.rngState,
    dieCount: 2,
    includeSpecialDie: level.hasSpecialDie,
  });

  const curName = st.players[st.currentPlayerIndex]?.name ?? 'Speler';
  const powerLabel = POWER_DIE_META[rolled.powerDie].name;
  const msg =
    st.turn === 0
      ? `${curName}: kies 1 kleur + 1 getal, of de Power Die (${powerLabel})! Start in kolom H.`
      : isAllDiceSharedTurn(st)
        ? `Beurt ${st.turn + 1}: alle spelers mogen uit alle dobbelstenen of de Power Die (${powerLabel}) kiezen!`
        : `${curName}: kies 1 kleur + 1 getal, of de Power Die (${powerLabel}).`;

  return {
    ...st,
    rngState: rolled.rngState,
    colorDice: rolled.colorDice,
    numberDice: rolled.numberDice,
    specialDie: rolled.specialDie,
    specialUsedByActive: false,
    powerDie: rolled.powerDie,
    powerDieUsedByActive: false,
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    activeChainCount: 0,
    activeChainBonus: 0,
    turnBonusPointsAccum: 0,
    turnHadCompletion: false,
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
  chainTracker: { count: number; bonus: number; triggers: string[] };
  turnTracker: { bonusPoints: number; hadCompletion: boolean };
  explosionQueue: { cols: number[]; count: number };
}) {
  const {
    st,
    level,
    sheet,
    playerName,
    events,
    nextId,
    triggerRowBomb,
    roundCols,
    roundColors,
    roundRows,
    animRef,
    opponentDelays,
    chainTracker,
    turnTracker,
    explosionQueue,
  } = params;
  const cells = st.board.cells;

  const registerChainStep = (label: string) => {
    chainTracker.count += 1;
    chainTracker.triggers.push(label);
    if (level.hasChainReactions && chainTracker.count >= 2) {
      const bonus = getChainBonusForStep(chainTracker.count);
      chainTracker.bonus += bonus;
      sheet.chainBonusPoints = (sheet.chainBonusPoints ?? 0) + bonus;
      turnTracker.bonusPoints += bonus;
    }
  };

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
      const pts = level.ruleset === 'treasure' ? (isFirst ? 10 : 6) : isFirst ? 5 : 3;
      sheet.completedColors[color] = pts;
      roundColors.add(color);
      turnTracker.hadCompletion = true;
      turnTracker.bonusPoints += pts;
      registerChainStep(`kleur ${ENCORE_COLOR_LABELS[color]}`);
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
        turnTracker.hadCompletion = true;
        turnTracker.bonusPoints += 5;
        animRef.anim = { kind: 'row', timestamp: Date.now() };
      }
    }
  }

  // Level 8 & 9: Row completion points (first player earns more points)
  if (level.hasRowScores && !level.hasRowBonuses) {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      if (sheet.completedRows[r]) continue;
      if (sheet.checked[r].every(Boolean)) {
        const isFirst = !st.claimedRowsFirst[r];
        const pts = isFirst ? ENCORE_ROW_SCORES_FIRST[r] : ENCORE_ROW_SCORES_OTHER[r];
        sheet.completedRows[r] = true;
        sheet.rowPoints[r] = pts;
        roundRows.add(r);
        turnTracker.hadCompletion = true;
        turnTracker.bonusPoints += pts;
        registerChainStep(`rij ${ENCORE_ROW_LABELS[r]}`);
        animRef.anim = { kind: 'row', timestamp: Date.now() };
        events.push({
          id: nextId(),
          icon: 'points',
          label: `${playerName}: rij ${ENCORE_ROW_LABELS[r]} vol!`,
          detail: isFirst ? `Eerste! +${pts} punten!` : `+${pts} punten!`,
        });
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
      turnTracker.hadCompletion = true;
      turnTracker.bonusPoints += pts;
      registerChainStep(`kolom ${ENCORE_COL_LABELS[c]}`);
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

      // Level 8 & 9: Explosion triggers when a column containing a bomb tile is completed!
      if (level.hasExplosions) {
        for (let r = 0; r < ENCORE_ROWS; r++) {
          const expKey = `${r},${c}`;
          if (cells[r][c].hasExplosion && !sheet.triggeredExplosions.includes(expKey)) {
            sheet.triggeredExplosions.push(expKey);
            const adjCols = [c - 1, c + 1].filter(
              (ac) =>
                ac >= 0 &&
                ac < ENCORE_COLS &&
                sheet.checked.some((row) => !row[ac]),
            );
            if (adjCols.length > 0) {
              adjCols.forEach((ac) => {
                if (!explosionQueue.cols.includes(ac)) explosionQueue.cols.push(ac);
              });
              explosionQueue.count = Math.min(6, explosionQueue.count + 3);
              registerChainStep(`explosie kolom ${ENCORE_COL_LABELS[c]}`);
              animRef.anim = { kind: 'bomb', cells: [[r, c]], timestamp: Date.now() };
              events.push({
                id: nextId(),
                icon: 'bomb',
                label: `${playerName}: EXPLOSIE in kolom ${ENCORE_COL_LABELS[c]}!`,
                detail: `Kruis tot 3 extra vakjes aan in aangrenzende kolom${adjCols.length > 1 ? 'men' : ''}!`,
              });
            }
          }
        }
      }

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
      activeChainCount: 0,
      activeChainBonus: 0,
      turnBonusPointsAccum: 0,
      turnHadCompletion: false,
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
      pendingAnyFreeCrosses: 0,
      pendingExplosionCols: [],
      pendingExplosionCount: 0,
      activeChainCount: 0,
      activeChainBonus: 0,
      turnBonusPointsAccum: 0,
      turnHadCompletion: false,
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
    pendingAnyFreeCrosses: 0,
    pendingExplosionCols: [],
    pendingExplosionCount: 0,
  });
}

function finalizeComboStreakForTurn(
  level: EncoreLevelConfig,
  sheet: EncoreSheet,
  turnBonusPoints: number,
  turnHadCompletion: boolean,
  playerName: string,
  events: EncoreEvent[],
  nextId: () => number,
) {
  if (!level.hasComboMultiplier) return;
  if (turnHadCompletion) {
    sheet.comboStreak = (sheet.comboStreak ?? 0) + 1;
    const mult = getComboMultiplier(sheet.comboStreak);
    if (mult > 1 && turnBonusPoints > 0) {
      const extra = Math.round(turnBonusPoints * (mult - 1));
      if (extra > 0) {
        sheet.comboBonusPoints = (sheet.comboBonusPoints ?? 0) + extra;
        events.push({
          id: nextId(),
          icon: 'star',
          label: `${playerName}: COMBO ×${mult} (${sheet.comboStreak} op rij)!`,
          detail: `+${extra} extra combo-bonuspunten!`,
        });
      }
    }
  } else {
    sheet.comboStreak = 0;
  }
}

export function applyEncoreMove(
  st: EncoreState,
  cells: [number, number][],
  options: {
    colorDieIdx?: number | null;
    numDieIdx?: number | null;
    jokersUsed?: number;
    useSpecialDie?: boolean;
    usePowerDie?: boolean;
    isHeartSpecial?: boolean;
    isRowBombBonus?: boolean;
    isFreeCrossBonus?: boolean;
    isAnyFreeCrossBonus?: boolean;
    isExplosionBonus?: boolean;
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
  let rngState = st.rngState;
  let mysteryReveal: MysteryRevealEvent | null = null;

  const isBonusOnly = Boolean(
    options.isRowBombBonus ||
      options.isFreeCrossBonus ||
      options.isAnyFreeCrossBonus ||
      options.isExplosionBonus,
  );

  const chainTracker = {
    count: isBonusOnly ? st.activeChainCount : 0,
    bonus: isBonusOnly ? st.activeChainBonus : 0,
    triggers: [] as string[],
  };
  const turnTracker = {
    bonusPoints: isBonusOnly ? st.turnBonusPointsAccum : 0,
    hadCompletion: isBonusOnly ? st.turnHadCompletion : false,
  };
  const explosionQueue = {
    cols: options.isExplosionBonus ? [] : [...st.pendingExplosionCols],
    count: options.isExplosionBonus ? 0 : st.pendingExplosionCount,
  };
  let nextPendingAnyFreeCrosses = options.isAnyFreeCrossBonus
    ? Math.max(0, st.pendingAnyFreeCrosses - 1)
    : st.pendingAnyFreeCrosses;

  const registerChainTrigger = (label: string) => {
    chainTracker.count += 1;
    chainTracker.triggers.push(label);
    if (level.hasChainReactions && chainTracker.count >= 2) {
      const bonus = getChainBonusForStep(chainTracker.count);
      chainTracker.bonus += bonus;
      sheet.chainBonusPoints = (sheet.chainBonusPoints ?? 0) + bonus;
      turnTracker.bonusPoints += bonus;
    }
  };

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

  if (options.usePowerDie) {
    animRef.anim = { kind: 'power', cells, timestamp: Date.now() };
  }

  if (options.isRowBombBonus || options.isExplosionBonus) {
    animRef.anim = { kind: 'bomb', cells, timestamp: Date.now() };
  }

  if (options.isFreeCrossBonus) {
    if (sheet.freeCrossesPending <= 0) return st;
    sheet.freeCrossesPending -= 1;
  }

  const processCellRewards = (r: number, c: number) => {
    const bCell = st.board.cells[r][c];
    const key = `${r},${c}`;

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

    // Level 8 & 9: Treasure chests (ONLY if column was NOT completed in a previous turn!)
    if (
      level.hasTreasures &&
      bCell.treasure &&
      !sheet.claimedTreasureCells.includes(key) &&
      !st.claimedColsFirst[c]
    ) {
      const tType = bCell.treasure;
      const meta = TREASURE_META[tType];
      sheet.claimedTreasureCells.push(key);
      if (!sheet.collectedTreasures.includes(tType)) {
        sheet.collectedTreasures.push(tType);
      }
      turnTracker.hadCompletion = true;
      animRef.anim = { kind: 'treasure', cells: [[r, c]], timestamp: Date.now() };

      if (tType === 'magic') {
        sheet.jokersRemaining += meta.jokers;
        sheet.jokersUnlocked += meta.jokers;
        registerChainTrigger('Magische schat (+2 jokers)');
        events.push({
          id: eid++,
          icon: 'jokerExcl',
          label: `${player.name}: Magische schat!`,
          detail: `+${meta.jokers} gratis jokers verdiend!`,
        });
      } else {
        sheet.treasurePoints = (sheet.treasurePoints ?? 0) + meta.points;
        turnTracker.bonusPoints += meta.points;
        registerChainTrigger(meta.name);
        events.push({
          id: eid++,
          icon: 'points',
          label: `${player.name}: ${meta.name}!`,
          detail: `${meta.rewardLabel}!`,
        });
      }

      // Check 3 distinct treasure types set bonus (+100 points!)
      if (sheet.collectedTreasures.length >= 3 && (sheet.treasureSetBonus ?? 0) === 0) {
        sheet.treasureSetBonus = TREASURE_SET_BONUS;
        turnTracker.bonusPoints += TREASURE_SET_BONUS;
        registerChainTrigger('3 verschillende schatten (+100)');
        events.push({
          id: eid++,
          icon: 'star',
          label: `${player.name}: SCHATTENSET COMPLEET!`,
          detail: `3 verschillende schatten verzameld → +${TREASURE_SET_BONUS} punten!`,
        });
      }
    }

    // Level 8 & 9: Bonus Joker tile (+1 extra free cross anywhere!)
    if (level.hasBonusJokers && bCell.hasBonusJoker && !sheet.triggeredBonusJokers.includes(key)) {
      sheet.triggeredBonusJokers.push(key);
      nextPendingAnyFreeCrosses += 1;
      registerChainTrigger('Bonus Joker');
      animRef.anim = { kind: 'chain', cells: [[r, c]], timestamp: Date.now() };
      events.push({
        id: eid++,
        icon: 'jokerExcl',
        label: `${player.name}: Bonus Joker vakje!`,
        detail: 'Je mag direct nog 1 willekeurig vakje aankruisen!',
      });
    }

    // Level 9: Mystery tile (? — ONLY if column was NOT completed in a previous turn!)
    if (
      level.hasMysteryTiles &&
      bCell.hasMystery &&
      !sheet.triggeredMystery.includes(key) &&
      !st.claimedColsFirst[c]
    ) {
      sheet.triggeredMystery.push(key);
      const rolledM = rollMysteryReward(rngState);
      rngState = rolledM.rngState;
      const rw = rolledM.reward;
      registerChainTrigger('Mysterie-vakje');
      animRef.anim = { kind: 'mystery', cells: [[r, c]], timestamp: Date.now() };

      if (rw === 'joker') {
        sheet.jokersRemaining += 1;
        sheet.jokersUnlocked += 1;
        mysteryReveal = { type: rw, label: 'Mysterie onthuld!', reward: 'Gratis Joker (+1)', row: r, col: c };
      } else if (rw === 'points5') {
        sheet.mysteryBonusPoints = (sheet.mysteryBonusPoints ?? 0) + 5;
        turnTracker.bonusPoints += 5;
        mysteryReveal = { type: rw, label: 'Mysterie onthuld!', reward: '+5 bonuspunten!', row: r, col: c };
      } else if (rw === 'points10') {
        sheet.mysteryBonusPoints = (sheet.mysteryBonusPoints ?? 0) + 10;
        turnTracker.bonusPoints += 10;
        mysteryReveal = { type: rw, label: 'Mysterie onthuld!', reward: '+10 bonuspunten!', row: r, col: c };
      } else {
        nextPendingAnyFreeCrosses += 1;
        mysteryReveal = { type: rw, label: 'Mysterie onthuld!', reward: 'Extra vakje aankruisen!', row: r, col: c };
      }
      events.push({
        id: eid++,
        icon: 'star',
        label: `${player.name}: Mysterie (?)`,
        detail: mysteryReveal.reward,
      });
    }
  };

  if (options.isHeartSpecial) {
    if (!level.hasHeartTrack) return st;
    applyV2HeartSpecial({ sheet, playerName: player.name, events, nextId: () => eid++ });
    animRef.anim = { kind: 'heart', timestamp: Date.now() };
  } else {
    for (const [r, c] of cells) {
      sheet.checked[r][c] = true;
      processCellRewards(r, c);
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
    chainTracker,
    turnTracker,
    explosionQueue,
  });

  // For AI players on L8-9, auto-resolve any triggered explosions and bonus crosses cleanly
  if (player.isAi && (explosionQueue.count > 0 || nextPendingAnyFreeCrosses > 0)) {
    let guard = 0;
    while (explosionQueue.count > 0 && guard < 3) {
      guard += 1;
      const picked: [number, number][] = [];
      for (const ec of explosionQueue.cols) {
        for (let r = 0; r < ENCORE_ROWS; r++) {
          if (!sheet.checked[r][ec] && picked.length < Math.min(3, explosionQueue.count)) {
            picked.push([r, ec]);
          }
        }
      }
      explosionQueue.count = 0;
      explosionQueue.cols = [];
      for (const [er, ec] of picked) {
        sheet.checked[er][ec] = true;
        processCellRewards(er, ec);
      }
      if (picked.length > 0) {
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
          chainTracker,
          turnTracker,
          explosionQueue,
        });
      }
    }
    if (nextPendingAnyFreeCrosses > 0) {
      sheet.jokersRemaining += nextPendingAnyFreeCrosses;
      sheet.jokersUnlocked += nextPendingAnyFreeCrosses;
      nextPendingAnyFreeCrosses = 0;
    }
  }

  let chainEvent: ChainReactionEvent | null = null;
  if (level.hasChainReactions && chainTracker.count >= 2 && chainTracker.bonus > 0) {
    chainEvent = {
      count: chainTracker.count,
      bonus: chainTracker.bonus,
      summary: chainTracker.triggers.slice(0, 4).join(' → '),
    };
    animRef.anim = { kind: 'chain', timestamp: Date.now() };
  }

  const completedColorCount = ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length;
  const xDone = level.hasXTokens && getRemainingXTokens(sheet) === 0;
  const nextPlayersBase = () =>
    st.players.map((p, idx) => {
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
  const shouldRemove = st.mode === 'multi' && isFirstActive && !isAllDiceSharedTurn(st) && !isBonusOnly;
  const colorDice = st.colorDice.map((d, i) =>
    shouldRemove && !options.useSpecialDie && !options.usePowerDie && options.colorDieIdx === i
      ? { ...d, usedByActive: true }
      : d,
  );
  const numberDice = st.numberDice.map((d, i) =>
    shouldRemove && !options.useSpecialDie && !options.usePowerDie && options.numDieIdx === i
      ? { ...d, usedByActive: true }
      : d,
  );
  const specialUsedByActive = st.specialUsedByActive || (shouldRemove && Boolean(options.useSpecialDie));
  const powerDieUsedByActive = st.powerDieUsedByActive || (shouldRemove && Boolean(options.usePowerDie));

  const baseNext: EncoreState = {
    ...st,
    rngState,
    players: nextPlayersBase(),
    colorDice,
    numberDice,
    specialUsedByActive,
    powerDieUsedByActive,
    roundColsClaimed: roundCols,
    roundColorsClaimed: roundColors,
    roundRowsClaimed: roundRows,
    activeChainCount: chainTracker.count,
    activeChainBonus: chainTracker.bonus,
    turnBonusPointsAccum: turnTracker.bonusPoints,
    turnHadCompletion: turnTracker.hadCompletion,
    chainEvent: chainEvent ?? (isBonusOnly ? st.chainEvent : null),
    mysteryReveal,
    latestEvent: events.length > 0 ? events[events.length - 1] : st.latestEvent,
    lastAnimation: animRef.anim ?? st.lastAnimation,
    history,
  };

  if (bombTrigger.flag && !player.isAi) {
    return {
      ...baseNext,
      pendingBombBonus: true,
      lastMessage: `${player.name}: GRATIS BOM verdiend! Kies tot 4 vakjes in een 2×2 blok.`,
    };
  }

  // Interactive Explosion bonus (L8–9): adjacent cols, up to 3 cells
  if (explosionQueue.count > 0 && explosionQueue.cols.length > 0 && !player.isAi) {
    return {
      ...baseNext,
      pendingExplosionCols: explosionQueue.cols,
      pendingExplosionCount: explosionQueue.count,
      pendingAnyFreeCrosses: nextPendingAnyFreeCrosses,
      lastMessage: `${player.name}: EXPLOSIE! Kruis tot ${Math.min(3, explosionQueue.count)} vakjes aan in de gemarkeerde buurkolommen.`,
    };
  }

  // Interactive Bonus Joker / Mystery free cross anywhere (L8–9)
  if (nextPendingAnyFreeCrosses > 0 && !player.isAi) {
    return {
      ...baseNext,
      pendingAnyFreeCrosses: nextPendingAnyFreeCrosses,
      pendingExplosionCols: [],
      pendingExplosionCount: 0,
      lastMessage: `${player.name}: GRATIS KRUISJE! Kies 1 willekeurig leeg vakje op het bord.`,
    };
  }

  if (level.hasXTokens && sheet.freeCrossesPending > 0 && !player.isAi && !xDone) {
    return {
      ...baseNext,
      pendingFreeCrosses: sheet.freeCrossesPending,
      lastMessage: `${player.name}: GRATIS KRUISJE verdiend! Kies 1 aangrenzend vakje.`,
    };
  }

  // End of this player's turn -> apply Level 9 Combo Multiplier strictly to this turn's bonus points!
  finalizeComboStreakForTurn(
    level,
    sheet,
    turnTracker.bonusPoints,
    turnTracker.hadCompletion,
    player.name,
    events,
    () => eid++,
  );

  const finalNext: EncoreState = {
    ...baseNext,
    players: nextPlayersBase(),
    latestEvent: events.length > 0 ? events[events.length - 1] : baseNext.latestEvent,
  };

  return advanceAfterPlayerAction(
    {
      ...finalNext,
      pendingBombBonus: false,
      pendingFreeCrosses: 0,
      pendingAnyFreeCrosses: 0,
      pendingExplosionCols: [],
      pendingExplosionCount: 0,
    },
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

  if (level.hasComboMultiplier && player.sheet.comboStreak > 0) {
    const sheetCopy = cloneSheet(player.sheet);
    sheetCopy.comboStreak = 0;
    nextPlayers = st.players.map((p, i) => (i === pIdx ? { ...p, sheet: sheetCopy } : p));
  }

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
    pendingAnyFreeCrosses: 0,
    pendingExplosionCols: [],
    pendingExplosionCount: 0,
    activeChainCount: 0,
    activeChainBonus: 0,
    turnBonusPointsAccum: 0,
    turnHadCompletion: false,
    chainEvent: null,
    mysteryReveal: null,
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
    powerDie: prev.powerDie,
    powerDieUsedByActive: prev.powerDieUsedByActive,
    claimedColsFirst: [...prev.claimedColsFirst],
    claimedColorsFirst: { ...prev.claimedColorsFirst },
    claimedRowsFirst: [...prev.claimedRowsFirst],
    roundColsClaimed: new Set(prev.roundColsClaimed),
    roundColorsClaimed: new Set(prev.roundColorsClaimed),
    roundRowsClaimed: new Set(prev.roundRowsClaimed),
    pendingBombBonus: prev.pendingBombBonus,
    pendingFreeCrosses: prev.pendingFreeCrosses,
    pendingAnyFreeCrosses: prev.pendingAnyFreeCrosses,
    pendingExplosionCols: [...prev.pendingExplosionCols],
    pendingExplosionCount: prev.pendingExplosionCount,
    activeChainCount: prev.activeChainCount,
    activeChainBonus: prev.activeChainBonus,
    turnBonusPointsAccum: prev.turnBonusPointsAccum,
    turnHadCompletion: prev.turnHadCompletion,
    chainEvent: null,
    mysteryReveal: null,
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
  usePowerDie?: boolean;
  isAnyFreeCrossBonus?: boolean;
  isExplosionBonus?: boolean;
} | null {
  const hint = computeEncoreHint(st, isAllDiceSharedTurn(st));
  if (!hint) return null;
  return {
    cells: hint.cells,
    colorDieIdx: hint.colorDieIdx,
    numDieIdx: hint.numDieIdx,
    jokersUsed: hint.jokersUsed,
    usePowerDie: hint.usePowerDie,
  };
}
