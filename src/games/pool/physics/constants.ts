import type {
  BallAppearance,
  JawCircle,
  PocketDefinition,
  RailSegment,
  TableTheme,
  TableThemeId,
} from './types';

/**
 * Standard 9-foot regulation pool table dimensions in millimeters.
 * Ratio 2:1 (2540 mm x 1270 mm playing surface between cushion noses).
 */
export const TABLE_WIDTH = 2540;
export const TABLE_HEIGHT = 1270;

/** Standard regulation pool ball specs (WPA / BCA). */
export const BALL_DIAMETER = 57.15;
export const BALL_RADIUS = BALL_DIAMETER / 2; // 28.575 mm
export const BALL_MASS = 0.17; // kg (approx 6 oz)

/** Table reference spots (in physics mm coordinates). */
export const HEAD_STRING_X = TABLE_WIDTH * 0.25; // 635 mm (baulk / kitchen line)
export const FOOT_SPOT_X = TABLE_WIDTH * 0.75; // 1905 mm (apex of rack)
export const CENTER_Y = TABLE_HEIGHT * 0.5; // 635 mm

/** Frame geometry (visual wood border around the playing surface in mm). */
export const CUSHION_WIDTH = 62;
export const FRAME_WIDTH = 126;

/**
 * Fixed-timestep simulation parameters.
 * 240 Hz guarantees rock-solid collision resolution and negligible tunneling.
 */
export const FIXED_HZ = 240;
export const FIXED_DT = 1 / FIXED_HZ;
export const MAX_SIMULATION_SECONDS = 18;
export const GRAVITY_MM = 9810; // mm/s^2

/**
 * Calibrated cloth & collision physics parameters.
 * Tuned to match realistic worsted cloth (Simonis 860 feel):
 * - Strong sliding friction produces vivid follow/draw curves.
 * - Low rolling resistance lets hard break shots glide gracefully across 2–3 rails.
 * - Restitution & English coupling make bank shots and sidespin kick naturally.
 */
export const MU_SLIDE = 0.205; // kinetic cloth friction during slip
export const MU_ROLL = 0.0145; // rolling resistance
export const MU_SPIN_DECAY = 0.038; // z-axis pivot friction (r_pivot * mu_z)
export const BALL_RESTITUTION = 0.945; // phenolic resin ball-ball elasticity
export const BALL_TANGENTIAL_FRICTION = 0.055; // collision-induced throw / spin transfer
export const CUSHION_RESTITUTION = 0.785; // rubber rail normal elasticity
export const CUSHION_TANGENTIAL_FRICTION = 0.135; // rail grip for running/reverse English
export const JAW_RESTITUTION = 0.72; // corner/side pocket rounded jaw elasticity

/** Velocity thresholds for clean deterministic stopping without jitter. */
export const SLEEP_LINEAR_SPEED = 5.5; // mm/s
export const SLEEP_ANGULAR_SPEED = 0.22; // rad/s
export const SLIP_EPSILON = 9.0; // mm/s slip speed threshold to lock into pure rolling
export const MAX_SPIN_OFFSET = 0.72; // fraction of ball radius before miscue limit
export const MIN_CUE_SPEED = 240; // mm/s at ~0% power (soft tap)
export const MAX_CUE_SPEED = 6800; // mm/s at 100% power (full break shot)
export const POWER_CURVE_EXPONENT = 1.48; // fine control at low power, punch at high power

/**
 * Pocket mouth openings (realistic generous-club/league cut).
 * Corner mouth opening ~114 mm (2.0 × ball diameter along cushion cut).
 * Side mouth opening ~124 mm (2.17 × ball diameter).
 */
export const CORNER_POCKET_OFFSET = 80; // mm trimmed from each corner along rail nose
export const SIDE_POCKET_HALF_WIDTH = 62; // mm half-opening at middle rails
export const JAW_RADIUS = 18;

const CORNER_DROP_OFFSET = 22; // hole center tucked slightly behind cushion nose
const SIDE_DROP_OFFSET = 46; // side pocket center tucked inside side rail

export const POCKETS: PocketDefinition[] = [
  {
    id: 0,
    name: 'Bottom-Left',
    isCorner: true,
    center: { x: -CORNER_DROP_OFFSET, y: -CORNER_DROP_OFFSET },
    captureRadius: 68,
    visualRadius: 62,
  },
  {
    id: 1,
    name: 'Bottom-Side',
    isCorner: false,
    center: { x: TABLE_WIDTH / 2, y: -SIDE_DROP_OFFSET },
    captureRadius: 64,
    visualRadius: 58,
  },
  {
    id: 2,
    name: 'Bottom-Right',
    isCorner: true,
    center: { x: TABLE_WIDTH + CORNER_DROP_OFFSET, y: -CORNER_DROP_OFFSET },
    captureRadius: 68,
    visualRadius: 62,
  },
  {
    id: 3,
    name: 'Top-Right',
    isCorner: true,
    center: { x: TABLE_WIDTH + CORNER_DROP_OFFSET, y: TABLE_HEIGHT + CORNER_DROP_OFFSET },
    captureRadius: 68,
    visualRadius: 62,
  },
  {
    id: 4,
    name: 'Top-Side',
    isCorner: false,
    center: { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT + SIDE_DROP_OFFSET },
    captureRadius: 64,
    visualRadius: 58,
  },
  {
    id: 5,
    name: 'Top-Left',
    isCorner: true,
    center: { x: -CORNER_DROP_OFFSET, y: TABLE_HEIGHT + CORNER_DROP_OFFSET },
    captureRadius: 68,
    visualRadius: 62,
  },
];

function makeRail(
  id: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  nx: number,
  ny: number,
): RailSegment {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  return {
    id,
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
    normal: { x: nx, y: ny },
    tangent: { x: dx / len, y: dy / len },
  };
}

/** 6 straight cushion nose segments between the 6 pocket mouths. */
export const RAIL_SEGMENTS: RailSegment[] = [
  // Bottom edge (y = 0, normal points +Y)
  makeRail('bottom-left', CORNER_POCKET_OFFSET, 0, TABLE_WIDTH / 2 - SIDE_POCKET_HALF_WIDTH, 0, 0, 1),
  makeRail('bottom-right', TABLE_WIDTH / 2 + SIDE_POCKET_HALF_WIDTH, 0, TABLE_WIDTH - CORNER_POCKET_OFFSET, 0, 0, 1),
  // Top edge (y = TABLE_HEIGHT, normal points -Y)
  makeRail('top-left', CORNER_POCKET_OFFSET, TABLE_HEIGHT, TABLE_WIDTH / 2 - SIDE_POCKET_HALF_WIDTH, TABLE_HEIGHT, 0, -1),
  makeRail('top-right', TABLE_WIDTH / 2 + SIDE_POCKET_HALF_WIDTH, TABLE_HEIGHT, TABLE_WIDTH - CORNER_POCKET_OFFSET, TABLE_HEIGHT, 0, -1),
  // Left edge (x = 0, normal points +X)
  makeRail('left', 0, CORNER_POCKET_OFFSET, 0, TABLE_HEIGHT - CORNER_POCKET_OFFSET, 1, 0),
  // Right edge (x = TABLE_WIDTH, normal points -X)
  makeRail('right', TABLE_WIDTH, CORNER_POCKET_OFFSET, TABLE_WIDTH, TABLE_HEIGHT - CORNER_POCKET_OFFSET, -1, 0),
];

/** Rounded cushion jaws flanking every pocket mouth so balls rattle realistically. */
export const JAW_CIRCLES: JawCircle[] = [
  // Bottom-Left pocket (id 0)
  { id: 'jaw-bl-x', center: { x: CORNER_POCKET_OFFSET, y: -JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 0 },
  { id: 'jaw-bl-y', center: { x: -JAW_RADIUS, y: CORNER_POCKET_OFFSET }, radius: JAW_RADIUS, pocketId: 0 },
  // Bottom-Side pocket (id 1)
  { id: 'jaw-bs-l', center: { x: TABLE_WIDTH / 2 - SIDE_POCKET_HALF_WIDTH, y: -JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 1 },
  { id: 'jaw-bs-r', center: { x: TABLE_WIDTH / 2 + SIDE_POCKET_HALF_WIDTH, y: -JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 1 },
  // Bottom-Right pocket (id 2)
  { id: 'jaw-br-x', center: { x: TABLE_WIDTH - CORNER_POCKET_OFFSET, y: -JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 2 },
  { id: 'jaw-br-y', center: { x: TABLE_WIDTH + JAW_RADIUS, y: CORNER_POCKET_OFFSET }, radius: JAW_RADIUS, pocketId: 2 },
  // Top-Right pocket (id 3)
  { id: 'jaw-tr-x', center: { x: TABLE_WIDTH - CORNER_POCKET_OFFSET, y: TABLE_HEIGHT + JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 3 },
  { id: 'jaw-tr-y', center: { x: TABLE_WIDTH + JAW_RADIUS, y: TABLE_HEIGHT - CORNER_POCKET_OFFSET }, radius: JAW_RADIUS, pocketId: 3 },
  // Top-Side pocket (id 4)
  { id: 'jaw-ts-l', center: { x: TABLE_WIDTH / 2 - SIDE_POCKET_HALF_WIDTH, y: TABLE_HEIGHT + JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 4 },
  { id: 'jaw-ts-r', center: { x: TABLE_WIDTH / 2 + SIDE_POCKET_HALF_WIDTH, y: TABLE_HEIGHT + JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 4 },
  // Top-Left pocket (id 5)
  { id: 'jaw-tl-x', center: { x: CORNER_POCKET_OFFSET, y: TABLE_HEIGHT + JAW_RADIUS }, radius: JAW_RADIUS, pocketId: 5 },
  { id: 'jaw-tl-y', center: { x: -JAW_RADIUS, y: TABLE_HEIGHT - CORNER_POCKET_OFFSET }, radius: JAW_RADIUS, pocketId: 5 },
];

/** Official phenolic pool ball set (0 cue, 1-7 solids, 8 black, 9-15 stripes). */
export const BALL_APPEARANCES: BallAppearance[] = [
  { id: 0, label: 'Cue', group: 'cue', color: '#F7F5EE', isStripe: false, numberColor: '#111111' },
  { id: 1, label: '1', group: 'solids', color: '#EAB308', isStripe: false, numberColor: '#111111' },
  { id: 2, label: '2', group: 'solids', color: '#1D4ED8', isStripe: false, numberColor: '#111111' },
  { id: 3, label: '3', group: 'solids', color: '#DC2626', isStripe: false, numberColor: '#111111' },
  { id: 4, label: '4', group: 'solids', color: '#6D28D9', isStripe: false, numberColor: '#111111' },
  { id: 5, label: '5', group: 'solids', color: '#EA580C', isStripe: false, numberColor: '#111111' },
  { id: 6, label: '6', group: 'solids', color: '#15803D', isStripe: false, numberColor: '#111111' },
  { id: 7, label: '7', group: 'solids', color: '#7F1D1D', isStripe: false, numberColor: '#111111' },
  { id: 8, label: '8', group: 'eight', color: '#141414', isStripe: false, numberColor: '#111111' },
  { id: 9, label: '9', group: 'stripes', color: '#EAB308', isStripe: true, numberColor: '#111111' },
  { id: 10, label: '10', group: 'stripes', color: '#1D4ED8', isStripe: true, numberColor: '#111111' },
  { id: 11, label: '11', group: 'stripes', color: '#DC2626', isStripe: true, numberColor: '#111111' },
  { id: 12, label: '12', group: 'stripes', color: '#6D28D9', isStripe: true, numberColor: '#111111' },
  { id: 13, label: '13', group: 'stripes', color: '#EA580C', isStripe: true, numberColor: '#111111' },
  { id: 14, label: '14', group: 'stripes', color: '#15803D', isStripe: true, numberColor: '#111111' },
  { id: 15, label: '15', group: 'stripes', color: '#7F1D1D', isStripe: true, numberColor: '#111111' },
];

export const TABLE_THEMES: Record<TableThemeId, TableTheme> = {
  'classic-green': {
    id: 'classic-green',
    name: 'Classic Green',
    feltCenter: '#147A4E',
    feltEdge: '#0B4D31',
    feltGrainAlpha: 0.055,
    cushionColor: '#0E623E',
    cushionHighlight: '#1B8F5B',
    cushionShadow: '#07311E',
    woodOuter: '#3F2312',
    woodInner: '#63371D',
    woodHighlight: '#85502D',
    diamondColor: '#ECE5D2',
    metalColor: '#C9A255',
    pocketVoid: '#090909',
    pocketLip: '#1E1A16',
    lineColor: 'rgba(244, 240, 226, 0.24)',
    backdropTop: '#16241E',
    backdropBottom: '#0B120F',
  },
  'tournament-blue': {
    id: 'tournament-blue',
    name: 'Tournament Blue',
    feltCenter: '#1F6CA8',
    feltEdge: '#104570',
    feltGrainAlpha: 0.05,
    cushionColor: '#15568A',
    cushionHighlight: '#2C80C2',
    cushionShadow: '#0B2B45',
    woodOuter: '#1F1B1A',
    woodInner: '#342E2B',
    woodHighlight: '#504742',
    diamondColor: '#F3F4F6',
    metalColor: '#B8C1CC',
    pocketVoid: '#07090C',
    pocketLip: '#1A1E24',
    lineColor: 'rgba(240, 246, 255, 0.28)',
    backdropTop: '#12202E',
    backdropBottom: '#091119',
  },
  'dark-charcoal': {
    id: 'dark-charcoal',
    name: 'Dark Charcoal',
    feltCenter: '#333A42',
    feltEdge: '#1D2227',
    feltGrainAlpha: 0.055,
    cushionColor: '#272D34',
    cushionHighlight: '#434C57',
    cushionShadow: '#121519',
    woodOuter: '#141312',
    woodInner: '#292522',
    woodHighlight: '#423B36',
    diamondColor: '#E8D6B0',
    metalColor: '#C69D53',
    pocketVoid: '#050607',
    pocketLip: '#181818',
    lineColor: 'rgba(232, 214, 176, 0.22)',
    backdropTop: '#1A1D21',
    backdropBottom: '#0D0F12',
  },
  burgundy: {
    id: 'burgundy',
    name: 'Burgundy',
    feltCenter: '#7E2434',
    feltEdge: '#4F141F',
    feltGrainAlpha: 0.055,
    cushionColor: '#661B28',
    cushionHighlight: '#9A3143',
    cushionShadow: '#320B12',
    woodOuter: '#2B1710',
    woodInner: '#4A281A',
    woodHighlight: '#6B3D28',
    diamondColor: '#EFE4CC',
    metalColor: '#D4AF64',
    pocketVoid: '#0A0607',
    pocketLip: '#211517',
    lineColor: 'rgba(244, 232, 210, 0.25)',
    backdropTop: '#261418',
    backdropBottom: '#12090B',
  },
  'luxury-wood': {
    id: 'luxury-wood',
    name: 'Luxury Wood',
    feltCenter: '#1E5E48',
    feltEdge: '#123B2D',
    feltGrainAlpha: 0.05,
    cushionColor: '#184A39',
    cushionHighlight: '#27775C',
    cushionShadow: '#0C261D',
    woodOuter: '#4F2A14',
    woodInner: '#824B27',
    woodHighlight: '#A96B3D',
    diamondColor: '#F6E8C3',
    metalColor: '#DFBA69',
    pocketVoid: '#0B0806',
    pocketLip: '#2E1E14',
    lineColor: 'rgba(246, 232, 195, 0.28)',
    backdropTop: '#251A13',
    backdropBottom: '#120C08',
  },
};

export const TABLE_THEME_LIST: TableTheme[] = Object.values(TABLE_THEMES);

export function getBallAppearance(id: number): BallAppearance {
  return BALL_APPEARANCES[id] ?? BALL_APPEARANCES[0];
}
