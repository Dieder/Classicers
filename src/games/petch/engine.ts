import { PetchAudio } from './audio';
import {
  findDiamondAlignment,
  findNextDirectionAStar,
  generateEndlessLevel,
  getClassicLevel,
  getComboMultiplier,
  getNextExtraLifeScore,
} from './levels';
import { clearPetchSavedRun, loadPetchSavedRun, savePetchRun } from './storage';
import {
  BLOCK_SLIDE_SPEED,
  BOARD_HEIGHT,
  BOARD_OFFSET_X,
  BOARD_OFFSET_Y,
  BOARD_WIDTH,
  DIFFICULTY_CONFIGS,
  DIR_DELTAS,
  ENEMY_AI_INTERVAL,
  ENEMY_BASE_SPEED,
  ENEMY_COLORS,
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  INVULNERABILITY_DURATION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_LIVES,
  PLAYER_SIZE,
  PLAYER_SPEED,
  POWERUP_META,
  SCORE_BREAK_BLOCK,
  SCORE_DEFEAT_ENEMY,
  SCORE_DIAMOND_ALIGN,
  SCORE_LEVEL_COMPLETE,
  SCORE_TIME_PER_SEC,
  TILE_SIZE,
  type ActivePowerUpHud,
  type Direction,
  type EnemyEntity,
  type EnemyType,
  type IceBlockEntity,
  type LevelDefinition,
  type Particle,
  type PetchDifficulty,
  type PetchGameState,
  type PetchHudSnapshot,
  type PetchLevelBonus,
  type PetchMode,
  type PetchSavedRun,
  type PetchSettings,
  type PetchSummary,
  type PlayerEntity,
  type PowerUpEntity,
  type PowerUpType,
  type ScorePopup,
} from './types';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
}

export interface PetchEngineCallbacks {
  onHudUpdate: (snapshot: PetchHudSnapshot) => void;
  onGameOver: (summary: PetchSummary) => void;
}

const ALL_DIRS: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
const ALL_POWERUPS: PowerUpType[] = [
  'FREEZE',
  'SPEED_BOOST',
  'SHIELD',
  'EXTRA_LIFE',
  'DOUBLE_POINTS',
  'ICE_BLAST',
];

function tileCenterX(gx: number): number {
  return BOARD_OFFSET_X + gx * TILE_SIZE + TILE_SIZE / 2;
}

function tileCenterY(gy: number): number {
  return BOARD_OFFSET_Y + gy * TILE_SIZE + TILE_SIZE / 2;
}

function oppositeDir(dir: Direction): Direction {
  if (dir === 'UP') return 'DOWN';
  if (dir === 'DOWN') return 'UP';
  if (dir === 'LEFT') return 'RIGHT';
  return 'LEFT';
}

export class PetchEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: PetchEngineCallbacks;
  private audio = new PetchAudio();
  private settings: PetchSettings;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private elapsed = 0;

  private state: PetchGameState = 'MAIN_MENU';
  private previousState: PetchGameState = 'PLAYING';
  private mode: PetchMode = 'CLASSIC';
  private difficulty: PetchDifficulty = 'NORMAL';

  private levelNumber = 1;
  private currentLevelDef: LevelDefinition = getClassicLevel(1);
  private walls: boolean[][] = [];
  private playerSpawn = { x: 1, y: 1 };
  private enemySpawns: Array<{ x: number; y: number }> = [];

  private player: PlayerEntity;
  private blocks: IceBlockEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private particles: Particle[] = [];
  private popups: ScorePopup[] = [];
  private snow: SnowFlake[] = [];
  private rewardedAlignments = new Set<string>();

  private nextBlockId = 1;
  private nextEnemyId = 1;
  private nextPowerUpId = 1;

  private score = 0;
  private highScore = 0;
  private nextExtraLifeAt = 5000;
  private remainingTime = 120;
  private freezeTimer = 0;
  private doublePointsTimer = 0;
  private readyTimer = 0;
  private dyingTimer = 0;
  private levelCompleteTimer = 0;
  private shakeTimer = 0;
  private shakeMagnitude = 0;
  private actionCooldown = 0;
  private footstepTimer = 0;

  private enemiesDefeated = 0;
  private blocksDestroyed = 0;
  private diamondBonuses = 0;

  private toast: string | null = null;
  private toastTimer = 0;
  private levelBonus: PetchLevelBonus | null = null;
  private summary: PetchSummary | null = null;

  private keys = new Set<string>();
  private keyOrder: Direction[] = [];
  private virtualDir: Direction | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    settings: PetchSettings,
    initialHighScore: number,
    callbacks: PetchEngineCallbacks,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.settings = { ...settings };
    this.highScore = Math.max(0, Math.floor(initialHighScore));
    this.callbacks = callbacks;
    this.audio.applySettings(this.settings);

    this.player = this.createDefaultPlayer(1, 1, 4);
    this.initSnow();
    this.configureCanvasScale();
    this.loadLevel(1, true);
    this.state = 'MAIN_MENU';
    this.emitHud(true);
  }

  private initSnow(): void {
    this.snow = Array.from({ length: 46 }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      r: 1 + Math.random() * 2.1,
      speed: 14 + Math.random() * 28,
      drift: (Math.random() - 0.5) * 18,
    }));
  }

  private configureCanvasScale(): void {
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    this.canvas.width = LOGICAL_WIDTH * dpr;
    this.canvas.height = LOGICAL_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private createDefaultPlayer(gx: number, gy: number, lives: number): PlayerEntity {
    return {
      gridX: gx,
      gridY: gy,
      targetX: gx,
      targetY: gy,
      pixelX: tileCenterX(gx),
      pixelY: tileCenterY(gy),
      moving: false,
      direction: 'RIGHT',
      lives,
      invulnerableTimer: INVULNERABILITY_DURATION,
      shieldActive: false,
      speedBoostTimer: 0,
      pushAnimTimer: 0,
      walkPhase: 0,
    };
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.accumulator += dt;

      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.dispose();
  }

  public updateSettings(next: PetchSettings): void {
    this.settings = { ...next };
    this.audio.applySettings(this.settings);
    this.emitHud(true);
  }

  public toggleMute(): boolean {
    const nextMuted = !this.settings.muted;
    this.settings = { ...this.settings, muted: nextMuted };
    this.audio.applySettings(this.settings);
    this.emitHud(true);
    return nextMuted;
  }

  public setHighScore(score: number): void {
    if (score > this.highScore) {
      this.highScore = Math.floor(score);
      this.emitHud(true);
    }
  }

  public openModeSelection(): void {
    this.audio.unlock();
    this.state = 'MODE_SELECTION';
    this.audio.setMusicPlaying(false);
    this.emitHud(true);
  }

  public openDifficultySelection(mode: PetchMode): void {
    this.audio.unlock();
    this.mode = mode;
    this.state = 'DIFFICULTY_SELECTION';
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.clearInputs();
    this.state = 'MAIN_MENU';
    this.audio.setMusicPlaying(false);
    this.emitHud(true);
  }

  public startNewGame(mode?: PetchMode, difficulty?: PetchDifficulty): void {
    this.audio.unlock();
    if (mode) this.mode = mode;
    if (difficulty) this.difficulty = difficulty;

    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    this.score = 0;
    this.nextExtraLifeAt = 5000;
    this.levelNumber = 1;
    this.enemiesDefeated = 0;
    this.blocksDestroyed = 0;
    this.diamondBonuses = 0;
    this.summary = null;
    this.levelBonus = null;
    this.freezeTimer = 0;
    this.doublePointsTimer = 0;
    this.particles = [];
    this.popups = [];
    this.player = this.createDefaultPlayer(1, 1, cfg.startingLives);
    this.loadLevel(1, false);
    this.saveCurrentRun();
    this.readyTimer = 1.6;
    this.state = 'READY';
    this.audio.setMusicPlaying(true);
    this.showToast(`${this.currentLevelDef.name} — Ready!`, 1.8);
    this.emitHud(true);
  }

  public continueSavedRun(saved: PetchSavedRun): void {
    this.audio.unlock();
    this.mode = saved.mode;
    this.difficulty = saved.difficulty;
    this.levelNumber = saved.level;
    this.score = saved.score;
    this.nextExtraLifeAt = saved.nextExtraLifeAt;
    this.enemiesDefeated = saved.enemiesDefeated;
    this.blocksDestroyed = saved.blocksDestroyed;
    this.diamondBonuses = saved.diamondBonuses;
    this.summary = null;
    this.levelBonus = null;
    this.freezeTimer = 0;
    this.doublePointsTimer = 0;
    this.particles = [];
    this.popups = [];
    this.player = this.createDefaultPlayer(1, 1, saved.lives);
    this.loadLevel(saved.level, false);
    this.readyTimer = 1.6;
    this.state = 'READY';
    this.audio.setMusicPlaying(true);
    this.showToast(`Resumed Level ${saved.level}`, 2.0);
    this.emitHud(true);
  }

  public restartLevel(): void {
    this.audio.unlock();
    this.freezeTimer = 0;
    this.doublePointsTimer = 0;
    this.particles = [];
    this.popups = [];
    this.loadLevel(this.levelNumber, false);
    this.readyTimer = 1.3;
    this.state = 'READY';
    this.audio.setMusicPlaying(true);
    this.showToast('Level Restarted', 1.4);
    this.emitHud(true);
  }

  public advanceFromLevelComplete(): void {
    if (this.state !== 'LEVEL_COMPLETE') return;
    this.startNextLevel();
  }

  public togglePause(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.previousState = this.state;
      this.state = 'PAUSED';
      this.audio.setMusicPlaying(false);
      this.clearInputs();
      this.emitHud(true);
    } else if (this.state === 'PAUSED') {
      this.state = this.previousState === 'READY' ? 'READY' : 'PLAYING';
      this.audio.setMusicPlaying(true);
      this.emitHud(true);
    }
  }

  public pause(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.previousState = this.state;
      this.state = 'PAUSED';
      this.audio.setMusicPlaying(false);
      this.clearInputs();
      this.emitHud(true);
    }
  }

  public clearInputs(): void {
    this.keys.clear();
    this.keyOrder = [];
    this.virtualDir = null;
  }

  public setVirtualDirection(dir: Direction | null): void {
    this.audio.unlock();
    this.virtualDir = dir;
  }

  public triggerAction(): void {
    this.audio.unlock();
    if (this.state === 'PLAYING') {
      this.tryPushOrBreak();
    } else if (this.state === 'LEVEL_COMPLETE') {
      this.startNextLevel();
    }
  }

  public setKey(code: string, down: boolean): void {
    if (down) {
      this.audio.unlock();
      this.keys.add(code);
      const dir = this.codeToDirection(code);
      if (dir) {
        this.keyOrder = this.keyOrder.filter((d) => d !== dir);
        this.keyOrder.unshift(dir);
      }
      if (code === 'Space' && this.state === 'PLAYING') {
        this.tryPushOrBreak();
      } else if (code === 'Space' && this.state === 'LEVEL_COMPLETE') {
        this.startNextLevel();
      }
    } else {
      this.keys.delete(code);
      const dir = this.codeToDirection(code);
      if (dir) {
        this.keyOrder = this.keyOrder.filter((d) => d !== dir);
      }
    }
  }

  private codeToDirection(code: string): Direction | null {
    switch (code) {
      case 'ArrowUp':
      case 'KeyW':
        return 'UP';
      case 'ArrowDown':
      case 'KeyS':
        return 'DOWN';
      case 'ArrowLeft':
      case 'KeyA':
        return 'LEFT';
      case 'ArrowRight':
      case 'KeyD':
        return 'RIGHT';
      default:
        return null;
    }
  }

  private getDesiredDirection(): Direction | null {
    if (this.virtualDir) return this.virtualDir;
    for (const dir of this.keyOrder) {
      if (dir === 'UP' && (this.keys.has('ArrowUp') || this.keys.has('KeyW'))) return dir;
      if (dir === 'DOWN' && (this.keys.has('ArrowDown') || this.keys.has('KeyS'))) return dir;
      if (dir === 'LEFT' && (this.keys.has('ArrowLeft') || this.keys.has('KeyA'))) return dir;
      if (dir === 'RIGHT' && (this.keys.has('ArrowRight') || this.keys.has('KeyD'))) return dir;
    }
    return null;
  }

  private loadLevel(levelNum: number, isPreview: boolean): void {
    this.levelNumber = levelNum;
    this.currentLevelDef =
      this.mode === 'ENDLESS' ? generateEndlessLevel(levelNum) : getClassicLevel(levelNum);

    this.walls = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(false));
    this.blocks = [];
    this.enemies = [];
    this.powerUps = [];
    this.rewardedAlignments.clear();
    this.enemySpawns = [];

    const layout = this.currentLevelDef.layout;
    for (let r = 0; r < GRID_ROWS; r++) {
      const row = layout[r] ?? '';
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = row[c] ?? '.';
        if (ch === '#') {
          this.walls[r][c] = true;
        } else if (ch === 'I') {
          this.blocks.push({
            id: this.nextBlockId++,
            kind: 'ICE',
            gridX: c,
            gridY: r,
            pixelX: tileCenterX(c),
            pixelY: tileCenterY(r),
            state: 'IDLE',
            dir: null,
            destructible: true,
            breakTimer: 0,
            killsThisSlide: 0,
            flashTimer: 0,
          });
        } else if (ch === 'D') {
          this.blocks.push({
            id: this.nextBlockId++,
            kind: 'DIAMOND',
            gridX: c,
            gridY: r,
            pixelX: tileCenterX(c),
            pixelY: tileCenterY(r),
            state: 'IDLE',
            dir: null,
            destructible: false,
            breakTimer: 0,
            killsThisSlide: 0,
            flashTimer: 0,
          });
        } else if (ch === 'X') {
          this.blocks.push({
            id: this.nextBlockId++,
            kind: 'SOLID',
            gridX: c,
            gridY: r,
            pixelX: tileCenterX(c),
            pixelY: tileCenterY(r),
            state: 'IDLE',
            dir: null,
            destructible: false,
            breakTimer: 0,
            killsThisSlide: 0,
            flashTimer: 0,
          });
        } else if (ch === 'P') {
          this.playerSpawn = { x: c, y: r };
        } else if (ch === 'E') {
          this.enemySpawns.push({ x: c, y: r });
        }
      }
    }

    // Add extra indestructible obstacles in Arcade mode on higher levels
    if (this.mode === 'ARCADE' && !isPreview && levelNum >= 2) {
      const extraPositions = [
        [3, 7],
        [7, 7],
        [5, 4],
        [5, 10],
      ];
      for (const [r, c] of extraPositions) {
        if (
          !this.walls[r][c] &&
          !this.getBlockAt(c, r) &&
          !(this.playerSpawn.x === c && this.playerSpawn.y === r) &&
          !this.enemySpawns.some((s) => s.x === c && s.y === r)
        ) {
          this.blocks.push({
            id: this.nextBlockId++,
            kind: 'SOLID',
            gridX: c,
            gridY: r,
            pixelX: tileCenterX(c),
            pixelY: tileCenterY(r),
            state: 'IDLE',
            dir: null,
            destructible: false,
            breakTimer: 0,
            killsThisSlide: 0,
            flashTimer: 0,
          });
          if (this.blocks.filter((b) => b.kind === 'SOLID').length >= 6) break;
        }
      }
    }

    const prevLives = this.player?.lives ?? DIFFICULTY_CONFIGS[this.difficulty].startingLives;
    const prevShield = this.player?.shieldActive ?? false;
    this.player = this.createDefaultPlayer(this.playerSpawn.x, this.playerSpawn.y, prevLives);
    this.player.shieldActive = prevShield;
    this.remainingTime = this.currentLevelDef.timeLimit;

    // Seed initial enemy wave obeying difficulty maxEnemies
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    const spawnCount = Math.min(
      cfg.maxEnemies,
      Math.max(2, this.enemySpawns.length, this.mode === 'ENDLESS' ? 2 + Math.floor(levelNum / 2) : 2),
    );
    const chosenSpawns = this.enemySpawns.slice(0, spawnCount);
    while (chosenSpawns.length < spawnCount) {
      const fallback = this.findFarEmptyTile();
      if (!fallback) break;
      chosenSpawns.push(fallback);
    }

    chosenSpawns.forEach((sp, idx) => {
      const type = this.pickEnemyType(idx, levelNum);
      this.spawnEnemy(sp.x, sp.y, type, 0.8 + idx * 0.25);
    });

    // Mark any pre-existing diamond alignments so they don't instantly award points
    const initialAlign = findDiamondAlignment(this.blocks);
    if (initialAlign) {
      this.rewardedAlignments.add(initialAlign.key);
    }
  }

  private pickEnemyType(index: number, levelNum: number): EnemyType {
    if (this.mode === 'CLASSIC') {
      if (levelNum >= 3 && index === 1) return 'FAST';
      if (levelNum >= 6 && index === 2) return 'SMART';
      return 'STANDARD';
    }
    if (this.mode === 'ARCADE') {
      const pool: EnemyType[] = ['STANDARD', 'FAST', 'SMART', 'BLOCK_BREAKER'];
      if (levelNum >= 2 && index === 0) return 'SPAWNER';
      return pool[(index + levelNum) % pool.length];
    }
    // ENDLESS
    const pool: EnemyType[] =
      levelNum >= 4
        ? ['FAST', 'SMART', 'BLOCK_BREAKER', 'STANDARD']
        : ['STANDARD', 'FAST', 'SMART'];
    return pool[(index + levelNum) % pool.length];
  }

  private findFarEmptyTile(): { x: number; y: number } | null {
    const candidates: Array<{ x: number; y: number; dist: number }> = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        if (this.walls[r][c] || this.getBlockAt(c, r)) continue;
        const dist = Math.abs(c - this.player.gridX) + Math.abs(r - this.player.gridY);
        if (dist >= 5) {
          candidates.push({ x: c, y: r, dist });
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.dist - a.dist);
    return candidates[Math.floor(Math.random() * Math.min(6, candidates.length))];
  }

  private spawnEnemy(gx: number, gy: number, type: EnemyType, spawnDelay = 0.8): void {
    this.enemies.push({
      id: this.nextEnemyId++,
      type,
      gridX: gx,
      gridY: gy,
      targetX: gx,
      targetY: gy,
      pixelX: tileCenterX(gx),
      pixelY: tileCenterY(gy),
      moving: false,
      direction: 'LEFT',
      state: 'SPAWNING',
      aiTimer: Math.random() * ENEMY_AI_INTERVAL,
      spawnTimer: spawnDelay,
      stunTimer: 0,
      breakCooldown: 3.5 + Math.random() * 2,
      spawnerTimer: 11 + Math.random() * 4,
      walkPhase: Math.random() * Math.PI * 2,
    });
  }

  private saveCurrentRun(): void {
    if (this.mode !== 'CLASSIC' && this.mode !== 'ARCADE' && this.mode !== 'ENDLESS') return;
    savePetchRun({
      mode: this.mode,
      difficulty: this.difficulty,
      level: this.levelNumber,
      score: this.score,
      lives: Math.max(1, this.player.lives),
      enemiesDefeated: this.enemiesDefeated,
      blocksDestroyed: this.blocksDestroyed,
      diamondBonuses: this.diamondBonuses,
      nextExtraLifeAt: this.nextExtraLifeAt,
      savedAt: new Date().toISOString(),
    });
  }

  private isWall(gx: number, gy: number): boolean {
    if (gx < 0 || gx >= GRID_COLS || gy < 0 || gy >= GRID_ROWS) return true;
    return this.walls[gy]?.[gx] ?? true;
  }

  private getBlockAt(gx: number, gy: number): IceBlockEntity | undefined {
    return this.blocks.find(
      (b) => b.state !== 'DESTROYED' && b.state !== 'BREAKING' && b.gridX === gx && b.gridY === gy,
    );
  }

  private isTileBlockedForMove(gx: number, gy: number): boolean {
    if (this.isWall(gx, gy)) return true;
    return Boolean(this.getBlockAt(gx, gy));
  }

  private step(dt: number): void {
    this.elapsed += dt;

    // Gentle snow animation across menus and gameplay
    if (!this.settings.reducedMotion) {
      for (const s of this.snow) {
        s.y += s.speed * dt;
        s.x += s.drift * dt;
        if (s.y > LOGICAL_HEIGHT + 4) {
          s.y = -4;
          s.x = Math.random() * LOGICAL_WIDTH;
        }
        if (s.x < -4) s.x = LOGICAL_WIDTH + 4;
        if (s.x > LOGICAL_WIDTH + 4) s.x = -4;
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    this.updateParticles(dt);
    this.updatePopups(dt);

    if (this.state === 'READY') {
      this.readyTimer -= dt;
      if (this.readyTimer <= 0) {
        this.state = 'PLAYING';
        this.emitHud(true);
      }
    } else if (this.state === 'PLAYING') {
      this.stepPlaying(dt);
    } else if (this.state === 'PLAYER_DYING') {
      this.dyingTimer -= dt;
      if (this.dyingTimer <= 0) {
        if (this.player.lives > 0) {
          this.respawnPlayerSafely();
          this.readyTimer = 1.1;
          this.state = 'READY';
          this.emitHud(true);
        } else {
          this.finishGameOver();
        }
      }
    } else if (this.state === 'LEVEL_COMPLETE') {
      this.levelCompleteTimer -= dt;
      if (this.levelCompleteTimer <= 0) {
        this.startNextLevel();
      }
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }
  }

  private stepPlaying(dt: number): void {
    if (this.actionCooldown > 0) this.actionCooldown -= dt;
    if (this.player.pushAnimTimer > 0) this.player.pushAnimTimer -= dt;
    if (this.player.invulnerableTimer > 0) this.player.invulnerableTimer = Math.max(0, this.player.invulnerableTimer - dt);
    if (this.player.speedBoostTimer > 0) this.player.speedBoostTimer = Math.max(0, this.player.speedBoostTimer - dt);
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.doublePointsTimer > 0) this.doublePointsTimer = Math.max(0, this.doublePointsTimer - dt);

    // Timer countdown
    this.remainingTime = Math.max(0, this.remainingTime - dt);
    if (this.remainingTime <= 0) {
      this.completeLevel('timer');
      return;
    }

    this.updatePlayer(dt);
    this.updateBlocks(dt);
    this.updateEnemies(dt);
    this.updatePowerUps(dt);
    this.checkPlayerEnemyCollisions();

    // Check if all living enemies defeated
    const aliveCount = this.enemies.filter((e) => e.state !== 'DEFEATED').length;
    if (aliveCount === 0) {
      this.completeLevel('cleared');
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const speed = PLAYER_SPEED * (p.speedBoostTimer > 0 ? 1.45 : 1);

    if (!p.moving) {
      const dir = this.getDesiredDirection();
      if (dir) {
        p.direction = dir;
        const { dx, dy } = DIR_DELTAS[dir];
        const nx = p.gridX + dx;
        const ny = p.gridY + dy;
        if (!this.isTileBlockedForMove(nx, ny)) {
          p.targetX = nx;
          p.targetY = ny;
          p.moving = true;
        }
      }
    }

    if (p.moving) {
      const tx = tileCenterX(p.targetX);
      const ty = tileCenterY(p.targetY);
      const ddx = tx - p.pixelX;
      const ddy = ty - p.pixelY;
      const dist = Math.hypot(ddx, ddy);
      const stepDist = speed * dt;
      p.walkPhase += dt * 14;
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.22;
        this.audio.playFootstep();
      }

      if (dist <= stepDist) {
        p.pixelX = tx;
        p.pixelY = ty;
        p.gridX = p.targetX;
        p.gridY = p.targetY;
        p.moving = false;
        // Chain immediately to next held direction for responsive feel
        const nextDir = this.getDesiredDirection();
        if (nextDir) {
          p.direction = nextDir;
          const { dx, dy } = DIR_DELTAS[nextDir];
          const nx = p.gridX + dx;
          const ny = p.gridY + dy;
          if (!this.isTileBlockedForMove(nx, ny)) {
            p.targetX = nx;
            p.targetY = ny;
            p.moving = true;
          }
        }
      } else {
        p.pixelX += (ddx / dist) * stepDist;
        p.pixelY += (ddy / dist) * stepDist;
      }
    }
  }

  private tryPushOrBreak(): void {
    if (this.actionCooldown > 0) return;
    const p = this.player;
    const { dx, dy } = DIR_DELTAS[p.direction];
    const bx = p.gridX + dx;
    const by = p.gridY + dy;
    const block = this.getBlockAt(bx, by);
    if (!block || block.state !== 'IDLE') return;

    if (block.kind === 'SOLID') {
      this.audio.playImpact();
      this.actionCooldown = 0.14;
      p.pushAnimTimer = 0.16;
      return;
    }

    const behindX = bx + dx;
    const behindY = by + dy;
    const blockedBehind = this.isTileBlockedForMove(behindX, behindY);

    p.pushAnimTimer = 0.18;
    this.actionCooldown = 0.14;

    if (!blockedBehind) {
      // Slide block across the ice maze!
      block.state = 'SLIDING';
      block.dir = p.direction;
      block.killsThisSlide = 0;
      this.audio.playIceSlide();
      this.spawnBurst(block.pixelX, block.pixelY, '#BAE6FD', 6, 90);
    } else if (block.destructible) {
      // Shatter destructible ice block
      this.breakBlock(block, true);
    } else {
      // Diamond block blocked behind cannot shatter
      this.audio.playImpact();
      this.spawnPopup(block.pixelX, block.pixelY - 18, 'SOLID', '#FDE68A');
    }
  }

  private breakBlock(block: IceBlockEntity, awardScore: boolean): void {
    block.state = 'BREAKING';
    block.breakTimer = 0.18;
    this.audio.playIceBreak();
    this.spawnBurst(block.pixelX, block.pixelY, '#7DD3FC', 14, 150);

    if (awardScore) {
      const pts = SCORE_BREAK_BLOCK * (this.doublePointsTimer > 0 ? 2 : 1);
      this.addScore(pts);
      this.blocksDestroyed++;
      this.spawnPopup(block.pixelX, block.pixelY - 12, `+${pts}`, '#BAE6FD');
      this.maybeSpawnPowerUp(block.gridX, block.gridY);
    }
  }

  private updateBlocks(dt: number): void {
    let diamondStopped = false;

    for (const block of this.blocks) {
      if (block.flashTimer > 0) block.flashTimer = Math.max(0, block.flashTimer - dt);

      if (block.state === 'BREAKING') {
        block.breakTimer -= dt;
        if (block.breakTimer <= 0) {
          block.state = 'DESTROYED';
        }
        continue;
      }

      if (block.state !== 'SLIDING' || !block.dir) continue;

      const { dx, dy } = DIR_DELTAS[block.dir];
      const nextX = block.pixelX + dx * BLOCK_SLIDE_SPEED * dt;
      const nextY = block.pixelY + dy * BLOCK_SLIDE_SPEED * dt;

      const aheadTileX = Math.round((nextX - BOARD_OFFSET_X - TILE_SIZE / 2) / TILE_SIZE + dx * 0.45);
      const aheadTileY = Math.round((nextY - BOARD_OFFSET_Y - TILE_SIZE / 2) / TILE_SIZE + dy * 0.45);

      const hitsOtherBlock = this.blocks.some(
        (other) =>
          other.id !== block.id &&
          other.state !== 'DESTROYED' &&
          other.state !== 'BREAKING' &&
          other.gridX === aheadTileX &&
          other.gridY === aheadTileY,
      );

      if (this.isWall(aheadTileX, aheadTileY) || hitsOtherBlock) {
        // Stop cleanly at current valid grid cell
        block.pixelX = tileCenterX(block.gridX);
        block.pixelY = tileCenterY(block.gridY);
        block.state = 'IDLE';
        block.dir = null;
        block.killsThisSlide = 0;
        this.audio.playImpact();
        this.triggerShake(0.08, 3);
        this.spawnBurst(block.pixelX + dx * 18, block.pixelY + dy * 18, '#E0F2FE', 6, 80);
        if (block.kind === 'DIAMOND') {
          diamondStopped = true;
        }
      } else {
        block.pixelX = nextX;
        block.pixelY = nextY;
        block.gridX = Math.max(1, Math.min(GRID_COLS - 2, Math.round((block.pixelX - BOARD_OFFSET_X - TILE_SIZE / 2) / TILE_SIZE)));
        block.gridY = Math.max(1, Math.min(GRID_ROWS - 2, Math.round((block.pixelY - BOARD_OFFSET_Y - TILE_SIZE / 2) / TILE_SIZE)));

        // Flatten every enemy caught in the sliding block's path
        for (const enemy of this.enemies) {
          if (enemy.state === 'DEFEATED') continue;
          const dist = Math.hypot(enemy.pixelX - block.pixelX, enemy.pixelY - block.pixelY);
          if (dist < TILE_SIZE * 0.78) {
            this.defeatEnemy(enemy, block);
          }
        }
      }
    }

    // Prune destroyed blocks
    this.blocks = this.blocks.filter((b) => b.state !== 'DESTROYED');

    if (diamondStopped) {
      this.checkDiamondAlignments();
    }
  }

  private checkDiamondAlignments(): void {
    const align = findDiamondAlignment(this.blocks);
    // Prune keys no longer formed so breaking and reforming can re-score
    for (const key of Array.from(this.rewardedAlignments)) {
      if (!align || align.key !== key) {
        this.rewardedAlignments.delete(key);
      }
    }
    if (!align || this.rewardedAlignments.has(align.key)) return;

    this.rewardedAlignments.add(align.key);
    this.diamondBonuses++;
    const bonus = SCORE_DIAMOND_ALIGN * (this.doublePointsTimer > 0 ? 2 : 1);
    this.addScore(bonus);
    this.audio.playDiamondBonus();
    this.triggerShake(0.22, 5);
    this.showToast(`Diamond Alignment! +${bonus.toLocaleString()}`, 2.8);

    for (const coord of align.coords) {
      const b = this.blocks.find(
        (bl) => bl.kind === 'DIAMOND' && bl.gridX === coord.x && bl.gridY === coord.y,
      );
      if (b) {
        b.flashTimer = 1.4;
        this.spawnBurst(b.pixelX, b.pixelY, '#FDE047', 16, 170);
      }
    }
    const mid = align.coords[1];
    this.spawnPopup(tileCenterX(mid.x), tileCenterY(mid.y) - 24, `+${bonus.toLocaleString()}!`, '#FDE047');
  }

  private defeatEnemy(enemy: EnemyEntity, sourceBlock: IceBlockEntity): void {
    enemy.state = 'DEFEATED';
    this.enemiesDefeated++;
    sourceBlock.killsThisSlide++;
    const mult = getComboMultiplier(sourceBlock.killsThisSlide);
    const pts = SCORE_DEFEAT_ENEMY * mult * (this.doublePointsTimer > 0 ? 2 : 1);
    this.addScore(pts);
    this.audio.playEnemyDefeated();
    this.triggerShake(0.1, 3.5);

    const color = ENEMY_COLORS[enemy.type].primary;
    this.spawnBurst(enemy.pixelX, enemy.pixelY, color, 18, 175);
    const label = mult > 1 ? `+${pts} (${mult}×)` : `+${pts}`;
    this.spawnPopup(enemy.pixelX, enemy.pixelY - 14, label, mult > 1 ? '#FDE047' : '#FFFFFF');
    if (mult >= 2) {
      this.showToast(`${mult}× Slide Combo!`, 1.4);
    }

    this.maybeSpawnPowerUp(enemy.gridX, enemy.gridY);
  }

  private maybeSpawnPowerUp(gx: number, gy: number): void {
    if (this.mode === 'CLASSIC') return;
    if (this.powerUps.length >= 3) return;
    if (this.powerUps.some((p) => p.gridX === gx && p.gridY === gy)) return;

    const chance = DIFFICULTY_CONFIGS[this.difficulty].powerUpChance;
    if (Math.random() > chance) return;

    const type = ALL_POWERUPS[Math.floor(Math.random() * ALL_POWERUPS.length)];
    this.powerUps.push({
      id: this.nextPowerUpId++,
      type,
      gridX: gx,
      gridY: gy,
      life: 16,
      pulse: 0,
    });
  }

  private buildSlidingDangerSet(): Set<string> {
    const danger = new Set<string>();
    for (const b of this.blocks) {
      if (b.state !== 'SLIDING' || !b.dir) continue;
      const { dx, dy } = DIR_DELTAS[b.dir];
      for (let i = 0; i <= 5; i++) {
        const tx = b.gridX + dx * i;
        const ty = b.gridY + dy * i;
        if (this.isWall(tx, ty)) break;
        danger.add(`${tx},${ty}`);
      }
    }
    return danger;
  }

  private updateEnemies(dt: number): void {
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    const dangerSet = this.buildSlidingDangerSet();
    const aliveCount = this.enemies.filter((e) => e.state !== 'DEFEATED').length;

    for (const enemy of this.enemies) {
      if (enemy.state === 'DEFEATED') continue;

      if (enemy.state === 'SPAWNING') {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer <= 0) {
          enemy.state = 'CHASING';
        }
        continue;
      }

      if (this.freezeTimer > 0) continue;

      if (enemy.stunTimer > 0) {
        enemy.stunTimer -= dt;
        continue;
      }

      // Spawner ability (Arcade mode, obeys maxEnemies)
      if (enemy.type === 'SPAWNER' && this.mode === 'ARCADE') {
        enemy.spawnerTimer -= dt;
        if (enemy.spawnerTimer <= 0) {
          enemy.spawnerTimer = 12 + Math.random() * 5;
          if (aliveCount < cfg.maxEnemies) {
            this.spawnEnemy(enemy.gridX, enemy.gridY, Math.random() < 0.4 ? 'FAST' : 'STANDARD', 0.9);
            this.spawnBurst(enemy.pixelX, enemy.pixelY, '#F472B6', 10, 100);
          }
        }
      }

      // Block Breaker ability
      if (enemy.type === 'BLOCK_BREAKER' && !enemy.moving) {
        enemy.breakCooldown -= dt;
        if (enemy.breakCooldown <= 0) {
          const { dx, dy } = DIR_DELTAS[enemy.direction];
          const adj = this.getBlockAt(enemy.gridX + dx, enemy.gridY + dy);
          if (adj && adj.kind === 'ICE' && adj.state === 'IDLE') {
            this.breakBlock(adj, false);
            enemy.breakCooldown = 4.2;
          }
        }
      }

      const speedMult =
        enemy.type === 'FAST'
          ? 1.32
          : enemy.type === 'SMART'
            ? 1.06
            : enemy.type === 'BLOCK_BREAKER'
              ? 0.9
              : 1.0;
      const levelSpeedBonus = 1 + Math.min(0.45, (this.levelNumber - 1) * 0.04);
      const speed = ENEMY_BASE_SPEED * cfg.enemySpeedMultiplier * speedMult * levelSpeedBonus;

      enemy.aiTimer -= dt;
      if (!enemy.moving) {
        const chosenDir = this.chooseEnemyDirection(enemy, dangerSet);
        if (chosenDir) {
          enemy.direction = chosenDir;
          const { dx, dy } = DIR_DELTAS[chosenDir];
          const nx = enemy.gridX + dx;
          const ny = enemy.gridY + dy;
          if (!this.isTileBlockedForMove(nx, ny)) {
            enemy.targetX = nx;
            enemy.targetY = ny;
            enemy.moving = true;
          }
        }
      }

      if (enemy.moving) {
        const tx = tileCenterX(enemy.targetX);
        const ty = tileCenterY(enemy.targetY);
        const ddx = tx - enemy.pixelX;
        const ddy = ty - enemy.pixelY;
        const dist = Math.hypot(ddx, ddy);
        const stepDist = speed * dt;
        enemy.walkPhase += dt * 10;

        if (dist <= stepDist) {
          enemy.pixelX = tx;
          enemy.pixelY = ty;
          enemy.gridX = enemy.targetX;
          enemy.gridY = enemy.targetY;
          enemy.moving = false;
        } else {
          enemy.pixelX += (ddx / dist) * stepDist;
          enemy.pixelY += (ddy / dist) * stepDist;
        }
      }
    }

    this.enemies = this.enemies.filter((e) => e.state !== 'DEFEATED');
  }

  private chooseEnemyDirection(enemy: EnemyEntity, dangerSet: Set<string>): Direction | null {
    const valid = ALL_DIRS.filter((d) => {
      const { dx, dy } = DIR_DELTAS[d];
      return !this.isTileBlockedForMove(enemy.gridX + dx, enemy.gridY + dy);
    });
    if (valid.length === 0) return null;

    // Smart enemies use A* pathfinding avoiding sliding blocks
    if (enemy.type === 'SMART' && enemy.aiTimer <= 0) {
      enemy.aiTimer = ENEMY_AI_INTERVAL;
      const aStarDir = findNextDirectionAStar(
        enemy.gridX,
        enemy.gridY,
        this.player.gridX,
        this.player.gridY,
        (x, y) => this.isTileBlockedForMove(x, y),
        dangerSet,
      );
      if (aStarDir && valid.includes(aStarDir)) return aStarDir;
    }

    if (enemy.aiTimer > 0 && valid.includes(enemy.direction)) {
      return enemy.direction;
    }
    enemy.aiTimer = ENEMY_AI_INTERVAL;

    // Prefer non-danger tiles when possible
    const safe = valid.filter((d) => {
      const { dx, dy } = DIR_DELTAS[d];
      return !dangerSet.has(`${enemy.gridX + dx},${enemy.gridY + dy}`);
    });
    const pool = safe.length > 0 ? safe : valid;

    // Avoid immediate backtracking unless cornered
    const nonReverse = pool.filter((d) => d !== oppositeDir(enemy.direction));
    const candidates = nonReverse.length > 0 ? nonReverse : pool;

    // Greedy chase towards player with mild randomness
    if (Math.random() < 0.72) {
      candidates.sort((a, b) => {
        const da = DIR_DELTAS[a];
        const db = DIR_DELTAS[b];
        const distA =
          Math.abs(enemy.gridX + da.dx - this.player.gridX) +
          Math.abs(enemy.gridY + da.dy - this.player.gridY);
        const distB =
          Math.abs(enemy.gridX + db.dx - this.player.gridX) +
          Math.abs(enemy.gridY + db.dy - this.player.gridY);
        return distA - distB;
      });
      return candidates[0];
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private updatePowerUps(dt: number): void {
    for (const pu of this.powerUps) {
      pu.life -= dt;
      pu.pulse += dt * 5;
      const px = tileCenterX(pu.gridX);
      const py = tileCenterY(pu.gridY);
      if (Math.hypot(this.player.pixelX - px, this.player.pixelY - py) < TILE_SIZE * 0.65) {
        this.applyPowerUp(pu);
        pu.life = 0;
      }
    }
    this.powerUps = this.powerUps.filter((pu) => pu.life > 0);
  }

  private applyPowerUp(pu: PowerUpEntity): void {
    this.audio.playPowerUp();
    const meta = POWERUP_META[pu.type];
    this.spawnBurst(tileCenterX(pu.gridX), tileCenterY(pu.gridY), meta.color, 14, 140);
    this.spawnPopup(tileCenterX(pu.gridX), tileCenterY(pu.gridY) - 14, meta.label, meta.color);
    this.showToast(`${meta.label}!`, 2.0);

    switch (pu.type) {
      case 'FREEZE':
        this.freezeTimer = meta.duration;
        break;
      case 'SPEED_BOOST':
        this.player.speedBoostTimer = meta.duration;
        break;
      case 'SHIELD':
        this.player.shieldActive = true;
        break;
      case 'EXTRA_LIFE':
        if (this.player.lives < MAX_LIVES) {
          this.player.lives++;
        } else {
          this.addScore(500);
        }
        break;
      case 'DOUBLE_POINTS':
        this.doublePointsTimer = meta.duration;
        break;
      case 'ICE_BLAST': {
        let destroyed = 0;
        for (const b of this.blocks) {
          if (b.kind !== 'ICE' || b.state !== 'IDLE') continue;
          const dist = Math.abs(b.gridX - this.player.gridX) + Math.abs(b.gridY - this.player.gridY);
          if (dist <= 2) {
            this.breakBlock(b, true);
            destroyed++;
          }
        }
        if (destroyed > 0) this.triggerShake(0.18, 4);
        break;
      }
    }
  }

  private checkPlayerEnemyCollisions(): void {
    if (this.player.invulnerableTimer > 0) return;

    for (const enemy of this.enemies) {
      if (enemy.state === 'SPAWNING' || enemy.state === 'DEFEATED') continue;
      if (Math.hypot(enemy.pixelX - this.player.pixelX, enemy.pixelY - this.player.pixelY) < PLAYER_SIZE * 0.72) {
        if (this.player.shieldActive) {
          this.player.shieldActive = false;
          this.player.invulnerableTimer = INVULNERABILITY_DURATION;
          enemy.stunTimer = 2.0;
          this.audio.playImpact();
          this.spawnBurst(this.player.pixelX, this.player.pixelY, '#2DD4BF', 16, 150);
          this.showToast('Shield absorbed hit!', 1.8);
          this.emitHud(true);
          return;
        }

        // Player loses a life
        this.player.lives = Math.max(0, this.player.lives - 1);
        this.audio.playPlayerHit();
        this.triggerShake(0.32, 7);
        this.spawnBurst(this.player.pixelX, this.player.pixelY, '#FB7185', 22, 190);
        this.dyingTimer = 1.1;
        this.state = 'PLAYER_DYING';
        this.clearInputs();
        this.emitHud(true);
        return;
      }
    }
  }

  private respawnPlayerSafely(): void {
    this.player.gridX = this.playerSpawn.x;
    this.player.gridY = this.playerSpawn.y;
    this.player.targetX = this.playerSpawn.x;
    this.player.targetY = this.playerSpawn.y;
    this.player.pixelX = tileCenterX(this.playerSpawn.x);
    this.player.pixelY = tileCenterY(this.playerSpawn.y);
    this.player.moving = false;
    this.player.invulnerableTimer = INVULNERABILITY_DURATION;

    // Nudge enemies away from player spawn so respawn is always fair
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (Math.abs(e.gridX - this.playerSpawn.x) + Math.abs(e.gridY - this.playerSpawn.y) < 3) {
        const sp = this.enemySpawns[i % Math.max(1, this.enemySpawns.length)] ?? this.findFarEmptyTile();
        if (sp) {
          e.gridX = sp.x;
          e.gridY = sp.y;
          e.targetX = sp.x;
          e.targetY = sp.y;
          e.pixelX = tileCenterX(sp.x);
          e.pixelY = tileCenterY(sp.y);
          e.moving = false;
          e.state = 'SPAWNING';
          e.spawnTimer = 0.8;
        }
      }
    }
  }

  private completeLevel(reason: 'cleared' | 'timer'): void {
    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    const levelBonus = SCORE_LEVEL_COMPLETE;
    const timeBonus = Math.round(this.remainingTime * SCORE_TIME_PER_SEC * diff.timeBonusFactor);
    this.addScore(levelBonus + timeBonus);
    this.levelBonus = {
      level: this.levelNumber,
      levelBonus,
      timeBonus,
      reason,
    };
    this.levelCompleteTimer = 2.4;
    this.state = 'LEVEL_COMPLETE';
    this.clearInputs();
    this.audio.playLevelComplete();
    this.showToast(
      reason === 'cleared' ? `Level ${this.levelNumber} Cleared!` : `Time Up — Level Complete!`,
      2.2,
    );
    this.emitHud(true);
  }

  private startNextLevel(): void {
    this.levelNumber++;
    this.levelBonus = null;
    this.freezeTimer = 0;
    this.doublePointsTimer = 0;
    this.loadLevel(this.levelNumber, false);
    this.saveCurrentRun();
    this.readyTimer = 1.5;
    this.state = 'READY';
    this.audio.setMusicPlaying(true);
    this.showToast(`Level ${this.levelNumber}: ${this.currentLevelDef.name}`, 2.0);
    this.emitHud(true);
  }

  private addScore(points: number): void {
    this.score += Math.max(0, Math.floor(points));
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    while (this.score >= this.nextExtraLifeAt) {
      this.nextExtraLifeAt = getNextExtraLifeScore(this.nextExtraLifeAt);
      if (this.player.lives < MAX_LIVES) {
        this.player.lives++;
        this.showToast('Extra Life Earned!', 2.2);
        this.audio.playPowerUp();
      }
    }
  }

  private finishGameOver(): void {
    clearPetchSavedRun();
    const isNew = this.score > 0 && this.score >= this.highScore;
    this.summary = {
      score: this.score,
      highScore: this.highScore,
      isNewHighScore: isNew,
      levelReached: this.levelNumber,
      enemiesDefeated: this.enemiesDefeated,
      blocksDestroyed: this.blocksDestroyed,
      diamondBonuses: this.diamondBonuses,
      mode: this.mode,
      difficulty: this.difficulty,
    };
    this.state = 'GAME_OVER';
    this.audio.setMusicPlaying(false);
    this.audio.playGameOver();
    this.callbacks.onGameOver(this.summary);
    this.emitHud(true);
  }

  private showToast(msg: string, duration = 2.0): void {
    this.toast = msg;
    this.toastTimer = duration;
  }

  private triggerShake(duration: number, mag: number): void {
    if (this.settings.reducedMotion) return;
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, mag);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    if (this.settings.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 2.5 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string): void {
    this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  private updatePopups(dt: number): void {
    for (const p of this.popups) {
      p.y -= 28 * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
  }

  private emitHud(force: boolean): void {
    if (!force && !this.callbacks.onHudUpdate) return;
    const activePowerUps: ActivePowerUpHud[] = [];
    if (this.freezeTimer > 0) {
      activePowerUps.push({
        type: 'FREEZE',
        label: 'Freeze',
        color: POWERUP_META.FREEZE.color,
        remaining: Math.ceil(this.freezeTimer),
      });
    }
    if (this.player.speedBoostTimer > 0) {
      activePowerUps.push({
        type: 'SPEED_BOOST',
        label: 'Speed',
        color: POWERUP_META.SPEED_BOOST.color,
        remaining: Math.ceil(this.player.speedBoostTimer),
      });
    }
    if (this.doublePointsTimer > 0) {
      activePowerUps.push({
        type: 'DOUBLE_POINTS',
        label: '2× Pts',
        color: POWERUP_META.DOUBLE_POINTS.color,
        remaining: Math.ceil(this.doublePointsTimer),
      });
    }

    this.callbacks.onHudUpdate({
      state: this.state,
      mode: this.mode,
      difficulty: this.difficulty,
      score: this.score,
      highScore: this.highScore,
      level: this.levelNumber,
      levelName: this.currentLevelDef.name,
      lives: this.player.lives,
      remainingTime: Math.ceil(this.remainingTime),
      enemiesRemaining: this.enemies.filter((e) => e.state !== 'DEFEATED').length,
      shieldActive: this.player.shieldActive,
      activePowerUps,
      muted: this.settings.muted,
      toast: this.toast,
      readyCountdown: Math.max(0, Math.ceil(this.readyTimer)),
      levelBonus: this.levelBonus,
      summary: this.summary,
      hasSavedRun: Boolean(loadPetchSavedRun()),
    });
  }

  // ==================== RENDERING ====================
  private render(): void {
    const ctx = this.ctx;
    const hc = this.settings.highContrast;

    ctx.save();
    if (this.shakeTimer > 0) {
      const ox = (Math.random() - 0.5) * this.shakeMagnitude * 2;
      const oy = (Math.random() - 0.5) * this.shakeMagnitude * 2;
      ctx.translate(ox, oy);
    }

    // Cavern backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    if (hc) {
      bg.addColorStop(0, '#020617');
      bg.addColorStop(1, '#0F172A');
    } else {
      bg.addColorStop(0, '#071B2C');
      bg.addColorStop(0.5, '#0B253C');
      bg.addColorStop(1, '#061523');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle drifting snow
    if (!this.settings.reducedMotion) {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.25)';
      for (const s of this.snow) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Top arcade HUD bar inside canvas
    this.renderCanvasHeader(ctx, hc);

    // Board floor frame
    ctx.fillStyle = hc ? '#090D16' : '#0A2033';
    ctx.fillRect(BOARD_OFFSET_X - 6, BOARD_OFFSET_Y - 6, BOARD_WIDTH + 12, BOARD_HEIGHT + 12);
    ctx.strokeStyle = hc ? '#38BDF8' : 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_OFFSET_X - 6, BOARD_OFFSET_Y - 6, BOARD_WIDTH + 12, BOARD_HEIGHT + 12);

    // Subtle tile grid floor
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const x = BOARD_OFFSET_X + c * TILE_SIZE;
        const y = BOARD_OFFSET_Y + r * TILE_SIZE;
        if (this.walls[r]?.[c]) {
          this.drawWallTile(ctx, x, y, hc);
        } else {
          ctx.fillStyle = (r + c) % 2 === 0 ? (hc ? '#0F172A' : '#0E2B44') : (hc ? '#111827' : '#0C253B');
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Power-ups
    for (const pu of this.powerUps) {
      this.drawPowerUp(ctx, pu);
    }

    // Blocks
    for (const block of this.blocks) {
      this.drawBlock(ctx, block, hc);
    }

    // Enemies
    for (const enemy of this.enemies) {
      this.drawEnemy(ctx, enemy, hc);
    }

    // Player penguin
    if (this.state !== 'PLAYER_DYING' || Math.floor(this.elapsed * 18) % 2 === 0) {
      this.drawPlayer(ctx, hc);
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Score popups
    ctx.font = 'bold 15px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const p of this.popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = '#020617';
      ctx.fillText(p.text, p.x + 1, p.y + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // Freeze screen rim tint
    if (this.freezeTimer > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 8;
      ctx.strokeRect(BOARD_OFFSET_X, BOARD_OFFSET_Y, BOARD_WIDTH, BOARD_HEIGHT);
    }

    ctx.restore();
  }

  private renderCanvasHeader(ctx: CanvasRenderingContext2D, hc: boolean): void {
    ctx.fillStyle = hc ? '#020617' : 'rgba(4, 15, 26, 0.72)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 106);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 106);
    ctx.lineTo(LOGICAL_WIDTH, 106);
    ctx.stroke();

    const drawStat = (label: string, value: string, x: number, align: CanvasTextAlign, accent?: string) => {
      ctx.textAlign = align;
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(label, x, 38);
      ctx.fillStyle = accent ?? '#F8FAFC';
      ctx.font = '700 26px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(value, x, 72);
    };

    drawStat('SCORE', this.score.toLocaleString(), 44, 'left', '#FDE047');
    drawStat('HIGH SCORE', this.highScore.toLocaleString(), 255, 'left', '#7DD3FC');
    drawStat('LEVEL', `${this.levelNumber}`, 480, 'center', '#FFFFFF');
    drawStat(
      'TIME',
      `${Math.ceil(this.remainingTime)}s`,
      685,
      'right',
      this.remainingTime <= 15 ? '#FB7185' : '#A7F3D0',
    );
    drawStat('LIVES', '♥'.repeat(Math.max(0, this.player.lives)) || '0', 916, 'right', '#FB7185');

    // Bottom thin caption inside canvas footer strip
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '500 13px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${this.currentLevelDef.name}  ·  ${this.mode}  ·  ${DIFFICULTY_CONFIGS[this.difficulty].label}  ·  Arrow/WASD to Move · Space to Push/Break`,
      LOGICAL_WIDTH / 2,
      692,
    );
  }

  private drawWallTile(ctx: CanvasRenderingContext2D, x: number, y: number, hc: boolean): void {
    const grad = ctx.createLinearGradient(x, y, x, y + TILE_SIZE);
    if (hc) {
      grad.addColorStop(0, '#475569');
      grad.addColorStop(1, '#1E293B');
    } else {
      grad.addColorStop(0, '#1E4E79');
      grad.addColorStop(1, '#123452');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = hc ? '#CBD5E1' : '#38BDF8';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 1.5, y + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
    // Subtle bevel glint
    ctx.fillStyle = 'rgba(224, 242, 254, 0.16)';
    ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, 5);
  }

  private drawBlock(ctx: CanvasRenderingContext2D, b: IceBlockEntity, hc: boolean): void {
    const x = b.pixelX - TILE_SIZE / 2;
    const y = b.pixelY - TILE_SIZE / 2;
    const pad = b.state === 'BREAKING' ? 6 : 2;
    const s = TILE_SIZE - pad * 2;

    if (b.state === 'BREAKING') {
      ctx.globalAlpha = Math.max(0.15, b.breakTimer / 0.18);
    }

    if (b.kind === 'ICE') {
      const grad = ctx.createLinearGradient(x + pad, y + pad, x + pad + s, y + pad + s);
      if (hc) {
        grad.addColorStop(0, '#E0F2FE');
        grad.addColorStop(1, '#38BDF8');
      } else {
        grad.addColorStop(0, '#BAE6FD');
        grad.addColorStop(0.5, '#38BDF8');
        grad.addColorStop(1, '#0284C7');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + pad, y + pad, s, s);
      // Inner ice facets
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath();
      ctx.moveTo(x + pad + 4, y + pad + 4);
      ctx.lineTo(x + pad + s - 6, y + pad + 4);
      ctx.lineTo(x + pad + 4, y + pad + s - 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = b.state === 'SLIDING' ? '#FFFFFF' : '#E0F2FE';
      ctx.lineWidth = b.state === 'SLIDING' ? 2.5 : 1.5;
      ctx.strokeRect(x + pad, y + pad, s, s);
    } else if (b.kind === 'DIAMOND') {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 5 + b.id);
      const grad = ctx.createLinearGradient(x + pad, y + pad, x + pad + s, y + pad + s);
      grad.addColorStop(0, b.flashTimer > 0 ? '#FFFFFF' : '#FEF08A');
      grad.addColorStop(0.55, '#F59E0B');
      grad.addColorStop(1, '#B45309');
      ctx.fillStyle = grad;
      ctx.fillRect(x + pad, y + pad, s, s);
      // Diamond gem emblem
      ctx.fillStyle = b.flashTimer > 0 ? '#FFFFFF' : '#FFFBEB';
      ctx.beginPath();
      ctx.moveTo(b.pixelX, b.pixelY - 12);
      ctx.lineTo(b.pixelX + 12, b.pixelY);
      ctx.lineTo(b.pixelX, b.pixelY + 12);
      ctx.lineTo(b.pixelX - 12, b.pixelY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(254, 240, 138, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + pad, y + pad, s, s);
    } else {
      // Indestructible solid steel-stone block
      const grad = ctx.createLinearGradient(x + pad, y + pad, x + pad + s, y + pad + s);
      grad.addColorStop(0, '#64748B');
      grad.addColorStop(1, '#334155');
      ctx.fillStyle = grad;
      ctx.fillRect(x + pad, y + pad, s, s);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + pad + 1, y + pad + 1, s - 2, s - 2);
      // Corner rivets
      ctx.fillStyle = '#CBD5E1';
      for (const [rx, ry] of [
        [x + 9, y + 9],
        [x + TILE_SIZE - 9, y + 9],
        [x + 9, y + TILE_SIZE - 9],
        [x + TILE_SIZE - 9, y + TILE_SIZE - 9],
      ]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, hc: boolean): void {
    const p = this.player;
    const blink = p.invulnerableTimer > 0 && Math.floor(this.elapsed * 14) % 2 === 0;
    ctx.save();
    ctx.translate(p.pixelX, p.pixelY);
    if (blink) ctx.globalAlpha = 0.5;

    // Active shield halo
    if (p.shieldActive) {
      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : 0;
    const pushOffset = p.pushAnimTimer > 0 ? 5 : 0;
    const { dx, dy } = DIR_DELTAS[p.direction];
    ctx.translate(dx * pushOffset, dy * pushOffset + bob);

    // Body (penguin oval)
    ctx.fillStyle = hc ? '#1D4ED8' : '#0F172A';
    ctx.beginPath();
    ctx.ellipse(0, 2, 16, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Belly
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(0, 5, 10, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feet
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(-6, 16, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(6, 16, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Beak pointing toward facing direction
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(dx * 15, dy * 13 - 2);
    ctx.lineTo(dx * 5 - dy * 5, dy * 5 + dx * 4 - 2);
    ctx.lineTo(dx * 5 + dy * 5, dy * 5 - dx * 4 - 2);
    ctx.closePath();
    ctx.fill();

    // Eyes
    const ex = dx * 4;
    const ey = dy * 3 - 5;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 4, ey, 3.6, 0, Math.PI * 2);
    ctx.arc(ex + 4, ey, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(ex - 4 + dx * 1.2, ey + dy * 1.2, 1.8, 0, Math.PI * 2);
    ctx.arc(ex + 4 + dx * 1.2, ey + dy * 1.2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, hc: boolean): void {
    ctx.save();
    ctx.translate(e.pixelX, e.pixelY);
    if (e.state === 'SPAWNING') {
      const s = Math.max(0.35, 1 - e.spawnTimer * 0.6);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.7;
    }

    const color = this.freezeTimer > 0 ? '#38BDF8' : ENEMY_COLORS[e.type].primary;
    const bob = e.moving && this.freezeTimer <= 0 ? Math.sin(e.walkPhase) * 2 : 0;
    ctx.translate(0, bob);

    // Distinct silhouette by enemy type
    ctx.fillStyle = color;
    ctx.beginPath();
    if (e.type === 'SMART') {
      // Pointy diamond-crown hunter
      ctx.moveTo(0, -17);
      ctx.lineTo(15, -2);
      ctx.lineTo(12, 14);
      ctx.lineTo(-12, 14);
      ctx.lineTo(-15, -2);
    } else if (e.type === 'BLOCK_BREAKER') {
      // Blocky armored crusher
      ctx.roundRect(-15, -14, 30, 28, 6);
    } else {
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = hc ? '#FFFFFF' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = hc ? 2.5 : 1.5;
    ctx.stroke();

    // Eyes
    const { dx, dy } = DIR_DELTAS[e.direction];
    ctx.fillStyle = ENEMY_COLORS[e.type].eye;
    ctx.beginPath();
    ctx.arc(-5 + dx * 2, -3 + dy * 2, 3.8, 0, Math.PI * 2);
    ctx.arc(5 + dx * 2, -3 + dy * 2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-5 + dx * 3.2, -3 + dy * 3.2, 1.8, 0, Math.PI * 2);
    ctx.arc(5 + dx * 3.2, -3 + dy * 3.2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Freeze icicle bar
    if (this.freezeTimer > 0) {
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -16, 32, 32);
    }
    ctx.restore();
  }

  private drawPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUpEntity): void {
    const cx = tileCenterX(pu.gridX);
    const cy = tileCenterY(pu.gridY);
    const meta = POWERUP_META[pu.type];
    const r = 13 + Math.sin(pu.pulse) * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.shortLabel, 0, 1);
    ctx.restore();
  }
}
