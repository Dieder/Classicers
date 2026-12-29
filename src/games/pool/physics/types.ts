/**
 * Core types for the deterministic 8-Ball Pool physics engine.
 *
 * Coordinate System (Right-Handed, real-world millimeters):
 * - Origin (0, 0) is the bottom-left playing-surface corner.
 * - +X runs left -> right along the 2540 mm length (head/kitchen at low X, foot/rack at high X).
 * - +Y runs bottom -> top along the 1270 mm width.
 * - +Z points vertically upward out of the table cloth (ball center rests at z = 0).
 *
 * Rendering converts Y via `screenY = TABLE_HEIGHT - physY` so visual physics match 1:1.
 */

export interface Vector2 {
  x: number;
  y: number;
}

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** Unit quaternion [w, x, y, z] tracking true 3D ball roll and spin orientation. */
export interface Quaternion {
  w: number;
  x: number;
  y: number;
  z: number;
}

export type BallMotionState = 'stationary' | 'sliding' | 'rolling' | 'spinning';

export type BallGroup = 'cue' | 'solids' | 'stripes' | 'eight';

export type TableThemeId =
  | 'classic-green'
  | 'tournament-blue'
  | 'dark-charcoal'
  | 'burgundy'
  | 'luxury-wood';

export interface TableTheme {
  id: TableThemeId;
  name: string;
  feltCenter: string;
  feltEdge: string;
  feltGrainAlpha: number;
  cushionColor: string;
  cushionHighlight: string;
  cushionShadow: string;
  woodOuter: string;
  woodInner: string;
  woodHighlight: string;
  diamondColor: string;
  metalColor: string;
  pocketVoid: string;
  pocketLip: string;
  lineColor: string;
  backdropTop: string;
  backdropBottom: string;
}

export interface BallAppearance {
  id: number;
  label: string;
  group: BallGroup;
  color: string;
  isStripe: boolean;
  numberColor: string;
}

export interface BallPhysicsState {
  id: number;
  position: Vector3;
  velocity: Vector3;
  angularVelocity: Vector3;
  orientation: Quaternion;
  mass: number;
  radius: number;
  isPocketed: boolean;
  /** Pocket index (0..5) when pocketed, else -1. */
  pocketId: number;
  /** Animation progress [0..1] while falling into a pocket (presentation metadata). */
  pocketAnim: number;
  /** World XY where the ball entered the pocket drop. */
  pocketEntry?: Vector2;
  isMoving: boolean;
  motionState: BallMotionState;
}

export interface PocketDefinition {
  id: number;
  name: string;
  isCorner: boolean;
  /** Center of the pocket drop hole (mm). */
  center: Vector2;
  /** Effective drop/capture radius from center (mm). */
  captureRadius: number;
  /** Visual dark hole radius (mm). */
  visualRadius: number;
}

export interface RailSegment {
  id: string;
  /** Segment endpoints in mm (along cushion nose facing the playing surface). */
  a: Vector2;
  b: Vector2;
  /** Unit normal pointing INTO the playing surface. */
  normal: Vector2;
  /** Unit tangent along the cushion from a -> b. */
  tangent: Vector2;
}

export interface JawCircle {
  id: string;
  center: Vector2;
  radius: number;
  pocketId: number;
}

export interface ShotInput {
  playerId: string;
  /** Aim direction angle in radians in physics XY frame (0 = +X, PI/2 = +Y). */
  angle: number;
  /** Normalized shot power in [0..1]. */
  power: number;
  /**
   * Horizontal cue-tip offset in [-1..1] relative to max legal miscue offset.
   * +1 = right English (counter-clockwise viewed from above, kicks right off far rail).
   */
  spinX: number;
  /**
   * Vertical cue-tip offset in [-1..1] relative to max legal miscue offset.
   * +1 = top spin (follow), -1 = back spin (draw).
   */
  spinY: number;
  /** Called pocket index (0..5) or -1 if uncalled. */
  calledPocket?: number;
  /** Optional explicit cue-ball placement applied before strike (for ball-in-hand shots). */
  cueBallPosition?: Vector2;
}

export interface BallContactEvent {
  time: number;
  ballA: number;
  ballB: number;
  impulse: number;
  position: Vector2;
}

export interface RailContactEvent {
  time: number;
  ballId: number;
  railId: string;
  impulse: number;
  position: Vector2;
}

export interface PocketEvent {
  time: number;
  ballId: number;
  pocketId: number;
  pocketName: string;
}

export interface CueStrikeEvent {
  time: number;
  playerId: string;
  angle: number;
  power: number;
  speed: number;
  spinX: number;
  spinY: number;
}

export type FoulReason =
  | 'scratch'
  | 'no-contact'
  | 'wrong-first-contact'
  | 'no-rail-after-contact'
  | 'illegal-break'
  | 'early-eight-ball'
  | 'eight-ball-wrong-pocket'
  | 'scratch-on-eight-ball'
  | 'shot-clock'
  | 'out-of-turn';

export interface ShotResult {
  playerId: string;
  shot: ShotInput;
  duration: number;
  timedOut: boolean;
  cueStrike: CueStrikeEvent;
  firstContactBallId: number | null;
  pocketedBallIds: number[];
  cueBallPocketed: boolean;
  railContacts: RailContactEvent[];
  ballContacts: BallContactEvent[];
  pocketEvents: PocketEvent[];
  /** Number of distinct object balls that touched a rail during this shot. */
  objectBallsHitRail: number[];
  /** Whether any ball hit a rail OR was pocketed after the first object-ball contact. */
  railOrPocketAfterFirstContact: boolean;
  /** Populated by the rules engine (empty from pure physics simulation). */
  foulReasons: FoulReason[];
  nextPlayerId: string;
  gameOver: boolean;
  winnerId: string | null;
  summary: string;
}

export interface ReplayBallSnapshot {
  id: number;
  x: number;
  y: number;
  z: number;
  qw: number;
  qx: number;
  qy: number;
  qz: number;
  isPocketed: boolean;
  pocketId: number;
  pocketAnim: number;
}

export interface ReplayFrame {
  time: number;
  balls: ReplayBallSnapshot[];
  soundEvents?: { type: 'cue' | 'ball' | 'rail' | 'pocket'; intensity: number }[];
}

export type AssistLevel = 'beginner' | 'intermediate' | 'expert';

export interface TrajectoryPrediction {
  cuePath: Vector2[];
  contactPoint: Vector2 | null;
  ghostBallCenter: Vector2 | null;
  targetBallId: number | null;
  objectPath: Vector2[];
  cuePostContactPath: Vector2[];
  cueRailBouncePath: Vector2[];
  objectPocketId: number | null;
  isIllegalTarget: boolean;
}
