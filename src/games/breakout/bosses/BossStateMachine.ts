import type { BossInstance, BossState } from './types';

const ALLOWED_TRANSITIONS: Record<BossState, BossState[]> = {
  Spawning: ['Intro', 'Dying'],
  Intro: ['Active', 'Dying'],
  Active: ['Attacking', 'Stunned', 'PhaseTransition', 'Dying'],
  Attacking: ['Recovering', 'Stunned', 'PhaseTransition', 'Dying'],
  Recovering: ['Active', 'Stunned', 'PhaseTransition', 'Dying'],
  Stunned: ['Active', 'PhaseTransition', 'Dying'],
  PhaseTransition: ['Active', 'Dying'],
  Dying: ['Defeated'],
  Defeated: [],
};

export function canTransition(from: BossState, to: BossState): boolean {
  if (from === to) return false;
  // Hard priority rule: zero HP can always enter Dying from any non-terminal state
  if (to === 'Dying' && from !== 'Dying' && from !== 'Defeated') return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function transitionBossState(
  boss: BossInstance,
  next: BossState,
  stateDuration = 0,
): boolean {
  if (!canTransition(boss.state, next)) return false;
  boss.state = next;
  boss.stateTimer = stateDuration;

  if (next === 'Dying') {
    boss.isInvulnerable = true;
    boss.activeAttack = null;
    boss.telegraphs = [];
    boss.projectiles = [];
    boss.stateTimer = Math.max(0.8, stateDuration);
  } else if (next === 'Defeated') {
    boss.isInvulnerable = true;
    boss.activeAttack = null;
    boss.telegraphs = [];
    boss.projectiles = [];
  } else if (next === 'Stunned' || next === 'PhaseTransition') {
    boss.activeAttack = null;
    boss.telegraphs = [];
    if (next === 'PhaseTransition') {
      boss.isInvulnerable = true;
      boss.stateTimer = Math.max(0.75, stateDuration);
    } else {
      boss.isInvulnerable = false;
    }
  } else if (next === 'Active') {
    boss.isInvulnerable = false;
  }

  return true;
}

export function determineBossPhase(boss: BossInstance): 1 | 2 | 3 {
  if (boss.maxHealth <= 0) return 3;
  const pct = (boss.health / boss.maxHealth) * 100;
  if (pct >= 67) return 1;
  if (pct >= 34) return 2;
  return 3;
}
