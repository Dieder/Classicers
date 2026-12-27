import {
  BASE_ENEMY_FIRE_INTERVAL,
  BASE_ENEMY_SPEED,
  BOSS_BASE_HEALTH,
  BOUNDS,
  DIFFICULTY_CONFIGS,
  ENEMY_STATS,
  LOGICAL_WIDTH,
  MAX_ENEMY_SPEED,
  SHIELD_COLS,
  SHIELD_COUNT,
  SHIELD_HEIGHT,
  SHIELD_ROWS,
  SHIELD_TILE_SIZE,
  SHIELD_WIDTH,
  SHIELD_Y,
  UFO_BONUS_SCORES,
  type EnemyEntity,
  type EnemyType,
  type ShieldEntity,
  type SpaceInvadersDifficulty,
  type SpaceInvadersMode,
  type WaveConfig,
} from './types';

export function isBossWave(mode: SpaceInvadersMode, waveNumber: number): boolean {
  return mode === 'ARCADE' && waveNumber > 0 && waveNumber % 5 === 0;
}

export function getWaveConfig(
  mode: SpaceInvadersMode,
  waveNumber: number,
  difficulty: SpaceInvadersDifficulty,
): WaveConfig {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const boss = isBossWave(mode, safeWave);

  const waveSpeedBoost = Math.min(2.15, 1 + (safeWave - 1) * 0.085);
  const enemySpeed = Math.min(
    MAX_ENEMY_SPEED,
    BASE_ENEMY_SPEED * waveSpeedBoost * diff.enemySpeedMultiplier,
  );

  const fireIntervalScale = Math.max(0.45, 1 - (safeWave - 1) * 0.055);
  const enemyFireInterval = Math.max(
    0.38,
    (BASE_ENEMY_FIRE_INTERVAL * fireIntervalScale) / diff.enemyFireRateMultiplier,
  );

  const enemyProjectileSpeed = Math.min(
    420,
    220 + (safeWave - 1) * 14 + (diff.enemySpeedMultiplier - 1) * 45,
  );

  const powerUpDropChance =
    mode === 'CLASSIC' ? 0 : Math.min(0.28, 0.1 * diff.powerUpChanceMultiplier);

  let label = 'Introductory';
  if (boss) label = 'Boss Encounter';
  else if (safeWave >= 21) label = 'Endless Escalation';
  else if (safeWave >= 16) label = 'High Difficulty';
  else if (safeWave >= 11) label = 'Advanced Formation';
  else if (safeWave >= 7) label = 'Aggressive Wave';
  else if (safeWave >= 4) label = 'Increasing Speed';

  return {
    waveNumber: safeWave,
    rows: 5,
    cols: 11,
    horizontalSpacing: 16,
    verticalSpacing: 14,
    enemySpeed,
    enemyFireInterval,
    enemyProjectileSpeed,
    powerUpDropChance,
    bossWave: boss,
    themeIndex: (safeWave - 1) % 5,
    label,
  };
}

export function getEnemyRowType(
  mode: SpaceInvadersMode,
  waveNumber: number,
  rowIndex: number,
): EnemyType {
  if (mode === 'CLASSIC') {
    if (rowIndex === 0) return 'SCOUT';
    if (rowIndex === 4) return 'ARMOURED';
    return 'BASIC';
  }

  // Arcade & Endless progressive row composition
  if (waveNumber <= 2) {
    if (rowIndex === 0) return 'SCOUT';
    if (rowIndex === 4) return 'ARMOURED';
    return 'BASIC';
  }

  if (waveNumber <= 6) {
    if (rowIndex === 0) return mode === 'ARCADE' ? 'KAMIKAZE' : 'ELITE';
    if (rowIndex === 1) return 'SCOUT';
    if (rowIndex === 4) return 'ARMOURED';
    return 'BASIC';
  }

  if (waveNumber <= 12) {
    if (rowIndex === 0) return 'ELITE';
    if (rowIndex === 1) return mode === 'ARCADE' ? 'KAMIKAZE' : 'SCOUT';
    if (rowIndex === 2) return 'SCOUT';
    if (rowIndex >= 3) return 'ARMOURED';
    return 'BASIC';
  }

  // Wave 13+
  if (rowIndex === 0) return 'ELITE';
  if (rowIndex === 1) return mode === 'ARCADE' ? 'KAMIKAZE' : 'ELITE';
  if (rowIndex === 2) return 'ARMOURED';
  if (rowIndex === 3) return 'SCOUT';
  return 'ARMOURED';
}

export function buildFormation(
  mode: SpaceInvadersMode,
  waveConfig: WaveConfig,
  nextId: () => number,
): EnemyEntity[] {
  const { rows, cols, horizontalSpacing, verticalSpacing, waveNumber } = waveConfig;
  const cellW = 46;
  const cellH = 34;
  const totalWidth = cols * cellW + (cols - 1) * horizontalSpacing;
  const startX = (LOGICAL_WIDTH - totalWidth) / 2 + cellW / 2;
  const startY = BOUNDS.top + 68 + Math.min(48, (waveNumber - 1) * 6);

  const enemies: EnemyEntity[] = [];

  for (let r = 0; r < rows; r++) {
    const type = getEnemyRowType(mode, waveNumber, r);
    const meta = ENEMY_STATS[type];
    const hp = mode === 'CLASSIC' ? 1 : meta.health;
    const classicScore = r === 0 ? 30 : r <= 2 ? 20 : 10;
    const score = mode === 'CLASSIC' ? classicScore : meta.score;

    for (let c = 0; c < cols; c++) {
      enemies.push({
        id: nextId(),
        type,
        row: r,
        col: c,
        x: startX + c * (cellW + horizontalSpacing),
        y: startY + r * (cellH + verticalSpacing),
        width: meta.width,
        height: meta.height,
        health: hp,
        maxHealth: hp,
        score,
        alive: true,
        animationFrame: 0,
        flashTimer: 0,
        diving: false,
        diveVx: 0,
        diveVy: 0,
      });
    }
  }

  return enemies;
}

export function computeSpeedMultiplier(remaining: number, initial: number): number {
  if (initial <= 0) return 1;
  const clamped = Math.max(0, Math.min(initial, remaining));
  return 1 + (1 - clamped / initial) * 1.5;
}

export function computeEnemySpeed(
  baseSpeed: number,
  remaining: number,
  initial: number,
  difficulty: SpaceInvadersDifficulty,
  slowActive = false,
): number {
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const speedMult = computeSpeedMultiplier(remaining, initial);
  const slowMult = slowActive ? 0.55 : 1.0;
  return Math.min(MAX_ENEMY_SPEED, baseSpeed * speedMult * diff.enemySpeedMultiplier * slowMult);
}

export function getComboMultiplier(consecutiveHits: number): number {
  if (consecutiveHits >= 20) return 3;
  if (consecutiveHits >= 10) return 2;
  if (consecutiveHits >= 5) return 1.5;
  return 1;
}

export function computeWaveBonus(waveNumber: number, remainingLives: number): number {
  return 500 + Math.max(1, waveNumber) * 100 + Math.max(0, remainingLives) * 200;
}

export function getBossHealthForWave(waveNumber: number, difficulty: SpaceInvadersDifficulty): number {
  const bossTier = Math.max(1, Math.floor(waveNumber / 5));
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const raw = (BOSS_BASE_HEALTH + (bossTier - 1) * 12) * (0.8 + diff.enemyFireRateMultiplier * 0.2);
  return Math.max(20, Math.round(raw));
}

export function getBossPhase(health: number, maxHealth: number): 1 | 2 | 3 {
  if (maxHealth <= 0) return 3;
  const pct = (health / maxHealth) * 100;
  if (pct > 65) return 1;
  if (pct > 32) return 2;
  return 3;
}

export function selectUfoBonus(shotsFired: number): number {
  return UFO_BONUS_SCORES[Math.abs(shotsFired) % UFO_BONUS_SCORES.length];
}

export function buildShields(difficulty: SpaceInvadersDifficulty): ShieldEntity[] {
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const reduced = diff.shieldDurability === 'REDUCED';
  const maxTileHp = reduced ? 1 : 2;
  const playWidth = BOUNDS.right - BOUNDS.left;
  const spacing = (playWidth - SHIELD_COUNT * SHIELD_WIDTH) / (SHIELD_COUNT + 1);

  const shields: ShieldEntity[] = [];
  for (let i = 0; i < SHIELD_COUNT; i++) {
    const x = Math.round(BOUNDS.left + spacing + i * (SHIELD_WIDTH + spacing));
    const tiles = new Uint8Array(SHIELD_COLS * SHIELD_ROWS);

    for (let r = 0; r < SHIELD_ROWS; r++) {
      for (let c = 0; c < SHIELD_COLS; c++) {
        // Carve chamfered top corners and bottom center bunker arch
        const topLeftCut = r === 0 && c < 2;
        const topRightCut = r === 0 && c >= SHIELD_COLS - 2;
        const topCornerCut2 = r === 1 && (c === 0 || c === SHIELD_COLS - 1);
        const bottomArch =
          r >= SHIELD_ROWS - 3 &&
          c >= Math.floor(SHIELD_COLS / 2) - 3 &&
          c < Math.floor(SHIELD_COLS / 2) + 3;
        const archShoulder =
          r === SHIELD_ROWS - 4 &&
          c >= Math.floor(SHIELD_COLS / 2) - 2 &&
          c < Math.floor(SHIELD_COLS / 2) + 2;

        // Hard/Expert starts slightly weathered with thinner top & bottom edges
        const reducedTrim =
          reduced && (r === 0 || (r === SHIELD_ROWS - 1 && (c % 4 === 1)));

        if (topLeftCut || topRightCut || topCornerCut2 || bottomArch || archShoulder || reducedTrim) {
          tiles[r * SHIELD_COLS + c] = 0;
        } else {
          tiles[r * SHIELD_COLS + c] = maxTileHp;
        }
      }
    }

    shields.push({
      id: i,
      x,
      y: SHIELD_Y,
      width: SHIELD_WIDTH,
      height: SHIELD_HEIGHT,
      tileSize: SHIELD_TILE_SIZE,
      cols: SHIELD_COLS,
      rows: SHIELD_ROWS,
      tiles,
      maxTileHp,
    });
  }

  return shields;
}

export function damageShieldAt(
  shield: ShieldEntity,
  worldX: number,
  worldY: number,
  radiusTiles = 1,
): boolean {
  const localX = worldX - shield.x;
  const localY = worldY - shield.y;
  if (localX < 0 || localX >= shield.width || localY < 0 || localY >= shield.height) {
    return false;
  }

  const col = Math.floor(localX / shield.tileSize);
  const row = Math.floor(localY / shield.tileSize);
  const centerIdx = row * shield.cols + col;
  if (shield.tiles[centerIdx] <= 0) {
    return false;
  }

  for (let dr = -radiusTiles; dr <= radiusTiles; dr++) {
    for (let dc = -radiusTiles; dc <= radiusTiles; dc++) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr < 0 || nr >= shield.rows || nc < 0 || nc >= shield.cols) continue;
      const dist = Math.abs(dr) + Math.abs(dc);
      if (dist > radiusTiles + 1) continue;
      const idx = nr * shield.cols + nc;
      if (shield.tiles[idx] > 0) {
        shield.tiles[idx] = Math.max(0, shield.tiles[idx] - (dist === 0 ? 2 : 1));
      }
    }
  }
  return true;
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

/**
 * Swept AABB check for a fast projectile moving from (x1, y1) to (x2, y2)
 * against a target center-based rectangle (tx, ty, tw, th).
 * Returns normalized time of impact [0, 1] or null if no hit.
 */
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
