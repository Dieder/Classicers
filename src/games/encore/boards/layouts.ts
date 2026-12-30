import { ENCORE_COLS, ENCORE_ROWS, getLevelConfig } from '../config/levels';
import type {
  EncoreBoardCell,
  EncoreBoardData,
  EncoreBoardLayoutConfig,
  EncoreColor,
  EncoreLevelId,
} from '../types';

const COLOR_CHAR_MAP: Record<string, EncoreColor> = {
  G: 'green',
  Y: 'yellow',
  B: 'blue',
  P: 'pink',
  O: 'orange',
};

/**
 * 7 distinct, rule-separated 15×7 scorecard layouts (exact 21 cells of each color per board!).
 * L1–L3 are directly inspired by the 3 attached Encore! score sheets;
 * L4–L7 progressively diversify shapes, fragmentation, and special symbol placement.
 */
export const ENCORE_BOARD_LAYOUTS: EncoreBoardLayoutConfig[] = [
  // Level 1: Classic (Keer op Keer 1) — inspired by Sheet 1, approachable contiguous regions
  {
    id: 'level-1-classic',
    levelId: 1,
    ruleset: 'classic',
    rows: [
      'YYGGGBYBPPGOOYY',
      'OGGYYBBOOPPPYYG',
      'OOGYBBBPPOOOYGG',
      'BBPPYGGGPPBBBOO',
      'BPPYYGGBBPOOGGG',
      'YYOOYPPBBGGOBBB',
      'OOPPYYGOOBPPYYP',
    ],
    stars: [
      [0, 0], [0, 6], [0, 8],
      [1, 11], [1, 14],
      [2, 4],
      [3, 5], [3, 7],
      [4, 9],
      [5, 2], [5, 10], [5, 12],
      [6, 1], [6, 3], [6, 13],
    ],
    goldenDice: [],
    diamonds: [],
    intersections: [],
  },

  // Level 2: Advanced (Keer op Keer 1) — inspired by Sheet 2, more fragmented color blocks
  {
    id: 'level-2-advanced',
    levelId: 2,
    ruleset: 'classic',
    rows: [
      'POGGBBBPPYGOOYY',
      'OOYYGGOBBPPGGYY',
      'BBOYYOOPPPBGGGP',
      'PPBGGOOYBBYYPGO',
      'PPBGGYYOBBPPYYO',
      'GGYYBBPOOGGYBPP',
      'BYOOOBBPPYGOOBG',
    ],
    // adjust counts carefully via verification script right after writing
    stars: [
      [0, 5], [0, 10],
      [1, 1], [1, 4], [1, 6], [1, 11], [1, 14],
      [2, 2], [2, 13],
      [3, 0], [3, 3],
      [4, 7], [4, 12],
      [5, 9],
      [6, 8],
    ],
    goldenDice: [],
    diamonds: [],
    intersections: [],
  },

  // Level 3: Special Dice (Keer op Keer 2) — inspired by Sheet 3 + Golden Dice
  {
    id: 'level-3-special-dice',
    levelId: 3,
    ruleset: 'keeropkeer2',
    rows: [
      'GGOOPBBBPPYYYOO',
      'GGGOYYBBPPYOPOG',
      'YYPPYYBBPPGGGGG',
      'YBBBYYOOYYPPBBO',
      'OBBGGGGOYYPPBBO',
      'OOBGGPPOOYYBGGG',
      'OOPPPPPOOYBBBYG',
    ],
    stars: [
      [0, 2], [0, 9], [0, 13],
      [1, 5], [1, 11],
      [2, 0], [2, 8], [2, 14],
      [3, 3], [3, 10],
      [4, 6], [4, 13],
      [5, 1], [5, 7],
      [6, 4],
    ],
    goldenDice: [
      [0, 7], [1, 2], [2, 11], [4, 4], [5, 10], [6, 13],
    ],
    diamonds: [],
    intersections: [],
  },

  // Level 4: Bonus Challenge (Keer op Keer 2) — diagonal ribbons + strategic golden dice
  {
    id: 'level-4-bonus-challenge',
    levelId: 4,
    ruleset: 'keeropkeer2',
    rows: [
      'GGGBBBPPPYYYOOO',
      'GGBBBPPPYYYOOOG',
      'GBBBPPPYYYOOOGG',
      'BBBPPPYYYOOOGGG',
      'BBPPPYYYOOOGGGB',
      'BPPPYYYOOOGGGBB',
      'PPPYYYOOOGGGBBB',
    ],
    stars: [
      [0, 1], [0, 7], [0, 13],
      [1, 4], [1, 10],
      [2, 0], [2, 6], [2, 12],
      [3, 3], [3, 9],
      [4, 5], [4, 14],
      [5, 2], [5, 11],
      [6, 8],
    ],
    goldenDice: [
      [0, 7], [1, 12], [2, 3], [3, 7], [4, 10], [5, 1],
    ],
    diamonds: [],
    intersections: [],
  },

  // Level 5: X Challenge (Keer op Keer 3) — no golden dice, adds Diamonds
  {
    id: 'level-5-x-challenge',
    levelId: 5,
    ruleset: 'keeropkeer3',
    rows: [
      'GYYBPPGOBBYYGPP',
      'GGBPBOGYYBPPGOO',
      'OOYBGGPPYOOBBGY',
      'BPGYYOOBGPYOOBP',
      'BBGOOYPPBGGYYOO',
      'PPBGGYYOOBBPPGY',
      'YYOOBBPPGGYOBPG',
    ],
    stars: [
      [0, 3], [0, 9], [0, 14],
      [1, 1], [1, 6],
      [2, 4], [2, 11],
      [3, 0], [3, 7], [3, 13],
      [4, 5], [4, 10],
      [5, 2], [5, 12],
      [6, 8],
    ],
    goldenDice: [],
    diamonds: [
      [0, 7], [1, 4], [1, 11], [2, 8], [3, 3], [4, 12], [5, 6], [6, 9],
    ],
    intersections: [],
  },

  // Level 6: Master Challenge (Keer op Keer 3) — Diamonds + Intersections I, II, III
  {
    id: 'level-6-master-challenge',
    levelId: 6,
    ruleset: 'keeropkeer3',
    rows: [
      'BGPOGGYYPPBBOOG',
      'OGGBBPPYYOOGGYB',
      'PYYPOGGBBPPYYOO',
      'GGBBYYOOPPGGBBY',
      'OOYPPBGGYOOYPPB',
      'BBPPGGYYOOBBPPG',
      'YYOOBBGPPYYOOBG',
    ],
    stars: [
      [0, 1], [0, 7], [0, 13],
      [1, 4], [1, 10],
      [2, 2], [2, 8], [2, 14],
      [3, 5], [3, 11],
      [4, 0], [4, 6],
      [5, 3], [5, 9],
      [6, 12],
    ],
    goldenDice: [],
    diamonds: [
      [0, 6], [1, 12], [2, 5], [3, 8], [4, 2], [4, 10], [5, 7], [6, 11],
    ],
    intersections: [
      { id: 'I-1', row: 1, col: 3, category: 'I' },
      { id: 'I-2', row: 4, col: 10, category: 'I' },
      { id: 'II-1', row: 1, col: 9, category: 'II' },
      { id: 'II-2', row: 3, col: 5, category: 'II' },
      { id: 'III-1', row: 2, col: 7, category: 'III' },
      { id: 'III-2', row: 4, col: 2, category: 'III' },
    ],
  },

  // Level 7: Ultimate Challenge (Keer op Keer 3) — toughest mosaic with full v3 mechanics
  {
    id: 'level-7-ultimate-challenge',
    levelId: 7,
    ruleset: 'keeropkeer3',
    rows: [
      'GYBOGOYBPGOYBPG',
      'OBYPGOBYPGOBYPG',
      'PYOGBPYOGBPYOGB',
      'BPGOYBPGOYBPGOY',
      'YOBGPPOYBGPPOYB',
      'OGPBYOGPBYOGPBY',
      'GPBYOGPBYOGPBYO',
    ],
    stars: [
      [0, 2], [0, 8], [0, 14],
      [1, 0], [1, 6], [1, 11],
      [2, 3], [2, 9],
      [3, 1], [3, 7], [3, 13],
      [4, 4], [4, 10],
      [5, 5], [6, 12],
    ],
    goldenDice: [],
    diamonds: [
      [0, 7], [1, 3], [1, 10], [2, 12], [3, 5], [4, 8], [5, 2], [6, 9],
    ],
    intersections: [
      { id: 'I-1', row: 0, col: 2, category: 'I' },
      { id: 'I-2', row: 4, col: 11, category: 'I' },
      { id: 'II-1', row: 1, col: 6, category: 'II' },
      { id: 'II-2', row: 4, col: 5, category: 'II' },
      { id: 'III-1', row: 2, col: 9, category: 'III' },
      { id: 'III-2', row: 3, col: 1, category: 'III' },
    ],
  },
];

export function buildBoardFromLayout(layout: EncoreBoardLayoutConfig): EncoreBoardData {
  const starSet = new Set(layout.stars.map(([r, c]) => `${r},${c}`));
  const goldenSet = new Set(layout.goldenDice.map(([r, c]) => `${r},${c}`));
  const diamondSet = new Set(layout.diamonds.map(([r, c]) => `${r},${c}`));

  const cells: EncoreBoardCell[][] = Array.from({ length: ENCORE_ROWS }, (_, r) => {
    const rowStr = layout.rows[r] ?? '';
    return Array.from({ length: ENCORE_COLS }, (__, c) => {
      const ch = rowStr[c] ?? 'G';
      return {
        row: r,
        col: c,
        color: COLOR_CHAR_MAP[ch] ?? 'green',
        hasStar: starSet.has(`${r},${c}`),
        hasGoldenDie: goldenSet.has(`${r},${c}`),
        hasDiamond: diamondSet.has(`${r},${c}`),
      };
    });
  });

  return {
    layoutId: layout.id,
    levelId: layout.levelId,
    ruleset: layout.ruleset,
    seed: null,
    randomized: false,
    cells,
    intersections: layout.intersections.map((i) => ({ ...i })),
  };
}

export function getPresetBoardForLevel(levelId: EncoreLevelId): EncoreBoardData {
  const level = getLevelConfig(levelId);
  const layout = ENCORE_BOARD_LAYOUTS.find((l) => l.levelId === level.id) ?? ENCORE_BOARD_LAYOUTS[0];
  return buildBoardFromLayout(layout);
}
