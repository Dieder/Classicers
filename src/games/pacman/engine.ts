import {
  chooseBestDirection,
  chooseRandomValidDirection,
  computeGhostTarget,
  getGhostComboPoints,
  getModeForSchedule,
  getReleaseDelayForLevel,
  MODE_SCHEDULE,
} from './ai';
import { PacmanAudioManager } from './audio';
import {
  getMazeDefinitionForLevel,
  isPassableForGhost,
  isPassableForPacman,
  isTunnelTile,
  isWallTile,
  parseMaze,
  posToTile,
  tileCenter,
} from './maze';
import {
  CardinalDirection,
  DIR_VECTOR,
  Direction,
  DYING_DURATION_SECONDS,
  EXTRA_LIFE_SCORE,
  FIXED_DT,
  FRUIT_DURATION_SECONDS,
  FruitEntity,
  FruitType,
  getFrightenedDuration,
  getFruitForLevel,
  getSpeedConfig,
  GHOST_META,
  GHOST_ORDER,
  GhostEntity,
  GhostId,
  LEVEL_COMPLETE_DURATION_SECONDS,
  LIFE_LOST_DURATION_SECONDS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_LIVES,
  OPPOSITE_DIR,
  PacmanEntity,
  PacmanGameOverSummary,
  PacmanHudSnapshot,
  PacmanSettings,
  PacmanStateName,
  ParsedMaze,
  READY_DURATION_SECONDS,
  ScorePopup,
  STARTING_LIVES,
  TILE_SIZE,
  TURN_TOLERANCE,
} from './types';

export interface PacmanEngineCallbacks {
  onHudUpdate: (snapshot: PacmanHudSnapshot) => void;
  onGameOver: (summary: PacmanGameOverSummary) => void;
}

export class PacmanEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: PacmanAudioManager;
  private callbacks: PacmanEngineCallbacks;
  private settings: PacmanSettings;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private lastHudPush = 0;
  private elapsedTime = 0;

  private state: PacmanStateName = 'MAIN_MENU';
  private stateBeforePause: PacmanStateName = 'PLAYING';
  private stateTimer = 0;
  private hitStopTimer = 0;
  private deathProgress = 0;
  private shakeTimer = 0;

  private maze: ParsedMaze;
  private level = 1;
  private score = 0;
  private highScore = 0;
  private lives = STARTING_LIVES;
  private extraLifeAwarded = false;

  private pelletsCollectedRun = 0;
  private pelletsCollectedLevel = 0;
  private totalLevelPellets = 0;
  private ghostsEatenRun = 0;
  private fruitsCollectedRun = 0;
  private collectedFruits: FruitType[] = [];
  private fruitSpawnedFirst = false;
  private fruitSpawnedSecond = false;

  private modePhaseIndex = 0;
  private modeTimer = 0;
  private globalGhostMode: 'SCATTER' | 'CHASE' = 'SCATTER';
  private frightenedRemaining = 0;
  private frightenedDuration = 8;
  private ghostsEatenInChain = 0;

  private pacman!: PacmanEntity;
  private ghosts: Record<GhostId, GhostEntity>;
  private fruit: FruitEntity | null = null;
  private popups: ScorePopup[] = [];
  private popupSeq = 1;
  private summary: PacmanGameOverSummary | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    settings: PacmanSettings,
    initialHighScore: number,
    callbacks: PacmanEngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context for Pac-Man.');
    }
    this.ctx = context;
    this.settings = { ...settings };
    this.highScore = Math.max(0, initialHighScore);
    this.callbacks = callbacks;
    this.audio = new PacmanAudioManager(this.settings);

    this.maze = parseMaze(getMazeDefinitionForLevel(1));
    this.ghosts = this.createInitialGhosts();
    this.resetLevelEntities(true);
    this.setupCanvasResolution();
    this.pushHud(true);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.render();
      if (now - this.lastHudPush >= 90) {
        this.pushHud(false);
        this.lastHudPush = now;
      }

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopFrightenedLoop();
  }

  public dispose(): void {
    this.stopLoop();
    this.audio.dispose();
  }

  public setupCanvasResolution(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = LOGICAL_WIDTH * dpr;
    this.canvas.height = LOGICAL_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public updateSettings(settings: PacmanSettings): void {
    this.settings = { ...settings };
    this.audio.updateSettings(this.settings);
  }

  public setHighScore(highScore: number): void {
    this.highScore = Math.max(this.highScore, highScore);
    this.pushHud(true);
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.stopFrightenedLoop();
    this.level = 1;
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.extraLifeAwarded = false;
    this.pelletsCollectedRun = 0;
    this.ghostsEatenRun = 0;
    this.fruitsCollectedRun = 0;
    this.collectedFruits = [];
    this.summary = null;
    this.popups = [];

    this.loadLevel(1, true);
    this.audio.playIntro();
    this.pushHud(true);
  }

  public returnToMenu(): void {
    this.audio.stopFrightenedLoop();
    this.state = 'MAIN_MENU';
    this.frightenedRemaining = 0;
    this.fruit = null;
    this.popups = [];
    this.loadLevel(1, false);
    this.state = 'MAIN_MENU';
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.stateBeforePause = this.state;
      this.state = 'PAUSED';
      this.audio.stopFrightenedLoop();
      this.pushHud(true);
    } else if (this.state === 'PAUSED') {
      this.state = this.stateBeforePause;
      if (this.state === 'PLAYING' && this.frightenedRemaining > 0) {
        this.audio.startFrightenedLoop();
      }
      this.pushHud(true);
    }
  }

  public pauseIfActive(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.stateBeforePause = this.state;
      this.state = 'PAUSED';
      this.audio.stopFrightenedLoop();
      this.pushHud(true);
    }
  }

  public setDirectionInput(dir: CardinalDirection): void {
    this.audio.unlock();
    if (this.state === 'MAIN_MENU') return;
    this.pacman.nextDir = dir;

    // Immediate reversal while actively moving in opposite direction
    if (
      this.state === 'PLAYING' &&
      this.pacman.dir !== 'NONE' &&
      OPPOSITE_DIR[this.pacman.dir] === dir
    ) {
      this.pacman.dir = dir;
    }
  }

  public getState(): PacmanStateName {
    return this.state;
  }

  private loadLevel(level: number, enterReady: boolean): void {
    this.level = level;
    this.maze = parseMaze(getMazeDefinitionForLevel(level));
    this.pelletsCollectedLevel = 0;
    this.totalLevelPellets = this.maze.totalPellets + this.maze.totalPowerPellets;
    this.fruitSpawnedFirst = false;
    this.fruitSpawnedSecond = false;
    this.fruit = null;
    this.frightenedDuration = getFrightenedDuration(level);
    this.resetLevelEntities(true);

    if (enterReady) {
      this.state = 'READY';
      this.stateTimer = level === 1 ? READY_DURATION_SECONDS : 1.5;
    }
  }

  private createInitialGhosts(): Record<GhostId, GhostEntity> {
    const result = {} as Record<GhostId, GhostEntity>;
    for (const id of GHOST_ORDER) {
      result[id] = {
        id,
        x: this.maze.ghostSpawns[id].x,
        y: this.maze.ghostSpawns[id].y,
        dir: id === 'blinky' ? 'LEFT' : id === 'pinky' ? 'DOWN' : 'UP',
        state: id === 'blinky' ? 'SCATTER' : 'IN_HOUSE',
        homeTimer: getReleaseDelayForLevel(id, this.level),
        releasePellets: id === 'pinky' ? 0 : id === 'inky' ? 18 : id === 'clyde' ? 40 : 0,
        frightenedTimer: 0,
        lastDecisionTileKey: '',
        reversePending: false,
        bobPhase: Math.random() * Math.PI * 2,
        targetTile: GHOST_META[id].scatterTile,
      };
    }
    return result;
  }

  private resetLevelEntities(resetSchedule: boolean): void {
    const speeds = getSpeedConfig(this.level);
    this.pacman = {
      x: this.maze.pacmanSpawn.x,
      y: this.maze.pacmanSpawn.y,
      dir: 'LEFT',
      nextDir: 'LEFT',
      mouthAngle: 0.25,
      mouthPhase: 0,
      moving: false,
      speed: speeds.pacmanSpeed,
    };

    if (resetSchedule) {
      this.modePhaseIndex = 0;
      this.modeTimer = 0;
      this.globalGhostMode = getModeForSchedule(0);
    }

    this.frightenedRemaining = 0;
    this.ghostsEatenInChain = 0;
    this.hitStopTimer = 0;
    this.audio.stopFrightenedLoop();

    for (const id of GHOST_ORDER) {
      const spawn = this.maze.ghostSpawns[id];
      const g = this.ghosts[id];
      g.x = spawn.x;
      g.y = spawn.y;
      g.dir = id === 'blinky' ? 'LEFT' : id === 'pinky' ? 'UP' : 'DOWN';
      g.state = id === 'blinky' ? this.globalGhostMode : 'IN_HOUSE';
      g.homeTimer = getReleaseDelayForLevel(id, this.level);
      g.releasePellets = id === 'pinky' ? 0 : id === 'inky' ? 14 : id === 'clyde' ? 32 : 0;
      g.frightenedTimer = 0;
      g.lastDecisionTileKey = '';
      g.reversePending = false;
      g.targetTile = GHOST_META[id].scatterTile;
    }
  }

  private step(dt: number): void {
    this.elapsedTime += dt;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    this.updatePopups(dt);

    if (this.state === 'MAIN_MENU') {
      // Gentle idle animation on title screen
      this.pacman.mouthPhase += dt * 8 * Math.PI * 2;
      this.pacman.mouthAngle = this.computeMouthAngle(this.pacman.mouthPhase);
      for (const id of GHOST_ORDER) {
        this.ghosts[id].bobPhase += dt * 5;
      }
      return;
    }

    if (this.state === 'PAUSED' || this.state === 'GAME_OVER') {
      return;
    }

    if (this.state === 'READY') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'PLAYING';
        this.pushHud(true);
      }
      return;
    }

    if (this.state === 'DYING') {
      this.stateTimer -= dt;
      this.deathProgress = 1 - Math.max(0, this.stateTimer / DYING_DURATION_SECONDS);
      if (this.stateTimer <= 0) {
        if (this.lives <= 0) {
          this.triggerGameOver();
        } else {
          this.state = 'LIFE_LOST';
          this.stateTimer = LIFE_LOST_DURATION_SECONDS;
          this.resetLevelEntities(false);
          this.pushHud(true);
        }
      }
      return;
    }

    if (this.state === 'LIFE_LOST') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'READY';
        this.stateTimer = 1.25;
        this.pushHud(true);
      }
      return;
    }

    if (this.state === 'LEVEL_COMPLETE') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.loadLevel(this.level + 1, true);
        this.pushHud(true);
      }
      return;
    }

    // Active PLAYING state
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    this.updateModeTimers(dt);
    this.updatePacman(dt);
    this.updateFruit(dt);
    this.updateGhosts(dt);
    this.checkGhostCollisions();
  }

  private updateModeTimers(dt: number): void {
    if (this.frightenedRemaining > 0) {
      this.frightenedRemaining = Math.max(0, this.frightenedRemaining - dt);
      if (this.frightenedRemaining <= 0) {
        this.ghostsEatenInChain = 0;
        this.audio.stopFrightenedLoop();
        for (const id of GHOST_ORDER) {
          const g = this.ghosts[id];
          if (g.state === 'FRIGHTENED') {
            g.state = this.globalGhostMode;
          }
          g.frightenedTimer = 0;
        }
      }
      return;
    }

    const phase = MODE_SCHEDULE[this.modePhaseIndex];
    if (!phase || !Number.isFinite(phase.duration)) return;

    this.modeTimer += dt;
    if (this.modeTimer >= phase.duration) {
      this.modeTimer = 0;
      this.modePhaseIndex = Math.min(this.modePhaseIndex + 1, MODE_SCHEDULE.length - 1);
      const nextMode = getModeForSchedule(this.modePhaseIndex);
      if (nextMode !== this.globalGhostMode) {
        this.globalGhostMode = nextMode;
        for (const id of GHOST_ORDER) {
          const g = this.ghosts[id];
          if (g.state === 'CHASE' || g.state === 'SCATTER') {
            g.state = nextMode;
            g.reversePending = true;
          }
        }
      }
    }
  }

  private updatePacman(dt: number): void {
    const p = this.pacman;
    const speeds = getSpeedConfig(this.level);
    p.speed = speeds.pacmanSpeed;

    const currentTile = posToTile(p.x, p.y);
    const center = tileCenter(currentTile.col, currentTile.row);

    // Buffered turning with tolerance snapping to corridor centerline
    if (p.nextDir !== 'NONE' && p.nextDir !== p.dir) {
      const wantVec = DIR_VECTOR[p.nextDir];
      if (p.dir !== 'NONE' && OPPOSITE_DIR[p.dir] === p.nextDir) {
        p.dir = p.nextDir;
      } else {
        const isHorizontalTurn = p.nextDir === 'LEFT' || p.nextDir === 'RIGHT';
        const alignmentOffset = isHorizontalTurn ? Math.abs(p.y - center.y) : Math.abs(p.x - center.x);
        const canEnter = isPassableForPacman(
          this.maze,
          currentTile.col + wantVec.dx,
          currentTile.row + wantVec.dy
        );
        if (canEnter && alignmentOffset <= TURN_TOLERANCE + 2.5) {
          // Snap perpendicular axis cleanly onto centerline
          if (isHorizontalTurn) {
            p.y = center.y;
          } else {
            p.x = center.x;
          }
          p.dir = p.nextDir;
        }
      }
    }

    if (p.dir === 'NONE') {
      p.moving = false;
      return;
    }

    const vec = DIR_VECTOR[p.dir];
    const moveDist = p.speed * dt;
    const nextX = p.x + vec.dx * moveDist;
    const nextY = p.y + vec.dy * moveDist;

    const nextTile = posToTile(nextX, nextY);
    const curCenter = tileCenter(nextTile.col, nextTile.row);

    let blocked = false;
    if (vec.dx > 0) {
      if (nextX > curCenter.x && !isPassableForPacman(this.maze, nextTile.col + 1, nextTile.row)) {
        p.x = curCenter.x;
        blocked = true;
      }
    } else if (vec.dx < 0) {
      if (nextX < curCenter.x && !isPassableForPacman(this.maze, nextTile.col - 1, nextTile.row)) {
        p.x = curCenter.x;
        blocked = true;
      }
    } else if (vec.dy > 0) {
      if (nextY > curCenter.y && !isPassableForPacman(this.maze, nextTile.col, nextTile.row + 1)) {
        p.y = curCenter.y;
        blocked = true;
      }
    } else if (vec.dy < 0) {
      if (nextY < curCenter.y && !isPassableForPacman(this.maze, nextTile.col, nextTile.row - 1)) {
        p.y = curCenter.y;
        blocked = true;
      }
    }

    if (!blocked) {
      p.x = nextX;
      p.y = nextY;
      p.moving = true;
    } else {
      p.moving = false;
    }

    // Tunnel wrap-around seamlessly across horizontal edges
    const wrapped = this.applyTunnelWrap(p.x, p.y);
    p.x = wrapped.x;
    p.y = wrapped.y;

    // Gentle drift alignment to centerline while moving
    const afterTile = posToTile(p.x, p.y);
    const afterCenter = tileCenter(afterTile.col, afterTile.row);
    if (vec.dx !== 0) {
      p.y += (afterCenter.y - p.y) * Math.min(1, dt * 18);
    } else if (vec.dy !== 0) {
      p.x += (afterCenter.x - p.x) * Math.min(1, dt * 18);
    }

    // Animate mouth at ~8 Hz while moving
    if (p.moving) {
      p.mouthPhase += dt * 8 * Math.PI * 2;
      p.mouthAngle = this.computeMouthAngle(p.mouthPhase);
    } else {
      p.mouthAngle = 0.28;
    }

    this.checkPelletCollection();
  }

  private computeMouthAngle(phase: number): number {
    // Oscillates smoothly between ~5 degrees and ~45 degrees
    const minRad = (5 * Math.PI) / 180;
    const maxRad = (45 * Math.PI) / 180;
    const t = (Math.sin(phase) + 1) * 0.5;
    return minRad + (maxRad - minRad) * t;
  }

  private applyTunnelWrap(x: number, y: number): { x: number; y: number; wrapped: boolean } {
    const row = Math.floor(y / TILE_SIZE);
    const hasTunnel = this.maze.tunnels.some((t) => t.row === row);
    if (!hasTunnel) return { x, y, wrapped: false };

    if (x < -TILE_SIZE * 0.35) {
      return { x: LOGICAL_WIDTH + TILE_SIZE * 0.3, y, wrapped: true };
    }
    if (x > LOGICAL_WIDTH + TILE_SIZE * 0.35) {
      return { x: -TILE_SIZE * 0.3, y, wrapped: true };
    }
    return { x, y, wrapped: false };
  }

  private checkPelletCollection(): void {
    const tile = posToTile(this.pacman.x, this.pacman.y);
    if (tile.row < 0 || tile.row >= this.maze.rows || tile.col < 0 || tile.col >= this.maze.cols) {
      return;
    }
    const cell = this.maze.tiles[tile.row][tile.col];
    if (cell !== 'pellet' && cell !== 'power') return;

    this.maze.tiles[tile.row][tile.col] = 'empty';
    this.pelletsCollectedLevel++;
    this.pelletsCollectedRun++;

    if (cell === 'pellet') {
      this.addScore(10);
      this.audio.playPellet();
    } else {
      this.addScore(50);
      this.audio.playPowerPellet();
      this.activateFrightenedMode();
    }

    // Bonus fruit spawn triggers at ~30% and ~70% pellets collected
    const progress = this.totalLevelPellets > 0 ? this.pelletsCollectedLevel / this.totalLevelPellets : 0;
    if (!this.fruitSpawnedFirst && progress >= 0.3) {
      this.fruitSpawnedFirst = true;
      this.spawnFruit();
    } else if (!this.fruitSpawnedSecond && progress >= 0.7) {
      this.fruitSpawnedSecond = true;
      this.spawnFruit();
    }

    // Check level clear
    if (this.pelletsCollectedLevel >= this.totalLevelPellets) {
      this.state = 'LEVEL_COMPLETE';
      this.stateTimer = LEVEL_COMPLETE_DURATION_SECONDS;
      this.fruit = null;
      this.frightenedRemaining = 0;
      this.audio.playLevelComplete();
      this.pushHud(true);
    }
  }

  private activateFrightenedMode(): void {
    // Overlapping power pellets reset frightened timer while preserving the ghost-eating combo chain!
    const wasAlreadyFrightened = this.frightenedRemaining > 0;
    this.frightenedDuration = getFrightenedDuration(this.level);
    this.frightenedRemaining = this.frightenedDuration;
    if (!wasAlreadyFrightened) {
      this.ghostsEatenInChain = 0;
    }

    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      if (g.state === 'CHASE' || g.state === 'SCATTER' || g.state === 'FRIGHTENED') {
        g.state = 'FRIGHTENED';
        g.frightenedTimer = this.frightenedDuration;
        g.reversePending = true;
      }
    }
    this.audio.startFrightenedLoop();
    this.pushHud(true);
  }

  private spawnFruit(): void {
    if (this.fruit?.active) return; // Only one bonus fruit active at a time
    const info = getFruitForLevel(this.level);
    this.fruit = {
      ...info,
      x: this.maze.fruitSpawn.x,
      y: this.maze.fruitSpawn.y,
      timer: FRUIT_DURATION_SECONDS,
      active: true,
    };
  }

  private updateFruit(dt: number): void {
    if (!this.fruit || !this.fruit.active) return;
    this.fruit.timer -= dt;
    if (this.fruit.timer <= 0) {
      this.fruit = null;
      return;
    }

    const dx = this.pacman.x - this.fruit.x;
    const dy = this.pacman.y - this.fruit.y;
    if (dx * dx + dy * dy <= 16 * 16) {
      this.addScore(this.fruit.points);
      this.fruitsCollectedRun++;
      this.collectedFruits.push(this.fruit.type);
      this.spawnPopup(this.fruit.x, this.fruit.y - 8, `+${this.fruit.points}`, '#FDE047');
      this.audio.playFruit();
      this.fruit = null;
      this.pushHud(true);
    }
  }

  private updateGhosts(dt: number): void {
    const speeds = getSpeedConfig(this.level);
    const pelletsRemaining = Math.max(0, this.totalLevelPellets - this.pelletsCollectedLevel);
    const blinkyTile = posToTile(this.ghosts.blinky.x, this.ghosts.blinky.y);
    const exitCenter = tileCenter(this.maze.ghostExitTile.col, this.maze.ghostExitTile.row);

    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      g.bobPhase += dt * 7;

      // In-house bobbing until release delay or pellet threshold passes
      if (g.state === 'IN_HOUSE') {
        g.homeTimer -= dt;
        const spawn = this.maze.ghostSpawns[id];
        g.y = spawn.y + Math.sin(g.bobPhase) * 3.5;
        if (g.homeTimer <= 0 || this.pelletsCollectedLevel >= g.releasePellets) {
          g.state = 'LEAVING_HOUSE';
        }
        continue;
      }

      // Leaving house smoothly through the gate center
      if (g.state === 'LEAVING_HOUSE') {
        const leaveSpeed = speeds.ghostBaseSpeed * 0.72;
        if (Math.abs(g.x - exitCenter.x) > 1.8) {
          g.x += Math.sign(exitCenter.x - g.x) * Math.min(leaveSpeed * dt, Math.abs(exitCenter.x - g.x));
          g.dir = g.x < exitCenter.x ? 'RIGHT' : 'LEFT';
        } else {
          g.x = exitCenter.x;
          const dy = exitCenter.y - g.y;
          g.y += Math.sign(dy) * Math.min(leaveSpeed * dt, Math.abs(dy));
          g.dir = 'UP';
          if (Math.abs(dy) <= 1.5) {
            g.y = exitCenter.y;
            g.state = this.frightenedRemaining > 0 ? 'FRIGHTENED' : this.globalGhostMode;
            g.dir = 'LEFT';
            g.lastDecisionTileKey = '';
          }
        }
        continue;
      }

      // Eyes-only fast return straight into the ghost house
      if (g.state === 'RETURNING_HOME' || g.state === 'EATEN') {
        const target =
          Math.abs(g.x - exitCenter.x) > 6 && g.y < exitCenter.y + 4
            ? exitCenter
            : this.maze.ghostHomeCenter;
        const dx = target.x - g.x;
        const dy = target.y - g.y;
        const dist = Math.hypot(dx, dy);

        // If far from gate, navigate via maze tiles first until near exitTile
        if (
          Math.hypot(exitCenter.x - g.x, exitCenter.y - g.y) > TILE_SIZE * 1.1 &&
          g.y < this.maze.ghostGateRow * TILE_SIZE
        ) {
          this.moveGhostAlongMaze(g, speeds.ghostReturnSpeed, dt, blinkyTile, true);
        } else if (dist > 3) {
          const stepDist = speeds.ghostReturnSpeed * dt;
          g.x += (dx / dist) * Math.min(stepDist, dist);
          g.y += (dy / dist) * Math.min(stepDist, dist);
          g.dir = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? 'RIGHT' : 'LEFT') : dy >= 0 ? 'DOWN' : 'UP';
        } else {
          g.x = this.maze.ghostHomeCenter.x;
          g.y = this.maze.ghostHomeCenter.y;
          g.state = 'LEAVING_HOUSE';
          g.frightenedTimer = 0;
          g.lastDecisionTileKey = '';
        }
        continue;
      }

      // Determine active speed (with Blinky Cruise Elroy & tunnel slowdown)
      const gTile = posToTile(g.x, g.y);
      let speed = speeds.ghostBaseSpeed;
      if (g.state === 'FRIGHTENED') {
        speed = speeds.ghostFrightenedSpeed;
        g.frightenedTimer = this.frightenedRemaining;
      } else if (isTunnelTile(this.maze, gTile.col, gTile.row)) {
        speed = speeds.ghostTunnelSpeed;
      } else if (id === 'blinky') {
        if (pelletsRemaining <= 10) speed *= 1.1;
        else if (pelletsRemaining <= 20) speed *= 1.05;
      }

      this.moveGhostAlongMaze(g, speed, dt, blinkyTile, false);
    }
  }

  private moveGhostAlongMaze(
    g: GhostEntity,
    speed: number,
    dt: number,
    blinkyTile: { col: number; row: number },
    canUseGate: boolean
  ): void {
    if (g.reversePending) {
      g.dir = OPPOSITE_DIR[g.dir];
      g.reversePending = false;
      g.lastDecisionTileKey = '';
    }

    const tile = posToTile(g.x, g.y);
    const center = tileCenter(tile.col, tile.row);
    const distToCenter = Math.hypot(g.x - center.x, g.y - center.y);
    const tileKey = `${tile.col},${tile.row}`;

    // Make turning decisions precisely once per tile center crossing
    if (distToCenter <= Math.max(2.2, speed * dt * 1.1) && g.lastDecisionTileKey !== tileKey) {
      g.lastDecisionTileKey = tileKey;

      const target = computeGhostTarget(g.id, g.state, tile, this.pacman, blinkyTile, this.maze);
      g.targetTile = target;

      const nextDir =
        g.state === 'FRIGHTENED'
          ? chooseRandomValidDirection(this.maze, tile, g.dir, canUseGate)
          : chooseBestDirection(this.maze, tile, g.dir, target, canUseGate);

      if (nextDir !== g.dir) {
        g.x = center.x;
        g.y = center.y;
        g.dir = nextDir;
      }
    }

    const vec = DIR_VECTOR[g.dir];
    let nextX = g.x + vec.dx * speed * dt;
    let nextY = g.y + vec.dy * speed * dt;

    // Wall clamp protection so ghosts never clip inside walls
    const aheadCol = tile.col + vec.dx;
    const aheadRow = tile.row + vec.dy;
    if (!isPassableForGhost(this.maze, aheadCol, aheadRow, canUseGate)) {
      if ((vec.dx > 0 && nextX > center.x) || (vec.dx < 0 && nextX < center.x)) {
        nextX = center.x;
        g.lastDecisionTileKey = '';
      }
      if ((vec.dy > 0 && nextY > center.y) || (vec.dy < 0 && nextY < center.y)) {
        nextY = center.y;
        g.lastDecisionTileKey = '';
      }
    }

    g.x = nextX;
    g.y = nextY;

    const wrapped = this.applyTunnelWrap(g.x, g.y);
    if (wrapped.wrapped) {
      g.x = wrapped.x;
      g.y = wrapped.y;
      g.lastDecisionTileKey = '';
    }
  }

  private checkGhostCollisions(): void {
    const eatRadiusSq = 16 * 16;
    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      if (g.state === 'IN_HOUSE' || g.state === 'RETURNING_HOME' || g.state === 'EATEN') {
        continue;
      }

      const dx = this.pacman.x - g.x;
      const dy = this.pacman.y - g.y;
      if (dx * dx + dy * dy <= eatRadiusSq) {
        if (g.state === 'FRIGHTENED') {
          const pts = getGhostComboPoints(this.ghostsEatenInChain);
          this.ghostsEatenInChain++;
          this.ghostsEatenRun++;
          this.addScore(pts);
          g.state = 'RETURNING_HOME';
          g.frightenedTimer = 0;
          this.hitStopTimer = 0.28;
          this.spawnPopup(g.x, g.y - 6, `${pts}`, '#67E8F9');
          this.audio.playGhostEaten();
          if (!this.settings.reducedMotion) {
            this.shakeTimer = 0.14;
          }
          this.pushHud(true);
        } else {
          // Player hit by an active ghost
          this.lives = Math.max(0, this.lives - 1);
          this.state = 'DYING';
          this.stateTimer = DYING_DURATION_SECONDS;
          this.deathProgress = 0;
          this.frightenedRemaining = 0;
          this.audio.playDeath();
          if (!this.settings.reducedMotion) {
            this.shakeTimer = 0.35;
          }
          this.pushHud(true);
          return;
        }
      }
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    if (!this.extraLifeAwarded && this.score >= EXTRA_LIFE_SCORE) {
      this.extraLifeAwarded = true;
      this.lives = Math.min(MAX_LIVES, this.lives + 1);
      this.spawnPopup(this.pacman.x, this.pacman.y - 18, '1UP!', '#4ADE80');
      this.audio.playExtraLife();
    }
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.audio.playGameOver();
    const isNewBest = this.score > 0 && this.score >= this.highScore;
    this.summary = {
      score: this.score,
      level: this.level,
      pelletsCollected: this.pelletsCollectedRun,
      ghostsEaten: this.ghostsEatenRun,
      fruitsCollected: this.fruitsCollectedRun,
      isNewBest,
    };
    this.pushHud(true);
    this.callbacks.onGameOver(this.summary);
  }

  private spawnPopup(x: number, y: number, text: string, color: string): void {
    this.popups.push({
      id: this.popupSeq++,
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 18 * dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
      }
    }
  }

  private pushHud(force: boolean): void {
    if (!force && this.state === 'PAUSED') return;
    this.callbacks.onHudUpdate({
      state: this.state,
      score: this.score,
      highScore: this.highScore,
      level: this.level,
      lives: this.lives,
      pelletsRemaining: Math.max(0, this.totalLevelPellets - this.pelletsCollectedLevel),
      totalPellets: this.totalLevelPellets,
      mazeName: this.maze.name,
      frightenedRemaining: this.frightenedRemaining,
      frightenedDuration: this.frightenedDuration,
      ghostMode: this.globalGhostMode,
      collectedFruits: [...this.collectedFruits],
      muted: this.settings.muted,
      summary: this.summary,
      activeFruit: this.fruit?.active
        ? { label: this.fruit.label, points: this.fruit.points, remaining: this.fruit.timer }
        : null,
      extraLifeAwarded: this.extraLifeAwarded,
    });
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTimer > 0 && !this.settings.reducedMotion) {
      const mag = Math.min(4, this.shakeTimer * 12);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Background fill
    ctx.fillStyle = this.settings.highContrast ? '#020617' : '#050811';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle arcade dot grid on floor for depth
    if (!this.settings.highContrast) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.04)';
      for (let r = 0; r < this.maze.rows; r++) {
        for (let c = 0; c < this.maze.cols; c++) {
          if (this.maze.tiles[r][c] !== 'wall') {
            ctx.fillRect(c * TILE_SIZE + TILE_SIZE / 2 - 1, r * TILE_SIZE + TILE_SIZE / 2 - 1, 2, 2);
          }
        }
      }
    }

    this.drawMazeWalls(ctx);
    this.drawPellets(ctx);
    this.drawFruit(ctx);

    if (this.state === 'DYING') {
      this.drawPacmanDeath(ctx);
    } else {
      this.drawGhosts(ctx);
      this.drawPacman(ctx);
    }

    this.drawPopups(ctx);
    ctx.restore();
  }

  private drawMazeWalls(ctx: CanvasRenderingContext2D): void {
    const isFlashing =
      this.state === 'LEVEL_COMPLETE' &&
      !this.settings.reducedMotion &&
      Math.floor(this.elapsedTime * 8) % 2 === 0;

    const wallStroke = isFlashing
      ? '#FFFFFF'
      : this.settings.highContrast
      ? '#38BDF8'
      : this.maze.wallColor;
    const wallInner = isFlashing
      ? '#0F172A'
      : this.settings.highContrast
      ? '#0B1120'
      : '#091127';

    ctx.save();
    for (let r = 0; r < this.maze.rows; r++) {
      for (let c = 0; c < this.maze.cols; c++) {
        const tile = this.maze.tiles[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        if (tile === 'gate') {
          ctx.fillStyle = '#F9A8D4';
          ctx.fillRect(x, y + TILE_SIZE / 2 - 2.5, TILE_SIZE, 5);
          continue;
        }

        if (tile !== 'wall') continue;

        ctx.fillStyle = wallInner;
        ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);

        const up = isWallTile(this.maze, c, r - 1);
        const down = isWallTile(this.maze, c, r + 1);
        const left = isWallTile(this.maze, c - 1, r);
        const right = isWallTile(this.maze, c + 1, r);

        ctx.strokeStyle = wallStroke;
        ctx.lineWidth = this.settings.highContrast ? 3 : 2.3;
        ctx.lineCap = 'round';

        if (!this.settings.reducedMotion) {
          ctx.shadowColor = isFlashing ? '#FFFFFF' : this.maze.wallGlow;
          ctx.shadowBlur = isFlashing ? 10 : 4;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        if (!up) {
          ctx.moveTo(x + 1, y + 2);
          ctx.lineTo(x + TILE_SIZE - 1, y + 2);
        }
        if (!down) {
          ctx.moveTo(x + 1, y + TILE_SIZE - 2);
          ctx.lineTo(x + TILE_SIZE - 1, y + TILE_SIZE - 2);
        }
        if (!left) {
          ctx.moveTo(x + 2, y + 1);
          ctx.lineTo(x + 2, y + TILE_SIZE - 1);
        }
        if (!right) {
          ctx.moveTo(x + TILE_SIZE - 2, y + 1);
          ctx.lineTo(x + TILE_SIZE - 2, y + TILE_SIZE - 1);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPellets(ctx: CanvasRenderingContext2D): void {
    const pulse = this.settings.reducedMotion
      ? 1
      : 0.78 + 0.28 * Math.sin(this.elapsedTime * 7);

    ctx.save();
    for (let r = 0; r < this.maze.rows; r++) {
      for (let c = 0; c < this.maze.cols; c++) {
        const tile = this.maze.tiles[r][c];
        if (tile !== 'pellet' && tile !== 'power') continue;
        const cx = (c + 0.5) * TILE_SIZE;
        const cy = (r + 0.5) * TILE_SIZE;

        if (tile === 'pellet') {
          ctx.fillStyle = this.settings.highContrast ? '#FFFFFF' : '#FDE68A';
          ctx.beginPath();
          ctx.arc(cx, cy, this.settings.highContrast ? 3 : 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = this.settings.highContrast ? '#FEF08A' : '#FFF7D6';
          if (!this.settings.reducedMotion) {
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 10 * pulse;
          }
          ctx.beginPath();
          ctx.arc(cx, cy, 6.2 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
    ctx.restore();
  }

  private drawFruit(ctx: CanvasRenderingContext2D): void {
    if (!this.fruit || !this.fruit.active) return;
    const { x, y, type, color, accent, timer } = this.fruit;
    if (timer < 2.2 && !this.settings.reducedMotion && Math.floor(timer * 8) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    if (!this.settings.reducedMotion) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
    }

    switch (type) {
      case 'cherry':
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, 2);
        ctx.quadraticCurveTo(0, -10, 4, -8);
        ctx.moveTo(4, 3);
        ctx.quadraticCurveTo(3, -5, 4, -8);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(-4.5, 4, 4.2, 0, Math.PI * 2);
        ctx.arc(4.5, 4.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'key':
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, -4.5, 4, 0, Math.PI * 2);
        ctx.moveTo(0, -0.5);
        ctx.lineTo(0, 8);
        ctx.lineTo(4, 8);
        ctx.moveTo(0, 4.5);
        ctx.lineTo(3.5, 4.5);
        ctx.stroke();
        break;
      case 'bell':
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-7, 6);
        ctx.quadraticCurveTo(-6, -6, 0, -7);
        ctx.quadraticCurveTo(6, -6, 7, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 7, 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      default:
        // Round stylized fruit (strawberry/orange/apple/melon/galaxian)
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 1.5, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.ellipse(0, -5.5, 4.5, 2.2, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-2.5, -1, 1.7, 0, Math.PI * 2);
        ctx.fill();
        break;
    }

    ctx.restore();
  }

  private drawPacman(ctx: CanvasRenderingContext2D): void {
    const p = this.pacman;
    let rotation = 0;
    if (p.dir === 'RIGHT') rotation = 0;
    else if (p.dir === 'DOWN') rotation = Math.PI / 2;
    else if (p.dir === 'LEFT') rotation = Math.PI;
    else if (p.dir === 'UP') rotation = -Math.PI / 2;

    const mouth = this.state === 'READY' ? 0.22 : p.mouthAngle;
    const radius = 9.8;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rotation);
    if (!this.settings.reducedMotion) {
      ctx.shadowColor = '#FACC15';
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = this.settings.highContrast ? '#FFEE00' : '#FFD400';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, mouth, Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();

    // Crisp dark border in high contrast mode
    if (this.settings.highContrast) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#020617';
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPacmanDeath(ctx: CanvasRenderingContext2D): void {
    const p = this.pacman;
    const t = Math.min(1, Math.max(0, this.deathProgress));
    const open = 0.2 + t * (Math.PI - 0.08);
    const radius = 9.8 * (1 - t * 0.22);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-Math.PI / 2);
    if (t < 0.92) {
      ctx.fillStyle = '#FFD400';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, open, Math.PI * 2 - open);
      ctx.closePath();
      ctx.fill();
    } else if (!this.settings.reducedMotion) {
      // Classic pop burst lines
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
        ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawGhosts(ctx: CanvasRenderingContext2D): void {
    const flash =
      this.frightenedRemaining > 0 &&
      this.frightenedRemaining <= 2.2 &&
      !this.settings.reducedMotion &&
      Math.floor(this.elapsedTime * 10) % 2 === 0;

    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      const meta = GHOST_META[id];
      const isEyesOnly = g.state === 'RETURNING_HOME' || g.state === 'EATEN';
      const isFrightened = g.state === 'FRIGHTENED';

      ctx.save();
      ctx.translate(g.x, g.y);

      if (!isEyesOnly) {
        const r = 9.6;
        const bodyColor = isFrightened
          ? flash
            ? '#F8FAFC'
            : '#2563EB'
          : this.settings.highContrast
          ? meta.highContrastColor
          : meta.color;

        ctx.fillStyle = bodyColor;
        if (!this.settings.reducedMotion) {
          ctx.shadowColor = isFrightened ? '#60A5FA' : bodyColor;
          ctx.shadowBlur = 6;
        }

        // Classic dome + wavy skirt
        const wave = this.settings.reducedMotion ? 0 : Math.sin(this.elapsedTime * 14 + g.bobPhase) * 1.6;
        ctx.beginPath();
        ctx.arc(0, -1.5, r, Math.PI, 0, false);
        ctx.lineTo(r, 9);
        ctx.lineTo(r * 0.55, 6.2 + wave);
        ctx.lineTo(r * 0.15, 9.2);
        ctx.lineTo(-r * 0.2, 6.2 - wave);
        ctx.lineTo(-r * 0.58, 9.2);
        ctx.lineTo(-r, 6.4 + wave * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;

        if (this.settings.highContrast) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // Eyes / frightened face
      if (isFrightened) {
        const dotColor = flash ? '#EF4444' : '#FEF08A';
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(-3.5, -2.5, 1.8, 0, Math.PI * 2);
        ctx.arc(3.5, -2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = dotColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-5, 3);
        ctx.lineTo(-2.5, 1);
        ctx.lineTo(0, 3);
        ctx.lineTo(2.5, 1);
        ctx.lineTo(5, 3);
        ctx.stroke();
      } else {
        const vec = DIR_VECTOR[g.dir];
        const px = vec.dx * 1.8;
        const py = vec.dy * 1.6;

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(-3.6, -2.2, 3.0, 3.6, 0, 0, Math.PI * 2);
        ctx.ellipse(3.6, -2.2, 3.0, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(-3.6 + px, -2.2 + py, 1.7, 0, Math.PI * 2);
        ctx.arc(3.6 + px, -2.2 + py, 1.7, 0, Math.PI * 2);
        ctx.fill();

        // Color-independent ghost letter badge for accessibility in high-contrast mode
        if (this.settings.highContrast && !isEyesOnly) {
          ctx.fillStyle = '#020617';
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.badge, 0, 5);
        }
      }

      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "JetBrains Mono", monospace';

    for (const pop of this.popups) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#020617';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    ctx.restore();
  }
}
