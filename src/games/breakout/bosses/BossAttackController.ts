import type { BossEventDispatcher } from './BossEventDispatcher';
import { transitionBossState } from './BossStateMachine';
import type { BossInstance, BossWeightedAttack } from './types';

let projUid = 0;
function nextProjId(prefix: string): string {
  projUid++;
  return `${prefix}-${projUid}`;
}

export function selectWeightedAttack(attacks: BossWeightedAttack[]): BossWeightedAttack | null {
  if (attacks.length === 0) return null;
  const totalWeight = attacks.reduce((sum, a) => sum + Math.max(0, a.weight), 0);
  if (totalWeight <= 0) return attacks[0];
  let roll = Math.random() * totalWeight;
  for (const a of attacks) {
    roll -= Math.max(0, a.weight);
    if (roll <= 0) return a;
  }
  return attacks[attacks.length - 1];
}

export function scheduleNextBossAttack(
  boss: BossInstance,
  dispatcher: BossEventDispatcher,
): boolean {
  if (boss.state !== 'Active' || boss.health <= 0) return false;
  const phase = boss.definition.phases.find((p) => p.id === boss.currentPhase) ?? boss.definition.phases[0];
  const chosen = selectWeightedAttack(phase.attacks);
  if (!chosen) return false;

  boss.activeAttack = chosen;
  boss.attackCooldown = chosen.cooldownSeconds || phase.attackInterval;
  transitionBossState(boss, 'Attacking', chosen.telegraphSeconds + chosen.durationSeconds);

  // Add visible attack telegraph warning (0.75s recommended)
  const cx = boss.x + boss.width / 2;
  boss.telegraphs.push({
    id: nextProjId('tg'),
    attackType: chosen.type,
    x: chosen.type === 'LaserSweep' ? cx - 22 : boss.x,
    y: boss.y + boss.height,
    width: chosen.type === 'LaserSweep' ? 44 : boss.width,
    height: chosen.type === 'LaserSweep' ? 520 : 28,
    remaining: chosen.telegraphSeconds,
    duration: chosen.telegraphSeconds,
    color:
      chosen.type === 'IceRain' || chosen.type === 'FreezePaddle' || chosen.type === 'IceBurst'
        ? '#38BDF8'
        : chosen.type === 'LaserSweep'
          ? '#EF4444'
          : '#F59E0B',
  });

  dispatcher.dispatch({
    type: 'BossAttackStarted',
    bossId: boss.id,
    attackType: chosen.type,
  });

  return true;
}

/**
 * Executes an attack once its telegraph timer reaches 0.
 * Exported directly so unit tests can verify exact projectile counts & spread angles!
 */
export function executeBossAttack(boss: BossInstance, attack: BossWeightedAttack): void {
  if (boss.health <= 0 || boss.state === 'Dying' || boss.state === 'Defeated') return;
  const cx = boss.x + boss.width / 2;
  const spawnY = boss.y + boss.height + 6;

  switch (attack.type) {
    case 'FallingStones': {
      const count = attack.projectileCount ?? 3;
      const speed = attack.projectileSpeed ?? 220;
      for (let i = 0; i < count; i++) {
        const offsetRatio = count === 1 ? 0 : i / (count - 1) - 0.5;
        boss.projectiles.push({
          id: nextProjId('stone'),
          kind: 'stone',
          x: cx + offsetRatio * (boss.width * 0.9),
          y: spawnY,
          velocityX: 0,
          velocityY: speed,
          width: 18,
          height: 18,
          damage: 1,
          active: true,
        });
      }
      break;
    }
    case 'IceRain': {
      // Exact spec: 5 projectiles evenly spread across 60 degrees at 250 px/sec
      const count = attack.projectileCount ?? 5;
      const speed = attack.projectileSpeed ?? 250;
      const spreadDeg = attack.spreadAngleDeg ?? 60;
      const halfSpreadRad = ((spreadDeg / 2) * Math.PI) / 180;
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
        const angle = frac * halfSpreadRad;
        boss.projectiles.push({
          id: nextProjId('ice'),
          kind: 'ice',
          x: cx + frac * 42,
          y: spawnY,
          velocityX: Math.sin(angle) * speed,
          velocityY: Math.cos(angle) * speed,
          width: 16,
          height: 20,
          damage: 1,
          appliesFreeze: true,
          active: true,
        });
      }
      break;
    }
    case 'IceBurst': {
      const count = attack.projectileCount ?? 7;
      const speed = attack.projectileSpeed ?? 245;
      const spreadDeg = attack.spreadAngleDeg ?? 90;
      const halfSpreadRad = ((spreadDeg / 2) * Math.PI) / 180;
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
        const angle = frac * halfSpreadRad;
        boss.projectiles.push({
          id: nextProjId('iceb'),
          kind: 'ice',
          x: cx,
          y: spawnY,
          velocityX: Math.sin(angle) * speed,
          velocityY: Math.cos(angle) * speed,
          width: 15,
          height: 18,
          damage: 1,
          appliesFreeze: true,
          active: true,
        });
      }
      break;
    }
    case 'FreezePaddle': {
      const count = attack.projectileCount ?? 2;
      const speed = attack.projectileSpeed ?? 260;
      for (let i = 0; i < count; i++) {
        const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * 140;
        boss.projectiles.push({
          id: nextProjId('frz'),
          kind: 'ice',
          x: cx + offset,
          y: spawnY,
          velocityX: 0,
          velocityY: speed,
          width: 22,
          height: 22,
          damage: 1,
          appliesFreeze: true,
          active: true,
        });
      }
      break;
    }
    case 'LaserSweep': {
      const speed = attack.projectileSpeed ?? 340;
      boss.projectiles.push({
        id: nextProjId('blsr'),
        kind: 'laser',
        x: cx,
        y: spawnY,
        velocityX: 0,
        velocityY: speed,
        width: 14,
        height: 36,
        damage: 1,
        active: true,
      });
      break;
    }
    case 'MovingShield': {
      boss.shieldsOpenTimer = attack.durationSeconds || 3.5;
      break;
    }
    case 'IceShield': {
      // Restore up to 2 fallen ice shields cleanly
      let restored = 0;
      for (const p of boss.parts) {
        if (p.type === 'Shield' && !p.isActive && restored < 2) {
          p.isActive = true;
          p.health = Math.round(p.maxHealth * 0.7);
          p.hitFlash = 0.25;
          restored++;
        }
      }
      break;
    }
    case 'SpawnBricks': {
      boss.pendingSpawnBrickTypes =
        boss.definition.id === 'ice_monster'
          ? boss.currentPhase === 3
            ? ['explosive', 'ice', 'explosive']
            : ['ice', 'ice', 'ice']
          : ['explosive', 'normal', 'explosive'];
      break;
    }
    default:
      break;
  }
}
