export type Direction = 0 | 1 | 2 | 3; // 0: North, 1: East, 2: South, 3: West

export type EdgeType = 'field' | 'road' | 'city' | 'river';

/**
 * 8 half-edge field positions clockwise around a tile:
 * 0: N-left (NW side of N), 1: N-right (NE side of N)
 * 2: E-top  (NE side of E), 3: E-bottom (SE side of E)
 * 4: S-right (SE side of S), 5: S-left (SW side of S)
 * 6: W-bottom (SW side of W), 7: W-top (NW side of W)
 */
export type FieldHalfEdge = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ExpansionId =
  | 'river'
  | 'abbot'
  | 'inns'
  | 'traders'
  | 'gold'
  | 'mage';

export type ExpansionMode = 'random_one' | 'inns_and_traders';

export type TradeGood = 'wine' | 'grain' | 'cloth';

export type MeepleKind = 'normal' | 'large' | 'abbot' | 'builder' | 'pig';

export type PlayerColor = 'red' | 'blue' | 'yellow' | 'green';

export type FeatureType = 'road' | 'city' | 'field' | 'monastery' | 'garden';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export type MagicFigure = 'mage' | 'witch';

export interface CitySegmentDef {
  id: number;
  edges: Direction[];
  shields?: number;
  cathedral?: boolean;
  goods?: TradeGood[];
  /** Visual anchor point in normalized [0..100] SVG space (unrotated) */
  anchor: [number, number];
}

export interface RoadSegmentDef {
  id: number;
  edges: Direction[];
  /** True if road terminates inside this tile (city, village, monastery, pond) rather than continuing through */
  endsInTile?: boolean;
  inn?: boolean;
  /** Decorative road terminal style when endsInTile is true */
  terminal?: 'village' | 'city' | 'monastery' | 'inn' | 'lake' | 'garden';
  anchor: [number, number];
}

export interface FieldSegmentDef {
  id: number;
  /** Half-edges (0..7) belonging to this meadow */
  halfEdges: FieldHalfEdge[];
  /** Local city segment IDs directly bordering this field (for Farmer scoring) */
  adjacentCities: number[];
  anchor: [number, number];
}

export interface TileDef {
  id: string;
  code: string; // e.g., 'V3-D' from Medieval Roads edition
  count: number;
  source: 'base' | ExpansionId;
  edges: [EdgeType, EdgeType, EdgeType, EdgeType]; // [N, E, S, W]
  cities: CitySegmentDef[];
  roads: RoadSegmentDef[];
  fields: FieldSegmentDef[];
  monastery?: boolean;
  garden?: boolean;
  riverStart?: boolean;
  riverEnd?: boolean;
  hasBridge?: boolean;
  hasVillage?: boolean;
  hasGoldSymbol?: boolean;
  hasMagicSymbol?: boolean;
  isStartTile?: boolean;
}

export interface PlacedTile {
  x: number;
  y: number;
  defId: string;
  rotation: Direction; // clockwise 90° steps
  goldCount: number;
  turnPlaced: number;
  placedBy: number;
}

export interface PlacedMeeple {
  id: string;
  playerIndex: number;
  kind: MeepleKind;
  x: number;
  y: number;
  featureType: FeatureType;
  /** Local unrotated segment ID within the tile (0 for monastery/garden) */
  localSegmentId: number;
}

export interface PlayerState {
  index: number;
  name: string;
  color: PlayerColor;
  isAi: boolean;
  aiDifficulty: AiDifficulty;
  score: number;
  normalMeeples: number;
  largeMeeple: number;
  abbot: number;
  builder: number;
  pig: number;
  goods: Record<TradeGood, number>;
  goldIngots: number;
  breakdown: ScoreBreakdown;
}

export interface ScoreBreakdown {
  roads: number;
  cities: number;
  monasteries: number;
  gardens: number;
  fields: number;
  goods: number;
  gold: number;
  total: number;
}

export interface ScoreEvent {
  id: string;
  turn: number;
  playerIndex: number;
  featureType: FeatureType | 'goods' | 'gold' | 'abbot_recall';
  points: number;
  label: string;
  x?: number;
  y?: number;
  timestamp: number;
}

export type TurnPhase =
  | 'place_tile'
  | 'place_gold' // Gold Mines: place 2nd gold ingot on adjacent tile
  | 'place_magic' // Mage & Witch: place/move Mage or Witch on incomplete road/city
  | 'place_meeple'
  | 'game_over';

export interface MeepleTarget {
  featureType: FeatureType;
  localSegmentId: number;
  allowedKinds: MeepleKind[];
  anchorX: number; // rotated normalized [0..100]
  anchorY: number;
  label: string;
  alreadyOccupiedBySelf?: boolean;
}

export interface MagicTarget {
  featureKey: string;
  featureType: 'road' | 'city';
  x: number;
  y: number;
  localSegmentId: number;
  anchorX: number;
  anchorY: number;
  label: string;
}

export interface CarcassonneState {
  expansionMode: ExpansionMode;
  activeExpansions: ExpansionId[];
  useFarmers: boolean;
  quickGame: boolean;
  seed: number;
  players: PlayerState[];
  currentPlayerIndex: number;
  phase: TurnPhase;
  turnNumber: number;
  board: Record<string, PlacedTile>; // key `${x},${y}`
  meeples: PlacedMeeple[];
  deck: string[]; // remaining normal tile defIds
  riverDeck: string[]; // remaining river tile defIds (placed before normal deck)
  currentTileId: string | null;
  currentRotation: Direction;
  lastPlacedKey: string | null;
  lastRiverBendDir: 'left' | 'right' | null;
  /** Builder double-turn tracking */
  builderTriggeredThisTile: boolean;
  isBonusTurn: boolean;
  /** Gold Mines tracking */
  goldSupply: number;
  /** Mage & Witch tracking: feature key -> location marker */
  magePos: { x: number; y: number; featureType: 'road' | 'city'; localSegmentId: number } | null;
  witchPos: { x: number; y: number; featureType: 'road' | 'city'; localSegmentId: number } | null;
  /** Discarded unplaceable tiles */
  discardedTiles: string[];
  /** Live score feed */
  scoreLog: ScoreEvent[];
  /** Turn history summary message */
  lastMessage: string;
  /** Saved state for Undo (only allowed before scoring / ending turn) */
  winnerIndices: number[];
}

export interface CarcassonneSetupOptions {
  expansionMode: ExpansionMode;
  chosenExpansion?: ExpansionId;
  playerCount: number;
  humanCount: number;
  aiDifficulty: AiDifficulty;
  useFarmers: boolean;
  quickGame: boolean;
  playerNames?: string[];
  seed?: number;
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseTileKey(key: string): [number, number] {
  const [xs, ys] = key.split(',');
  return [Number(xs), Number(ys)];
}

export const EXPANSION_INFO: Record<
  ExpansionId,
  { name: string; dutchName: string; shortDesc: string; icon: string }
> = {
  river: {
    name: 'The River',
    dutchName: 'De Rivier',
    shortDesc: '12 riviertegels vormen eerst een kronkelende rivier door het landschap.',
    icon: 'river',
  },
  abbot: {
    name: 'The Abbot',
    dutchName: 'De Abt',
    shortDesc: 'Plaats je Abt op kloosters of tuinen en haal hem tussentijds terug voor punten.',
    icon: 'abbot',
  },
  inns: {
    name: 'Inns & Cathedrals',
    dutchName: 'Kathedralen & Herbergen',
    shortDesc: 'Herbergen (2 pnt/weg), Kathedralen (3 pnt/stad) en een Grote Horige (telt als 2).',
    icon: 'inns',
  },
  traders: {
    name: 'Traders & Builders',
    dutchName: 'Koopmannen & Bouwmeesters',
    shortDesc: 'Handelswaren (+10 pnt), Bouwmeester (dubbele beurt) en Varken (+1 pnt/stad voor boer).',
    icon: 'traders',
  },
  gold: {
    name: 'The Gold Mines',
    dutchName: 'De Goudmijnen',
    shortDesc: 'Verzamel goudstaven bij voltooide gebieden — oplopend tot 4 punten per staaf!',
    icon: 'gold',
  },
  mage: {
    name: 'Mage & Witch',
    dutchName: 'Tovenaar & Heks',
    shortDesc: 'Tovenaar geeft +1 pnt per tegel; de Heks halveert de score (naar boven afgerond).',
    icon: 'mage',
  },
};

export const RANDOM_EXPANSION_POOL: ExpansionId[] = [
  'river',
  'abbot',
  'inns',
  'traders',
  'gold',
  'mage',
];

export const PLAYER_COLORS: Record<
  PlayerColor,
  { fill: string; dark: string; light: string; text: string; dutch: string }
> = {
  red: { fill: '#C8372D', dark: '#7F1D1D', light: '#FCA5A5', text: '#FEF2F2', dutch: 'Rood' },
  blue: { fill: '#2563EB', dark: '#1E3A8A', light: '#93C5FD', text: '#EFF6FF', dutch: 'Blauw' },
  yellow: { fill: '#D99B06', dark: '#854D0E', light: '#FDE68A', text: '#111827', dutch: 'Geel' },
  green: { fill: '#15803D', dark: '#14532D', light: '#86EFAC', text: '#F0FDF4', dutch: 'Groen' },
};

export const PLAYER_COLOR_ORDER: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];
