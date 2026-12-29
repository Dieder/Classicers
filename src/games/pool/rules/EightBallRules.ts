import { BALL_RADIUS, CENTER_Y, FOOT_SPOT_X, TABLE_HEIGHT, TABLE_WIDTH } from '../physics/constants';
import type { BallPhysicsState, FoulReason, ShotResult } from '../physics/types';

export type PlayerGroup = 'solids' | 'stripes' | null;
export type RuleProfile = 'wpa' | 'bar';
export type BallInHandMode = 'none' | 'kitchen' | 'anywhere';

export interface PlayerMatchStats {
  shots: number;
  pots: number;
  fouls: number;
  successfulShots: number;
}

export interface EightBallRuleState {
  profile: RuleProfile;
  playerIds: [string, string];
  currentPlayerId: string;
  openTable: boolean;
  groups: Record<string, PlayerGroup>;
  isBreak: boolean;
  ballInHand: BallInHandMode;
  mustCallEightPocket: boolean;
  /** Called pocket index (0..5) for the active shot, or -1 if none. */
  calledPocket: number;
  /** Remaining shot sequence after legal rack / break */
  turnNumber: number;
  winnerId: string | null;
  winReason: string | null;
  stats: Record<string, PlayerMatchStats>;
  lastFoulReasons: FoulReason[];
  lastSummary: string;
  /** Set true when an illegal break gives the incoming player a choice (re-rack handled automatically by default). */
  needsReRack: boolean;
}

export function createInitialRuleState(
  playerIds: [string, string],
  profile: RuleProfile = 'wpa',
): EightBallRuleState {
  const [p1, p2] = playerIds;
  return {
    profile,
    playerIds,
    currentPlayerId: p1,
    openTable: true,
    groups: { [p1]: null, [p2]: null },
    isBreak: true,
    ballInHand: 'kitchen',
    mustCallEightPocket: false,
    calledPocket: -1,
    turnNumber: 1,
    winnerId: null,
    winReason: null,
    stats: {
      [p1]: { shots: 0, pots: 0, fouls: 0, successfulShots: 0 },
      [p2]: { shots: 0, pots: 0, fouls: 0, successfulShots: 0 },
    },
    lastFoulReasons: [],
    lastSummary: 'Break shot — place the cue ball behind the head string and break the rack.',
    needsReRack: false,
  };
}

export function getOpponentId(state: EightBallRuleState, playerId: string): string {
  return state.playerIds[0] === playerId ? state.playerIds[1] : state.playerIds[0];
}

export function isSolid(ballId: number): boolean {
  return ballId >= 1 && ballId <= 7;
}

export function isStripe(ballId: number): boolean {
  return ballId >= 9 && ballId <= 15;
}

export function getBallGroup(ballId: number): 'solids' | 'stripes' | 'eight' | 'cue' {
  if (ballId === 0) return 'cue';
  if (ballId === 8) return 'eight';
  return isSolid(ballId) ? 'solids' : 'stripes';
}

export function getRemainingGroupBalls(
  balls: BallPhysicsState[],
  group: 'solids' | 'stripes',
): number[] {
  return balls
    .filter((b) => !b.isPocketed && (group === 'solids' ? isSolid(b.id) : isStripe(b.id)))
    .map((b) => b.id);
}

export function getLegalTargetBallIds(
  state: EightBallRuleState,
  balls: BallPhysicsState[],
  playerId: string = state.currentPlayerId,
): number[] {
  if (state.isBreak || state.openTable) {
    return balls.filter((b) => !b.isPocketed && b.id !== 0 && b.id !== 8).map((b) => b.id);
  }
  const group = state.groups[playerId];
  if (!group) {
    return balls.filter((b) => !b.isPocketed && b.id !== 0 && b.id !== 8).map((b) => b.id);
  }
  const remaining = getRemainingGroupBalls(balls, group);
  if (remaining.length > 0) return remaining;
  return balls.filter((b) => !b.isPocketed && b.id === 8).map((b) => b.id);
}

export function isShootingForEight(
  state: EightBallRuleState,
  balls: BallPhysicsState[],
  playerId: string = state.currentPlayerId,
): boolean {
  if (state.isBreak || state.openTable) return false;
  const group = state.groups[playerId];
  if (!group) return false;
  return getRemainingGroupBalls(balls, group).length === 0;
}

export function formatFoulLabel(reason: FoulReason): string {
  switch (reason) {
    case 'scratch':
      return 'Scratch (cue ball pocketed)';
    case 'no-contact':
      return 'No object ball hit';
    case 'wrong-first-contact':
      return 'Wrong ball hit first';
    case 'no-rail-after-contact':
      return 'No rail or pocket after contact';
    case 'illegal-break':
      return 'Illegal break (need 4+ rails or a pocketed ball)';
    case 'early-eight-ball':
      return '8-ball pocketed early';
    case 'eight-ball-wrong-pocket':
      return '8-ball dropped in wrong pocket';
    case 'scratch-on-eight-ball':
      return 'Scratch on the 8-ball shot';
    case 'shot-clock':
      return 'Shot clock expired';
    case 'out-of-turn':
      return 'Shot out of turn';
  }
}

/** Spots a pocketed 8-ball (used on break under WPA rules when player doesn't win on break). */
export function spotEightBall(balls: BallPhysicsState[]): void {
  const eight = balls.find((b) => b.id === 8);
  if (!eight) return;
  eight.isPocketed = false;
  eight.pocketId = -1;
  eight.pocketAnim = 0;
  eight.pocketEntry = undefined;
  eight.velocity.x = 0;
  eight.velocity.y = 0;
  eight.velocity.z = 0;
  eight.angularVelocity.x = 0;
  eight.angularVelocity.y = 0;
  eight.angularVelocity.z = 0;
  eight.isMoving = false;
  eight.motionState = 'stationary';

  // Start at foot spot and walk +X toward foot rail until clear of any overlapping ball
  let x = FOOT_SPOT_X;
  const y = CENTER_Y;
  const minDist = BALL_RADIUS * 2 + 1.5;
  while (x < TABLE_WIDTH - BALL_RADIUS - 2) {
    const blocked = balls.some(
      (b) => b.id !== 8 && !b.isPocketed && Math.hypot(b.position.x - x, b.position.y - y) < minDist,
    );
    if (!blocked) break;
    x += BALL_RADIUS * 0.6;
  }
  eight.position.x = Math.min(TABLE_WIDTH - BALL_RADIUS - 2, x);
  eight.position.y = Math.max(BALL_RADIUS + 2, Math.min(TABLE_HEIGHT - BALL_RADIUS - 2, y));
  eight.position.z = 0;
}

export interface EvaluatedShot {
  nextState: EightBallRuleState;
  result: ShotResult;
  spotEightOnBreak: boolean;
}

/**
 * Authoritative 8-Ball rule evaluation consuming the pure physics `ShotResult` event log.
 * Supports:
 * - `'wpa'` (WPA/BCA Standard: open table after break, 4-rail legal break, 8-ball on break spots unless scratch -> re-rack/loss, called pocket for 8-ball)
 * - `'bar'` (Casual Bar Rules: kitchen ball-in-hand on break scratch, 8-ball pocketed on break wins unless scratch)
 */
export function evaluateEightBallShot(
  prevState: EightBallRuleState,
  ballsAfterShot: BallPhysicsState[],
  rawResult: ShotResult,
  calledPocketOverride?: number,
): EvaluatedShot {
  const shooter = rawResult.playerId;
  const opponent = getOpponentId(prevState, shooter);
  const calledPocket = calledPocketOverride ?? rawResult.shot.calledPocket ?? prevState.calledPocket;

  const stats: Record<string, PlayerMatchStats> = {
    [prevState.playerIds[0]]: { ...prevState.stats[prevState.playerIds[0]] },
    [prevState.playerIds[1]]: { ...prevState.stats[prevState.playerIds[1]] },
  };
  const shooterStats = stats[shooter] ?? { shots: 0, pots: 0, fouls: 0, successfulShots: 0 };
  shooterStats.shots += 1;

  const foulReasons: FoulReason[] = [];
  let winnerId: string | null = null;
  let winReason: string | null = null;
  let nextPlayerId = opponent;
  let nextBallInHand: BallInHandMode = 'none';
  let openTable = prevState.openTable;
  const groups = { ...prevState.groups };
  let isBreak = false;
  let needsReRack = false;
  let spotEightOnBreak = false;
  let summary = '';

  const pocketedNonEight = rawResult.pocketedBallIds.filter((id) => id !== 8);
  const eightPocketEvent = rawResult.pocketEvents.find((ev) => ev.ballId === 8) ?? null;
  const eightPocketed = eightPocketEvent !== null;
  const shootingEight = isShootingForEight(prevState, [
    ...ballsAfterShot.map((b) =>
      rawResult.pocketedBallIds.includes(b.id) ? { ...b, isPocketed: false } : b,
    ),
  ], shooter);

  // Guard: out-of-turn shot
  if (shooter !== prevState.currentPlayerId) {
    foulReasons.push('out-of-turn');
    shooterStats.fouls += 1;
    stats[shooter] = shooterStats;
    const nextState: EightBallRuleState = {
      ...prevState,
      stats,
      lastFoulReasons: foulReasons,
      lastSummary: 'Foul: shot played out of turn.',
    };
    return {
      nextState,
      result: { ...rawResult, foulReasons, nextPlayerId: prevState.currentPlayerId, gameOver: false, winnerId: null, summary: nextState.lastSummary },
      spotEightOnBreak: false,
    };
  }

  // ---------- 1. BREAK SHOT ----------
  if (prevState.isBreak) {
    const objectBallsPocketed = pocketedNonEight.length;
    const objectRails = rawResult.objectBallsHitRail.length;
    const legalBreak = objectBallsPocketed > 0 || objectRails >= 4;

    if (rawResult.cueBallPocketed) {
      foulReasons.push('scratch');
    }
    if (!legalBreak && !eightPocketed) {
      foulReasons.push('illegal-break');
    }

    if (eightPocketed) {
      if (rawResult.cueBallPocketed) {
        if (prevState.profile === 'bar') {
          winnerId = opponent;
          winReason = 'Scratch while pocketing the 8-ball on the break.';
          summary = winReason;
        } else {
          // WPA: scratch on 8-ball break => re-spot 8-ball and opponent gets ball in hand behind head string
          spotEightOnBreak = true;
          nextPlayerId = opponent;
          nextBallInHand = 'kitchen';
          summary = 'Break scratch with 8-ball pocketed! 8-ball spotted; opponent has ball in hand behind the head string.';
        }
      } else if (prevState.profile === 'bar') {
        winnerId = shooter;
        winReason = '8-ball pocketed cleanly on the break!';
        summary = winReason;
      } else {
        // WPA standard: re-spot 8-ball, shooter continues!
        spotEightOnBreak = true;
        nextPlayerId = shooter;
        summary = '8-ball made on the break — spotted on the foot spot. Keep shooting!';
      }
    } else if (foulReasons.includes('scratch')) {
      shooterStats.fouls += 1;
      nextPlayerId = opponent;
      nextBallInHand = 'kitchen';
      summary = 'Scratch on the break! Opponent gets ball in hand behind the head string.';
    } else if (foulReasons.includes('illegal-break')) {
      shooterStats.fouls += 1;
      needsReRack = true;
      isBreak = true;
      nextPlayerId = opponent;
      nextBallInHand = 'kitchen';
      summary = `Illegal break (${objectRails} rail${objectRails === 1 ? '' : 's'}). Rack reset for opponent's break.`;
    } else if (objectBallsPocketed > 0) {
      // Table stays OPEN after the break even if balls were pocketed!
      shooterStats.pots += objectBallsPocketed;
      shooterStats.successfulShots += 1;
      nextPlayerId = shooter;
      summary = `Great break! Pocketed ${objectBallsPocketed} ball${objectBallsPocketed === 1 ? '' : 's'}. Table remains open.`;
    } else {
      shooterStats.successfulShots += 1;
      nextPlayerId = opponent;
      summary = 'Legal break — no ball pocketed. Table is open.';
    }

    stats[shooter] = shooterStats;
    const nextState: EightBallRuleState = {
      ...prevState,
      currentPlayerId: winnerId ? shooter : nextPlayerId,
      openTable: true, // NEVER assign groups solely from the break shot
      groups,
      isBreak,
      ballInHand: winnerId ? 'none' : nextBallInHand,
      mustCallEightPocket: false,
      calledPocket: -1,
      turnNumber: prevState.turnNumber + 1,
      winnerId,
      winReason,
      stats,
      lastFoulReasons: foulReasons,
      lastSummary: summary,
      needsReRack,
    };
    return {
      nextState,
      result: {
        ...rawResult,
        foulReasons,
        nextPlayerId: nextState.currentPlayerId,
        gameOver: winnerId !== null,
        winnerId,
        summary,
      },
      spotEightOnBreak,
    };
  }

  // ---------- 2. STANDARD SHOT ----------
  const firstHit = rawResult.firstContactBallId;

  if (firstHit === null) {
    foulReasons.push('no-contact');
  } else if (prevState.openTable) {
    // On an open table, hitting the 8-ball first is a foul
    if (firstHit === 8) {
      foulReasons.push('wrong-first-contact');
    }
  } else if (shootingEight) {
    if (firstHit !== 8) {
      foulReasons.push('wrong-first-contact');
    }
  } else {
    const shooterGroup = prevState.groups[shooter];
    if (shooterGroup === 'solids' && !isSolid(firstHit)) {
      foulReasons.push('wrong-first-contact');
    } else if (shooterGroup === 'stripes' && !isStripe(firstHit)) {
      foulReasons.push('wrong-first-contact');
    }
  }

  if (rawResult.cueBallPocketed) {
    foulReasons.push('scratch');
  }

  if (
    firstHit !== null &&
    !rawResult.cueBallPocketed &&
    !rawResult.railOrPocketAfterFirstContact
  ) {
    foulReasons.push('no-rail-after-contact');
  }

  // ---------- 3. 8-BALL RESOLUTION ----------
  if (eightPocketed) {
    if (!shootingEight) {
      foulReasons.push('early-eight-ball');
      shooterStats.fouls += 1;
      winnerId = opponent;
      winReason = '8-ball was pocketed before clearing the group.';
      summary = `Game over — ${winReason}`;
    } else if (rawResult.cueBallPocketed) {
      foulReasons.push('scratch-on-eight-ball');
      shooterStats.fouls += 1;
      winnerId = opponent;
      winReason = 'Scratched while pocketing the 8-ball.';
      summary = `Game over — ${winReason}`;
    } else if (foulReasons.includes('wrong-first-contact') || foulReasons.includes('no-contact')) {
      shooterStats.fouls += 1;
      winnerId = opponent;
      winReason = 'Foul committed while pocketing the 8-ball.';
      summary = `Game over — ${winReason}`;
    } else if (
      calledPocket >= 0 &&
      eightPocketEvent &&
      eightPocketEvent.pocketId !== calledPocket
    ) {
      foulReasons.push('eight-ball-wrong-pocket');
      shooterStats.fouls += 1;
      winnerId = opponent;
      winReason = '8-ball went into a pocket other than the called pocket.';
      summary = `Game over — ${winReason}`;
    } else {
      shooterStats.pots += 1;
      shooterStats.successfulShots += 1;
      winnerId = shooter;
      winReason =
        calledPocket >= 0
          ? `Pocketed the 8-ball cleanly in the ${eightPocketEvent?.pocketName ?? 'called'} pocket!`
          : 'Pocketed the 8-ball cleanly to win!';
      summary = winReason;
    }

    stats[shooter] = shooterStats;
    const nextState: EightBallRuleState = {
      ...prevState,
      currentPlayerId: winnerId,
      openTable,
      groups,
      isBreak: false,
      ballInHand: 'none',
      mustCallEightPocket: false,
      calledPocket: -1,
      turnNumber: prevState.turnNumber + 1,
      winnerId,
      winReason,
      stats,
      lastFoulReasons: foulReasons,
      lastSummary: summary,
      needsReRack: false,
    };
    return {
      nextState,
      result: { ...rawResult, foulReasons, nextPlayerId: winnerId, gameOver: true, winnerId, summary },
      spotEightOnBreak: false,
    };
  }

  // ---------- 4. FOULS (non-8-ball) ----------
  if (foulReasons.length > 0) {
    shooterStats.fouls += 1;
    // Still count balls pocketed on foul for accurate stats? No, only record foul turn switch.
    nextPlayerId = opponent;
    nextBallInHand = prevState.profile === 'bar' && rawResult.cueBallPocketed && !prevState.isBreak ? 'anywhere' : 'anywhere';
    const labels = foulReasons.map(formatFoulLabel).join('; ');
    summary = `Foul: ${labels}. Opponent has ball in hand.`;

    // Note: Under WPA rules, table stays open if a foul occurred while open.
    stats[shooter] = shooterStats;
    const nextState: EightBallRuleState = {
      ...prevState,
      currentPlayerId: nextPlayerId,
      openTable,
      groups,
      isBreak: false,
      ballInHand: nextBallInHand,
      mustCallEightPocket: isShootingForEight(
        { ...prevState, openTable, groups, isBreak: false },
        ballsAfterShot,
        nextPlayerId,
      ),
      calledPocket: -1,
      turnNumber: prevState.turnNumber + 1,
      winnerId: null,
      winReason: null,
      stats,
      lastFoulReasons: foulReasons,
      lastSummary: summary,
      needsReRack: false,
    };
    return {
      nextState,
      result: { ...rawResult, foulReasons, nextPlayerId, gameOver: false, winnerId: null, summary },
      spotEightOnBreak: false,
    };
  }

  // ---------- 5. LEGAL SHOT: GROUP ASSIGNMENT & TURN CONTINUATION ----------
  if (openTable && pocketedNonEight.length > 0) {
    const madeSolids = pocketedNonEight.filter(isSolid).length;
    const madeStripes = pocketedNonEight.filter(isStripe).length;

    // Assign strictly when a single group was cleanly pocketed, or by first pocketed ball
    const assignedGroup: 'solids' | 'stripes' =
      madeSolids > 0 && madeStripes === 0
        ? 'solids'
        : madeStripes > 0 && madeSolids === 0
          ? 'stripes'
          : isSolid(pocketedNonEight[0])
            ? 'solids'
            : 'stripes';

    groups[shooter] = assignedGroup;
    groups[opponent] = assignedGroup === 'solids' ? 'stripes' : 'solids';
    openTable = false;
    shooterStats.pots += pocketedNonEight.length;
    shooterStats.successfulShots += 1;
    nextPlayerId = shooter;
    summary = `Table claimed: ${assignedGroup === 'solids' ? 'Solids (1–7)' : 'Stripes (9–15)'}. Shoot again!`;
  } else if (!openTable) {
    const shooterGroup = groups[shooter];
    const ownPocketed = pocketedNonEight.filter((id) =>
      shooterGroup === 'solids' ? isSolid(id) : isStripe(id),
    );
    if (ownPocketed.length > 0) {
      shooterStats.pots += ownPocketed.length;
      shooterStats.successfulShots += 1;
      nextPlayerId = shooter;
      summary = `Pocketed ball${ownPocketed.length > 1 ? 's' : ''} ${ownPocketed.join(', ')}. Keep shooting!`;
    } else if (pocketedNonEight.length > 0) {
      nextPlayerId = opponent;
      summary = `Opponent's ball${pocketedNonEight.length > 1 ? 's' : ''} dropped (${pocketedNonEight.join(', ')}). Turn switches.`;
    } else {
      nextPlayerId = opponent;
      summary = 'Legal safety shot — turn switches.';
    }
  } else {
    nextPlayerId = opponent;
    summary = 'No ball pocketed — table remains open.';
  }

  const nextMustCallEight = isShootingForEight(
    { ...prevState, openTable, groups, isBreak: false },
    ballsAfterShot,
    nextPlayerId,
  );

  stats[shooter] = shooterStats;
  const nextState: EightBallRuleState = {
    ...prevState,
    currentPlayerId: nextPlayerId,
    openTable,
    groups,
    isBreak: false,
    ballInHand: 'none',
    mustCallEightPocket: nextMustCallEight,
    calledPocket: -1,
    turnNumber: prevState.turnNumber + 1,
    winnerId: null,
    winReason: null,
    stats,
    lastFoulReasons: [],
    lastSummary: nextMustCallEight && nextPlayerId === shooter
      ? `${summary} Now select a pocket for the 8-ball!`
      : summary,
    needsReRack: false,
  };

  return {
    nextState,
    result: { ...rawResult, foulReasons: [], nextPlayerId, gameOver: false, winnerId: null, summary: nextState.lastSummary },
    spotEightOnBreak: false,
  };
}
