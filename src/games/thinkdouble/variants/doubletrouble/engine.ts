import type { BonusIconKind } from '../../rollchain/BonusIcon';
import type { ActionTrackState, CleverMode } from '../../rollchain/types';

export type C3Color = 'yellow' | 'turquoise' | 'blue' | 'brown' | 'pink' | 'white';
export type C3Area = 'yellow' | 'turquoise' | 'blue' | 'brown' | 'pink';
export type C3ActionType = 'reroll' | 'anyNumber' | 'extraDie';

export interface C3DieState {
  id: number;
  color: C3Color;
  value: number;
  location: 'cup' | 'active' | 'used' | 'tray';
}

export interface C3PinkSlot {
  value: number;
  tookBonus: boolean;
  bonusCrossed: boolean;
}

export interface C3BonusEffect {
  kind:
    | 'freeYellow'
    | 'freeTurquoise'
    | 'freeBlue'
    | 'freeBrown'
    | 'freePink'
    | 'chooseColor';
  label: string;
  icon: BonusIconKind;
}

export interface C3BonusQueueItem {
  id: string;
  effect: C3BonusEffect;
}

export interface C3Event {
  id: number;
  icon: BonusIconKind;
  label: string;
  detail: string;
}

export interface C3Sheet {
  /** 3 rows (I, II, III) x 6 cols (values 1..6) */
  yellow: boolean[][];
  /** 5 rows x 6 cols (values 1..6) */
  turquoise: boolean[][];
  /** 13 slots centered on 7 at index 6 */
  blue: (number | null)[];
  /** 12 slots left-to-right */
  brown: boolean[];
  /** 12 sequential slots */
  pink: (C3PinkSlot | null)[];
  foxes: number;
  triggeredBonusIds: string[];
  actions: Record<C3ActionType, ActionTrackState>;
  /** Per-slot used mask for Any Number bar: [3,4,5,6,?,?,?] */
  anyNumberUsed: boolean[];
}

export interface C3Player {
  id: string;
  name: string;
  isAi: boolean;
  sheet: C3Sheet;
}

export interface C3Target {
  area: C3Area;
  row?: number;
  col?: number;
  slotIndex?: number;
  value: number;
  pinkMode?: 'bonus' | 'points';
  extraTurquoiseCount?: number;
  label: string;
}

export type C3Phase =
  | 'readyToRoll'
  | 'selectDie'
  | 'postActive'
  | 'freeBonus'
  | 'extraDie'
  | 'passiveOffer'
  | 'postPassive'
  | 'gameOver';

export interface C3State {
  mode: CleverMode;
  seed: number;
  rngState: number;
  round: number;
  maxRounds: number;
  players: C3Player[];
  activePlayerIndex: number;
  passivePlayerIndex: number | null;
  phase: C3Phase;
  dice: C3DieState[];
  rollsLeft: number;
  rollsUsedThisTurn: number;
  usedDiceIdsThisTurn: number[];
  extraUsedDiceIdsThisRound: number[];
  extraDeclinedPlayerIds?: string[];
  /** Active Any Number override (null = none; value 1..6 or 'free') */
  activeSetOverride: { slotIndex: number; forcedValue: number | null } | null;
  bonusQueue: C3BonusQueueItem[];
  lastMessage: string;
  latestEvent: C3Event | null;
  winnerIds: string[];
  soloPassiveDoneThisRound: boolean;
  extraReturnPhase?: C3Phase | null;
  extraDiePlayerIndex?: number | null;
}

export const C3_DIE_ORDER: C3Color[] = ['yellow', 'turquoise', 'blue', 'brown', 'pink', 'white'];
export const C3_COLOR_LABELS: Record<C3Color, string> = {
  yellow: 'Geel',
  turquoise: 'Turquoise',
  blue: 'Blauw',
  brown: 'Bruin',
  pink: 'Roze',
  white: 'Wit',
};

export const C3_YELLOW_ROW_SCORES = [0, 2, 6, 12, 20, 30, 42];
export const C3_TURQ_ROW_SCORES = [0, 1, 3, 6, 10, 15, 21];
export const C3_BLUE_SIDE_SCORES = [0, 3, 6, 9, 13, 17, 22];
export const C3_BROWN_SCORES = [0, 1, 2, 4, 7, 10, 14, 19, 25, 32, 40, 49, 59];
export const C3_BROWN_VALUES = [1, 2, 5, 2, 3, 4, 3, 2, 6, 4, 1, 5];
export const C3_PINK_MULTIPLIERS = [1, 2, 2, 1, 2, 2, 1, 3, 2, 2, 3, 2];
export const C3_SET_SLOT_LABELS = ['3', '4', '5', '6', '?', '?', '?'];
export const C3_SET_SLOT_VALUES: (number | null)[] = [3, 4, 5, 6, null, null, null];

/** Official 6 grey boxes on Yellow sheet (passive player allowed cells) */
export const C3_YELLOW_GREY: boolean[][] = [
  [false, false, false, false, true, true],
  [false, false, true, true, false, false],
  [true, true, false, false, false, false],
];

type C3BonusDef =
  | { kind: 'action'; action: C3ActionType; icon: BonusIconKind }
  | { kind: 'fox'; icon: BonusIconKind }
  | C3BonusEffect;

const B = {
  reroll: { kind: 'action', action: 'reroll', icon: 'reroll' } as C3BonusDef,
  anyNum: { kind: 'action', action: 'anyNumber', icon: 'anyNumber' } as C3BonusDef,
  extra: { kind: 'action', action: 'extraDie', icon: 'extraDie' } as C3BonusDef,
  fox: { kind: 'fox', icon: 'fox' } as C3BonusDef,
  yel: { kind: 'freeYellow', label: 'Gratis Geel (?)', icon: 'freeYellow' } as C3BonusDef,
  tur: { kind: 'freeTurquoise', label: 'Gratis Turquoise (?)', icon: 'freeTurquoise' } as C3BonusDef,
  blu: { kind: 'freeBlue', label: 'Gratis Blauw (?)', icon: 'freeBlue' } as C3BonusDef,
  bro: { kind: 'freeBrown', label: 'Gratis Bruin (?)', icon: 'freeBrown' } as C3BonusDef,
  pnk: { kind: 'freePink', label: 'Gratis Roze (?)', icon: 'freePink' } as C3BonusDef,
  any: { kind: 'chooseColor', label: 'Vrije kleur (?)', icon: 'chooseColor' } as C3BonusDef,
};

/** Bonuses between Yellow rows: [gap 0 (I↔II), gap 1 (II↔III)] x 6 cols */
export const C3_YELLOW_GAP_BONUSES: (C3BonusDef | null)[][] = [
  [B.reroll, B.anyNum, B.pnk, B.extra, B.blu, B.fox],
  [B.anyNum, B.yel, B.tur, B.bro, B.yel, B.extra],
];

export const C3_TURQ_ROW_BONUSES: (C3BonusDef | null)[] = [B.fox, B.extra, B.bro, B.blu, null];
export const C3_TURQ_COL_BONUSES: (C3BonusDef | null)[] = [B.pnk, B.pnk, B.yel, B.anyNum, B.blu, B.reroll];

export const C3_BLUE_BONUSES: Record<number, C3BonusDef> = {
  0: B.extra,
  1: B.pnk,
  3: B.yel,
  5: B.reroll,
  7: B.reroll,
  9: B.bro,
  10: B.tur,
  12: B.fox,
};

/** Bonuses between adjacent Brown slots (index i means between i and i+1) */
export const C3_BROWN_GAP_BONUSES: (C3BonusDef | null)[] = [
  B.reroll,
  B.blu,
  B.pnk,
  null,
  B.extra,
  B.anyNum,
  B.yel,
  B.tur,
  B.fox,
  B.blu,
  B.pnk,
];

export const C3_PINK_BONUSES: (C3BonusDef | null)[] = [
  B.reroll,
  B.blu,
  B.extra,
  B.anyNum,
  B.yel,
  B.bro,
  B.reroll,
  B.fox,
  B.blu,
  B.tur,
  B.pnk,
  B.fox,
];

function nextRand(rng: number): [number, number] {
  let t = (rng + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const out = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [out, (rng + 0x6d2b79f5) >>> 0];
}

function rollDieVal(rng: number): [number, number] {
  const [r, n] = nextRand(rng);
  return [1 + Math.floor(r * 6), n];
}

export function createC3Sheet(): C3Sheet {
  return {
    yellow: Array.from({ length: 3 }, () => Array(6).fill(false)),
    turquoise: Array.from({ length: 5 }, () => Array(6).fill(false)),
    blue: Array.from({ length: 13 }, (_, i) => (i === 6 ? 7 : null)),
    brown: Array(12).fill(false),
    pink: Array(12).fill(null),
    foxes: 0,
    triggeredBonusIds: [],
    actions: {
      reroll: { unlocked: 0, used: 0 },
      anyNumber: { unlocked: 0, used: 0 },
      extraDie: { unlocked: 0, used: 0 },
    },
    anyNumberUsed: Array(7).fill(false),
  };
}

export function getC3Rounds(playerCount: number): number {
  if (playerCount >= 4) return 4;
  if (playerCount === 3) return 5;
  return 6;
}

export function getC3SoloRank(score: number): { stars: number; label: string } {
  if (score > 450) return { stars: 6, label: 'Clever Cubed!' };
  if (score >= 420) return { stars: 5, label: 'Beautiful AND clever!' };
  if (score >= 390) return { stars: 5, label: 'Hello Mr. Hawking!' };
  if (score >= 360) return { stars: 4, label: 'Reaching for the stars' };
  if (score >= 330) return { stars: 4, label: "That's pretty clever!" };
  if (score >= 300) return { stars: 3, label: 'You are a prodigy' };
  if (score >= 270) return { stars: 3, label: "It's going up" };
  if (score >= 240) return { stars: 2, label: 'Not too shabby' };
  if (score >= 210) return { stars: 2, label: 'You can still improve' };
  if (score >= 180) return { stars: 1, label: 'It was just bad luck' };
  return { stars: 0, label: 'Lets talk about something else' };
}

export function computeC3Scores(sheet: C3Sheet) {
  const yellowByRow = sheet.yellow.map((row) => C3_YELLOW_ROW_SCORES[row.filter(Boolean).length] ?? 0);
  const yellow = yellowByRow.reduce((a, b) => a + b, 0);

  const turqByRow = sheet.turquoise.map((row) => C3_TURQ_ROW_SCORES[row.filter(Boolean).length] ?? 0);
  const turquoise = turqByRow.reduce((a, b) => a + b, 0);

  let leftSteps = 0;
  for (let i = 5; i >= 0; i--) {
    if (sheet.blue[i] !== null) leftSteps = 6 - i;
  }
  let rightSteps = 0;
  for (let i = 7; i <= 12; i++) {
    if (sheet.blue[i] !== null) rightSteps = i - 6;
  }
  let blueExtremes = 0;
  sheet.blue.forEach((v, i) => {
    if (i !== 6 && v !== null && (v <= 4 || v >= 10)) blueExtremes += 4;
  });
  const blue = C3_BLUE_SIDE_SCORES[leftSteps] + C3_BLUE_SIDE_SCORES[rightSteps] + blueExtremes;

  const brownCount = sheet.brown.filter(Boolean).length;
  const brown = C3_BROWN_SCORES[brownCount] ?? 0;

  const pink = sheet.pink.reduce((sum, s) => sum + (s ? s.value : 0), 0);

  const lowest = Math.min(yellow, turquoise, blue, brown, pink);
  const lowestPositive = Math.max(0, lowest);
  const foxBonus = sheet.foxes * lowestPositive;

  return {
    yellow,
    yellowByRow,
    turquoise,
    turqByRow,
    blue,
    blueExtremes,
    brown,
    brownCount,
    pink,
    lowestPositive,
    foxBonus,
    total: yellow + turquoise + blue + brown + pink + foxBonus,
  };
}

function cloneSheet(s: C3Sheet): C3Sheet {
  return {
    ...s,
    yellow: s.yellow.map((r) => [...r]),
    turquoise: s.turquoise.map((r) => [...r]),
    blue: [...s.blue],
    brown: [...s.brown],
    pink: s.pink.map((p) => (p ? { ...p } : null)),
    triggeredBonusIds: [...s.triggeredBonusIds],
    actions: {
      reroll: { ...s.actions.reroll },
      anyNumber: { ...s.actions.anyNumber },
      extraDie: { ...s.actions.extraDie },
    },
    anyNumberUsed: [...s.anyNumberUsed],
  };
}

function grantBonus(
  sheet: C3Sheet,
  queue: C3BonusQueueItem[],
  bonusId: string,
  def: C3BonusDef | null,
  events: C3Event[],
  nextEventId: () => number,
) {
  if (!def || sheet.triggeredBonusIds.includes(bonusId)) return;
  sheet.triggeredBonusIds.push(bonusId);

  if (def.kind === 'fox') {
    sheet.foxes += 1;
    events.push({ id: nextEventId(), icon: 'fox', label: 'Uil vrijgespeeld!', detail: `Nu ${sheet.foxes}× uil` });
    return;
  }
  if (def.kind === 'action') {
    const track = sheet.actions[def.action];
    if (track.unlocked < 7) {
      track.unlocked += 1;
      events.push({
        id: nextEventId(),
        icon: def.icon,
        label: def.action === 'reroll' ? '+1 Opnieuw' : def.action === 'anyNumber' ? '+1 Vrije waarde' : '+1 Extra steen',
        detail: `${track.unlocked}/7 vrijgespeeld`,
      });
      if (track.unlocked === 7) {
        if (def.action === 'reroll') {
          sheet.foxes += 1;
          events.push({ id: nextEventId(), icon: 'fox', label: 'Eindbonus!', detail: 'Actiebalk vol → +1 Uil' });
        } else if (def.action === 'anyNumber') {
          queue.push({ id: `${bonusId}-end`, effect: B.pnk as C3BonusEffect });
        } else {
          queue.push({ id: `${bonusId}-end`, effect: B.bro as C3BonusEffect });
        }
      }
    }
    return;
  }
  queue.push({ id: bonusId, effect: def });
  events.push({ id: nextEventId(), icon: def.icon, label: def.label, detail: 'Klik direct op het scoreblad!' });
}

function applyRoundBonus(state: C3State) {
  const r = state.round;
  if (r > 4) return;
  let idCounter = (state.latestEvent?.id ?? 0) + 1;
  const nextId = () => idCounter++;
  const events: C3Event[] = [];

  for (const p of state.players) {
    const bid = `r${r}-${p.id}`;
    if (p.sheet.triggeredBonusIds.includes(bid)) continue;
    const q: C3BonusQueueItem[] = [];
    if (r === 1) grantBonus(p.sheet, q, bid, B.reroll, events, nextId);
    else if (r === 2) grantBonus(p.sheet, q, bid, B.extra, events, nextId);
    else if (r === 3) grantBonus(p.sheet, q, bid, B.anyNum, events, nextId);
    else if (r === 4) {
      grantBonus(p.sheet, q, bid, B.any, events, nextId);
      if (p.id === state.players[state.activePlayerIndex].id) {
        state.bonusQueue.push(...q);
      }
    }
  }
  if (events.length > 0) state.latestEvent = events[events.length - 1];
}

export function createC3Game(params: {
  mode: CleverMode;
  players: { id: string; name: string; isAi: boolean }[];
  seed?: number;
}): C3State {
  const seed = params.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const dice: C3DieState[] = C3_DIE_ORDER.map((color, id) => ({
    id,
    color,
    value: 1 + (id % 6),
    location: 'cup',
  }));
  const st: C3State = {
    mode: params.mode,
    seed,
    rngState: seed,
    round: 1,
    maxRounds: getC3Rounds(params.players.length),
    players: params.players.map((p) => ({ ...p, sheet: createC3Sheet() })),
    activePlayerIndex: 0,
    passivePlayerIndex: null,
    phase: 'readyToRoll',
    dice,
    rollsLeft: 3,
    rollsUsedThisTurn: 0,
    usedDiceIdsThisTurn: [],
    extraUsedDiceIdsThisRound: [],
    activeSetOverride: null,
    bonusQueue: [],
    lastMessage: 'Ronde 1 gestart! Rondebonus: +1 Opnieuw gooien.',
    latestEvent: null,
    winnerIds: [],
    soloPassiveDoneThisRound: false,
  };
  applyRoundBonus(st);
  return st;
}

export function getC3ActiveDice(st: C3State): C3DieState[] {
  return st.dice.filter((d) => d.location === 'active');
}

export function getC3TrayDice(st: C3State): C3DieState[] {
  return st.dice.filter((d) => d.location === 'tray');
}

export function getC3PassiveOfferPool(st: C3State): {
  dice: C3DieState[];
  trayDice: C3DieState[];
  opponentDice: C3DieState[];
  usingOpponentFallback: boolean;
} {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  const trayDice = getC3TrayDice(st);
  const opponentDice = st.dice.filter((d) => d.location === 'used');
  const trayHasMove = trayDice.some(
    (d) =>
      getC3ValidTargets(sheet, d, st.dice, {
        rollIndex: Math.max(0, st.rollsUsedThisTurn - 1),
        isPassive: true,
        isExtra: false,
        usedDiceIds: st.usedDiceIdsThisTurn,
      }).length > 0,
  );
  if (trayHasMove) {
    return { dice: trayDice, trayDice, opponentDice, usingOpponentFallback: false };
  }
  const fallbackDice = st.dice.filter((d) => d.location === 'tray' || d.location === 'used');
  return { dice: fallbackDice, trayDice, opponentDice, usingOpponentFallback: true };
}

export function hasC3ValidActiveMove(st: C3State): boolean {
  const sheet = st.players[st.activePlayerIndex].sheet;
  return getC3ActiveDice(st).some(
    (d) =>
      getC3ValidTargets(sheet, d, st.dice, {
        rollIndex: Math.max(0, st.rollsUsedThisTurn - 1),
        isPassive: false,
        isExtra: false,
        usedDiceIds: st.usedDiceIdsThisTurn,
      }).length > 0,
  );
}

export function hasC3ValidPassiveMove(st: C3State): boolean {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  return getC3PassiveOfferPool(st).dice.some(
    (d) =>
      getC3ValidTargets(sheet, d, st.dice, {
        rollIndex: Math.max(0, st.rollsUsedThisTurn - 1),
        isPassive: true,
        isExtra: false,
        usedDiceIds: st.usedDiceIdsThisTurn,
      }).length > 0,
  );
}

export function canC3RollNext(st: C3State): boolean {
  if (st.phase !== 'readyToRoll') return false;
  if (st.rollsLeft <= 0) return false;
  return st.rollsUsedThisTurn === 0 || st.dice.some((d) => d.location === 'active' || d.location === 'cup');
}

export function canC3PassPhase(st: C3State): boolean {
  if (st.phase === 'selectDie') return !hasC3ValidActiveMove(st);
  if (st.phase === 'passiveOffer') return !hasC3ValidPassiveMove(st);
  if (st.phase === 'readyToRoll') return !canC3RollNext(st);
  return false;
}

export function getC3ValidTargets(
  sheet: C3Sheet,
  die: C3DieState,
  allDice: C3DieState[],
  context: {
    rollIndex: number; // 0, 1, 2
    isPassive: boolean;
    isExtra: boolean;
    overrideValue?: number | null;
    usedDiceIds?: number[];
  },
): C3Target[] {
  const val = context.overrideValue ?? die.value;
  const colors: C3Area[] =
    die.color === 'white' ? ['yellow', 'turquoise', 'blue', 'brown', 'pink'] : [die.color];
  const targets: C3Target[] = [];

  const partnerBlue = allDice.find((d) => d.color === 'blue')?.value ?? 0;
  const partnerWhite = allDice.find((d) => d.color === 'white')?.value ?? 0;
  const blueSum =
    context.overrideValue != null
      ? die.color === 'blue'
        ? context.overrideValue + partnerWhite
        : context.overrideValue + partnerBlue
      : partnerBlue + partnerWhite;

  for (const area of colors) {
    if (area === 'yellow') {
      const col = val - 1;
      for (let r = 0; r < 3; r++) {
        if (sheet.yellow[r][col]) continue;
        if (context.isPassive) {
          if (!C3_YELLOW_GREY[r][col]) continue;
        } else if (!context.isExtra) {
          if (r !== Math.min(2, Math.max(0, context.rollIndex))) continue;
        }
        targets.push({ area: 'yellow', row: r, col, value: val, label: `Geel ${['I', 'II', 'III'][r]}-${val}` });
      }
    } else if (area === 'turquoise') {
      const col = val - 1;
      const freeRow = sheet.turquoise.findIndex((row) => !row[col]);
      if (freeRow !== -1) {
        const matchPool = context.isPassive
          ? allDice.filter((d) => d.location === 'tray' && d.id !== die.id && d.value === val)
          : allDice.filter((d) => (context.usedDiceIds ?? []).includes(d.id) && d.id !== die.id && d.value === val);
        const freeCount = sheet.turquoise.filter((row) => !row[col]).length;
        const marks = Math.min(freeCount, 1 + matchPool.length);
        targets.push({
          area: 'turquoise',
          row: freeRow,
          col,
          value: val,
          extraTurquoiseCount: marks - 1,
          label: `Turquoise ${val} (${marks}×)`,
        });
      }
    } else if (area === 'blue') {
      // Left track: fill next free going left from 6
      let leftIdx = -1;
      for (let i = 5; i >= 0; i--) {
        if (sheet.blue[i] === null) {
          leftIdx = i;
          break;
        }
      }
      if (leftIdx !== -1) {
        const prev = sheet.blue[leftIdx + 1] ?? 7;
        if (blueSum === 7 || blueSum === prev - 1) {
          targets.push({ area: 'blue', slotIndex: leftIdx, value: blueSum, label: `Blauw ← ${blueSum}` });
        }
      }
      // Right track: fill next free going right from 6
      let rightIdx = -1;
      for (let i = 7; i <= 12; i++) {
        if (sheet.blue[i] === null) {
          rightIdx = i;
          break;
        }
      }
      if (rightIdx !== -1) {
        const prev = sheet.blue[rightIdx - 1] ?? 7;
        if (blueSum === 7 || blueSum === prev + 1) {
          targets.push({ area: 'blue', slotIndex: rightIdx, value: blueSum, label: `Blauw → ${blueSum}` });
        }
      }
    } else if (area === 'brown') {
      let lastCrossed = -1;
      for (let i = 0; i < 12; i++) if (sheet.brown[i]) lastCrossed = i;
      for (let i = lastCrossed + 1; i < 12; i++) {
        if (C3_BROWN_VALUES[i] === val) {
          targets.push({ area: 'brown', slotIndex: i, value: val, label: `Bruin #${i + 1} (${val})` });
        }
      }
    } else if (area === 'pink') {
      const idx = sheet.pink.findIndex((p) => p === null);
      if (idx !== -1) {
        const half = Math.ceil(val / 2);
        targets.push({
          area: 'pink',
          slotIndex: idx,
          value: half,
          pinkMode: 'bonus',
          label: `Roze #${idx + 1}: ${half} + bonus`,
        });
        if (idx > 0) {
          const mult = C3_PINK_MULTIPLIERS[idx] ?? 1;
          targets.push({
            area: 'pink',
            slotIndex: idx,
            value: val * mult,
            pinkMode: 'points',
            label: `Roze #${idx + 1}: ${val * mult} pt`,
          });
        }
      }
    }
  }
  return targets;
}

export function getC3FreeBonusTargets(st: C3State): C3Target[] {
  const item = st.bonusQueue[0];
  if (!item) return [];
  const sheet = st.players[st.passivePlayerIndex ?? st.activePlayerIndex].sheet;
  const eff = item.effect.kind;
  const areas: C3Area[] =
    eff === 'chooseColor'
      ? ['yellow', 'turquoise', 'blue', 'brown', 'pink']
      : eff === 'freeYellow'
        ? ['yellow']
        : eff === 'freeTurquoise'
          ? ['turquoise']
          : eff === 'freeBlue'
            ? ['blue']
            : eff === 'freeBrown'
              ? ['brown']
              : ['pink'];
  const targets: C3Target[] = [];
  for (const area of areas) {
    if (area === 'yellow') {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          if (!sheet.yellow[r][c]) targets.push({ area: 'yellow', row: r, col: c, value: c + 1, label: `Geel ${['I', 'II', 'III'][r]}-${c + 1}` });
        }
      }
    } else if (area === 'turquoise') {
      for (let c = 0; c < 6; c++) {
        const r = sheet.turquoise.findIndex((row) => !row[c]);
        if (r !== -1) targets.push({ area: 'turquoise', row: r, col: c, value: c + 1, label: `Turquoise ${c + 1}` });
      }
    } else if (area === 'blue') {
      let leftIdx = -1;
      for (let i = 5; i >= 0; i--) if (sheet.blue[i] === null) { leftIdx = i; break; }
      if (leftIdx !== -1) {
        const prev = sheet.blue[leftIdx + 1] ?? 7;
        targets.push({ area: 'blue', slotIndex: leftIdx, value: Math.max(2, prev - 1), label: `Blauw ← ${Math.max(2, prev - 1)}` });
      }
      let rightIdx = -1;
      for (let i = 7; i <= 12; i++) if (sheet.blue[i] === null) { rightIdx = i; break; }
      if (rightIdx !== -1) {
        const prev = sheet.blue[rightIdx - 1] ?? 7;
        targets.push({ area: 'blue', slotIndex: rightIdx, value: Math.min(12, prev + 1), label: `Blauw → ${Math.min(12, prev + 1)}` });
      }
    } else if (area === 'brown') {
      let last = -1;
      for (let i = 0; i < 12; i++) if (sheet.brown[i]) last = i;
      for (let i = last + 1; i < 12; i++) {
        targets.push({ area: 'brown', slotIndex: i, value: C3_BROWN_VALUES[i], label: `Bruin #${i + 1} (${C3_BROWN_VALUES[i]})` });
      }
    } else if (area === 'pink') {
      const idx = sheet.pink.findIndex((p) => p === null);
      if (idx !== -1) {
        targets.push({ area: 'pink', slotIndex: idx, value: 3, pinkMode: 'bonus', label: `Roze #${idx + 1}: 3 + bonus` });
        if (idx > 0) {
          targets.push({
            area: 'pink',
            slotIndex: idx,
            value: 6 * C3_PINK_MULTIPLIERS[idx],
            pinkMode: 'points',
            label: `Roze #${idx + 1}: ${6 * C3_PINK_MULTIPLIERS[idx]} pt`,
          });
        }
      }
    }
  }
  return targets;
}

function applyTargetToSheet(
  sheet: C3Sheet,
  target: C3Target,
  queue: C3BonusQueueItem[],
  events: C3Event[],
  nextId: () => number,
) {
  if (target.area === 'yellow' && target.row !== undefined && target.col !== undefined) {
    const r = target.row;
    const c = target.col;
    sheet.yellow[r][c] = true;
    if (sheet.yellow[0][c] && sheet.yellow[1][c]) grantBonus(sheet, queue, `y-g0-${c}`, C3_YELLOW_GAP_BONUSES[0][c], events, nextId);
    if (sheet.yellow[1][c] && sheet.yellow[2][c]) grantBonus(sheet, queue, `y-g1-${c}`, C3_YELLOW_GAP_BONUSES[1][c], events, nextId);
  } else if (target.area === 'turquoise' && target.col !== undefined) {
    const c = target.col;
    const count = 1 + (target.extraTurquoiseCount ?? 0);
    for (let k = 0; k < count; k++) {
      const r = sheet.turquoise.findIndex((row) => !row[c]);
      if (r === -1) break;
      sheet.turquoise[r][c] = true;
      if (sheet.turquoise[r].every(Boolean)) grantBonus(sheet, queue, `t-r-${r}`, C3_TURQ_ROW_BONUSES[r], events, nextId);
      if (sheet.turquoise.every((row) => row[c])) grantBonus(sheet, queue, `t-c-${c}`, C3_TURQ_COL_BONUSES[c], events, nextId);
    }
  } else if (target.area === 'blue' && target.slotIndex !== undefined) {
    sheet.blue[target.slotIndex] = target.value;
    grantBonus(sheet, queue, `b-${target.slotIndex}`, C3_BLUE_BONUSES[target.slotIndex] ?? null, events, nextId);
  } else if (target.area === 'brown' && target.slotIndex !== undefined) {
    const i = target.slotIndex;
    sheet.brown[i] = true;
    if (i > 0 && sheet.brown[i - 1]) grantBonus(sheet, queue, `br-${i - 1}`, C3_BROWN_GAP_BONUSES[i - 1], events, nextId);
    if (i < 11 && sheet.brown[i + 1]) grantBonus(sheet, queue, `br-${i}`, C3_BROWN_GAP_BONUSES[i], events, nextId);
  } else if (target.area === 'pink' && target.slotIndex !== undefined) {
    const i = target.slotIndex;
    const isBonus = target.pinkMode !== 'points' || i === 0;
    sheet.pink[i] = { value: target.value, tookBonus: isBonus, bonusCrossed: !isBonus };
    if (isBonus) grantBonus(sheet, queue, `p-${i}`, C3_PINK_BONUSES[i], events, nextId);
  }
}

export function rollC3Dice(st: C3State, useRerollAction = false): C3State {
  if (st.phase === 'gameOver') return st;
  const active = st.players[st.activePlayerIndex];
  let rng = st.rngState;
  const next: C3State = {
    ...st,
    players: st.players.map((p, i) => (i === st.activePlayerIndex ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    dice: st.dice.map((d) => ({ ...d })),
  };

  if (useRerollAction) {
    const track = next.players[next.activePlayerIndex].sheet.actions.reroll;
    if (track.unlocked - track.used <= 0 || next.phase !== 'selectDie') return st;
    track.used += 1;
    next.dice.forEach((d) => {
      if (d.location === 'active') {
        const [v, nr] = rollDieVal(rng);
        d.value = v;
        rng = nr;
      }
    });
    next.rngState = rng;
    next.lastMessage = 'Opnieuw gegooid! Kies een dobbelsteen.';
    return next;
  }

  if (st.phase !== 'readyToRoll') return st;
  if (st.rollsLeft <= 0) return st;
  const pool =
    st.rollsUsedThisTurn === 0
      ? next.dice
      : next.dice.filter((d) => d.location === 'active' || d.location === 'cup');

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
  next.activeSetOverride = null;
  next.lastMessage = `${active.name} gooit (${next.rollsUsedThisTurn}/3). Klik direct op een vakje!`;
  return next;
}

export function activateC3AnyNumber(st: C3State, slotIndex: number): C3State {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  if (slotIndex < 0 || slotIndex >= sheet.actions.anyNumber.unlocked || sheet.anyNumberUsed[slotIndex]) return st;
  const forced = C3_SET_SLOT_VALUES[slotIndex];
  return {
    ...st,
    activeSetOverride: { slotIndex, forcedValue: forced },
    lastMessage: forced ? `Vrije waarde actief: gebruik als ${forced}!` : 'Vrije waarde (?): kies een vakje op het blad!',
  };
}

export function cancelC3AnyNumber(st: C3State): C3State {
  return { ...st, activeSetOverride: null };
}

export function canC3PlayerUseExtraDie(st: C3State, pIdx: number): boolean {
  const player = st.players[pIdx];
  if (!player) return false;
  if (getAvailableExtraActions(player.sheet) <= 0) return false;
  if (st.extraDeclinedPlayerIds?.includes(player.id)) return false;
  return st.dice
    .filter((d) => !st.extraUsedDiceIdsThisRound.includes(d.id))
    .some(
      (d) =>
        getC3ValidTargets(player.sheet, d, st.dice, {
          rollIndex: Math.max(0, st.rollsUsedThisTurn - 1),
          isPassive: false,
          isExtra: true,
          overrideValue: null,
          usedDiceIds: st.usedDiceIdsThisTurn,
        }).length > 0,
    );
}

export function startC3ExtraDie(st: C3State): C3State {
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
  const track = st.players[pIdx].sheet.actions.extraDie;
  if (track.unlocked - track.used <= 0) return st;
  return {
    ...st,
    phase: 'extraDie',
    extraReturnPhase: st.phase,
    extraDiePlayerIndex: pIdx,
    lastMessage: 'Extra steen (+1): kies een dobbelsteen, bevestig en vul direct in!',
  };
}

export function cancelC3ExtraDie(st: C3State): C3State {
  if (st.phase !== 'extraDie') return st;
  return {
    ...st,
    phase: st.extraReturnPhase ?? (st.passivePlayerIndex !== null ? 'passiveOffer' : st.rollsLeft > 0 ? 'readyToRoll' : 'selectDie'),
    extraReturnPhase: null,
    extraDiePlayerIndex: null,
    lastMessage: 'Extra steen geannuleerd.',
  };
}

function advanceTurn(st: C3State): C3State {
  const next: C3State = {
    ...st,
    activeSetOverride: null,
    extraUsedDiceIdsThisRound: [],
    extraDeclinedPlayerIds: [],
    usedDiceIdsThisTurn: [],
  };
  if (next.mode === 'solo') {
    if (!next.soloPassiveDoneThisRound) {
      let rng = next.rngState;
      const rolled: C3DieState[] = next.dice.map((d) => {
        const [v, nr] = rollDieVal(rng);
        rng = nr;
        return { ...d, value: v, location: 'used' };
      });
      const sorted = [...rolled].sort((a, b) => a.value - b.value || a.id - b.id);
      sorted.slice(0, 3).forEach((d) => (d.location = 'tray'));
      next.rngState = rng;
      next.dice = rolled;
      next.soloPassiveDoneThisRound = true;
      next.passivePlayerIndex = 0;
      next.phase = 'passiveOffer';
      next.lastMessage = 'Solo passief: kies 1 van de 3 laagste stenen van het dienblad.';
      return next;
    }
    if (next.round >= next.maxRounds) {
      return finishGame(next);
    }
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

  // Multiplayer passive rotation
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
  next.lastMessage = `Ronde ${next.round}/${next.maxRounds} · ${next.players[nextActive].name} aan de beurt.`;
  return next;
}

function finishActiveTurn(st: C3State, skipPostActive = false): C3State {
  const next: C3State = { ...st, dice: st.dice.map((d) => ({ ...d })) };
  next.dice.forEach((d) => {
    if (d.location === 'active' || d.location === 'cup') d.location = 'tray';
  });
  if (!skipPostActive && canC3PlayerUseExtraDie(next, next.activePlayerIndex)) {
    const activePlayer = next.players[next.activePlayerIndex];
    const avail = getAvailableExtraActions(activePlayer.sheet);
    next.phase = 'postActive';
    next.lastMessage = `${activePlayer.name}: zet je extra steen (+1) in (${avail} over) of beëindig je beurt handmatig.`;
    return next;
  }
  if (next.mode === 'solo') return advanceTurn(next);
  const firstPassive = (next.activePlayerIndex + 1) % next.players.length;
  next.passivePlayerIndex = firstPassive;
  next.phase = 'passiveOffer';
  next.lastMessage = `Passieve beurt voor ${next.players[firstPassive].name}: kies 1 steen van het dienblad.`;
  return next;
}

export function continueC3AfterActive(st: C3State): C3State {
  if (st.phase !== 'postActive') return st;
  const id = st.players[st.activePlayerIndex].id;
  return finishActiveTurn(
    { ...st, extraDeclinedPlayerIds: [...(st.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id] },
    true,
  );
}

export function continueC3AfterPassive(st: C3State): C3State {
  if (st.phase !== 'postPassive') return st;
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const id = st.players[pIdx].id;
  const next: C3State = {
    ...st,
    extraDiePlayerIndex: null,
    extraDeclinedPlayerIds: [...(st.extraDeclinedPlayerIds ?? []).filter((x) => x !== id), id],
  };
  if (next.mode === 'solo') return advanceTurn(next);
  const nextP = (pIdx + 1) % next.players.length;
  if (nextP === next.activePlayerIndex) return advanceTurn(next);
  next.passivePlayerIndex = nextP;
  next.phase = 'passiveOffer';
  next.lastMessage = `Passieve beurt voor ${next.players[nextP].name}.`;
  return next;
}

function enterC3PostPassiveOrAdvance(st: C3State, pIdx: number): C3State {
  if (canC3PlayerUseExtraDie(st, pIdx)) {
    const avail = getAvailableExtraActions(st.players[pIdx].sheet);
    return {
      ...st,
      phase: 'postPassive',
      passivePlayerIndex: pIdx,
      lastMessage: `${st.players[pIdx].name}: zet nog een extra steen (+1) in (${avail} over) of beëindig je beurt handmatig.`,
    };
  }
  if (st.mode === 'solo') return advanceTurn(st);
  const nextP = (pIdx + 1) % st.players.length;
  if (nextP === st.activePlayerIndex) return advanceTurn(st);
  return {
    ...st,
    passivePlayerIndex: nextP,
    phase: 'passiveOffer',
    lastMessage: `Passieve beurt voor ${st.players[nextP].name}.`,
  };
}

function finishGame(st: C3State): C3State {
  const scored = st.players.map((p) => ({ id: p.id, total: computeC3Scores(p.sheet).total }));
  const max = Math.max(...scored.map((s) => s.total));
  return {
    ...st,
    phase: 'gameOver',
    passivePlayerIndex: null,
    winnerIds: scored.filter((s) => s.total === max).map((s) => s.id),
    lastMessage: 'Spel afgelopen!',
  };
}

export function commitC3Move(st: C3State, dieId: number, target: C3Target): C3State {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const die = st.dice.find((d) => d.id === dieId);
  if (!die) return st;

  const next: C3State = {
    ...st,
    players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    dice: st.dice.map((d) => ({ ...d })),
    bonusQueue: [...st.bonusQueue],
    usedDiceIdsThisTurn: [...st.usedDiceIdsThisTurn],
    extraUsedDiceIdsThisRound: [...st.extraUsedDiceIdsThisRound],
  };

  let eid = (next.latestEvent?.id ?? 0) + 1;
  const nextId = () => eid++;
  const events: C3Event[] = [];

  const sheet = next.players[pIdx].sheet;
  if (next.activeSetOverride) {
    sheet.anyNumberUsed[next.activeSetOverride.slotIndex] = true;
    sheet.actions.anyNumber.used = sheet.anyNumberUsed.filter(Boolean).length;
    next.activeSetOverride = null;
  }

  applyTargetToSheet(sheet, target, next.bonusQueue, events, nextId);
  if (events.length > 0) next.latestEvent = events[events.length - 1];

  if (st.phase === 'extraDie') {
    const extraPIdx = st.extraDiePlayerIndex ?? pIdx;
    if (getAvailableExtraActions(next.players[extraPIdx].sheet) <= 0) return st;
    next.players[extraPIdx].sheet.actions.extraDie.used += 1;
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
      if (canC3PlayerUseExtraDie(next, next.activePlayerIndex)) {
        next.phase = 'postActive';
        next.lastMessage = 'Extra steen ingezet! Zet nog een extra steen in of beëindig je beurt.';
        return next;
      }
      return finishActiveTurn(next, true);
    }
    if (resumePhase === 'postPassive') {
      return enterC3PostPassiveOrAdvance(next, extraPIdx);
    }
    next.phase = resumePhase;
    next.lastMessage = `Extra steen gebruikt (${target.label}).`;
    return next;
  }

  if (st.phase === 'passiveOffer') {
    const pool = getC3PassiveOfferPool(next);
    if (!pool.dice.some((d) => d.id === dieId)) return st;
    if (next.bonusQueue.length > 0) {
      next.extraReturnPhase = null;
      next.extraDiePlayerIndex = null;
      next.phase = 'freeBonus';
      return next;
    }
    return enterC3PostPassiveOrAdvance(next, pIdx);
  }

  // Active turn selection: mark chosen die used, move strictly lower dice to platter
  const dObj = next.dice.find((d) => d.id === dieId)!;
  dObj.location = 'used';
  next.usedDiceIdsThisTurn.push(dieId);
  next.dice.forEach((d) => {
    if (d.location === 'active' && d.value < dObj.value) {
      d.location = 'tray';
    }
  });

  if (next.bonusQueue.length > 0) {
    next.phase = 'freeBonus';
    next.lastMessage = `Bonus verdiend: ${next.bonusQueue[0].effect.label}`;
    return next;
  }

  const remaining = next.dice.filter((d) => d.location === 'active').length;
  if (next.rollsLeft <= 0 || remaining === 0) return finishActiveTurn(next);
  next.phase = 'readyToRoll';
  next.lastMessage = `Ingevuld: ${target.label}. Gooi opnieuw (${next.rollsLeft} over)!`;
  return next;
}

export function applyC3FreeBonus(st: C3State, target: C3Target): C3State {
  if (st.phase !== 'freeBonus' || st.bonusQueue.length === 0) return st;
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const next: C3State = {
    ...st,
    players: st.players.map((p, i) => (i === pIdx ? { ...p, sheet: cloneSheet(p.sheet) } : p)),
    bonusQueue: st.bonusQueue.slice(1),
  };
  let eid = (next.latestEvent?.id ?? 0) + 1;
  const events: C3Event[] = [];
  applyTargetToSheet(next.players[pIdx].sheet, target, next.bonusQueue, events, () => eid++);
  if (events.length > 0) next.latestEvent = events[events.length - 1];
  if (next.bonusQueue.length > 0) {
    next.lastMessage = `Volgende bonus: ${next.bonusQueue[0].effect.label}`;
    return next;
  }
  if (next.extraReturnPhase) {
    const resume = next.extraReturnPhase;
    next.extraReturnPhase = null;
    next.extraDiePlayerIndex = null;
    if (resume === 'postActive') {
      if (canC3PlayerUseExtraDie(next, next.activePlayerIndex)) {
        next.phase = 'postActive';
        return next;
      }
      return finishActiveTurn(next, true);
    }
    if (resume === 'postPassive') return enterC3PostPassiveOrAdvance(next, pIdx);
    next.phase = resume;
    return next;
  }
  if (next.passivePlayerIndex !== null) {
    return enterC3PostPassiveOrAdvance(next, next.passivePlayerIndex);
  }
  const remaining = next.dice.filter((d) => d.location === 'active').length;
  if (next.rollsLeft <= 0 || remaining === 0) return finishActiveTurn(next);
  next.phase = 'readyToRoll';
  next.lastMessage = 'Bonus verwerkt! Gooi opnieuw.';
  return next;
}

export function skipC3BonusOrPassive(st: C3State): C3State {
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
    const remaining = next.dice.filter((d) => d.location === 'active').length;
    if (next.rollsLeft <= 0 || remaining === 0) return finishActiveTurn(next);
    next.phase = 'readyToRoll';
    return next;
  }
  if (st.phase === 'extraDie') return cancelC3ExtraDie(st);
  if (st.phase === 'passiveOffer') {
    if (hasC3ValidPassiveMove(st)) return st;
    if (st.mode === 'solo') return advanceTurn(st);
    const nextP = ((st.passivePlayerIndex ?? 0) + 1) % st.players.length;
    if (nextP === st.activePlayerIndex) return advanceTurn(st);
    return { ...st, passivePlayerIndex: nextP };
  }
  if (!canC3PassPhase(st)) return st;
  return finishActiveTurn(st);
}

function getAvailableExtraActions(sheet: C3Sheet): number {
  return Math.max(0, sheet.actions.extraDie.unlocked - sheet.actions.extraDie.used);
}

export function pickC3AiMove(st: C3State): { dieId: number; target: C3Target } | null {
  const pIdx = st.passivePlayerIndex ?? st.activePlayerIndex;
  const sheet = st.players[pIdx].sheet;
  const pool = st.phase === 'passiveOffer' ? getC3PassiveOfferPool(st).dice : getC3ActiveDice(st);
  let best: { dieId: number; target: C3Target; score: number } | null = null;
  for (const d of pool) {
    const ts = getC3ValidTargets(sheet, d, st.dice, {
      rollIndex: Math.max(0, st.rollsUsedThisTurn - 1),
      isPassive: st.phase === 'passiveOffer',
      isExtra: false,
      usedDiceIds: st.usedDiceIdsThisTurn,
    });
    for (const t of ts) {
      const score = t.area === 'pink' ? t.value : t.area === 'blue' ? 8 : 6 + (t.extraTurquoiseCount ?? 0) * 5;
      if (!best || score > best.score) best = { dieId: d.id, target: t, score };
    }
  }
  return best ? { dieId: best.dieId, target: best.target } : null;
}
