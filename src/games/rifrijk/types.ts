export type PlayerColor = 'red' | 'blue' | 'yellow' | 'purple';

export type CoralColor = 'red' | 'blue' | 'yellow' | 'purple';

export type TileType =
  | 'central'
  | 'start_reef'
  | 'ondiep_rif'
  | 'diep_rif'
  | 'zeewierbos'
  | 'open_water'
  | 'grot'
  | 'scheepswrak'
  | 'stromingsroute';

export type DiscoverableTileType = Exclude<TileType, 'central' | 'start_reef'>;

export type FishCategory = 'gewoon' | 'bijzonder' | 'zeldzaam';

export type FishSpecies =
  | 'clownvis'
  | 'doktersvis'
  | 'kardinaalbaars'
  | 'vlindervis'
  | 'papegaaivis'
  | 'zeepaardje'
  | 'mandarijnvis'
  | 'koraalduivel'
  | 'pygmee_zeepaardje'
  | 'adelaarsrog';

export type ActionCardType =
  | 'rifherstel'
  | 'beschermde_zone'
  | 'planktonbloei'
  | 'sterke_stroming'
  | 'net_verwijderen';

export type HazardType =
  | 'mureen'
  | 'sidderaal'
  | 'inktwolk'
  | 'rifhaai'
  | 'visnet';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface HexCoord {
  q: number;
  r: number;
}

export interface OceanTileDef {
  id: string;
  number: number; // 1..40
  type: DiscoverableTileType;
  hasHazard: boolean;
}

export interface CoralPiece {
  id: string;
  color: CoralColor;
  damaged: boolean;
}

export interface FishCard {
  id: string;
  species: FishSpecies;
  category: FishCategory;
  basePoints: number;
}

export interface ActionCard {
  id: string;
  type: ActionCardType;
}

export interface HazardCard {
  id: string;
  markerNumber: number; // 1..20
  type: HazardType;
}

export interface ActiveHazard {
  cardId: string;
  markerNumber: number; // 1..20
  type: HazardType;
  causedByPlayerId: string;
  tileKey: string;
}

export interface BoardTile {
  key: string;
  q: number;
  r: number;
  tileId: string;
  tileNumber: number | null; // null for central & start reefs
  type: TileType;
  ownerId: string | null;
  corals: CoralPiece[];
  fish: FishCard | null;
  isStartReef?: boolean;
}

export interface PlayerSetup {
  id: string;
  name: string;
  color: PlayerColor;
  isAi: boolean;
  aiDifficulty?: AiDifficulty;
}

export interface RifrijkPlayer {
  id: string;
  name: string;
  color: PlayerColor;
  isAi: boolean;
  aiDifficulty: AiDifficulty;
  supply: Record<CoralColor, number>; // loose coral supply
  handFish: FishCard[]; // reserved fish (max 3 at end of turn)
  handActions: ActionCard[]; // action cards (max 5 at end of turn)
  savedNetRemovalPoints: number; // +1 per Net Verwijderen used on tile with a fish
  shieldTileKey: string | null; // active Beschermde Zone tile
  papegaaivisTargets: string[]; // coral piece IDs covered as healthy by Papegaaivis
  discoveredCount: number; // max 10 beyond start reef
}

export type ActionMode =
  | 'idle'
  | 'verkennen_pick_tile'
  | 'verkennen_pick_coord'
  | 'koraal_verzamelen'
  | 'bouwen'
  | 'vis_aantrekken'
  | 'vis_reserveren'
  | 'actiekaart_spelen'
  | 'gevaar_bestrijden'
  | 'koraal_herstellen'
  | 'ruilen';

export type PendingPrompt =
  | {
      kind: 'ondiep_bonus';
      playerId: string;
      tileKey: string;
      triggerHazard: boolean;
    }
  | {
      kind: 'zeewierbos_bonus';
      playerId: string;
      tileKey: string;
      triggerHazard: boolean;
    }
  | {
      kind: 'diep_peek';
      playerId: string;
      tileKey: string;
      peekedCard: FishCard;
      triggerHazard: boolean;
    }
  | {
      kind: 'stromingsroute_bonus';
      playerId: string;
      tileKey: string;
      triggerHazard: boolean;
    }
  | {
      kind: 'hazard_draw';
      playerId: string;
      tileKey: string;
    }
  | {
      kind: 'hazard_reveal';
      playerId: string;
      hazard: HazardCard | null;
      sourceTileKey: string;
      placedTileKey: string | null;
      redirectedReason?: 'mureen_cave' | 'visnet_target';
      allActive?: boolean;
    }
  | {
      kind: 'mureen_cave';
      playerId: string;
      hazard: HazardCard;
      sourceTileKey: string;
      caveTileKeys: string[];
    }
  | {
      kind: 'visnet_target';
      playerId: string;
      hazard: HazardCard;
      sourceTileKey: string;
      candidateTileKeys: string[];
    }
  | {
      kind: 'visnet_damage';
      playerId: string;
      tileKey: string;
      remaining: number;
      nextPhase: 'after_explore' | 'after_action';
    }
  | {
      kind: 'planktonbloei';
      playerId: string;
      drawn: FishCard[];
    }
  | {
      kind: 'discard_fish';
      playerId: string;
      excessCount: number;
    }
  | {
      kind: 'discard_action';
      playerId: string;
      excessCount: number;
    };

export interface FishScoreDetail {
  fishId: string;
  species: FishSpecies;
  category: FishCategory;
  tileKey: string;
  base: number;
  hazardPenalty: number; // -2 mureen, -1 rifhaai (common only)
  effectiveBase: number;
  endBonus: number;
  endBonusReason: string | null;
}

export interface ScoreBreakdown {
  playerId: string;
  playerName: string;
  color: PlayerColor;
  fishDetails: FishScoreDetail[];
  fishBaseTotal: number;
  fishBonusTotal: number;
  healthyColorCount: number;
  diversityBonus: number;
  largestReefSize: number;
  largestReefBonus: number;
  rareFishCount: number;
  mostRareFishBonus: number;
  netRemovalBonus: number;
  unprotectedDamagedCount: number;
  damagePenalty: number;
  activeVisnetCount: number;
  visnetPenalty: number;
  total: number;
  // Tiebreakers (§18)
  totalFishCount: number;
  totalDamageMarkers: number; // includes Papegaaivis-covered markers
  rank: number;
  isWinner: boolean;
}

export type GameEndReason = 'seven_fish' | 'deck_empty' | null;

export interface RifrijkLogEntry {
  id: number;
  round: number;
  playerId: string | null;
  text: string;
}

export interface RifrijkState {
  phase: 'playing' | 'finished';
  endReason: GameEndReason;
  round: number;
  turnIndex: number; // index into players[]
  startPlayerIndex: number;
  actionsLeft: number; // 0..2
  endTriggeredBy: GameEndReason; // tracks if current round is final round
  tiles: Record<string, BoardTile>;
  openOffer: OceanTileDef[]; // up to 4 (2× open_water + 2× diep_rif), never refilled
  tileDeck: OceanTileDef[]; // starts at 36
  discardedTilesCount: number; // auto-discarded at end of rounds
  coralSupply: Record<CoralColor, number>; // max 15 each (60 total)
  damageSupply: number; // starts at 60 (v1.1)
  fishDeck: FishCard[];
  fishMarket: FishCard[]; // up to 3
  actionDeck: ActionCard[];
  actionDiscard: ActionCard[];
  hazardDeck: HazardCard[];
  hazardDiscard: HazardCard[];
  activeHazards: ActiveHazard[];
  players: RifrijkPlayer[];
  pendingPrompt: PendingPrompt | null;
  nextCoralSeq: number;
  nextLogId: number;
  log: RifrijkLogEntry[];
  finalScores: ScoreBreakdown[] | null;
  winnerIds: string[];
  rngSeed: number;
}

export type RifrijkMove =
  | { type: 'explore'; source: 'open' | 'deck'; tileId?: string; q: number; r: number }
  | { type: 'collect_coral'; colors: CoralColor[] } // 1 or 2 colors
  | { type: 'build_coral'; placements: { color: CoralColor; tileKey: string }[] } // 1 or 2 placements
  | { type: 'attract_fish'; source: 'market' | 'hand'; fishId: string; tileKey: string }
  | { type: 'reserve_fish'; fishId: string }
  | { type: 'draw_action' }
  | {
      type: 'play_action';
      cardId: string;
      // Targets depending on card type
      coralIds?: string[]; // rifherstel (up to 2)
      tileKey?: string; // beschermde_zone
      hazardCardId?: string; // sterke_stroming or net_verwijderen
      targetTileKey?: string; // sterke_stroming destination
    }
  | { type: 'remove_hazard'; hazardCardId: string }
  | { type: 'repair_coral'; coralId: string }
  | { type: 'trade_coral'; give: CoralColor; receive: CoralColor }
  | { type: 'pass' };
