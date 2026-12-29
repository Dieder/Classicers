import type { BonusIconKind } from '../yahtzee/rollchain/BonusIcon';

export type EncoreVariant = 'classic' | 'encore2';
export type EncoreColor = 'green' | 'yellow' | 'blue' | 'pink' | 'orange';
export type EncoreColorDieFace = EncoreColor | 'joker';
export type EncoreSpecialFace = 'bomb' | 'heart' | 'stars' | 'threeInRow' | 'colorBlock';
export type EncoreRowBonus = 'bomb' | 'specialDie' | 'heart';

export interface EncoreColorDie {
  id: number;
  face: EncoreColorDieFace;
  usedByActive: boolean;
}

export interface EncoreNumberDie {
  id: number;
  value: number; // 1..5, or 0 = '?' joker
  usedByActive: boolean;
}

export interface EncoreEvent {
  id: number;
  icon: BonusIconKind;
  label: string;
  detail: string;
}

export interface EncoreCell {
  row: number;
  col: number;
  color: EncoreColor;
  hasStar: boolean;
  hasGoldenDie: boolean;
}

export const ENCORE_ROWS = 7; // P..V
export const ENCORE_COLS = 15; // A..O
export const ENCORE_START_COL = 7; // H
export const ENCORE_ROW_LABELS = ['P', 'Q', 'R', 'S', 'T', 'U', 'V'];
export const ENCORE_COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
export const ENCORE_COL_SCORES_FIRST = [5, 3, 3, 3, 2, 2, 2, 1, 2, 2, 2, 3, 3, 3, 5];
export const ENCORE_COL_SCORES_OTHER = [3, 2, 2, 2, 1, 1, 1, 0, 1, 1, 1, 2, 2, 2, 3];
export const ENCORE_COLORS: EncoreColor[] = ['green', 'yellow', 'blue', 'pink', 'orange'];

export const ENCORE_ROW_BONUSES: EncoreRowBonus[] = [
  'bomb',
  'specialDie',
  'heart',
  'specialDie',
  'bomb',
  'heart',
  'specialDie',
];

const COLOR_CHAR_MAP: Record<string, EncoreColor> = {
  G: 'green',
  Y: 'yellow',
  B: 'blue',
  P: 'pink',
  O: 'orange',
};

/** Balanced 7x15 Encore! / One More Encore! board layout (21 cells per color) */
const BOARD_ROWS = [
  'GGOOOBBBPPYYYOO',
  'GGGOYYBBPPYOOOG',
  'YYYOYYBBPPGGGGG',
  'YBBBYYOOYYPPBBO',
  'OBBGGGGOYYPPBBO',
  'OOBGGPPOOYYBGGG',
  'OOOPPPPOOYBBBYG',
];

/** 15 star coordinates (3 per color, matching official sheets) */
const STAR_COORDS = new Set([
  '0,2', '0,9', '0,13',
  '1,5', '1,11',
  '2,0', '2,8', '2,14',
  '3,3', '3,10',
  '4,6', '4,13',
  '5,1', '5,7',
  '6,4',
]);

/** Golden Die icons inside the grid (One More Encore! only) */
const GOLDEN_DIE_COORDS = new Set(['0,7', '2,3', '3,12', '4,9', '5,4', '6,10']);

export const ENCORE_BOARD: EncoreCell[][] = BOARD_ROWS.map((str, r) =>
  str.split('').map((ch, c) => ({
    row: r,
    col: c,
    color: COLOR_CHAR_MAP[ch] ?? 'green',
    hasStar: STAR_COORDS.has(`${r},${c}`),
    hasGoldenDie: GOLDEN_DIE_COORDS.has(`${r},${c}`),
  })),
);

export interface EncoreSheet {
  checked: boolean[][];
  jokersRemaining: number; // starts at 8
  specialUnlocked: number; // starts at 1 in encore2, 0 in classic
  specialUsed: number;
  hearts: number; // 0..5 (encore2 only)
  colHeartBonus: (number | null)[];
  completedColors: Record<EncoreColor, number | null>; // 5 or 3
  completedCols: (number | null)[];
  completedRows: boolean[];
  claimedRowBonus: boolean[];
}

export interface EncorePlayer {
  id: string;
  name: string;
  isAi: boolean;
  sheet: EncoreSheet;
  endedByColors: boolean;
}

export interface EncoreState {
  variant: EncoreVariant;
  mode: 'solo' | 'multi';
  seed: number;
  rngState: number;
  players: EncorePlayer[];
  firstPlayerIndex: number; // active player who rolls for the round
  currentPlayerIndex: number; // player currently picking a move
  turnOffset: number; // 0..players.length-1 within the current round
  turn: number; // completed rounds/turns
  maxTurns: number; // 30 in solo, Infinity (until 2 colors) in multi
  colorDice: EncoreColorDie[];
  numberDice: EncoreNumberDie[];
  specialDie: EncoreSpecialFace;
  specialUsedByActive: boolean;
  claimedColsFirst: boolean[];
  claimedColorsFirst: Record<EncoreColor, boolean>;
  claimedRowsFirst: boolean[];
  /** Pending bonuses collected during current round so simultaneous completions share first-claimer points */
  roundColsClaimed: Set<number>;
  roundColorsClaimed: Set<EncoreColor>;
  roundRowsClaimed: Set<number>;
  pendingBombBonus: boolean;
  gameOver: boolean;
  winnerIds: string[];
  latestEvent: EncoreEvent | null;
  lastMessage: string;
}

function nextRand(rng: number): [number, number] {
  let t = (rng + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, (rng + 0x6d2b79f5) >>> 0];
}

const COLOR_FACES: EncoreColorDieFace[] = ['green', 'yellow', 'blue', 'pink', 'orange', 'joker'];
const NUMBER_FACES: number[] = [1, 2, 3, 4, 5, 0];
const SPECIAL_FACES: EncoreSpecialFace[] = ['bomb', 'heart', 'stars', 'threeInRow', 'colorBlock'];

export const ENCORE_COLOR_LABELS: Record<EncoreColorDieFace, string> = {
  green: 'Groen',
  yellow: 'Geel',
  blue: 'Blauw',
  pink: 'Roze',
  orange: 'Oranje',
  joker: 'Joker (X)',
};

export const ENCORE_SPECIAL_LABELS: Record<EncoreSpecialFace, string> = {
  bomb: 'Bom (2×2)',
  heart: 'Hart (+1 kolompt)',
  stars: '2 Sterren',
  threeInRow: '3 op een rij',
  colorBlock: 'Heel kleurblok',
};

export const ENCORE_VARIANT_META: {
  id: EncoreVariant;
  title: string;
  subtitle: string;
  description: string;
  dots: string[];
}[] = [
  {
    id: 'classic',
    title: 'Keer op Keer',
    subtitle: 'Encore! · 6 dobbelstenen',
    description: 'Origineel: 3 kleur + 3 getal (solo 2+2), kolommen A–O, 5 kleuren & sterren.',
    dots: ['bg-lime-400', 'bg-yellow-400', 'bg-sky-400', 'bg-rose-400', 'bg-orange-400'],
  },
  {
    id: 'encore2',
    title: 'Keer op Keer 2',
    subtitle: 'One More Encore! · 7 stenen',
    description: 'Met speciale steen (bom, hart, sterren, rij, blok), rijbonussen & gouden stenen.',
    dots: ['bg-amber-400', 'bg-rose-500', 'bg-sky-400', 'bg-lime-400', 'bg-orange-400'],
  },
];

export function createEncoreSheet(variant: EncoreVariant): EncoreSheet {
  return {
    checked: Array.from({ length: ENCORE_ROWS }, () => Array(ENCORE_COLS).fill(false)),
    jokersRemaining: 8,
    specialUnlocked: variant === 'encore2' ? 1 : 0,
    specialUsed: 0,
    hearts: 0,
    colHeartBonus: Array(ENCORE_COLS).fill(null),
    completedColors: { green: null, yellow: null, blue: null, pink: null, orange: null },
    completedCols: Array(ENCORE_COLS).fill(null),
    completedRows: Array(ENCORE_ROWS).fill(false),
    claimedRowBonus: Array(ENCORE_ROWS).fill(false),
  };
}

export function createEncoreGame(params: {
  variant: EncoreVariant;
  players: { id: string; name: string; isAi: boolean }[];
  seed?: number;
}): EncoreState {
  const { variant, players } = params;
  const isSolo = players.length <= 1;
  const s = params.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const st: EncoreState = {
    variant,
    mode: isSolo ? 'solo' : 'multi',
    seed: s,
    rngState: s,
    players: players.map((p) => ({
      ...p,
      sheet: createEncoreSheet(variant),
      endedByColors: false,
    })),
    firstPlayerIndex: 0,
    currentPlayerIndex: 0,
    turnOffset: 0,
    turn: 0,
    maxTurns: isSolo ? 30 : 999,
    colorDice: [],
    numberDice: [],
    specialDie: 'bomb',
    specialUsedByActive: false,
    claimedColsFirst: Array(ENCORE_COLS).fill(false),
    claimedColorsFirst: { green: false, yellow: false, blue: false, pink: false, orange: false },
    claimedRowsFirst: Array(ENCORE_ROWS).fill(false),
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    pendingBombBonus: false,
    gameOver: false,
    winnerIds: [],
    latestEvent: null,
    lastMessage: '',
  };
  return rollEncoreDice(st);
}

/** First 3 turns in multiplayer: everyone may use all dice without removal. */
export function isAllDiceSharedTurn(st: EncoreState): boolean {
  return st.mode === 'multi' && st.turn < 3;
}

export function rollEncoreDice(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  let rng = st.rngState;
  const dieCount = st.mode === 'solo' ? 2 : 3;
  const colorDice: EncoreColorDie[] = [];
  for (let i = 0; i < dieCount; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    colorDice.push({
      id: i,
      face: COLOR_FACES[Math.floor(r * COLOR_FACES.length)],
      usedByActive: false,
    });
  }
  const numberDice: EncoreNumberDie[] = [];
  for (let i = 0; i < dieCount; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    numberDice.push({
      id: i,
      value: NUMBER_FACES[Math.floor(r * NUMBER_FACES.length)],
      usedByActive: false,
    });
  }
  let specialDie: EncoreSpecialFace = 'bomb';
  if (st.variant === 'encore2') {
    const [sr, nr] = nextRand(rng);
    rng = nr;
    specialDie = SPECIAL_FACES[Math.floor(sr * SPECIAL_FACES.length)];
  }
  const curName = st.players[st.currentPlayerIndex]?.name ?? 'Speler';
  return {
    ...st,
    rngState: rng,
    colorDice,
    numberDice,
    specialDie,
    specialUsedByActive: false,
    roundColsClaimed: new Set<number>(),
    roundColorsClaimed: new Set<EncoreColor>(),
    roundRowsClaimed: new Set<number>(),
    lastMessage:
      st.turn === 0
        ? `${curName}: kies 1 kleur + 1 getal en start in kolom H${st.variant === 'encore2' ? ' (of gebruik de speciale steen!)' : '.'}`
        : isAllDiceSharedTurn(st)
          ? `Beurt ${st.turn + 1}: alle spelers mogen uit alle dobbelstenen kiezen!`
          : `${curName}: kies 1 kleur + 1 getal${st.variant === 'encore2' ? ', of zet de speciale steen in!' : '.'}`,
  };
}

function getKey(r: number, c: number) {
  return `${r},${c}`;
}

function isFirstMove(sheet: EncoreSheet): boolean {
  return !sheet.checked.some((row) => row.some(Boolean));
}

function isAdjacentToCheckedOrStart(sheet: EncoreSheet, r: number, c: number): boolean {
  if (isFirstMove(sheet)) return c === ENCORE_START_COL;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.some(([dr, dc]) => {
    const nr = r + dr;
    const nc = c + dc;
    return nr >= 0 && nr < ENCORE_ROWS && nc >= 0 && nc < ENCORE_COLS && sheet.checked[nr][nc];
  });
}

function areCellsConnected(cells: [number, number][]): boolean {
  if (cells.length <= 1) return true;
  const set = new Set(cells.map(([r, c]) => getKey(r, c)));
  const seen = new Set<string>([getKey(cells[0][0], cells[0][1])]);
  const stack = [cells[0]];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = getKey(r + dr, c + dc);
      if (set.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === cells.length;
}

export function getContiguousColorBlock(sheet: EncoreSheet, r: number, c: number): [number, number][] {
  if (sheet.checked[r][c]) return [];
  const color = ENCORE_BOARD[r][c].color;
  const seen = new Set<string>([getKey(r, c)]);
  const out: [number, number][] = [];
  const stack: [number, number][] = [[r, c]];
  while (stack.length > 0) {
    const [cr, cc] = stack.pop()!;
    out.push([cr, cc]);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= ENCORE_ROWS || nc < 0 || nc >= ENCORE_COLS) continue;
      if (sheet.checked[nr][nc] || ENCORE_BOARD[nr][nc].color !== color) continue;
      const k = getKey(nr, nc);
      if (!seen.has(k)) {
        seen.add(k);
        stack.push([nr, nc]);
      }
    }
  }
  return out;
}

export function validateEncoreSelection(
  sheet: EncoreSheet,
  cells: [number, number][],
  mode:
    | { kind: 'normal'; color: EncoreColor; count: number }
    | { kind: 'bomb' }
    | { kind: 'stars' }
    | { kind: 'threeInRow' }
    | { kind: 'colorBlock' },
): { valid: boolean; reason?: string } {
  if (cells.length === 0) return { valid: false, reason: 'Selecteer minimaal 1 vakje.' };
  const unique = new Set(cells.map(([r, c]) => getKey(r, c)));
  if (unique.size !== cells.length) return { valid: false, reason: 'Dubbele selectie.' };
  for (const [r, c] of cells) {
    if (r < 0 || r >= ENCORE_ROWS || c < 0 || c >= ENCORE_COLS) return { valid: false };
    if (sheet.checked[r][c]) return { valid: false, reason: 'Al afgestreept.' };
  }

  if (mode.kind === 'bomb') {
    if (cells.length > 4) return { valid: false, reason: 'Bom: maximaal 4 vakjes in een 2×2 blok.' };
    const rs = cells.map((x) => x[0]);
    const cs = cells.map((x) => x[1]);
    if (Math.max(...rs) - Math.min(...rs) > 1 || Math.max(...cs) - Math.min(...cs) > 1) {
      return { valid: false, reason: 'Bom moet binnen een 2×2 gebied liggen.' };
    }
    return { valid: true };
  }

  if (mode.kind === 'stars') {
    if (cells.length > 2) return { valid: false, reason: 'Maximaal 2 sterren.' };
    if (!cells.every(([r, c]) => ENCORE_BOARD[r][c].hasStar)) return { valid: false, reason: 'Alleen vakjes met een ster.' };
    if (!cells.every(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Sterren moeten grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  if (mode.kind === 'threeInRow') {
    if (cells.length > 3) return { valid: false, reason: 'Maximaal 3 vakjes.' };
    const row = cells[0][0];
    if (!cells.every(([r]) => r === row)) return { valid: false, reason: 'Alle vakjes moeten in dezelfde rij liggen.' };
    if (!cells.every(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Vakjes moeten grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  if (mode.kind === 'colorBlock') {
    const block = getContiguousColorBlock(sheet, cells[0][0], cells[0][1]);
    if (block.length !== cells.length) return { valid: false, reason: 'Selecteer het hele kleurblok.' };
    const bSet = new Set(block.map(([r, c]) => getKey(r, c)));
    if (!cells.every(([r, c]) => bSet.has(getKey(r, c)))) return { valid: false, reason: 'Niet één kleurblok.' };
    if (!block.some(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Kleurblok moet grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  // Normal move
  if (cells.length !== mode.count) return { valid: false, reason: `Kies precies ${mode.count} vakjes.` };
  if (!cells.every(([r, c]) => ENCORE_BOARD[r][c].color === mode.color)) return { valid: false, reason: 'Verkeerde kleur.' };
  if (!areCellsConnected(cells)) return { valid: false, reason: 'Vakjes moeten orthogonaal verbonden zijn.' };
  if (!cells.some(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
    return {
      valid: false,
      reason: isFirstMove(sheet) ? 'Eerste zet moet startkolom H bevatten.' : 'Moet grenzen aan een bestaand kruisje.',
    };
  }
  return { valid: true };
}

export function computeEncoreScores(
  sheet: EncoreSheet,
  variant: EncoreVariant,
  unusedTurns = 0,
  endedByColors = false,
) {
  const colors = ENCORE_COLORS.reduce((s, col) => s + (sheet.completedColors[col] ?? 0), 0);
  const cols = sheet.completedCols.reduce<number>((s, v) => s + (v ?? 0), 0);
  const rows = variant === 'encore2' ? sheet.completedRows.filter(Boolean).length * 5 : 0;
  const hearts = variant === 'encore2' ? sheet.colHeartBonus.reduce<number>((s, v) => s + (v ?? 0), 0) : 0;
  const jokers = sheet.jokersRemaining;
  const unusedSpecial = variant === 'encore2' ? Math.max(0, sheet.specialUnlocked - sheet.specialUsed) * 2 : 0;
  let uncheckedStars = 0;
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (ENCORE_BOARD[r][c].hasStar && !sheet.checked[r][c]) uncheckedStars += 1;
    }
  }
  const starPenalty = uncheckedStars * -2;
  const earlyBonus = variant === 'encore2' && endedByColors ? unusedTurns * 2 : 0;

  return {
    colors,
    cols,
    rows,
    hearts,
    jokers,
    unusedSpecial,
    uncheckedStars,
    starPenalty,
    earlyBonus,
    total: colors + cols + rows + hearts + jokers + unusedSpecial + starPenalty + earlyBonus,
  };
}

/** Official Solo Rank tables from both attached Schmidt Spiele PDFs. */
export function getEncoreSoloRank(score: number, variant: EncoreVariant): { stars: number; label: string } {
  if (variant === 'classic') {
    if (score > 40) return { stars: 5, label: 'So there are super heroes!' };
    if (score >= 37) return { stars: 4, label: 'Do your friends call you The Brain?' };
    if (score >= 33) return { stars: 4, label: 'You could be a professional ENCORE! player!' };
    if (score >= 29) return { stars: 3, label: 'Excellent! A great result!' };
    if (score >= 25) return { stars: 3, label: 'Hopefully done without cheating.' };
    if (score >= 21) return { stars: 3, label: 'That went well.' };
    if (score >= 17) return { stars: 2, label: 'That was probably not your first time.' };
    if (score >= 13) return { stars: 2, label: 'Ok, but I bet you do better on your next try.' };
    if (score >= 9) return { stars: 2, label: 'Was that your first try?' };
    if (score >= 5) return { stars: 1, label: 'Not very good at all.' };
    if (score >= 1) return { stars: 1, label: "Maybe there's something else you could practice?" };
    if (score === 0) return { stars: 0, label: 'Checkers. Do you like checkers?' };
    return { stars: 0, label: 'You should be shamed. We will be alerting your friends.' };
  }

  if (score > 90) return { stars: 5, label: 'So there are super heroes!' };
  if (score >= 85) return { stars: 5, label: 'Do your friends call you The Brain?' };
  if (score >= 79) return { stars: 5, label: 'Professional ONE MORE ENCORE! player!' };
  if (score >= 74) return { stars: 4, label: 'Excellent! What a great result!' };
  if (score >= 70) return { stars: 4, label: 'Practice makes perfect!' };
  if (score >= 66) return { stars: 3, label: 'Great! That went pretty well!' };
  if (score >= 60) return { stars: 3, label: 'You just keep getting better!' };
  if (score >= 50) return { stars: 2, label: "Not bad! You're really making progress." };
  if (score >= 40) return { stars: 2, label: 'Getting the hang of it.' };
  if (score >= 30) return { stars: 1, label: "Hmm, that wasn't so bad." };
  if (score >= 20) return { stars: 1, label: 'You could do with a little more practice.' };
  if (score >= 10) return { stars: 0, label: "As long as you're enjoying yourself..." };
  return { stars: 0, label: 'Are you even trying?!' };
}

function cloneSheet(s: EncoreSheet): EncoreSheet {
  return {
    ...s,
    checked: s.checked.map((r) => [...r]),
    colHeartBonus: [...s.colHeartBonus],
    completedColors: { ...s.completedColors },
    completedCols: [...s.completedCols],
    completedRows: [...s.completedRows],
    claimedRowBonus: [...s.claimedRowBonus],
  };
}

function finalizeSheetChecks(
  st: EncoreState,
  sheet: EncoreSheet,
  playerName: string,
  events: EncoreEvent[],
  nextId: () => number,
  triggerRowBomb: { flag: boolean },
  roundCols: Set<number>,
  roundColors: Set<EncoreColor>,
  roundRows: Set<number>,
) {
  // Check completed colors (5 pts if unclaimed before this round, else 3)
  for (const color of ENCORE_COLORS) {
    if (sheet.completedColors[color] !== null) continue;
    let allDone = true;
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (ENCORE_BOARD[r][c].color === color && !sheet.checked[r][c]) allDone = false;
      }
    }
    if (allDone) {
      const isFirst = !st.claimedColorsFirst[color];
      const pts = isFirst ? 5 : 3;
      sheet.completedColors[color] = pts;
      roundColors.add(color);
      events.push({
        id: nextId(),
        icon: 'colorBlock',
        label: `${playerName}: kleur ${ENCORE_COLOR_LABELS[color]} vol!`,
        detail: `+${pts} bonuspunten!`,
      });
    }
  }

  // Check completed rows (One More Encore! only — bonus BEFORE points)
  if (st.variant === 'encore2') {
    for (let r = 0; r < ENCORE_ROWS; r++) {
      if (sheet.completedRows[r]) continue;
      if (sheet.checked[r].every(Boolean)) {
        sheet.completedRows[r] = true;
        const getsBonus = !st.claimedRowsFirst[r];
        if (getsBonus) {
          sheet.claimedRowBonus[r] = true;
          roundRows.add(r);
          const b = ENCORE_ROW_BONUSES[r];
          if (b === 'bomb') {
            triggerRowBomb.flag = true;
            events.push({
              id: nextId(),
              icon: 'bomb',
              label: `${playerName}: rij ${ENCORE_ROW_LABELS[r]} vol!`,
              detail: '+5 pt + GRATIS BOM (2×2)!',
            });
          } else if (b === 'heart') {
            sheet.hearts = Math.min(5, sheet.hearts + 1);
            events.push({
              id: nextId(),
              icon: 'heart',
              label: `${playerName}: rij ${ENCORE_ROW_LABELS[r]} vol!`,
              detail: `+5 pt + Hart (${sheet.hearts}/5)!`,
            });
          } else {
            sheet.specialUnlocked = Math.min(6, sheet.specialUnlocked + 1);
            events.push({
              id: nextId(),
              icon: 'specialDie',
              label: `${playerName}: rij ${ENCORE_ROW_LABELS[r]} vol!`,
              detail: '+5 pt + Extra speciale steen!',
            });
          }
        } else {
          events.push({
            id: nextId(),
            icon: 'points',
            label: `${playerName}: rij ${ENCORE_ROW_LABELS[r]} vol!`,
            detail: '+5 pt',
          });
        }
      }
    }
  }

  // Check completed columns (first-claimer gets top score; others get bottom score)
  for (let c = 0; c < ENCORE_COLS; c++) {
    if (sheet.completedCols[c] !== null) continue;
    if (sheet.checked.every((row) => row[c])) {
      const isFirst = !st.claimedColsFirst[c];
      const pts = isFirst ? ENCORE_COL_SCORES_FIRST[c] : ENCORE_COL_SCORES_OTHER[c];
      sheet.completedCols[c] = pts;
      sheet.colHeartBonus[c] = st.variant === 'encore2' ? sheet.hearts : 0;
      roundCols.add(c);
      events.push({
        id: nextId(),
        icon: st.variant === 'encore2' && sheet.hearts > 0 ? 'heart' : 'points',
        label: `${playerName}: kolom ${ENCORE_COL_LABELS[c]} vol!`,
        detail: `+${pts} pt${st.variant === 'encore2' && sheet.hearts > 0 ? ` + ${sheet.hearts} hart-pt` : ''}`,
      });
    }
  }
}

function advanceAfterPlayerAction(next: EncoreState, roundCols: Set<number>, roundColors: Set<EncoreColor>, roundRows: Set<number>): EncoreState {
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
  const anyTwoColors = next.players.some(
    (p) => ENCORE_COLORS.filter((c) => p.sheet.completedColors[c] !== null).length >= 2,
  );
  const ended = anyTwoColors || (next.mode === 'solo' && nextTurn >= next.maxTurns);

  if (ended) {
    const scored = next.players.map((p) => ({
      id: p.id,
      total: computeEncoreScores(
        p.sheet,
        next.variant,
        Math.max(0, next.maxTurns - nextTurn),
        p.endedByColors,
      ).total,
    }));
    const best = Math.max(...scored.map((s) => s.total));
    const winnerIds = scored.filter((s) => s.total === best).map((s) => s.id);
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
      lastMessage: anyTwoColors
        ? '2 kleuren compleet! Spel afgelopen.'
        : '30 beurten gespeeld! Spel afgelopen.',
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
  },
): EncoreState {
  if (st.gameOver) return st;
  const pIdx = st.currentPlayerIndex;
  const player = st.players[pIdx];
  const sheet = cloneSheet(player.sheet);
  let eid = (st.latestEvent?.id ?? 0) + 1;
  const events: EncoreEvent[] = [];

  if (options.jokersUsed) {
    if (sheet.jokersRemaining < options.jokersUsed) return st;
    sheet.jokersRemaining -= options.jokersUsed;
  }

  if (options.useSpecialDie) {
    if (st.variant !== 'encore2' || sheet.specialUnlocked - sheet.specialUsed <= 0) return st;
    sheet.specialUsed += 1;
  }

  if (options.isHeartSpecial) {
    sheet.hearts = Math.min(5, sheet.hearts + 1);
    events.push({
      id: eid++,
      icon: 'heart',
      label: `${player.name}: hart erbij!`,
      detail: `Elke nieuwe kolom geeft +${sheet.hearts} extra pt!`,
    });
  } else {
    for (const [r, c] of cells) {
      sheet.checked[r][c] = true;
      if (st.variant === 'encore2' && ENCORE_BOARD[r][c].hasGoldenDie && sheet.specialUnlocked < 6) {
        sheet.specialUnlocked += 1;
        events.push({
          id: eid++,
          icon: 'specialDie',
          label: `${player.name}: gouden steen!`,
          detail: `Speciale steen vrijgespeeld (${sheet.specialUnlocked - sheet.specialUsed} klaar)`,
        });
      }
    }
  }

  const bombTrigger = { flag: false };
  const roundCols = new Set(st.roundColsClaimed);
  const roundColors = new Set(st.roundColorsClaimed);
  const roundRows = new Set(st.roundRowsClaimed);

  finalizeSheetChecks(
    st,
    sheet,
    player.name,
    events,
    () => eid++,
    bombTrigger,
    roundCols,
    roundColors,
    roundRows,
  );

  const completedColorCount = ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length;
  const nextPlayers = st.players.map((p, idx) =>
    idx === pIdx ? { ...p, sheet, endedByColors: completedColorCount >= 2 } : p,
  );

  // If active player chooses dice after turn 3, mark those dice as removed for other players in this round
  const isFirstActive = st.turnOffset === 0;
  const shouldRemove = st.mode === 'multi' && isFirstActive && !isAllDiceSharedTurn(st) && !options.isRowBombBonus;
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
  };

  if (bombTrigger.flag && !player.isAi) {
    return {
      ...next,
      pendingBombBonus: true,
      lastMessage: `${player.name}: GRATIS BOM verdiend! Kies tot 4 vakjes in een 2×2 blok.`,
    };
  }

  return advanceAfterPlayerAction(next, roundCols, roundColors, roundRows);
}

export function passEncoreTurn(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  const next: EncoreState = {
    ...st,
    pendingBombBonus: false,
    lastMessage: `${st.players[st.currentPlayerIndex].name} past.`,
  };
  return advanceAfterPlayerAction(
    next,
    new Set(st.roundColsClaimed),
    new Set(st.roundColorsClaimed),
    new Set(st.roundRowsClaimed),
  );
}

/** Enumerate up to `limit` valid connected shapes of exact size `count` for `color`. */
function findCandidateShapes(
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
      if (!sheet.checked[r][c] && ENCORE_BOARD[r][c].color === color && isAdjacentToCheckedOrStart(sheet, r, c)) {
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
        const k = getKey(nr, nc);
        if (cellSet.has(k) || sheet.checked[nr][nc] || ENCORE_BOARD[nr][nc].color !== color) continue;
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
    const k = getKey(ar, ac);
    dfs([[ar, ac]], new Set([k]));
  }
  return results;
}

export function pickEncoreAiMove(st: EncoreState): {
  cells: [number, number][];
  colorDieIdx: number;
  numDieIdx: number;
  jokersUsed: number;
} | null {
  const player = st.players[st.currentPlayerIndex];
  const sheet = player.sheet;
  const isFirstActive = st.turnOffset === 0;
  const availColors = st.colorDice
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => isFirstActive || isAllDiceSharedTurn(st) || !d.usedByActive);
  const availNums = st.numberDice
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => isFirstActive || isAllDiceSharedTurn(st) || !d.usedByActive);

  let best: { cells: [number, number][]; colorDieIdx: number; numDieIdx: number; jokersUsed: number; score: number } | null = null;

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
          const shapes = findCandidateShapes(sheet, color, count, 18);
          for (const cells of shapes) {
            let val = cells.length * 3.2 - jokersNeeded * 2.8;
            for (const [r, c] of cells) {
              if (ENCORE_BOARD[r][c].hasStar) val += 3.5;
              if (st.variant === 'encore2' && ENCORE_BOARD[r][c].hasGoldenDie) val += 2.6;
              // Prefer completing columns close to done
              const colFilled = sheet.checked.filter((row) => row[c]).length;
              const colBonus = ENCORE_COL_SCORES_FIRST[c];
              if (colFilled + cells.filter(([, cc]) => cc === c).length === ENCORE_ROWS) {
                val += colBonus * 2.5 + 4;
              } else {
                val += (colFilled / ENCORE_ROWS) * 1.2;
              }
              if (st.variant === 'encore2') {
                const rowFilled = sheet.checked[r].filter(Boolean).length;
                if (rowFilled + cells.filter(([rr]) => rr === r).length === ENCORE_COLS) {
                  val += 9;
                }
              }
            }
            // Slight bonus for progressing toward completing a color
            let colorChecked = 0;
            for (let r = 0; r < ENCORE_ROWS; r++) {
              for (let c = 0; c < ENCORE_COLS; c++) {
                if (ENCORE_BOARD[r][c].color === color && sheet.checked[r][c]) colorChecked++;
              }
            }
            val += (colorChecked / 21) * 3;
            if (colorChecked + cells.length >= 21) val += 14;

            if (!best || val > best.score) {
              best = { cells, colorDieIdx: cEntry.i, numDieIdx: nEntry.i, jokersUsed: jokersNeeded, score: val };
            }
          }
        }
      }
    }
  }

  return best
    ? { cells: best.cells, colorDieIdx: best.colorDieIdx, numDieIdx: best.numDieIdx, jokersUsed: best.jokersUsed }
    : null;
}
