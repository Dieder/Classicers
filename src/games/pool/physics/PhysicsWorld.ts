import {
  BALL_MASS,
  BALL_RADIUS,
  BALL_RESTITUTION,
  BALL_TANGENTIAL_FRICTION,
  CENTER_Y,
  CUSHION_RESTITUTION,
  CUSHION_TANGENTIAL_FRICTION,
  FIXED_DT,
  FOOT_SPOT_X,
  GRAVITY_MM,
  HEAD_STRING_X,
  JAW_CIRCLES,
  JAW_RESTITUTION,
  MAX_CUE_SPEED,
  MAX_SIMULATION_SECONDS,
  MAX_SPIN_OFFSET,
  MIN_CUE_SPEED,
  MU_ROLL,
  MU_SLIDE,
  MU_SPIN_DECAY,
  POCKETS,
  POWER_CURVE_EXPONENT,
  RAIL_SEGMENTS,
  SLEEP_ANGULAR_SPEED,
  SLEEP_LINEAR_SPEED,
  SLIP_EPSILON,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from './constants';
import type {
  AssistLevel,
  BallContactEvent,
  BallPhysicsState,
  CueStrikeEvent,
  PocketEvent,
  Quaternion,
  RailContactEvent,
  ReplayBallSnapshot,
  ReplayFrame,
  ShotInput,
  ShotResult,
  TrajectoryPrediction,
  Vector2,
} from './types';

/** Deterministic PRNG (Mulberry32) so racks and online replays stay 100% reproducible. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function identityQuat(): Quaternion {
  return { w: 1, x: 0, y: 0, z: 0 };
}

/** Exact exponential-map quaternion integration for world-space angular velocity omega. */
export function integrateOrientation(q: Quaternion, wx: number, wy: number, wz: number, dt: number): Quaternion {
  const speed = Math.hypot(wx, wy, wz);
  if (speed < 1e-6) return q;

  const halfAngle = 0.5 * speed * dt;
  const s = Math.sin(halfAngle) / speed;
  const dw = Math.cos(halfAngle);
  const dx = wx * s;
  const dy = wy * s;
  const dz = wz * s;

  // q_next = dq ⊗ q
  const nw = dw * q.w - dx * q.x - dy * q.y - dz * q.z;
  const nx = dw * q.x + dx * q.w + dy * q.z - dz * q.y;
  const ny = dw * q.y - dx * q.z + dy * q.w + dz * q.x;
  const nz = dw * q.z + dx * q.y - dy * q.x + dz * q.w;

  const len = Math.hypot(nw, nx, ny, nz) || 1;
  return { w: nw / len, x: nx / len, y: ny / len, z: nz / len };
}

/** Random deterministic visual orientation so racked balls look natural and lively. */
function randomOrientation(rng: () => number): Quaternion {
  const u1 = rng();
  const u2 = rng() * Math.PI * 2;
  const u3 = rng() * Math.PI * 2;
  const s1 = Math.sqrt(1 - u1);
  const s2 = Math.sqrt(u1);
  return {
    w: s2 * Math.cos(u3),
    x: s1 * Math.sin(u2),
    y: s1 * Math.cos(u2),
    z: s2 * Math.sin(u3),
  };
}

export function createBall(id: number, x: number, y: number, orientation?: Quaternion): BallPhysicsState {
  return {
    id,
    position: { x, y, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    orientation: orientation ? { ...orientation } : identityQuat(),
    mass: BALL_MASS,
    radius: BALL_RADIUS,
    isPocketed: false,
    pocketId: -1,
    pocketAnim: 0,
    isMoving: false,
    motionState: 'stationary',
  };
}

export function cloneBalls(balls: BallPhysicsState[]): BallPhysicsState[] {
  return balls.map((b) => ({
    ...b,
    position: { ...b.position },
    velocity: { ...b.velocity },
    angularVelocity: { ...b.angularVelocity },
    orientation: { ...b.orientation },
    pocketEntry: b.pocketEntry ? { ...b.pocketEntry } : undefined,
  }));
}

export function snapshotBalls(balls: BallPhysicsState[]): ReplayBallSnapshot[] {
  return balls.map((b) => ({
    id: b.id,
    x: b.position.x,
    y: b.position.y,
    z: b.position.z,
    qw: b.orientation.w,
    qx: b.orientation.x,
    qy: b.orientation.y,
    qz: b.orientation.z,
    isPocketed: b.isPocketed,
    pocketId: b.pocketId,
    pocketAnim: b.pocketAnim,
  }));
}

/**
 * Generates a standard legal WPA 8-Ball rack:
 * - 8-ball placed in the exact center (row 3, col 2).
 * - One solid (1-7) and one stripe (9-15) in opposite rear corners.
 * - Remaining 12 balls shuffled deterministically from `seed`.
 */
export function createStandardRack(seed = 42): BallPhysicsState[] {
  const rng = createRng(seed);
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];

  const shuffle = <T,>(arr: T[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  shuffle(solids);
  shuffle(stripes);

  const cornerA = rng() < 0.5 ? solids.pop()! : stripes.pop()!;
  const cornerB = cornerA <= 7 ? stripes.pop()! : solids.pop()!;
  const middle = shuffle([...solids, ...stripes]);

  // 15 triangle slots (row 0..4). Slot 4 = center (8-ball), slots 10 & 14 = rear corners.
  const order: number[] = [];
  let midIdx = 0;
  for (let slot = 0; slot < 15; slot++) {
    if (slot === 4) order.push(8);
    else if (slot === 10) order.push(cornerA);
    else if (slot === 14) order.push(cornerB);
    else order.push(middle[midIdx++]);
  }

  const balls: BallPhysicsState[] = [];
  // Cue ball starts centered slightly behind the head string for clean break.
  balls.push(createBall(0, HEAD_STRING_X - 2, CENTER_Y, identityQuat()));

  const spacing = BALL_RADIUS * 2 + 0.35; // tight rack without initial solver overlap
  const rowDx = spacing * Math.cos(Math.PI / 6);

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    const rowX = FOOT_SPOT_X + row * rowDx;
    const startY = CENTER_Y - (row * spacing) / 2;
    for (let col = 0; col <= row; col++) {
      const ballId = order[idx++];
      const y = startY + col * spacing;
      // Keep 8-ball slightly upright so the "8" badge is clearly legible from above
      const orient =
        ballId === 8
          ? { w: 0.99, x: 0.08, y: -0.05, z: 0.08 }
          : randomOrientation(rng);
      const len = Math.hypot(orient.w, orient.x, orient.y, orient.z) || 1;
      balls.push(
        createBall(ballId, rowX, y, {
          w: orient.w / len,
          x: orient.x / len,
          y: orient.y / len,
          z: orient.z / len,
        }),
      );
    }
  }

  balls.sort((a, b) => a.id - b.id);
  return balls;
}

/** Validates whether placing the cue ball at (x, y) is legal (no overlap, inside bounds, optional kitchen). */
export function isValidCueBallPosition(
  x: number,
  y: number,
  balls: BallPhysicsState[],
  behindHeadString = false,
): boolean {
  const margin = BALL_RADIUS + 2;
  const maxX = behindHeadString ? HEAD_STRING_X - BALL_RADIUS * 0.15 : TABLE_WIDTH - margin;
  if (x < margin || x > maxX) return false;
  if (y < margin || y > TABLE_HEIGHT - margin) return false;

  // Reject dropping directly over a pocket opening
  for (const p of POCKETS) {
    if (Math.hypot(x - p.center.x, y - p.center.y) < p.captureRadius + BALL_RADIUS * 0.35) {
      return false;
    }
  }

  // Reject overlap with any active object ball
  const minDist = BALL_RADIUS * 2 + 1.5;
  for (const b of balls) {
    if (b.id === 0 || b.isPocketed) continue;
    if (Math.hypot(x - b.position.x, y - b.position.y) < minDist) {
      return false;
    }
  }

  return true;
}

/** Clamps a desired cue ball drag position to the nearest valid spot on the felt. */
export function clampCueBallPosition(
  x: number,
  y: number,
  balls: BallPhysicsState[],
  behindHeadString = false,
): Vector2 {
  const margin = BALL_RADIUS + 2.5;
  const maxX = behindHeadString ? HEAD_STRING_X - BALL_RADIUS * 0.2 : TABLE_WIDTH - margin;
  let cx = Math.max(margin, Math.min(maxX, x));
  let cy = Math.max(margin, Math.min(TABLE_HEIGHT - margin, y));

  // Push out of pocket mouths
  for (const p of POCKETS) {
    const dx = cx - p.center.x;
    const dy = cy - p.center.y;
    const d = Math.hypot(dx, dy);
    const minP = p.captureRadius + BALL_RADIUS * 0.45;
    if (d < minP) {
      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      cx = p.center.x + nx * minP;
      cy = p.center.y + ny * minP;
    }
  }

  // Iterative push out from object balls
  const minDist = BALL_RADIUS * 2 + 2.2;
  for (let iter = 0; iter < 6; iter++) {
    for (const b of balls) {
      if (b.id === 0 || b.isPocketed) continue;
      const dx = cx - b.position.x;
      const dy = cy - b.position.y;
      const d = Math.hypot(dx, dy);
      if (d < minDist) {
        const nx = d > 1e-4 ? dx / d : -1;
        const ny = d > 1e-4 ? dy / d : 0;
        cx = b.position.x + nx * minDist;
        cy = b.position.y + ny * minDist;
      }
    }
    cx = Math.max(margin, Math.min(maxX, cx));
    cy = Math.max(margin, Math.min(TABLE_HEIGHT - margin, cy));
  }

  return { x: cx, y: cy };
}

/** Converts normalized power [0..1] into initial cue-ball launch speed (mm/s). */
export function powerToSpeed(power: number): number {
  const p = Math.max(0.02, Math.min(1, power));
  return MIN_CUE_SPEED + (MAX_CUE_SPEED - MIN_CUE_SPEED) * Math.pow(p, POWER_CURVE_EXPONENT);
}

/** Clamps (spinX, spinY) inside the legal circular miscue limit (radius <= 1). */
export function clampSpin(spinX: number, spinY: number): { spinX: number; spinY: number } {
  const len = Math.hypot(spinX, spinY);
  if (len <= 1) return { spinX, spinY };
  return { spinX: spinX / len, spinY: spinY / len };
}

/**
 * Applies a realistic cue-tip strike to the cue ball using rigid-body impulse equations.
 * - `spinY > 0`: topspin / follow
 * - `spinY < 0`: backspin / draw
 * - `spinX > 0`: right English (CCW viewed from above, kicks right off far rail)
 */
export function applyCueStrike(balls: BallPhysicsState[], shot: ShotInput, time = 0): CueStrikeEvent {
  const cue = balls.find((b) => b.id === 0);
  const clamped = clampSpin(shot.spinX, shot.spinY);
  const clampedPower = Math.max(0.02, Math.min(1, shot.power));
  const speed = powerToSpeed(clampedPower);

  if (cue) {
    if (shot.cueBallPosition) {
      cue.position.x = shot.cueBallPosition.x;
      cue.position.y = shot.cueBallPosition.y;
    }
    cue.position.z = 0;
    cue.isPocketed = false;
    cue.pocketId = -1;
    cue.pocketAnim = 0;
    cue.pocketEntry = undefined;

    const ux = Math.cos(shot.angle);
    const uy = Math.sin(shot.angle);

    cue.velocity.x = ux * speed;
    cue.velocity.y = uy * speed;
    cue.velocity.z = 0;

    // Offset on cue-ball face in mm
    const maxOffset = MAX_SPIN_OFFSET * cue.radius;
    const dx = clamped.spinX * maxOffset;
    const dy = clamped.spinY * maxOffset;

    // Solid sphere angular velocity from eccentric horizontal impulse:
    // ω = (5 / (2 * R^2)) * (r_offset × v_dir) * speed
    const factor = 5 / (2 * cue.radius * cue.radius);
    const wTop = factor * dy * speed; // positive = follow along aim direction
    // Right-handed roll vector for motion along (ux, uy) is (-uy, ux, 0)
    cue.angularVelocity.x = wTop * -uy;
    cue.angularVelocity.y = wTop * ux;
    // Right English (+spinX) produces +ωz (counter-clockwise viewed from above)
    cue.angularVelocity.z = factor * dx * speed;

    cue.isMoving = true;
    cue.motionState = 'sliding';
  }

  return {
    time,
    playerId: shot.playerId,
    angle: shot.angle,
    power: clampedPower,
    speed,
    spinX: clamped.spinX,
    spinY: clamped.spinY,
  };
}

export interface StepCallbacks {
  onBallContact?: (ev: BallContactEvent) => void;
  onRailContact?: (ev: RailContactEvent) => void;
  onPocket?: (ev: PocketEvent) => void;
}

/**
 * Advances all balls by one fixed timestep `dt` (default 1/240s).
 * Returns true if any ball is still actively moving or animating into a pocket.
 */
export function stepPhysics(
  balls: BallPhysicsState[],
  dt: number,
  elapsedTime: number,
  callbacks?: StepCallbacks,
): boolean {
  let anyActive = false;
  const n = balls.length;

  // 1. Check pocket lip gravity assist & advance pocketed falling animations
  for (let i = 0; i < n; i++) {
    const b = balls[i];
    if (b.isPocketed) {
      if (b.pocketAnim < 1) {
        b.pocketAnim = Math.min(1, b.pocketAnim + dt * 3.4);
        const pocket = POCKETS[b.pocketId];
        if (pocket) {
          const pull = 1 - Math.exp(-dt * 14);
          b.position.x += (pocket.center.x - b.position.x) * pull;
          b.position.y += (pocket.center.y - b.position.y) * pull;
          b.position.z = -b.pocketAnim * BALL_RADIUS * 1.9;
          b.orientation = integrateOrientation(
            b.orientation,
            b.angularVelocity.x * 0.4,
            b.angularVelocity.y * 0.4,
            b.angularVelocity.z * 0.4,
            dt,
          );
        }
        anyActive = true;
      }
      continue;
    }

    // Subtle gravity drop right on the pocket lip so slow balls tip in naturally
    for (let p = 0; p < POCKETS.length; p++) {
      const pocket = POCKETS[p];
      const dx = pocket.center.x - b.position.x;
      const dy = pocket.center.y - b.position.y;
      const d = Math.hypot(dx, dy);
      if (d < pocket.captureRadius) {
        b.isPocketed = true;
        b.pocketId = pocket.id;
        b.pocketAnim = 0.02;
        b.pocketEntry = { x: b.position.x, y: b.position.y };
        b.isMoving = false;
        b.motionState = 'stationary';
        anyActive = true;
        callbacks?.onPocket?.({
          time: elapsedTime,
          ballId: b.id,
          pocketId: pocket.id,
          pocketName: pocket.name,
        });
        break;
      } else if (d < pocket.captureRadius + 24) {
        const slope = (pocket.captureRadius + 24 - d) / 24;
        const accel = slope * slope * 2100;
        const invD = 1 / Math.max(d, 1e-4);
        b.velocity.x += dx * invD * accel * dt;
        b.velocity.y += dy * invD * accel * dt;
      }
    }
  }

  // 2. Integrate positions, cloth friction (sliding -> rolling -> spinning -> stationary), and quaternion orientation
  for (let i = 0; i < n; i++) {
    const b = balls[i];
    if (b.isPocketed) continue;

    let vx = b.velocity.x;
    let vy = b.velocity.y;
    let wx = b.angularVelocity.x;
    let wy = b.angularVelocity.y;
    let wz = b.angularVelocity.z;

    const r = b.radius;

    // Move linearly first (semi-implicit midpoint-feel with 240 Hz step)
    b.position.x += vx * dt;
    b.position.y += vy * dt;

    // Z-axis spin (English) decay from cloth pivot friction
    if (Math.abs(wz) > 0) {
      const dwz = ((5 * MU_SPIN_DECAY * GRAVITY_MM) / (2 * r)) * dt;
      if (Math.abs(wz) <= dwz) wz = 0;
      else wz -= Math.sign(wz) * dwz;
    }

    // Cloth contact slip velocity: v_slip = v + ω × (0, 0, -r) = (vx - r*wy, vy + r*wx)
    const slipX = vx - r * wy;
    const slipY = vy + r * wx;
    const slipSpeed = Math.hypot(slipX, slipY);

    let remainingDt = dt;

    if (slipSpeed > SLIP_EPSILON) {
      b.motionState = 'sliding';
      // Rate at which slip magnitude drops for a solid sphere under kinetic friction: 3.5 * mu_slide * g
      const slipDecel = 3.5 * MU_SLIDE * GRAVITY_MM;
      const tLock = slipSpeed / slipDecel;
      const slideDt = Math.min(remainingDt, tLock);

      const ux = slipX / slipSpeed;
      const uy = slipY / slipSpeed;

      const ax = -MU_SLIDE * GRAVITY_MM * ux;
      const ay = -MU_SLIDE * GRAVITY_MM * uy;

      vx += ax * slideDt;
      vy += ay * slideDt;
      // α = (5 / (2*r)) * (ay, -ax)
      const alphaFactor = 5 / (2 * r);
      wx += alphaFactor * ay * slideDt;
      wy += alphaFactor * -ax * slideDt;

      remainingDt -= slideDt;

      if (tLock <= dt) {
        // Snap cleanly into pure rolling without overshoot
        wx = -vy / r;
        wy = vx / r;
        b.motionState = 'rolling';
      }
    }

    if (remainingDt > 0) {
      const speed = Math.hypot(vx, vy);
      if (speed > 0.01) {
        const decel = MU_ROLL * GRAVITY_MM * remainingDt;
        if (speed <= decel) {
          vx = 0;
          vy = 0;
          wx = 0;
          wy = 0;
        } else {
          const scale = (speed - decel) / speed;
          vx *= scale;
          vy *= scale;
          wx = -vy / r;
          wy = vx / r;
          b.motionState = 'rolling';
        }
      } else {
        vx = 0;
        vy = 0;
        wx = 0;
        wy = 0;
      }
    }

    const linSpeed = Math.hypot(vx, vy);
    const xyAngSpeed = Math.hypot(wx, wy);

    if (linSpeed < SLEEP_LINEAR_SPEED && xyAngSpeed < SLEEP_ANGULAR_SPEED) {
      vx = 0;
      vy = 0;
      wx = 0;
      wy = 0;
      if (Math.abs(wz) < SLEEP_ANGULAR_SPEED) {
        wz = 0;
        b.isMoving = false;
        b.motionState = 'stationary';
      } else {
        b.isMoving = true;
        b.motionState = 'spinning';
      }
    } else {
      b.isMoving = true;
      anyActive = true;
    }

    if (b.isMoving) anyActive = true;

    b.velocity.x = vx;
    b.velocity.y = vy;
    b.velocity.z = 0;
    b.angularVelocity.x = wx;
    b.angularVelocity.y = wy;
    b.angularVelocity.z = wz;

    if (b.isMoving) {
      b.orientation = integrateOrientation(b.orientation, wx, wy, wz, dt);
    }
  }

  // 3. Ball-ball collision resolution (2 passes to cleanly handle tight racks & clusters)
  const contactRecorded = callbacks?.onBallContact ? new Set<number>() : null;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.isPocketed) continue;

      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.isPocketed) continue;

        const dx = b.position.x - a.position.x;
        const dy = b.position.y - a.position.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq >= minDist * minDist) continue;

        const dist = Math.sqrt(distSq);
        const nx = dist > 1e-6 ? dx / dist : 1;
        const ny = dist > 1e-6 ? dy / dist : 0;

        // Separate overlap symmetrically
        const overlap = minDist - dist;
        if (overlap > 0) {
          const half = overlap * 0.5 + 0.005;
          a.position.x -= nx * half;
          a.position.y -= ny * half;
          b.position.x += nx * half;
          b.position.y += ny * half;
        }

        // Relative velocity along contact normal
        const rvx = b.velocity.x - a.velocity.x;
        const rvy = b.velocity.y - a.velocity.y;
        const vn = rvx * nx + rvy * ny;

        if (vn >= 0) continue; // separating

        const effMass = (a.mass * b.mass) / (a.mass + b.mass);
        const jn = -(1 + BALL_RESTITUTION) * vn * effMass;

        a.velocity.x -= (jn / a.mass) * nx;
        a.velocity.y -= (jn / a.mass) * ny;
        b.velocity.x += (jn / b.mass) * nx;
        b.velocity.y += (jn / b.mass) * ny;

        // Tangential friction: collision-induced throw + English spin transfer
        const tx = -ny;
        const ty = nx;

        // Surface velocity at contact point on A (+R*n) and B (-R*n)
        const vAx = a.velocity.x + a.angularVelocity.y * 0 - a.angularVelocity.z * a.radius * ny;
        const vAy = a.velocity.y + a.angularVelocity.z * a.radius * nx;
        const vBx = b.velocity.x + b.angularVelocity.z * b.radius * ny;
        const vBy = b.velocity.y - b.angularVelocity.z * b.radius * nx;

        const vtRel = (vBx - vAx) * tx + (vBy - vAy) * ty;
        const maxJt = BALL_TANGENTIAL_FRICTION * jn;
        const jtNoSlip = (effMass / 3.5) * Math.abs(vtRel); // rigid sphere tangential inertia factor
        const jtMag = Math.min(maxJt, jtNoSlip);
        const jt = vtRel > 0 ? -jtMag : jtMag;

        a.velocity.x -= (jt / a.mass) * tx;
        a.velocity.y -= (jt / a.mass) * ty;
        b.velocity.x += (jt / b.mass) * tx;
        b.velocity.y += (jt / b.mass) * ty;

        // Torque transfer about Z-axis from tangential impulse (throw spin / gearing)
        const inertiaA = 0.4 * a.mass * a.radius * a.radius;
        const inertiaB = 0.4 * b.mass * b.radius * b.radius;
        const tauZ = jt * a.radius;
        a.angularVelocity.z -= tauZ / inertiaA;
        b.angularVelocity.z -= tauZ / inertiaB;

        a.isMoving = true;
        b.isMoving = true;
        a.motionState = 'sliding';
        b.motionState = 'sliding';
        anyActive = true;

        const pairKey = a.id * 32 + b.id;
        if (callbacks?.onBallContact && jn > 1.5 && !contactRecorded?.has(pairKey)) {
          contactRecorded?.add(pairKey);
          callbacks.onBallContact({
            time: elapsedTime,
            ballA: a.id,
            ballB: b.id,
            impulse: jn,
            position: { x: a.position.x + nx * a.radius, y: a.position.y + ny * a.radius },
          });
        }
      }
    }
  }

  // 4. Cushion rail & rounded pocket-jaw collisions
  for (let i = 0; i < n; i++) {
    const b = balls[i];
    if (b.isPocketed) continue;

    // Straight cushion segments
    for (let rIdx = 0; rIdx < RAIL_SEGMENTS.length; rIdx++) {
      const rail = RAIL_SEGMENTS[rIdx];
      const abx = rail.b.x - rail.a.x;
      const aby = rail.b.y - rail.a.y;
      const abLenSq = abx * abx + aby * aby;
      let t = ((b.position.x - rail.a.x) * abx + (b.position.y - rail.a.y) * aby) / abLenSq;
      if (t < 0 || t > 1) continue; // jaws handle pocket-mouth corners cleanly

      const cx = rail.a.x + abx * t;
      const cy = rail.a.y + aby * t;
      const signedDist = (b.position.x - cx) * rail.normal.x + (b.position.y - cy) * rail.normal.y;

      if (signedDist < b.radius && signedDist > -b.radius * 1.45) {
        const push = b.radius - signedDist;
        b.position.x += rail.normal.x * push;
        b.position.y += rail.normal.y * push;

        const vn = b.velocity.x * rail.normal.x + b.velocity.y * rail.normal.y;
        if (vn < 0) {
          const jn = -(1 + CUSHION_RESTITUTION) * vn * b.mass;
          b.velocity.x += (jn / b.mass) * rail.normal.x;
          b.velocity.y += (jn / b.mass) * rail.normal.y;

          // Contact vector from ball center to cushion nose: r = -R * normal
          const rx = -b.radius * rail.normal.x;
          const ry = -b.radius * rail.normal.y;

          // Surface velocity at rail contact: v + ω × (rx, ry, 0)
          const surfVx = b.velocity.x - b.angularVelocity.z * ry;
          const surfVy = b.velocity.y + b.angularVelocity.z * rx;
          const vt = surfVx * rail.tangent.x + surfVy * rail.tangent.y;

          // Tangential friction impulse for running / reverse English!
          const maxJt = CUSHION_TANGENTIAL_FRICTION * jn;
          const jtDesired = -(b.mass / 3.5) * vt;
          const jt = Math.max(-maxJt, Math.min(maxJt, jtDesired));

          b.velocity.x += (jt / b.mass) * rail.tangent.x;
          b.velocity.y += (jt / b.mass) * rail.tangent.y;

          // Update z-spin from rail grip: τz = rx * Fy - ry * Fx
          const fy = jt * rail.tangent.y;
          const fx = jt * rail.tangent.x;
          const inertia = 0.4 * b.mass * b.radius * b.radius;
          b.angularVelocity.z += (rx * fy - ry * fx) / inertia;

          // Slightly damp vertical roll component on bounce so draw/follow feels authentic
          b.angularVelocity.x *= 0.88;
          b.angularVelocity.y *= 0.88;

          b.isMoving = true;
          b.motionState = 'sliding';
          anyActive = true;

          if (callbacks?.onRailContact && jn > 1.2) {
            callbacks.onRailContact({
              time: elapsedTime,
              ballId: b.id,
              railId: rail.id,
              impulse: jn,
              position: { x: cx, y: cy },
            });
          }
        }
      }
    }

    // Rounded pocket jaw circles
    for (let jIdx = 0; jIdx < JAW_CIRCLES.length; jIdx++) {
      const jaw = JAW_CIRCLES[jIdx];
      const dx = b.position.x - jaw.center.x;
      const dy = b.position.y - jaw.center.y;
      const minDist = b.radius + jaw.radius;
      const distSq = dx * dx + dy * dy;

      if (distSq >= minDist * minDist) continue;
      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-6 ? dx / dist : 0;
      const ny = dist > 1e-6 ? dy / dist : 1;

      const push = minDist - dist;
      b.position.x += nx * push;
      b.position.y += ny * push;

      const vn = b.velocity.x * nx + b.velocity.y * ny;
      if (vn < 0) {
        const jn = -(1 + JAW_RESTITUTION) * vn * b.mass;
        b.velocity.x += (jn / b.mass) * nx;
        b.velocity.y += (jn / b.mass) * ny;

        const tx = -ny;
        const ty = nx;
        const rx = -b.radius * nx;
        const ry = -b.radius * ny;
        const vt = (b.velocity.x - b.angularVelocity.z * ry) * tx + (b.velocity.y + b.angularVelocity.z * rx) * ty;
        const maxJt = CUSHION_TANGENTIAL_FRICTION * 0.9 * jn;
        const jt = Math.max(-maxJt, Math.min(maxJt, -(b.mass / 3.5) * vt));

        b.velocity.x += (jt / b.mass) * tx;
        b.velocity.y += (jt / b.mass) * ty;
        const inertia = 0.4 * b.mass * b.radius * b.radius;
        b.angularVelocity.z += (rx * (jt * ty) - ry * (jt * tx)) / inertia;

        b.isMoving = true;
        b.motionState = 'sliding';
        anyActive = true;

        if (callbacks?.onRailContact && jn > 1.2) {
          callbacks.onRailContact({
            time: elapsedTime,
            ballId: b.id,
            railId: jaw.id,
            impulse: jn,
            position: { x: jaw.center.x + nx * jaw.radius, y: jaw.center.y + ny * jaw.radius },
          });
        }
      }
    }

    // Safety containment: if a ball somehow moves beyond outer walls outside pocket capture,
    // either drop it into the closest pocket or clamp it strictly back inside the cushions.
    if (
      b.position.x < -85 ||
      b.position.x > TABLE_WIDTH + 85 ||
      b.position.y < -85 ||
      b.position.y > TABLE_HEIGHT + 85
    ) {
      let bestP = POCKETS[0];
      let bestD = Infinity;
      for (const p of POCKETS) {
        const d = Math.hypot(b.position.x - p.center.x, b.position.y - p.center.y);
        if (d < bestD) {
          bestD = d;
          bestP = p;
        }
      }
      if (bestD < 130) {
        b.isPocketed = true;
        b.pocketId = bestP.id;
        b.pocketAnim = 0.1;
        b.pocketEntry = { x: b.position.x, y: b.position.y };
        b.isMoving = false;
        b.motionState = 'stationary';
        callbacks?.onPocket?.({
          time: elapsedTime,
          ballId: b.id,
          pocketId: bestP.id,
          pocketName: bestP.name,
        });
      } else {
        b.position.x = Math.max(b.radius, Math.min(TABLE_WIDTH - b.radius, b.position.x));
        b.position.y = Math.max(b.radius, Math.min(TABLE_HEIGHT - b.radius, b.position.y));
        b.velocity.x *= -0.5;
        b.velocity.y *= -0.5;
      }
    }
  }

  return anyActive;
}

export interface SimulateShotOptions {
  maxSeconds?: number;
  recordReplay?: boolean;
  replaySampleEvery?: number; // sample every N physics steps (default 4 => 60 FPS replay)
}

export interface SimulateShotOutput {
  finalBalls: BallPhysicsState[];
  result: ShotResult;
  replayFrames: ReplayFrame[];
}

/**
 * Deterministically simulates a complete shot from rest until all balls stop.
 * Used identically by:
 * - Headless AI candidate evaluation
 * - Automated physics/rules unit tests
 * - Server/client parity verification in online multiplayer
 */
export function simulateShot(
  initialBalls: BallPhysicsState[],
  shot: ShotInput,
  options: SimulateShotOptions = {},
): SimulateShotOutput {
  const balls = cloneBalls(initialBalls);
  const maxSeconds = options.maxSeconds ?? MAX_SIMULATION_SECONDS;
  const maxSteps = Math.ceil(maxSeconds / FIXED_DT);
  const recordReplay = options.recordReplay ?? false;
  const sampleEvery = options.replaySampleEvery ?? 4;

  const cueStrike = applyCueStrike(balls, shot, 0);

  const ballContacts: BallContactEvent[] = [];
  const railContacts: RailContactEvent[] = [];
  const pocketEvents: PocketEvent[] = [];
  const objectBallsHitRailSet = new Set<number>();
  const pocketedBallIds: number[] = [];

  let firstContactBallId: number | null = null;
  let firstContactTime = Infinity;
  let cueBallPocketed = false;
  let railOrPocketAfterFirstContact = false;

  const replayFrames: ReplayFrame[] = [];
  let pendingSounds: { type: 'cue' | 'ball' | 'rail' | 'pocket'; intensity: number }[] = [
    { type: 'cue', intensity: shot.power },
  ];

  const callbacks: StepCallbacks = {
    onBallContact: (ev) => {
      ballContacts.push(ev);
      if (firstContactBallId === null && (ev.ballA === 0 || ev.ballB === 0)) {
        firstContactBallId = ev.ballA === 0 ? ev.ballB : ev.ballA;
        firstContactTime = ev.time;
      }
      if (recordReplay) {
        pendingSounds.push({ type: 'ball', intensity: Math.min(1, ev.impulse / 750) });
      }
    },
    onRailContact: (ev) => {
      railContacts.push(ev);
      if (ev.ballId !== 0) objectBallsHitRailSet.add(ev.ballId);
      if (ev.time >= firstContactTime) {
        railOrPocketAfterFirstContact = true;
      }
      if (recordReplay) {
        pendingSounds.push({ type: 'rail', intensity: Math.min(1, ev.impulse / 700) });
      }
    },
    onPocket: (ev) => {
      pocketEvents.push(ev);
      if (ev.ballId === 0) {
        cueBallPocketed = true;
      } else {
        pocketedBallIds.push(ev.ballId);
      }
      if (ev.ballId !== 0 && ev.time >= firstContactTime) {
        railOrPocketAfterFirstContact = true;
      }
      if (recordReplay) {
        pendingSounds.push({ type: 'pocket', intensity: 1 });
      }
    },
  };

  if (recordReplay) {
    replayFrames.push({ time: 0, balls: snapshotBalls(balls), soundEvents: pendingSounds });
    pendingSounds = [];
  }

  let elapsed = 0;
  let timedOut = false;

  for (let step = 1; step <= maxSteps; step++) {
    elapsed = step * FIXED_DT;
    const active = stepPhysics(balls, FIXED_DT, elapsed, callbacks);

    if (recordReplay && (step % sampleEvery === 0 || !active)) {
      replayFrames.push({
        time: elapsed,
        balls: snapshotBalls(balls),
        soundEvents: pendingSounds.length ? pendingSounds : undefined,
      });
      pendingSounds = [];
    }

    if (!active) break;
    if (step === maxSteps) {
      timedOut = true;
      for (const b of balls) {
        if (!b.isPocketed) {
          b.velocity.x = 0;
          b.velocity.y = 0;
          b.angularVelocity.x = 0;
          b.angularVelocity.y = 0;
          b.angularVelocity.z = 0;
          b.isMoving = false;
          b.motionState = 'stationary';
        }
      }
    }
  }

  const result: ShotResult = {
    playerId: shot.playerId,
    shot,
    duration: elapsed,
    timedOut,
    cueStrike,
    firstContactBallId,
    pocketedBallIds,
    cueBallPocketed,
    railContacts,
    ballContacts,
    pocketEvents,
    objectBallsHitRail: Array.from(objectBallsHitRailSet),
    railOrPocketAfterFirstContact,
    foulReasons: [],
    nextPlayerId: shot.playerId,
    gameOver: false,
    winnerId: null,
    summary: '',
  };

  return { finalBalls: balls, result, replayFrames };
}

/**
 * Simulation-based trajectory predictor powered by the EXACT same 240 Hz `stepPhysics` loop.
 * Never fakes paths with raycasts — spin, throw, and rail rebound reflect real engine behavior.
 */
export function predictTrajectory(
  balls: BallPhysicsState[],
  shot: ShotInput,
  assistLevel: AssistLevel,
  isTargetLegal?: (ballId: number) => boolean,
): TrajectoryPrediction {
  const empty: TrajectoryPrediction = {
    cuePath: [],
    contactPoint: null,
    ghostBallCenter: null,
    targetBallId: null,
    objectPath: [],
    cuePostContactPath: [],
    cueRailBouncePath: [],
    objectPocketId: null,
    isIllegalTarget: false,
  };

  const cueOrig = balls.find((b) => b.id === 0);
  if (!cueOrig || cueOrig.isPocketed) return empty;

  const simBalls = cloneBalls(balls);
  applyCueStrike(simBalls, { ...shot, power: Math.max(0.28, shot.power) }, 0);

  const cuePath: Vector2[] = [{ x: cueOrig.position.x, y: cueOrig.position.y }];
  const objectPath: Vector2[] = [];
  const cuePostContactPath: Vector2[] = [];
  const cueRailBouncePath: Vector2[] = [];

  let contactPoint: Vector2 | null = null;
  let ghostBallCenter: Vector2 | null = null;
  let targetBallId: number | null = null;
  let objectPocketId: number | null = null;
  let cueHitRail = false;
  let cueRailCountAfterHit = 0;

  const maxSteps = Math.ceil(1.9 / FIXED_DT);
  const sampleStride = 3;

  const simCue = simBalls.find((b) => b.id === 0)!;

  for (let step = 1; step <= maxSteps; step++) {
    const active = stepPhysics(simBalls, FIXED_DT, step * FIXED_DT, {
      onBallContact: (ev) => {
        if (targetBallId === null && (ev.ballA === 0 || ev.ballB === 0)) {
          targetBallId = ev.ballA === 0 ? ev.ballB : ev.ballA;
          contactPoint = { ...ev.position };
          ghostBallCenter = { x: simCue.position.x, y: simCue.position.y };
          const obj = simBalls.find((b) => b.id === targetBallId);
          if (obj) objectPath.push({ x: obj.position.x, y: obj.position.y });
          cuePostContactPath.push({ x: simCue.position.x, y: simCue.position.y });
        }
      },
      onRailContact: (ev) => {
        if (ev.ballId === 0) {
          cueHitRail = true;
          if (targetBallId === null) {
            cueRailCountAfterHit++;
            cueRailBouncePath.push({ x: simCue.position.x, y: simCue.position.y });
          }
        }
      },
      onPocket: (ev) => {
        if (targetBallId !== null && ev.ballId === targetBallId) {
          objectPocketId = ev.pocketId;
        }
      },
    });

    if (step % sampleStride === 0 || !active) {
      if (targetBallId === null) {
        if (!cueHitRail) {
          cuePath.push({ x: simCue.position.x, y: simCue.position.y });
        } else if (cueRailBouncePath.length < 28) {
          cueRailBouncePath.push({ x: simCue.position.x, y: simCue.position.y });
        }
      } else {
        const obj = simBalls.find((b) => b.id === targetBallId);
        if (obj && !obj.isPocketed && objectPath.length < 36) {
          objectPath.push({ x: obj.position.x, y: obj.position.y });
        }
        if (!simCue.isPocketed && cuePostContactPath.length < 24) {
          cuePostContactPath.push({ x: simCue.position.x, y: simCue.position.y });
        }
      }
    }

    if (!active) break;
    if (assistLevel === 'expert' && (cueHitRail || targetBallId !== null)) break;
    if (assistLevel === 'intermediate' && targetBallId !== null && objectPath.length >= 10) break;
    if (cueRailCountAfterHit >= 1 && cueRailBouncePath.length >= 24 && targetBallId === null) break;
    if (targetBallId !== null && objectPath.length >= 34 && cuePostContactPath.length >= 22) break;
  }

  // Trim guide lengths cleanly by assist tier
  if (assistLevel === 'expert') {
    const shortCue = cuePath.slice(0, Math.min(cuePath.length, 24));
    return {
      cuePath: shortCue,
      contactPoint: null,
      ghostBallCenter: null,
      targetBallId: null,
      objectPath: [],
      cuePostContactPath: [],
      cueRailBouncePath: [],
      objectPocketId: null,
      isIllegalTarget: false,
    };
  }

  if (assistLevel === 'intermediate') {
    return {
      cuePath,
      contactPoint,
      ghostBallCenter,
      targetBallId,
      objectPath: objectPath.slice(0, 10),
      cuePostContactPath: cuePostContactPath.slice(0, 5),
      cueRailBouncePath: cueRailBouncePath.slice(0, 8),
      objectPocketId,
      isIllegalTarget: targetBallId !== null && isTargetLegal ? !isTargetLegal(targetBallId) : false,
    };
  }

  return {
    cuePath,
    contactPoint,
    ghostBallCenter,
    targetBallId,
    objectPath,
    cuePostContactPath,
    cueRailBouncePath,
    objectPocketId,
    isIllegalTarget: targetBallId !== null && isTargetLegal ? !isTargetLegal(targetBallId) : false,
  };
}
