import type {
  Direction,
  EdgeType,
  ExpansionId,
  FieldHalfEdge,
  FieldSegmentDef,
  TileDef,
  TradeGood,
} from './types';

function f(
  id: number,
  halfEdges: FieldHalfEdge[],
  adjacentCities: number[],
  anchor: [number, number],
): FieldSegmentDef {
  return { id, halfEdges, adjacentCities, anchor };
}

/**
 * Complete Carcassonne Big Box tile definitions faithfully modeled from pp. 22–23.
 * Edge order: [North (0), East (1), South (2), West (3)]
 * Field half-edges: 0:N-L, 1:N-R, 2:E-T, 3:E-B, 4:S-R, 5:S-L, 6:W-B, 7:W-T
 */
export const BASE_TILES: TileDef[] = [
  // V3-A (x2): Monastery with road going South
  {
    id: 'base_A',
    code: 'V3-A',
    count: 2,
    source: 'base',
    edges: ['field', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'monastery', anchor: [50, 82] }],
    fields: [f(0, [0, 1, 2, 3, 4, 5, 6, 7], [], [20, 22])],
    monastery: true,
  },
  // V3-B (x4): Monastery surrounded by field
  {
    id: 'base_B',
    code: 'V3-B',
    count: 4,
    source: 'base',
    edges: ['field', 'field', 'field', 'field'],
    cities: [],
    roads: [],
    fields: [f(0, [0, 1, 2, 3, 4, 5, 6, 7], [], [20, 22])],
    monastery: true,
  },
  // V3-C (x1): Full 4-edge city with coat of arms
  {
    id: 'base_C',
    code: 'V3-C',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'city', 'city'],
    cities: [{ id: 0, edges: [0, 1, 2, 3], shields: 1, anchor: [50, 50] }],
    roads: [],
    fields: [],
  },
  // V3-D (x4): City on N, straight road E-W (1 is the Start Tile!)
  {
    id: 'base_D',
    code: 'V3-D',
    count: 3,
    source: 'base',
    edges: ['city', 'road', 'field', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 52] }],
    fields: [
      f(0, [2, 7], [0], [22, 36]),
      f(1, [3, 4, 5, 6], [], [50, 78]),
    ],
  },
  // Dedicated starting tile (dark back, V3-D layout)
  {
    id: 'start_D',
    code: 'V3-D*',
    count: 1,
    source: 'base',
    isStartTile: true,
    edges: ['city', 'road', 'field', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 52] }],
    fields: [
      f(0, [2, 7], [0], [22, 36]),
      f(1, [3, 4, 5, 6], [], [50, 78]),
    ],
  },
  // V3-E (x5): City on N, open field (includes Garden variants for Abbot)
  {
    id: 'base_E',
    code: 'V3-E',
    count: 3,
    source: 'base',
    edges: ['city', 'field', 'field', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5, 6, 7], [0], [50, 68])],
  },
  {
    id: 'base_E_g',
    code: 'V3-E(G)',
    count: 2,
    source: 'base',
    edges: ['city', 'field', 'field', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5, 6, 7], [0], [24, 68])],
    garden: true,
  },
  // V3-F (x2): Horizontal city bridge E-W with shield, separated fields N & S
  {
    id: 'base_F',
    code: 'V3-F',
    count: 2,
    source: 'base',
    edges: ['field', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [1, 3], shields: 1, anchor: [50, 50] }],
    roads: [],
    fields: [
      f(0, [0, 1], [0], [50, 16]),
      f(1, [4, 5], [0], [50, 84]),
    ],
  },
  // V3-G (x1): Vertical city bridge N-S, separated fields E & W
  {
    id: 'base_G',
    code: 'V3-G',
    count: 1,
    source: 'base',
    edges: ['city', 'field', 'city', 'field'],
    cities: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    roads: [],
    fields: [
      f(0, [2, 3], [0], [84, 50]),
      f(1, [6, 7], [0], [16, 50]),
    ],
  },
  // V3-H (x3): Two separate city arcs on E & W
  {
    id: 'base_H',
    code: 'V3-H',
    count: 2,
    source: 'base',
    edges: ['field', 'city', 'field', 'city'],
    cities: [
      { id: 0, edges: [1], anchor: [86, 50] },
      { id: 1, edges: [3], anchor: [14, 50] },
    ],
    roads: [],
    fields: [f(0, [0, 1, 4, 5], [0, 1], [50, 50])],
  },
  {
    id: 'base_H_g',
    code: 'V3-H(G)',
    count: 1,
    source: 'base',
    edges: ['field', 'city', 'field', 'city'],
    cities: [
      { id: 0, edges: [1], anchor: [86, 50] },
      { id: 1, edges: [3], anchor: [14, 50] },
    ],
    roads: [],
    fields: [f(0, [0, 1, 4, 5], [0, 1], [50, 22])],
    garden: true,
  },
  // V3-I (x2): Two separate city arcs on N & E
  {
    id: 'base_I',
    code: 'V3-I',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'field', 'field'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 14] },
      { id: 1, edges: [1], anchor: [86, 50] },
    ],
    roads: [],
    fields: [f(0, [4, 5, 6, 7], [0, 1], [32, 68])],
  },
  {
    id: 'base_I_g',
    code: 'V3-I(G)',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'field', 'field'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 14] },
      { id: 1, edges: [1], anchor: [86, 50] },
    ],
    roads: [],
    fields: [f(0, [4, 5, 6, 7], [0, 1], [22, 68])],
    garden: true,
  },
  // V3-J (x3): City N, road curving E-S
  {
    id: 'base_J',
    code: 'V3-J',
    count: 3,
    source: 'base',
    edges: ['city', 'road', 'road', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [
      f(0, [2, 5, 6, 7], [0], [28, 56]),
      f(1, [3, 4], [], [84, 84]),
    ],
  },
  // V3-K (x3): City N, road curving S-W
  {
    id: 'base_K',
    code: 'V3-K',
    count: 3,
    source: 'base',
    edges: ['city', 'field', 'road', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [2, 3], anchor: [34, 66] }],
    fields: [
      f(0, [2, 3, 4, 7], [0], [72, 56]),
      f(1, [5, 6], [], [16, 84]),
    ],
  },
  // V3-L (x3): City N, 3 roads E, S, W meeting at village
  {
    id: 'base_L',
    code: 'V3-L',
    count: 3,
    source: 'base',
    edges: ['city', 'road', 'road', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [
      { id: 0, edges: [1], endsInTile: true, terminal: 'village', anchor: [80, 56] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 82] },
      { id: 2, edges: [3], endsInTile: true, terminal: 'village', anchor: [20, 56] },
    ],
    fields: [
      f(0, [2, 7], [0], [24, 34]),
      f(1, [3, 4], [], [78, 80]),
      f(2, [5, 6], [], [22, 80]),
    ],
    hasVillage: true,
  },
  // V3-M (x2): Corner city N-W with shield
  {
    id: 'base_M',
    code: 'V3-M',
    count: 1,
    source: 'base',
    edges: ['city', 'field', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 3], shields: 1, anchor: [28, 28] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [72, 72])],
  },
  {
    id: 'base_M_g',
    code: 'V3-M(G)',
    count: 1,
    source: 'base',
    edges: ['city', 'field', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 3], shields: 1, anchor: [28, 28] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [78, 30])],
    garden: true,
  },
  // V3-N (x3): Corner city N-W without shield
  {
    id: 'base_N',
    code: 'V3-N',
    count: 2,
    source: 'base',
    edges: ['city', 'field', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [28, 28] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [72, 72])],
  },
  {
    id: 'base_N_g',
    code: 'V3-N(G)',
    count: 1,
    source: 'base',
    edges: ['city', 'field', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [28, 28] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [78, 30])],
    garden: true,
  },
  // V3-O (x2): Corner city N-W with shield + road curving E-S
  {
    id: 'base_O',
    code: 'V3-O',
    count: 2,
    source: 'base',
    edges: ['city', 'road', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 3], shields: 1, anchor: [26, 26] }],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [
      f(0, [2, 5], [0], [50, 50]),
      f(1, [3, 4], [], [84, 84]),
    ],
  },
  // V3-P (x3): Corner city N-W without shield + road curving E-S
  {
    id: 'base_P',
    code: 'V3-P',
    count: 3,
    source: 'base',
    edges: ['city', 'road', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [26, 26] }],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [
      f(0, [2, 5], [0], [50, 50]),
      f(1, [3, 4], [], [84, 84]),
    ],
  },
  // V3-Q (x1): 3-edge city N-E-W with shield
  {
    id: 'base_Q',
    code: 'V3-Q',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], shields: 1, anchor: [50, 38] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  // V3-R (x3): 3-edge city N-E-W without shield
  {
    id: 'base_R',
    code: 'V3-R',
    count: 2,
    source: 'base',
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], anchor: [50, 38] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'base_R_g',
    code: 'V3-R(G)',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], anchor: [50, 38] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [22, 86])],
    garden: true,
  },
  // V3-S (x2): 3-edge city N-E-W with shield + road S into city
  {
    id: 'base_S',
    code: 'V3-S',
    count: 2,
    source: 'base',
    edges: ['city', 'city', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], shields: 1, anchor: [50, 34] }],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'city', anchor: [50, 84] }],
    fields: [
      f(0, [4], [0], [74, 84]),
      f(1, [5], [0], [26, 84]),
    ],
  },
  // V3-T (x1): 3-edge city N-E-W + road S into city
  {
    id: 'base_T',
    code: 'V3-T',
    count: 1,
    source: 'base',
    edges: ['city', 'city', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], anchor: [50, 34] }],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'city', anchor: [50, 84] }],
    fields: [
      f(0, [4], [0], [74, 84]),
      f(1, [5], [0], [26, 84]),
    ],
  },
  // V3-U (x8): Straight road N-S
  {
    id: 'base_U',
    code: 'V3-U',
    count: 7,
    source: 'base',
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    fields: [
      f(0, [1, 2, 3, 4], [], [78, 50]),
      f(1, [0, 5, 6, 7], [], [22, 50]),
    ],
  },
  {
    id: 'base_U_g',
    code: 'V3-U(G)',
    count: 1,
    source: 'base',
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    fields: [
      f(0, [1, 2, 3, 4], [], [78, 24]),
      f(1, [0, 5, 6, 7], [], [22, 50]),
    ],
    garden: true,
  },
  // V3-V (x9): Curved road S-W
  {
    id: 'base_V',
    code: 'V3-V',
    count: 8,
    source: 'base',
    edges: ['field', 'field', 'road', 'road'],
    cities: [],
    roads: [{ id: 0, edges: [2, 3], anchor: [36, 64] }],
    fields: [
      f(0, [0, 1, 2, 3, 4, 7], [], [72, 28]),
      f(1, [5, 6], [], [16, 84]),
    ],
  },
  {
    id: 'base_V_g',
    code: 'V3-V(G)',
    count: 1,
    source: 'base',
    edges: ['field', 'field', 'road', 'road'],
    cities: [],
    roads: [{ id: 0, edges: [2, 3], anchor: [36, 64] }],
    fields: [
      f(0, [0, 1, 2, 3, 4, 7], [], [76, 22]),
      f(1, [5, 6], [], [16, 84]),
    ],
    garden: true,
  },
  // V3-W (x4): 3-way village road E-S-W
  {
    id: 'base_W',
    code: 'V3-W',
    count: 4,
    source: 'base',
    edges: ['field', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [1], endsInTile: true, terminal: 'village', anchor: [80, 50] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 80] },
      { id: 2, edges: [3], endsInTile: true, terminal: 'village', anchor: [20, 50] },
    ],
    fields: [
      f(0, [0, 1, 2, 7], [], [50, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [20, 80]),
    ],
    hasVillage: true,
  },
  // V3-X (x1): 4-way village crossroads N-E-S-W
  {
    id: 'base_X',
    code: 'V3-X',
    count: 1,
    source: 'base',
    edges: ['road', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [0], endsInTile: true, terminal: 'village', anchor: [50, 20] },
      { id: 1, edges: [1], endsInTile: true, terminal: 'village', anchor: [80, 50] },
      { id: 2, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 80] },
      { id: 3, edges: [3], endsInTile: true, terminal: 'village', anchor: [20, 50] },
    ],
    fields: [
      f(0, [1, 2], [], [80, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [20, 80]),
      f(3, [7, 0], [], [20, 20]),
    ],
    hasVillage: true,
  },
];

// ==================== THE RIVER (12 tiles, p. 22) ====================
export const RIVER_TILES: TileDef[] = [
  {
    id: 'river_F1',
    code: 'V3-F1',
    count: 1,
    source: 'river',
    riverStart: true,
    edges: ['field', 'field', 'river', 'field'],
    cities: [],
    roads: [],
    fields: [f(0, [0, 1, 2, 3, 4, 5, 6, 7], [], [22, 26])],
  },
  {
    id: 'river_F2',
    code: 'V3-F2',
    count: 1,
    source: 'river',
    edges: ['river', 'field', 'river', 'field'],
    cities: [],
    roads: [],
    fields: [
      f(0, [1, 2, 3, 4], [], [78, 50]),
      f(1, [0, 5, 6, 7], [], [22, 50]),
    ],
  },
  {
    id: 'river_F3',
    code: 'V3-F3',
    count: 1,
    source: 'river',
    edges: ['river', 'river', 'field', 'field'],
    cities: [],
    roads: [],
    fields: [
      f(0, [1, 2], [], [82, 18]),
      f(1, [0, 3, 4, 5, 6, 7], [], [28, 72]),
    ],
  },
  {
    id: 'river_F4',
    code: 'V3-F4',
    count: 1,
    source: 'river',
    edges: ['city', 'river', 'city', 'river'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 14] },
      { id: 1, edges: [2], anchor: [50, 86] },
    ],
    roads: [],
    fields: [
      f(0, [2, 7], [0], [26, 34]),
      f(1, [3, 6], [1], [74, 66]),
    ],
  },
  {
    id: 'river_F5',
    code: 'V3-F5',
    count: 1,
    source: 'river',
    hasBridge: true,
    edges: ['river', 'road', 'river', 'road'],
    cities: [],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 50] }],
    fields: [
      f(0, [0, 7], [], [20, 20]),
      f(1, [1, 2], [], [80, 20]),
      f(2, [3, 4], [], [80, 80]),
      f(3, [5, 6], [], [20, 80]),
    ],
  },
  {
    id: 'river_F6',
    code: 'V3-F6',
    count: 1,
    source: 'river',
    edges: ['river', 'field', 'river', 'field'],
    cities: [],
    roads: [],
    fields: [
      f(0, [1, 2, 3, 4], [], [82, 50]),
      f(1, [0, 5, 6, 7], [], [18, 50]),
    ],
  },
  {
    id: 'river_F7',
    code: 'V3-F7',
    count: 1,
    source: 'river',
    edges: ['river', 'river', 'field', 'field'],
    cities: [],
    roads: [],
    fields: [
      f(0, [1, 2], [], [82, 18]),
      f(1, [0, 3, 4, 5, 6, 7], [], [28, 72]),
    ],
  },
  {
    id: 'river_F8',
    code: 'V3-F8',
    count: 1,
    source: 'river',
    edges: ['road', 'river', 'field', 'river'],
    cities: [],
    roads: [{ id: 0, edges: [0], endsInTile: true, terminal: 'monastery', anchor: [50, 16] }],
    fields: [
      f(0, [1, 2], [], [80, 20]),
      f(1, [0, 7], [], [20, 20]),
      f(2, [3, 4, 5, 6], [], [50, 82]),
    ],
    monastery: true,
  },
  {
    id: 'river_F9',
    code: 'V3-F9',
    count: 1,
    source: 'river',
    edges: ['road', 'river', 'road', 'river'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    fields: [
      f(0, [1, 2], [], [80, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [20, 80]),
      f(3, [7, 0], [], [20, 20]),
    ],
    hasBridge: true,
  },
  {
    id: 'river_F10',
    code: 'V3-F10',
    count: 1,
    source: 'river',
    garden: true,
    edges: ['river', 'city', 'river', 'field'],
    cities: [{ id: 0, edges: [1], anchor: [86, 50] }],
    roads: [],
    fields: [
      f(0, [1, 4], [0], [66, 24]),
      f(1, [0, 5, 6, 7], [], [20, 50]),
    ],
  },
  {
    id: 'river_F11',
    code: 'V3-F11',
    count: 1,
    source: 'river',
    edges: ['city', 'river', 'river', 'city'],
    cities: [{ id: 0, edges: [0, 3], shields: 1, anchor: [24, 24] }],
    roads: [],
    fields: [
      f(0, [2, 5], [0], [54, 54]),
      f(1, [3, 4], [], [82, 82]),
    ],
  },
  {
    id: 'river_F12',
    code: 'V3-F12',
    count: 1,
    source: 'river',
    riverEnd: true,
    edges: ['river', 'field', 'field', 'field'],
    cities: [],
    roads: [],
    fields: [f(0, [1, 2, 3, 4, 5, 6, 7, 0], [], [50, 80])],
  },
];

// ==================== INNS & CATHEDRALS (18 tiles, p. 22) ====================
export const INNS_TILES: TileDef[] = [
  // EA: Monastery with road E & W? (p. 22: road with inn)
  {
    id: 'inns_EA',
    code: 'V3-EA',
    count: 1,
    source: 'inns',
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], inn: true, anchor: [50, 50] }],
    fields: [
      f(0, [1, 2, 3, 4], [], [78, 50]),
      f(1, [0, 5, 6, 7], [], [22, 50]),
    ],
  },
  // EB: City N, garden below
  {
    id: 'inns_EB',
    code: 'V3-EB',
    count: 1,
    source: 'inns',
    garden: true,
    edges: ['city', 'city', 'city', 'city'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 14] },
      { id: 1, edges: [1], anchor: [86, 50] },
      { id: 2, edges: [2], anchor: [50, 86] },
      { id: 3, edges: [3], anchor: [14, 50] },
    ],
    roads: [],
    fields: [f(0, [], [0, 1, 2, 3], [26, 26])],
  },
  // EC: 3-edge city N-E-W + shield + small field S
  {
    id: 'inns_EC',
    code: 'V3-EC',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], shields: 1, anchor: [50, 38] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  // ED: City N-E corner + road S-W?
  {
    id: 'inns_ED',
    code: 'V3-ED',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'road', 'field'],
    cities: [{ id: 0, edges: [0, 1], anchor: [72, 28] }],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 80] }],
    fields: [f(0, [4, 5, 6, 7], [0], [28, 66])],
  },
  // EE: Corner city N-W + road E-S with INN
  {
    id: 'inns_EE',
    code: 'V3-EE',
    count: 1,
    source: 'inns',
    edges: ['city', 'road', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [24, 24] }],
    roads: [{ id: 0, edges: [1, 2], inn: true, anchor: [66, 66] }],
    fields: [
      f(0, [2, 5], [0], [48, 52]),
      f(1, [3, 4], [], [84, 84]),
    ],
  },
  // EF: City E-W bridge + road N-S? No, EF has curved road S-W + INN
  {
    id: 'inns_EF',
    code: 'V3-EF',
    count: 1,
    source: 'inns',
    edges: ['city', 'field', 'road', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [2, 3], inn: true, anchor: [34, 66] }],
    fields: [
      f(0, [2, 3, 4, 7], [0], [74, 52]),
      f(1, [5, 6], [], [16, 84]),
    ],
  },
  // EG: City N-E-S (3 sides) + road W
  {
    id: 'inns_EG',
    code: 'V3-EG',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'city', 'road'],
    cities: [{ id: 0, edges: [0, 1, 2], shields: 1, anchor: [64, 50] }],
    roads: [{ id: 0, edges: [3], endsInTile: true, terminal: 'city', anchor: [16, 50] }],
    fields: [
      f(0, [7], [0], [18, 26]),
      f(1, [6], [0], [18, 74]),
    ],
  },
  // EH: Two opposite cities N-S, garden between
  {
    id: 'inns_EH',
    code: 'V3-EH',
    count: 1,
    source: 'inns',
    garden: true,
    edges: ['city', 'field', 'city', 'field'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 14] },
      { id: 1, edges: [2], anchor: [50, 86] },
    ],
    roads: [],
    fields: [f(0, [2, 3, 6, 7], [0, 1], [22, 50])],
  },
  // EI: City N-S with shield, road E-W? -> Actually straight road across field w/ Inn
  {
    id: 'inns_EI',
    code: 'V3-EI',
    count: 1,
    source: 'inns',
    edges: ['city', 'road', 'field', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 3], inn: true, anchor: [50, 54] }],
    fields: [
      f(0, [2, 7], [0], [22, 34]),
      f(1, [3, 4, 5, 6], [], [50, 82]),
    ],
  },
  // EJ: Curved road with INN (N-E)
  {
    id: 'inns_EJ',
    code: 'V3-EJ',
    count: 1,
    source: 'inns',
    edges: ['road', 'road', 'field', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 1], inn: true, anchor: [66, 34] }],
    fields: [
      f(0, [1, 2], [], [84, 16]),
      f(1, [0, 3, 4, 5, 6, 7], [], [30, 70]),
    ],
  },
  // EKa: CATHEDRAL 1 (4-edge city)
  {
    id: 'inns_EKa',
    code: 'V3-EKa',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'city', 'city'],
    cities: [{ id: 0, edges: [0, 1, 2, 3], cathedral: true, anchor: [50, 50] }],
    roads: [],
    fields: [],
  },
  // EKb: CATHEDRAL 2 (4-edge city)
  {
    id: 'inns_EKb',
    code: 'V3-EKb',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'city', 'city'],
    cities: [{ id: 0, edges: [0, 1, 2, 3], cathedral: true, anchor: [50, 50] }],
    roads: [],
    fields: [],
  },
  // EL: Monastery splitting road N-S (2 separate roads)
  {
    id: 'inns_EL',
    code: 'V3-EL',
    count: 1,
    source: 'inns',
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [
      { id: 0, edges: [0], endsInTile: true, terminal: 'monastery', anchor: [50, 16] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'monastery', anchor: [50, 84] },
    ],
    fields: [
      f(0, [1, 2, 3, 4], [], [80, 50]),
      f(1, [0, 5, 6, 7], [], [20, 50]),
    ],
    monastery: true,
  },
  // EM: Straight road E-W with INN + city arc S
  {
    id: 'inns_EM',
    code: 'V3-EM',
    count: 1,
    source: 'inns',
    edges: ['field', 'road', 'city', 'road'],
    cities: [{ id: 0, edges: [2], anchor: [50, 86] }],
    roads: [{ id: 0, edges: [1, 3], inn: true, anchor: [50, 48] }],
    fields: [
      f(0, [0, 1, 2, 7], [], [50, 20]),
      f(1, [3, 6], [0], [22, 66]),
    ],
  },
  // EN: 3-way road with INN on E-W segment (p. 11 clarification!)
  {
    id: 'inns_EN',
    code: 'V3-EN',
    count: 1,
    source: 'inns',
    edges: ['field', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [1, 3], inn: true, anchor: [50, 48] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 82] },
    ],
    fields: [
      f(0, [0, 1, 2, 7], [], [50, 20]),
      f(1, [3, 4], [], [78, 80]),
      f(2, [5, 6], [], [22, 80]),
    ],
    hasVillage: true,
  },
  // EO: 4-way road (2 pairs, curved)
  {
    id: 'inns_EO',
    code: 'V3-EO',
    count: 1,
    source: 'inns',
    edges: ['road', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [0, 1], anchor: [66, 34] },
      { id: 1, edges: [2, 3], anchor: [34, 66] },
    ],
    fields: [
      f(0, [1, 2], [], [84, 16]),
      f(1, [0, 3, 4, 7], [], [50, 50]),
      f(2, [5, 6], [], [16, 84]),
    ],
  },
  // EP: 3-edge city N-E-S + field W
  {
    id: 'inns_EP',
    code: 'V3-EP',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'city', 'field'],
    cities: [{ id: 0, edges: [0, 1, 2], anchor: [62, 50] }],
    roads: [],
    fields: [f(0, [6, 7], [0], [16, 50])],
  },
  // EQ: City N + City E + City W (connected) + small road S
  {
    id: 'inns_EQ',
    code: 'V3-EQ',
    count: 1,
    source: 'inns',
    edges: ['city', 'city', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], shields: 1, anchor: [50, 36] }],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'city', anchor: [50, 82] }],
    fields: [
      f(0, [4], [0], [74, 82]),
      f(1, [5], [0], [26, 82]),
    ],
  },
];

// Helper to keep Traders & Builders definitions super clean (9 Wine, 6 Grain, 5 Cloth = 20 goods tokens!)
function goodCity(
  id: number,
  edges: Direction[],
  goods: TradeGood[],
  anchor: [number, number],
  shields = 0,
) {
  return { id, edges, goods, shields, anchor };
}

// ==================== TRADERS & BUILDERS (24 tiles, p. 23) ====================
export const TRADERS_TILES: TileDef[] = [
  // 9 Wine tiles
  {
    id: 'traders_HA',
    code: 'V3-HA',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'field', 'city'],
    cities: [goodCity(0, [0, 3], ['wine'], [28, 28])],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [70, 70])],
  },
  {
    id: 'traders_HB',
    code: 'V3-HB',
    count: 1,
    source: 'traders',
    edges: ['city', 'road', 'road', 'city'],
    cities: [goodCity(0, [0, 3], ['wine'], [28, 28])],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [f(0, [2, 5], [0], [48, 52]), f(1, [3, 4], [], [84, 84])],
  },
  {
    id: 'traders_HC',
    code: 'V3-HC',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'field', 'field'],
    cities: [goodCity(0, [0, 1], ['wine'], [72, 28])],
    roads: [],
    fields: [f(0, [4, 5, 6, 7], [0], [28, 72])],
  },
  {
    id: 'traders_HD',
    code: 'V3-HD',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'field', 'city'],
    cities: [goodCity(0, [0, 1, 3], ['wine'], [50, 36])],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'traders_HE',
    code: 'V3-HE',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'city', 'field'],
    cities: [goodCity(0, [0, 1, 2], ['wine'], [62, 50])],
    roads: [],
    fields: [f(0, [6, 7], [0], [16, 50])],
  },
  {
    id: 'traders_HF',
    code: 'V3-HF',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'road', 'city'],
    cities: [goodCity(0, [0, 1, 3], ['wine'], [50, 34])],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'city', anchor: [50, 84] }],
    fields: [f(0, [4], [0], [74, 82]), f(1, [5], [0], [26, 82])],
  },
  {
    id: 'traders_HG',
    code: 'V3-HG',
    count: 1,
    source: 'traders',
    edges: ['city', 'road', 'city', 'road'],
    cities: [
      goodCity(0, [0], ['wine'], [50, 14]),
      { id: 1, edges: [2], anchor: [50, 86] },
    ],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 50] }],
    fields: [f(0, [2, 7], [0], [20, 36]), f(1, [3, 6], [1], [80, 64])],
  },
  {
    id: 'traders_HH',
    code: 'V3-HH',
    count: 1,
    source: 'traders',
    edges: ['field', 'city', 'field', 'city'],
    cities: [goodCity(0, [1, 3], ['wine'], [50, 50])],
    roads: [],
    fields: [f(0, [0, 1], [0], [50, 16]), f(1, [4, 5], [0], [50, 84])],
  },
  {
    id: 'traders_HI',
    code: 'V3-HI',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'city', 'field'],
    cities: [goodCity(0, [0, 2], ['wine'], [50, 50])],
    roads: [],
    fields: [f(0, [2, 3], [0], [84, 50]), f(1, [6, 7], [0], [16, 50])],
  },
  // 6 Grain tiles
  {
    id: 'traders_HJ',
    code: 'V3-HJ',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'field', 'city'],
    cities: [goodCity(0, [0, 3], ['grain'], [28, 28])],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [72, 72])],
  },
  {
    id: 'traders_HK',
    code: 'V3-HK',
    count: 1,
    source: 'traders',
    garden: true,
    edges: ['city', 'city', 'field', 'field'],
    cities: [goodCity(0, [0, 1], ['grain'], [72, 28])],
    roads: [],
    fields: [f(0, [4, 5, 6, 7], [0], [24, 72])],
  },
  {
    id: 'traders_HL',
    code: 'V3-HL',
    count: 1,
    source: 'traders',
    edges: ['city', 'road', 'field', 'road'],
    cities: [goodCity(0, [0], ['grain'], [50, 14])],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 54] }],
    fields: [f(0, [2, 7], [0], [22, 34]), f(1, [3, 4, 5, 6], [], [50, 82])],
  },
  {
    id: 'traders_HM',
    code: 'V3-HM',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'field', 'city'],
    cities: [goodCity(0, [0, 1, 3], ['grain'], [50, 36], 1)],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'traders_HN',
    code: 'V3-HN',
    count: 1,
    source: 'traders',
    edges: ['field', 'city', 'field', 'city'],
    cities: [goodCity(0, [1, 3], ['grain'], [50, 50])],
    roads: [],
    fields: [f(0, [0, 1], [0], [50, 16]), f(1, [4, 5], [0], [50, 84])],
  },
  {
    id: 'traders_HO',
    code: 'V3-HO',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'road', 'road'],
    cities: [goodCity(0, [0], ['grain'], [50, 14])],
    roads: [{ id: 0, edges: [2, 3], anchor: [34, 66] }],
    fields: [f(0, [2, 3, 4, 7], [0], [72, 56]), f(1, [5, 6], [], [16, 84])],
  },
  // 5 Cloth tiles
  {
    id: 'traders_HP',
    code: 'V3-HP',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'city', 'city'],
    cities: [goodCity(0, [0, 1, 2, 3], ['cloth'], [50, 50])],
    roads: [],
    fields: [],
  },
  {
    id: 'traders_HQ',
    code: 'V3-HQ',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'field', 'city'],
    cities: [goodCity(0, [0, 1, 3], ['cloth'], [50, 36])],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'traders_HR',
    code: 'V3-HR',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'field', 'city'],
    cities: [goodCity(0, [0, 3], ['cloth'], [28, 28])],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [72, 72])],
  },
  {
    id: 'traders_HS',
    code: 'V3-HS',
    count: 1,
    source: 'traders',
    edges: ['city', 'road', 'road', 'city'],
    cities: [goodCity(0, [0, 3], ['cloth'], [26, 26])],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [f(0, [2, 5], [0], [50, 50]), f(1, [3, 4], [], [84, 84])],
  },
  {
    id: 'traders_HT',
    code: 'V3-HT',
    count: 1,
    source: 'traders',
    edges: ['city', 'field', 'city', 'field'],
    cities: [goodCity(0, [0, 2], ['cloth'], [50, 50])],
    roads: [],
    fields: [f(0, [2, 3], [0], [84, 50]), f(1, [6, 7], [0], [16, 50])],
  },
  // 4 special non-good Traders tiles (bridge, monastery-split, 3-city divider) — p. 12!
  {
    id: 'traders_HU',
    code: 'V3-HU',
    count: 1,
    source: 'traders',
    hasBridge: true,
    edges: ['road', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [0, 2], anchor: [50, 26] },
      { id: 1, edges: [1, 3], anchor: [76, 50] },
    ],
    fields: [
      f(0, [1, 2], [], [80, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [20, 80]),
      f(3, [7, 0], [], [20, 20]),
    ],
  },
  {
    id: 'traders_HV',
    code: 'V3-HV',
    count: 1,
    source: 'traders',
    monastery: true,
    edges: ['road', 'road', 'road', 'field'],
    cities: [],
    roads: [
      { id: 0, edges: [0], endsInTile: true, terminal: 'monastery', anchor: [50, 14] },
      { id: 1, edges: [1], endsInTile: true, terminal: 'monastery', anchor: [84, 50] },
      { id: 2, edges: [2], endsInTile: true, terminal: 'monastery', anchor: [50, 84] },
    ],
    fields: [
      f(0, [1, 2], [], [80, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6, 7, 0], [], [18, 50]),
    ],
  },
  {
    id: 'traders_HW',
    code: 'V3-HW',
    count: 1,
    source: 'traders',
    edges: ['city', 'city', 'field', 'city'],
    cities: [
      { id: 0, edges: [0], anchor: [50, 12] },
      { id: 1, edges: [1], anchor: [88, 50] },
      { id: 2, edges: [3], anchor: [12, 50] },
    ],
    roads: [],
    fields: [f(0, [4, 5], [0, 1, 2], [50, 54])],
  },
  {
    id: 'traders_HX',
    code: 'V3-HX',
    count: 1,
    source: 'traders',
    edges: ['city', 'road', 'road', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [
      { id: 0, edges: [1], endsInTile: true, terminal: 'city', anchor: [80, 48] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 82] },
    ],
    fields: [
      f(0, [2, 7], [0], [22, 32]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [22, 80]),
    ],
  },
];

// ==================== THE GOLD MINES (8 tiles, p. 23) ====================
export const GOLD_TILES: TileDef[] = [
  {
    id: 'gold_A',
    code: 'V3-GoldA',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['city', 'field', 'field', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5, 6, 7], [0], [50, 68])],
  },
  {
    id: 'gold_B',
    code: 'V3-GoldB',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['city', 'road', 'field', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 54] }],
    fields: [f(0, [2, 7], [0], [22, 34]), f(1, [3, 4, 5, 6], [], [50, 82])],
  },
  {
    id: 'gold_C',
    code: 'V3-GoldC',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], shields: 1, anchor: [50, 36] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'gold_D',
    code: 'V3-GoldD',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['city', 'road', 'road', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [26, 26] }],
    roads: [{ id: 0, edges: [1, 2], anchor: [66, 66] }],
    fields: [f(0, [2, 5], [0], [48, 52]), f(1, [3, 4], [], [84, 84])],
  },
  {
    id: 'gold_E',
    code: 'V3-GoldE',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    monastery: true,
    edges: ['field', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [2], endsInTile: true, terminal: 'monastery', anchor: [50, 84] }],
    fields: [f(0, [0, 1, 2, 3, 4, 5, 6, 7], [], [22, 24])],
  },
  {
    id: 'gold_F',
    code: 'V3-GoldF',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    fields: [f(0, [1, 2, 3, 4], [], [78, 50]), f(1, [0, 5, 6, 7], [], [22, 50])],
  },
  {
    id: 'gold_G',
    code: 'V3-GoldG',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    edges: ['field', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [1, 3], anchor: [50, 50] }],
    roads: [],
    fields: [f(0, [0, 1], [0], [50, 16]), f(1, [4, 5], [0], [50, 84])],
  },
  {
    id: 'gold_H',
    code: 'V3-GoldH',
    count: 1,
    source: 'gold',
    hasGoldSymbol: true,
    monastery: true,
    edges: ['field', 'field', 'field', 'field'],
    cities: [],
    roads: [],
    fields: [f(0, [0, 1, 2, 3, 4, 5, 6, 7], [], [20, 22])],
  },
];

// ==================== MAGE & WITCH (8 tiles, p. 23) ====================
export const MAGE_TILES: TileDef[] = [
  {
    id: 'mage_A',
    code: 'V3-MaHeA',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['city', 'field', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 3], anchor: [28, 28] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5], [0], [72, 72])],
  },
  {
    id: 'mage_B',
    code: 'V3-MaHeB',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['city', 'road', 'field', 'road'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [{ id: 0, edges: [1, 3], anchor: [50, 54] }],
    fields: [f(0, [2, 7], [0], [22, 34]), f(1, [3, 4, 5, 6], [], [50, 82])],
  },
  {
    id: 'mage_C',
    code: 'V3-MaHeC',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['city', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [0, 1, 3], anchor: [50, 36] }],
    roads: [],
    fields: [f(0, [4, 5], [0], [50, 86])],
  },
  {
    id: 'mage_D',
    code: 'V3-MaHeD',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    garden: true,
    edges: ['city', 'field', 'field', 'field'],
    cities: [{ id: 0, edges: [0], anchor: [50, 14] }],
    roads: [],
    fields: [f(0, [2, 3, 4, 5, 6, 7], [0], [22, 68])],
  },
  {
    id: 'mage_E',
    code: 'V3-MaHeE',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['road', 'field', 'road', 'field'],
    cities: [],
    roads: [{ id: 0, edges: [0, 2], anchor: [50, 50] }],
    fields: [f(0, [1, 2, 3, 4], [], [78, 50]), f(1, [0, 5, 6, 7], [], [22, 50])],
  },
  {
    id: 'mage_F',
    code: 'V3-MaHeF',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['field', 'field', 'road', 'road'],
    cities: [],
    roads: [{ id: 0, edges: [2, 3], anchor: [34, 66] }],
    fields: [f(0, [0, 1, 2, 3, 4, 7], [], [72, 28]), f(1, [5, 6], [], [16, 84])],
  },
  {
    id: 'mage_G',
    code: 'V3-MaHeG',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['field', 'road', 'road', 'road'],
    cities: [],
    roads: [
      { id: 0, edges: [1], endsInTile: true, terminal: 'village', anchor: [80, 50] },
      { id: 1, edges: [2], endsInTile: true, terminal: 'village', anchor: [50, 80] },
      { id: 2, edges: [3], endsInTile: true, terminal: 'village', anchor: [20, 50] },
    ],
    fields: [
      f(0, [0, 1, 2, 7], [], [50, 20]),
      f(1, [3, 4], [], [80, 80]),
      f(2, [5, 6], [], [20, 80]),
    ],
    hasVillage: true,
  },
  {
    id: 'mage_H',
    code: 'V3-MaHeH',
    count: 1,
    source: 'mage',
    hasMagicSymbol: true,
    edges: ['field', 'city', 'field', 'city'],
    cities: [{ id: 0, edges: [1, 3], shields: 1, anchor: [50, 50] }],
    roads: [],
    fields: [f(0, [0, 1], [0], [50, 16]), f(1, [4, 5], [0], [50, 84])],
  },
];

export const ALL_TILE_DEFS: TileDef[] = [
  ...BASE_TILES,
  ...RIVER_TILES,
  ...INNS_TILES,
  ...TRADERS_TILES,
  ...GOLD_TILES,
  ...MAGE_TILES,
];

const TILE_MAP = new Map<string, TileDef>(ALL_TILE_DEFS.map((t) => [t.id, t]));

export function getTileDef(id: string): TileDef {
  const def = TILE_MAP.get(id);
  if (!def) throw new Error(`Unknown Carcassonne tile id: ${id}`);
  return def;
}

export function getRotatedEdge(def: TileDef, rotation: Direction, worldDir: Direction): EdgeType {
  const localDir = ((worldDir - rotation + 4) % 4) as Direction;
  return def.edges[localDir];
}

export function rotateDir(dir: Direction, rotation: Direction): Direction {
  return ((dir + rotation) % 4) as Direction;
}

export function unrotateDir(worldDir: Direction, rotation: Direction): Direction {
  return ((worldDir - rotation + 4) % 4) as Direction;
}

export function rotateHalfEdge(half: FieldHalfEdge, rotation: Direction): FieldHalfEdge {
  return ((half + rotation * 2) % 8) as FieldHalfEdge;
}

export function unrotateHalfEdge(worldHalf: FieldHalfEdge, rotation: Direction): FieldHalfEdge {
  return ((worldHalf - rotation * 2 + 8) % 8) as FieldHalfEdge;
}

export function rotateAnchor(anchor: [number, number], rotation: Direction): [number, number] {
  const [x, y] = anchor;
  switch (rotation) {
    case 0:
      return [x, y];
    case 1:
      return [100 - y, x];
    case 2:
      return [100 - x, 100 - y];
    case 3:
      return [y, 100 - x];
  }
}

/** Deterministic PRNG (Mulberry32) */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface BuiltDecks {
  startTileId: string;
  riverDeck: string[];
  deck: string[];
}

export function buildDecks(
  expansions: ExpansionId[],
  quickGame: boolean,
  seed: number,
): BuiltDecks {
  const rng = createSeededRng(seed);
  const expSet = new Set(expansions);

  // Build normal base tiles (excluding start tile which is placed at 0,0 unless River is active)
  let basePool: string[] = [];
  for (const def of BASE_TILES) {
    if (def.isStartTile) continue;
    for (let i = 0; i < def.count; i++) basePool.push(def.id);
  }
  basePool = shuffle(basePool, rng);

  // Quick game keeps ~36 base tiles + all expansion tiles for brisk matches with full flavor
  if (quickGame) {
    basePool = basePool.slice(0, 36);
  }

  // Add active expansion tiles
  const expPool: string[] = [];
  if (expSet.has('inns')) {
    for (const def of INNS_TILES) {
      for (let i = 0; i < def.count; i++) expPool.push(def.id);
    }
  }
  if (expSet.has('traders')) {
    for (const def of TRADERS_TILES) {
      for (let i = 0; i < def.count; i++) expPool.push(def.id);
    }
  }
  if (expSet.has('gold')) {
    for (const def of GOLD_TILES) {
      for (let i = 0; i < def.count; i++) expPool.push(def.id);
    }
  }
  if (expSet.has('mage')) {
    for (const def of MAGE_TILES) {
      for (let i = 0; i < def.count; i++) expPool.push(def.id);
    }
  }

  const deck = shuffle([...basePool, ...expPool], rng);

  if (expSet.has('river')) {
    const middle = shuffle(
      RIVER_TILES.filter((t) => !t.riverStart && !t.riverEnd).map((t) => t.id),
      rng,
    );
    // Lake end tile MUST be last in river deck (placed at bottom per rulebook p. 9)
    return {
      startTileId: 'river_F1',
      riverDeck: [...middle, 'river_F12'],
      deck,
    };
  }

  return {
    startTileId: 'start_D',
    riverDeck: [],
    deck,
  };
}
