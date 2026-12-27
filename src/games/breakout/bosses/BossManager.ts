import { LOGICAL_HEIGHT, LOGICAL_WIDTH, type Ball, type Paddle } from '../types';
import { executeBossAttack, scheduleNextBossAttack } from './BossAttackController';
import { findBossBallHit, findBossExplosionParts, findBossLaserHit } from './BossCollisionSystem';
import { applyPartDamage, type DamageApplyResult } from './BossDamageSystem';
import { BossEventDispatcher } from './BossEventDispatcher';
import { updateBossMovement } from './BossMovementController';
import { transitionBossState } from './BossStateMachine';
import { BOSS_DEFINITIONS } from './configs';
import type {
  BossDamageType,
  BossDefinition,
  BossHudSnapshot,
  BossInstance,
  BossProjectile,
} from './types';

let bossUid = 0;

export class BossManager {
  public readonly events = new BossEventDispatcher();
  private boss: BossInstance | null = null;

  spawn(kind: 'stone_guardian' | 'ice_monster' | BossDefinition): BossInstance {
    const def = typeof kind === 'string' ? BOSS_DEFINITIONS[kind] : kind;
    bossUid++;
    const instance: BossInstance = {
      id: `${def.id}-${bossUid}`,
      definition: def,
      x: def.startX,
      y: def.startY,
      originX: def.startX,
      originY: def.startY,
      width: def.width,
      height: def.height,
      maxHealth: def.maxHealth,
      health: def.maxHealth,
      state: 'Spawning',
      currentPhase: 1,
      triggeredPhases: new Set<1 | 2 | 3>([1]),
      direction: 1,
      movementTime: 0,
      stateTimer: 0.15,
      attackCooldown: 2.2,
      shieldsOpenTimer: 0,
      shieldsRegenTimer: 0,
      isInvulnerable: true,
      hitFlash: 0,
      activeAttack: null,
      parts: def.parts.map((p, idx) => ({
        id: `${def.id}-p${idx}-${p.key}`,
        key: p.key,
        type: p.type,
        label: p.label,
        offsetX: p.offsetX,
        offsetY: p.offsetY,
        width: p.width,
        height: p.height,
        health: p.maxHealth,
        maxHealth: p.maxHealth,
        isActive: true,
        isVulnerable: p.defaultVulnerable,
        isCore: Boolean(p.isCore),
        blocksBall: Boolean(p.blocksBall),
        hitFlash: 0,
      })),
      damageCooldowns: new Map(),
      projectileIdsHit: new Set(),
      projectiles: [],
      telegraphs: [],
      pendingFreezePaddle: false,
      pendingSpawnBrickTypes: null,
      defeatDispatched: false,
    };

    this.boss = instance;
    transitionBossState(instance, 'Intro', 1.1);
    return instance;
  }

  getBoss(): BossInstance | null {
    return this.boss;
  }

  hasLivingOrDyingBoss(): boolean {
    return this.boss !== null && this.boss.state !== 'Defeated';
  }

  clear(): void {
    this.boss = null;
  }

  /**
   * Advances boss state machine, movement, telegraphs, attack scheduler, and projectiles.
   * Returns spawned brick requests and whether the boss finished its Dying animation this frame.
   */
  update(
    dt: number,
    timeFrozen: boolean,
    paddle: Paddle,
  ): {
    spawnBricks: ('ice' | 'explosive' | 'normal')[] | null;
    hitPaddleWithProjectile: BossProjectile | null;
    justDefeated: boolean;
  } {
    const boss = this.boss;
    const out = {
      spawnBricks: null as ('ice' | 'explosive' | 'normal')[] | null,
      hitPaddleWithProjectile: null as BossProjectile | null,
      justDefeated: false,
    };
    if (!boss || boss.state === 'Defeated') return out;

    // Tick cooldowns & visual flashes
    for (const [key, val] of boss.damageCooldowns.entries()) {
      const next = val - dt;
      if (next <= 0) boss.damageCooldowns.delete(key);
      else boss.damageCooldowns.set(key, next);
    }
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    if (boss.shieldsOpenTimer > 0) boss.shieldsOpenTimer = Math.max(0, boss.shieldsOpenTimer - dt);
    for (const p of boss.parts) {
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    }

    // Dying state takes priority and finishes victory sequence
    if (boss.state === 'Dying') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        transitionBossState(boss, 'Defeated', 0);
        if (!boss.defeatDispatched) {
          boss.defeatDispatched = true;
          this.events.dispatch({
            type: 'BossDefeated',
            bossId: boss.id,
            scoreBonus: boss.definition.scoreBonus,
          });
        }
        out.justDefeated = true;
      }
      return out;
    }

    if (timeFrozen) return out;

    // State timer transitions
    if (boss.stateTimer > 0) {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        if (boss.state === 'Intro') {
          transitionBossState(boss, 'Active', 0);
        } else if (boss.state === 'Stunned') {
          // Partially regenerate Ice Monster shields after stun expires
          if (boss.definition.id === 'ice_monster') {
            const regenCount = boss.currentPhase === 1 ? 4 : 2;
            let count = 0;
            for (const p of boss.parts) {
              if (p.type === 'Shield' && !p.isActive && count < regenCount) {
                p.isActive = true;
                p.health = Math.round(p.maxHealth * (boss.currentPhase === 3 ? 0.6 : 0.8));
                count++;
              }
            }
          }
          transitionBossState(boss, 'Active', 0);
        } else if (boss.state === 'PhaseTransition') {
          transitionBossState(boss, 'Active', 0);
        } else if (boss.state === 'Attacking') {
          boss.activeAttack = null;
          transitionBossState(boss, 'Recovering', 0.9);
        } else if (boss.state === 'Recovering') {
          transitionBossState(boss, 'Active', 0);
        }
      }
    }

    // Movement
    updateBossMovement(boss, dt);

    // Telegraphs tick → execute attack once telegraph reaches 0
    for (let i = boss.telegraphs.length - 1; i >= 0; i--) {
      const tg = boss.telegraphs[i];
      tg.remaining -= dt;
      // Keep telegraph aligned horizontally with moving boss
      if (tg.attackType === 'LaserSweep') {
        tg.x = boss.x + boss.width / 2 - tg.width / 2;
        tg.y = boss.y + boss.height;
      } else {
        tg.x = boss.x;
        tg.y = boss.y + boss.height;
      }
      if (tg.remaining <= 0) {
        boss.telegraphs.splice(i, 1);
        if (boss.activeAttack && boss.activeAttack.type === tg.attackType) {
          executeBossAttack(boss, boss.activeAttack);
        }
      }
    }

    // Consume pending brick spawn requests
    if (boss.pendingSpawnBrickTypes) {
      out.spawnBricks = boss.pendingSpawnBrickTypes;
      boss.pendingSpawnBrickTypes = null;
    }

    // Attack scheduler runs only in Active state
    if (boss.state === 'Active') {
      boss.attackCooldown -= dt;
      if (boss.attackCooldown <= 0) {
        scheduleNextBossAttack(boss, this.events);
      }
    }

    // Update projectiles & check paddle collision
    const pLeft = paddle.x - paddle.width / 2;
    const pTop = paddle.y - paddle.height / 2;
    for (let i = boss.projectiles.length - 1; i >= 0; i--) {
      const proj = boss.projectiles[i];
      proj.x += proj.velocityX * dt;
      proj.y += proj.velocityY * dt;

      if (
        proj.y - proj.height > LOGICAL_HEIGHT ||
        proj.x + proj.width < -20 ||
        proj.x - proj.width > LOGICAL_WIDTH + 20
      ) {
        boss.projectiles.splice(i, 1);
        continue;
      }

      const hitsPaddle =
        proj.x + proj.width / 2 >= pLeft &&
        proj.x - proj.width / 2 <= pLeft + paddle.width &&
        proj.y + proj.height / 2 >= pTop &&
        proj.y - proj.height / 2 <= pTop + paddle.height;

      if (hitsPaddle) {
        out.hitPaddleWithProjectile = proj;
        boss.projectiles.splice(i, 1);
      }
    }

    return out;
  }

  handleBallHit(
    ball: Ball,
    damageType: BossDamageType,
  ): {
    collided: boolean;
    nx: number;
    ny: number;
    penetration: number;
    partKey: string;
    isCore: boolean;
    damageResult: DamageApplyResult | null;
  } | null {
    const boss = this.boss;
    if (!boss) return null;
    const hit = findBossBallHit(boss, ball.x, ball.y, ball.radius);
    if (!hit) return null;

    // Only damage Core if shields are open/stunned OR no shield blocks straight-on below it
    const activeShields = boss.parts.filter((p) => p.type === 'Shield' && p.isActive).length;
    const canHitCore =
      !hit.part.isCore ||
      boss.state === 'Stunned' ||
      boss.shieldsOpenTimer > 0 ||
      activeShields === 0 ||
      boss.currentPhase === 3;

    let dmgResult: DamageApplyResult | null = null;
    if (canHitCore) {
      dmgResult = applyPartDamage(
        boss,
        hit.part,
        damageType,
        `ball-${ball.id}`,
        this.events,
      );
    }

    return {
      collided: true,
      nx: hit.hit.nx,
      ny: hit.hit.ny,
      penetration: hit.hit.penetration,
      partKey: hit.part.key,
      isCore: hit.part.isCore,
      damageResult: dmgResult,
    };
  }

  handleLaserHit(lx: number, ly: number, lw: number, lh: number, laserId: string): DamageApplyResult | null {
    const boss = this.boss;
    if (!boss) return null;
    const part = findBossLaserHit(boss, lx, ly, lw, lh);
    if (!part) return null;
    return applyPartDamage(boss, part, 'Laser', `lsr-${laserId}`, this.events);
  }

  handleExplosion(ex: number, ey: number, radius: number, expKey: string): DamageApplyResult[] {
    const boss = this.boss;
    if (!boss) return [];
    const parts = findBossExplosionParts(boss, ex, ey, radius);
    return parts.map((p) =>
      applyPartDamage(boss, p, 'Explosion', `exp-${expKey}`, this.events),
    );
  }

  getHudSnapshot(): BossHudSnapshot | null {
    const boss = this.boss;
    if (!boss || boss.state === 'Defeated') return null;
    const phaseDef = boss.definition.phases.find((p) => p.id === boss.currentPhase);
    const shields = boss.parts.filter((p) => p.type === 'Shield');
    const weakPoints = boss.parts.filter((p) => p.type === 'WeakPoint');
    return {
      name: boss.definition.name,
      id: boss.definition.id,
      hp: boss.health,
      maxHp: boss.maxHealth,
      phase: boss.currentPhase,
      phaseName: phaseDef?.name ?? `Fase ${boss.currentPhase}`,
      state: boss.state,
      vulnerable: !boss.isInvulnerable,
      stunRemaining: boss.state === 'Stunned' ? Math.max(0, boss.stateTimer) : 0,
      partsSummary: {
        shieldsAlive: shields.filter((p) => p.isActive).length,
        shieldsTotal: shields.length,
        weakPointsAlive: weakPoints.filter((p) => p.isActive).length,
        weakPointsTotal: weakPoints.length,
      },
    };
  }
}
