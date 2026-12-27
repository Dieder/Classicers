import { clamp } from '../physics';
import { LOGICAL_WIDTH } from '../types';
import type { BossInstance, BossPart } from './types';

export function getPartWorldRect(boss: BossInstance, part: BossPart): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return {
    x: boss.x + part.offsetX,
    y: boss.y + part.offsetY,
    width: part.width,
    height: part.height,
  };
}

function updateStoneGuardianShields(boss: BossInstance, dt: number): void {
  if (boss.definition.id !== 'stone_guardian') return;
  const shieldL = boss.parts.find((p) => p.key === 'shield-l');
  const shieldR = boss.parts.find((p) => p.key === 'shield-r');
  const open = boss.shieldsOpenTimer > 0 || boss.state === 'Stunned';
  const targetL = open ? -34 : 14;
  const targetR = open ? 180 : 132;
  const lerpSpeed = Math.min(1, dt * 6);
  if (shieldL) shieldL.offsetX += (targetL - shieldL.offsetX) * lerpSpeed;
  if (shieldR) shieldR.offsetX += (targetR - shieldR.offsetX) * lerpSpeed;
}

export function updateBossMovement(boss: BossInstance, dt: number): void {
  if (
    boss.state === 'Dying' ||
    boss.state === 'Defeated' ||
    boss.state === 'Spawning'
  ) {
    return;
  }

  // Keep shields sliding smoothly even while stunned so the core opens visually
  updateStoneGuardianShields(boss, dt);
  if (boss.state === 'Stunned') return;

  const phaseDef = boss.definition.phases.find((p) => p.id === boss.currentPhase) ?? boss.definition.phases[0];
  const speed = phaseDef.movementSpeed;
  const mv = boss.definition.movement;
  const minX = mv.minX ?? 70;
  const maxX = mv.maxX ?? LOGICAL_WIDTH - 70 - boss.width;

  boss.movementTime += dt;

  switch (mv.pattern) {
    case 'Stationary':
      break;
    case 'Horizontal': {
      boss.x += boss.direction * speed * dt;
      if (boss.x <= minX) {
        boss.x = minX;
        boss.direction = 1;
      } else if (boss.x >= maxX) {
        boss.x = maxX;
        boss.direction = -1;
      }
      break;
    }
    case 'SineWave': {
      const ampX = mv.amplitudeX ?? 120;
      const ampY = mv.amplitudeY ?? 20;
      const freqX = mv.frequencyX ?? 0.5;
      const freqY = mv.frequencyY ?? 0.25;
      const speedScale = 0.65 + (boss.currentPhase - 1) * 0.35;
      const nextX = boss.originX + ampX * Math.sin(boss.movementTime * freqX * speedScale * Math.PI);
      const nextY = boss.originY + ampY * Math.sin(boss.movementTime * freqY * speedScale * Math.PI);
      boss.x = clamp(nextX, minX, maxX);
      boss.y = clamp(nextY, 44, 150);
      break;
    }
    case 'Circular': {
      const radiusX = mv.amplitudeX ?? 120;
      const radiusY = mv.amplitudeY ?? 24;
      const freq = (mv.frequencyX ?? 0.4) * (0.7 + boss.currentPhase * 0.2);
      boss.x = clamp(boss.originX + Math.cos(boss.movementTime * freq) * radiusX, minX, maxX);
      boss.y = clamp(boss.originY + Math.sin(boss.movementTime * freq) * radiusY, 44, 150);
      break;
    }
    case 'Vertical': {
      const ampY = mv.amplitudeY ?? 22;
      boss.y = clamp(boss.originY + Math.sin(boss.movementTime * 1.1) * ampY, 44, 150);
      break;
    }
    default:
      break;
  }
}
