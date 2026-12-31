import type {
  CollectibleEntity,
  CollectibleKind,
  EggKind,
  HumorEntity,
  HumorEventKind,
  LevelConfig,
  ObstacleEntity,
  ObstacleKind,
} from '../types';

interface ObstacleBlueprint {
  w: number;
  h: number;
  yMin: number;
  yMax: number;
  destructible: boolean;
  hp: number;
  spinSpeed: number;
  speedBonus: number;
}

const OBSTACLE_BLUEPRINTS: Record<ObstacleKind, ObstacleBlueprint> = {
  fence: { w: 1.0, h: 2.35, yMin: 1.18, yMax: 1.28, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 0 },
  haybale: { w: 1.35, h: 1.35, yMin: 0.7, yMax: 3.4, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 0 },
  scarecrow: { w: 1.0, h: 2.6, yMin: 1.3, yMax: 2.0, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 0 },
  windmill: { w: 1.45, h: 2.8, yMin: 3.0, yMax: 6.2, destructible: false, hp: 99, spinSpeed: 2.8, speedBonus: 0 },
  bucket: { w: 0.95, h: 0.95, yMin: 2.5, yMax: 7.4, destructible: true, hp: 1, spinSpeed: 3.4, speedBonus: 1.2 },
  crow: { w: 1.1, h: 0.78, yMin: 2.6, yMax: 7.6, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 2.4 },
  tractor: { w: 2.1, h: 1.7, yMin: 0.9, yMax: 1.0, destructible: false, hp: 99, spinSpeed: 0, speedBonus: 0.9 },
  barndoor: { w: 1.0, h: 3.2, yMin: 1.6, yMax: 6.6, destructible: true, hp: 2, spinSpeed: 0, speedBonus: 0 },
  pitchfork: { w: 0.8, h: 2.6, yMin: 2.0, yMax: 7.2, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 1.4 },
  stormcloud: { w: 2.1, h: 1.25, yMin: 5.0, yMax: 7.9, destructible: false, hp: 99, spinSpeed: 0, speedBonus: 0.4 },
  umbrella: { w: 1.45, h: 1.15, yMin: 2.0, yMax: 7.2, destructible: true, hp: 1, spinSpeed: 0.8, speedBonus: 1.6 },
  flyingpig: { w: 1.35, h: 1.05, yMin: 2.4, yMax: 7.3, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 1.9 },
  balloon: { w: 1.35, h: 1.9, yMin: 3.0, yMax: 7.4, destructible: true, hp: 1, spinSpeed: 0, speedBonus: 0.3 },
  conveyor: { w: 2.4, h: 0.85, yMin: 2.2, yMax: 6.6, destructible: false, hp: 99, spinSpeed: 0, speedBonus: 0.2 },
  satellite: { w: 1.9, h: 1.15, yMin: 2.2, yMax: 7.4, destructible: true, hp: 2, spinSpeed: 1.1, speedBonus: 1.2 },
  asteroid: { w: 1.4, h: 1.4, yMin: 1.6, yMax: 7.8, destructible: true, hp: 1, spinSpeed: 1.7, speedBonus: 1.5 },
};

const MOTIVATIONAL_BANNERS = [
  'YOU ARE DEFINITELY A BIRD',
  'GRAVITY IS JUST A SUGGESTION',
  '100% AERODYNAMIC POULTRY',
  'DO NOT LOOK DOWN',
  'FLAP FIRST, THINK LATER',
];

const UPGRADE_POOL: EggKind[] = ['double', 'golden', 'bouncy', 'explosive', 'drill'];

export class ObstacleSpawner {
  private nextId = 1;
  private lastGapCenter = 4.5;

  public reset(): void {
    this.nextId = 1;
    this.lastGapCenter = 4.5;
  }

  public spawnObstacle(level: LevelConfig, spawnX = 14.5, rng = Math.random): ObstacleEntity {
    const kind = level.obstacles[Math.floor(rng() * level.obstacles.length)] ?? 'fence';
    const bp = OBSTACLE_BLUEPRINTS[kind];

    let y = bp.yMin + rng() * (bp.yMax - bp.yMin);
    if (bp.yMax - bp.yMin > 1.8 && Math.abs(y - this.lastGapCenter) < 1.2) {
      y = y < 4.5 ? Math.min(bp.yMax, y + 2.1) : Math.max(bp.yMin, y - 2.1);
    }
    this.lastGapCenter = Math.max(2.0, Math.min(7.0, y < 4.5 ? y + 2.5 : y - 2.5));

    return {
      id: this.nextId++,
      kind,
      x: spawnX,
      y,
      w: bp.w,
      h: bp.h,
      vx: -bp.speedBonus,
      vy: 0,
      baseY: y,
      phase: rng() * Math.PI * 2,
      destructible: bp.destructible,
      hp: bp.hp,
      broken: false,
      nearMissed: false,
      isDangerous: true,
      spinSpeed: bp.spinSpeed,
      wobbleAmp: 0,
      passed: false,
      swoopTargetY: null,
      zapTimer: 1.6 + rng() * 0.9,
      zapWarning: false,
      zapActive: false,
    };
  }

  public spawnGroundFence(spawnX = 15.0, rng = Math.random): ObstacleEntity {
    const bp = OBSTACLE_BLUEPRINTS.fence;
    const y = bp.yMin + rng() * (bp.yMax - bp.yMin);
    return {
      id: this.nextId++,
      kind: 'fence',
      x: spawnX,
      y,
      w: bp.w,
      h: bp.h,
      vx: 0,
      vy: 0,
      baseY: y,
      phase: rng() * Math.PI * 2,
      destructible: bp.destructible,
      hp: bp.hp,
      broken: false,
      nearMissed: false,
      isDangerous: true,
      spinSpeed: 0,
      wobbleAmp: 0,
      passed: false,
      swoopTargetY: null,
      zapTimer: 2,
      zapWarning: false,
      zapActive: false,
    };
  }

  public spawnCollectibleArc(spawnX = 15.5, rng = Math.random): CollectibleEntity[] {
    const items: CollectibleEntity[] = [];
    const roll = rng();
    const baseY = 2.4 + rng() * 4.4;

    if (roll < 0.56) {
      for (let i = 0; i < 3; i++) {
        items.push({
          id: this.nextId++,
          kind: 'corn',
          x: spawnX + i * 1.15,
          y: baseY + Math.sin((i / 2) * Math.PI) * 0.85,
          radius: 0.5,
          phase: i * 0.6,
          collected: false,
        });
      }
      return items;
    }

    const powerRoll = rng();
    let kind: CollectibleKind = 'egg_basket';
    let eggUpgradeKind: EggKind | undefined;

    if (powerRoll < 0.24) {
      kind = 'egg_upgrade';
      eggUpgradeKind = UPGRADE_POOL[Math.floor(rng() * UPGRADE_POOL.length)];
    } else if (powerRoll < 0.38) kind = 'golden_feather';
    else if (powerRoll < 0.54) kind = 'super_seed';
    else if (powerRoll < 0.72) kind = 'egg_basket';
    else if (powerRoll < 0.88) kind = 'turbo_pepper';
    else kind = 'rainbow_corn';

    items.push({
      id: this.nextId++,
      kind,
      eggUpgradeKind,
      x: spawnX,
      y: baseY,
      radius: 0.6,
      phase: rng() * Math.PI * 2,
      collected: false,
    });
    return items;
  }

  public spawnHumorEvent(rng = Math.random): HumorEntity {
    const kinds: HumorEventKind[] = ['cow', 'pilot_pig', 'farmer', 'giant_egg', 'banner'];
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const y = kind === 'farmer' ? 0.9 : kind === 'banner' ? 7.35 : 5.2 + rng() * 2.3;
    return {
      id: this.nextId++,
      kind,
      x: 18,
      y,
      vx: kind === 'pilot_pig' ? -6.8 : kind === 'farmer' ? -5.0 : -3.6 - rng() * 1.2,
      phase: rng() * Math.PI * 2,
      bannerText:
        kind === 'banner'
          ? MOTIVATIONAL_BANNERS[Math.floor(rng() * MOTIVATIONAL_BANNERS.length)]
          : undefined,
      angryTimer: 0,
    };
  }
}
