import {
  getAvailableActions,
  getRoundsForPlayerCount,
  type ActionTrackState,
  type CleverMode,
} from '../../rollchain/types';

const createActionTrack = (): ActionTrackState => ({ unlocked: 0, used: 0 });
const unlockNextAction = (track: ActionTrackState, max = 6): ActionTrackState => ({
  ...track,
  unlocked: Math.min(max, track.unlocked + 1),
});
const useNextAction = (track: ActionTrackState): ActionTrackState => ({
  ...track,
  used: Math.min(track.unlocked, track.used + 1),
});

export type PCColor = 'yellow' | 'blue' | 'green' | 'orange' | 'purple' | 'white';
export type PCArea = 'yellow' | 'blue' | 'green' | 'orange' | 'purple';

export const PC_COLOR_LABELS: Record<PCColor, string> = {
  yellow: 'Geel',
  blue: 'Blauw',
  green: 'Groen',
  orange: 'Oranje',
  purple: 'Paars',
  white: 'Wit (Joker)',
};

export const PC_DICE_COLORS: PCColor[] = ['yellow', 'blue', 'green', 'orange', 'purple', 'white'];

export const PC_YELLOW_GRID: (number | 'X')[][] = [
  [3, 6, 5, 'X'],
  [2, 1, 'X', 5],
  [1, 'X', 2, 4],
  ['X', 3, 4, 6],
];
export const PC_YELLOW_COL_POINTS = [10, 14, 16, 20];

export const PC_BLUE_GRID: (number | null)[][] = [
  [null, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
];
export const PC_BLUE_SCORES = [0, 1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56];

export const PC_GREEN_MINS = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6];
export const PC_GREEN_SCORES = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66];

export const PC_ORANGE_MULT = [1, 1, 1, 2, 1, 1, 2, 1, 2, 1, 3];

export type PCBonusKind =
  | 'reroll'
  | 'extraDie'
  | 'fox'
  | 'freeYellow'
  | 'freeBlue'
  | 'freeGreen'
  | 'freeOrange4'
  | 'freeOrange5'
  | 'freeOrange6'
  | 'freePurple6'
  | 'round4X'
  | 'round4Six'
  | 'chooseX'
  | 'choose6';

export const PC_YELLOW_ROW_BONUS: PCBonusKind[] = ['freeBlue', 'freeOrange4', 'freeGreen', 'fox'];
export const PC_BLUE_ROW_BONUS: PCBonusKind[] = ['freeOrange5', 'freeYellow', 'fox'];
export const PC_BLUE_COL_BONUS: PCBonusKind[] = ['reroll', 'freeGreen', 'freePurple6', 'extraDie'];

export const PC_GREEN_BONUS: (PCBonusKind | null)[] = [
  null,
  null,
  null,
  'extraDie',
  null,
  'freeBlue',
  'fox',
  null,
  'freePurple6',
  'reroll',
  null,
];

export const PC_ORANGE_BONUS: (PCBonusKind | null)[] = [
  null,
  null,
  'reroll',
  null,
  'freeYellow',
  'extraDie',
  null,
  'fox',
  null,
  'freePurple6',
  null,
];

export const PC_PURPLE_BONUS: (PCBonusKind | null)[] = [
  null,
  null,
  'reroll',
  'freeBlue',
  'extraDie',
  'freeYellow',
  'fox',
  'reroll',
  'freeGreen',
  'freeOrange6',
  'extraDie',
];

export const PC_BONUS_LABELS: Record<PCBonusKind, string> = {
  reroll: 'Opnieuw gooien',
  extraDie: 'Extra steen (+1)',
  fox: 'Uil (eindbonus)',
  freeYellow: 'Gratis Geel (X)',
  freeBlue: 'Gratis Blauw (X)',
  freeGreen: 'Gratis Groen (X)',
  freeOrange4: 'Gratis Oranje 4',
  freeOrange5: 'Gratis Oranje 5',
  freeOrange6: 'Gratis Oranje 6',
  freePurple6: 'Gratis Paars 6',
  round4X: 'Ronde 4: Gratis X (Geel/Blauw/Groen)',
  round4Six: 'Ronde 4: Gratis 6 (Oranje/Paars)',
  chooseX: 'Kies X (Geel/Blauw/Groen)',
  choose6: 'Kies 6 (Oranje/Paars)',
};

export interface PCDie {
  id: number;
  color: PCColor;
  value: number;
  location: 'cup' | 'active' | 'used' | 'tray';
}

export interface PCSheet {
  yellow: boolean[][];
  yellowRowClaimed: boolean[];
  yellowColClaimed: boolean[];
  yellowDiagClaimed: boolean;
  blue: boolean[][];
  blueRowClaimed: boolean[];
  blueColClaimed: boolean[];
  greenCount: number;
  orange: number[]; // values written after multiplier
  purple: number[]; // raw die values (1..6)
  actions: {
    reroll: ActionTrackState;
    extraDie: ActionTrackState;
  };
  foxes: number;
}

export interface PCPlayer {
  id: string;
  name: string;
  isAi: boolean;
  sheet: PCSheet;
}

export interface PCTarget {
  area: PCArea;
  row?: number;
  col?: number;
  slotIndex?: number;
  value?: number;
  label: string;
  scoreGain: number;
}

export type PCPhase =
  | 'readyToRoll'
  | 'selectDie'
  | 'postActive'
  | 'passiveOffer'
  | 'postPassive'
  | 'extraDie'
  | 'freeBonus'
  | 'round4Choice'
  | 'gameOver';

export interface PCState {
  seed: number;
  mode: CleverMode;
  round: number;
  maxRounds: number;
  activePlayerIndex: number;
  passivePlayerIndex: number | null;
  phase: PCPhase;
  dice: PCDie[];
  rollsLeft: number;
  rollsUsedThisTurn: number;
  extraUsedDiceIdsThisTurn: number[];
  extraDeclinedPlayerIds?: string[];
  soloHalfTurn: 'active' | 'passive';
  players: PCPlayer[];
  bonusQueue: { playerIdx: number; kind: PCBonusKind; returnPhase: PCPhase }[];
  pendingRound4Choice: number[];
  latestEvent: { id: number; label: string; detail: string } | null;
  eventSeq: number;
  lastMessage: string;
  winnerIds: string[];
  extraReturnPhase?: PCPhase | null;
  extraDiePlayerIndex?: number | null;
}

export function createEmptyPCSheet(): PCSheet {
  return {
    yellow: PC_YELLOW_GRID.map((row) => row.map((v) => v === 'X')),
    yellowRowClaimed: [false, false, false, false],
    yellowColClaimed: [false, false, false, false],
    yellowDiagClaimed: false,
    blue: PC_BLUE_GRID.map((row) => row.map(() => false)),
    blueRowClaimed: [false, false, false],
    blueColClaimed: [false, false, false, false],
    greenCount: 0,
    orange: [],
    purple: [],
    actions: {
      reroll: createActionTrack(),
      extraDie: createActionTrack(),
    },
    foxes: 0,
  };
}

export function computePCScores(sheet: PCSheet) {
  let yellow = 0;
  for (let c = 0; c < 4; c++) {
    if (sheet.yellow[0][c] && sheet.yellow[1][c] && sheet.yellow[2][c] && sheet.yellow[3][c]) {
      yellow += PC_YELLOW_COL_POINTS[c];
    }
  }
  const blueCount = sheet.blue.flat().filter(Boolean).length;
  const blue = PC_BLUE_SCORES[Math.min(11, blueCount)] ?? 0;
  const green = PC_GREEN_SCORES[Math.min(11, sheet.greenCount)] ?? 0;
  const orange = sheet.orange.reduce((sum, v) => sum + v, 0);
  const purple = sheet.purple.reduce((sum, v) => sum + v, 0);
  const lowest = Math.min(yellow, blue, green, orange, purple);
  const foxTotal = sheet.foxes * lowest;
  return {
    yellow,
    blue,
    blueCount,
    green,
    orange,
    purple,
    lowest,
    foxTotal,
    total: yellow + blue + green + orange + purple + foxTotal,
  };
}

export function getPCSoloRank(score: number): { stars: number; label: string } {
  if (score > 280) return { stars: 5, label: 'You’re so clever!' };
  if (score >= 260) return { stars: 4, label: 'Are you Einstein?' };
  if (score >= 240) return { stars: 4, label: 'What a genius!' };
  if (score >= 220) return { stars: 3, label: 'Impressive!' };
  if (score >= 200) return { stars: 3, label: 'Hats off to you!' };
  if (score >= 180) return { stars: 2, label: 'Great result!' };
  if (score >= 160) return { stars: 2, label: 'That was pretty good.' };
  if (score >= 140) return { stars: 1, label: 'Not bad… you could do better.' };
  return { stars: 0, label: 'Try harder!' };
}

function makeDice(): PCDie[] {
  return PC_DICE_COLORS.map((color, id) => ({
    id,
    color,
    value: 1 + Math.floor(Math.random() * 6),
    location: 'cup',
  }));
}

function applyRoundBonuses(state: PCState): PCState {
  const next = cloneState(state);
  const r = next.round;
  if (r === 1 || r === 3) {
    for (const p of next.players) {
      p.sheet.actions.reroll = unlockNextAction(p.sheet.actions.reroll);
    }
    pushEvent(next, `Ronde ${r} bonus`, 'Iedereen krijgt 1× Opnieuw gooien');
  } else if (r === 2) {
    for (const p of next.players) {
      p.sheet.actions.extraDie = unlockNextAction(p.sheet.actions.extraDie);
    }
    pushEvent(next, 'Ronde 2 bonus', 'Iedereen krijgt 1× Extra steen (+1)');
  } else if (r === 4) {
    next.pendingRound4Choice = next.players.map((_, idx) => idx);
    next.phase = 'round4Choice';
    next.lastMessage = 'Ronde 4 bonus: kies gratis X (Geel/Blauw/Groen) of gratis 6 (Oranje/Paars)!';
    pushEvent(next, 'Ronde 4 bonus', 'Kies X of 6');
  }
  return next;
}

export function createPCGame(opts: {
  mode: CleverMode;
  players: { id: string; name: string; isAi: boolean }[];
}): PCState {
  const maxRounds = opts.mode === 'solo' ? 6 : getRoundsForPlayerCount(opts.players.length);
  const initial: PCState = {
    seed: Date.now() + Math.floor(Math.random() * 10000),
    mode: opts.mode,
    round: 1,
    maxRounds,
    activePlayerIndex: 0,
    passivePlayerIndex: null,
    phase: 'readyToRoll',
    dice: makeDice(),
    rollsLeft: 3,
    rollsUsedThisTurn: 0,
    extraUsedDiceIdsThisTurn: [],
    soloHalfTurn: 'active',
    players: opts.players.map((p) => ({ ...p, sheet: createEmptyPCSheet() })),
    bonusQueue: [],
    pendingRound4Choice: [],
    latestEvent: null,
    eventSeq: 0,
    lastMessage: 'Klik op Gooi (of het kleed) om de 6 dobbelstenen te gooien.',
    winnerIds: [],
  };
  return applyRoundBonuses(initial);
}

function cloneState(state: PCState): PCState {
  return {
    ...state,
    dice: state.dice.map((d) => ({ ...d })),
    extraUsedDiceIdsThisTurn: [...state.extraUsedDiceIdsThisTurn],
    players: state.players.map((p) => ({
      ...p,
      sheet: {
        ...p.sheet,
        yellow: p.sheet.yellow.map((r) => [...r]),
        yellowRowClaimed: [...p.sheet.yellowRowClaimed],
        yellowColClaimed: [...p.sheet.yellowColClaimed],
        blue: p.sheet.blue.map((r) => [...r]),
        blueRowClaimed: [...p.sheet.blueRowClaimed],
        blueColClaimed: [...p.sheet.blueColClaimed],
        orange: [...p.sheet.orange],
        purple: [...p.sheet.purple],
        actions: {
          reroll: { ...p.sheet.actions.reroll },
          extraDie: { ...p.sheet.actions.extraDie },
        },
      },
    })),
    bonusQueue: state.bonusQueue.map((b) => ({ ...b })),
    pendingRound4Choice: [...state.pendingRound4Choice],
    winnerIds: [...state.winnerIds],
  };
}

function pushEvent(state: PCState, label: string, detail: string) {
  state.eventSeq += 1;
  state.latestEvent = { id: state.eventSeq, label, detail };
}

export function getPCActiveDice(state: PCState): PCDie[] {
  return state.dice.filter((d) => d.location === 'active');
}

export function getPCTrayDice(state: PCState): PCDie[] {
  return state.dice.filter((d) => d.location === 'tray');
}

export function getPCPassiveOfferPool(state: PCState): {
  dice: PCDie[];
  trayDice: PCDie[];
  opponentDice: PCDie[];
  usingOpponentFallback: boolean;
} {
  const pIdx = state.passivePlayerIndex ?? state.activePlayerIndex;
  const sheet = state.players[pIdx].sheet;
  const trayDice = getPCTrayDice(state);
  const opponentDice = state.dice.filter((d) => d.location === 'used');
  const trayHasMove = trayDice.some((d) => getPCValidTargets(sheet, d, state.dice).length > 0);
  if (trayHasMove) {
    return { dice: trayDice, trayDice, opponentDice, usingOpponentFallback: false };
  }
  const fallbackDice = state.dice.filter((d) => d.location === 'tray' || d.location === 'used');
  return { dice: fallbackDice, trayDice, opponentDice, usingOpponentFallback: true };
}

export function hasPCValidActiveMove(state: PCState): boolean {
  const sheet = state.players[state.activePlayerIndex].sheet;
  return getPCActiveDice(state).some((d) => getPCValidTargets(sheet, d, state.dice).length > 0);
}

export function hasPCValidPassiveMove(state: PCState): boolean {
  const pIdx = state.passivePlayerIndex ?? state.activePlayerIndex;
  const sheet = state.players[pIdx].sheet;
  return getPCPassiveOfferPool(state).dice.some((d) => getPCValidTargets(sheet, d, state.dice).length > 0);
}

export function canPCRollNext(state: PCState): boolean {
  if (state.phase !== 'readyToRoll') return false;
  if (state.mode === 'solo' && state.soloHalfTurn === 'passive') return true;
  if (state.rollsLeft <= 0) return false;
  return state.dice.some((d) => d.location === 'cup' || d.location === 'active');
}

export function canPCPassPhase(state: PCState): boolean {
  if (state.phase === 'selectDie') return !hasPCValidActiveMove(state);
  if (state.phase === 'passiveOffer') return !hasPCValidPassiveMove(state);
  if (state.phase === 'readyToRoll') return !canPCRollNext(state);
  return false;
}

function getCombinedBlueSum(allDice: PCDie[], chosenDie: PCDie): number {
  const blueDie = allDice.find((d) => d.color === 'blue');
  const whiteDie = allDice.find((d) => d.color === 'white');
  if (chosenDie.color === 'blue' || chosenDie.color === 'white') {
    return (blueDie?.value ?? 0) + (whiteDie?.value ?? 0);
  }
  return chosenDie.value;
}

export function getPCValidTargets(sheet: PCSheet, die: PCDie, allDice: PCDie[]): PCTarget[] {
  const targets: PCTarget[] = [];
  const allowYellow = die.color === 'yellow' || die.color === 'white';
  const allowBlue = die.color === 'blue' || die.color === 'white';
  const allowGreen = die.color === 'green' || die.color === 'white';
  const allowOrange = die.color === 'orange' || die.color === 'white';
  const allowPurple = die.color === 'purple' || die.color === 'white';

  if (allowYellow) {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (!sheet.yellow[r][c] && PC_YELLOW_GRID[r][c] === die.value) {
          targets.push({ area: 'yellow', row: r, col: c, value: die.value, label: `Geel ${die.value}`, scoreGain: 8 });
        }
      }
    }
  }
  if (allowBlue) {
    const sum = getCombinedBlueSum(allDice, die);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        if (!sheet.blue[r][c] && PC_BLUE_GRID[r][c] === sum) {
          const cnt = sheet.blue.flat().filter(Boolean).length;
          const gain = (PC_BLUE_SCORES[cnt + 1] ?? 0) - (PC_BLUE_SCORES[cnt] ?? 0);
          targets.push({ area: 'blue', row: r, col: c, value: sum, label: `Blauw ${sum}`, scoreGain: gain + 4 });
        }
      }
    }
  }
  if (allowGreen && sheet.greenCount < 11) {
    const min = PC_GREEN_MINS[sheet.greenCount];
    if (die.value >= min) {
      const gain = PC_GREEN_SCORES[sheet.greenCount + 1] - PC_GREEN_SCORES[sheet.greenCount];
      targets.push({
        area: 'green',
        slotIndex: sheet.greenCount,
        value: die.value,
        label: `Groen ≥${min}`,
        scoreGain: gain + 3,
      });
    }
  }
  if (allowOrange && sheet.orange.length < 11) {
    const idx = sheet.orange.length;
    const val = die.value * PC_ORANGE_MULT[idx];
    targets.push({
      area: 'orange',
      slotIndex: idx,
      value: die.value,
      label: `Oranje ${val}${PC_ORANGE_MULT[idx] > 1 ? ` (×${PC_ORANGE_MULT[idx]})` : ''}`,
      scoreGain: val,
    });
  }
  if (allowPurple && sheet.purple.length < 11) {
    const idx = sheet.purple.length;
    const prev = idx > 0 ? sheet.purple[idx - 1] : 0;
    if (idx === 0 || prev === 6 || die.value > prev) {
      targets.push({
        area: 'purple',
        slotIndex: idx,
        value: die.value,
        label: `Paars ${die.value}`,
        scoreGain: die.value + 2,
      });
    }
  }
  return targets;
}

export function getPCFreeBonusTargets(sheet: PCSheet, kind: PCBonusKind): PCTarget[] {
  const out: PCTarget[] = [];
  const addYellow = () => {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (!sheet.yellow[r][c]) {
          out.push({ area: 'yellow', row: r, col: c, value: Number(PC_YELLOW_GRID[r][c]), label: `Geel ${PC_YELLOW_GRID[r][c]}`, scoreGain: 9 });
        }
      }
    }
  };
  const addBlue = () => {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        if (!sheet.blue[r][c] && PC_BLUE_GRID[r][c] !== null) {
          out.push({ area: 'blue', row: r, col: c, value: PC_BLUE_GRID[r][c]!, label: `Blauw ${PC_BLUE_GRID[r][c]}`, scoreGain: 8 });
        }
      }
    }
  };
  const addGreen = () => {
    if (sheet.greenCount < 11) {
      out.push({ area: 'green', slotIndex: sheet.greenCount, value: 6, label: `Groen #${sheet.greenCount + 1}`, scoreGain: 7 });
    }
  };
  const addOrange = (v: number) => {
    if (sheet.orange.length < 11) {
      const idx = sheet.orange.length;
      out.push({ area: 'orange', slotIndex: idx, value: v, label: `Oranje ${v * PC_ORANGE_MULT[idx]}`, scoreGain: v * PC_ORANGE_MULT[idx] });
    }
  };
  const addPurple = (v: number) => {
    if (sheet.purple.length < 11) {
      const idx = sheet.purple.length;
      out.push({ area: 'purple', slotIndex: idx, value: v, label: `Paars ${v}`, scoreGain: v + 3 });
    }
  };

  if (kind === 'freeYellow') addYellow();
  else if (kind === 'freeBlue') addBlue();
  else if (kind === 'freeGreen') addGreen();
  else if (kind === 'freeOrange4') addOrange(4);
  else if (kind === 'freeOrange5') addOrange(5);
  else if (kind === 'freeOrange6') addOrange(6);
  else if (kind === 'freePurple6') addPurple(6);
  else if (kind === 'chooseX') {
    addYellow();
    addBlue();
    addGreen();
  } else if (kind === 'choose6') {
    addOrange(6);
    addPurple(6);
  }
  return out;
}

function enqueueBonus(state: PCState, playerIdx: number, kind: PCBonusKind, returnPhase: PCPhase) {
  const sheet = state.players[playerIdx].sheet;
  if (kind === 'reroll') {
    sheet.actions.reroll = unlockNextAction(sheet.actions.reroll);
    pushEvent(state, 'Bonus vrijgespeeld!', 'Opnieuw gooien +1');
    return;
  }
  if (kind === 'extraDie') {
    sheet.actions.extraDie = unlockNextAction(sheet.actions.extraDie);
    pushEvent(state, 'Bonus vrijgespeeld!', 'Extra steen +1');
    return;
  }
  if (kind === 'fox') {
    sheet.foxes += 1;
    pushEvent(state, 'Uil vrijgespeeld!', `Nu ${sheet.foxes}× uil`);
    return;
  }
  const targets = getPCFreeBonusTargets(sheet, kind);
  if (targets.length === 0) return;
  state.bonusQueue.push({ playerIdx, kind, returnPhase });
  pushEvent(state, 'Directe bonus!', PC_BONUS_LABELS[kind]);
}

function markTargetAndCheckBonuses(state: PCState, playerIdx: number, target: PCTarget, returnPhase: PCPhase) {
  const sheet = state.players[playerIdx].sheet;

  if (target.area === 'yellow' && target.row !== undefined && target.col !== undefined) {
    sheet.yellow[target.row][target.col] = true;
    const r = target.row;
    const c = target.col;
    if (!sheet.yellowRowClaimed[r] && sheet.yellow[r].every(Boolean)) {
      sheet.yellowRowClaimed[r] = true;
      enqueueBonus(state, playerIdx, PC_YELLOW_ROW_BONUS[r], returnPhase);
    }
    if (!sheet.yellowColClaimed[c] && [0, 1, 2, 3].every((rr) => sheet.yellow[rr][c])) {
      sheet.yellowColClaimed[c] = true;
      pushEvent(state, 'Gele kolom vol!', `+${PC_YELLOW_COL_POINTS[c]} pt`);
    }
    if (!sheet.yellowDiagClaimed && [0, 1, 2, 3].every((i) => sheet.yellow[i][i])) {
      sheet.yellowDiagClaimed = true;
      enqueueBonus(state, playerIdx, 'extraDie', returnPhase);
    }
  } else if (target.area === 'blue' && target.row !== undefined && target.col !== undefined) {
    sheet.blue[target.row][target.col] = true;
    const r = target.row;
    const c = target.col;
    if (!sheet.blueRowClaimed[r] && sheet.blue[r].every((filled, idx) => filled || PC_BLUE_GRID[r][idx] === null)) {
      sheet.blueRowClaimed[r] = true;
      enqueueBonus(state, playerIdx, PC_BLUE_ROW_BONUS[r], returnPhase);
    }
    if (!sheet.blueColClaimed[c] && [0, 1, 2].every((rr) => sheet.blue[rr][c] || PC_BLUE_GRID[rr][c] === null)) {
      sheet.blueColClaimed[c] = true;
      enqueueBonus(state, playerIdx, PC_BLUE_COL_BONUS[c], returnPhase);
    }
  } else if (target.area === 'green') {
    const idx = sheet.greenCount;
    sheet.greenCount += 1;
    const bonus = PC_GREEN_BONUS[idx];
    if (bonus) enqueueBonus(state, playerIdx, bonus, returnPhase);
  } else if (target.area === 'orange') {
    const idx = sheet.orange.length;
    const raw = target.value ?? 1;
    sheet.orange.push(raw * PC_ORANGE_MULT[idx]);
    const bonus = PC_ORANGE_BONUS[idx];
    if (bonus) enqueueBonus(state, playerIdx, bonus, returnPhase);
  } else if (target.area === 'purple') {
    const idx = sheet.purple.length;
    sheet.purple.push(target.value ?? 1);
    const bonus = PC_PURPLE_BONUS[idx];
    if (bonus) enqueueBonus(state, playerIdx, bonus, returnPhase);
  }
}

export function choosePCRound4Bonus(state: PCState, choice: 'chooseX' | 'choose6'): PCState {
  if (state.phase !== 'round4Choice' || state.pendingRound4Choice.length === 0) return state;
  const next = cloneState(state);
  const playerIdx = next.pendingRound4Choice.shift()!;
  enqueueBonus(next, playerIdx, choice, 'readyToRoll');
  if (next.bonusQueue.length > 0) {
    next.phase = 'freeBonus';
    next.lastMessage = `Ronde 4 bonus: kies een vakje (${PC_BONUS_LABELS[next.bonusQueue[0].kind]}).`;
  } else if (next.pendingRound4Choice.length === 0) {
    next.phase = 'readyToRoll';
    next.lastMessage = 'Gooi de 6 dobbelstenen om ronde 4 te starten!';
  }
  return next;
}

export function rollPCDice(state: PCState, isReroll = false): PCState {
  if (state.phase === 'gameOver' || state.phase === 'round4Choice' || state.phase === 'freeBonus') return state;
  const next = cloneState(state);
  const activePlayer = next.players[next.activePlayerIndex];

  if (isReroll) {
    if (next.phase !== 'selectDie' || getAvailableActions(activePlayer.sheet.actions.reroll) <= 0) return state;
    activePlayer.sheet.actions.reroll = useNextAction(activePlayer.sheet.actions.reroll);
    for (const d of next.dice) {
      if (d.location === 'active') d.value = 1 + Math.floor(Math.random() * 6);
    }
    next.lastMessage = 'Opnieuw gegooid! Kies nu 1 dobbelsteen.';
    return next;
  }

  // Solo passive roll: roll all 6, lowest 3 go to Silver Platter
  if (next.mode === 'solo' && next.soloHalfTurn === 'passive') {
    for (const d of next.dice) {
      d.value = 1 + Math.floor(Math.random() * 6);
      d.location = 'active';
    }
    const sorted = [...next.dice].sort((a, b) => a.value - b.value || a.id - b.id);
    for (let i = 0; i < 3; i++) {
      const die = next.dice.find((d) => d.id === sorted[i].id)!;
      die.location = 'tray';
    }
    next.rollsLeft = 0;
    next.phase = 'passiveOffer';
    next.passivePlayerIndex = 0;
    next.lastMessage = 'Passieve beurt: kies 1 van de 3 laagste stenen op het zilveren dienblad.';
    return next;
  }

  if (next.phase !== 'readyToRoll') return state;
  if (next.rollsLeft <= 0) return state;
  const pool = next.dice.filter((d) => d.location === 'cup' || d.location === 'active');
  if (pool.length === 0) return state;
  for (const d of pool) {
    d.value = 1 + Math.floor(Math.random() * 6);
    d.location = 'active';
  }
  next.rollsLeft -= 1;
  next.rollsUsedThisTurn += 1;
  next.phase = 'selectDie';
  next.lastMessage = `${activePlayer.name}: kies 1 dobbelsteen (lagere gaan naar het dienblad).`;
  return next;
}

export function canPCPlayerUseExtraDie(state: PCState, playerIdx: number): boolean {
  const player = state.players[playerIdx];
  if (!player) return false;
  if (getAvailableActions(player.sheet.actions.extraDie) <= 0) return false;
  if (state.extraDeclinedPlayerIds?.includes(player.id)) return false;
  return state.dice
    .filter((d) => !state.extraUsedDiceIdsThisTurn.includes(d.id))
    .some((d) => getPCValidTargets(player.sheet, d, state.dice).length > 0);
}

function advanceAfterActivePicks(state: PCState, skipPostActive = false) {
  const remaining = getPCActiveDice(state);
  if (state.rollsLeft <= 0 || remaining.length === 0) {
    for (const d of remaining) d.location = 'tray';
    if (!skipPostActive && canPCPlayerUseExtraDie(state, state.activePlayerIndex)) {
      const activePlayer = state.players[state.activePlayerIndex];
      const avail = getAvailableActions(activePlayer.sheet.actions.extraDie);
      state.phase = 'postActive';
      state.lastMessage = `${activePlayer.name}: zet je extra steen (+1) in (${avail} over) of beëindig je beurt handmatig.`;
      return;
    }
    if (state.mode === 'solo') {
      advanceRoundOrEnd(state);
      return;
    }
    // Multiplayer passive offer
    const passiveIdx = (state.activePlayerIndex + 1) % state.players.length;
    state.passivePlayerIndex = passiveIdx;
    state.phase = 'passiveOffer';
    state.lastMessage = `${state.players[passiveIdx].name}: kies 1 steen van het zilveren dienblad.`;
  } else {
    state.phase = 'readyToRoll';
    state.lastMessage = `${state.players[state.activePlayerIndex].name}: gooi de ${remaining.length} overige stenen.`;
  }
}

export function continuePCAfterActive(state: PCState): PCState {
  if (state.phase !== 'postActive') return state;
  const next = cloneState(state);
  const id = next.players[next.activePlayerIndex].id;
  next.extraDeclinedPlayerIds = [...(next.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id];
  advanceAfterActivePicks(next, true);
  return next;
}

export function continuePCAfterPassive(state: PCState): PCState {
  if (state.phase !== 'postPassive') return state;
  const next = cloneState(state);
  const pIdx = next.passivePlayerIndex ?? next.activePlayerIndex;
  const id = next.players[pIdx].id;
  next.extraDeclinedPlayerIds = [...(next.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id];
  next.extraDiePlayerIndex = null;
  const nextPassive = (pIdx + 1) % next.players.length;
  if (next.mode === 'solo' || nextPassive === next.activePlayerIndex) {
    advanceRoundOrEnd(next);
  } else {
    next.passivePlayerIndex = nextPassive;
    next.phase = 'passiveOffer';
    next.lastMessage = `${next.players[nextPassive].name}: kies 1 steen van het zilveren dienblad.`;
  }
  return next;
}

function advanceRoundOrEnd(state: PCState) {
  state.passivePlayerIndex = null;
  state.extraUsedDiceIdsThisTurn = [];
  state.extraDeclinedPlayerIds = [];
  for (const d of state.dice) d.location = 'cup';
  state.rollsLeft = 3;
  state.rollsUsedThisTurn = 0;

  if (state.mode === 'solo') {
    if (state.soloHalfTurn === 'active') {
      state.soloHalfTurn = 'passive';
      state.phase = 'readyToRoll';
      state.lastMessage = 'Gooi opnieuw voor je passieve solo-beurt (3 laagste stenen op dienblad).';
      return;
    }
    state.soloHalfTurn = 'active';
    state.round += 1;
  } else {
    state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
    if (state.activePlayerIndex === 0) {
      state.round += 1;
    }
  }

  if (state.round > state.maxRounds) {
    state.phase = 'gameOver';
    const scored = state.players.map((p) => ({ id: p.id, total: computePCScores(p.sheet).total }));
    const best = Math.max(...scored.map((s) => s.total));
    state.winnerIds = scored.filter((s) => s.total === best).map((s) => s.id);
    state.lastMessage = 'Spel afgelopen!';
    return;
  }

  state.phase = 'readyToRoll';
  if (state.activePlayerIndex === 0) {
    const updated = applyRoundBonuses(state);
    Object.assign(state, updated);
  } else {
    state.lastMessage = `${state.players[state.activePlayerIndex].name}: gooi de 6 dobbelstenen.`;
  }
}

function finalizePhase(state: PCState, nextPhase: PCPhase) {
  if (state.bonusQueue.length > 0) {
    state.phase = 'freeBonus';
    state.lastMessage = `Directe bonus: ${PC_BONUS_LABELS[state.bonusQueue[0].kind]}`;
    return;
  }
  if (state.pendingRound4Choice.length > 0) {
    state.phase = 'round4Choice';
    state.lastMessage = 'Ronde 4 bonus: kies gratis X of gratis 6!';
    return;
  }
  if (nextPhase === 'passiveOffer' && state.passivePlayerIndex !== null) {
    if (canPCPlayerUseExtraDie(state, state.passivePlayerIndex)) {
      const pName = state.players[state.passivePlayerIndex].name;
      const avail = getAvailableActions(state.players[state.passivePlayerIndex].sheet.actions.extraDie);
      state.phase = 'postPassive';
      state.lastMessage = `${pName}: zet nog een extra steen (+1) in (${avail} over) of beëindig je beurt handmatig.`;
      return;
    }
    // Move to next passive player or next turn
    const nextPassive = (state.passivePlayerIndex + 1) % state.players.length;
    if (state.mode === 'solo' || nextPassive === state.activePlayerIndex) {
      advanceRoundOrEnd(state);
    } else {
      state.passivePlayerIndex = nextPassive;
      state.phase = 'passiveOffer';
      state.lastMessage = `${state.players[nextPassive].name}: kies 1 steen van het zilveren dienblad.`;
    }
  } else if (nextPhase === 'selectDie') {
    advanceAfterActivePicks(state);
  } else if (nextPhase === 'extraDie') {
    state.phase = state.rollsLeft > 0 && getPCActiveDice(state).length > 0 ? 'readyToRoll' : 'readyToRoll';
    state.lastMessage = 'Extra steen ingevuld!';
  } else {
    state.phase = nextPhase;
  }
}

export function commitPCMove(state: PCState, dieId: number, target: PCTarget): PCState {
  const next = cloneState(state);
  const die = next.dice.find((d) => d.id === dieId);
  if (!die) return state;

  const isPassive = next.phase === 'passiveOffer';
  const isExtra = next.phase === 'extraDie';
  const playerIdx = isExtra
    ? (next.extraDiePlayerIndex ?? next.passivePlayerIndex ?? next.activePlayerIndex)
    : isPassive && next.passivePlayerIndex !== null
      ? next.passivePlayerIndex
      : next.activePlayerIndex;

  if (isPassive) {
    const pool = getPCPassiveOfferPool(next);
    if (!pool.dice.some((d) => d.id === dieId)) return state;
  }
  if (isExtra) {
    if (getAvailableActions(next.players[playerIdx].sheet.actions.extraDie) <= 0) return state;
    if (next.extraUsedDiceIdsThisTurn.includes(dieId)) return state;
  }

  const returnAfterBonus: PCPhase = isExtra
    ? (next.extraReturnPhase ?? 'readyToRoll')
    : isPassive
      ? 'passiveOffer'
      : 'selectDie';

  markTargetAndCheckBonuses(next, playerIdx, target, isExtra ? 'extraDie' : returnAfterBonus);

  if (isExtra) {
    next.players[playerIdx].sheet.actions.extraDie = useNextAction(
      next.players[playerIdx].sheet.actions.extraDie,
    );
    next.extraUsedDiceIdsThisTurn.push(dieId);
    const resumePhase = next.extraReturnPhase ?? 'readyToRoll';
    next.extraReturnPhase = null;
    next.extraDiePlayerIndex = null;
    if (next.bonusQueue.length > 0) {
      next.extraReturnPhase = resumePhase;
      next.phase = 'freeBonus';
      next.lastMessage = `Directe bonus: ${PC_BONUS_LABELS[next.bonusQueue[0].kind]}`;
      return next;
    }
    if (resumePhase === 'postActive') {
      if (canPCPlayerUseExtraDie(next, next.activePlayerIndex)) {
        next.phase = 'postActive';
        next.lastMessage = 'Extra steen ingezet! Zet nog een extra steen in of beëindig je beurt.';
        return next;
      }
      advanceAfterActivePicks(next, true);
      return next;
    }
    if (resumePhase === 'postPassive') {
      const pIdx = next.passivePlayerIndex ?? next.activePlayerIndex;
      if (canPCPlayerUseExtraDie(next, pIdx)) {
        next.phase = 'postPassive';
        next.lastMessage = 'Extra steen ingezet! Zet nog een extra steen in of beëindig je beurt.';
        return next;
      }
      return continuePCAfterPassive({ ...next, phase: 'postPassive' });
    }
    next.phase = resumePhase;
    next.lastMessage = `Extra steen (${PC_COLOR_LABELS[die.color]} ${die.value}): ${target.label}!`;
    return next;
  }

  if (isPassive) {
    finalizePhase(next, 'passiveOffer');
    return next;
  }

  die.location = 'used';
  for (const other of next.dice) {
    if (other.location === 'active' && other.value < die.value) {
      other.location = 'tray';
    }
  }
  finalizePhase(next, 'selectDie');
  return next;
}

export function applyPCFreeBonus(state: PCState, target: PCTarget): PCState {
  if (state.phase !== 'freeBonus' || state.bonusQueue.length === 0) return state;
  const next = cloneState(state);
  const entry = next.bonusQueue.shift()!;
  markTargetAndCheckBonuses(next, entry.playerIdx, target, entry.returnPhase);
  if (next.bonusQueue.length === 0 && entry.returnPhase === 'extraDie' && next.extraReturnPhase) {
    next.phase = next.extraReturnPhase;
    next.extraReturnPhase = null;
    return next;
  }
  finalizePhase(next, entry.returnPhase);
  return next;
}

export function skipPCBonusOrPassive(state: PCState): PCState {
  const next = cloneState(state);
  if (next.phase === 'freeBonus' && next.bonusQueue.length > 0) {
    const entry = next.bonusQueue.shift()!;
    if (next.bonusQueue.length === 0 && entry.returnPhase === 'extraDie' && next.extraReturnPhase) {
      next.phase = next.extraReturnPhase;
      next.extraReturnPhase = null;
      return next;
    }
    finalizePhase(next, entry.returnPhase);
    return next;
  }
  if (next.phase === 'passiveOffer') {
    if (hasPCValidPassiveMove(state)) return state;
    finalizePhase(next, 'passiveOffer');
    return next;
  }
  if (next.phase === 'extraDie') {
    return cancelPCExtraDie(state);
  }
  if (next.phase === 'selectDie') {
    if (hasPCValidActiveMove(state)) return state;
    finalizePhase(next, 'selectDie');
    return next;
  }
  return state;
}

export function startPCExtraDie(state: PCState): PCState {
  if (
    state.phase !== 'readyToRoll' &&
    state.phase !== 'selectDie' &&
    state.phase !== 'postActive' &&
    state.phase !== 'passiveOffer' &&
    state.phase !== 'postPassive'
  ) {
    return state;
  }
  const playerIdx =
    (state.phase === 'passiveOffer' || state.phase === 'postPassive') && state.passivePlayerIndex !== null
      ? state.passivePlayerIndex
      : state.activePlayerIndex;
  if (getAvailableActions(state.players[playerIdx].sheet.actions.extraDie) <= 0) return state;
  const next = cloneState(state);
  next.extraReturnPhase = state.phase;
  next.extraDiePlayerIndex = playerIdx;
  next.phase = 'extraDie';
  next.lastMessage = 'Extra steen (+1): kies een dobbelsteen, bevestig en vul direct in!';
  return next;
}

export function cancelPCExtraDie(state: PCState): PCState {
  if (state.phase !== 'extraDie') return state;
  const next = cloneState(state);
  next.phase = next.extraReturnPhase ?? (next.rollsLeft > 0 ? 'readyToRoll' : 'selectDie');
  next.extraReturnPhase = null;
  next.extraDiePlayerIndex = null;
  next.lastMessage = 'Extra steen geannuleerd.';
  return next;
}

export function pickPCAiMove(state: PCState): { dieId: number; target: PCTarget } | null {
  const isPassive = state.phase === 'passiveOffer';
  const playerIdx = isPassive && state.passivePlayerIndex !== null ? state.passivePlayerIndex : state.activePlayerIndex;
  const sheet = state.players[playerIdx].sheet;
  const pool = isPassive ? getPCPassiveOfferPool(state).dice : getPCActiveDice(state);
  let best: { dieId: number; target: PCTarget; score: number } | null = null;
  for (const d of pool) {
    const ts = getPCValidTargets(sheet, d, state.dice);
    for (const t of ts) {
      const score = t.scoreGain + (d.color === 'white' ? -0.5 : 0);
      if (!best || score > best.score) {
        best = { dieId: d.id, target: t, score };
      }
    }
  }
  return best ? { dieId: best.dieId, target: best.target } : null;
}
