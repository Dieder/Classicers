import {
  ACTION_BAR_MAX,
  BLUE_SCORE_TABLE,
  CLEVER_COLOR_LABELS,
  CLEVER_DIE_ORDER,
  GREEN_MULTIPLIERS,
  PINK_MIN_VALUES,
  SILVER_ROW_ORDER,
  SILVER_ROW_SCORE,
  YELLOW_LAYOUT,
  YELLOW_SCORE_TABLE,
  getAvailableActions,
  getRoundsForPlayerCount,
  type BonusReward,
  type CleverArea,
  type CleverColor,
  type CleverMode,
  type CleverPlayer,
  type CleverSheet,
  type CleverState,
  type CleverTarget,
  type DieState,
  type PendingSilverMark,
  type SilverRowColor,
  type SpecialActionType,
} from './types';

// ---------- Seedable PRNG (Mulberry32) ----------

export function nextRand(rngState: number): { value: number; nextState: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (rngState + 0x6d2b79f5) | 0 };
}

export function rollDieValue(rngState: number): { value: number; nextState: number } {
  const { value, nextState } = nextRand(rngState);
  return { value: 1 + Math.floor(value * 6), nextState };
}

// ---------- Official Bonus Definitions (PDF pp. 1, 4–7) ----------

/** Silver COLUMN completion bonuses (when all 4 color rows are marked in that column 1..6) */
export const SILVER_COL_BONUSES: BonusReward[] = [
  { kind: 'action', action: 'reroll', label: 'Zilver kol 1: +1 Opnieuw gooien' },
  { kind: 'freeYellow', label: 'Zilver kol 2: Gratis Geel (?)' },
  { kind: 'fox', label: 'Zilver kol 3: +1 Uil' },
  { kind: 'freeBlue', label: 'Zilver kol 4: Gratis Blauw (?)' },
  { kind: 'freeGreen', label: 'Zilver kol 5: Gratis Groen (?)' },
  { kind: 'freePink', label: 'Zilver kol 6: Gratis Roze (?)' },
];

/** Yellow ROW completion bonuses (circles OR crosses count!) */
export const YELLOW_ROW_BONUSES: BonusReward[] = [
  { kind: 'freeBlue', label: 'Geel rij 1: Gratis Blauw (?)' },
  { kind: 'freeYellow', label: 'Geel rij 2: Gratis Geel (?)' },
  { kind: 'freeGreen', label: 'Geel rij 3: Gratis Groen (?)' },
  { kind: 'freePink', label: 'Geel rij 4: Gratis Roze (?)' },
];

/** Yellow COLUMN completion bonuses (circles OR crosses count!) */
export const YELLOW_COL_BONUSES: BonusReward[] = [
  { kind: 'action', action: 'reroll', label: 'Geel kol 1: +1 Opnieuw gooien' },
  { kind: 'action', action: 'extraDie', label: 'Geel kol 2: +1 Extra steen' },
  { kind: 'fox', label: 'Geel kol 3: +1 Uil' },
  { kind: 'freePink', label: 'Geel kol 4: Gratis Roze (?)' },
];

/** Blue slot bonuses (12 slots, PDF p.1 & p.5) */
export const BLUE_SLOT_BONUSES: Partial<Record<number, BonusReward>> = {
  3: { kind: 'freeYellow', label: 'Blauw 4: Gratis Geel (?)' },
  4: { kind: 'action', action: 'returnDie', label: 'Blauw 5: +1 Terughalen' },
  5: { kind: 'action', action: 'reroll', label: 'Blauw 6: +1 Opnieuw gooien' },
  6: { kind: 'freePink', label: 'Blauw 7: Gratis Roze (?)' },
  7: { kind: 'fox', label: 'Blauw 8: +1 Uil' },
  8: { kind: 'action', action: 'extraDie', label: 'Blauw 9: +1 Extra steen' },
  10: { kind: 'freeGreen', label: 'Blauw 11: Gratis Groen (?)' },
};

/** Green slot bonuses (PDF p.1 & p.6, triggered immediately on writing the slot) */
export const GREEN_SLOT_BONUSES: Partial<Record<number, BonusReward>> = {
  3: { kind: 'freeBlue', label: 'Groen 4: Gratis Blauw (?)' },
  5: { kind: 'action', action: 'returnDie', label: 'Groen 6: +1 Terughalen' },
  7: { kind: 'fox', label: 'Groen 8: +1 Uil' },
  8: { kind: 'action', action: 'extraDie', label: 'Groen 9: +1 Extra steen' },
  10: { kind: 'freePink', label: 'Groen 11: Gratis Roze (?)' },
  11: { kind: 'freeYellow', label: 'Groen 12: Gratis Geel (?)' },
};

/** Pink slot bonuses (PDF p.1 & p.6, triggered ONLY if written value >= PINK_MIN_VALUES[idx]) */
export const PINK_SLOT_BONUSES: Partial<Record<number, BonusReward>> = {
  2: { kind: 'action', action: 'returnDie', label: 'Roze ≥2: +1 Terughalen' },
  3: { kind: 'action', action: 'reroll', label: 'Roze ≥3: +1 Opnieuw gooien' },
  4: { kind: 'freeGreen', label: 'Roze ≥4: Gratis Groen (?)' },
  5: { kind: 'freeYellow', label: 'Roze ≥5: Gratis Geel (?)' },
  6: { kind: 'fox', label: 'Roze ≥6: +1 Uil' },
  7: { kind: 'freeBlue', label: 'Roze ≥2: Gratis Blauw (?)' },
  8: { kind: 'freeSilver', label: 'Roze ≥3: Gratis Zilver (?)' },
  9: { kind: 'action', action: 'extraDie', label: 'Roze ≥4: +1 Extra steen' },
  10: { kind: 'freeBlue', label: 'Roze ≥5: Gratis Blauw (?)' },
  11: { kind: 'fox', label: 'Roze ≥6: +1 Uil' },
};

/** Round start bonuses (rounds 1–4 only, PDF p.2) */
export function getRoundBonusSpec(round: number): BonusReward | null {
  switch (round) {
    case 1:
      return { kind: 'action', action: 'reroll', label: 'Ronde 1 bonus: +1 Opnieuw gooien' };
    case 2:
      return { kind: 'action', action: 'extraDie', label: 'Ronde 2 bonus: +1 Extra steen (+1)' };
    case 3:
      return { kind: 'action', action: 'returnDie', label: 'Ronde 3 bonus: +1 Terughalen' };
    case 4:
      return { kind: 'chooseColor', label: 'Ronde 4 bonus: Zwart ? — kies een vrije kleur!' };
    default:
      return null;
  }
}

// ---------- Sheet & Game Factories ----------

export function createEmptySheet(): CleverSheet {
  return {
    silver: {
      yellow: Array(6).fill(false),
      blue: Array(6).fill(false),
      green: Array(6).fill(false),
      pink: Array(6).fill(false),
    },
    yellow: YELLOW_LAYOUT.map((row) =>
      row.map((value) => ({ value, circled: false, crossed: false })),
    ),
    blue: Array<number | null>(12).fill(null),
    green: Array<number | null>(12).fill(null),
    pink: Array<number | null>(12).fill(null),
    foxes: 0,
    triggeredBonusIds: [],
    actions: {
      reroll: { unlocked: 0, used: 0 },
      returnDie: { unlocked: 0, used: 0 },
      extraDie: { unlocked: 0, used: 0 },
    },
  };
}

export function createInitialDice(): DieState[] {
  return CLEVER_DIE_ORDER.map((color, id) => ({
    id,
    color,
    value: id + 1,
    location: 'cup',
  }));
}

export function createInitialGame(params: {
  mode: CleverMode;
  players: { id: string; name: string; isAi?: boolean }[];
  seed?: number;
}): CleverState {
  const seed = params.seed ?? Math.floor(Date.now() % 2147483647);
  const maxRounds = getRoundsForPlayerCount(params.players.length);
  const players: CleverPlayer[] = params.players.map((p) => ({
    id: p.id,
    name: p.name,
    isAi: Boolean(p.isAi),
    sheet: createEmptySheet(),
  }));

  const state: CleverState = {
    mode: params.mode,
    seed,
    rngState: seed,
    round: 1,
    maxRounds,
    players,
    activePlayerIndex: 0,
    passivePlayerIndex: null,
    phase: 'readyToRoll',
    dice: createInitialDice(),
    rollsLeft: 3,
    rollsUsedThisTurn: 0,
    usedDiceIdsThisTurn: [],
    pendingSilverMarks: [],
    extraUsedDiceIdsThisRound: [],
    extraUsedDiceByPlayer: {},
    extraDeclinedPlayerIds: [],
    postTurnExtraPhase: false,
    bonusQueue: [],
    roundBonusClaimed: {},
    lastRoundBonusLabel: '',
    lastMessage: `Ronde 1/${maxRounds} — gooi de 6 dobbelstenen!`,
    latestEvent: null,
    winnerIds: [],
    soloPassiveDoneThisRound: false,
    returnFromPhase: 'selectDie',
  };

  return applyRoundBonus(state);
}

// ---------- Cloning ----------

function cloneSheet(s: CleverSheet): CleverSheet {
  return {
    silver: {
      yellow: [...s.silver.yellow],
      blue: [...s.silver.blue],
      green: [...s.silver.green],
      pink: [...s.silver.pink],
    },
    yellow: s.yellow.map((r) => r.map((c) => ({ ...c }))),
    blue: [...s.blue],
    green: [...s.green],
    pink: [...s.pink],
    foxes: s.foxes,
    triggeredBonusIds: [...s.triggeredBonusIds],
    actions: {
      reroll: { ...s.actions.reroll },
      returnDie: { ...s.actions.returnDie },
      extraDie: { ...s.actions.extraDie },
    },
  };
}

function cloneState(state: CleverState): CleverState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, sheet: cloneSheet(p.sheet) })),
    dice: state.dice.map((d) => ({ ...d })),
    usedDiceIdsThisTurn: [...state.usedDiceIdsThisTurn],
    pendingSilverMarks: state.pendingSilverMarks.map((m) => ({ ...m })),
    extraUsedDiceIdsThisRound: [...state.extraUsedDiceIdsThisRound],
    extraUsedDiceByPlayer: Object.fromEntries(
      Object.entries(state.extraUsedDiceByPlayer ?? {}).map(([k, v]) => [k, [...v]]),
    ),
    extraDeclinedPlayerIds: [...(state.extraDeclinedPlayerIds ?? [])],
    postTurnExtraPhase: Boolean(state.postTurnExtraPhase),
    bonusQueue: state.bonusQueue.map((b) => ({ ...b })),
    roundBonusClaimed: { ...state.roundBonusClaimed },
    winnerIds: [...state.winnerIds],
  };
}

// ---------- Round Bonus Application (Rounds 1–4) ----------

export function applyRoundBonus(state: CleverState): CleverState {
  if (state.round > 4) {
    return { ...state, lastRoundBonusLabel: '' };
  }
  const player = state.players[state.activePlayerIndex];
  const key = `${state.round}-${player.id}`;
  if (state.roundBonusClaimed[key]) return state;

  const reward = getRoundBonusSpec(state.round);
  if (!reward) return state;

  const next = cloneState(state);
  next.roundBonusClaimed[key] = true;
  next.lastRoundBonusLabel = reward.label;
  const p = next.players[next.activePlayerIndex];

  if (reward.kind === 'action') {
    unlockAction(next, p, reward.action);
    next.lastMessage = `${reward.label}! Gooi de dobbelbeker.`;
    next.phase = 'readyToRoll';
  } else if (reward.kind !== 'fox') {
    const id = `round-${state.round}-${player.id}`;
    if (!p.sheet.triggeredBonusIds.includes(id)) {
      p.sheet.triggeredBonusIds.push(id);
      next.bonusQueue.push({ id, source: `Ronde ${state.round}`, effect: reward });
      next.phase = 'freeBonus';
      next.lastMessage = reward.label;
    }
  }
  return next;
}

// ---------- Official Score Calculation (PDF pp. 5–7) ----------

export function computeAreaScores(sheet: CleverSheet): {
  silver: number;
  silverByRow: Record<SilverRowColor, number>;
  yellow: number;
  yellowCrossed: number;
  yellowCircled: number;
  blue: number;
  blueCount: number;
  green: number;
  greenPairs: (number | null)[];
  pink: number;
  pinkCount: number;
  lowestPositiveArea: number;
  foxBonus: number;
  total: number;
} {
  // Silver: sum of 4 rows using [0, 2, 4, 7, 11, 16, 22]
  const silverByRow: Record<SilverRowColor, number> = {
    yellow: 0,
    blue: 0,
    green: 0,
    pink: 0,
  };
  let silver = 0;
  for (const rc of SILVER_ROW_ORDER) {
    const count = sheet.silver[rc].filter(Boolean).length;
    const pts = SILVER_ROW_SCORE[Math.min(6, count)] ?? 0;
    silverByRow[rc] = pts;
    silver += pts;
  }

  // Yellow: only CROSSED cells count for final points!
  let yellowCrossed = 0;
  let yellowCircled = 0;
  for (const row of sheet.yellow) {
    for (const c of row) {
      if (c.value === null) continue;
      if (c.crossed) yellowCrossed++;
      else if (c.circled) yellowCircled++;
    }
  }
  const yellow = YELLOW_SCORE_TABLE[Math.min(YELLOW_SCORE_TABLE.length - 1, yellowCrossed)] ?? 0;

  // Blue: value in star above last filled slot
  const blueCount = sheet.blue.filter((v) => v !== null).length;
  const blue = BLUE_SCORE_TABLE[Math.min(BLUE_SCORE_TABLE.length - 1, blueCount)] ?? 0;

  // Green: pairs (first - second), CAN BE NEGATIVE!
  const greenPairs: (number | null)[] = [];
  let green = 0;
  for (let i = 0; i < 6; i++) {
    const a = sheet.green[i * 2];
    const b = sheet.green[i * 2 + 1];
    if (a !== null && b !== null) {
      const diff = a - b;
      greenPairs.push(diff);
      green += diff;
    } else {
      greenPairs.push(null);
    }
  }

  // Pink: sum of all written values
  let pink = 0;
  let pinkCount = 0;
  for (const v of sheet.pink) {
    if (v !== null) {
      pinkCount++;
      pink += v;
    }
  }

  // Fox bonus: foxes * lowest-scoring color area (0 if any area <= 0 per PDF p.7)
  const lowestRaw = Math.min(silver, yellow, blue, green, pink);
  const lowestPositiveArea = Math.max(0, lowestRaw);
  const foxBonus = sheet.foxes * lowestPositiveArea;
  const total = silver + yellow + blue + green + pink + foxBonus;

  return {
    silver,
    silverByRow,
    yellow,
    yellowCrossed,
    yellowCircled,
    blue,
    blueCount,
    green,
    greenPairs,
    pink,
    pinkCount,
    lowestPositiveArea,
    foxBonus,
    total,
  };
}

// ---------- Dice & Target Helpers ----------

export function getActiveDice(state: CleverState): DieState[] {
  return state.dice.filter((d) => d.location === 'active');
}

export function getTrayDice(state: CleverState): DieState[] {
  return state.dice.filter((d) => d.location === 'tray');
}

export function getNextNullIndex(arr: (number | null)[]): number {
  return arr.findIndex((v) => v === null);
}

/** Exact Blue + White sum regardless of where the other die is located (PDF p.5) */
export function getBluePlusWhiteSum(allDice: DieState[], blueVal?: number, whiteVal?: number): number {
  const b = blueVal ?? allDice.find((d) => d.color === 'blue')?.value ?? 0;
  const w = whiteVal ?? allDice.find((d) => d.color === 'white')?.value ?? 0;
  return b + w;
}

function getAreasForDieColor(color: CleverColor): CleverArea[] {
  if (color === 'white') return ['silver', 'yellow', 'blue', 'green', 'pink'];
  return [color];
}

export function getValidTargetsForDie(
  sheet: CleverSheet,
  die: DieState,
  allDice: DieState[],
): CleverTarget[] {
  const areas = getAreasForDieColor(die.color);
  const targets: CleverTarget[] = [];

  for (const area of areas) {
    if (area === 'silver') {
      // Silver die (or white as silver) can mark its value in ANY of the 4 color rows!
      const col = die.value - 1;
      for (const rc of SILVER_ROW_ORDER) {
        if (sheet.silver[rc][col]) continue;
        const countNow = sheet.silver[rc].filter(Boolean).length;
        const gain = (SILVER_ROW_SCORE[countNow + 1] ?? 0) - (SILVER_ROW_SCORE[countNow] ?? 0);
        targets.push({
          area: 'silver',
          silverRow: rc,
          col,
          value: die.value,
          rawValue: die.value,
          scoreGain: gain,
          label: `Zilver (${CLEVER_COLOR_LABELS[rc]}) ${die.value}`,
        });
      }
    } else if (area === 'yellow') {
      const before = computeAreaScores(sheet).yellow;
      const crossedNow = computeAreaScores(sheet).yellowCrossed;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const cell = sheet.yellow[r][c];
          if (cell.value !== die.value || cell.crossed) continue;
          if (!cell.circled) {
            targets.push({
              area: 'yellow',
              row: r,
              col: c,
              value: die.value,
              rawValue: die.value,
              scoreGain: 0,
              label: `Geel ○ ${die.value}`,
            });
          } else {
            const after = YELLOW_SCORE_TABLE[Math.min(YELLOW_SCORE_TABLE.length - 1, crossedNow + 1)] ?? before;
            targets.push({
              area: 'yellow',
              row: r,
              col: c,
              value: die.value,
              rawValue: die.value,
              scoreGain: after - before,
              label: `Geel ⊗ ${die.value}`,
            });
          }
        }
      }
    } else if (area === 'blue') {
      const nextIdx = getNextNullIndex(sheet.blue);
      if (nextIdx !== -1) {
        const sum =
          die.color === 'white'
            ? getBluePlusWhiteSum(allDice, undefined, die.value)
            : getBluePlusWhiteSum(allDice, die.value, undefined);
        const prev = nextIdx > 0 ? sheet.blue[nextIdx - 1]! : 12;
        if (sum <= prev) {
          const before = BLUE_SCORE_TABLE[nextIdx] ?? 0;
          const after = BLUE_SCORE_TABLE[nextIdx + 1] ?? before;
          targets.push({
            area: 'blue',
            slotIndex: nextIdx,
            value: sum,
            rawValue: die.value,
            scoreGain: after - before,
            label: `Blauw ${sum} (B+W)`,
          });
        }
      }
    } else if (area === 'green') {
      const nextIdx = getNextNullIndex(sheet.green);
      if (nextIdx !== -1) {
        const mult = GREEN_MULTIPLIERS[nextIdx];
        const written = die.value * mult;
        const isSecond = nextIdx % 2 === 1;
        const gain = isSecond ? sheet.green[nextIdx - 1]! - written : 0;
        targets.push({
          area: 'green',
          slotIndex: nextIdx,
          value: written,
          rawValue: die.value,
          scoreGain: gain,
          label: isSecond
            ? `Groen ${die.value}${mult > 1 ? `×${mult}` : ''}=${written} (${sheet.green[nextIdx - 1]}−${written}=${gain})`
            : `Groen 1e: ${die.value}${mult > 1 ? `×${mult}` : ''}=${written}`,
        });
      }
    } else if (area === 'pink') {
      const nextIdx = getNextNullIndex(sheet.pink);
      if (nextIdx !== -1) {
        targets.push({
          area: 'pink',
          slotIndex: nextIdx,
          value: die.value,
          rawValue: die.value,
          scoreGain: die.value,
          label: `Roze #${nextIdx + 1}: ${die.value}`,
        });
      }
    }
  }

  return targets;
}

/** Valid Silver-area cells for the current head PendingSilverMark */
export function getSilverExtraTargets(state: CleverState): CleverTarget[] {
  if (state.phase !== 'silverExtras' || state.pendingSilverMarks.length === 0) return [];
  const sheet = state.players[state.activePlayerIndex].sheet;
  const mark = state.pendingSilverMarks[0];
  const col = mark.value - 1;
  const rows: SilverRowColor[] = mark.allowedColor ? [mark.allowedColor] : SILVER_ROW_ORDER;
  const out: CleverTarget[] = [];

  for (const rc of rows) {
    if (sheet.silver[rc][col]) continue;
    const countNow = sheet.silver[rc].filter(Boolean).length;
    const gain = (SILVER_ROW_SCORE[countNow + 1] ?? 0) - (SILVER_ROW_SCORE[countNow] ?? 0);
    out.push({
      area: 'silver',
      silverRow: rc,
      col,
      value: mark.value,
      rawValue: mark.value,
      scoreGain: gain,
      label: `Zilver extra (${CLEVER_COLOR_LABELS[rc]}) ${mark.value}`,
    });
  }
  return out;
}

/** Valid targets for the active free bonus item in bonusQueue */
export function getFreeBonusTargets(state: CleverState): CleverTarget[] {
  if (state.bonusQueue.length === 0) return [];
  const pIdx = getCurrentControlPlayerIndex(state);
  const sheet = state.players[pIdx].sheet;
  const eff = state.bonusQueue[0].effect;
  const out: CleverTarget[] = [];

  if (eff.kind === 'freeSilver' || eff.kind === 'chooseColor') {
    for (const rc of SILVER_ROW_ORDER) {
      for (let c = 0; c < 6; c++) {
        if (sheet.silver[rc][c]) continue;
        const countNow = sheet.silver[rc].filter(Boolean).length;
        out.push({
          area: 'silver',
          silverRow: rc,
          col: c,
          value: c + 1,
          scoreGain: (SILVER_ROW_SCORE[countNow + 1] ?? 0) - (SILVER_ROW_SCORE[countNow] ?? 0),
          label: `Gratis Zilver (${CLEVER_COLOR_LABELS[rc]}) ${c + 1}`,
        });
      }
    }
  }

  if (eff.kind === 'freeYellow' || eff.kind === 'chooseColor') {
    const before = computeAreaScores(sheet).yellow;
    const crossedNow = computeAreaScores(sheet).yellowCrossed;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cell = sheet.yellow[r][c];
        if (cell.value === null || cell.crossed) continue;
        out.push({
          area: 'yellow',
          row: r,
          col: c,
          value: cell.value,
          scoreGain: cell.circled ? (YELLOW_SCORE_TABLE[crossedNow + 1] ?? before) - before : 0,
          label: cell.circled ? `Gratis Geel ⊗ ${cell.value}` : `Gratis Geel ○ ${cell.value}`,
        });
      }
    }
  }

  if (eff.kind === 'freeBlue' || eff.kind === 'chooseColor') {
    const nextIdx = getNextNullIndex(sheet.blue);
    if (nextIdx !== -1) {
      const prev = nextIdx > 0 ? sheet.blue[nextIdx - 1]! : 12;
      // Bonus blue lets you write any valid value 2..prev (defaulting to best = prev)
      out.push({
        area: 'blue',
        slotIndex: nextIdx,
        value: prev,
        scoreGain: (BLUE_SCORE_TABLE[nextIdx + 1] ?? 0) - (BLUE_SCORE_TABLE[nextIdx] ?? 0),
        label: `Gratis Blauw ${prev}`,
      });
    }
  }

  if (eff.kind === 'freeGreen' || eff.kind === 'chooseColor') {
    const nextIdx = getNextNullIndex(sheet.green);
    if (nextIdx !== -1) {
      const mult = GREEN_MULTIPLIERS[nextIdx];
      const isSecond = nextIdx % 2 === 1;
      const raw = isSecond ? 1 : 6;
      const written = raw * mult;
      out.push({
        area: 'green',
        slotIndex: nextIdx,
        value: written,
        rawValue: raw,
        scoreGain: isSecond ? sheet.green[nextIdx - 1]! - written : 0,
        label: `Gratis Groen ${raw}${mult > 1 ? `×${mult}` : ''}=${written}`,
      });
    }
  }

  if (eff.kind === 'freePink' || eff.kind === 'chooseColor') {
    const nextIdx = getNextNullIndex(sheet.pink);
    if (nextIdx !== -1) {
      out.push({
        area: 'pink',
        slotIndex: nextIdx,
        value: 6,
        rawValue: 6,
        scoreGain: 6,
        label: `Gratis Roze 6`,
      });
    }
  }

  return out;
}

// ---------- Move Eligibility & Passive Opponent-Dice Fallback ----------

export function getPassiveOfferPool(state: CleverState): {
  dice: DieState[];
  trayDice: DieState[];
  opponentDice: DieState[];
  usingOpponentFallback: boolean;
} {
  const pIdx =
    state.mode === 'solo' ? state.activePlayerIndex : (state.passivePlayerIndex ?? state.activePlayerIndex);
  const sheet = state.players[pIdx].sheet;
  const trayDice = getTrayDice(state);
  const opponentDice = state.dice.filter((d) => d.location === 'used');
  const trayHasMove = trayDice.some((d) => getValidTargetsForDie(sheet, d, state.dice).length > 0);
  if (trayHasMove) {
    return { dice: trayDice, trayDice, opponentDice, usingOpponentFallback: false };
  }
  const fallbackDice = state.dice.filter((d) => d.location === 'tray' || d.location === 'used');
  return { dice: fallbackDice, trayDice, opponentDice, usingOpponentFallback: true };
}

export function hasAnyValidActiveMove(state: CleverState): boolean {
  const sheet = state.players[state.activePlayerIndex].sheet;
  return getActiveDice(state).some((d) => getValidTargetsForDie(sheet, d, state.dice).length > 0);
}

export function hasAnyValidPassiveMove(state: CleverState): boolean {
  const pIdx =
    state.mode === 'solo' ? state.activePlayerIndex : (state.passivePlayerIndex ?? state.activePlayerIndex);
  const sheet = state.players[pIdx].sheet;
  const { dice } = getPassiveOfferPool(state);
  return dice.some((d) => getValidTargetsForDie(sheet, d, state.dice).length > 0);
}

export function canRollNext(state: CleverState): boolean {
  if (state.phase !== 'readyToRoll') return false;
  if (state.rollsLeft <= 0) return false;
  const fromCup = state.rollsUsedThisTurn === 0 && getActiveDice(state).length === 0;
  return fromCup || state.dice.some((d) => d.location === 'active' || d.location === 'cup');
}

export function canPassCurrentPhase(state: CleverState): boolean {
  if (state.phase === 'selectDie') return !hasAnyValidActiveMove(state);
  if (state.phase === 'passiveOffer') return !hasAnyValidPassiveMove(state);
  if (state.phase === 'readyToRoll') return !canRollNext(state);
  return false;
}

/** Single source of truth for which player currently has control (sheet, hints, AI, bonuses, extra dice). */
export function getCurrentControlPlayerIndex(state: CleverState): number {
  if ((state.phase === 'extraDie' || state.phase === 'freeBonus') && state.extraDiePlayerIndex != null) {
    return state.extraDiePlayerIndex;
  }
  if (
    (state.phase === 'passiveOffer' || state.phase === 'postPassive' || state.phase === 'freeBonus') &&
    state.passivePlayerIndex !== null
  ) {
    return state.passivePlayerIndex;
  }
  return state.activePlayerIndex;
}

export function getExtraDiePlayerIndex(state: CleverState): number {
  return getCurrentControlPlayerIndex(state);
}

export function getExtraUsedDiceIdsForPlayer(state: CleverState, playerId: string): number[] {
  if (state.extraUsedDiceByPlayer) {
    return state.extraUsedDiceByPlayer[playerId] ?? [];
  }
  return state.extraUsedDiceIdsThisRound;
}

export function getRemainingExtraDice(state: CleverState, playerIndex?: number): DieState[] {
  const pIdx = playerIndex ?? getExtraDiePlayerIndex(state);
  const player = state.players[pIdx];
  const used = player ? getExtraUsedDiceIdsForPlayer(state, player.id) : state.extraUsedDiceIdsThisRound;
  return state.dice.filter((d) => !used.includes(d.id));
}

export function canPlayerUseExtraDie(state: CleverState, playerIndex: number): boolean {
  const player = state.players[playerIndex];
  if (!player) return false;
  if (getAvailableActions(player.sheet.actions.extraDie) <= 0) return false;
  const remaining = getRemainingExtraDice(state, playerIndex);
  return remaining.some((d) => getValidTargetsForDie(player.sheet, d, state.dice).length > 0);
}

export function hasPendingExtraDieDecision(state: CleverState, playerIndex: number): boolean {
  const player = state.players[playerIndex];
  if (!player) return false;
  if (state.extraDeclinedPlayerIds?.includes(player.id)) return false;
  return canPlayerUseExtraDie(state, playerIndex);
}

export function getPendingExtraPlayerIndices(state: CleverState): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.players.length; i++) {
    const idx = (state.activePlayerIndex + i) % state.players.length;
    if (hasPendingExtraDieDecision(state, idx)) out.push(idx);
  }
  return out;
}

/** Extra dice may only be used AFTER the rolling phase ends (postActive, passiveOffer, postPassive, or after 3 rolls) */
export function canUseExtraDieNow(state: CleverState): boolean {
  const isPostPhase = state.phase === 'postActive' || state.phase === 'postPassive';
  const isPassive = state.phase === 'passiveOffer';
  const activeFinishedThreeRolls =
    (state.phase === 'readyToRoll' || state.phase === 'selectDie') &&
    (state.rollsUsedThisTurn >= 3 || state.rollsLeft === 0);

  if (!isPostPhase && !isPassive && !activeFinishedThreeRolls) return false;
  const pIdx = getExtraDiePlayerIndex(state);
  return canPlayerUseExtraDie(state, pIdx);
}

export function hasAnyValidExtraDieMove(state: CleverState): boolean {
  const pIdx = getExtraDiePlayerIndex(state);
  return canPlayerUseExtraDie(state, pIdx);
}

// ---------- Rolling ----------

export function rollDice(state: CleverState, isRerollAction = false): CleverState {
  if (!isRerollAction && state.phase !== 'readyToRoll') return state;
  if (!isRerollAction && state.rollsLeft <= 0) return state;

  const next = cloneState(state);
  const player = next.players[next.activePlayerIndex];

  if (isRerollAction) {
    if (getAvailableActions(player.sheet.actions.reroll) <= 0) return state;
    player.sheet.actions.reroll.used += 1;
  }

  const fromCup = next.rollsUsedThisTurn === 0 && getActiveDice(next).length === 0;
  let rng = next.rngState;
  next.dice = next.dice.map((d) => {
    if (fromCup || d.location === 'active' || d.location === 'cup') {
      const r = rollDieValue(rng);
      rng = r.nextState;
      return { ...d, value: r.value, location: 'active' };
    }
    return d;
  });
  next.rngState = rng;

  if (!isRerollAction) {
    next.rollsLeft = Math.max(0, next.rollsLeft - 1);
    next.rollsUsedThisTurn += 1;
  }
  next.phase = 'selectDie';
  next.lastMessage = isRerollAction
    ? 'Opnieuw gegooid! Alle actieve dobbelstenen zijn opnieuw geworpen.'
    : `Worp ${next.rollsUsedThisTurn}/3 — klik direct een oplichtend vakje op het scoreblad.`;
  return next;
}

// ---------- Action Bar Unlock & Special Actions ----------

function unlockAction(state: CleverState, player: CleverPlayer, action: SpecialActionType) {
  const track = player.sheet.actions[action];
  if (track.unlocked >= ACTION_BAR_MAX) return;
  track.unlocked += 1;
  // Official PDF p.1: completing the 7th circle on Reroll gives +1 Fox; Return/Extra give +1 Free Pink!
  if (track.unlocked === ACTION_BAR_MAX) {
    if (action === 'reroll') {
      player.sheet.foxes += 1;
      state.latestEvent = {
        id: Date.now() + Math.floor(Math.random() * 10000),
        label: '🦉 Uil!',
        detail: 'Laatste Opnieuw gooien-vakje vrijgespeeld!',
        timestamp: Date.now(),
      };
    } else {
      state.bonusQueue.push({
        id: `action-end-${action}`,
        source: action === 'returnDie' ? 'Terughalen spoor' : 'Extra steen spoor',
        effect: { kind: 'freePink', label: 'Volle actiebalk: Gratis Roze (?)' },
      });
    }
  }
}

export function startReturnDiePhase(state: CleverState): CleverState {
  const player = state.players[state.activePlayerIndex];
  if (getAvailableActions(player.sheet.actions.returnDie) <= 0) return state;
  if (getTrayDice(state).length === 0) return state;
  if (state.phase !== 'selectDie' && state.phase !== 'readyToRoll') return state;
  const next = cloneState(state);
  next.returnFromPhase = state.phase === 'readyToRoll' ? 'readyToRoll' : 'selectDie';
  next.phase = 'returnDie';
  next.lastMessage = 'Terughalen: klik een dobbelsteen op het zilveren dienblad.';
  return next;
}

export function returnDieFromTray(state: CleverState, dieId: number): CleverState {
  if (state.phase !== 'returnDie') return state;
  const next = cloneState(state);
  const player = next.players[next.activePlayerIndex];
  const die = next.dice.find((d) => d.id === dieId && d.location === 'tray');
  if (!die || getAvailableActions(player.sheet.actions.returnDie) <= 0) return state;
  player.sheet.actions.returnDie.used += 1;
  die.location = 'active';
  next.phase = next.returnFromPhase;
  next.lastMessage = `${CLEVER_COLOR_LABELS[die.color]} ${die.value} teruggehaald van het dienblad!`;
  return next;
}

export function cancelReturnDie(state: CleverState): CleverState {
  if (state.phase !== 'returnDie') return state;
  const next = cloneState(state);
  next.phase = next.returnFromPhase;
  return next;
}

export function startExtraDiePhase(state: CleverState): CleverState {
  if (!canUseExtraDieNow(state)) return state;
  const pIdx = getExtraDiePlayerIndex(state);
  const next = cloneState(state);
  next.returnFromPhase = state.phase as CleverState['returnFromPhase'];
  next.extraDiePlayerIndex = pIdx;
  next.phase = 'extraDie';
  next.lastMessage = 'Extra steen (+1): kies een dobbelsteen, bevestig als extra steen en vul direct in!';
  return next;
}

export function cancelExtraDiePhase(state: CleverState): CleverState {
  if (state.phase !== 'extraDie') return state;
  const next = cloneState(state);
  next.phase = next.returnFromPhase;
  next.extraDiePlayerIndex = null;
  next.lastMessage = 'Extra steen geannuleerd.';
  return next;
}

// ---------- Bonus Reward Triggering ----------

function grantReward(
  state: CleverState,
  player: CleverPlayer,
  bonusId: string,
  source: string,
  reward: BonusReward,
): void {
  if (player.sheet.triggeredBonusIds.includes(bonusId)) return;
  player.sheet.triggeredBonusIds.push(bonusId);

  if (reward.kind === 'action') {
    unlockAction(state, player, reward.action);
    state.latestEvent = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      label:
        reward.action === 'reroll'
          ? '+1 Opnieuw gooien'
          : reward.action === 'returnDie'
            ? '+1 Terughalen'
            : '+1 Extra steen',
      detail: reward.label,
      timestamp: Date.now(),
    };
  } else if (reward.kind === 'fox') {
    player.sheet.foxes += 1;
    state.latestEvent = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      label: '🦉 Uil!',
      detail: reward.label,
      timestamp: Date.now(),
    };
  } else {
    state.bonusQueue.push({ id: bonusId, source, effect: reward });
    state.latestEvent = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      label: 'BONUS!',
      detail: reward.label,
      timestamp: Date.now(),
    };
  }
}

function checkSilverColumnBonus(state: CleverState, player: CleverPlayer, col: number) {
  if (SILVER_ROW_ORDER.every((rc) => player.sheet.silver[rc][col])) {
    grantReward(state, player, `silver-col-${col}`, `Zilver kol ${col + 1}`, SILVER_COL_BONUSES[col]);
  }
}

/** PDF p.5: Yellow bonuses trigger when ALL playable cells in a row/col are CIRCLED or CROSSED! */
function checkYellowBonuses(state: CleverState, player: CleverPlayer, row: number, col: number) {
  const rowPlayable = player.sheet.yellow[row].filter((c) => c.value !== null);
  if (rowPlayable.length > 0 && rowPlayable.every((c) => c.circled || c.crossed)) {
    grantReward(state, player, `yellow-row-${row}`, `Geel rij ${row + 1}`, YELLOW_ROW_BONUSES[row]);
  }
  const colPlayable = player.sheet.yellow.map((r) => r[col]).filter((c) => c.value !== null);
  if (colPlayable.length > 0 && colPlayable.every((c) => c.circled || c.crossed)) {
    grantReward(state, player, `yellow-col-${col}`, `Geel kol ${col + 1}`, YELLOW_COL_BONUSES[col]);
  }
}

function applyTargetEffect(
  state: CleverState,
  player: CleverPlayer,
  target: CleverTarget,
): void {
  const sheet = player.sheet;

  if (target.area === 'silver' && target.silverRow && target.col !== undefined) {
    sheet.silver[target.silverRow][target.col] = true;
    checkSilverColumnBonus(state, player, target.col);
  } else if (target.area === 'yellow' && target.row !== undefined && target.col !== undefined) {
    const cell = sheet.yellow[target.row][target.col];
    if (cell.value === null) return;
    if (!cell.circled && !cell.crossed) {
      cell.circled = true;
      checkYellowBonuses(state, player, target.row, target.col);
    } else if (!cell.crossed) {
      cell.crossed = true;
      checkYellowBonuses(state, player, target.row, target.col);
    }
  } else if (target.area === 'blue' && target.slotIndex !== undefined) {
    sheet.blue[target.slotIndex] = target.value;
    const bonus = BLUE_SLOT_BONUSES[target.slotIndex];
    if (bonus) {
      grantReward(state, player, `blue-${target.slotIndex}`, `Blauw ${target.slotIndex + 1}`, bonus);
    }
  } else if (target.area === 'green' && target.slotIndex !== undefined) {
    sheet.green[target.slotIndex] = target.value;
    const bonus = GREEN_SLOT_BONUSES[target.slotIndex];
    if (bonus) {
      grantReward(state, player, `green-${target.slotIndex}`, `Groen ${target.slotIndex + 1}`, bonus);
    }
  } else if (target.area === 'pink' && target.slotIndex !== undefined) {
    sheet.pink[target.slotIndex] = target.value;
    const minReq = PINK_MIN_VALUES[target.slotIndex];
    const bonus = PINK_SLOT_BONUSES[target.slotIndex];
    const checkVal = target.rawValue ?? target.value;
    if (bonus && (minReq === null || checkVal >= minReq)) {
      grantReward(state, player, `pink-${target.slotIndex}`, `Roze ${target.slotIndex + 1}`, bonus);
    }
  }
}

// ---------- Committing Moves ----------

export function commitDieMove(state: CleverState, dieId: number, target: CleverTarget): CleverState {
  const next = cloneState(state);

  if (state.phase === 'passiveOffer') {
    const pIdx =
      next.mode === 'solo' ? next.activePlayerIndex : (next.passivePlayerIndex ?? next.activePlayerIndex);
    const player = next.players[pIdx];
    const pool = getPassiveOfferPool(next);
    const die = pool.dice.find((d) => d.id === dieId);
    if (!die) return state;

    const fromOpponent = die.location === 'used';
    applyTargetEffect(next, player, target);
    next.lastMessage = fromOpponent
      ? `${player.name} gebruikte steen van tegenstander: ${CLEVER_COLOR_LABELS[die.color]} ${die.value}.`
      : `${player.name} nam ${CLEVER_COLOR_LABELS[die.color]} ${die.value} van het zilveren dienblad.`;
    if (next.mode === 'solo') {
      die.location = 'used';
      next.soloPassiveDoneThisRound = true;
    }
    if (next.bonusQueue.length > 0 && flushEmptyBonuses(next)) {
      next.returnFromPhase = 'postPassive';
      next.extraDiePlayerIndex = pIdx;
      next.phase = 'freeBonus';
      return next;
    }
    return enterPostPassiveOrAdvance(next);
  }

  if (state.phase === 'extraDie') {
    const pIdx = next.extraDiePlayerIndex ?? next.passivePlayerIndex ?? next.activePlayerIndex;
    const player = next.players[pIdx];
    const usedByPlayer = getExtraUsedDiceIdsForPlayer(next, player.id);
    const die = next.dice.find((d) => d.id === dieId && !usedByPlayer.includes(d.id));
    if (!die || getAvailableActions(player.sheet.actions.extraDie) <= 0) return state;

    player.sheet.actions.extraDie.used += 1;
    const updatedUsed = [...usedByPlayer, die.id];
    next.extraUsedDiceByPlayer = {
      ...(next.extraUsedDiceByPlayer ?? {}),
      [player.id]: updatedUsed,
    };
    next.extraUsedDiceIdsThisRound = updatedUsed;
    applyTargetEffect(next, player, target);
    next.lastMessage = `Extra steen (${CLEVER_COLOR_LABELS[die.color]} ${die.value}): ${target.label}!`;
    const resumePhase = next.returnFromPhase;
    if (next.bonusQueue.length > 0 && flushEmptyBonuses(next)) {
      next.extraDiePlayerIndex = pIdx;
      next.phase = 'freeBonus';
      return next;
    }
    next.extraDiePlayerIndex = null;
    if (resumePhase === 'passiveOffer') {
      next.phase = 'passiveOffer';
      return next;
    }
    if (resumePhase === 'postPassive') {
      next.passivePlayerIndex = pIdx;
      return enterPostPassiveOrAdvance(next);
    }
    if (resumePhase === 'postActive') {
      if (canUseExtraDieNow({ ...next, phase: 'postActive' })) {
        next.phase = 'postActive';
        next.lastMessage = 'Extra steen ingezet! Je kunt nog een extra steen inzetten of doorgaan.';
        return next;
      }
      return finishActiveTurn(next, true);
    }
    return resolveAfterActiveStep(next);
  }

  if (state.phase !== 'selectDie') return state;
  const player = next.players[next.activePlayerIndex];
  const die = next.dice.find((d) => d.id === dieId && d.location === 'active');
  if (!die) return state;

  // All strictly lower active dice move RIGHT NOW to the Silver Platter
  const newlyTrays = next.dice.filter(
    (d) => d.location === 'active' && d.id !== die.id && d.value < die.value,
  );
  die.location = 'used';
  next.usedDiceIdsThisTurn.push(die.id);
  newlyTrays.forEach((d) => {
    d.location = 'tray';
  });

  applyTargetEffect(next, player, target);

  // OFFICIAL SILVER DIE RULE (PDF p.4):
  // If you chose Silver (or White as Silver), you may ALSO mark every die that was JUST moved onto the Silver Platter!
  if (target.area === 'silver' && newlyTrays.length > 0) {
    const marks: PendingSilverMark[] = newlyTrays.map((d) => {
      // If White or Silver lands on platter by this Silver pick, ANY color row is allowed!
      const allowedColor: SilverRowColor | null =
        d.color === 'white' || d.color === 'silver' ? null : d.color;
      return {
        value: d.value,
        allowedColor,
        label: `${CLEVER_COLOR_LABELS[d.color]} ${d.value}`,
      };
    });
    next.pendingSilverMarks = marks;
  }

  next.lastMessage = `${CLEVER_COLOR_LABELS[die.color]} ${die.value} → ${target.label}${
    newlyTrays.length > 0 ? ` (${newlyTrays.length} naar zilveren dienblad)` : ''
  }`;

  return resolveAfterActiveStep(next);
}

export function applySilverExtraMove(state: CleverState, target: CleverTarget): CleverState {
  if (state.phase !== 'silverExtras' || state.pendingSilverMarks.length === 0) return state;
  const next = cloneState(state);
  const player = next.players[next.activePlayerIndex];
  const head = next.pendingSilverMarks.shift()!;

  applyTargetEffect(next, player, target);
  next.lastMessage = `Zilver extra (${head.label}) afgestreept in ${CLEVER_COLOR_LABELS[target.silverRow!]}!`;
  return resolveAfterActiveStep(next);
}

export function skipSilverExtra(state: CleverState): CleverState {
  if (state.phase !== 'silverExtras' || state.pendingSilverMarks.length === 0) return state;
  const next = cloneState(state);
  next.pendingSilverMarks.shift();
  return resolveAfterActiveStep(next);
}

export function applyFreeBonusMove(state: CleverState, target: CleverTarget): CleverState {
  if (state.phase !== 'freeBonus' || state.bonusQueue.length === 0) return state;
  const next = cloneState(state);
  const pIdx = getCurrentControlPlayerIndex(next);
  const player = next.players[pIdx];
  const head = next.bonusQueue.shift()!;

  applyTargetEffect(next, player, target);
  next.lastMessage = `Bonus (${head.source}) → ${target.label}`;
  if (next.bonusQueue.length > 0 && flushEmptyBonuses(next)) {
    next.phase = 'freeBonus';
    return next;
  }
  if (next.extraDiePlayerIndex != null && (next.returnFromPhase === 'passiveOffer' || next.returnFromPhase === 'postPassive')) {
    const resume = next.returnFromPhase;
    next.passivePlayerIndex = pIdx;
    next.extraDiePlayerIndex = null;
    if (resume === 'postPassive') return enterPostPassiveOrAdvance(next);
    next.phase = 'passiveOffer';
    return next;
  }
  if (next.returnFromPhase === 'postActive') {
    next.extraDiePlayerIndex = null;
    if (canUseExtraDieNow({ ...next, phase: 'postActive' })) {
      next.phase = 'postActive';
      return next;
    }
    return finishActiveTurn(next, true);
  }
  next.extraDiePlayerIndex = null;
  if (next.passivePlayerIndex !== null) {
    return enterPostPassiveOrAdvance(next);
  }
  return resolveAfterActiveStep(next);
}

export function skipFreeBonus(state: CleverState): CleverState {
  if (state.phase !== 'freeBonus' || state.bonusQueue.length === 0) return state;
  const next = cloneState(state);
  const pIdx = getCurrentControlPlayerIndex(next);
  next.bonusQueue.shift();
  if (next.bonusQueue.length > 0 && flushEmptyBonuses(next)) {
    next.phase = 'freeBonus';
    return next;
  }
  if (next.extraDiePlayerIndex != null && (next.returnFromPhase === 'passiveOffer' || next.returnFromPhase === 'postPassive')) {
    const resume = next.returnFromPhase;
    next.passivePlayerIndex = pIdx;
    next.extraDiePlayerIndex = null;
    if (resume === 'postPassive') return enterPostPassiveOrAdvance(next);
    next.phase = 'passiveOffer';
    return next;
  }
  if (next.returnFromPhase === 'postActive') {
    next.extraDiePlayerIndex = null;
    if (canUseExtraDieNow({ ...next, phase: 'postActive' })) {
      next.phase = 'postActive';
      return next;
    }
    return finishActiveTurn(next, true);
  }
  next.extraDiePlayerIndex = null;
  if (next.passivePlayerIndex !== null) {
    return enterPostPassiveOrAdvance(next);
  }
  return resolveAfterActiveStep(next);
}

function flushEmptySilverExtras(state: CleverState): boolean {
  while (state.pendingSilverMarks.length > 0) {
    const temp: CleverState = { ...state, phase: 'silverExtras' };
    if (getSilverExtraTargets(temp).length > 0) return true;
    state.pendingSilverMarks.shift();
  }
  return false;
}

function flushEmptyBonuses(state: CleverState): boolean {
  while (state.bonusQueue.length > 0) {
    if (getFreeBonusTargets(state).length > 0) return true;
    state.bonusQueue.shift();
  }
  return false;
}

function resolveAfterActiveStep(state: CleverState): CleverState {
  // 1. First resolve extra Silver-area marks from dice just dropped to the platter!
  if (state.pendingSilverMarks.length > 0 && flushEmptySilverExtras(state)) {
    state.phase = 'silverExtras';
    const nextMark = state.pendingSilverMarks[0];
    state.lastMessage = `Zilver extra: streep ${nextMark.label} af in het zilveren gebied!`;
    return state;
  }

  // 2. Next resolve any unlocked free bonus '?' rewards!
  if (state.bonusQueue.length > 0 && flushEmptyBonuses(state)) {
    state.phase = 'freeBonus';
    state.lastMessage = state.bonusQueue[0].effect.label;
    return state;
  }

  // 3. Round bonus resolved before first roll
  if (state.rollsUsedThisTurn === 0) {
    state.phase = 'readyToRoll';
    return state;
  }

  // 4. Continue active turn if dice & rolls remain
  const active = getActiveDice(state);
  if (active.length > 0 && state.rollsLeft > 0) {
    state.phase = 'readyToRoll';
    return state;
  }

  return finishActiveTurn(state, false);
}

export function stopTurnEarly(state: CleverState): CleverState {
  if (!canPassCurrentPhase(state)) return state;
  if (state.phase !== 'readyToRoll' && state.phase !== 'selectDie') return state;
  const next = cloneState(state);
  next.dice.forEach((d) => {
    if (d.location === 'active') d.location = 'tray';
  });
  return finishActiveTurn(next, false);
}

export function continueAfterActive(state: CleverState, declineExtraForTurn = false): CleverState {
  if (state.phase !== 'postActive') return state;
  const next = cloneState(state);
  if (declineExtraForTurn) {
    const activeId = next.players[next.activePlayerIndex].id;
    const declined = next.extraDeclinedPlayerIds ?? [];
    if (!declined.includes(activeId)) {
      next.extraDeclinedPlayerIds = [...declined, activeId];
    }
  }
  return finishActiveTurn(next, true);
}

export function continueAfterPassive(state: CleverState): CleverState {
  if (state.phase !== 'postPassive') return state;
  const next = cloneState(state);
  const pIdx =
    next.mode === 'solo' ? next.activePlayerIndex : (next.passivePlayerIndex ?? next.activePlayerIndex);
  const playerId = next.players[pIdx].id;
  const declined = next.extraDeclinedPlayerIds ?? [];
  if (!declined.includes(playerId)) {
    next.extraDeclinedPlayerIds = [...declined, playerId];
  }
  next.extraDiePlayerIndex = null;
  if (next.postTurnExtraPhase) {
    return enterExtraDieCheckOrAdvanceTurn(next);
  }
  return advanceAfterPassive(next);
}

function enterPostPassiveOrAdvance(state: CleverState): CleverState {
  const pIdx =
    state.mode === 'solo' ? state.activePlayerIndex : (state.passivePlayerIndex ?? state.activePlayerIndex);
  const player = state.players[pIdx];
  const extraAvail = getAvailableActions(player.sheet.actions.extraDie);
  const alreadyDeclined = Boolean(state.extraDeclinedPlayerIds?.includes(player.id));
  const hasPlayableExtra = !alreadyDeclined && canPlayerUseExtraDie(state, pIdx);
  const isFinalRound = state.round >= state.maxRounds;

  // Pause in postPassive whenever the player still has a usable extra die (and hasn't declined)
  // OR when a human finishes their final-round passive pick.
  if (hasPlayableExtra || (!player.isAi && isFinalRound && !state.postTurnExtraPhase)) {
    state.phase = 'postPassive';
    state.passivePlayerIndex = state.mode === 'solo' ? null : pIdx;
    state.extraDiePlayerIndex = null;
    state.extraUsedDiceIdsThisRound = [...getExtraUsedDiceIdsForPlayer(state, player.id)];
    state.lastMessage = hasPlayableExtra
      ? state.postTurnExtraPhase
        ? `Extra steen fase: ${player.name} heeft nog ${extraAvail} extra steen (+1) over — zet in of geef aan deze beurt niet meer te willen.`
        : `${player.name}: zet nog een extra steen (+1) in (${extraAvail} over) of ga door.`
      : 'Laatste ronde voltooid — controleer extra stenen of bekijk de eindscore!';
    return state;
  }
  if (state.postTurnExtraPhase) {
    return enterExtraDieCheckOrAdvanceTurn(state);
  }
  return advanceAfterPassive(state);
}

function finishActiveTurn(state: CleverState, skipPostActivePrompt = false): CleverState {
  // All remaining active dice go onto the Silver Platter
  state.dice.forEach((d) => {
    if (d.location === 'active') d.location = 'tray';
  });

  // Always give the active player a manual decision to use 1 or more extra dice before ending their turn
  const activePlayer = state.players[state.activePlayerIndex];
  const alreadyDeclined = Boolean(state.extraDeclinedPlayerIds?.includes(activePlayer.id));
  if (
    !skipPostActivePrompt &&
    !alreadyDeclined &&
    canUseExtraDieNow({ ...state, phase: 'postActive' })
  ) {
    const extraAvail = getAvailableActions(activePlayer.sheet.actions.extraDie);
    const rollNote =
      state.rollsUsedThisTurn >= 3 || state.rollsLeft === 0
        ? `${activePlayer.name} heeft 3× gegooid`
        : `${activePlayer.name} is klaar met gooien`;
    state.phase = 'postActive';
    state.lastMessage = `${rollNote} — zet een extra steen (+1) in (${extraAvail} over) of beëindig je beurt handmatig.`;
    return state;
  }

  if (state.mode === 'solo') {
    if (state.soloPassiveDoneThisRound) return advanceTurn(state);
    // Official Solo Passive Roll (PDF p.8): roll all 6 dice, put the 3 LOWEST on the Silver Platter!
    let rng = state.rngState;
    const rolled: DieState[] = CLEVER_DIE_ORDER.map((color, id) => {
      const r = rollDieValue(rng);
      rng = r.nextState;
      return { id, color, value: r.value, location: 'active' };
    });
    state.rngState = rng;
    const sorted = [...rolled].sort((a, b) => a.value - b.value || a.id - b.id);
    const lowestIds = new Set(sorted.slice(0, 3).map((d) => d.id));
    state.dice = rolled.map((d) => ({
      ...d,
      location: lowestIds.has(d.id) ? 'tray' : 'used',
    }));
    state.extraUsedDiceIdsThisRound = [];
    state.extraUsedDiceByPlayer = {};
    state.extraDeclinedPlayerIds = [];
    state.postTurnExtraPhase = false;
    state.phase = 'passiveOffer';
    const hasTrayMove = state.dice
      .filter((d) => d.location === 'tray')
      .some((d) => getValidTargetsForDie(state.players[0].sheet, d, state.dice).length > 0);
    state.lastMessage = hasTrayMove
      ? 'Passieve worp: de 3 laagste stenen liggen op het zilveren dienblad. Kies er 1!'
      : 'Geen bruikbare steen op het dienblad! Je mag 1 van de overige gegooide stenen gebruiken.';
    return state;
  }

  if (state.players.length > 1 && state.dice.some((d) => d.location === 'tray' || d.location === 'used')) {
    const nextPassive = (state.activePlayerIndex + 1) % state.players.length;
    if (nextPassive === state.activePlayerIndex) return enterExtraDieCheckOrAdvanceTurn(state);
    state.passivePlayerIndex = nextPassive;
    state.extraUsedDiceIdsThisRound = [
      ...getExtraUsedDiceIdsForPlayer(state, state.players[nextPassive].id),
    ];
    state.phase = 'passiveOffer';
    const pool = getPassiveOfferPool(state);
    const passiveName = state.players[nextPassive].name;
    state.lastMessage = pool.usingOpponentFallback
      ? `Tegenstander-fase: ${passiveName} — geen steen op dienblad bruikbaar, kies 1 steen van de tegenstander!`
      : `Tegenstander-fase: ${passiveName} kiest 1 steen van het dienblad.`;
    return state;
  }

  return enterExtraDieCheckOrAdvanceTurn(state);
}

export function skipPassive(state: CleverState): CleverState {
  if (state.phase !== 'passiveOffer') return state;
  if (hasAnyValidPassiveMove(state)) return state;
  const next = cloneState(state);
  if (next.mode === 'solo') next.soloPassiveDoneThisRound = true;
  return enterPostPassiveOrAdvance(next);
}

function advanceAfterPassive(state: CleverState): CleverState {
  if (state.mode === 'solo') return enterExtraDieCheckOrAdvanceTurn(state);
  const nextP = ((state.passivePlayerIndex ?? state.activePlayerIndex) + 1) % state.players.length;
  if (nextP === state.activePlayerIndex) return enterExtraDieCheckOrAdvanceTurn(state);
  state.passivePlayerIndex = nextP;
  state.extraUsedDiceIdsThisRound = [
    ...getExtraUsedDiceIdsForPlayer(state, state.players[nextP].id),
  ];
  state.phase = 'passiveOffer';
  state.lastMessage = `Tegenstander-fase: ${state.players[nextP].name} kiest 1 steen van het dienblad.`;
  return state;
}

/**
 * Mandatory end-of-turn gate: do NOT advance to the next turn/round/gameOver until EVERY player
 * has either used their playable extra dice OR explicitly declined using extra dice this turn.
 */
function enterExtraDieCheckOrAdvanceTurn(state: CleverState): CleverState {
  const pending = getPendingExtraPlayerIndices(state);
  if (pending.length > 0) {
    const pIdx = pending[0];
    const player = state.players[pIdx];
    const extraAvail = getAvailableActions(player.sheet.actions.extraDie);
    state.postTurnExtraPhase = true;
    state.passivePlayerIndex = state.mode === 'solo' ? null : pIdx;
    state.extraDiePlayerIndex = null;
    state.extraUsedDiceIdsThisRound = [...getExtraUsedDiceIdsForPlayer(state, player.id)];
    state.phase = 'postPassive';
    state.lastMessage = `Extra steen fase: ${player.name} heeft nog ${extraAvail} extra steen (+1) over — zet in of geef aan deze beurt niet meer te willen.`;
    return state;
  }
  return advanceTurn(state);
}

function advanceTurn(state: CleverState): CleverState {
  state.passivePlayerIndex = null;
  state.extraDiePlayerIndex = null;
  state.postTurnExtraPhase = false;
  state.bonusQueue = [];
  state.pendingSilverMarks = [];
  state.usedDiceIdsThisTurn = [];
  state.extraUsedDiceIdsThisRound = [];
  state.extraUsedDiceByPlayer = {};
  state.extraDeclinedPlayerIds = [];
  state.rollsLeft = 3;
  state.rollsUsedThisTurn = 0;
  state.dice = createInitialDice();
  state.soloPassiveDoneThisRound = false;

  const nextIdx = (state.activePlayerIndex + 1) % state.players.length;
  if (nextIdx === 0) {
    if (state.round >= state.maxRounds) {
      return finishGame(state);
    }
    state.round += 1;
  }
  state.activePlayerIndex = nextIdx;
  state.phase = 'readyToRoll';
  state.lastMessage = `Ronde ${state.round}/${state.maxRounds} — ${state.players[nextIdx].name} is aan de beurt.`;
  return applyRoundBonus(state);
}

export function finishGame(state: CleverState): CleverState {
  const next = cloneState(state);
  next.phase = 'gameOver';
  let best = -9999;
  let winners: string[] = [];
  next.players.forEach((p) => {
    const score = computeAreaScores(p.sheet).total;
    if (score > best) {
      best = score;
      winners = [p.id];
    } else if (score === best) {
      winners.push(p.id);
    }
  });
  next.winnerIds = winners;
  const names = next.players
    .filter((p) => winners.includes(p.id))
    .map((p) => p.name)
    .join(' & ');
  next.lastMessage = `Spel voorbij! Winnaar: ${names} (${best} pt).`;
  return next;
}

// ---------- AI Decision Helper ----------

/**
 * Returns true if the AI should spend a reroll token in order to preserve enough dice
 * to complete all 3 active rolls (or avoid getting stuck with only 5s/6s on roll 1/2).
 */
export function shouldAiReroll(state: CleverState): boolean {
  if (state.phase !== 'selectDie') return false;
  if (state.rollsUsedThisTurn >= 3) return false;
  const player = state.players[state.activePlayerIndex];
  if (!player || getAvailableActions(player.sheet.actions.reroll) <= 0) return false;

  const active = getActiveDice(state);
  if (active.length <= 1) return false;
  const neededAfterThisPick = 3 - state.rollsUsedThisTurn; // 2 after roll 1, 1 after roll 2

  const mv = pickBestMoveForAi(state);
  if (!mv) return true;
  const chosenDie = active.find((d) => d.id === mv.dieId);
  if (!chosenDie) return true;

  const lowerCount = active.filter((d) => d.id !== chosenDie.id && d.value < chosenDie.value).length;
  const remaining = active.length - 1 - lowerCount;

  // Reroll if the best available pick would kill our chances of reaching 3 rolls!
  if (remaining < neededAfterThisPick) return true;
  // On roll 1, avoid being forced to take a 6 (unless it's a big silver chain or yellow cross)
  if (state.rollsUsedThisTurn === 1 && chosenDie.value === 6 && mv.target.area !== 'silver' && mv.target.scoreGain < 10) {
    return true;
  }
  return false;
}

export function pickBestMoveForAi(state: CleverState): { dieId: number; target: CleverTarget } | null {
  const pIdx = getCurrentControlPlayerIndex(state);
  const sheet = state.players[pIdx].sheet;
  const pool =
    state.phase === 'passiveOffer'
      ? getPassiveOfferPool(state).dice
      : state.phase === 'extraDie'
        ? getRemainingExtraDice(state, pIdx)
        : getActiveDice(state);

  const rollsRemainingAfterPick =
    state.phase === 'selectDie' ? Math.max(0, 3 - state.rollsUsedThisTurn) : 0;

  let bestScore = -9999;
  let best: { dieId: number; target: CleverTarget } | null = null;
  for (const die of pool) {
    const ts = getValidTargetsForDie(sheet, die, state.dice);
    for (const t of ts) {
      const lowerCount =
        state.phase === 'selectDie'
          ? pool.filter((d) => d.id !== die.id && d.value < die.value).length
          : 0;
      const remainingActive =
        state.phase === 'selectDie' ? pool.length - 1 - lowerCount : 0;

      // Strongly encourage keeping enough dice to complete ALL 3 rolls per turn!
      let rollPreservationScore = 0;
      if (state.phase === 'selectDie' && rollsRemainingAfterPick > 0) {
        if (remainingActive < rollsRemainingAfterPick) {
          // Huge penalty for cutting our turn short before 3 rolls
          rollPreservationScore -= (rollsRemainingAfterPick - remainingActive) * 18;
        } else {
          rollPreservationScore += 6;
        }
        // On roll 1/2, actively prefer low dice over high 5/6s that dump the pool to the tray
        if (state.rollsUsedThisTurn === 1) {
          rollPreservationScore += (6 - die.value) * 3.2;
          if (die.value === 6 && t.area !== 'silver') rollPreservationScore -= 10;
        } else if (state.rollsUsedThisTurn === 2) {
          rollPreservationScore += (6 - die.value) * 1.4;
        }
      }

      const silverBonus =
        t.area === 'silver'
          ? lowerCount * (rollsRemainingAfterPick === 0 ? 4.5 : 2.2)
          : -lowerCount * (rollsRemainingAfterPick > 0 ? 3.5 : 0.4);
      const yellowCircle = t.area === 'yellow' && t.scoreGain === 0 ? 5 : 0;
      const greenNegPenalty = t.area === 'green' && t.scoreGain < 0 ? t.scoreGain * 1.5 : 0;
      const score = t.scoreGain * 2 + silverBonus + yellowCircle + rollPreservationScore + greenNegPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = { dieId: die.id, target: t };
      }
    }
  }
  return best;
}
