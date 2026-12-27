import {
  DIFFICULTY_CONFIGS,
  ENEMY_META,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PLAYFIELD,
  type BezierPath,
  type EnemyEntity,
  type EnemyType,
  type GalagaDifficulty,
  type GalagaMode,
  type Point2D,
} from './types';

export function evaluateBezier(path: BezierPath, tRaw: number): Point2D {
  const t = Math.max(0, Math.min(1, tRaw));
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  return {
    x:
      uuu * path.p0.x +
      3 * uu * t * path.p1.x +
      3 * u * tt * path.p2.x +
      ttt * path.p3.x,
    y:
      uuu * path.p0.y +
      3 * uu * t * path.p1.y +
      3 * u * tt * path.p2.y +
      ttt * path.p3.y,
  };
}

export function evaluateBezierTangent(path: BezierPath, tRaw: number): Point2D {
  const t = Math.max(0, Math.min(1, tRaw));
  const u = 1 - t;
  return {
    x:
      3 * u * u * (path.p1.x - path.p0.x) +
      6 * u * t * (path.p2.x - path.p1.x) +
      3 * t * t * (path.p3.x - path.p2.x),
    y:
      3 * u * u * (path.p1.y - path.p0.y) +
      6 * u * t * (path.p2.y - path.p1.y) +
      3 * t * t * (path.p3.y - path.p2.y),
  };
}

export function getRotationFromVelocity(vx: number, vy: number): number {
  if (Math.hypot(vx, vy) < 1e-4) return 0;
  // Sprite faces straight UP (0 rad = -Y), so offset atan2 by +PI/2
  return Math.atan2(vy, vx) + Math.PI / 2;
}

export function isChallengingStage(stageNumber: number): boolean {
  // Stages 3, 7, 11, 15, 19, ...
  return stageNumber >= 3 && (stageNumber - 3) % 4 === 0;
}

export function getStageSpeedMultiplier(stageNumber: number, difficulty: GalagaDifficulty): number {
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const stageScale = Math.min(1.85, 1 + (Math.max(1, stageNumber) - 1) * 0.065);
  return stageScale * diff.enemySpeedMultiplier;
}

export function getAttackIntervalForStage(
  stageNumber: number,
  difficulty: GalagaDifficulty,
): number {
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const stageFactor = Math.max(0.45, 1 - (Math.max(1, stageNumber) - 1) * 0.045);
  return Math.max(0.55, diff.attackInterval * stageFactor);
}

export function getComboMultiplier(consecutiveHits: number): number {
  if (consecutiveHits >= 20) return 3;
  if (consecutiveHits >= 10) return 2;
  if (consecutiveHits >= 5) return 1.5;
  return 1;
}

export function getEnemyKillScore(
  type: EnemyType,
  isDiving: boolean,
  escortCountOnDive = 0,
): number {
  const meta = ENEMY_META[type];
  if (!isDiving) return meta.formationScore;
  if (type === 'BOSS_GALAGA') {
    if (escortCountOnDive >= 2) return 1600;
    if (escortCountOnDive === 1) return 800;
    return meta.divingScore;
  }
  return meta.divingScore;
}

export function getNextExtraLifeThreshold(currentThreshold: number): number {
  if (currentThreshold < 20000) return 20000;
  if (currentThreshold < 70000) return 70000;
  return currentThreshold + 70000;
}

export function createEntryPath(
  side: 'left' | 'right',
  homeX: number,
  homeY: number,
  loopOffset: number,
  duration = 1.65,
): BezierPath[] {
  const dir = side === 'left' ? 1 : -1;
  const startX = side === 'left' ? LOGICAL_WIDTH / 2 - 120 : LOGICAL_WIDTH / 2 + 120;
  const midX = side === 'left' ? 180 + loopOffset : LOGICAL_WIDTH - 180 - loopOffset;

  const leg1: BezierPath = {
    id: `entry-${side}-1`,
    p0: { x: startX, y: -40 },
    p1: { x: midX + dir * 240, y: 240 },
    p2: { x: midX - dir * 130, y: 490 },
    p3: { x: midX + dir * 70, y: 380 },
    duration: duration * 0.62,
  };

  const leg2: BezierPath = {
    id: `entry-${side}-2`,
    p0: { ...leg1.p3 },
    p1: { x: midX + dir * 140, y: 250 },
    p2: { x: homeX - dir * 90, y: homeY - 60 },
    p3: { x: homeX, y: homeY },
    duration: duration * 0.38,
  };

  return [leg1, leg2];
}

export function createDivePath(
  startX: number,
  startY: number,
  targetX: number,
  style: 's_curve' | 'wide' | 'direct',
  speedScale = 1,
): BezierPath {
  const dir = startX < LOGICAL_WIDTH / 2 ? 1 : -1;
  const baseDur = Math.max(1.35, 2.35 / Math.max(0.55, speedScale));

  if (style === 'direct') {
    return {
      id: 'dive-direct',
      p0: { x: startX, y: startY },
      p1: { x: startX - dir * 70, y: startY + 210 },
      p2: { x: targetX + dir * 50, y: 640 },
      p3: { x: targetX, y: LOGICAL_HEIGHT + 48 },
      duration: baseDur * 0.9,
    };
  }

  if (style === 'wide') {
    return {
      id: 'dive-wide',
      p0: { x: startX, y: startY },
      p1: { x: startX + dir * 240, y: startY + 180 },
      p2: { x: targetX - dir * 260, y: 620 },
      p3: { x: targetX, y: LOGICAL_HEIGHT + 48 },
      duration: baseDur * 1.08,
    };
  }

  // S-shaped dive
  return {
    id: 'dive-s',
    p0: { x: startX, y: startY },
    p1: { x: startX + dir * 180, y: startY + 140 },
    p2: { x: startX - dir * 180, y: 540 },
    p3: { x: targetX, y: LOGICAL_HEIGHT + 48 },
    duration: baseDur,
  };
}

export function createReturnPath(homeX: number, homeY: number, entryX: number): BezierPath {
  return {
    id: 'return',
    p0: { x: entryX, y: -42 },
    p1: { x: entryX, y: homeY - 90 },
    p2: { x: homeX, y: homeY - 80 },
    p3: { x: homeX, y: homeY },
    duration: 0.95,
  };
}

export function createChallengingGroupPaths(groupIdx: number): BezierPath[] {
  const patterns: BezierPath[][] = [
    [
      {
        id: 'ch-0a',
        p0: { x: -40, y: 260 },
        p1: { x: 260, y: 120 },
        p2: { x: 520, y: 560 },
        p3: { x: 384, y: 340 },
        duration: 1.8,
      },
      {
        id: 'ch-0b',
        p0: { x: 384, y: 340 },
        p1: { x: 240, y: 140 },
        p2: { x: 640, y: 240 },
        p3: { x: LOGICAL_WIDTH + 50, y: 560 },
        duration: 1.9,
      },
    ],
    [
      {
        id: 'ch-1a',
        p0: { x: LOGICAL_WIDTH + 40, y: 260 },
        p1: { x: 500, y: 120 },
        p2: { x: 220, y: 560 },
        p3: { x: 384, y: 330 },
        duration: 1.8,
      },
      {
        id: 'ch-1b',
        p0: { x: 384, y: 330 },
        p1: { x: 560, y: 140 },
        p2: { x: 140, y: 260 },
        p3: { x: -50, y: 560 },
        duration: 1.9,
      },
    ],
    [
      {
        id: 'ch-2a',
        p0: { x: 140, y: -40 },
        p1: { x: 140, y: 420 },
        p2: { x: 620, y: 660 },
        p3: { x: 620, y: 260 },
        duration: 2.0,
      },
      {
        id: 'ch-2b',
        p0: { x: 620, y: 260 },
        p1: { x: 620, y: 80 },
        p2: { x: 320, y: 240 },
        p3: { x: -50, y: 480 },
        duration: 1.7,
      },
    ],
    [
      {
        id: 'ch-3a',
        p0: { x: 628, y: -40 },
        p1: { x: 628, y: 420 },
        p2: { x: 148, y: 660 },
        p3: { x: 148, y: 260 },
        duration: 2.0,
      },
      {
        id: 'ch-3b',
        p0: { x: 148, y: 260 },
        p1: { x: 148, y: 80 },
        p2: { x: 460, y: 240 },
        p3: { x: LOGICAL_WIDTH + 50, y: 480 },
        duration: 1.7,
      },
    ],
    [
      {
        id: 'ch-4a',
        p0: { x: 384, y: -40 },
        p1: { x: 60, y: 260 },
        p2: { x: 708, y: 540 },
        p3: { x: 384, y: 640 },
        duration: 2.0,
      },
      {
        id: 'ch-4b',
        p0: { x: 384, y: 640 },
        p1: { x: 120, y: 500 },
        p2: { x: 640, y: 180 },
        p3: { x: 384, y: -60 },
        duration: 1.8,
      },
    ],
  ];
  return patterns[groupIdx % patterns.length];
}

export function buildStandardFormation(
  mode: GalagaMode,
  stageNumber: number,
  difficulty: GalagaDifficulty,
  nextId: () => number,
): EnemyEntity[] {
  const enemies: EnemyEntity[] = [];
  const centerX = LOGICAL_WIDTH / 2;
  const colSpacing = 54;
  const rowSpacing = 48;
  const topY = PLAYFIELD.top + 68;
  const speedScale = getStageSpeedMultiplier(stageNumber, difficulty);
  const entryDuration = Math.max(1.05, 1.7 / Math.max(0.65, speedScale));

  const pushEnemy = (
    type: EnemyType,
    row: number,
    col: number,
    colCount: number,
    waveGroup: number,
    indexInGroup: number,
    side: 'left' | 'right',
  ) => {
    const meta = ENEMY_META[type];
    const homeX = centerX + (col - (colCount - 1) / 2) * colSpacing;
    const homeY = topY + row * rowSpacing;
    const paths = createEntryPath(side, homeX, homeY, (col % 3) * 20, entryDuration);

    enemies.push({
      id: nextId(),
      type,
      x: paths[0].p0.x,
      y: paths[0].p0.y,
      width: meta.width,
      height: meta.height,
      health: meta.health,
      maxHealth: meta.health,
      state: 'ENTERING',
      formationRow: row,
      formationCol: col,
      homeX,
      homeY,
      rotation: Math.PI,
      animFrame: 0,
      flashTimer: 0,
      pathQueue: paths,
      pathProgress: 0,
      entryDelay: waveGroup * 0.85 + indexInGroup * 0.14,
      fireTimer: 1.5 + Math.random() * 2.5,
      tractorBeamAvailable: type === 'BOSS_GALAGA',
      tractorBeamActive: false,
      tractorBeamTimer: 0,
      capturePhase: 'NONE',
      captureTargetX: homeX,
      captureTargetY: 565,
      carryingFighterId: null,
      escortCountOnDive: 0,
      shieldCycleTimer: 2.0 + Math.random() * 3.0,
      shieldUp: false,
    });
  };

  // Classic Galaga formation: 4 Boss Galaga, 16 Butterflies, 20 Bees = 40 total
  for (let c = 0; c < 4; c++) {
    const side: 'left' | 'right' = c < 2 ? 'left' : 'right';
    pushEnemy('BOSS_GALAGA', 0, c, 4, 0, c, side);
  }

  for (let r = 1; r <= 2; r++) {
    for (let c = 0; c < 8; c++) {
      let type: EnemyType = 'BUTTERFLY';
      if (mode !== 'CLASSIC') {
        if (stageNumber >= 2 && r === 1 && (c === 0 || c === 7)) type = 'ARMOURED';
        else if (stageNumber >= 4 && r === 1 && (c === 3 || c === 4)) type = 'SHIELDED';
        else if (mode === 'ENDLESS' && stageNumber >= 5 && (c + r) % 4 === 0) type = 'FAST';
      }
      const side: 'left' | 'right' = c < 4 ? 'left' : 'right';
      pushEnemy(type, r, c, 8, r === 1 ? 1 : 2, c % 4, side);
    }
  }

  for (let r = 3; r <= 4; r++) {
    for (let c = 0; c < 10; c++) {
      let type: EnemyType = 'BEE';
      if (mode !== 'CLASSIC') {
        if (stageNumber >= 2 && r === 3 && (c === 2 || c === 7)) type = 'SPLITTER';
        else if (stageNumber >= 3 && r === 4 && (c === 0 || c === 9)) type = 'FAST';
      }
      const side: 'left' | 'right' = c < 5 ? 'left' : 'right';
      pushEnemy(type, r, c, 10, r === 3 ? 3 : 4, c % 5, side);
    }
  }

  return enemies;
}

export function buildChallengingStageEnemies(
  mode: GalagaMode,
  nextId: () => number,
): EnemyEntity[] {
  const enemies: EnemyEntity[] = [];
  for (let g = 0; g < 5; g++) {
    const basePaths = createChallengingGroupPaths(g);
    const type: EnemyType =
      g === 4
        ? 'BOSS_GALAGA'
        : g % 2 === 0
          ? 'BEE'
          : mode === 'ARCADE' && g === 3
            ? 'FAST'
            : 'BUTTERFLY';
    const meta = ENEMY_META[type];

    for (let i = 0; i < 8; i++) {
      const cloned = basePaths.map((p) => ({
        ...p,
        p0: { ...p.p0 },
        p1: { ...p.p1 },
        p2: { ...p.p2 },
        p3: { ...p.p3 },
      }));
      enemies.push({
        id: nextId(),
        type,
        x: cloned[0].p0.x,
        y: cloned[0].p0.y,
        width: meta.width,
        height: meta.height,
        health: 1,
        maxHealth: 1,
        state: 'ENTERING',
        formationRow: g,
        formationCol: i,
        homeX: -100,
        homeY: -100,
        rotation: 0,
        animFrame: 0,
        flashTimer: 0,
        pathQueue: cloned,
        pathProgress: 0,
        entryDelay: 0.4 + g * 3.8 + i * 0.2,
        fireTimer: 999,
        tractorBeamAvailable: false,
        tractorBeamActive: false,
        tractorBeamTimer: 0,
        capturePhase: 'NONE',
        captureTargetX: 0,
        captureTargetY: 0,
        carryingFighterId: null,
        escortCountOnDive: 0,
        challengingGroup: g,
        shieldCycleTimer: 999,
        shieldUp: false,
        diveExitOut: true,
      });
    }
  }
  return enemies;
}

export function rectOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function sweptRectHit(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pw: number,
  ph: number,
  tx: number,
  ty: number,
  tw: number,
  th: number,
): number | null {
  const halfW = (pw + tw) * 0.5;
  const halfH = (ph + th) * 0.5;
  const minX = tx - halfW;
  const maxX = tx + halfW;
  const minY = ty - halfH;
  const maxY = ty + halfH;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < minX || x1 > maxX) return null;
  } else {
    let tx1 = (minX - x1) / dx;
    let tx2 = (maxX - x1) / dx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    tMin = Math.max(tMin, tx1);
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < minY || y1 > maxY) return null;
  } else {
    let ty1 = (minY - y1) / dy;
    let ty2 = (maxY - y1) / dy;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
    }
    tMin = Math.max(tMin, ty1);
    tMax = Math.min(tMax, ty2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}
