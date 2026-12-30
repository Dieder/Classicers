export type TrackId = 'usa' | 'france' | 'gb' | 'italy';

export type HeatCardKind = 'speed' | 'upgrade' | 'stress' | 'heat';

export interface HeatCard {
  id: string;
  kind: HeatCardKind;
  value: number; // 1..4 for speed, 0 or 5 for upgrade, 0 for stress/heat
  label: string;
  discardOnFlip?: boolean; // true for starting upgrade 0/5 when flipped via +
}

export interface CornerDef {
  id: string;
  name: string;
  /** Track space index right BEFORE crossing into the corner exit (crossing from spaceIndex -> spaceIndex+1 triggers check) */
  spaceIndex: number;
  speedLimit: number;
}

export interface TrackTheme {
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  groundColor: number;
  groundAccent: number;
  asphaltColor: string;
  curbA: string;
  curbB: string;
  treeType: 'cactus' | 'cypress' | 'oak' | 'pine';
  treeColor: number;
  hillColor: number;
  grandstandColor: number;
}

export interface TrackDef {
  id: TrackId;
  name: string;
  country: string;
  subtitle: string;
  spaces: number;
  defaultLaps: number;
  startingHeat: number;
  startingStress: number;
  corners: CornerDef[];
  /** Smooth closed 3D loop control points in world meters */
  controlPoints: Array<[number, number, number]>;
  theme: TrackTheme;
}

export interface CarLivery {
  id: string;
  name: string;
  number: number;
  bodyHex: string;
  stripeHex: string;
  accentHex: string;
  helmetHex: string;
}

export const CAR_LIVERIES: CarLivery[] = [
  { id: 'red', name: 'Rood', number: 1, bodyHex: '#C81E1E', stripeHex: '#F8FAFC', accentHex: '#F59E0B', helmetHex: '#FDE68A' },
  { id: 'blue', name: 'Blauw', number: 2, bodyHex: '#1D4ED8', stripeHex: '#F8FAFC', accentHex: '#60A5FA', helmetHex: '#E0F2FE' },
  { id: 'green', name: 'Groen', number: 3, bodyHex: '#15803D', stripeHex: '#FACC15', accentHex: '#22C55E', helmetHex: '#FFFFFF' },
  { id: 'yellow', name: 'Geel', number: 4, bodyHex: '#D97706', stripeHex: '#111827', accentHex: '#FDE047', helmetHex: '#1F2937' },
  { id: 'black', name: 'Zwart', number: 5, bodyHex: '#1E293B', stripeHex: '#EF4444', accentHex: '#CBD5E1', helmetHex: '#EF4444' },
  { id: 'silver', name: 'Oranje', number: 6, bodyHex: '#EA580C', stripeHex: '#1E293B', accentHex: '#FDBA74', helmetHex: '#F8FAFC' },
];

export type HeatGear = 1 | 2 | 3 | 4;

export interface HeatPlayer {
  index: number;
  name: string;
  isHuman: boolean;
  livery: CarLivery;
  gear: HeatGear;
  /** Total cumulative distance in spaces from start (can be negative on grid) */
  position: number;
  /** 0 = racing line (inner/outer priority), 1 = second lane */
  lane: 0 | 1;
  deck: HeatCard[];
  hand: HeatCard[];
  discard: HeatCard[];
  engine: HeatCard[]; // Heat cards currently in the engine
  playArea: HeatCard[]; // Cards played this turn
  flippedCards: HeatCard[]; // Cards flipped from Stress/Boost this turn
  totalSpeedThisTurn: number;
  hasAdrenaline: boolean;
  adrenalineSpeedUsed: boolean;
  adrenalineCooldownUsed: boolean;
  cooldownRemaining: number;
  boostUsedThisTurn: boolean;
  slipstreamUsedThisTurn: boolean;
  spinOutThisTurn: boolean;
  pendingCorners: CornerDef[]; // Corners crossed during movement that still need check
  finished: boolean;
  finishRound: number | null;
  finishRank: number | null;
  lastAction: string;
}

export type HeatPhase =
  | 'setup'
  | 'gear'
  | 'playCards'
  | 'react'
  | 'cornerCheck'
  | 'discard'
  | 'finished';

export interface HeatState {
  phase: HeatPhase;
  trackId: TrackId;
  targetLaps: number;
  round: number;
  players: HeatPlayer[];
  /** Turn order indices for steps 3..9 (leader first) */
  turnOrder: number[];
  activeOrderPos: number;
  /** Stress supply count (37 total in box) */
  stressSupply: number;
  log: string[];
  message: string;
  /** Human selected gear during gear phase */
  humanGearShiftPaid: boolean;
  /** Human selected card IDs during playCards/discard/react(cooldown) */
  selectedCardIds: string[];
  /** Visual event counter to trigger 3D camera/SFX effects */
  fxEvent: { seq: number; kind: 'move' | 'boost' | 'slipstream' | 'heat' | 'spinout' | 'cool' | 'finish'; playerIndex: number } | null;
}

export function getCooldownForGear(gear: HeatGear): number {
  if (gear === 1) return 3;
  if (gear === 2) return 1;
  return 0;
}
