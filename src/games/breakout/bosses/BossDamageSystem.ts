import type { BossEventDispatcher } from './BossEventDispatcher';
import { determineBossPhase, transitionBossState } from './BossStateMachine';
import type { BossDamageType, BossInstance, BossPart } from './types';

export interface DamageApplyResult {
  applied: boolean;
  damage: number;
  partDestroyed: boolean;
  phaseChanged: boolean;
  stunTriggered: boolean;
  defeated: boolean;
}

const CORE_HIT_COOLDOWN_SEC = 0.15;

export function applyPartDamage(
  boss: BossInstance,
  part: BossPart,
  damageType: BossDamageType,
  sourceKey: string,
  dispatcher: BossEventDispatcher,
  explicitDamage?: number,
): DamageApplyResult {
  const noop: DamageApplyResult = {
    applied: false,
    damage: 0,
    partDestroyed: false,
    phaseChanged: false,
    stunTriggered: false,
    defeated: false,
  };

  if (boss.health <= 0 || boss.state === 'Dying' || boss.state === 'Defeated') return noop;
  if (boss.isInvulnerable) return noop;
  if (!part.isActive || !part.isVulnerable) return noop;

  const dedupKey = `${part.key}:${sourceKey}`;
  if ((boss.damageCooldowns.get(dedupKey) ?? 0) > 0) return noop;
  boss.damageCooldowns.set(dedupKey, CORE_HIT_COOLDOWN_SEC);

  const rawDamage = explicitDamage ?? boss.definition.damageTable[damageType] ?? 5;
  if (rawDamage <= 0) return noop;

  part.hitFlash = 0.18;

  // Non-core parts absorb damage themselves first!
  if (!part.isCore) {
    part.health = Math.max(0, part.health - rawDamage);
    let partDestroyed = false;
    let stunTriggered = false;

    if (part.health <= 0) {
      part.isActive = false;
      partDestroyed = true;

      // Stone Guardian: destroying BOTH WeakPoints stuns boss for 4s and opens shields
      if (boss.definition.id === 'stone_guardian' && part.type === 'WeakPoint') {
        const remainingWp = boss.parts.filter((p) => p.type === 'WeakPoint' && p.isActive).length;
        if (remainingWp === 0) {
          stunTriggered = transitionBossState(boss, 'Stunned', boss.definition.stunDurationSeconds);
          boss.shieldsOpenTimer = boss.definition.stunDurationSeconds;
          if (stunTriggered) {
            dispatcher.dispatch({
              type: 'BossStunned',
              bossId: boss.id,
              durationSeconds: boss.definition.stunDurationSeconds,
              reason: 'Beide zwakpunten vernietigd!',
            });
          }
        }
      }

      // Ice Monster: destroying ALL 4 Ice Shields stuns boss for 5s!
      if (boss.definition.id === 'ice_monster' && part.type === 'Shield') {
        const remainingShields = boss.parts.filter((p) => p.type === 'Shield' && p.isActive).length;
        if (remainingShields === 0) {
          stunTriggered = transitionBossState(boss, 'Stunned', boss.definition.stunDurationSeconds);
          boss.shieldsRegenTimer = boss.definition.stunDurationSeconds;
          if (stunTriggered) {
            dispatcher.dispatch({
              type: 'BossStunned',
              bossId: boss.id,
              durationSeconds: boss.definition.stunDurationSeconds,
              reason: 'Alle 4 IJsschilden gebroken!',
            });
          }
        }
      }
    }

    return {
      applied: true,
      damage: rawDamage,
      partDestroyed,
      phaseChanged: false,
      stunTriggered,
      defeated: false,
    };
  }

  // Core damage applies directly to Boss Health
  const appliedDamage = Math.min(rawDamage, boss.health);
  boss.health -= appliedDamage;
  part.health = boss.health;
  boss.hitFlash = 0.2;

  dispatcher.dispatch({
    type: 'BossDamaged',
    bossId: boss.id,
    partKey: part.key,
    damage: appliedDamage,
    remainingHealth: boss.health,
    damageType,
  });

  // Zero HP → Dying takes strict priority over every other transition!
  if (boss.health <= 0) {
    boss.health = 0;
    transitionBossState(boss, 'Dying', 1.15);
    return {
      applied: true,
      damage: appliedDamage,
      partDestroyed: true,
      phaseChanged: false,
      stunTriggered: false,
      defeated: true,
    };
  }

  // Phase check — each phase triggers only once
  const nextPhase = determineBossPhase(boss);
  let phaseChanged = false;
  if (nextPhase > boss.currentPhase && !boss.triggeredPhases.has(nextPhase)) {
    const prev = boss.currentPhase;
    boss.currentPhase = nextPhase;
    boss.triggeredPhases.add(nextPhase);
    phaseChanged = transitionBossState(boss, 'PhaseTransition', 0.85);
    const phaseDef = boss.definition.phases.find((p) => p.id === nextPhase);
    dispatcher.dispatch({
      type: 'BossPhaseChanged',
      bossId: boss.id,
      previousPhase: prev,
      newPhase: nextPhase,
      phaseName: phaseDef?.name ?? `Fase ${nextPhase}`,
    });
  }

  return {
    applied: true,
    damage: appliedDamage,
    partDestroyed: false,
    phaseChanged,
    stunTriggered: false,
    defeated: false,
  };
}
