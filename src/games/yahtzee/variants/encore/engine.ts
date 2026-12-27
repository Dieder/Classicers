import type { BonusIconKind } from '../../rollchain/BonusIcon';

export type EncoreColor = 'green' | 'yellow' | 'blue' | 'pink' | 'orange';
export type EncoreColorDieFace = EncoreColor | 'joker';
export type EncoreSpecialFace = 'bomb' | 'heart' | 'stars' | 'threeInRow' | 'colorBlock';

export interface EncoreColorDie {
  id: number;
  face: EncoreColorDieFace;
}

export interface EncoreNumberDie {
  id: number;
  value: number; // 1..5, or 0 = '?' joker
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

export type EncoreRowBonus = 'bomb' | 'specialDie' | 'heart';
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

/** Official-inspired balanced 7x15 One More Encore! board layout (equal 21 cells per color!) */
const BOARD_ROWS = [
  'GGOOOBBBPPYYYOO',
  'GGGOYYBBPPYOOOG',
  'YYYOYYBBPPGGGGG',
  'YBBBYYOOYYPPBBO',
  'OBBGGGGOYYPPBBO',
  'OOBGGPPOOYYBGGG',
  'OOOPPPPOOYBBBYG',
];

/** Exact Star coordinates (15 stars: 3 per color, matching Encore!) */
const STAR_COORDS = new Set([
  '0,2', '0,9', '0,13',
  '1,5', '1,11',
  '2,0', '2,8', '2,14',
  '3,3', '3,10',
  '4,6', '4,13',
  '5,1', '5,7',
  '6,4',
]);

/** Golden Die icons inside the grid (unlock extra special dice when crossed!) */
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
  specialUnlocked: number; // starts at 1, max 6
  specialUsed: number; // starts at 0
  hearts: number; // 0..5
  /** Map col -> heart bonus locked in when completed */
  colHeartBonus: (number | null)[];
  completedColors: Record<EncoreColor, number | null>; // pts earned (5 or 3)
  completedCols: (number | null)[];
  completedRows: boolean[];
  claimedRowBonus: boolean[];
}

export interface EncoreState {
  mode: 'solo' | 'multi';
  seed: number;
  rngState: number;
  turn: number;
  maxTurns: number; // 30 in solo
  colorDice: EncoreColorDie[];
  numberDice: EncoreNumberDie[];
  specialDie: EncoreSpecialFace;
  sheet: EncoreSheet;
  rolled: boolean;
  gameOver: boolean;
  latestEvent: EncoreEvent | null;
  lastMessage: string;
  /** Optional pending row bomb bonus */
  pendingBombBonus: boolean;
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

export function createEncoreSheet(): EncoreSheet {
  return {
    checked: Array.from({ length: ENCORE_ROWS }, () => Array(ENCORE_COLS).fill(false)),
    jokersRemaining: 8,
    specialUnlocked: 1,
    specialUsed: 0,
    hearts: 0,
    colHeartBonus: Array(ENCORE_COLS).fill(null),
    completedColors: { green: null, yellow: null, blue: null, pink: null, orange: null },
    completedCols: Array(ENCORE_COLS).fill(null),
    completedRows: Array(ENCORE_ROWS).fill(false),
    claimedRowBonus: Array(ENCORE_ROWS).fill(false),
  };
}

export function createEncoreGame(seed?: number): EncoreState {
  const s = seed ?? Math.floor(Math.random() * 1_000_000_000);
  const st: EncoreState = {
    mode: 'solo',
    seed: s,
    rngState: s,
    turn: 0,
    maxTurns: 30,
    colorDice: [],
    numberDice: [],
    specialDie: 'bomb',
    sheet: createEncoreSheet(),
    rolled: false,
    gameOver: false,
    latestEvent: null,
    lastMessage: 'Gooi de dobbelstenen! Eerste kruisje moet in startkolom H.',
    pendingBombBonus: false,
  };
  return rollEncoreDice(st);
}

export function rollEncoreDice(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  let rng = st.rngState;
  const colorDice: EncoreColorDie[] = [];
  for (let i = 0; i < 3; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    colorDice.push({ id: i, face: COLOR_FACES[Math.floor(r * COLOR_FACES.length)] });
  }
  const numberDice: EncoreNumberDie[] = [];
  for (let i = 0; i < 3; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    numberDice.push({ id: i, value: NUMBER_FACES[Math.floor(r * NUMBER_FACES.length)] });
  }
  const [sr, nr] = nextRand(rng);
  rng = nr;
  const specialDie = SPECIAL_FACES[Math.floor(sr * SPECIAL_FACES.length)];
  return {
    ...st,
    rngState: rng,
    colorDice,
    numberDice,
    specialDie,
    rolled: true,
    lastMessage:
      st.turn === 0
        ? 'Kies 1 kleur + 1 getal en klik vakjes in startkolom H (of gebruik de speciale steen!).'
        : 'Kies 1 kleur + 1 getal, of zet de speciale steen in!',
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

export function computeEncoreScores(sheet: EncoreSheet, unusedTurns = 0, endedByColors = false) {
  const colors = ENCORE_COLORS.reduce((s, col) => s + (sheet.completedColors[col] ?? 0), 0);
  const cols = sheet.completedCols.reduce<number>((s, v) => s + (v ?? 0), 0);
  const rows = sheet.completedRows.filter(Boolean).length * 5;
  const hearts = sheet.colHeartBonus.reduce<number>((s, v) => s + (v ?? 0), 0);
  const jokers = sheet.jokersRemaining;
  const unusedSpecial = Math.max(0, sheet.specialUnlocked - sheet.specialUsed) * 2;
  let uncheckedStars = 0;
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (ENCORE_BOARD[r][c].hasStar && !sheet.checked[r][c]) uncheckedStars += 1;
    }
  }
  const starPenalty = uncheckedStars * -2;
  const earlyBonus = endedByColors ? unusedTurns * 2 : 0;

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

export function getEncoreSoloRank(score: number): { stars: number; label: string } {
  if (score > 90) return { stars: 6, label: 'So there are super heroes!' };
  if (score >= 85) return { stars: 5, label: 'The Brain' };
  if (score >= 79) return { stars: 5, label: 'Professional!' };
  if (score >= 74) return { stars: 4, label: 'Excellent!' };
  if (score >= 70) return { stars: 4, label: 'Practice makes perfect!' };
  if (score >= 66) return { stars: 3, label: 'Great!' };
  if (score >= 60) return { stars: 3, label: 'Getting better!' };
  if (score >= 50) return { stars: 2, label: 'Not bad!' };
  if (score >= 40) return { stars: 2, label: 'Getting the hang of it' };
  if (score >= 30) return { stars: 1, label: 'Not so bad' };
  if (score >= 20) return { stars: 1, label: 'Could do more practice' };
  if (score >= 10) return { stars: 0, label: 'Enjoying yourself' };
  return { stars: 0, label: 'Are you even trying?!' };
}

function finalizeSheetChecks(sheet: EncoreSheet, events: EncoreEvent[], nextId: () => number, triggerRowBomb: { flag: boolean }) {
  // Check completed colors
  for (const color of ENCORE_COLORS) {
    if (sheet.completedColors[color] !== null) continue;
    let allDone = true;
    for (let r = 0; r < ENCORE_ROWS; r++) {
      for (let c = 0; c < ENCORE_COLS; c++) {
        if (ENCORE_BOARD[r][c].color === color && !sheet.checked[r][c]) allDone = false;
      }
    }
    if (allDone) {
      sheet.completedColors[color] = 5;
      events.push({ id: nextId(), icon: 'colorBlock', label: `Kleur ${ENCORE_COLOR_LABELS[color]} vol!`, detail: '+5 bonuspunten!' });
    }
  }

  // Check completed rows (bonus BEFORE points!)
  for (let r = 0; r < ENCORE_ROWS; r++) {
    if (sheet.completedRows[r]) continue;
    if (sheet.checked[r].every(Boolean)) {
      sheet.completedRows[r] = true;
      sheet.claimedRowBonus[r] = true;
      const b = ENCORE_ROW_BONUSES[r];
      if (b === 'bomb') {
        triggerRowBomb.flag = true;
        events.push({ id: nextId(), icon: 'bomb', label: `Rij ${ENCORE_ROW_LABELS[r]} vol!`, detail: '+5 pt + GRATIS BOM (2×2)!' });
      } else if (b === 'heart') {
        sheet.hearts = Math.min(5, sheet.hearts + 1);
        events.push({ id: nextId(), icon: 'heart', label: `Rij ${ENCORE_ROW_LABELS[r]} vol!`, detail: `+5 pt + Hart (${sheet.hearts}/5)!` });
      } else {
        sheet.specialUnlocked = Math.min(6, sheet.specialUnlocked + 1);
        events.push({ id: nextId(), icon: 'specialDie', label: `Rij ${ENCORE_ROW_LABELS[r]} vol!`, detail: '+5 pt + Extra speciale steen!' });
      }
    }
  }

  // Check completed cols
  for (let c = 0; c < ENCORE_COLS; c++) {
    if (sheet.completedCols[c] !== null) continue;
    if (sheet.checked.every((row) => row[c])) {
      sheet.completedCols[c] = ENCORE_COL_SCORES_FIRST[c];
      sheet.colHeartBonus[c] = sheet.hearts;
      events.push({
        id: nextId(),
        icon: sheet.hearts > 0 ? 'heart' : 'points',
        label: `Kolom ${ENCORE_COL_LABELS[c]} vol!`,
        detail: `+${ENCORE_COL_SCORES_FIRST[c]} pt${sheet.hearts > 0 ? ` + ${sheet.hearts} hart-pt` : ''}`,
      });
    }
  }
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

export function applyEncoreMove(
  st: EncoreState,
  cells: [number, number][],
  options: {
    jokersUsed?: number;
    useSpecialDie?: boolean;
    isHeartSpecial?: boolean;
    isRowBombBonus?: boolean;
  },
): EncoreState {
  if (st.gameOver) return st;
  const sheet = cloneSheet(st.sheet);
  let eid = (st.latestEvent?.id ?? 0) + 1;
  const events: EncoreEvent[] = [];

  if (options.jokersUsed) {
    if (sheet.jokersRemaining < options.jokersUsed) return st;
    sheet.jokersRemaining -= options.jokersUsed;
  }

  if (options.useSpecialDie) {
    if (sheet.specialUnlocked - sheet.specialUsed <= 0) return st;
    sheet.specialUsed += 1;
  }

  if (options.isHeartSpecial) {
    sheet.hearts = Math.min(5, sheet.hearts + 1);
    events.push({ id: eid++, icon: 'heart', label: 'Hart erbij!', detail: `Elke nieuwe kolom geeft +${sheet.hearts} extra pt!` });
  } else {
    for (const [r, c] of cells) {
      sheet.checked[r][c] = true;
      if (ENCORE_BOARD[r][c].hasGoldenDie && sheet.specialUnlocked < 6) {
        sheet.specialUnlocked += 1;
        events.push({ id: eid++, icon: 'specialDie', label: 'Gouden steen!', detail: `Speciale steen vrijgespeeld (${sheet.specialUnlocked - sheet.specialUsed} klaar)` });
      }
    }
  }

  const bombTrigger = { flag: false };
  finalizeSheetChecks(sheet, events, () => eid++, bombTrigger);

  const completedColorCount = ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length;
  const nextTurn = options.isRowBombBonus ? st.turn : st.turn + 1;
  const ended = completedColorCount >= 2 || nextTurn >= st.maxTurns;

  const next: EncoreState = {
    ...st,
    sheet,
    turn: nextTurn,
    gameOver: ended,
    pendingBombBonus: bombTrigger.flag,
    latestEvent: events.length > 0 ? events[events.length - 1] : st.latestEvent,
  };

  if (ended) {
    next.lastMessage = completedColorCount >= 2 ? '2 kleuren compleet! Spel afgelopen.' : '30 beurten gespeeld! Spel afgelopen.';
    return next;
  }
  if (bombTrigger.flag) {
    next.lastMessage = 'GRATIS BOM verdiend! Kies tot 4 vakjes in een 2×2 blok.';
    return next;
  }
  return rollEncoreDice(next);
}

export function passEncoreTurn(st: EncoreState): EncoreState {
  if (st.gameOver) return st;
  const nextTurn = st.turn + 1;
  const next: EncoreState = {
    ...st,
    turn: nextTurn,
    pendingBombBonus: false,
    gameOver: nextTurn >= st.maxTurns,
    lastMessage: 'Beurt overgeslagen.',
  };
  return next.gameOver ? next : rollEncoreDice(next);
}
