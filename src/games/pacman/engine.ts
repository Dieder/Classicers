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
  computeHintOverlay,
  createFruitEntity,
  FruitComboManager,
  pickEdgeSpawnTile,
  WanderingFruitAI,
} from './fruitAI';
import {
  AdventureLevelDefinition,
  getAdventureLevel,
  WORLD_THEMES,
} from './levels';
import {
  getIceTiles,
  getMazeDefinitionForLevel,
  getTeleporterDestination,
  isActiveMovingWall,
  isIceTile,
  isPassableForGhost,
  isPassableForPacman,
  isTunnelTile,
  isWallTile,
  parseMaze,
  posToTile,
  tileCenter,
} from './maze';
import {
  ActivePowerUpPickup,
  BONUS_FOOD_MAP,
  CardinalDirection,
  CheeseGameEvent,
  CheeseRenderSnapshot,
  DEFAULT_CHEESE_CAMERA_SETTINGS,
  DIR_VECTOR,
  DYING_DURATION_SECONDS,
  EXTRA_LIFE_SCORE,
  FIXED_DT,
  FRUIT_DURATION_SECONDS,
  FRUIT_MAP,
  FruitEntity,
  FruitType,
  getCheeseLevelDisplayName,
  getFrightenedDuration,
  getFruitForLevel,
  getSpeedConfig,
  GHOST_META,
  GHOST_ORDER,
  GhostEntity,
  GhostId,
  HintOverlayState,
  LEVEL_COMPLETE_DURATION_SECONDS,
  LevelClearSummary,
  LIFE_LOST_DURATION_SECONDS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_LIVES,
  OPPOSITE_DIR,
  PacmanEntity,
  PacmanGameMode,
  PacmanGameOverSummary,
  PacmanHudSnapshot,
  PacmanSettings,
  PacmanStateName,
  ParsedMaze,
  POWERUP_CATALOG,
  PowerUpType,
  READY_DURATION_SECONDS,
  ScorePopup,
  STARTING_LIVES,
  TILE_SIZE,
  TURN_TOLERANCE,
  WANDERING_FRUIT_DURATION_SECONDS,
} from './types';

const POWERUP_ROTATION: PowerUpType[] = [
  'MAGNET',
  'FREEZE',
  'SPEED',
  'RADAR',
  'DOUBLE_FRUIT',
  'EXTRA_LIFE',
];

const MOVING_WALL_CYCLE_SEC = 6.5;
const MOVING_WALL_WARN_SEC = 1.5;

export interface PacmanEngineCallbacks {
  onHudUpdate: (snapshot: PacmanHudSnapshot) => void;
  onGameOver: (summary: PacmanGameOverSummary) => void;
  onAdventureLevelClear: (summary: LevelClearSummary) => void;
}

export class PacmanEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: PacmanAudioManager;
  private callbacks: PacmanEngineCallbacks;
  private settings: PacmanSettings;

  private readonly fruitAI = new WanderingFruitAI();
  private readonly fruitCombo = new FruitComboManager();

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

  private mode: PacmanGameMode = 'ADVENTURE';
  private adventureDef: AdventureLevelDefinition = getAdventureLevel(1);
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
  private fruitsCollectedLevel = 0;
  private collectedFruits: FruitType[] = [];

  private fruitSpawnedFirst = false;
  private fruitSpawnedSecond = false;
  private goldenSpawnedLevel = false;
  private fruitSeq = 1;
  private fruits: FruitEntity[] = [];

  private timeWithoutFruit = 0;
  private hintState: HintOverlayState = {
    fruitHighlight: false,
    fruitArrowDir: null,
    routePath: [],
    dangerGhostTile: null,
    safeDir: null,
    nearestPowerPellet: null,
    timeWithoutFruit: 0,
  };
  private hintCalcTimer = 0;

  // Adventure challenge tracking
  private challengeFruitsCollected = 0;
  private challengeTimerRemaining: number | null = null;
  private challengePhase: 'PELLETS' | 'CATCH_KING' | 'FRENZY' | 'NONE' = 'NONE';
  private frenzyRespawnTimer = 0;

  // Moving walls state
  private movingWallTimer = 0;
  private movingWallVersion = 0;
  private movingWallsPhase: 'OPEN' | 'WARN' | 'CLOSED' | 'NONE' = 'NONE';

  // Power-ups (Adventure only)
  private powerUpPickup: ActivePowerUpPickup | null = null;
  private powerUpSpawnedFirst = false;
  private powerUpSpawnedSecond = false;
  private activePowerTimers: Partial<Record<PowerUpType, number>> = {};

  private modePhaseIndex = 0;
  private modeTimer = 0;
  private globalGhostMode: 'SCATTER' | 'CHASE' = 'SCATTER';
  private frightenedRemaining = 0;
  private frightenedDuration = 8;
  private ghostsEatenInChain = 0;
  private pacmanPowerSpeedFactor = 1.0;
  private ghostPowerSpeedFactor = 0.95;

  private pacman!: PacmanEntity;
  private ghosts: Record<GhostId, GhostEntity>;
  private popups: ScorePopup[] = [];
  private popupSeq = 1;
  private summary: PacmanGameOverSummary | null = null;
  private levelClearSummary: LevelClearSummary | null = null;
  private levelDeaths = 0;
  private skip2DRender = false;
  private pendingEvents: CheeseGameEvent[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    settings: PacmanSettings,
    initialHighScore: number,
    callbacks: PacmanEngineCallbacks,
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

    this.adventureDef = getAdventureLevel(1);
    this.maze = parseMaze(this.adventureDef.maze);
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

      if (!this.skip2DRender) {
        this.render();
      }
      if (now - this.lastHudPush >= 85) {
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

  public previewMenuLevel(levelId: number): void {
    if (this.state !== 'MAIN_MENU') return;
    this.mode = 'ADVENTURE';
    this.adventureDef = getAdventureLevel(levelId);
    this.loadLevel(this.adventureDef.id, false);
    this.state = 'MAIN_MENU';
    this.pushHud(true);
  }

  public startAdventureLevel(levelId: number, keepScore = false): void {
    this.audio.unlock();
    this.audio.stopFrightenedLoop();
    this.mode = 'ADVENTURE';
    if (!keepScore) {
      this.score = 0;
      this.lives = STARTING_LIVES;
      this.extraLifeAwarded = false;
      this.pelletsCollectedRun = 0;
      this.ghostsEatenRun = 0;
      this.fruitsCollectedRun = 0;
      this.collectedFruits = [];
    }
    this.summary = null;
    this.levelClearSummary = null;
    this.popups = [];
    this.loadLevel(Math.max(1, Math.min(30, levelId)), true);
    this.audio.playIntro();
    this.pushHud(true);
  }

  public startClassicGame(): void {
    this.audio.unlock();
    this.audio.stopFrightenedLoop();
    this.mode = 'CLASSIC';
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.extraLifeAwarded = false;
    this.pelletsCollectedRun = 0;
    this.ghostsEatenRun = 0;
    this.fruitsCollectedRun = 0;
    this.collectedFruits = [];
    this.summary = null;
    this.levelClearSummary = null;
    this.popups = [];
    this.loadLevel(1, true);
    this.audio.playIntro();
    this.pushHud(true);
  }

  public startNewGame(): void {
    if (this.mode === 'CLASSIC') {
      this.startClassicGame();
    } else {
      this.startAdventureLevel(this.level, false);
    }
  }

  public startNextAdventureLevel(): void {
    if (this.mode !== 'ADVENTURE') {
      this.loadLevel(this.level + 1, true);
      this.pushHud(true);
      return;
    }
    if (this.level < 30) {
      this.startAdventureLevel(this.level + 1, true);
    } else {
      this.returnToMenu();
    }
  }

  public returnToMenu(previewLevelId?: number): void {
    this.audio.stopFrightenedLoop();
    this.frightenedRemaining = 0;
    this.fruits = [];
    this.powerUpPickup = null;
    this.activePowerTimers = {};
    this.popups = [];
    this.levelClearSummary = null;
    this.summary = null;
    const targetLevel = previewLevelId ?? (this.mode === 'ADVENTURE' ? this.level : 1);
    this.mode = 'ADVENTURE';
    this.loadLevel(Math.max(1, Math.min(30, targetLevel)), false);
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

  public getMode(): PacmanGameMode {
    return this.mode;
  }

  public setExternalRenderer(enabled: boolean): void {
    this.skip2DRender = enabled;
  }

  public getRenderSnapshot(): CheeseRenderSnapshot {
    const events = this.pendingEvents;
    if (events.length > 0) {
      this.pendingEvents = [];
    }
    return {
      maze: this.maze,
      pacman: this.pacman,
      ghosts: this.ghosts,
      fruits: this.fruits,
      powerUpPickup: this.powerUpPickup,
      movingWallVersion: this.movingWallVersion,
      movingWallsPhase: this.movingWallsPhase,
      frightenedRemaining: this.frightenedRemaining,
      frightenedDuration: this.frightenedDuration,
      activePowerTimers: this.activePowerTimers,
      popups: this.popups,
      state: this.state,
      mode: this.mode,
      level: this.level,
      worldId: this.mode === 'ADVENTURE' ? this.adventureDef.worldId : 1,
      elapsedTime: this.elapsedTime,
      deathProgress: this.deathProgress,
      shakeTimer: this.shakeTimer,
      reducedMotion: this.settings.reducedMotion,
      highContrast: this.settings.highContrast,
      showHints: this.settings.showHints,
      hintState: this.hintState,
      events,
      camera: {
        ...DEFAULT_CHEESE_CAMERA_SETTINGS,
        ...(this.settings.camera ?? {}),
      },
    };
  }

  private emitEvent(ev: CheeseGameEvent): void {
    if (this.pendingEvents.length < 32) {
      this.pendingEvents.push(ev);
    }
  }

  private loadLevel(level: number, enterReady: boolean): void {
    this.level = level;
    if (this.mode === 'ADVENTURE') {
      this.adventureDef = getAdventureLevel(level);
      this.maze = parseMaze(this.adventureDef.maze);
    } else {
      this.maze = parseMaze(getMazeDefinitionForLevel(level));
    }
    this.audio.setLevelAmbience(level);

    this.pelletsCollectedLevel = 0;
    this.totalLevelPellets = this.maze.totalPellets + this.maze.totalPowerPellets;
    this.fruitsCollectedLevel = 0;
    this.levelDeaths = 0;
    this.fruitSpawnedFirst = false;
    this.fruitSpawnedSecond = false;
    this.goldenSpawnedLevel = false;
    this.fruits = [];
    this.fruitCombo.reset();
    this.fruitAI.invalidateCache();

    this.powerUpPickup = null;
    this.powerUpSpawnedFirst = false;
    this.powerUpSpawnedSecond = false;
    this.activePowerTimers = {};

    this.timeWithoutFruit = 0;
    this.hintCalcTimer = 0;
    this.hintState = {
      fruitHighlight: false,
      fruitArrowDir: null,
      routePath: [],
      dangerGhostTile: null,
      safeDir: null,
      nearestPowerPellet: null,
      timeWithoutFruit: 0,
    };

    this.movingWallTimer = 0;
    this.movingWallVersion = 0;
    this.maze.movingWallsClosed = false;
    this.movingWallsPhase = this.maze.movingWalls.length > 0 ? 'OPEN' : 'NONE';

    this.frightenedDuration = getFrightenedDuration(level);
    this.resetLevelEntities(true);

    // Initialize special challenge state in Adventure Mode
    this.challengeFruitsCollected = 0;
    this.frenzyRespawnTimer = 0;
    if (this.mode === 'ADVENTURE' && this.adventureDef.challengeKind === 'FRUIT_FRENZY') {
      this.challengePhase = 'FRENZY';
      this.challengeTimerRemaining = this.adventureDef.challengeTimeLimitSec;
      this.spawnAdventureFruit(this.adventureDef.fruitType, false);
    } else if (this.mode === 'ADVENTURE' && this.adventureDef.challengeKind === 'FRUIT_KING') {
      this.challengePhase = 'PELLETS';
      this.challengeTimerRemaining = null;
      this.spawnFruitKing();
    } else {
      this.challengePhase = 'NONE';
      this.challengeTimerRemaining = null;
    }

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
        teleportCooldown: 0,
        invisibilityAlpha: 1,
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
      teleportCooldown: 0,
      slidingOnIce: false,
    };

    if (resetSchedule) {
      this.modePhaseIndex = 0;
      this.modeTimer = 0;
      this.globalGhostMode = getModeForSchedule(0);
    }

    this.frightenedRemaining = 0;
    this.ghostsEatenInChain = 0;
    this.pacmanPowerSpeedFactor = 1.0;
    this.ghostPowerSpeedFactor = 0.95;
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
      g.teleportCooldown = 0;
      g.invisibilityAlpha = 1;
    }
  }

  private step(dt: number): void {
    this.elapsedTime += dt;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    this.updatePopups(dt);

    if (this.state === 'MAIN_MENU') {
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
          this.triggerGameOver('lives');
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
      // Classic auto-advances after celebration flash; Adventure waits for Next Level button (or quick click)
      if (this.mode === 'CLASSIC') {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.loadLevel(this.level + 1, true);
          this.pushHud(true);
        }
      }
      return;
    }

    // Active PLAYING state
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    this.fruitCombo.update(dt);
    this.updatePowerUpTimers(dt);
    this.updateMovingWalls(dt);
    this.updateChallengeTimer(dt);
    this.updateModeTimers(dt);
    // Smooth speed transition between normal (Pac-Man 100%, Ghosts 95%)
    // and power-up active/warning (Pac-Man 115%, Ghosts 75%)
    const powerActive = this.frightenedRemaining > 0;
    const targetPacFactor = powerActive ? 1.15 : 1.0;
    const targetGhostFactor = powerActive ? 0.75 : 0.95;
    const speedBlend = Math.min(1, dt * 8);
    this.pacmanPowerSpeedFactor += (targetPacFactor - this.pacmanPowerSpeedFactor) * speedBlend;
    this.ghostPowerSpeedFactor += (targetGhostFactor - this.ghostPowerSpeedFactor) * speedBlend;
    this.updatePacman(dt);
    this.updateFruits(dt);
    this.updatePowerUpPickup(dt);
    this.updateGhosts(dt);
    this.checkGhostCollisions();
    this.updateHints(dt);
  }

  private updatePowerUpTimers(dt: number): void {
    for (const key of Object.keys(this.activePowerTimers) as PowerUpType[]) {
      const val = this.activePowerTimers[key];
      if (!val || val <= 0) {
        delete this.activePowerTimers[key];
        continue;
      }
      const next = val - dt;
      if (next <= 0) {
        delete this.activePowerTimers[key];
      } else {
        this.activePowerTimers[key] = next;
      }
    }
  }

  private updateMovingWalls(dt: number): void {
    if (this.maze.movingWalls.length === 0) {
      this.movingWallsPhase = 'NONE';
      return;
    }

    this.movingWallTimer += dt;
    const remaining = MOVING_WALL_CYCLE_SEC - this.movingWallTimer;
    if (remaining <= MOVING_WALL_WARN_SEC && remaining > 0) {
      this.movingWallsPhase = 'WARN';
    } else {
      this.movingWallsPhase = this.maze.movingWallsClosed ? 'CLOSED' : 'OPEN';
    }

    if (this.movingWallTimer >= MOVING_WALL_CYCLE_SEC) {
      // Safety check: don't toggle a wall directly onto Pac-Man, a ghost, or an active fruit
      const occupied = this.maze.movingWalls.some((mw) => {
        const pacTile = posToTile(this.pacman.x, this.pacman.y);
        if (pacTile.col === mw.col && pacTile.row === mw.row) return true;
        for (const id of GHOST_ORDER) {
          const gt = posToTile(this.ghosts[id].x, this.ghosts[id].y);
          if (gt.col === mw.col && gt.row === mw.row) return true;
        }
        for (const f of this.fruits) {
          if (f.active && f.gridPos.col === mw.col && f.gridPos.row === mw.row) return true;
        }
        return false;
      });

      if (!occupied) {
        this.movingWallTimer = 0;
        this.maze.movingWallsClosed = !this.maze.movingWallsClosed;
        this.movingWallVersion++;
        this.fruitAI.invalidateCache();
        this.movingWallsPhase = this.maze.movingWallsClosed ? 'CLOSED' : 'OPEN';
      }
    }
  }

  private updateChallengeTimer(dt: number): void {
    if (this.mode !== 'ADVENTURE') return;

    if (this.challengePhase === 'FRENZY') {
      if (this.challengeTimerRemaining !== null) {
        this.challengeTimerRemaining = Math.max(0, this.challengeTimerRemaining - dt);
        if (this.challengeTimerRemaining <= 0) {
          this.triggerGameOver('timeout');
          return;
        }
      }
      // Keep fruit spawning sequentially during Fruit Frenzy
      if (this.fruits.filter((f) => f.active).length === 0) {
        this.frenzyRespawnTimer += dt;
        if (this.frenzyRespawnTimer >= 0.7) {
          this.frenzyRespawnTimer = 0;
          const seqTypes: FruitType[] = ['cherry', 'strawberry', 'orange', 'apple', 'melon', 'galaxian'];
          const nextType = seqTypes[this.challengeFruitsCollected % seqTypes.length];
          this.spawnAdventureFruit(nextType, this.challengeFruitsCollected === 4 && this.adventureDef.hasGoldenBonus);
        }
      } else {
        this.frenzyRespawnTimer = 0;
      }
    } else if (this.challengePhase === 'CATCH_KING') {
      if (this.challengeTimerRemaining !== null) {
        this.challengeTimerRemaining = Math.max(0, this.challengeTimerRemaining - dt);
        if (this.challengeTimerRemaining <= 0) {
          this.triggerGameOver('timeout');
        }
      }
    }
  }

  private updateModeTimers(dt: number): void {
    if ((this.activePowerTimers.FREEZE ?? 0) > 0) {
      return;
    }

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
    if (p.teleportCooldown > 0) {
      p.teleportCooldown = Math.max(0, p.teleportCooldown - dt);
    }

    const speeds = getSpeedConfig(this.level);
    const currentTile = posToTile(p.x, p.y);
    const onIce =
      this.mode === 'ADVENTURE' &&
      this.adventureDef.iceEnabled &&
      isIceTile(this.maze, currentTile.col, currentTile.row);
    p.slidingOnIce = onIce;

    const speedBoost = (this.activePowerTimers.SPEED ?? 0) > 0 ? 1.35 : 1;
    const iceBoost = onIce ? 1.18 : 1;
    p.speed = speeds.pacmanSpeed * this.pacmanPowerSpeedFactor * speedBoost * iceBoost;

    const center = tileCenter(currentTile.col, currentTile.row);

    // Buffered turning with tolerance snapping (on ice, turning is slightly tighter near tile center)
    if (p.nextDir !== 'NONE' && p.nextDir !== p.dir) {
      const wantVec = DIR_VECTOR[p.nextDir];
      if (p.dir !== 'NONE' && OPPOSITE_DIR[p.dir] === p.nextDir) {
        p.dir = p.nextDir;
      } else {
        const isHorizontalTurn = p.nextDir === 'LEFT' || p.nextDir === 'RIGHT';
        const alignmentOffset = isHorizontalTurn
          ? Math.abs(p.y - center.y)
          : Math.abs(p.x - center.x);
        const turnWindow = onIce ? 2.6 : TURN_TOLERANCE + 2.5;
        const canEnter = isPassableForPacman(
          this.maze,
          currentTile.col + wantVec.dx,
          currentTile.row + wantVec.dy,
        );
        if (canEnter && alignmentOffset <= turnWindow) {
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

    // Teleporter pads (Haunted & Chaos worlds)
    if (p.teleportCooldown <= 0 && this.maze.teleporters.length > 0) {
      const tileNow = posToTile(p.x, p.y);
      const tp = getTeleporterDestination(this.maze, tileNow.col, tileNow.row);
      if (tp) {
        const tc = tileCenter(tileNow.col, tileNow.row);
        if (Math.hypot(p.x - tc.x, p.y - tc.y) < 7) {
          const destCenter = tileCenter(tp.dest.col, tp.dest.row);
          p.x = destCenter.x;
          p.y = destCenter.y;
          p.teleportCooldown = 0.85;
          this.audio.playTeleport();
          this.spawnPopup(destCenter.x, destCenter.y - 10, 'WARP!', tp.color);
        }
      }
    }

    // Centerline drift alignment
    const afterTile = posToTile(p.x, p.y);
    const afterCenter = tileCenter(afterTile.col, afterTile.row);
    if (vec.dx !== 0) {
      p.y += (afterCenter.y - p.y) * Math.min(1, dt * 18);
    } else if (vec.dy !== 0) {
      p.x += (afterCenter.x - p.x) * Math.min(1, dt * 18);
    }

    if (p.moving) {
      p.mouthPhase += dt * (onIce ? 10 : 8) * Math.PI * 2;
      p.mouthAngle = this.computeMouthAngle(p.mouthPhase);
    } else {
      p.mouthAngle = 0.28;
    }

    this.checkPelletCollection();
  }

  private computeMouthAngle(phase: number): number {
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
      this.emitEvent({
        type: 'pellet',
        x: (tile.col + 0.5) * TILE_SIZE,
        y: (tile.row + 0.5) * TILE_SIZE,
        color: '#FACC15',
      });
    } else {
      this.addScore(50);
      this.audio.playPowerPellet();
      this.activateFrightenedMode();
      this.emitEvent({
        type: 'power',
        x: (tile.col + 0.5) * TILE_SIZE,
        y: (tile.row + 0.5) * TILE_SIZE,
        color: '#84CC16',
      });
    }

    const progress =
      this.totalLevelPellets > 0 ? this.pelletsCollectedLevel / this.totalLevelPellets : 0;

    // Bonus fruit spawn triggers at 30% and 70% pellets collected
    if (this.challengePhase !== 'FRUIT_KING' as string && this.challengePhase !== 'CATCH_KING') {
      if (this.mode === 'CLASSIC') {
        if (!this.fruitSpawnedFirst && progress >= 0.3) {
          this.fruitSpawnedFirst = true;
          this.spawnClassicFruit();
        } else if (!this.fruitSpawnedSecond && progress >= 0.7) {
          this.fruitSpawnedSecond = true;
          this.spawnClassicFruit();
        }
      } else if (this.adventureDef.challengeKind === 'NONE') {
        if (!this.fruitSpawnedFirst && progress >= 0.3) {
          this.fruitSpawnedFirst = true;
          this.spawnAdventureFruit(this.adventureDef.fruitType, false);
        } else if (!this.fruitSpawnedSecond && progress >= 0.7) {
          this.fruitSpawnedSecond = true;
          const type = this.adventureDef.secondaryFruitType ?? this.adventureDef.fruitType;
          this.spawnAdventureFruit(type, false);
        }
        // Rare Golden Fruit spawns once per eligible level around 52%
        if (
          this.adventureDef.hasGoldenBonus &&
          !this.goldenSpawnedLevel &&
          progress >= 0.52
        ) {
          this.goldenSpawnedLevel = true;
          this.spawnAdventureFruit('golden', true);
        }
      }
    }

    // Adventure power-up spawns (~22% & ~60% pellets)
    if (this.mode === 'ADVENTURE') {
      if (!this.powerUpSpawnedFirst && progress >= 0.22) {
        this.powerUpSpawnedFirst = true;
        this.spawnRandomPowerUp();
      } else if (!this.powerUpSpawnedSecond && progress >= 0.6) {
        this.powerUpSpawnedSecond = true;
        this.spawnRandomPowerUp();
      }
    }

    // Check pellets cleared
    if (this.pelletsCollectedLevel >= this.totalLevelPellets) {
      if (this.mode === 'ADVENTURE' && this.challengePhase === 'PELLETS') {
        // Unlock Fruit King catch phase (30 seconds!)
        this.challengePhase = 'CATCH_KING';
        this.challengeTimerRemaining = this.adventureDef.challengeTimeLimitSec || 30;
        const king = this.fruits.find((f) => f.isKing && f.active);
        if (king) {
          king.shielded = false;
          king.timer = this.challengeTimerRemaining;
          king.maxTimer = this.challengeTimerRemaining;
          this.spawnPopup(king.x, king.y - 16, 'CATCH THE KING!', '#FDE047');
        } else {
          this.spawnFruitKing(false);
        }
        this.audio.playGoldenFruit();
        this.pushHud(true);
      } else {
        this.completeCurrentLevel(0);
      }
    }
  }

  private activateFrightenedMode(): void {
    this.frightenedDuration = getFrightenedDuration(this.level);
    this.frightenedRemaining = this.frightenedDuration;
    // Always reset the 200 -> 400 -> 800 -> 1600 bonus chain on every new power pellet
    this.ghostsEatenInChain = 0;

    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      if (g.state === 'CHASE' || g.state === 'SCATTER' || g.state === 'FRIGHTENED') {
        g.state = 'FRIGHTENED';
        g.frightenedTimer = this.frightenedDuration;
        g.reversePending = true;
        g.invisibilityAlpha = 1;
      }
    }
    this.audio.startFrightenedLoop();
    this.pushHud(true);
  }

  private spawnClassicFruit(): void {
    if (this.fruits.some((f) => f.active)) return;
    const info = getFruitForLevel(this.level);
    const tile = posToTile(this.maze.fruitSpawn.x, this.maze.fruitSpawn.y);
    this.fruits.push(
      createFruitEntity({
        id: `fruit-${this.fruitSeq++}`,
        type: info.type,
        label: info.label,
        points: info.points,
        color: info.color,
        accent: info.accent,
        behavior: 'STATIC',
        spawnTile: tile,
        normalSpeed: 0,
        fleeSpeed: 0,
        lifetime: FRUIT_DURATION_SECONDS,
      }),
    );
  }

  private spawnAdventureFruit(type: FruitType, forceGolden: boolean): void {
    const activeCount = this.fruits.filter((f) => f.active).length;
    const maxConcurrent = this.adventureDef.allowMultiFruit ? 2 : 1;
    if (activeCount >= maxConcurrent && !forceGolden) return;

    const info = FRUIT_MAP[type] ?? getFruitForLevel(this.level);
    const isGolden = forceGolden || type === 'golden';
    const isStatic = this.adventureDef.fruitBehavior === 'STATIC' && !isGolden;
    const pacTile = posToTile(this.pacman.x, this.pacman.y);
    const spawnTile = isStatic
      ? posToTile(this.maze.fruitSpawn.x, this.maze.fruitSpawn.y)
      : pickEdgeSpawnTile(this.maze, pacTile);

    const normalSpeed = isGolden
      ? 110
      : isStatic
      ? 0
      : this.adventureDef.fruitSpeed || 65;
    const fleeSpeed = isGolden
      ? 122
      : isStatic
      ? 0
      : this.adventureDef.fruitFleeSpeed || 90;

    this.fruits.push(
      createFruitEntity({
        id: `fruit-${this.fruitSeq++}`,
        type: isGolden ? 'golden' : info.type,
        label: isGolden ? 'Golden Fruit' : info.label,
        points: isGolden ? Math.max(1000, getFruitForLevel(this.level).points) : info.points,
        color: info.color,
        accent: info.accent,
        isGolden,
        behavior: isGolden ? 'SMART_ESCAPE' : this.adventureDef.fruitBehavior,
        spawnTile,
        normalSpeed,
        fleeSpeed,
        lifetime: isStatic ? FRUIT_DURATION_SECONDS : this.adventureDef.fruitLifetime || WANDERING_FRUIT_DURATION_SECONDS,
      }),
    );

    if (isGolden) {
      const c = tileCenter(spawnTile.col, spawnTile.row);
      this.spawnPopup(c.x, c.y - 12, 'GOLDEN!', '#FACC15');
    }
  }

  private spawnFruitKing(shielded = true): void {
    const spawnTile = posToTile(this.maze.fruitSpawn.x, this.maze.fruitSpawn.y);
    this.fruits.push(
      createFruitEntity({
        id: `king-${this.fruitSeq++}`,
        type: 'golden',
        label: 'Fruit King',
        points: 2500, // doubled to 5,000 by isGolden
        color: '#FACC15',
        accent: '#FEF9C3',
        isGolden: true,
        isKing: true,
        shielded,
        behavior: 'SMART_ESCAPE',
        spawnTile,
        normalSpeed: this.adventureDef.fruitSpeed || 88,
        fleeSpeed: this.adventureDef.fruitFleeSpeed || 114,
        lifetime: this.adventureDef.challengeTimeLimitSec || 30,
      }),
    );
  }

  private spawnRandomPowerUp(): void {
    if (this.powerUpPickup?.active) return;
    const pacTile = posToTile(this.pacman.x, this.pacman.y);
    const spawnTile = pickEdgeSpawnTile(this.maze, pacTile);
    const type =
      POWERUP_ROTATION[(this.level + this.pelletsCollectedLevel) % POWERUP_ROTATION.length];
    const center = tileCenter(spawnTile.col, spawnTile.row);
    this.powerUpPickup = {
      type,
      x: center.x,
      y: center.y,
      timer: 14,
      active: true,
    };
  }

  private updatePowerUpPickup(dt: number): void {
    if (!this.powerUpPickup || !this.powerUpPickup.active) return;
    this.powerUpPickup.timer -= dt;
    if (this.powerUpPickup.timer <= 0) {
      this.powerUpPickup = null;
      return;
    }

    const dx = this.pacman.x - this.powerUpPickup.x;
    const dy = this.pacman.y - this.powerUpPickup.y;
    if (dx * dx + dy * dy <= 18 * 18) {
      const meta = POWERUP_CATALOG[this.powerUpPickup.type];
      this.audio.playPowerUp();
      this.spawnPopup(this.powerUpPickup.x, this.powerUpPickup.y - 10, meta.label.toUpperCase(), meta.color);

      if (meta.type === 'EXTRA_LIFE') {
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        this.audio.playExtraLife();
      } else {
        this.activePowerTimers[meta.type] = meta.duration;
        if (meta.type === 'RADAR' && this.fruits.filter((f) => f.active).length === 0) {
          this.spawnAdventureFruit(this.adventureDef.fruitType, false);
        }
      }

      this.powerUpPickup = null;
      this.pushHud(true);
    }
  }

  private updateFruits(dt: number): void {
    const pacTile = posToTile(this.pacman.x, this.pacman.y);
    const magnetOn = (this.activePowerTimers.MAGNET ?? 0) > 0;
    const doubleFruitOn = (this.activePowerTimers.DOUBLE_FRUIT ?? 0) > 0;

    if (this.fruits.some((f) => f.active && !f.shielded)) {
      this.timeWithoutFruit += dt;
    } else {
      this.timeWithoutFruit = 0;
    }

    for (const fruit of this.fruits) {
      if (!fruit.active) continue;

      if (magnetOn && !fruit.shielded) {
        const dx = this.pacman.x - fruit.x;
        const dy = this.pacman.y - fruit.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const pullSpeed = 145;
          fruit.x += (dx / dist) * Math.min(dist, pullSpeed * dt);
          fruit.y += (dy / dist) * Math.min(dist, pullSpeed * dt);
          fruit.gridPos = posToTile(fruit.x, fruit.y);
        }
      } else {
        this.fruitAI.update(fruit, this.maze, pacTile, dt, this.movingWallVersion);
      }

      if (!fruit.active) continue;

      // Collection collision (shielded Fruit King bounces away until pellets are cleared)
      const dx = this.pacman.x - fruit.x;
      const dy = this.pacman.y - fruit.y;
      const catchRadius = fruit.isKing ? 20 : 17;
      if (dx * dx + dy * dy <= catchRadius * catchRadius) {
        if (fruit.shielded) continue;

        fruit.state = 'COLLECTED';
        fruit.active = false;
        this.timeWithoutFruit = 0;

        const combo = this.fruitCombo.registerCollection();
        const powerMult = doubleFruitOn ? 2 : 1;
        const awarded = Math.round(fruit.points * combo.multiplier * powerMult);

        this.addScore(awarded);
        this.fruitsCollectedRun++;
        this.fruitsCollectedLevel++;
        this.collectedFruits.push(fruit.type);

        const suffix = combo.multiplier > 1 ? ` ${combo.multiplier}×` : '';
        this.spawnPopup(
          fruit.x,
          fruit.y - 10,
          `+${awarded}${suffix}`,
          fruit.isGolden ? '#FDE047' : '#86EFAC',
        );

        const foodKind = BONUS_FOOD_MAP[fruit.type];
        this.emitEvent({
          type: 'fruit',
          x: fruit.x,
          y: fruit.y,
          color: fruit.color,
          foodKind,
          isGolden: fruit.isGolden,
        });

        if (fruit.isGolden) {
          this.audio.playGoldenFruit();
        } else {
          this.audio.playBonusFood(foodKind);
        }

        // Special challenge completion checks
        if (this.mode === 'ADVENTURE' && this.challengePhase === 'FRENZY') {
          this.challengeFruitsCollected++;
          if (this.challengeFruitsCollected >= this.adventureDef.challengeFruitTarget) {
            this.completeCurrentLevel(2500);
            return;
          }
        } else if (this.mode === 'ADVENTURE' && this.challengePhase === 'CATCH_KING' && fruit.isKing) {
          this.completeCurrentLevel(5000);
          return;
        }

        this.pushHud(true);
      }
    }

    this.fruits = this.fruits.filter((f) => f.active);
  }

  private updateHints(dt: number): void {
    this.hintCalcTimer += dt;
    if (this.hintCalcTimer < 0.25) return;
    this.hintCalcTimer = 0;

    const pacTile = posToTile(this.pacman.x, this.pacman.y);
    const dangerousGhosts = GHOST_ORDER.map((id) => this.ghosts[id])
      .filter(
        (g) =>
          g.state === 'CHASE' || g.state === 'SCATTER',
      )
      .map((g) => ({ x: g.x, y: g.y }));

    this.hintState = computeHintOverlay({
      maze: this.maze,
      pacmanPos: pacTile,
      pacmanPixelX: this.pacman.x,
      pacmanPixelY: this.pacman.y,
      activeFruits: this.fruits,
      dangerousGhosts,
      timeWithoutFruit: this.timeWithoutFruit,
      radarActive: (this.activePowerTimers.RADAR ?? 0) > 0,
      enabled: this.settings.showHints,
    });
  }

  private updateGhosts(dt: number): void {
    const frozen = (this.activePowerTimers.FREEZE ?? 0) > 0;
    const speeds = getSpeedConfig(this.level);
    const advMult =
      this.mode === 'ADVENTURE' ? this.adventureDef.ghostSpeedMultiplier * 0.96 : 1;
    const ghostBase = speeds.pacmanSpeed * this.ghostPowerSpeedFactor * advMult;
    const pelletsRemaining = Math.max(0, this.totalLevelPellets - this.pelletsCollectedLevel);
    const blinkyTile = posToTile(this.ghosts.blinky.x, this.ghosts.blinky.y);
    const exitCenter = tileCenter(this.maze.ghostExitTile.col, this.maze.ghostExitTile.row);
    const pacTile = posToTile(this.pacman.x, this.pacman.y);
    const invisEnabled = this.mode === 'ADVENTURE' && this.adventureDef.invisibilityEnabled;

    for (let idx = 0; idx < GHOST_ORDER.length; idx++) {
      const id = GHOST_ORDER[idx];
      const g = this.ghosts[id];
      if (g.teleportCooldown > 0) {
        g.teleportCooldown = Math.max(0, g.teleportCooldown - dt);
      }

      // Phasing / invisibility update (Haunted & Chaos worlds)
      if (invisEnabled && (g.state === 'CHASE' || g.state === 'SCATTER')) {
        const gt = posToTile(g.x, g.y);
        const distPac = Math.abs(gt.col - pacTile.col) + Math.abs(gt.row - pacTile.row);
        if (distPac <= 3) {
          g.invisibilityAlpha = 1;
        } else {
          const wave = Math.sin(this.elapsedTime * 1.4 + idx * 1.7);
          g.invisibilityAlpha = wave < -0.25 ? 0.16 : 0.95;
        }
      } else {
        g.invisibilityAlpha = 1;
      }

      if (frozen && g.state !== 'RETURNING_HOME' && g.state !== 'EATEN') {
        continue;
      }

      g.bobPhase += dt * 7;

      if (g.state === 'IN_HOUSE') {
        g.homeTimer -= dt;
        const spawn = this.maze.ghostSpawns[id];
        g.y = spawn.y + Math.sin(g.bobPhase) * 3.5;
        if (g.homeTimer <= 0 || this.pelletsCollectedLevel >= g.releasePellets) {
          g.state = 'LEAVING_HOUSE';
        }
        continue;
      }

      if (g.state === 'LEAVING_HOUSE') {
        const leaveSpeed = ghostBase * 0.72;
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

      if (g.state === 'RETURNING_HOME' || g.state === 'EATEN') {
        const target =
          Math.abs(g.x - exitCenter.x) > 6 && g.y < exitCenter.y + 4
            ? exitCenter
            : this.maze.ghostHomeCenter;
        const dx = target.x - g.x;
        const dy = target.y - g.y;
        const dist = Math.hypot(dx, dy);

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

      const gTile = posToTile(g.x, g.y);
      let speed = ghostBase;
      if (g.state === 'FRIGHTENED') {
        // Smoothly follows the 75% power-up target factor via ghostBase
        speed = Math.min(ghostBase, speeds.pacmanSpeed * Math.max(0.75, this.ghostPowerSpeedFactor) * advMult);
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
    canUseGate: boolean,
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

    // Ghost teleporter support
    if (g.teleportCooldown <= 0 && !canUseGate && this.maze.teleporters.length > 0) {
      const tileNow = posToTile(g.x, g.y);
      const tp = getTeleporterDestination(this.maze, tileNow.col, tileNow.row);
      if (tp) {
        const tc = tileCenter(tileNow.col, tileNow.row);
        if (Math.hypot(g.x - tc.x, g.y - tc.y) < 6) {
          const destCenter = tileCenter(tp.dest.col, tp.dest.row);
          g.x = destCenter.x;
          g.y = destCenter.y;
          g.teleportCooldown = 1.6;
          g.lastDecisionTileKey = '';
        }
      }
    }
  }

  private checkGhostCollisions(): void {
    const frozen = (this.activePowerTimers.FREEZE ?? 0) > 0;
    const eatRadiusSq = 16 * 16;
    for (const id of GHOST_ORDER) {
      const g = this.ghosts[id];
      if (g.state === 'IN_HOUSE' || g.state === 'RETURNING_HOME' || g.state === 'EATEN') {
        continue;
      }

      const dx = this.pacman.x - g.x;
      const dy = this.pacman.y - g.y;
      if (dx * dx + dy * dy <= eatRadiusSq) {
        if (g.state === 'FRIGHTENED' || frozen) {
          const pts = getGhostComboPoints(this.ghostsEatenInChain);
          this.ghostsEatenInChain++;
          this.ghostsEatenRun++;
          this.addScore(pts);
          g.state = 'RETURNING_HOME';
          g.frightenedTimer = 0;
          g.invisibilityAlpha = 1;
          this.hitStopTimer = 0.22;
          this.spawnPopup(this.pacman.x, this.pacman.y - 4, `${pts}`, '#FEF08A', {
            duration: 0.8,
            isGhostBonus: true,
          });
          this.audio.playGhostEaten();
          this.emitEvent({
            type: 'ghost_eaten',
            x: g.x,
            y: g.y,
            color: GHOST_META[g.id].color,
          });
          if (!this.settings.reducedMotion) {
            this.shakeTimer = 0.14;
          }
          this.pushHud(true);
        } else {
          this.lives = Math.max(0, this.lives - 1);
          this.levelDeaths++;
          this.state = 'DYING';
          this.stateTimer = DYING_DURATION_SECONDS;
          this.deathProgress = 0;
          this.frightenedRemaining = 0;
          this.audio.playDeath();
          this.emitEvent({
            type: 'death',
            x: this.pacman.x,
            y: this.pacman.y,
            color: '#FDE047',
          });
          if (!this.settings.reducedMotion) {
            this.shakeTimer = 0.35;
          }
          this.pushHud(true);
          return;
        }
      }
    }
  }

  private completeCurrentLevel(challengeBonus: number): void {
    if (challengeBonus > 0) {
      this.addScore(challengeBonus);
      this.spawnPopup(this.pacman.x, this.pacman.y - 22, `BONUS +${challengeBonus}!`, '#FDE047');
    }

    this.state = 'LEVEL_COMPLETE';
    this.stateTimer = LEVEL_COMPLETE_DURATION_SECONDS;
    this.fruits = [];
    this.powerUpPickup = null;
    this.frightenedRemaining = 0;
    this.audio.playLevelComplete();
    this.emitEvent({
      type: 'level_complete',
      x: this.pacman.x,
      y: this.pacman.y,
      color: '#FACC15',
    });

    if (this.mode === 'ADVENTURE') {
      const stars =
        this.levelDeaths === 0 && this.fruitsCollectedLevel >= 1
          ? 3
          : this.levelDeaths <= 1
          ? 2
          : 1;
      const world = WORLD_THEMES[this.adventureDef.worldId];
      this.levelClearSummary = {
        mode: 'ADVENTURE',
        level: this.level,
        levelName: getCheeseLevelDisplayName(this.level, this.adventureDef.name),
        worldName: world.name,
        score: this.score,
        stars,
        fruitsCollected: this.fruitsCollectedLevel,
        challengeBonus,
        hasNextLevel: this.level < 30,
        isCampaignComplete: this.level >= 30,
      };
      this.callbacks.onAdventureLevelClear(this.levelClearSummary);
    }

    this.pushHud(true);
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

  private triggerGameOver(reason: 'lives' | 'timeout' | 'victory'): void {
    this.state = 'GAME_OVER';
    this.audio.playGameOver();
    const isNewBest = this.score > 0 && this.score >= this.highScore;
    this.summary = {
      mode: this.mode,
      score: this.score,
      level: this.level,
      pelletsCollected: this.pelletsCollectedRun,
      ghostsEaten: this.ghostsEatenRun,
      fruitsCollected: this.fruitsCollectedRun,
      isNewBest,
      reason,
    };
    this.pushHud(true);
    this.callbacks.onGameOver(this.summary);
  }

  private spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    options?: { duration?: number; isGhostBonus?: boolean },
  ): void {
    const duration = options?.duration ?? 1.0;
    this.popups.push({
      id: this.popupSeq++,
      x,
      y,
      text,
      color,
      life: duration,
      maxLife: duration,
      isGhostBonus: options?.isGhostBonus,
    });
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= (pop.isGhostBonus ? 30 : 18) * dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
      }
    }
  }

  private pushHud(force: boolean): void {
    if (!force && this.state === 'PAUSED') return;

    const world = WORLD_THEMES[this.adventureDef.worldId];
    const activePowerUps = (Object.keys(this.activePowerTimers) as PowerUpType[])
      .filter((k) => (this.activePowerTimers[k] ?? 0) > 0)
      .map((k) => ({
        type: k,
        shortLabel: POWERUP_CATALOG[k].shortLabel,
        label: POWERUP_CATALOG[k].label,
        remaining: this.activePowerTimers[k] ?? 0,
        duration: POWERUP_CATALOG[k].duration,
        color: POWERUP_CATALOG[k].color,
      }));

    let hintMessage: string | null = null;
    if (this.settings.showHints && this.state === 'PLAYING') {
      if (this.hintState.dangerGhostTile && this.hintState.safeDir) {
        hintMessage = `Pas op! Veilig: ${this.hintState.safeDir}`;
      } else if (this.challengePhase === 'CATCH_KING') {
        hintMessage = 'Vang de Fruit King!';
      } else if (this.hintState.routePath.length > 0) {
        hintMessage = 'Volg de gouden route naar het fruit';
      } else if (this.hintState.fruitHighlight) {
        hintMessage = 'Bonusfruit actief!';
      }
    }

    this.callbacks.onHudUpdate({
      state: this.state,
      mode: this.mode,
      score: this.score,
      highScore: this.highScore,
      level: this.level,
      levelName: getCheeseLevelDisplayName(
        this.level,
        this.mode === 'ADVENTURE' ? this.adventureDef.name : this.maze.name,
      ),
      worldId: this.mode === 'ADVENTURE' ? this.adventureDef.worldId : 1,
      worldName: this.mode === 'ADVENTURE' ? world.name : 'Cheese Castle',
      mechanic: this.mode === 'ADVENTURE' ? this.adventureDef.mechanic : 'classic',
      lives: this.lives,
      pelletsRemaining: Math.max(0, this.totalLevelPellets - this.pelletsCollectedLevel),
      totalPellets: this.totalLevelPellets,
      mazeName: getCheeseLevelDisplayName(this.level, this.maze.name),
      frightenedRemaining: this.frightenedRemaining,
      frightenedDuration: this.frightenedDuration,
      ghostMode: this.globalGhostMode,
      collectedFruits: [...this.collectedFruits],
      muted: this.settings.muted,
      summary: this.summary,
      levelClear: this.levelClearSummary,
      activeFruits: this.fruits
        .filter((f) => f.active)
        .map((f) => ({
          id: f.id,
          type: f.type,
          label: f.label,
          points: f.points,
          remaining: f.timer,
          state: f.state,
          isGolden: f.isGolden,
          isKing: f.isKing,
          shielded: f.shielded,
        })),
      extraLifeAwarded: this.extraLifeAwarded,
      comboCount: this.fruitCombo.getCount(),
      comboMultiplier: this.fruitCombo.getMultiplier(),
      comboRemaining: this.fruitCombo.getRemaining(),
      challengeKind: this.mode === 'ADVENTURE' ? this.adventureDef.challengeKind : 'NONE',
      challengeFruitsCollected: this.challengeFruitsCollected,
      challengeFruitsTarget: this.mode === 'ADVENTURE' ? this.adventureDef.challengeFruitTarget : 0,
      challengeTimerRemaining: this.challengeTimerRemaining,
      challengePhase: this.challengePhase,
      activePowerUps,
      hintMessage,
      movingWallsPhase: this.movingWallsPhase,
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

    ctx.fillStyle = this.settings.highContrast ? '#020617' : this.maze.floorTint;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle arcade floor texture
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

    this.drawIceOverlays(ctx);
    this.drawTeleporters(ctx);
    this.drawMazeWalls(ctx);
    this.drawMovingWalls(ctx);
    this.drawHintRoute(ctx);
    this.drawPellets(ctx);
    this.drawPowerUpPickup(ctx);
    this.drawFruits(ctx);

    if (this.state === 'DYING') {
      this.drawPacmanDeath(ctx);
    } else {
      this.drawGhosts(ctx);
      this.drawPacman(ctx);
      this.drawDirectionHints(ctx);
    }

    this.drawPopups(ctx);
    ctx.restore();
  }

  private drawIceOverlays(ctx: CanvasRenderingContext2D): void {
    const iceTiles = getIceTiles(this.maze);
    if (iceTiles.length === 0) return;
    ctx.save();
    for (const tile of iceTiles) {
      const x = tile.col * TILE_SIZE;
      const y = tile.row * TILE_SIZE;
      ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + TILE_SIZE - 4);
      ctx.lineTo(x + TILE_SIZE - 4, y + 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTeleporters(ctx: CanvasRenderingContext2D): void {
    if (this.maze.teleporters.length === 0) return;
    ctx.save();
    const spin = this.settings.reducedMotion ? 0 : this.elapsedTime * 3.5;

    for (const tp of this.maze.teleporters) {
      for (const node of [tp.a, tp.b]) {
        const c = tileCenter(node.col, node.row);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.fillStyle = `${tp.color}28`;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = tp.color;
        ctx.lineWidth = 2;
        ctx.rotate(spin);
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 1.45);
        ctx.stroke();

        ctx.rotate(-spin * 2);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, 0, Math.PI * 1.25);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawMovingWalls(ctx: CanvasRenderingContext2D): void {
    if (this.maze.movingWalls.length === 0) return;
    const warnBlink =
      this.movingWallsPhase === 'WARN' &&
      !this.settings.reducedMotion &&
      Math.floor(this.elapsedTime * 10) % 2 === 0;

    ctx.save();
    for (const mw of this.maze.movingWalls) {
      const closed = isActiveMovingWall(this.maze, mw.col, mw.row);
      const x = mw.col * TILE_SIZE;
      const y = mw.row * TILE_SIZE;

      if (closed) {
        ctx.fillStyle = warnBlink ? '#FACC15' : '#4D7C0F';
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeStyle = warnBlink ? '#FEF08A' : '#BEF264';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      } else {
        ctx.strokeStyle = warnBlink ? 'rgba(250, 204, 21, 0.85)' : 'rgba(163, 230, 53, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
        ctx.setLineDash([]);
      }
    }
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

  private drawHintRoute(ctx: CanvasRenderingContext2D): void {
    if (!this.settings.showHints || this.hintState.routePath.length === 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(this.pacman.x, this.pacman.y);
    for (let i = 0; i < this.hintState.routePath.length; i++) {
      const node = this.hintState.routePath[i];
      if (i > 0) {
        const prev = this.hintState.routePath[i - 1];
        if (Math.abs(node.col - prev.col) > 1) {
          const nc = tileCenter(node.col, node.row);
          ctx.moveTo(nc.x, nc.y);
          continue;
        }
      }
      const c = tileCenter(node.col, node.row);
      ctx.lineTo(c.x, c.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawPellets(ctx: CanvasRenderingContext2D): void {
    const pulse = this.settings.reducedMotion ? 1 : 0.78 + 0.28 * Math.sin(this.elapsedTime * 7);
    const hintPellet = this.hintState.nearestPowerPellet;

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
          ctx.arc(cx, cy, this.settings.highContrast ? 3 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          if (hintPellet && hintPellet.col === c && hintPellet.row === r) {
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, 10 * pulse, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = this.settings.highContrast ? '#FEF08A' : '#FFF7D6';
          if (!this.settings.reducedMotion) {
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 10 * pulse;
          }
          ctx.beginPath();
          ctx.arc(cx, cy, 6.1 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
    ctx.restore();
  }

  private drawPowerUpPickup(ctx: CanvasRenderingContext2D): void {
    if (!this.powerUpPickup || !this.powerUpPickup.active) return;
    const { x, y, type, timer } = this.powerUpPickup;
    if (timer < 3 && !this.settings.reducedMotion && Math.floor(timer * 8) % 2 === 0) return;

    const meta = POWERUP_CATALOG[type];
    const pulse = this.settings.reducedMotion ? 1 : 0.92 + 0.1 * Math.sin(this.elapsedTime * 6);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    if (!this.settings.reducedMotion) {
      ctx.shadowColor = meta.color;
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = '#050811';
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = meta.accent;
    ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.shortLabel, 0, 0.5);
    ctx.restore();
  }

  private drawFruits(ctx: CanvasRenderingContext2D): void {
    const magnetOn = (this.activePowerTimers.MAGNET ?? 0) > 0;

    for (const fruit of this.fruits) {
      if (!fruit.active) continue;
      const { x, y, type, color, accent, timer, isGolden, isKing, shielded, state } = fruit;

      if (
        !shielded &&
        timer < 2.5 &&
        !this.settings.reducedMotion &&
        Math.floor(timer * 8) % 2 === 0
      ) {
        continue;
      }

      // Draw magnet beam when pulling fruit
      if (magnetOn && !shielded) {
        ctx.save();
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(this.pacman.x, this.pacman.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(x, y);

      const scale = isKing ? 1.28 : 1;
      const spawnScale =
        state === 'SPAWNING'
          ? 0.5 + 0.5 * (1 - fruit.spawnTimer / 0.45)
          : 1;
      ctx.scale(scale * spawnScale, scale * spawnScale);

      // Hint glow ring when fruit highlight active
      if (this.hintState.fruitHighlight && !shielded) {
        const ring = this.settings.reducedMotion ? 13 : 12 + Math.sin(this.elapsedTime * 8) * 3;
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, ring, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Golden / Fleeing / Shielded aura
      if (shielded) {
        ctx.strokeStyle = '#38BDF8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (isGolden || state === 'FLEEING') {
        ctx.strokeStyle = isGolden ? 'rgba(250, 204, 21, 0.7)' : 'rgba(248, 113, 113, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!this.settings.reducedMotion) {
        ctx.shadowColor = color;
        ctx.shadowBlur = isGolden ? 14 : 8;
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
        case 'galaxian':
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(7, 5);
          ctx.lineTo(0, 1.5);
          ctx.lineTo(-7, 5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = accent;
          ctx.fillRect(-1.5, -3, 3, 6);
          break;
        case 'golden':
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(0, 1.5, 7.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF9C3';
          ctx.beginPath();
          ctx.arc(-2.4, -1, 2.1, 0, Math.PI * 2);
          ctx.fill();
          // Golden crown
          ctx.fillStyle = '#FDE047';
          ctx.beginPath();
          ctx.moveTo(-5.5, -5.5);
          ctx.lineTo(-4.5, -10.5);
          ctx.lineTo(-1.2, -7.2);
          ctx.lineTo(0, -11.5);
          ctx.lineTo(1.2, -7.2);
          ctx.lineTo(4.5, -10.5);
          ctx.lineTo(5.5, -5.5);
          ctx.closePath();
          ctx.fill();
          break;
        default:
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
  }

  private drawDirectionHints(ctx: CanvasRenderingContext2D): void {
    if (!this.settings.showHints || this.state !== 'PLAYING') return;

    const drawChevron = (dir: CardinalDirection, color: string, dist: number) => {
      const v = DIR_VECTOR[dir];
      const angle =
        dir === 'RIGHT' ? 0 : dir === 'DOWN' ? Math.PI / 2 : dir === 'LEFT' ? Math.PI : -Math.PI / 2;
      ctx.save();
      ctx.translate(this.pacman.x + v.dx * dist, this.pacman.y + v.dy * dist);
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(3, 0);
      ctx.lineTo(-4, 5);
      ctx.stroke();
      ctx.restore();
    };

    if (this.hintState.safeDir) {
      drawChevron(this.hintState.safeDir, '#4ADE80', 18);
    } else if (this.hintState.fruitHighlight && this.hintState.fruitArrowDir) {
      drawChevron(this.hintState.fruitArrowDir, '#FDE047', 19);
    }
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
    const speedBoost = (this.activePowerTimers.SPEED ?? 0) > 0;
    const powerActive = this.frightenedRemaining > 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle yellow glow aura around Pac-Man during power-up
    if (powerActive) {
      const pulse = this.settings.reducedMotion
        ? 1
        : 0.92 + 0.14 * Math.sin(this.elapsedTime * 10);
      const auraRadius = radius * 1.95 * pulse;
      const grad = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, auraRadius);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
      grad.addColorStop(0.55, 'rgba(250, 204, 21, 0.16)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(rotation);
    if (!this.settings.reducedMotion) {
      ctx.shadowColor = speedBoost
        ? '#38BDF8'
        : p.slidingOnIce
        ? '#67E8F9'
        : powerActive
        ? '#FEF08A'
        : '#FACC15';
      ctx.shadowBlur = speedBoost ? 16 : powerActive ? 18 : 10;
    }
    ctx.fillStyle = this.settings.highContrast ? '#FFEE00' : '#FFD400';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, mouth, Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();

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
    const frozen = (this.activePowerTimers.FREEZE ?? 0) > 0;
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
        ctx.globalAlpha = g.invisibilityAlpha;
        const r = 9.6;
        const bodyColor = frozen
          ? '#38BDF8'
          : isFrightened
          ? flash
            ? '#F8FAFC'
            : '#2563EB'
          : this.settings.highContrast
          ? meta.highContrastColor
          : meta.color;

        ctx.fillStyle = bodyColor;
        if (!this.settings.reducedMotion) {
          ctx.shadowColor = frozen ? '#BAE6FD' : isFrightened ? '#60A5FA' : bodyColor;
          ctx.shadowBlur = 6;
        }

        const wave =
          this.settings.reducedMotion || frozen
            ? 0
            : Math.sin(this.elapsedTime * 14 + g.bobPhase) * 1.6;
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
        ctx.globalAlpha = 1;
      }

      if (isFrightened || frozen) {
        const dotColor = frozen ? '#E0F2FE' : flash ? '#EF4444' : '#FEF08A';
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

        if (this.settings.highContrast && !isEyesOnly) {
          ctx.fillStyle = '#020617';
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.badge, 0, 5);
        }
      }

      if (frozen && !isEyesOnly) {
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-10.5, -10.5, 21, 21);
      }

      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const pop of this.popups) {
      const progress = Math.min(1, Math.max(0, 1 - pop.life / pop.maxLife));
      if (pop.isGhostBonus) {
        // Scale up quickly on spawn, settle slightly, glow brightly, then fade out over 800ms
        const scale =
          this.settings.reducedMotion
            ? 1.08
            : progress < 0.22
            ? 0.9 + (progress / 0.22) * 0.42
            : 1.32 - ((progress - 0.22) / 0.78) * 0.24;
        const alpha = progress < 0.45 ? 1 : Math.max(0, 1 - (progress - 0.45) / 0.55);

        ctx.save();
        ctx.translate(pop.x, pop.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        ctx.font = '800 14px "JetBrains Mono", monospace';
        if (!this.settings.reducedMotion) {
          ctx.shadowColor = '#FACC15';
          ctx.shadowBlur = 12 * (1 - progress * 0.5);
        }
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#020617';
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      } else {
        const alpha = Math.max(0, pop.life / pop.maxLife);
        ctx.globalAlpha = alpha;
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.fillStyle = '#020617';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
    }

    ctx.restore();
  }
}
