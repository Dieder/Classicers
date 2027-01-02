import type { BonusIconKind } from '../../rollchain/BonusIcon';
import type { ActionTrackState, CleverMode } from '../../rollchain/types';

export type C4Color = 'yellow' | 'blue' | 'grey' | 'green' | 'pink' | 'white';
export type C4Area = 'yellow' | 'blue' | 'grey' | 'green' | 'pink';
export type C4ActionType = 'reroll' | 'extraDie' | 'polishSilver';
export type C4GreyShade = 'white' | 'light' | 'dark';

export interface C4DieState {
  id: number;
  color: C4Color;
  value: number;
  location: 'cup' | 'active' | 'used' | 'tray';
}

export interface C4BonusEffect {
  kind: 'freeYellow' | 'freeBlue' | 'freeGrey' | 'freeGreen' | 'freePink' | 'chooseColor';
  label: string;
  icon: BonusIconKind;
}

export interface C4BonusQueueItem {
  id: string;
  effect: C4BonusEffect;
}

export interface C4Event {
  id: number;
  icon: BonusIconKind;
  label: string;
  detail: string;
}

export interface C4PinkSlot {
  value: number;
  circledBonusPts: number; // 2, 3, or 4
}

export interface C4Sheet {
  /** 3 rows x 5 cols: row 0 = strictly inc (0 pt), row 1 = negative (-sum), row 2 = positive (+sum) */
  yellow: (number | null)[][];
  /** 6x6 intersection grid: row = blue-1, col = white-1 */
  blue: boolean[][];
  /** 4 rows x 16 cols crossed state */
  grey: boolean[][];
  /** 8 split-triangle pairs filled left-to-right independently */
  greenTop: (number | null)[];
  greenBottom: (number | null)[];
  /** 10 sequential slots */
  pink: (C4PinkSlot | null)[];
  foxes: number;
  triggeredBonusIds: string[];
  actions: Record<C4ActionType, ActionTrackState>;
}

export interface C4Player {
  id: string;
  name: string;
  isAi: boolean;
  sheet: C4Sheet;
}

export interface C4Target {
  area: C4Area;
  row?: number;
  col?: number;
  slotIndex?: number;
  greenHalf?: 'top' | 'bottom';
  greyZoneId?: number;
  value: number;
  label: string;
}

export type C4Phase =
  | 'readyToRoll'
  | 'selectDie'
  | 'postActive'
  | 'freeBonus'
  | 'extraDie'
  | 'passiveOffer'
  | 'postPassive'
  | 'gameOver';

export interface C4State {
  mode: CleverMode;
  seed: number;
  rngState: number;
  round: number;
  maxRounds: number;
  players: C4Player[];
  activePlayerIndex: number;
  passivePlayerIndex: number | null;
  phase: C4Phase;
  dice: C4DieState[];
  rollsLeft: number;
  rollsUsedThisTurn: number;
  usedDiceIdsThisTurn: number[];
  extraUsedDiceIdsThisRound: number[];
  extraDeclinedPlayerIds?: string[];
  polishDelta: number; // -5..+5 temporary modifier for next move
  bonusQueue: C4BonusQueueItem[];
  lastMessage: string;
  latestEvent: C4Event | null;
  winnerIds: string[];
  soloPassiveDoneThisRound: boolean;
  extraReturnPhase?: C4Phase | null;
  extraDiePlayerIndex?: number | null;
}

export const C4_DIE_ORDER: C4Color[] = ['yellow', 'blue', 'grey', 'green', 'pink', 'white'];
export const C4_COLOR_LABELS: Record<C4Color, string> = {
  yellow: 'Geel',
  blue: 'Blauw',
  grey: 'Grijs',
  green: 'Groen',
  pink: 'Roze',
  white: 'Wit',
};

export const C4_YELLOW_COL_BONUSES = [10, 10, 15, 15, 20];
export const C4_BLUE_COL_SCORES = [6, 7, 8, 9, 10, 11];
export const C4_GREY_ROWS = 4;
export const C4_GREY_COLS = 16;
export const C4_GREY_COL_SCORES = [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11];
export const C4_PINK_PROGRESS_SCORES = [0, 2, 4, 6, 9, 12, 15, 19, 23, 27, 32];

type C4BonusDef =
  | { kind: 'action'; action: C4ActionType; icon: BonusIconKind }
  | { kind: 'fox'; icon: BonusIconKind }
  | C4BonusEffect;

const B = {
  reroll: { kind: 'action', action: 'reroll', icon: 'reroll' } as C4BonusDef,
  extra: { kind: 'action', action: 'extraDie', icon: 'extraDie' } as C4BonusDef,
  polish: { kind: 'action', action: 'polishSilver', icon: 'polishSilver' } as C4BonusDef,
  fox: { kind: 'fox', icon: 'fox' } as C4BonusDef,
  yel: { kind: 'freeYellow', label: 'Gratis Geel (?)', icon: 'freeYellow' } as C4BonusDef,
  blu: { kind: 'freeBlue', label: 'Gratis Blauw (?)', icon: 'freeBlue' } as C4BonusDef,
  gry: { kind: 'freeGrey', label: 'Gratis Grijs (?)', icon: 'freeGrey' } as C4BonusDef,
  grn: { kind: 'freeGreen', label: 'Gratis Groen (?)', icon: 'freeGreen' } as C4BonusDef,
  pnk: { kind: 'freePink', label: 'Gratis Roze (?)', icon: 'freePink' } as C4BonusDef,
  any: { kind: 'chooseColor', label: 'Vrije kleur (?)', icon: 'chooseColor' } as C4BonusDef,
};

export const C4_YELLOW_BONUSES: (C4BonusDef | null)[][] = [
  [null, B.polish, B.grn, B.yel, B.fox],
  [B.reroll, B.pnk, B.blu, B.extra, B.yel],
  [null, null, null, null, null],
];

export const C4_BLUE_ROW_BONUSES: C4BonusDef[] = [B.grn, B.pnk, B.yel, B.extra, B.blu, B.fox];
export const C4_GREEN_BONUSES: (C4BonusDef | null)[] = [B.polish, B.blu, B.grn, B.yel, B.pnk, B.extra, B.gry, B.fox];
export const C4_PINK_BONUSES: (C4BonusDef | null)[] = [null, B.grn, B.extra, B.polish, B.blu, B.yel, B.reroll, B.fox, B.pnk, B.fox];

export interface C4GreyBonusDef {
  row: number;
  col: number;
  def: C4BonusDef;
}

export interface C4GreyZone {
  id: number;
  shade: C4GreyShade;
  cells: [number, number][]; // [row, col]
  starter?: boolean;
  bonuses: C4GreyBonusDef[];
}

/**
 * Exact 4x16 Clever 4Ever grey area partition into 20 connected polyomino zones
 * (64 cells total; W=19, L=24, D=21; every zone size 1..6).
 * Starters on far left: zone 0 (dark, size 1, polishSilver) & zone 1 (light, size 4, reroll).
 */
export const C4_GREY_ZONES: C4GreyZone[] = [
  // Far-left starters
  {
    id: 0,
    shade: 'dark',
    cells: [[0, 0]],
    starter: true,
    bonuses: [{ row: 0, col: 0, def: B.polish }],
  },
  {
    id: 1,
    shade: 'light',
    cells: [[1, 0], [2, 0], [2, 1], [3, 0]],
    starter: true,
    bonuses: [{ row: 3, col: 0, def: B.reroll }],
  },

  // White zones (7 zones, 19 cells)
  {
    id: 2,
    shade: 'white',
    cells: [[0, 1], [0, 2], [1, 1], [1, 2], [2, 2], [2, 3]],
    bonuses: [{ row: 2, col: 3, def: B.pnk }],
  },
  {
    id: 3,
    shade: 'white',
    cells: [[0, 7], [0, 8], [1, 7], [1, 8], [1, 9]],
    bonuses: [{ row: 1, col: 7, def: B.reroll }],
  },
  {
    id: 4,
    shade: 'white',
    cells: [[2, 6], [3, 6]],
    bonuses: [],
  },
  {
    id: 5,
    shade: 'white',
    cells: [[2, 11], [3, 10], [3, 11]],
    bonuses: [{ row: 3, col: 11, def: B.yel }],
  },
  {
    id: 6,
    shade: 'white',
    cells: [[1, 13]],
    bonuses: [],
  },
  {
    id: 7,
    shade: 'white',
    cells: [[2, 14]],
    bonuses: [],
  },
  {
    id: 8,
    shade: 'white',
    cells: [[3, 13]],
    bonuses: [],
  },

  // Light grey zones (6 more zones -> 7 total, 24 cells)
  {
    id: 9,
    shade: 'light',
    cells: [[0, 3], [0, 4], [0, 5], [0, 6], [1, 6]],
    bonuses: [{ row: 0, col: 5, def: B.grn }],
  },
  {
    id: 10,
    shade: 'light',
    cells: [[0, 9], [0, 10], [1, 10], [2, 9], [2, 10], [3, 9]],
    bonuses: [{ row: 2, col: 9, def: B.polish }],
  },
  {
    id: 11,
    shade: 'light',
    cells: [[0, 12], [0, 13], [1, 12], [2, 12], [2, 13], [3, 12]],
    bonuses: [
      { row: 0, col: 12, def: B.polish },
      { row: 2, col: 13, def: B.blu },
    ],
  },
  {
    id: 12,
    shade: 'light',
    cells: [[2, 4]],
    bonuses: [],
  },
  {
    id: 13,
    shade: 'light',
    cells: [[3, 3]],
    bonuses: [],
  },
  {
    id: 14,
    shade: 'light',
    cells: [[3, 14]],
    bonuses: [{ row: 3, col: 14, def: B.polish }],
  },

  // Dark grey zones (5 more zones -> 6 total, 21 cells)
  {
    id: 15,
    shade: 'dark',
    cells: [[1, 3], [1, 4], [1, 5], [2, 5], [3, 4], [3, 5]],
    bonuses: [{ row: 2, col: 5, def: B.polish }],
  },
  {
    id: 16,
    shade: 'dark',
    cells: [[3, 1], [3, 2]],
    bonuses: [],
  },
  {
    id: 17,
    shade: 'dark',
    cells: [[2, 7], [2, 8], [3, 7], [3, 8]],
    bonuses: [{ row: 3, col: 7, def: B.extra }],
  },
  {
    id: 18,
    shade: 'dark',
    cells: [[0, 11], [1, 11]],
    bonuses: [],
  },
  {
    id: 19,
    shade: 'dark',
    cells: [[0, 14], [0, 15], [1, 14], [1, 15], [2, 15], [3, 15]],
    bonuses: [{ row: 1, col: 15, def: B.grn }],
  },
];

export function getC4GreyZoneAt(r: number, c: number): C4GreyZone | undefined {
  return C4_GREY_ZONES.find((z) => z.cells.some(([zr, zc]) => zr === r && zc === c));
}

function nextRand(rng: number): [number, number] {
  let t = (rng + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, (rng + 0x6d2b79f5) >>> 0];
}

function rollDieVal(rng: number): [number, number] {
  const [r, n] = nextRand(rng);
  return [1 + Math.floor(r * 6), n];
}

export function createC4Sheet(): C4Sheet {
  return {
    yellow: Array.from({ length: 3 }, () => Array(5).fill(null)),
    blue: Array.from({ length: 6 }, () => Array(6).fill(false)),
    grey: Array.from({ length: C4_GREY_ROWS }, () => Array(C4_GREY_COLS).fill(false)),
    greenTop: Array(8).fill(null),
    greenBottom: Array(8).fill(null),
    pink: Array(10).fill(null),
    foxes: 0,
    triggeredBonusIds: [],
    actions: {
      reroll: { unlocked: 0, used: 0 },
      extraDie: { unlocked: 0, used: 0 },
      polishSilver: { unlocked: 0, used: 0 },
    },
  };
}

export function getC4Rounds(playerCount: number): number {
  if (playerCount >= 4) return 4;
  if (playerCount === 3) return 5;
  return 6;
}

export function getC4SoloRank(score: number): { stars: number; label: string } {
  if (score > 450) return { stars: 6, label: 'Clever 4ever!' };
  if (score >= 420) return { stars: 5, label: 'Once again! so clever' };
  if (score >= 390) return { stars: 5, label: 'Hey Einstein!' };
  if (score >= 360) return { stars: 4, label: 'Your friends will envy you.' };
  if (score >= 330) return { stars: 4, label: 'Pretty clever!' };
  if (score >= 300) return { stars: 3, label: 'Child prodigy in training' };
  if (score >= 270) return { stars: 3, label: "Things are looking up, don't fret!" };
  if (score >= 240) return { stars: 2, label: 'Keep trying' };
  if (score >= 210) return { stars: 2, label: "There's still room for improvement" };
  if (score >= 180) return { stars: 1, label: 'Was probably just bad luck' };
  return { stars: 0, label: 'Lets talk about something else' };
}

export function computeC4Scores(sheet: C4Sheet) {
  const yellowNeg = sheet.yellow[1].reduce<number>((s, v) => s + (v ?? 0), 0);
  const yellowPos = sheet.yellow[2].reduce<number>((s, v) => s + (v ?? 0), 0);
  let yellowCols = 0;
  for (let c = 0; c < 5; c++) {
    if (sheet.yellow[0][c] !== null && sheet.yellow[1][c] !== null && sheet.yellow[2][c] !== null) {
      yellowCols += C4_YELLOW_COL_BONUSES[c];
    }
  }
  const yellow = yellowPos - yellowNeg + yellowCols;

  let blue = 0;
  for (let c = 0; c < 6; c++) {
    const cnt = sheet.blue.reduce((acc, row) => acc + (row[c] ? 1 : 0), 0);
    if (cnt >= 2) blue += C4_BLUE_COL_SCORES[c];
  }
  const antiDiag = Array.from({ length: 6 }, (_, i) => sheet.blue[i][5 - i]).filter(Boolean).length;
  const blueAntiDiag = antiDiag >= 2 ? 6 : 0;
  blue += blueAntiDiag;

  let grey = 0;
  for (let c = 0; c < C4_GREY_COLS; c++) {
    if (sheet.grey[0][c] && sheet.grey[1][c] && sheet.grey[2][c] && sheet.grey[3][c]) {
      grey += C4_GREY_COL_SCORES[c];
    }
  }

  let green = 0;
  const greenPairs = sheet.greenTop.map((t, i) => {
    const b = sheet.greenBottom[i];
    if (t === null || b === null) return null;
    const pts = (t + b) * (i >= 3 ? 2 : 1);
    green += pts;
    return pts;
  });

  const pinkFilled = sheet.pink.filter((p) => p !== null).length;
  const pinkCircled = sheet.pink.reduce((s, p) => s + (p?.circledBonusPts ?? 0), 0);
  const pink = C4_PINK_PROGRESS_SCORES[pinkFilled] + pinkCircled;

  const lowestPositive = Math.max(0, Math.min(yellow, blue, grey, green, pink));
  const foxBonus = sheet.foxes * lowestPositive;

  return {
    yellow,
    yellowNeg,
    yellowPos,
    yellowCols,
    blue,
    blueAntiDiag,
    grey,
    green,
    greenPairs,
    pink,
    pinkCircled,
    lowestPositive,
    foxBonus,
    total: yellow + blue + grey + green + pink + foxBonus,
  };
}

function cloneSheet(s: C4Sheet): C4Sheet {
  return {
    ...s,
    yellow: s.yellow.map((r) => [...r]),
    blue: s.blue.map((r) => [...r]),
    grey: s.grey.map((r) => [...r]),
    greenTop: [...s.greenTop],
    greenBottom: [...s.greenBottom],
    pink: s.pink.map((p) => (p ? { ...p } : null)),
    triggeredBonusIds: [...s.triggeredBonusIds],
    actions: {
      reroll: { ...s.actions.reroll },
      extraDie: { ...s.actions.extraDie },
      polishSilver: { ...s.actions.polishSilver },
    },
  };
}

function grantBonus(
  sheet: C4Sheet,
  queue: C4BonusQueueItem[],
  bonusId: string,
  def: C4BonusDef | null | undefined,
  events: C4Event[],
  nextId: () => number,
) {
  if (!def || sheet.triggeredBonusIds.includes(bonusId)) return;
  sheet.triggeredBonusIds.push(bonusId);
  if (def.kind === 'fox') {
    sheet.foxes += 1;
    events.push({ id: nextId(), icon: 'fox', label: 'Uil vrijgespeeld!', detail: `Nu ${sheet.foxes}× uil` });
    return;
  }
  if (def.kind === 'action') {
    const tr = sheet.actions[def.action];
    if (tr.unlocked < 7) {
      tr.unlocked += 1;
      events.push({
        id: nextId(),
        icon: def.icon,
        label: def.action === 'reroll' ? '+1 Opnieuw' : def.action === 'polishSilver' ? '+1 Zilver polijsten (±1)' : '+1 Extra steen',
        detail: `${tr.unlocked}/7 vrijgespeeld`,
      });
      if (tr.unlocked === 7) {
        if (def.action === 'reroll') sheet.foxes += 1;
        else if (def.action === 'extraDie') queue.push({ id: `${bonusId}-end`, effect: B.pnk as C4BonusEffect });
        else queue.push({ id: `${bonusId}-end`, effect: B.blu as C4BonusEffect });
      }
    }
    return;
  }
  queue.push({ id: bonusId, effect: def });
  events.push({ id: nextId(), icon: def.icon, label: def.label, detail: 'Klik direct op het scoreblad!' });
}

function applyRoundBonus(st: C4State) {
  if (st.round > 4) return;
  let eid = (st.latestEvent?.id ?? 0) + 1;
  const events: C4Event[] = [];
  for (const p of st.players) {
    const bid = `r${st.round}-${p.id}`;
    if (p.sheet.triggeredBonusIds.includes(bid)) continue;
    const q: C4BonusQueueItem[] = [];
    if (st.round === 1) grantBonus(p.sheet, q, bid, B.reroll, events, () => eid++);
    else if (st.round === 2) grantBonus(p.sheet, q, bid, B.extra, events, () => eid++);
    else if (st.round === 3) grantBonus(p.sheet, q, bid, B.polish, events, () => eid++);
    else if (st.round === 4) {
      grantBonus(p.sheet, q, bid, B.any, events, () => eid++);
      if (p.id === st.players[st.activePlayerIndex].id) st.bonusQueue.push(...q);
    }
  }
  if (events.length > 0) st.latestEvent = events[events.length - 1];
}

export function createC4Game(params: {
  mode: CleverMode;
  players: { id: string; name: string; isAi: boolean }[];
  seed?: number;
}): C4State {
  const seed = params.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const dice: C4DieState[] = C4_DIE_ORDER.map((color, id) => ({ id, color, value: 1 + (id % 6), location: 'cup' }));
  const st: C4State = {
    mode: params.mode,
    seed,
    rngState: seed,
    round: 1,
    maxRounds: getC4Rounds(params.players.length),
    players: params.players.map((p) => ({ ...p, sheet: createC4Sheet() })),
    activePlayerIndex: 0,
    passivePlayerIndex: null,
    phase: 'readyToRoll',
    dice,
    rollsLeft: 3,
    rollsUsedThisTurn: 0,
    usedDiceIdsThisTurn: [],
    extraUsedDiceIdsThisRound: [],
    polishDelta: 0,
    bonusQueue: [],
    lastMessage: 'Ronde 1 gestart! Rondebonus: +1 Opnieuw gooien.',
    latestEvent: null,
    winnerIds: [],
    soloPassiveDoneThisRound: false,
  };
  applyRoundBonus(st);
  return st;
}

export function getC4ActiveDice(st: C4State): C4DieState[] {
  return st.dice.filter((d) => d.location === 'active');
}

export function getC4TrayDice(st: C4State): C4DieState[] {
  return st.dice.filter((d) => d.location === 'tray');
}

export function getC4PassiveOfferPool(st: C4State): {
  dice: C4DieState[];
  trayDice: C4DieState[];
  opponentDice: C4DieState[];
  usingOpponentFallback: boolean;
} {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  const trayDice = getC4TrayDice(st);
  const opponentDice = st.dice.filter((d) => d.location === 'used');
  const trayHasMove = trayDice.some((d) => getC4ValidTargets(sheet, d, st.dice, st.polishDelta).length > 0);
  if (trayHasMove) {
    return { dice: trayDice, trayDice, opponentDice, usingOpponentFallback: false };
  }
  const fallbackDice = st.dice.filter((d) => d.location === 'tray' || d.location === 'used');
  return { dice: fallbackDice, trayDice, opponentDice, usingOpponentFallback: true };
}

export function hasC4ValidActiveMove(st: C4State): boolean {
  const sheet = st.players[st.activePlayerIndex].sheet;
  return getC4ActiveDice(st).some((d) => getC4ValidTargets(sheet, d, st.dice, st.polishDelta).length > 0);
}

export function hasC4ValidPassiveMove(st: C4State): boolean {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  return getC4PassiveOfferPool(st).dice.some((d) => getC4ValidTargets(sheet, d, st.dice, st.polishDelta).length > 0);
}

export function canC4RollNext(st: C4State): boolean {
  if (st.phase !== 'readyToRoll') return false;
  if (st.rollsLeft <= 0) return false;
  return st.rollsUsedThisTurn === 0 || st.dice.some((d) => d.location === 'active' || d.location === 'cup');
}

export function canC4PassPhase(st: C4State): boolean {
  if (st.phase === 'selectDie') return !hasC4ValidActiveMove(st);
  if (st.phase === 'passiveOffer') return !hasC4ValidPassiveMove(st);
  if (st.phase === 'readyToRoll') return !canC4RollNext(st);
  return false;
}

function isGreyZoneAdjacent(sheet: C4Sheet, zone: C4GreyZone): boolean {
  const anyCrossed = sheet.grey.some((row) => row.some(Boolean));
  if (!anyCrossed) return Boolean(zone.starter);
  for (const [r, c] of zone.cells) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < C4_GREY_ROWS && nc >= 0 && nc < C4_GREY_COLS && sheet.grey[nr][nc]) return true;
    }
  }
  return false;
}

export function getC4ValidTargets(
  sheet: C4Sheet,
  die: C4DieState,
  allDice: C4DieState[],
  polishDelta = 0,
): C4Target[] {
  const val = Math.min(6, Math.max(1, die.value + polishDelta));
  const areas: C4Area[] = die.color === 'white' ? ['yellow', 'blue', 'grey', 'green', 'pink'] : [die.color];
  const targets: C4Target[] = [];

  const blueDieVal = allDice.find((d) => d.color === 'blue')?.value ?? 1;
  const whiteDieVal = allDice.find((d) => d.color === 'white')?.value ?? 1;

  for (const area of areas) {
    if (area === 'yellow') {
      for (let r = 0; r < 3; r++) {
        const c = sheet.yellow[r].findIndex((x) => x === null);
        if (c === -1) continue;
        if (r === 0 && c > 0 && val <= (sheet.yellow[0][c - 1] ?? 0)) continue;
        targets.push({ area: 'yellow', row: r, col: c, value: val, label: `Geel rij ${r + 1}: ${val}` });
      }
    } else if (area === 'blue') {
      const r = die.color === 'blue' ? val - 1 : blueDieVal - 1;
      const c = die.color === 'white' ? val - 1 : whiteDieVal - 1;
      if (!sheet.blue[r][c]) {
        targets.push({ area: 'blue', row: r, col: c, value: val, label: `Blauw (${r + 1}, ${c + 1})` });
      }
    } else if (area === 'grey') {
      for (const z of C4_GREY_ZONES) {
        const alreadyFilled = z.cells.every(([r, c]) => sheet.grey[r][c]);
        if (alreadyFilled || z.cells.length > val) continue;
        if (!isGreyZoneAdjacent(sheet, z)) continue;
        targets.push({
          area: 'grey',
          greyZoneId: z.id,
          row: z.cells[0][0],
          col: z.cells[0][1],
          value: val,
          label: `Grijs blok (${z.cells.length} vakken)`,
        });
      }
    } else if (area === 'green') {
      const tIdx = sheet.greenTop.findIndex((v) => v === null);
      if (tIdx !== -1) targets.push({ area: 'green', slotIndex: tIdx, greenHalf: 'top', value: val, label: `Groen boven #${tIdx + 1}: ${val}` });
      const bIdx = sheet.greenBottom.findIndex((v) => v === null);
      if (bIdx !== -1) targets.push({ area: 'green', slotIndex: bIdx, greenHalf: 'bottom', value: val, label: `Groen onder #${bIdx + 1}: ${val}` });
    } else if (area === 'pink') {
      const idx = sheet.pink.findIndex((p) => p === null);
      if (idx !== -1) targets.push({ area: 'pink', slotIndex: idx, value: val, label: `Roze #${idx + 1}: ${val}` });
    }
  }
  return targets;
}

export function getC4FreeBonusTargets(st: C4State): C4Target[] {
  const item = st.bonusQueue[0];
  if (!item) return [];
  const sheet = st.players[st.passivePlayerIndex ?? st.activePlayerIndex].sheet;
  const eff = item.effect.kind;
  const areas: C4Area[] =
    eff === 'chooseColor'
      ? ['yellow', 'blue', 'grey', 'green', 'pink']
      : eff === 'freeYellow'
        ? ['yellow']
        : eff === 'freeBlue'
          ? ['blue']
          : eff === 'freeGrey'
            ? ['grey']
            : eff === 'freeGreen'
              ? ['green']
              : ['pink'];
  const targets: C4Target[] = [];
  for (const area of areas) {
    if (area === 'yellow') {
      for (let r = 0; r < 3; r++) {
        const c = sheet.yellow[r].findIndex((x) => x === null);
        if (c === -1) continue;
        const val = r === 0 ? Math.min(6, (c > 0 ? (sheet.yellow[0][c - 1] ?? 0) : 0) + 1) : r === 1 ? 1 : 6;
        if (r === 0 && c > 0 && val <= (sheet.yellow[0][c - 1] ?? 0)) continue;
        targets.push({ area: 'yellow', row: r, col: c, value: val, label: `Geel rij ${r + 1}: ${val}` });
      }
    } else if (area === 'blue') {
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (!sheet.blue[r][c]) targets.push({ area: 'blue', row: r, col: c, value: r + 1, label: `Blauw (${r + 1},${c + 1})` });
        }
      }
    } else if (area === 'grey') {
      for (const z of C4_GREY_ZONES) {
        if (!z.cells.every(([r, c]) => sheet.grey[r][c]) && isGreyZoneAdjacent(sheet, z)) {
          targets.push({ area: 'grey', greyZoneId: z.id, row: z.cells[0][0], col: z.cells[0][1], value: z.cells.length, label: `Grijs blok (${z.cells.length})` });
        }
      }
    } else if (area === 'green') {
      const tIdx = sheet.greenTop.findIndex((v) => v === null);
      if (tIdx !== -1) targets.push({ area: 'green', slotIndex: tIdx, greenHalf: 'top', value: 6, label: `Groen boven #${tIdx + 1}: 6` });
      const bIdx = sheet.greenBottom.findIndex((v) => v === null);
      if (bIdx !== -1) targets.push({ area: 'green', slotIndex: bIdx, greenHalf: 'bottom', value: 6, label: `Groen onder #${bIdx + 1}: 6` });
    } else if (area === 'pink') {
      const idx = sheet.pink.findIndex((p) => p === null);
      if (idx !== -1) targets.push({ area: 'pink', slotIndex: idx, value: 6, label: `Roze #${idx + 1}: 6` });
    }
  }
  return targets;
}

function applyTargetToSheet(
  sheet: C4Sheet,
  target: C4Target,
  queue: C4BonusQueueItem[],
  events: C4Event[],
  nextId: () => number,
) {
  if (target.area === 'yellow' && target.row !== undefined && target.col !== undefined) {
    sheet.yellow[target.row][target.col] = target.value;
    grantBonus(sheet, queue, `y-${target.row}-${target.col}`, C4_YELLOW_BONUSES[target.row][target.col], events, nextId);
  } else if (target.area === 'blue' && target.row !== undefined && target.col !== undefined) {
    const r = target.row;
    const c = target.col;
    sheet.blue[r][c] = true;
    if (sheet.blue[r].filter(Boolean).length >= 2) {
      grantBonus(sheet, queue, `b-r-${r}`, C4_BLUE_ROW_BONUSES[r], events, nextId);
    }
    const mainDiag = Array.from({ length: 6 }, (_, i) => sheet.blue[i][i]).filter(Boolean).length;
    if (mainDiag >= 2) grantBonus(sheet, queue, 'b-diag', B.polish, events, nextId);
  } else if (target.area === 'grey' && target.greyZoneId !== undefined) {
    const zone = C4_GREY_ZONES.find((z) => z.id === target.greyZoneId);
    if (!zone) return;
    for (const [r, c] of zone.cells) sheet.grey[r][c] = true;
    for (const b of zone.bonuses) {
      grantBonus(sheet, queue, `g-z-${zone.id}-${b.row}-${b.col}`, b.def, events, nextId);
    }
    // Check if entire shade is complete -> Fox!
    for (const shade of ['white', 'light', 'dark'] as C4GreyShade[]) {
      const done = C4_GREY_ZONES.filter((z) => z.shade === shade).every((z) => z.cells.every(([r, c]) => sheet.grey[r][c]));
      if (done) grantBonus(sheet, queue, `g-shade-${shade}`, B.fox, events, nextId);
    }
  } else if (target.area === 'green' && target.slotIndex !== undefined) {
    if (target.greenHalf === 'top') sheet.greenTop[target.slotIndex] = target.value;
    else {
      sheet.greenBottom[target.slotIndex] = target.value;
      grantBonus(sheet, queue, `grn-${target.slotIndex}`, C4_GREEN_BONUSES[target.slotIndex], events, nextId);
    }
  } else if (target.area === 'pink' && target.slotIndex !== undefined) {
    const i = target.slotIndex;
    const v = target.value;
    const circled = v === 2 ? 2 : v === 4 ? 4 : v === 6 ? 3 : 0;
    sheet.pink[i] = { value: v, circledBonusPts: circled };
    if (v === 5 || v === 6) grantBonus(sheet, queue, `p-${i}`, C4_PINK_BONUSES[i], events, nextId);
    if (v === 3 && i + 1 < 10 && sheet.pink[i + 1] === null) {
      sheet.pink[i + 1] = { value: 3, circledBonusPts: 0 };
      events.push({ id: nextId(), icon: 'freePink', label: 'Dubbele 3!', detail: 'Automatisch nog een 3 ingevuld!' });
    }
  }
}

export function rollC4Dice(st: C4State, useRerollAction = false): C4State {
  if (st.phase === 'gameOver') return st;
  let rng = st.rngState;
  const next: C4State = {
    ...st,
    players: st.players.map((p, i) => (i === st.activePlayerIndex ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    dice: st.dice.map((d) => ({ ...d })),
    polishDelta: 0,
  };
  if (useRerollAction) {
    const tr = next.players[next.activePlayerIndex].sheet.actions.reroll;
    if (tr.unlocked - tr.used <= 0 || next.phase !== 'selectDie') return st;
    tr.used += 1;
    next.dice.forEach((d) => {
      if (d.location === 'active') {
        const [v, nr] = rollDieVal(rng);
        d.value = v;
        rng = nr;
      }
    });
    next.rngState = rng;
    next.lastMessage = 'Opnieuw gegooid!';
    return next;
  }
  if (st.phase !== 'readyToRoll') return st;
  if (st.rollsLeft <= 0) return st;
  const pool = st.rollsUsedThisTurn === 0 ? next.dice : next.dice.filter((d) => d.location === 'active' || d.location === 'cup');
  if (pool.length === 0) return finishActiveTurn(next);
  pool.forEach((d) => {
    const [v, nr] = rollDieVal(rng);
    d.value = v;
    d.location = 'active';
    rng = nr;
  });
  next.rngState = rng;
  next.rollsLeft -= 1;
  next.rollsUsedThisTurn += 1;
  next.phase = 'selectDie';
  next.lastMessage = `Worp ${next.rollsUsedThisTurn}/3 — klik direct op een vakje!`;
  return next;
}

export function applyC4Polish(st: C4State, delta: 1 | -1): C4State {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const tr = st.players[pIdx].sheet.actions.polishSilver;
  if (tr.unlocked - tr.used <= 0) return st;
  const next = {
    ...st,
    players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    polishDelta: st.polishDelta + delta,
  };
  next.players[pIdx].sheet.actions.polishSilver.used += 1;
  next.lastMessage = `Zilver gepolijst (${next.polishDelta > 0 ? `+${next.polishDelta}` : next.polishDelta}) voor je volgende keuze!`;
  return next;
}

export function canC4PlayerUseExtraDie(st: C4State, pIdx: number): boolean {
  const player = st.players[pIdx];
  if (!player) return false;
  const tr = player.sheet.actions.extraDie;
  if (tr.unlocked - tr.used <= 0) return false;
  if (st.extraDeclinedPlayerIds?.includes(player.id)) return false;
  return st.dice
    .filter((d) => !st.extraUsedDiceIdsThisRound.includes(d.id))
    .some((d) => getC4ValidTargets(player.sheet, d, st.dice, st.polishDelta).length > 0);
}

export function startC4ExtraDie(st: C4State): C4State {
  if (
    st.phase !== 'readyToRoll' &&
    st.phase !== 'selectDie' &&
    st.phase !== 'postActive' &&
    st.phase !== 'passiveOffer' &&
    st.phase !== 'postPassive'
  ) {
    return st;
  }
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const tr = st.players[pIdx].sheet.actions.extraDie;
  if (tr.unlocked - tr.used <= 0) return st;
  return {
    ...st,
    phase: 'extraDie',
    extraReturnPhase: st.phase,
    extraDiePlayerIndex: pIdx,
    lastMessage: 'Extra steen (+1): kies een dobbelsteen, bevestig en vul direct in!',
  };
}

export function cancelC4ExtraDie(st: C4State): C4State {
  if (st.phase !== 'extraDie') return st;
  return {
    ...st,
    phase: st.extraReturnPhase ?? (st.passivePlayerIndex !== null ? 'passiveOffer' : st.rollsLeft > 0 ? 'readyToRoll' : 'selectDie'),
    extraReturnPhase: null,
    extraDiePlayerIndex: null,
    lastMessage: 'Extra steen geannuleerd.',
  };
}

function advanceTurn(st: C4State): C4State {
  const next: C4State = {
    ...st,
    polishDelta: 0,
    extraUsedDiceIdsThisRound: [],
    extraDeclinedPlayerIds: [],
    usedDiceIdsThisTurn: [],
  };
  if (next.mode === 'solo') {
    if (!next.soloPassiveDoneThisRound) {
      let rng = next.rngState;
      const rolled: C4DieState[] = next.dice.map((d) => {
        const [v, nr] = rollDieVal(rng);
        rng = nr;
        return { ...d, value: v, location: 'used' };
      });
      [...rolled].sort((a, b) => a.value - b.value || a.id - b.id).slice(0, 3).forEach((d) => (d.location = 'tray'));
      next.rngState = rng;
      next.dice = rolled;
      next.soloPassiveDoneThisRound = true;
      next.passivePlayerIndex = 0;
      next.phase = 'passiveOffer';
      next.lastMessage = 'Solo passief: kies 1 van de 3 laagste stenen van het dienblad.';
      return next;
    }
    if (next.round >= next.maxRounds) return finishGame(next);
    next.round += 1;
    next.soloPassiveDoneThisRound = false;
    next.passivePlayerIndex = null;
    next.rollsLeft = 3;
    next.rollsUsedThisTurn = 0;
    next.dice = next.dice.map((d) => ({ ...d, location: 'cup' }));
    next.phase = 'readyToRoll';
    next.lastMessage = `Ronde ${next.round}/${next.maxRounds}: gooi de dobbelstenen!`;
    applyRoundBonus(next);
    return next;
  }
  const nextActive = (next.activePlayerIndex + 1) % next.players.length;
  next.passivePlayerIndex = null;
  if (nextActive === 0) {
    if (next.round >= next.maxRounds) return finishGame(next);
    next.round += 1;
    applyRoundBonus(next);
  }
  next.activePlayerIndex = nextActive;
  next.rollsLeft = 3;
  next.rollsUsedThisTurn = 0;
  next.dice = next.dice.map((d) => ({ ...d, location: 'cup' }));
  next.phase = 'readyToRoll';
  return next;
}

function finishActiveTurn(st: C4State, skipPostActive = false): C4State {
  const next = { ...st, dice: st.dice.map((d) => ({ ...d })), polishDelta: 0 };
  next.dice.forEach((d) => {
    if (d.location === 'active' || d.location === 'cup') d.location = 'tray';
  });
  if (!skipPostActive && canC4PlayerUseExtraDie(next, next.activePlayerIndex)) {
    const activePlayer = next.players[next.activePlayerIndex];
    const tr = activePlayer.sheet.actions.extraDie;
    next.phase = 'postActive';
    next.lastMessage = `${activePlayer.name}: zet je extra steen (+1) in (${tr.unlocked - tr.used} over) of beëindig je beurt handmatig.`;
    return next;
  }
  if (next.mode === 'solo') return advanceTurn(next);
  const fp = (next.activePlayerIndex + 1) % next.players.length;
  next.passivePlayerIndex = fp;
  next.phase = 'passiveOffer';
  return next;
}

export function continueC4AfterActive(st: C4State): C4State {
  if (st.phase !== 'postActive') return st;
  const id = st.players[st.activePlayerIndex].id;
  return finishActiveTurn(
    { ...st, extraDeclinedPlayerIds: [...(st.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id] },
    true,
  );
}

export function continueC4AfterPassive(st: C4State): C4State {
  if (st.phase !== 'postPassive') return st;
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const id = st.players[pIdx].id;
  const next: C4State = {
    ...st,
    extraDiePlayerIndex: null,
    extraDeclinedPlayerIds: [...(st.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id],
  };
  if (next.mode === 'solo') return advanceTurn(next);
  const nextP = (pIdx + 1) % next.players.length;
  if (nextP === next.activePlayerIndex) return advanceTurn(next);
  next.passivePlayerIndex = nextP;
  next.phase = 'passiveOffer';
  return next;
}

function enterC4PostPassiveOrAdvance(st: C4State, pIdx: number): C4State {
  if (canC4PlayerUseExtraDie(st, pIdx)) {
    const tr = st.players[pIdx].sheet.actions.extraDie;
    return {
      ...st,
      phase: 'postPassive',
      passivePlayerIndex: pIdx,
      lastMessage: `${st.players[pIdx].name}: zet nog een extra steen (+1) in (${tr.unlocked - tr.used} over) of beëindig je beurt handmatig.`,
    };
  }
  if (st.mode === 'solo') return advanceTurn(st);
  const nextP = (pIdx + 1) % st.players.length;
  if (nextP === st.activePlayerIndex) return advanceTurn(st);
  return { ...st, passivePlayerIndex: nextP, phase: 'passiveOffer' };
}

function finishGame(st: C4State): C4State {
  const scored = st.players.map((p) => ({ id: p.id, total: computeC4Scores(p.sheet).total }));
  const max = Math.max(...scored.map((s) => s.total));
  return { ...st, phase: 'gameOver', passivePlayerIndex: null, winnerIds: scored.filter((s) => s.total === max).map((s) => s.id) };
}

export function commitC4Move(st: C4State, dieId: number, target: C4Target): C4State {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const die = st.dice.find((d) => d.id === dieId);
  if (!die) return st;
  const next: C4State = {
    ...st,
    players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    dice: st.dice.map((d) => ({ ...d })),
    bonusQueue: [...st.bonusQueue],
    extraUsedDiceIdsThisRound: [...st.extraUsedDiceIdsThisRound],
    polishDelta: 0,
  };
  let eid = (next.latestEvent?.id ?? 0) + 1;
  const events: C4Event[] = [];
  applyTargetToSheet(next.players[pIdx].sheet, target, next.bonusQueue, events, () => eid++);
  if (events.length > 0) next.latestEvent = events[events.length - 1];

  if (st.phase === 'extraDie') {
    const extraPIdx = st.extraDiePlayerIndex ?? pIdx;
    const tr = next.players[extraPIdx].sheet.actions.extraDie;
    if (tr.unlocked - tr.used <= 0) return st;
    tr.used += 1;
    next.extraUsedDiceIdsThisRound.push(dieId);
    const resumePhase = st.extraReturnPhase ?? (st.passivePlayerIndex !== null ? 'passiveOffer' : st.rollsLeft > 0 ? 'readyToRoll' : 'selectDie');
    if (next.bonusQueue.length > 0) {
      next.extraReturnPhase = resumePhase;
      next.phase = 'freeBonus';
      return next;
    }
    next.extraReturnPhase = null;
    next.extraDiePlayerIndex = null;
    if (resumePhase === 'postActive') {
      if (canC4PlayerUseExtraDie(next, next.activePlayerIndex)) {
        next.phase = 'postActive';
        next.lastMessage = 'Extra steen ingezet! Zet nog een extra steen in of beëindig je beurt.';
        return next;
      }
      return finishActiveTurn(next, true);
    }
    if (resumePhase === 'postPassive') return enterC4PostPassiveOrAdvance(next, extraPIdx);
    next.phase = resumePhase;
    return next;
  }

  if (st.phase === 'passiveOffer') {
    const pool = getC4PassiveOfferPool(next);
    if (!pool.dice.some((d) => d.id === dieId)) return st;
    if (next.bonusQueue.length > 0) {
      next.extraReturnPhase = null;
      next.extraDiePlayerIndex = null;
      next.phase = 'freeBonus';
      return next;
    }
    return enterC4PostPassiveOrAdvance(next, pIdx);
  }

  const dObj = next.dice.find((d) => d.id === dieId)!;
  dObj.location = 'used';
  next.dice.forEach((d) => {
    if (d.location === 'active' && d.value < dObj.value) d.location = 'tray';
  });
  if (next.bonusQueue.length > 0) {
    next.phase = 'freeBonus';
    return next;
  }
  const rem = next.dice.filter((d) => d.location === 'active').length;
  if (next.rollsLeft <= 0 || rem === 0) return finishActiveTurn(next);
  next.phase = 'readyToRoll';
  return next;
}

export function applyC4FreeBonus(st: C4State, target: C4Target): C4State {
  if (st.phase !== 'freeBonus' || st.bonusQueue.length === 0) return st;
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const next: C4State = {
    ...st,
    players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    bonusQueue: st.bonusQueue.slice(1),
  };
  let eid = (next.latestEvent?.id ?? 0) + 1;
  const events: C4Event[] = [];
  applyTargetToSheet(next.players[pIdx].sheet, target, next.bonusQueue, events, () => eid++);
  if (events.length > 0) next.latestEvent = events[events.length - 1];
  if (next.bonusQueue.length > 0) return next;
  if (next.extraReturnPhase) {
    const resume = next.extraReturnPhase;
    next.extraReturnPhase = null;
    next.extraDiePlayerIndex = null;
    if (resume === 'postActive') {
      if (canC4PlayerUseExtraDie(next, next.activePlayerIndex)) {
        next.phase = 'postActive';
        return next;
      }
      return finishActiveTurn(next, true);
    }
    if (resume === 'postPassive') return enterC4PostPassiveOrAdvance(next, pIdx);
    next.phase = resume;
    return next;
  }
  if (next.passivePlayerIndex !== null) {
    return enterC4PostPassiveOrAdvance(next, next.passivePlayerIndex);
  }
  const rem = next.dice.filter((d) => d.location === 'active').length;
  if (next.rollsLeft <= 0 || rem === 0) return finishActiveTurn(next);
  next.phase = 'readyToRoll';
  return next;
}

export function skipC4BonusOrPassive(st: C4State): C4State {
  if (st.phase === 'freeBonus') {
    const next = { ...st, bonusQueue: st.bonusQueue.slice(1) };
    if (next.bonusQueue.length > 0) return next;
    if (next.extraReturnPhase) {
      next.phase = next.extraReturnPhase;
      next.extraReturnPhase = null;
      next.extraDiePlayerIndex = null;
      return next;
    }
    if (next.passivePlayerIndex !== null) {
      if (next.mode === 'solo') return advanceTurn(next);
      const nextP = (next.passivePlayerIndex + 1) % next.players.length;
      if (nextP === next.activePlayerIndex) return advanceTurn(next);
      next.passivePlayerIndex = nextP;
      next.phase = 'passiveOffer';
      return next;
    }
    const rem = next.dice.filter((d) => d.location === 'active').length;
    if (next.rollsLeft <= 0 || rem === 0) return finishActiveTurn(next);
    next.phase = 'readyToRoll';
    return next;
  }
  if (st.phase === 'extraDie') return cancelC4ExtraDie(st);
  if (st.phase === 'passiveOffer') {
    if (hasC4ValidPassiveMove(st)) return st;
    if (st.mode === 'solo') return advanceTurn(st);
    const nextP = ((st.passivePlayerIndex ?? 0) + 1) % st.players.length;
    if (nextP === st.activePlayerIndex) return advanceTurn(st);
    return { ...st, passivePlayerIndex: nextP };
  }
  if (!canC4PassPhase(st)) return st;
  return finishActiveTurn(st);
}

export function pickC4AiMove(st: C4State): { dieId: number; target: C4Target } | null {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  const pool = st.phase === 'passiveOffer' ? getC4PassiveOfferPool(st).dice : getC4ActiveDice(st);
  let best: { dieId: number; target: C4Target; score: number } | null = null;
  for (const d of pool) {
    for (const t of getC4ValidTargets(sheet, d, st.dice)) {
      const score = t.area === 'grey' ? 10 : t.area === 'green' ? t.value * 1.5 : t.area === 'blue' ? 9 : t.value;
      if (!best || score > best.score) best = { dieId: d.id, target: t, score };
    }
  }
  return best ? { dieId: best.dieId, target: best.target } : null;
}
