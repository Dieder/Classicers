import {
  BALL_RADIUS,
  CENTER_Y,
  HEAD_STRING_X,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../physics/constants';
import {
  clampCueBallPosition,
  createRng,
  simulateShot,
} from '../physics/PhysicsWorld';
import type { BallPhysicsState, ShotInput, Vector2 } from '../physics/types';
import {
  getLegalTargetBallIds,
  isShootingForEight,
  isSolid,
  isStripe,
  type EightBallRuleState,
} from '../rules/EightBallRules';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

interface AiCandidate {
  shot: ShotInput;
  score: number;
  targetBallId: number;
  pocketId: number;
  label: string;
}

function isLineClear(
  from: Vector2,
  to: Vector2,
  balls: BallPhysicsState[],
  ignoreIds: number[],
  clearanceRadius = BALL_RADIUS * 2.02,
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return true;

  for (const b of balls) {
    if (b.isPocketed || ignoreIds.includes(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.position.x - from.x) * dx + (b.position.y - from.y) * dy) / lenSq));
    const px = from.x + dx * t;
    const py = from.y + dy * t;
    if (Math.hypot(b.position.x - px, b.position.y - py) < clearanceRadius) {
      return false;
    }
  }
  return true;
}

/** Chooses a smart cue-ball placement when the AI holds ball in hand. */
export function chooseAiCueBallPlacement(
  balls: BallPhysicsState[],
  ruleState: EightBallRuleState,
  aiPlayerId: string,
  difficulty: AiDifficulty,
  seed = Date.now(),
): Vector2 {
  const rng = createRng(seed);
  if (ruleState.isBreak) {
    const jitterY = (rng() - 0.5) * 260;
    return clampCueBallPosition(HEAD_STRING_X - 8, CENTER_Y + jitterY, balls, true);
  }

  const legalIds = getLegalTargetBallIds(ruleState, balls, aiPlayerId);
  if (legalIds.length === 0) {
    return clampCueBallPosition(HEAD_STRING_X - 120, CENTER_Y, balls, ruleState.ballInHand === 'kitchen');
  }

  const behindKitchen = ruleState.ballInHand === 'kitchen';
  let bestPos: Vector2 = clampCueBallPosition(HEAD_STRING_X - 160, CENTER_Y, balls, behindKitchen);
  let bestScore = -Infinity;

  for (const targetId of legalIds) {
    const target = balls.find((b) => b.id === targetId && !b.isPocketed);
    if (!target) continue;

    for (const pocket of POCKETS) {
      const tx = pocket.center.x - target.position.x;
      const ty = pocket.center.y - target.position.y;
      const tDist = Math.hypot(tx, ty);
      if (tDist < 1) continue;
      if (!isLineClear(target.position, pocket.center, balls, [0, target.id], BALL_RADIUS * 1.98)) continue;

      const ux = tx / tDist;
      const uy = ty / tDist;
      const standDist = difficulty === 'easy' ? 420 : 280;
      const desired = clampCueBallPosition(
        target.position.x - ux * standDist,
        target.position.y - uy * standDist,
        balls,
        behindKitchen,
      );

      // Measure actual cut alignment after clamping
      const cx = target.position.x - desired.x;
      const cy = target.position.y - desired.y;
      const cDist = Math.hypot(cx, cy);
      if (cDist < BALL_RADIUS * 2.4) continue;
      const alignment = (cx / cDist) * ux + (cy / cDist) * uy;
      if (alignment < 0.35) continue;

      const score = alignment * 120 - tDist * 0.04 - cDist * 0.02;
      if (score > bestScore && isLineClear(desired, target.position, balls, [0, target.id])) {
        bestScore = score;
        bestPos = desired;
      }
    }
  }

  return bestPos;
}

/**
 * Generates and scores candidate shots using the EXACT SAME `simulateShot` physics engine.
 * The AI never manipulates ball positions directly — it outputs a standard `ShotInput`.
 */
export function chooseAiShot(
  balls: BallPhysicsState[],
  ruleState: EightBallRuleState,
  aiPlayerId: string,
  difficulty: AiDifficulty,
  seed = Date.now(),
): ShotInput {
  const rng = createRng(seed);
  const cue = balls.find((b) => b.id === 0 && !b.isPocketed);
  if (!cue) {
    return { playerId: aiPlayerId, angle: 0, power: 0.5, spinX: 0, spinY: 0 };
  }

  // Handle Break Shot naturally with slight power/angle variation
  if (ruleState.isBreak) {
    const rackApex = { x: TABLE_WIDTH * 0.75, y: CENTER_Y };
    const baseAngle = Math.atan2(rackApex.y - cue.position.y, rackApex.x - cue.position.x);
    const spread = difficulty === 'easy' ? 0.055 : difficulty === 'medium' ? 0.025 : 0.008;
    const power = difficulty === 'easy' ? 0.76 + rng() * 0.14 : 0.9 + rng() * 0.09;
    return {
      playerId: aiPlayerId,
      angle: baseAngle + (rng() - 0.5) * spread,
      power: Math.min(1, power),
      spinX: difficulty === 'hard' ? (rng() - 0.5) * 0.15 : 0,
      spinY: difficulty === 'hard' ? 0.25 : 0,
      calledPocket: -1,
    };
  }

  const legalIds = getLegalTargetBallIds(ruleState, balls, aiPlayerId);
  const shootingEight = isShootingForEight(ruleState, balls, aiPlayerId);
  const myGroup = ruleState.groups[aiPlayerId];

  const candidates: AiCandidate[] = [];

  // 1. Direct ghost-ball potting candidates across all legal balls × all 6 pockets
  for (const targetId of legalIds) {
    const target = balls.find((b) => b.id === targetId && !b.isPocketed);
    if (!target) continue;

    for (const pocket of POCKETS) {
      const pDx = pocket.center.x - target.position.x;
      const pDy = pocket.center.y - target.position.y;
      const pDist = Math.hypot(pDx, pDy);
      if (pDist < 1) continue;
      const pUx = pDx / pDist;
      const pUy = pDy / pDist;

      // Ghost ball position directly opposite the pocket
      const ghost: Vector2 = {
        x: target.position.x - pUx * (BALL_RADIUS * 2.0),
        y: target.position.y - pUy * (BALL_RADIUS * 2.0),
      };

      const cDx = ghost.x - cue.position.x;
      const cDy = ghost.y - cue.position.y;
      const cDist = Math.hypot(cDx, cDy);
      if (cDist < BALL_RADIUS * 0.5) continue;

      const cUx = cDx / cDist;
      const cUy = cDy / cDist;
      const cutCos = cUx * pUx + cUy * pUy; // 1 = straight, 0 = 90° thin cut

      // Ignore impossible reverse cuts
      if (cutCos < (difficulty === 'easy' ? 0.42 : 0.18)) continue;

      if (!isLineClear(cue.position, ghost, balls, [0, target.id], BALL_RADIUS * 1.95)) continue;
      if (!isLineClear(target.position, pocket.center, balls, [0, target.id], BALL_RADIUS * 1.92)) continue;

      const angle = Math.atan2(cDy, cDx);
      const totalDist = cDist + pDist;
      const basePower = Math.max(0.28, Math.min(0.88, 0.24 + (totalDist / 3200) * 0.55 + (1 - cutCos) * 0.18));
      const geometricScore = cutCos * 110 - totalDist * 0.025 + (pocket.isCorner ? 12 : 4);

      candidates.push({
        shot: {
          playerId: aiPlayerId,
          angle,
          power: basePower,
          spinX: 0,
          spinY: difficulty === 'easy' ? 0 : (cutCos > 0.72 ? -0.18 : 0.15),
          calledPocket: shootingEight ? pocket.id : -1,
        },
        score: geometricScore,
        targetBallId: target.id,
        pocketId: pocket.id,
        label: `Direct ${target.id} -> ${pocket.name}`,
      });

      // Medium/Hard: try a positional spin variation on strong straight shots
      if (difficulty === 'hard' && cutCos > 0.55 && candidates.length < 48) {
        candidates.push({
          shot: {
            playerId: aiPlayerId,
            angle,
            power: Math.min(0.95, basePower * 1.08),
            spinX: 0,
            spinY: 0.45,
            calledPocket: shootingEight ? pocket.id : -1,
          },
          score: geometricScore - 2,
          targetBallId: target.id,
          pocketId: pocket.id,
          label: `Follow ${target.id} -> ${pocket.name}`,
        });
        candidates.push({
          shot: {
            playerId: aiPlayerId,
            angle,
            power: Math.min(0.95, basePower * 1.06),
            spinX: 0,
            spinY: -0.45,
            calledPocket: shootingEight ? pocket.id : -1,
          },
          score: geometricScore - 3,
          targetBallId: target.id,
          pocketId: pocket.id,
          label: `Draw ${target.id} -> ${pocket.name}`,
        });
      }
    }
  }

  // 2. Hard AI: add simple 1-rail bank shots when direct pots are scarce
  if (difficulty === 'hard' && candidates.length < 6) {
    const mirrorWalls: { getMirrored: (p: Vector2) => Vector2 }[] = [
      { getMirrored: (p) => ({ x: p.x, y: -p.y }) },
      { getMirrored: (p) => ({ x: p.x, y: TABLE_HEIGHT * 2 - p.y }) },
      { getMirrored: (p) => ({ x: -p.x, y: p.y }) },
      { getMirrored: (p) => ({ x: TABLE_WIDTH * 2 - p.x, y: p.y }) },
    ];
    for (const targetId of legalIds.slice(0, 4)) {
      const target = balls.find((b) => b.id === targetId && !b.isPocketed);
      if (!target) continue;
      for (const pocket of POCKETS) {
        for (const wall of mirrorWalls) {
          const mp = wall.getMirrored(pocket.center);
          const dx = mp.x - target.position.x;
          const dy = mp.y - target.position.y;
          const d = Math.hypot(dx, dy);
          if (d < 1) continue;
          const ux = dx / d;
          const uy = dy / d;
          const ghost = { x: target.position.x - ux * BALL_RADIUS * 2, y: target.position.y - uy * BALL_RADIUS * 2 };
          if (!isLineClear(cue.position, ghost, balls, [0, target.id])) continue;
          const angle = Math.atan2(ghost.y - cue.position.y, ghost.x - cue.position.x);
          candidates.push({
            shot: {
              playerId: aiPlayerId,
              angle,
              power: 0.62,
              spinX: 0,
              spinY: 0,
              calledPocket: shootingEight ? pocket.id : -1,
            },
            score: 35 - d * 0.015,
            targetBallId: target.id,
            pocketId: pocket.id,
            label: `Bank ${target.id}`,
          });
        }
      }
    }
  }

  // 3. Fallback / Safety candidates aiming cleanly at legal balls (prevents illegal no-contact fouls)
  for (const targetId of legalIds) {
    const target = balls.find((b) => b.id === targetId && !b.isPocketed);
    if (!target) continue;
    const dx = target.position.x - cue.position.x;
    const dy = target.position.y - cue.position.y;
    const angle = Math.atan2(dy, dx);
    if (isLineClear(cue.position, target.position, balls, [0, target.id], BALL_RADIUS * 1.85)) {
      candidates.push({
        shot: {
          playerId: aiPlayerId,
          angle,
          power: difficulty === 'hard' ? 0.36 : 0.48,
          spinX: 0,
          spinY: 0,
          calledPocket: shootingEight ? 0 : -1,
        },
        score: -20 - Math.hypot(dx, dy) * 0.01,
        targetBallId: target.id,
        pocketId: -1,
        label: `Safety ${target.id}`,
      });
    }
  }

  // Sort geometrically and simulate top candidates using the REAL physics engine!
  candidates.sort((a, b) => b.score - a.score);
  const simBudget = difficulty === 'easy' ? 6 : difficulty === 'medium' ? 14 : 24;
  const toEvaluate = candidates.slice(0, simBudget);

  let bestShot: ShotInput | null = null;
  let bestScore = -Infinity;

  for (const cand of toEvaluate) {
    const { finalBalls, result } = simulateShot(balls, cand.shot, { maxSeconds: 8.5 });
    let score = 0;

    // Heavy penalties for fouls / scratches / illegal 8-ball pots
    if (result.cueBallPocketed) score -= 500;
    if (result.firstContactBallId === null || !legalIds.includes(result.firstContactBallId)) score -= 420;
    if (!result.railOrPocketAfterFirstContact) score -= 240;

    const madeEight = result.pocketEvents.find((ev) => ev.ballId === 8);
    if (madeEight) {
      if (shootingEight && !result.cueBallPocketed && result.firstContactBallId === 8) {
        if (cand.shot.calledPocket === undefined || cand.shot.calledPocket < 0 || madeEight.pocketId === cand.shot.calledPocket) {
          score += 1000;
        } else {
          score -= 900;
        }
      } else {
        score -= 1000;
      }
    }

    // Reward potting own group (or any non-8 ball on an open table)
    for (const pid of result.pocketedBallIds) {
      if (pid === 8) continue;
      if (ruleState.openTable || !myGroup) {
        score += 180;
      } else if ((myGroup === 'solids' && isSolid(pid)) || (myGroup === 'stripes' && isStripe(pid))) {
        score += 210;
      } else {
        score -= 60;
      }
    }

    // Medium/Hard positional evaluation: reward leaving cue ball near center & with a clear shot next
    if (difficulty !== 'easy' && score > 100) {
      const nextCue = finalBalls.find((b) => b.id === 0 && !b.isPocketed);
      if (nextCue) {
        const distCenter = Math.hypot(nextCue.position.x - TABLE_WIDTH / 2, nextCue.position.y - CENTER_Y);
        score += Math.max(0, 35 - distCenter * 0.03);
        // Bonus if next shot has a clear line to another legal ball
        const remainingLegal = legalIds.filter((id) => !result.pocketedBallIds.includes(id));
        const hasFollowUp = remainingLegal.some((id) => {
          const b = finalBalls.find((fb) => fb.id === id && !fb.isPocketed);
          return b ? isLineClear(nextCue.position, b.position, finalBalls, [0, id]) : false;
        });
        if (hasFollowUp) score += difficulty === 'hard' ? 45 : 18;
      }
    }

    // Small slight preference for cleaner center-pocket angles
    score += cand.score * 0.08;

    if (score > bestScore) {
      bestScore = score;
      bestShot = { ...cand.shot };
    }
  }

  // Fallback if all paths were blocked (aim toward closest legal ball)
  if (!bestShot) {
    const fallbackTarget =
      balls.find((b) => !b.isPocketed && legalIds.includes(b.id)) ??
      balls.find((b) => !b.isPocketed && b.id !== 0);
    const angle = fallbackTarget
      ? Math.atan2(fallbackTarget.position.y - cue.position.y, fallbackTarget.position.x - cue.position.x)
      : 0;
    bestShot = {
      playerId: aiPlayerId,
      angle,
      power: 0.55,
      spinX: 0,
      spinY: 0,
      calledPocket: shootingEight ? 0 : -1,
    };
  }

  // Apply realistic human-like execution noise calibrated to difficulty
  const angleNoise =
    difficulty === 'easy'
      ? (rng() - 0.5) * 0.075 // occasional natural misses
      : difficulty === 'medium'
        ? (rng() - 0.5) * 0.022
        : (rng() - 0.5) * 0.004;
  const powerNoise =
    difficulty === 'easy'
      ? (rng() - 0.5) * 0.14
      : difficulty === 'medium'
        ? (rng() - 0.5) * 0.06
        : (rng() - 0.5) * 0.015;

  return {
    ...bestShot,
    angle: bestShot.angle + angleNoise,
    power: Math.max(0.18, Math.min(1, bestShot.power + powerNoise)),
  };
}
