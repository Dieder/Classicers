export type CatanTerrain =
  | 'hills'
  | 'forest'
  | 'mountains'
  | 'fields'
  | 'pasture'
  | 'desert'
  | 'gold'
  | 'sea'
  | 'fog';

export type CatanResource = 'brick' | 'lumber' | 'ore' | 'grain' | 'wool';

export type CatanCommodity = 'cloth' | 'paper' | 'coin';

export type CatanCard = CatanResource | CatanCommodity;

export type CatanTrack = 'trade' | 'politics' | 'science';

export type CatanEventDie = 'barbarian' | 'trade' | 'politics' | 'science';

export type CatanHarborKind = 'generic' | CatanResource;

export type CatanMapCategory = 'base' | 'seafarers' | 'custom';

export type CatanDevCardKind = 'knight' | 'roadBuilding' | 'yearOfPlenty' | 'monopoly' | 'victoryPoint';

export type CatanProgressCardKind =
  // Science (Green, 18)
  | 'alchemist'
  | 'crane'
  | 'engineer'
  | 'inventor'
  | 'irrigation'
  | 'medicine'
  | 'mining'
  | 'printer'
  | 'roadBuilding'
  | 'smith'
  // Politics (Blue, 18)
  | 'bishop'
  | 'constitution'
  | 'deserter'
  | 'diplomat'
  | 'intrigue'
  | 'saboteur'
  | 'spy'
  | 'warlord'
  | 'wedding'
  // Trade (Yellow, 18)
  | 'commercialHarbor'
  | 'masterMerchant'
  | 'merchant'
  | 'merchantFleet'
  | 'resourceMonopoly'
  | 'tradeMonopoly';

export interface CatanMapHex {
  q: number;
  r: number;
  terrain: CatanTerrain;
  number: number | null; // 2..12 except 7, or null
  /** If true, picks a random yield number from 2,3,4,5,6,8,9,10,11,12 at game start */
  randomNumber?: boolean;
  /** If true, hides this tile under fog/shroud until adjacent road/ship/settlement reveals it */
  hidden?: boolean;
  hasRobber?: boolean;
  hasPirate?: boolean;
  /** Island group id (0 = main/home island, 1+ = foreign islands for Sea Expeditions bonus VP) */
  islandId?: number;
}

export const VALID_YIELD_NUMBERS: number[] = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

export interface CatanMapHarbor {
  /** Axial coordinates of the land/sea hex hosting this harbor */
  q: number;
  r: number;
  /** Edge direction 0..5 matching HEX_DIRS neighbor order */
  dir: number;
  kind: CatanHarborKind;
}

export interface CatanMapDefinition {
  id: string;
  name: string;
  description: string;
  category: CatanMapCategory;
  targetVp: number;
  hasShips: boolean;
  hasPirate: boolean;
  /** +2 VP for first settlement built on a foreign island (islandId > 0) */
  foreignIslandBonus?: number;
  /** Allow variable randomization toggle before start */
  allowRandomize?: boolean;
  hexes: CatanMapHex[];
  harbors: CatanMapHarbor[];
  updatedBy?: string;
  isCustom?: boolean;
}

export const CATAN_ADMIN_EMAIL = 'dieder.timmerman@gmail.com';

export const TERRAIN_TO_RESOURCE: Partial<Record<CatanTerrain, CatanResource>> = {
  hills: 'brick',
  forest: 'lumber',
  mountains: 'ore',
  fields: 'grain',
  pasture: 'wool',
};

export const TERRAIN_TO_COMMODITY: Partial<Record<CatanTerrain, CatanCommodity>> = {
  pasture: 'cloth',
  forest: 'paper',
  mountains: 'coin',
};

export const RESOURCE_LIST: CatanResource[] = ['brick', 'lumber', 'ore', 'grain', 'wool'];
export const COMMODITY_LIST: CatanCommodity[] = ['cloth', 'paper', 'coin'];
export const ALL_CARD_LIST: CatanCard[] = [...RESOURCE_LIST, ...COMMODITY_LIST];

export const TRACK_LIST: CatanTrack[] = ['trade', 'politics', 'science'];

export const TRACK_TO_COMMODITY: Record<CatanTrack, CatanCommodity> = {
  trade: 'cloth',
  politics: 'coin',
  science: 'paper',
};

export const TRACK_META: Record<
  CatanTrack,
  { label: string; color: string; bg: string; border: string; text: string; levels: string[]; perk: string }
> = {
  trade: {
    label: 'Trade',
    color: '#D9A009',
    bg: '#FEF3C7',
    border: '#B45309',
    text: '#78350F',
    levels: ['None', 'Market', 'Trading House', 'Merchant Guild', 'Bank', 'Great Bank'],
    perk: 'Lvl 3: Trade commodities 2:1',
  },
  politics: {
    label: 'Politics',
    color: '#1D4ED8',
    bg: '#DBEAFE',
    border: '#1E40AF',
    text: '#1E3A8A',
    levels: ['None', 'Town Hall', 'Church', 'Fortress', 'Cathedral', 'Great Cathedral'],
    perk: 'Lvl 3: Promote Mighty Knights',
  },
  science: {
    label: 'Science',
    color: '#15803D',
    bg: '#DCFCE7',
    border: '#166534',
    text: '#14532D',
    levels: ['None', 'Abbey', 'Library', 'Aqueduct', 'Theater', 'Great Theater'],
    perk: 'Lvl 3: +1 resource on 0 yield roll',
  },
};

export const RESOURCE_META: Record<
  CatanCard,
  { label: string; short: string; color: string; bg: string; text: string; isCommodity?: boolean }
> = {
  brick: { label: 'Brick', short: 'Br', color: '#C85A32', bg: '#F7E1D5', text: '#6D2A13' },
  lumber: { label: 'Lumber', short: 'Lu', color: '#2F6B32', bg: '#DCECD9', text: '#18421B' },
  ore: { label: 'Ore', short: 'Or', color: '#6E6B78', bg: '#E5E3EA', text: '#32303B' },
  grain: { label: 'Grain', short: 'Gr', color: '#D7A421', bg: '#FAF0CA', text: '#6A4C07' },
  wool: { label: 'Wool', short: 'Wo', color: '#6CA843', bg: '#E5F2D6', text: '#2E5914' },
  cloth: { label: 'Cloth', short: 'Cl', color: '#C99A18', bg: '#FEF3C7', text: '#78350F', isCommodity: true },
  paper: { label: 'Paper', short: 'Pa', color: '#258049', bg: '#D1FAE5', text: '#065F46', isCommodity: true },
  coin: { label: 'Coin', short: 'Co', color: '#475569', bg: '#E2E8F0', text: '#1E293B', isCommodity: true },
};

export const PROGRESS_CARD_META: Record<
  CatanProgressCardKind,
  { track: CatanTrack; label: string; desc: string; isVp?: boolean }
> = {
  // Science
  alchemist: { track: 'science', label: 'Alchemist', desc: 'Choose both dice before rolling (still roll event die).' },
  crane: { track: 'science', label: 'Crane', desc: 'Next city improvement costs 1 less commodity.' },
  engineer: { track: 'science', label: 'Engineer', desc: 'Build 1 city wall for free.' },
  inventor: { track: 'science', label: 'Inventor', desc: 'Swap any 2 number tokens (except 2, 6, 8, 12).' },
  irrigation: { track: 'science', label: 'Irrigation', desc: '+2 Grain per adjacent Fields hex.' },
  medicine: { track: 'science', label: 'Medicine', desc: 'Upgrade a city for 2 Ore + 1 Grain.' },
  mining: { track: 'science', label: 'Mining', desc: '+2 Ore per adjacent Mountains hex.' },
  printer: { track: 'science', label: 'Printer', desc: '+1 Victory Point (revealed immediately).', isVp: true },
  roadBuilding: { track: 'science', label: 'Road Building', desc: 'Build 2 free roads or ships.' },
  smith: { track: 'science', label: 'Smith', desc: 'Promote up to 2 knights for free.' },
  // Politics
  bishop: { track: 'politics', label: 'Bishop', desc: 'Move robber/pirate & take 1 resource from each neighbor.' },
  constitution: { track: 'politics', label: 'Constitution', desc: '+1 Victory Point (revealed immediately).', isVp: true },
  deserter: { track: 'politics', label: 'Deserter', desc: 'Remove 1 opponent knight; place your equal knight.' },
  diplomat: { track: 'politics', label: 'Diplomat', desc: 'Remove any open road/ship (replace yours free).' },
  intrigue: { track: 'politics', label: 'Intrigue', desc: 'Displace an opponent knight on your route.' },
  saboteur: { track: 'politics', label: 'Saboteur', desc: 'Opponents with VP ≥ yours discard half their hand.' },
  spy: { track: 'politics', label: 'Spy', desc: 'Steal 1 development or progress card from an opponent.' },
  warlord: { track: 'politics', label: 'Warlord', desc: 'Activate all your knights for free.' },
  wedding: { track: 'politics', label: 'Wedding', desc: 'Opponents with VP > yours give you 2 cards.' },
  // Trade
  commercialHarbor: { track: 'trade', label: 'Commercial Harbor', desc: 'Swap 1 resource for 1 commodity with each opponent.' },
  masterMerchant: { track: 'trade', label: 'Master Merchant', desc: 'Take 2 cards from an opponent with more VP.' },
  merchant: { track: 'trade', label: 'Merchant', desc: 'Place Merchant (+1 VP & 2:1 resource trade).' },
  merchantFleet: { track: 'trade', label: 'Merchant Fleet', desc: 'Trade 1 card type 2:1 with bank this turn.' },
  resourceMonopoly: { track: 'trade', label: 'Resource Monopoly', desc: 'Take up to 2 of a named resource per opponent.' },
  tradeMonopoly: { track: 'trade', label: 'Trade Monopoly', desc: 'Take 1 of a named commodity per opponent.' },
};

export const TERRAIN_LABELS: Record<CatanTerrain, string> = {
  hills: 'Hills (Brick)',
  forest: 'Forest (Lumber / Paper)',
  mountains: 'Mountains (Ore / Coin)',
  fields: 'Fields (Grain)',
  pasture: 'Pasture (Wool / Cloth)',
  desert: 'Desert',
  gold: 'Gold Field',
  sea: 'Sea',
  fog: 'Fog (?)',
};

export const NUMBER_PIPS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

export const BUILD_COSTS = {
  road: { brick: 1, lumber: 1 } as Partial<Record<CatanResource, number>>,
  ship: { wool: 1, lumber: 1 } as Partial<Record<CatanResource, number>>,
  settlement: { brick: 1, lumber: 1, wool: 1, grain: 1 } as Partial<Record<CatanResource, number>>,
  city: { ore: 3, grain: 2 } as Partial<Record<CatanResource, number>>,
  medicineCity: { ore: 2, grain: 1 } as Partial<Record<CatanResource, number>>,
  devCard: { ore: 1, wool: 1, grain: 1 } as Partial<Record<CatanResource, number>>,
  cityWall: { brick: 2 } as Partial<Record<CatanResource, number>>,
  knight: { wool: 1, ore: 1 } as Partial<Record<CatanResource, number>>,
  knightActivate: { grain: 1 } as Partial<Record<CatanResource, number>>,
  knightPromote: { wool: 1, ore: 1 } as Partial<Record<CatanResource, number>>,
};

export const PLAYER_COLORS = [
  { id: 'red', name: 'Red', hex: '#C62828', dark: '#7F1616', light: '#FCA5A5' },
  { id: 'blue', name: 'Blue', hex: '#1565C0', dark: '#0D3B73', light: '#93C5FD' },
  { id: 'orange', name: 'Orange', hex: '#E66C00', dark: '#8F4100', light: '#FDBA74' },
  { id: 'white', name: 'Ivory', hex: '#F3EFE4', dark: '#7E7665', light: '#FFFFFF' },
];

export interface CatanDevCard {
  id: number;
  kind: CatanDevCardKind;
  boughtTurn: number;
  played: boolean;
}

export interface CatanProgressCard {
  id: number;
  kind: CatanProgressCardKind;
  track: CatanTrack;
  revealed?: boolean; // true for Printer / Constitution (+1 VP)
}

export interface CatanKnight {
  playerIndex: number;
  strength: 1 | 2 | 3; // 1 = basic, 2 = strong, 3 = mighty
  active: boolean;
  builtTurn: number;
  activatedTurn: number;
  promotedTurn: number;
}

export interface CatanPlayerState {
  id: string;
  name: string;
  colorIndex: number; // 0..3
  isAi: boolean;
  resources: Record<CatanResource, number>;
  commodities: Record<CatanCommodity, number>;
  devCards: CatanDevCard[];
  progressCards: CatanProgressCard[];
  cityImprovements: Record<CatanTrack, number>; // 0..5
  defenderVp: number; // Island Defender +1 VP cards
  cityWallsRemaining: number; // starts at 3
  knightsRemaining: Record<1 | 2 | 3, number>; // 2 each
  craneDiscountActive: boolean;
  medicineActive: boolean;
  merchantFleetCard: CatanCard | null;
  knightsPlayed: number;
  bonusVp: number; // Sea Expeditions foreign island chits etc.
  visitedIslands: number[]; // islandId > 0 already claimed
  roadsRemaining: number;
  shipsRemaining: number;
  settlementsRemaining: number;
  citiesRemaining: number;
  shipBuiltTurnByEdge: Record<string, number>;
}

export interface CatanBuilding {
  playerIndex: number;
  kind: 'settlement' | 'city';
  hasWall?: boolean;
  metropolis?: CatanTrack | null;
}

export interface CatanEdgePiece {
  playerIndex: number;
  kind: 'road' | 'ship';
  builtTurn: number;
}

export interface CatanTradeOffer {
  fromPlayerIndex: number;
  give: Partial<Record<CatanCard, number>>;
  want: Partial<Record<CatanCard, number>>;
  acceptedBy?: number | null;
  acceptedPlayers?: number[];
  status?: 'pending' | 'accepted' | 'bank' | 'rejected';
}

export type CatanStealableCard =
  | { kind: 'resource'; resource: CatanCard; key: string; label: string }
  | { kind: 'dev'; cardId: number; devKind: CatanDevCardKind; key: string; label: string }
  | { kind: 'progress'; cardId: number; progressKind: CatanProgressCardKind; track: CatanTrack; key: string; label: string };

export interface CatanStealEvent {
  id: number;
  thiefIndex: number;
  victimIndex: number;
  card: CatanStealableCard;
}

export interface CatanDevCardEvent {
  id: number;
  playerIndex: number;
  playerName: string;
  cardName: string;
  detail: string;
}

export type CatanPhase =
  | 'setup1_settlement'
  | 'setup1_road'
  | 'setup2_settlement'
  | 'setup2_road'
  | 'roll'
  | 'discard'
  | 'move_robber'
  | 'steal'
  | 'main'
  | 'road_building_1'
  | 'road_building_2'
  | 'move_ship_pick'
  | 'move_ship_place'
  | 'gold_pick'
  // Cities & Knights phases
  | 'place_knight'
  | 'move_knight_pick'
  | 'move_knight_place'
  | 'place_city_wall'
  | 'place_merchant'
  | 'inventor_pick_1'
  | 'inventor_pick_2'
  | 'diplomat_pick'
  | 'intrigue_pick'
  | 'aqueduct_pick'
  | 'barbarian_tie_pick'
  | 'game_over';

export interface CatanGameState {
  seed: number;
  map: CatanMapDefinition;
  citiesAndKnights: boolean;
  hexes: Record<string, CatanMapHex>;
  /** Remaining fog tiles deck for Scenario 3 */
  fogTerrainDeck: CatanTerrain[];
  fogNumberDeck: number[];
  players: CatanPlayerState[];
  currentPlayerIndex: number;
  phase: CatanPhase;
  turnNumber: number;
  dice: [number, number] | null; // [red, yellow]
  eventDie: CatanEventDie | null;
  lastRollSum: number | null;
  robberHexKey: string | null;
  pirateHexKey: string | null;
  merchantHexKey: string | null;
  merchantOwner: number | null;
  barbarianPos: number; // 0..7 (attacks at 7)
  barbariansHaveAttacked: boolean;
  metropolisOwner: Record<CatanTrack, { playerIndex: number; nodeId: string } | null>;
  /** Nodes indexed by nodeId */
  buildings: Record<string, CatanBuilding>;
  /** Knights indexed by nodeId */
  knights: Record<string, CatanKnight>;
  /** Edges indexed by edgeId */
  edgePieces: Record<string, CatanEdgePiece>;
  devDeck: CatanDevCardKind[];
  progressDecks: Record<CatanTrack, CatanProgressCardKind[]>;
  devCardPlayedThisTurn: boolean;
  shipMovedThisTurn: boolean;
  tradeProposedThisTurn: boolean;
  /** Pending robber/pirate movement choice: 'robber' | 'pirate' | 'either' */
  robberMode: 'robber' | 'pirate' | 'either';
  pendingBishop: boolean;
  stealCandidates: number[];
  /** 'robber' steals only resources/commodities; 'spy' steals only dev/progress cards */
  stealMode?: 'robber' | 'spy';
  /** True only when Bishop card allows stealing 1 card from EACH affected opponent (rolling 7 steals from 1 opponent) */
  stealAllAffected?: boolean;
  discardPending: number[]; // player indices still needing to discard
  goldPending: { playerIndex: number; count: number }[];
  aqueductPending: number[];
  barbarianTiePending: number[];
  movingShipEdgeId: string | null;
  movingKnightNodeId: string | null;
  inventorFirstHexKey: string | null;
  alchemistDice: [number, number] | null;
  smithPromotionsLeft: number;
  longestRoadOwner: number | null;
  longestRoadLength: number;
  largestArmyOwner: number | null;
  largestArmyCount: number;
  winnerIndex: number | null;
  /** Last setup settlement node so the paired road/ship must attach to it */
  lastSetupNodeId: string | null;
  pendingTrade: CatanTradeOffer | null;
  log: string[];
  nextDevCardId: number;
  nextProgressCardId: number;
  /** Resume phase after discard/gold/steal interrupts */
  postInterruptPhase: CatanPhase;
  /** Most recent steal event so UI can animate the stolen card flip */
  lastStealEvent?: CatanStealEvent | null;
  nextStealEventId?: number;
  /** Most recent development/progress card played so opponents see a clear banner */
  lastDevCardEvent?: CatanDevCardEvent | null;
  nextDevCardEventId?: number;
}
