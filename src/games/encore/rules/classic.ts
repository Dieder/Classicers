import {
  ENCORE_COLORS,
  ENCORE_COLS,
  ENCORE_ROWS,
  ENCORE_START_COL,
} from '../config/levels';
import type {
  EncoreBoardCell,
  EncoreColor,
  EncoreRuleset,
  EncoreSelectionMode,
  EncoreSheet,
  EncoreVariant,
} from '../types';

export function getCellKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function isFirstMove(sheet: EncoreSheet): boolean {
  return !sheet.checked.some((row) => row.some(Boolean));
}

export function isAdjacentToCheckedOrStart(sheet: EncoreSheet, r: number, c: number): boolean {
  if (isFirstMove(sheet)) return c === ENCORE_START_COL;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.some(([dr, dc]) => {
    const nr = r + dr;
    const nc = c + dc;
    return nr >= 0 && nr < ENCORE_ROWS && nc >= 0 && nc < ENCORE_COLS && sheet.checked[nr][nc];
  });
}

export function areCellsConnected(cells: [number, number][]): boolean {
  if (cells.length <= 1) return true;
  const set = new Set(cells.map(([r, c]) => getCellKey(r, c)));
  const seen = new Set<string>([getCellKey(cells[0][0], cells[0][1])]);
  const stack: [number, number][] = [cells[0]];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = getCellKey(r + dr, c + dc);
      if (set.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === cells.length;
}

export function getContiguousColorBlockOnBoard(
  boardCells: EncoreBoardCell[][],
  sheet: EncoreSheet,
  r: number,
  c: number,
): [number, number][] {
  if (r < 0 || r >= ENCORE_ROWS || c < 0 || c >= ENCORE_COLS) return [];
  if (sheet.checked[r][c]) return [];
  const color = boardCells[r][c].color;
  const seen = new Set<string>([getCellKey(r, c)]);
  const out: [number, number][] = [];
  const stack: [number, number][] = [[r, c]];
  while (stack.length > 0) {
    const [cr, cc] = stack.pop()!;
    out.push([cr, cc]);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= ENCORE_ROWS || nc < 0 || nc >= ENCORE_COLS) continue;
      if (sheet.checked[nr][nc] || boardCells[nr][nc].color !== color) continue;
      const k = getCellKey(nr, nc);
      if (!seen.has(k)) {
        seen.add(k);
        stack.push([nr, nc]);
      }
    }
  }
  return out;
}

export function validateSelectionOnBoard(
  boardCells: EncoreBoardCell[][],
  sheet: EncoreSheet,
  cells: [number, number][],
  mode: EncoreSelectionMode,
): { valid: boolean; reason?: string } {
  if (cells.length === 0) return { valid: false, reason: 'Selecteer minimaal 1 vakje.' };
  const unique = new Set(cells.map(([r, c]) => getCellKey(r, c)));
  if (unique.size !== cells.length) return { valid: false, reason: 'Dubbele selectie.' };
  for (const [r, c] of cells) {
    if (r < 0 || r >= ENCORE_ROWS || c < 0 || c >= ENCORE_COLS) return { valid: false };
    if (sheet.checked[r][c]) return { valid: false, reason: 'Al afgestreept.' };
  }

  if (mode.kind === 'anyFreeCross') {
    if (cells.length !== 1) return { valid: false, reason: 'Kies precies 1 vrij vakje.' };
    return { valid: true };
  }

  if (mode.kind === 'explosionBonus') {
    if (cells.length === 0 || cells.length > mode.maxCells) {
      return { valid: false, reason: `Explosie: kies 1 tot ${mode.maxCells} vakjes in aangrenzende kolommen.` };
    }
    if (!cells.every(([, c]) => mode.allowedCols.includes(c))) {
      return { valid: false, reason: 'Explosie geldt alleen in de kolommen naast de voltooide kolom.' };
    }
    return { valid: true };
  }

  if (mode.kind === 'power') {
    const colors = cells.map(([r, c]) => boardCells[r][c].color);
    const uniqueColors = new Set(colors);

    if (mode.face === 'bomb') {
      if (cells.length !== 4) return { valid: false, reason: 'Bomb: kies precies 4 vakjes (2×2 vierkant).' };
      const rs = cells.map((x) => x[0]);
      const cs = cells.map((x) => x[1]);
      if (Math.max(...rs) - Math.min(...rs) !== 1 || Math.max(...cs) - Math.min(...cs) !== 1) {
        return { valid: false, reason: 'Bomb: moet een echt 2×2 vierkant zijn.' };
      }
      if (uniqueColors.size !== 1) {
        return { valid: false, reason: 'Bomb: alle 4 vakjes moeten dezelfde kleur hebben.' };
      }
      return { valid: true };
    }

    if (mode.face === 'lightning') {
      if (cells.length !== 3) return { valid: false, reason: 'Lightning: kies precies 3 vakjes.' };
      const sameRow = cells.every(([r]) => r === cells[0][0]);
      const sameCol = cells.every(([, c]) => c === cells[0][1]);
      if (!sameRow && !sameCol) {
        return { valid: false, reason: 'Lightning: alle 3 vakjes moeten op één horizontale of verticale lijn liggen.' };
      }
      if (sameRow) {
        const sortedCols = cells.map(([, c]) => c).sort((a, b) => a - b);
        if (sortedCols[2] - sortedCols[0] !== 2) {
          return { valid: false, reason: 'Lightning: de 3 vakjes moeten direct naast elkaar liggen.' };
        }
      } else {
        const sortedRows = cells.map(([r]) => r).sort((a, b) => a - b);
        if (sortedRows[2] - sortedRows[0] !== 2) {
          return { valid: false, reason: 'Lightning: de 3 vakjes moeten direct boven elkaar liggen.' };
        }
      }
      if (uniqueColors.size !== 1) {
        return { valid: false, reason: 'Lightning: alle 3 vakjes moeten dezelfde kleur hebben.' };
      }
      return { valid: true };
    }

    if (mode.face === 'rainbow') {
      if (cells.length !== 4) return { valid: false, reason: 'Rainbow: kies precies 4 aangrenzende vakjes.' };
      if (!areCellsConnected(cells)) {
        return { valid: false, reason: 'Rainbow: vakjes moeten aangrenzend (orthogonaal verbonden) zijn.' };
      }
      if (uniqueColors.size !== 4) {
        return { valid: false, reason: 'Rainbow: elk vakje moet een andere kleur hebben (4 kleuren).' };
      }
      return { valid: true };
    }

    if (mode.face === 'freeze') {
      if (cells.length !== 1) return { valid: false, reason: 'Freeze: kies precies 1 willekeurig vakje.' };
      return { valid: true };
    }

    if (mode.face === 'swap') {
      if (cells.length !== 3) return { valid: false, reason: 'Swap: kies precies 3 vakjes (2 van 1 kleur + 1 andere kleur).' };
      if (!areCellsConnected(cells)) {
        return { valid: false, reason: 'Swap: de 3 vakjes moeten aangrenzend zijn.' };
      }
      if (uniqueColors.size !== 2) {
        return { valid: false, reason: 'Swap: gebruik precies 2 kleuren (2 van één kleur + 1 van een andere).' };
      }
      const counts = new Map<EncoreColor, number>();
      colors.forEach((col) => counts.set(col, (counts.get(col) ?? 0) + 1));
      const vals = [...counts.values()].sort((a, b) => a - b);
      if (vals[0] !== 1 || vals[1] !== 2) {
        return { valid: false, reason: 'Swap: je hebt 2 vakjes van één kleur en 1 vakje van een andere kleur nodig.' };
      }
      return { valid: true };
    }

    // wild: up to 5 arbitrary adjacent cells, using at least 3 colors
    if (cells.length < 3 || cells.length > 5) {
      return { valid: false, reason: 'Wild: kies 3 tot 5 aangrenzende vakjes (minimaal 3 kleuren).' };
    }
    if (!areCellsConnected(cells)) {
      return { valid: false, reason: 'Wild: alle gekozen vakjes moeten aangrenzend zijn.' };
    }
    if (uniqueColors.size < 3) {
      return { valid: false, reason: 'Wild: gebruik minimaal 3 verschillende kleuren.' };
    }
    return { valid: true };
  }

  if (mode.kind === 'freeCross') {
    if (cells.length !== 1) return { valid: false, reason: 'Kies precies 1 vrij vakje.' };
    if (!isAdjacentToCheckedOrStart(sheet, cells[0][0], cells[0][1])) {
      return {
        valid: false,
        reason: isFirstMove(sheet)
          ? 'Eerste zet moet startkolom H bevatten.'
          : 'Moet grenzen aan een bestaand kruisje.',
      };
    }
    return { valid: true };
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
    if (!cells.every(([r, c]) => boardCells[r][c].hasStar)) {
      return { valid: false, reason: 'Alleen vakjes met een ster.' };
    }
    if (!cells.every(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Sterren moeten grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  if (mode.kind === 'threeInRow') {
    if (cells.length > 3) return { valid: false, reason: 'Maximaal 3 vakjes.' };
    const row = cells[0][0];
    if (!cells.every(([r]) => r === row)) {
      return { valid: false, reason: 'Alle vakjes moeten in dezelfde rij liggen.' };
    }
    if (!cells.every(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Vakjes moeten grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  if (mode.kind === 'colorBlock') {
    const block = getContiguousColorBlockOnBoard(boardCells, sheet, cells[0][0], cells[0][1]);
    if (block.length !== cells.length) return { valid: false, reason: 'Selecteer het hele kleurblok.' };
    const bSet = new Set(block.map(([r, c]) => getCellKey(r, c)));
    if (!cells.every(([r, c]) => bSet.has(getCellKey(r, c)))) {
      return { valid: false, reason: 'Niet één kleurblok.' };
    }
    if (!block.some(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
      return { valid: false, reason: 'Kleurblok moet grenzen aan een kruisje (of kolom H).' };
    }
    return { valid: true };
  }

  // Normal move
  if (cells.length !== mode.count) return { valid: false, reason: `Kies precies ${mode.count} vakjes.` };
  if (!cells.every(([r, c]) => boardCells[r][c].color === mode.color)) {
    return { valid: false, reason: 'Verkeerde kleur.' };
  }
  if (!areCellsConnected(cells)) {
    return { valid: false, reason: 'Vakjes moeten orthogonaal verbonden zijn.' };
  }
  if (!cells.some(([r, c]) => isAdjacentToCheckedOrStart(sheet, r, c))) {
    return {
      valid: false,
      reason: isFirstMove(sheet)
        ? 'Eerste zet moet startkolom H bevatten.'
        : 'Moet grenzen aan een bestaand kruisje.',
    };
  }
  return { valid: true };
}

export function computeScoresOnBoard(
  boardCells: EncoreBoardCell[][],
  sheet: EncoreSheet,
  rulesetOrVariant: EncoreRuleset | EncoreVariant,
  unusedTurns = 0,
  endedByColors = false,
) {
  const isV2 = rulesetOrVariant === 'keeropkeer2' || rulesetOrVariant === 'encore2';
  const isV3 = rulesetOrVariant === 'keeropkeer3';
  const isTreasure = rulesetOrVariant === 'treasure';

  const colors = ENCORE_COLORS.reduce((s, col) => s + (sheet.completedColors[col] ?? 0), 0);
  const cols = sheet.completedCols.reduce<number>((s, v) => s + (v ?? 0), 0);
  const rows = isV2
    ? sheet.completedRows.filter(Boolean).length * 5
    : isTreasure
      ? (sheet.rowPoints ?? []).reduce<number>((s, v) => s + (v ?? 0), 0)
      : 0;
  const hearts = isV2 ? sheet.colHeartBonus.reduce<number>((s, v) => s + (v ?? 0), 0) : 0;
  const jokers = isV3 ? 0 : sheet.jokersRemaining;
  const unusedSpecial = isV2 ? Math.max(0, sheet.specialUnlocked - sheet.specialUsed) * 2 : 0;

  let uncheckedStars = 0;
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (boardCells[r][c].hasStar && !sheet.checked[r][c]) uncheckedStars += 1;
    }
  }
  const starPenalty = isV3 ? 0 : uncheckedStars * -2;
  const earlyBonus = isV2 && endedByColors ? unusedTurns * 2 : 0;

  const treasurePoints = isTreasure ? sheet.treasurePoints ?? 0 : 0;
  const treasureSetBonus = isTreasure ? sheet.treasureSetBonus ?? 0 : 0;
  const chainBonusPoints = isTreasure ? sheet.chainBonusPoints ?? 0 : 0;
  const comboBonusPoints = isTreasure ? sheet.comboBonusPoints ?? 0 : 0;
  const mysteryBonusPoints = isTreasure ? sheet.mysteryBonusPoints ?? 0 : 0;

  const xTokensRemoved = sheet.xTokens.filter((t) => t.removed).length;
  const xTokensTotal = sheet.xTokens.length;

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
    treasurePoints,
    treasureSetBonus,
    chainBonusPoints,
    comboBonusPoints,
    mysteryBonusPoints,
    xTokensRemoved,
    xTokensTotal,
    total: isV3
      ? xTokensRemoved
      : colors +
        cols +
        rows +
        hearts +
        jokers +
        unusedSpecial +
        starPenalty +
        earlyBonus +
        treasurePoints +
        treasureSetBonus +
        chainBonusPoints +
        comboBonusPoints +
        mysteryBonusPoints,
  };
}

export function getSoloRank(
  score: number,
  rulesetOrVariant: EncoreRuleset | EncoreVariant,
): { stars: number; label: string } {
  if (rulesetOrVariant === 'classic') {
    if (score > 40) return { stars: 5, label: 'So there are super heroes!' };
    if (score >= 37) return { stars: 4, label: 'Do your friends call you The Brain?' };
    if (score >= 33) return { stars: 4, label: 'Professionele CrossQuest-speler!' };
    if (score >= 29) return { stars: 3, label: 'Uitstekend resultaat!' };
    if (score >= 25) return { stars: 3, label: 'Hopelijk zonder vals te spelen.' };
    if (score >= 21) return { stars: 3, label: 'Dat ging erg goed.' };
    if (score >= 17) return { stars: 2, label: 'Zeker niet je eerste keer.' };
    if (score >= 13) return { stars: 2, label: 'Netjes, de volgende keer nog beter!' };
    if (score >= 9) return { stars: 2, label: 'Was dat je eerste poging?' };
    if (score >= 5) return { stars: 1, label: 'Nog flink wat ruimte om te groeien.' };
    if (score >= 1) return { stars: 1, label: 'Blijf oefenen!' };
    return { stars: 0, label: 'Tijd voor een herkansing!' };
  }

  if (rulesetOrVariant === 'keeropkeer3') {
    // Score is X-tokens removed (0..10)
    if (score >= 10) return { stars: 5, label: 'Alle 10 X-fiches weggespeeld!' };
    if (score >= 8) return { stars: 4, label: 'Bijna meester!' };
    if (score >= 6) return { stars: 3, label: 'Sterke voortgang!' };
    if (score >= 4) return { stars: 2, label: 'Goed op weg!' };
    if (score >= 2) return { stars: 1, label: 'Blijf combineren!' };
    return { stars: 0, label: 'Probeer het nog eens!' };
  }

  if (rulesetOrVariant === 'treasure') {
    if (score >= 180) return { stars: 5, label: 'Legendarische schattenjager!' };
    if (score >= 130) return { stars: 5, label: 'Meester van de Chain Reactions!' };
    if (score >= 95) return { stars: 4, label: 'Fenomenaal gespeeld!' };
    if (score >= 65) return { stars: 3, label: 'Rijke buit!' };
    if (score >= 40) return { stars: 2, label: 'Goede expeditie!' };
    if (score >= 15) return { stars: 1, label: 'Eerste schatten gevonden!' };
    return { stars: 0, label: 'Op naar de volgende schattenjacht!' };
  }

  // CrossQuest 2
  if (score > 90) return { stars: 5, label: 'So there are super heroes!' };
  if (score >= 85) return { stars: 5, label: 'Do your friends call you The Brain?' };
  if (score >= 79) return { stars: 5, label: 'Professionele CrossQuest 2-speler!' };
  if (score >= 74) return { stars: 4, label: 'Uitstekend resultaat!' };
  if (score >= 70) return { stars: 4, label: 'Oefening baart kunst!' };
  if (score >= 66) return { stars: 3, label: 'Heel sterk gespeeld!' };
  if (score >= 60) return { stars: 3, label: 'Je wordt steeds beter!' };
  if (score >= 50) return { stars: 2, label: 'Goede vooruitgang.' };
  if (score >= 40) return { stars: 2, label: 'Je krijgt de smaak te pakken.' };
  if (score >= 30) return { stars: 1, label: 'Niet slecht!' };
  if (score >= 20) return { stars: 1, label: 'Nog wat meer oefening.' };
  return { stars: 0, label: 'Blijf proberen!' };
}

export function getColorCountChecked(
  boardCells: EncoreBoardCell[][],
  sheet: EncoreSheet,
  color: EncoreColor,
): number {
  let count = 0;
  for (let r = 0; r < ENCORE_ROWS; r++) {
    for (let c = 0; c < ENCORE_COLS; c++) {
      if (boardCells[r][c].color === color && sheet.checked[r][c]) count += 1;
    }
  }
  return count;
}
