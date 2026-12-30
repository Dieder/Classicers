import {
  DIAMOND_TRACK_MILESTONES,
  INTERSECTION_CATEGORY_REWARDS,
  PASS_TRACK_MILESTONES,
  X_TOKEN_DECK_TEMPLATE,
} from '../config/levels';
import type {
  EncoreColorDie,
  EncoreEvent,
  EncoreIntersection,
  EncoreLevelConfig,
  EncoreNumberDie,
  EncorePassCombo,
  EncoreSheet,
  IntersectionCategory,
  XTokenState,
} from '../types';
import { nextRand } from './dice';

const MAX_BONUS_DEPTH = 4;

/** Build 10 face-down X-tokens shuffled deterministically per player. */
export function createInitialXTokens(seed: number, count: number): XTokenState[] {
  const pool = [...X_TOKEN_DECK_TEMPLATE].slice(0, count);
  let rng = seed >>> 0;
  for (let i = pool.length - 1; i > 0; i--) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    const j = Math.floor(r * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.map((tpl, idx) => ({
    id: idx,
    removed: false,
    revealed: false,
    effect: tpl.effect,
    label: tpl.label,
  }));
}

export function getRemainingXTokens(sheet: EncoreSheet): number {
  return sheet.xTokens.filter((t) => !t.removed).length;
}

export function getRemovedXTokens(sheet: EncoreSheet): number {
  return sheet.xTokens.filter((t) => t.removed).length;
}

export function getJokerProgressionStats(sheet: EncoreSheet, totalJokers = 8) {
  const locked = Math.max(0, totalJokers - sheet.jokersUnlocked);
  return {
    available: sheet.jokersRemaining,
    used: sheet.jokersUsed,
    unlocked: sheet.jokersUnlocked,
    locked,
    total: totalJokers,
  };
}

export function unlockOneJoker(sheet: EncoreSheet, totalJokers = 8): boolean {
  if (sheet.jokersUnlocked >= totalJokers) return false;
  sheet.jokersUnlocked += 1;
  sheet.jokersRemaining += 1;
  return true;
}

/**
 * Removes the next face-down X-token and resolves its revealed bonus deterministically.
 * Depth-guarded so cascading bonuses can never cause an infinite loop.
 */
export function removeOneXToken(params: {
  sheet: EncoreSheet;
  level: EncoreLevelConfig;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
  depth?: number;
  reason?: string;
}): { removed: boolean; opponentDelayTriggered: boolean; freeCrossesGranted: number } {
  const { sheet, level, playerName, events, nextId, reason } = params;
  const depth = params.depth ?? 0;
  if (depth >= MAX_BONUS_DEPTH) {
    return { removed: false, opponentDelayTriggered: false, freeCrossesGranted: 0 };
  }

  const nextToken = sheet.xTokens.find((t) => !t.removed);
  if (!nextToken) {
    return { removed: false, opponentDelayTriggered: false, freeCrossesGranted: 0 };
  }

  nextToken.removed = true;
  nextToken.revealed = true;

  let opponentDelayTriggered = false;
  let freeCrossesGranted = 0;

  let detail = `${reason ? `${reason} · ` : ''}X-fiche weg (${getRemainingXTokens(sheet)} over)`;

  if (nextToken.effect === 'unlockJoker') {
    if (unlockOneJoker(sheet, level.totalJokers)) {
      detail += ' · +1 Joker vrij!';
    }
  } else if (nextToken.effect === 'advanceDiamond') {
    const res = advanceDiamondProgress({
      sheet,
      level,
      playerName,
      events,
      nextId,
      depth: depth + 1,
    });
    opponentDelayTriggered = opponentDelayTriggered || res.opponentDelayTriggered;
    freeCrossesGranted += res.freeCrossesGranted;
    detail += ' · +1 Diamant!';
  } else if (nextToken.effect === 'bonusCross') {
    sheet.freeCrossesPending = Math.min(3, sheet.freeCrossesPending + 1);
    freeCrossesGranted += 1;
    detail += ' · +1 Gratis kruisje!';
  } else if (nextToken.effect === 'opponentDelay') {
    opponentDelayTriggered = true;
    detail += ' · Tegenstander krijgt +1 druk!';
  } else if (nextToken.effect === 'removeExtra') {
    // Advance pass track by 1 safely as bonus step (never loops infinitely)
    const ptRes = advancePassTrack({
      sheet,
      level,
      steps: 1,
      playerName,
      events,
      nextId,
      depth: depth + 1,
    });
    opponentDelayTriggered = opponentDelayTriggered || ptRes.opponentDelayTriggered;
    freeCrossesGranted += ptRes.freeCrossesGranted;
    detail += ' · +1 Passpoor!';
  }

  events.push({
    id: nextId(),
    icon: 'points',
    label: `${playerName}: X-fiche verwijderd!`,
    detail,
  });

  return { removed: true, opponentDelayTriggered, freeCrossesGranted };
}

export function advanceDiamondProgress(params: {
  sheet: EncoreSheet;
  level: EncoreLevelConfig;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
  depth?: number;
}): { opponentDelayTriggered: boolean; freeCrossesGranted: number } {
  const { sheet, level, playerName, events, nextId } = params;
  const depth = params.depth ?? 0;
  let opponentDelayTriggered = false;
  let freeCrossesGranted = 0;

  if (!level.hasDiamonds || depth >= MAX_BONUS_DEPTH) {
    return { opponentDelayTriggered, freeCrossesGranted };
  }

  sheet.diamonds = Math.min(level.diamondTrackLength, sheet.diamonds + 1);
  const milestone = DIAMOND_TRACK_MILESTONES[sheet.diamonds];
  if (milestone && !sheet.diamondMilestonesClaimed.includes(sheet.diamonds)) {
    sheet.diamondMilestonesClaimed.push(sheet.diamonds);
    if (milestone.type === 'unlockJoker') {
      unlockOneJoker(sheet, level.totalJokers);
      events.push({
        id: nextId(),
        icon: 'jokerExcl',
        label: `${playerName}: Diamant ${sheet.diamonds}!`,
        detail: milestone.label,
      });
    } else if (milestone.type === 'bonusCross') {
      sheet.freeCrossesPending = Math.min(3, sheet.freeCrossesPending + 1);
      freeCrossesGranted += 1;
      events.push({
        id: nextId(),
        icon: 'star',
        label: `${playerName}: Diamant ${sheet.diamonds}!`,
        detail: milestone.label,
      });
    } else if (milestone.type === 'removeX') {
      const r = removeOneXToken({
        sheet,
        level,
        playerName,
        events,
        nextId,
        depth: depth + 1,
        reason: `Diamant ${sheet.diamonds}`,
      });
      opponentDelayTriggered = opponentDelayTriggered || r.opponentDelayTriggered;
      freeCrossesGranted += r.freeCrossesGranted;
    }
  }

  return { opponentDelayTriggered, freeCrossesGranted };
}

export function countPassMatches(
  combo: EncorePassCombo,
  colorDice: EncoreColorDie[],
  numberDice: EncoreNumberDie[],
): { colorMatches: number; numberMatches: number; total: number } {
  const colorMatches = colorDice.filter((d) => d.face === combo.color).length;
  const numberMatches = numberDice.filter((d) => d.value === combo.number).length;
  return { colorMatches, numberMatches, total: colorMatches + numberMatches };
}

export function advancePassTrack(params: {
  sheet: EncoreSheet;
  level: EncoreLevelConfig;
  steps: number;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
  depth?: number;
}): { opponentDelayTriggered: boolean; freeCrossesGranted: number } {
  const { sheet, level, steps, playerName, events, nextId } = params;
  const depth = params.depth ?? 0;
  let opponentDelayTriggered = false;
  let freeCrossesGranted = 0;

  if (!level.hasPassTrack || steps <= 0 || depth >= MAX_BONUS_DEPTH) {
    return { opponentDelayTriggered, freeCrossesGranted };
  }

  const start = sheet.passTrack;
  const target = Math.min(level.passTrackLength, start + steps);
  sheet.passTrack = target;

  for (let pos = start + 1; pos <= target; pos++) {
    const milestone = PASS_TRACK_MILESTONES[pos];
    if (!milestone || sheet.passMilestonesClaimed.includes(pos)) continue;
    sheet.passMilestonesClaimed.push(pos);
    if (milestone.type === 'unlockJoker') {
      unlockOneJoker(sheet, level.totalJokers);
      events.push({
        id: nextId(),
        icon: 'jokerExcl',
        label: `${playerName}: Passpoor ${pos}!`,
        detail: milestone.label,
      });
    } else if (milestone.type === 'diamond') {
      const dr = advanceDiamondProgress({
        sheet,
        level,
        playerName,
        events,
        nextId,
        depth: depth + 1,
      });
      opponentDelayTriggered = opponentDelayTriggered || dr.opponentDelayTriggered;
      freeCrossesGranted += dr.freeCrossesGranted;
      events.push({
        id: nextId(),
        icon: 'star',
        label: `${playerName}: Passpoor ${pos}!`,
        detail: milestone.label,
      });
    } else if (milestone.type === 'removeX') {
      const xr = removeOneXToken({
        sheet,
        level,
        playerName,
        events,
        nextId,
        depth: depth + 1,
        reason: `Passpoor ${pos}`,
      });
      opponentDelayTriggered = opponentDelayTriggered || xr.opponentDelayTriggered;
      freeCrossesGranted += xr.freeCrossesGranted;
    }
  }

  return { opponentDelayTriggered, freeCrossesGranted };
}

/** Check all board intersections (I, II, III). Completing all 4 surrounding cells completes the intersection. */
export function checkV3Intersections(params: {
  sheet: EncoreSheet;
  intersections: EncoreIntersection[];
  level: EncoreLevelConfig;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
}): {
  newlyCompleted: string[];
  opponentDelayTriggered: boolean;
  freeCrossesGranted: number;
} {
  const { sheet, intersections, level, playerName, events, nextId } = params;
  const newlyCompleted: string[] = [];
  let opponentDelayTriggered = false;
  let freeCrossesGranted = 0;

  if (!level.hasIntersections || intersections.length === 0) {
    return { newlyCompleted, opponentDelayTriggered, freeCrossesGranted };
  }

  for (const inter of intersections) {
    if (sheet.completedIntersections.includes(inter.id)) continue;
    const all4 =
      sheet.checked[inter.row][inter.col] &&
      sheet.checked[inter.row][inter.col + 1] &&
      sheet.checked[inter.row + 1][inter.col] &&
      sheet.checked[inter.row + 1][inter.col + 1];
    if (all4) {
      sheet.completedIntersections.push(inter.id);
      newlyCompleted.push(inter.id);
      events.push({
        id: nextId(),
        icon: 'colorBlock',
        label: `${playerName}: kruispunt ${inter.category} voltooid!`,
        detail: 'Alle 4 omringende vakjes afgestreept!',
      });
    }
  }

  // Check category completions (all intersections of category I, II, or III)
  const categories: IntersectionCategory[] = ['I', 'II', 'III'];
  for (const cat of categories) {
    if (sheet.completedIntersectionCategories[cat]) continue;
    const ofCat = intersections.filter((i) => i.category === cat);
    if (ofCat.length === 0) continue;
    if (ofCat.every((i) => sheet.completedIntersections.includes(i.id))) {
      sheet.completedIntersectionCategories[cat] = true;
      const reward = INTERSECTION_CATEGORY_REWARDS[cat];
      if (reward.type === 'unlockJoker') {
        unlockOneJoker(sheet, level.totalJokers);
        events.push({
          id: nextId(),
          icon: 'jokerExcl',
          label: `${playerName}: categorie ${cat}!`,
          detail: reward.label,
        });
      } else if (reward.type === 'bonusCross') {
        sheet.freeCrossesPending = Math.min(3, sheet.freeCrossesPending + 1);
        freeCrossesGranted += 1;
        events.push({
          id: nextId(),
          icon: 'star',
          label: `${playerName}: categorie ${cat}!`,
          detail: reward.label,
        });
      } else if (reward.type === 'removeX') {
        const xr = removeOneXToken({
          sheet,
          level,
          playerName,
          events,
          nextId,
          depth: 1,
          reason: `Kruispunt ${cat}`,
        });
        opponentDelayTriggered = opponentDelayTriggered || xr.opponentDelayTriggered;
        freeCrossesGranted += xr.freeCrossesGranted;
      }
    }
  }

  return { newlyCompleted, opponentDelayTriggered, freeCrossesGranted };
}
