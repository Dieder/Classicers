import { BlockDropAudio } from './audio';
import { getAdventureLevel, WORLD_THEMES } from './levels';
import {
  applyPresetTiles,
  clearLinesAndResolveChains,
  cloneBoard,
  computeLineClearScore,
  computeSmartHint,
  createEmptyBoard,
  detectTSpin,
  drawFromBag,
  freezeRandomNormalCells,
  getChainBonusScore,
  getFullLineIndices,
  getGhostPieceY,
  getGravityIntervalMs,
  getPieceCells,
  getTimeAttackBonusSeconds,
  isBoardEmpty,
  isValidPosition,
  lockPieceToBoard,
  nextRand,
  pushGarbageRow,
  resolveExplosionQueue,
  spawnPiece,
  triggerAdjacentSpecialsOnLock,
  tryMovePiece,
  tryRotatePiece,
} from './logic';
import {
  buildQuickPlayConfig,
  evaluateAdaptiveProgress,
  getDiscoveryTipForLevel,
  getOptimalClearColumn,
  getOptimalClearRow,
  shouldAutoActivatePowerUp,
} from './quickPlay';
import {
  clearSavedRun,
  getBestScoreAcrossModes,
  loadAdventureProgress,
  loadHighScores,
  loadSavedRun,
  loadSettings,
  loadStats,
  markDiscoveryTipSeen,
  recordAdventureLevelClear,
  recordHighScore,
  saveAdventureProgress,
  saveRunState,
  updateStats,
} from './storage';
import {
  BOARD_COLS,
  BOARD_HIDDEN_ROWS,
  BOARD_VISIBLE_ROWS,
  DIFFICULTY_CONFIGS,
  FIXED_STEP_MS,
  LINE_CLEAR_ANIM_MS,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  MODE_CONFIGS,
  PIECE_COLORS,
  SPRINT_TARGET_LINES,
  SPECIAL_COLORS,
  TETROMINO_SHAPES,
  TIME_ATTACK_CAP_SEC,
  TIME_ATTACK_START_SEC,
  type ActivePiece,
  type AdventureLevel,
  type BlockDropDifficulty,
  type BlockDropMode,
  type BlockDropSettings,
  type Board,
  type ExplosionEvent,
  type GameHudState,
  type MissionProgress,
  type MissionSpec,
  type PlacementHint,
  type PowerUpKind,
  type SavedRunState,
  type SpecialBlockKind,
  type TetrominoKind,
  type UndoSnapshot,
  type WorldId,
} from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Snowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

const LOGICAL_WIDTH = 560;
const LOGICAL_HEIGHT = 640;
const CELL = 30;
const BOARD_X = 130;
const BOARD_Y = 20;

const ALL_POWERUPS: readonly PowerUpKind[] = [
  'FREEZE_TIME',
  'SLOW_MOTION',
  'MEGA_BOMB',
  'CLEAR_ROW',
  'CLEAR_COLUMN',
  'SHIELD',
  'SCORE_BOOST',
  'BLOCK_SWAP',
];

function emptyPowerUps(): Record<PowerUpKind, number> {
  return {
    FREEZE_TIME: 0,
    SLOW_MOTION: 0,
    MEGA_BOMB: 0,
    CLEAR_ROW: 0,
    CLEAR_COLUMN: 0,
    SHIELD: 0,
    SCORE_BOOST: 0,
    BLOCK_SWAP: 0,
  };
}

export class BlockDropEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio = new BlockDropAudio();
  private onHudUpdate: (hud: GameHudState) => void;
  private onRunComplete?: (info: {
    score: number;
    lines: number;
    level: number;
    mode: BlockDropMode;
    difficulty: BlockDropDifficulty;
    victory: boolean;
  }) => void;

  private rafId: number | null = null;
  private lastTs = 0;
  private accumulator = 0;
  private lastHudEmit = 0;

  private settings: BlockDropSettings = loadSettings();
  private phase: GameHudState['phase'] = 'MENU';
  private mode: BlockDropMode = this.settings.lastMode;
  private difficulty: BlockDropDifficulty = this.settings.lastDifficulty;
  private adventureLevelId = 1;
  private currentAdvLevel: AdventureLevel = getAdventureLevel(1);

  private board: Board = createEmptyBoard();
  private active: ActivePiece = spawnPiece('T');
  private hold: TetrominoKind | null = null;
  private canHold = true;
  private bag: TetrominoKind[] = [];
  private nextQueue: TetrominoKind[] = [];
  private rngState = (Date.now() >>> 0) || 1234567;

  private score = 0;
  private lines = 0;
  private level = 1;
  private combo = -1;
  private maxComboRun = 0;
  private backToBack = false;
  private elapsedSec = 0;
  private timeRemainingSec = TIME_ATTACK_START_SEC;
  private piecesUsed = 0;
  private spawnCounter = 0;
  private doublesCount = 0;
  private triplesCount = 0;
  private bombsTriggered = 0;
  private explosionCellsDestroyed = 0;
  private chainsCount = 0;
  private chains3Count = 0;
  private maxThawedInOneExplosion = 0;
  private frozenLinesCleared = 0;
  private frozenDestroyed = 0;
  private explosionsCount = 0;
  private maxChain = 0;
  private thawedCount = 0;
  private stoneDestroyed = 0;
  private fireCleared = 0;
  private electricCleared = 0;
  private tetrisCount = 0;
  private tSpinCount = 0;
  private perfectClears = 0;
  private bossHp = 0;
  private bossMaxHp = 0;
  private bossPhase: 1 | 2 | 3 = 1;
  private worldComplete = false;
  private introBombShown = false;
  private starsThisRun = 0;
  private resultReason = '';
  private victory = false;

  private gravityAccumMs = 0;
  private lockAccumMs = 0;
  private lockResets = 0;
  private isGrounded = false;
  private clearingRows: number[] = [];
  private lineClearTimerMs = 0;
  private lavaAccumSec = 0;
  private snowstormAccumSec = 0;
  private bossAttackAccumSec = 0;
  private freezePulseSecLeft = 0;
  private lastSurvivalBonusBucket = 0;
  private windAccumSec = 0;
  private pulseClockSec = 0;

  private freezeSecLeft = 0;
  private slowMoSecLeft = 0;
  private scoreBoostSecLeft = 0;
  private shieldActive = false;
  private powerUps: Record<PowerUpKind, number> = emptyPowerUps();
  private nextMilestoneScore = 3000;

  private undoStack: UndoSnapshot[] = [];

  // Auto-hint state (3 stages: 8s subtle / 15s position / 25s explanation)
  private idleSinceMoveSec = 0;
  private currentHint: PlacementHint | null = null;
  private hintStage: 0 | 1 | 2 | 3 = 0;
  private hintOffsetSec = 0;
  private speedBiasMult = 1.0;
  private hintsUsedThisRun = 0;
  private hintLevel: 1 | 2 | 3 | 4 = 1;

  // Input DAS/ARR
  private leftHeld = false;
  private rightHeld = false;
  private downHeld = false;
  private dasTimerMs = 0;
  private arrTimerMs = 0;
  private moveDir: -1 | 0 | 1 = 0;

  // VFX
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];
  private snowflakes: Snowflake[] = [];
  private shakeTimerMs = 0;
  private shakeMagnitude = 0;
  private flashAlpha = 0;
  private statusBanner: string | null = null;
  private bannerTimerSec = 0;
  private discoveryToast: string | null = null;
  private discoveryTimerSec = 0;
  private lastPowerUpToast: string | null = null;
  private powerUpToastTimerSec = 0;
  private lastCallout: string | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (hud: GameHudState) => void,
    onRunComplete?: (info: {
      score: number;
      lines: number;
      level: number;
      mode: BlockDropMode;
      difficulty: BlockDropDifficulty;
      victory: boolean;
    }) => void,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;
    this.onRunComplete = onRunComplete;

    this.audio.configure(this.settings);
    this.configureCanvasDpr();
    this.fillNextQueue();
    this.render();
    this.emitHud(true);
    this.startLoop();
  }

  private configureCanvasDpr(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
    this.canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public handleResize(): void {
    this.configureCanvasDpr();
    this.render();
  }

  public updateSettings(next: BlockDropSettings): void {
    this.settings = { ...next };
    this.audio.configure(this.settings);
    if (!this.settings.autoHintEnabled && this.currentHint) {
      this.currentHint = null;
      this.hintStage = 0;
    }
    if (this.phase === 'PLAYING' && !this.settings.muted && this.settings.musicVolume > 0) {
      this.audio.startMusic();
    } else if (this.settings.muted || this.settings.musicVolume <= 0) {
      this.audio.stopMusic();
    }
    this.emitHud(true);
  }

  public setModeAndDifficulty(mode: BlockDropMode, difficulty: BlockDropDifficulty, levelId = 1): void {
    this.mode = mode;
    this.difficulty = difficulty;
    this.adventureLevelId = Math.max(1, Math.min(30, levelId));
    this.currentAdvLevel = getAdventureLevel(this.adventureLevelId);
    this.emitHud(true);
  }

  public startNewGame(opts?: {
    mode?: BlockDropMode;
    difficulty?: BlockDropDifficulty;
    adventureLevelId?: number;
  }): void {
    if (opts?.mode) this.mode = opts.mode;
    if (opts?.difficulty) this.difficulty = opts.difficulty;
    if (opts?.adventureLevelId) {
      this.adventureLevelId = Math.max(1, Math.min(30, opts.adventureLevelId));
    }
    this.currentAdvLevel = getAdventureLevel(this.adventureLevelId);
    clearSavedRun();

    this.rngState =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.seed
        ? this.currentAdvLevel.seed >>> 0
        : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.bag = [];
    this.nextQueue =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.introSequence
        ? [...this.currentAdvLevel.introSequence]
        : [];
    this.hold = null;
    this.canHold = true;
    this.undoStack = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.clearingRows = [];
    this.lineClearTimerMs = 0;

    this.score = 0;
    this.lines = 0;
    this.level = this.mode === 'ADVENTURE' ? this.currentAdvLevel.startLevel : 1;
    this.combo = -1;
    this.maxComboRun = 0;
    this.backToBack = false;
    this.elapsedSec = 0;
    this.timeRemainingSec =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.timeLimitSec
        ? this.currentAdvLevel.timeLimitSec
        : TIME_ATTACK_START_SEC;
    this.piecesUsed = 0;
    this.spawnCounter = 0;
    this.doublesCount = 0;
    this.triplesCount = 0;
    this.bombsTriggered = 0;
    this.explosionCellsDestroyed = 0;
    this.chainsCount = 0;
    this.chains3Count = 0;
    this.maxThawedInOneExplosion = 0;
    this.frozenLinesCleared = 0;
    this.frozenDestroyed = 0;
    this.explosionsCount = 0;
    this.maxChain = 0;
    this.thawedCount = 0;
    this.stoneDestroyed = 0;
    this.fireCleared = 0;
    this.electricCleared = 0;
    this.tetrisCount = 0;
    this.tSpinCount = 0;
    this.perfectClears = 0;
    this.worldComplete = false;
    this.introBombShown = false;
    this.starsThisRun = 0;
    this.resultReason = '';
    this.victory = false;

    this.bossMaxHp = this.mode === 'ADVENTURE' && this.currentAdvLevel.isBoss
      ? (this.currentAdvLevel.bossMaxHp ?? 100)
      : 0;
    this.bossHp = this.bossMaxHp;
    this.bossPhase = 1;

    const advProg = loadAdventureProgress();
    const qp = buildQuickPlayConfig(advProg, this.settings, this.mode, this.adventureLevelId);
    if (!opts?.difficulty) {
      this.difficulty = qp.difficulty;
    }
    this.hintOffsetSec = qp.hintOffsetSec;
    this.speedBiasMult = qp.speedMultiplierBias;
    this.hintsUsedThisRun = 0;
    this.hintStage = 0;
    this.currentHint = null;
    this.lastPowerUpToast = null;
    this.powerUpToastTimerSec = 0;
    this.discoveryToast = null;
    this.discoveryTimerSec = 0;

    // Show concise contextual discovery tip ONLY once during gameplay (never pre-game screen)
    if (this.mode === 'ADVENTURE') {
      const tip = getDiscoveryTipForLevel(this.adventureLevelId);
      if (tip && !advProg.seenTips.includes(this.adventureLevelId)) {
        this.discoveryToast = tip;
        this.discoveryTimerSec = 6.0;
        markDiscoveryTipSeen(this.adventureLevelId);
      }
    }

    this.freezeSecLeft = 0;
    this.slowMoSecLeft = 0;
    this.scoreBoostSecLeft = 0;
    this.freezePulseSecLeft = 0;
    this.shieldActive = false;
    this.powerUps = emptyPowerUps();
    this.nextMilestoneScore = 3000;

    // Keep starter Block Swap handy on Boss levels; Shield activates automatically!
    if (MODE_CONFIGS[this.mode].allowPowerUps) {
      if (this.mode === 'ADVENTURE' && this.currentAdvLevel.isBoss) {
        this.shieldActive = true;
        this.powerUps.BLOCK_SWAP = 1;
        this.showPowerUpToast('Schild actief · 1× Wissel klaar');
      } else if (this.mode === 'EXPLOSIVE') {
        this.slowMoSecLeft = 10;
        this.powerUps.BLOCK_SWAP = 1;
      } else if (this.mode === 'ADVENTURE' && this.adventureLevelId >= 3) {
        this.powerUps.BLOCK_SWAP = 1;
      }
    }

    this.board = createEmptyBoard();
    if (this.mode === 'ADVENTURE') {
      this.board = applyPresetTiles(this.board, this.currentAdvLevel.presetTiles);
      this.showBanner(`Wereld ${this.currentAdvLevel.world} · ${this.currentAdvLevel.name}`, 2.5);
    } else if (this.mode === 'EXPLOSIVE') {
      this.board = applyPresetTiles(this.board, [
        { col: 2, visRow: 19, special: 'BOMB' },
        { col: 5, visRow: 19, special: 'LINE_BOMB' },
        { col: 7, visRow: 19, special: 'BOMB' },
      ]);
      this.showBanner('Explosive Mode', 2.0);
    } else {
      this.showBanner(MODE_CONFIGS[this.mode].label, 1.8);
    }

    // Initialize snowflakes for Snowstorm / Frozen World
    this.snowflakes = [];
    if (this.mode === 'ADVENTURE' && (this.currentAdvLevel.snowstormIntervalSec || this.currentAdvLevel.world === 2)) {
      const flakeCount = this.currentAdvLevel.snowstormIntervalSec ? 42 : 18;
      for (let i = 0; i < flakeCount; i++) {
        this.snowflakes.push({
          x: Math.random() * LOGICAL_WIDTH,
          y: Math.random() * LOGICAL_HEIGHT,
          vx: this.currentAdvLevel.snowstormIntervalSec ? -18 - Math.random() * 24 : -4 - Math.random() * 8,
          vy: this.currentAdvLevel.snowstormIntervalSec ? 38 + Math.random() * 48 : 16 + Math.random() * 22,
          r: 1.5 + Math.random() * 2.2,
          alpha: 0.25 + Math.random() * 0.45,
        });
      }
    }

    this.lavaAccumSec = 0;
    this.snowstormAccumSec = 0;
    this.bossAttackAccumSec = 0;
    this.lastSurvivalBonusBucket = 0;
    this.windAccumSec = 0;
    this.pulseClockSec = 0;
    this.idleSinceMoveSec = 0;
    this.currentHint = null;
    this.lastCallout = null;

    this.fillNextQueue();
    this.spawnNextPiece();
    this.phase = 'PLAYING';
    this.audio.startMusic();
    this.emitHud(true);
  }

  public resumeSavedRun(): boolean {
    const saved = loadSavedRun();
    if (!saved) return false;
    this.mode = saved.mode;
    this.difficulty = saved.difficulty;
    this.adventureLevelId = saved.adventureLevelId;
    this.currentAdvLevel = getAdventureLevel(saved.adventureLevelId);
    this.board = cloneBoard(saved.board);
    this.active = { ...saved.active };
    this.hold = saved.hold;
    this.canHold = saved.canHold;
    this.bag = [...saved.bag];
    this.nextQueue = [...saved.nextQueue];
    this.rngState = saved.rngState;
    this.score = saved.score;
    this.lines = saved.lines;
    this.level = saved.level;
    this.combo = saved.combo;
    this.backToBack = saved.backToBack;
    this.elapsedSec = saved.elapsedSec;
    this.timeRemainingSec = saved.timeRemainingSec;
    this.piecesUsed = saved.piecesUsed;
    this.explosionsCount = saved.explosionsCount;
    this.maxChain = saved.maxChain;
    this.thawedCount = saved.thawedCount;
    this.stoneDestroyed = saved.stoneDestroyed;
    this.fireCleared = saved.fireCleared;
    this.electricCleared = saved.electricCleared;
    this.tetrisCount = saved.tetrisCount;
    this.tSpinCount = saved.tSpinCount;
    this.perfectClears = saved.perfectClears;
    this.bossHp = saved.bossHp;
    this.bossMaxHp = this.currentAdvLevel.isBoss ? (this.currentAdvLevel.bossMaxHp ?? 120) : 0;
    this.powerUps = { ...emptyPowerUps(), ...saved.powerUps };
    this.shieldActive = saved.shieldActive;
    this.clearingRows = [];
    this.lineClearTimerMs = 0;
    this.gravityAccumMs = 0;
    this.lockAccumMs = 0;
    this.lockResets = 0;
    this.isGrounded = false;
    this.idleSinceMoveSec = 0;
    this.currentHint = null;
    this.phase = 'PLAYING';
    this.audio.startMusic();
    this.showBanner('Spel hervat', 1.5);
    this.emitHud(true);
    return true;
  }

  public persistCurrentRun(): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    const payload: SavedRunState = {
      version: 1,
      savedAt: new Date().toISOString(),
      mode: this.mode,
      difficulty: this.difficulty,
      adventureLevelId: this.adventureLevelId,
      board: cloneBoard(this.board),
      active: { ...this.active },
      hold: this.hold,
      canHold: this.canHold,
      bag: [...this.bag],
      nextQueue: [...this.nextQueue],
      rngState: this.rngState,
      score: this.score,
      lines: this.lines,
      level: this.level,
      combo: this.combo,
      backToBack: this.backToBack,
      elapsedSec: this.elapsedSec,
      timeRemainingSec: this.timeRemainingSec,
      piecesUsed: this.piecesUsed,
      explosionsCount: this.explosionsCount,
      maxChain: this.maxChain,
      thawedCount: this.thawedCount,
      stoneDestroyed: this.stoneDestroyed,
      fireCleared: this.fireCleared,
      electricCleared: this.electricCleared,
      tetrisCount: this.tetrisCount,
      tSpinCount: this.tSpinCount,
      perfectClears: this.perfectClears,
      bossHp: this.bossHp,
      powerUps: { ...this.powerUps },
      shieldActive: this.shieldActive,
    };
    saveRunState(payload);
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.persistCurrentRun();
      this.audio.stopMusic();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTs = performance.now();
      this.audio.startMusic();
      this.emitHud(true);
    }
  }

  public returnToMenu(): void {
    if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
      this.persistCurrentRun();
    }
    this.phase = 'MENU';
    this.audio.stopMusic();
    this.emitHud(true);
  }

  public requestManualHint(): void {
    if (this.phase !== 'PLAYING') return;
    if (!MODE_CONFIGS[this.mode].allowHints || !DIFFICULTY_CONFIGS[this.difficulty].hintAllowed) {
      this.showBanner('Hints uit in Expert modus', 1.4);
      return;
    }
    const nextLvl = this.currentHint ? (Math.min(3, this.currentHint.level + 1) as 1 | 2 | 3) : 2;
    this.currentHint = computeSmartHint(this.board, this.active, nextLvl);
    this.hintLevel = nextLvl;
    this.hintStage = nextLvl === 3 ? 3 : 2;
    this.hintsUsedThisRun++;
    this.audio.playHint();
    if (this.currentHint) {
      this.showBanner(`Hint: ${this.currentHint.reason}`, 2.4);
    }
    this.emitHud(true);
  }

  public performUndo(): void {
    if (this.phase !== 'PLAYING' || !MODE_CONFIGS[this.mode].allowUndo || this.undoStack.length === 0) {
      return;
    }
    const snap = this.undoStack.pop()!;
    this.board = cloneBoard(snap.board);
    this.active = { ...snap.active };
    this.hold = snap.hold;
    this.canHold = snap.canHold;
    this.bag = [...snap.bag];
    this.nextQueue = [...snap.nextQueue];
    this.rngState = snap.rngState;
    this.score = snap.score;
    this.lines = snap.lines;
    this.combo = snap.combo;
    this.backToBack = snap.backToBack;
    this.piecesUsed = snap.piecesUsed;
    this.isGrounded = false;
    this.lockAccumMs = 0;
    this.lockResets = 0;
    this.currentHint = null;
    this.audio.playHold();
    this.showBanner('Stap ongedaan gemaakt', 1.2);
    this.emitHud(true);
  }

  public usePowerUp(kind: PowerUpKind): void {
    if (this.phase !== 'PLAYING' || !MODE_CONFIGS[this.mode].allowPowerUps) return;
    if ((this.powerUps[kind] ?? 0) <= 0) return;

    this.powerUps[kind]--;
    this.audio.playPowerUp();

    switch (kind) {
      case 'FREEZE_TIME':
        this.freezeSecLeft = Math.max(this.freezeSecLeft, 10);
        this.showBanner('Tijd bevroren · 10s', 1.8);
        break;
      case 'SLOW_MOTION':
        this.slowMoSecLeft = Math.max(this.slowMoSecLeft, 15);
        this.showBanner('Slow Motion · 15s', 1.8);
        break;
      case 'SHIELD':
        this.shieldActive = true;
        this.showBanner('Schild actief', 1.8);
        break;
      case 'SCORE_BOOST':
        this.scoreBoostSecLeft = Math.max(this.scoreBoostSecLeft, 20);
        this.showBanner('Score 2× · 20s', 1.8);
        break;
      case 'BLOCK_SWAP': {
        this.fillNextQueue();
        const nextKind = this.nextQueue.shift()!;
        this.active = spawnPiece(nextKind, this.rollSpecialBlock());
        this.fillNextQueue();
        this.currentHint = null;
        this.showBanner('Stuk gewisseld', 1.4);
        break;
      }
      case 'MEGA_BOMB': {
        const cx = Math.max(0, Math.min(BOARD_COLS - 1, this.active.x + 1));
        const cy = Math.max(BOARD_HIDDEN_ROWS, Math.min(BOARD_VISIBLE_ROWS + BOARD_HIDDEN_ROWS - 1, getGhostPieceY(this.board, this.active) + 1));
        const res = resolveExplosionQueue(this.board, [
          { x: cx, y: cy, radius: 2, kind: 'MEGA_BOMB', chainDepth: 1 },
        ]);
        this.applyExplosionFeedback(res);
        this.showBanner('MEGA BOMB!', 1.6);
        break;
      }
      case 'CLEAR_ROW': {
        const targetRow = getOptimalClearRow(this.board);
        if (targetRow >= 0) {
          const res = resolveExplosionQueue(this.board, [
            { x: 4, y: targetRow, radius: 0, kind: 'LINE_BOMB', chainDepth: 1 },
          ]);
          this.applyExplosionFeedback(res);
          this.board.splice(targetRow, 1);
          this.board.unshift(Array(BOARD_COLS).fill(null));
          this.lines++;
          this.showBanner('Beste rij vernietigd!', 1.6);
        }
        break;
      }
      case 'CLEAR_COLUMN': {
        const col = getOptimalClearColumn(this.board);
        const res = resolveExplosionQueue(this.board, [
          { x: col, y: BOARD_HIDDEN_ROWS + 10, radius: 0, kind: 'COLUMN_BOMB', chainDepth: 1 },
        ]);
        this.applyExplosionFeedback(res);
        this.showBanner('Beste kolom vernietigd!', 1.6);
        break;
      }
    }

    this.checkAdventureCompletion();
    this.emitHud(true);
  }

  // ---------- Input Handling ----------
  public setKeyState(code: string, down: boolean): void {
    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.leftHeld = down;
      if (down) {
        this.moveDir = -1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
        this.moveHorizontal(-1);
      } else {
        this.moveDir = this.rightHeld ? 1 : 0;
      }
      return;
    }
    if (code === 'ArrowRight' || code === 'KeyD') {
      this.rightHeld = down;
      if (down) {
        this.moveDir = 1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
        this.moveHorizontal(1);
      } else {
        this.moveDir = this.leftHeld ? -1 : 0;
      }
      return;
    }
    if (code === 'ArrowDown' || code === 'KeyS') {
      this.downHeld = down;
      return;
    }
    if (!down) return;

    if (code === 'ArrowUp' || code === 'KeyX') this.rotate(1);
    else if (code === 'KeyZ') this.rotate(-1);
    else if (code === 'Space') this.hardDrop();
    else if (code === 'KeyC') this.holdPiece();
    else if (code === 'KeyH') this.requestManualHint();
    else if (code === 'KeyU') this.performUndo();
    else if (code.startsWith('Digit')) {
      const idx = Number(code.replace('Digit', '')) - 1;
      if (idx >= 0 && idx < ALL_POWERUPS.length) {
        this.usePowerUp(ALL_POWERUPS[idx]);
      }
    }
  }

  private clearHintOnAction(): void {
    this.idleSinceMoveSec = 0;
    if (this.currentHint || this.hintStage > 0) {
      this.currentHint = null;
      this.hintStage = 0;
    }
  }

  public moveHorizontal(dx: -1 | 1): void {
    if (this.phase !== 'PLAYING' || this.clearingRows.length > 0) return;
    const moved = tryMovePiece(this.board, this.active, dx, 0);
    if (moved) {
      this.active = moved;
      this.clearHintOnAction();
      this.audio.playMove();
      if (this.isGrounded && this.lockResets < MAX_LOCK_RESETS) {
        this.lockAccumMs = 0;
        this.lockResets++;
      }
      this.emitHud();
    }
  }

  public rotate(dir: 1 | -1): void {
    if (this.phase !== 'PLAYING' || this.clearingRows.length > 0) return;
    const rotated = tryRotatePiece(this.board, this.active, dir);
    if (rotated) {
      this.active = rotated;
      this.clearHintOnAction();
      this.audio.playRotate();
      if (this.isGrounded && this.lockResets < MAX_LOCK_RESETS) {
        this.lockAccumMs = 0;
        this.lockResets++;
      }
      this.emitHud();
    }
  }

  public softDropStep(): void {
    if (this.phase !== 'PLAYING' || this.clearingRows.length > 0) return;
    const moved = tryMovePiece(this.board, this.active, 0, 1);
    if (moved) {
      this.active = moved;
      this.clearHintOnAction();
      this.score += 1;
      this.gravityAccumMs = 0;
      this.audio.playSoftDrop();
      this.emitHud();
    }
  }

  public hardDrop(): void {
    if (this.phase !== 'PLAYING' || this.clearingRows.length > 0) return;
    this.clearHintOnAction();
    const ghostY = getGhostPieceY(this.board, this.active);
    const dist = Math.max(0, ghostY - this.active.y);
    this.active = { ...this.active, y: ghostY };
    this.score += dist * 2;
    this.audio.playHardDrop();
    this.triggerShake(2.5, 90);
    this.lockCurrentPiece();
  }

  public holdPiece(): void {
    if (this.phase !== 'PLAYING' || !this.canHold || this.clearingRows.length > 0) return;
    const prevHold = this.hold;
    this.hold = this.active.kind;
    this.canHold = false;
    if (prevHold) {
      this.active = spawnPiece(prevHold);
    } else {
      this.spawnNextPiece();
    }
    this.lockAccumMs = 0;
    this.lockResets = 0;
    this.isGrounded = false;
    this.clearHintOnAction();
    this.audio.playHold();
    this.emitHud(true);
  }

  // ---------- Loop & Simulation ----------
  private startLoop(): void {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const dtMs = Math.min(80, Math.max(0, ts - this.lastTs));
      this.lastTs = ts;
      this.accumulator += dtMs;
      while (this.accumulator >= FIXED_STEP_MS) {
        this.step(FIXED_STEP_MS);
        this.accumulator -= FIXED_STEP_MS;
      }
      this.render();
      if (ts - this.lastHudEmit >= 85) {
        this.emitHud();
        this.lastHudEmit = ts;
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private step(dtMs: number): void {
    const dtSec = dtMs / 1000;

    // Update particles/VFX even on result screen
    this.updateVfx(dtMs, dtSec);

    if (this.bannerTimerSec > 0) {
      this.bannerTimerSec -= dtSec;
      if (this.bannerTimerSec <= 0) this.statusBanner = null;
    }
    if (this.discoveryTimerSec > 0) {
      this.discoveryTimerSec -= dtSec;
      if (this.discoveryTimerSec <= 0) this.discoveryToast = null;
    }
    if (this.powerUpToastTimerSec > 0) {
      this.powerUpToastTimerSec -= dtSec;
      if (this.powerUpToastTimerSec <= 0) this.lastPowerUpToast = null;
    }

    if (this.phase !== 'PLAYING') return;

    // Timers
    this.elapsedSec += dtSec;
    this.pulseClockSec += dtSec;
    if (this.slowMoSecLeft > 0) this.slowMoSecLeft = Math.max(0, this.slowMoSecLeft - dtSec);
    if (this.scoreBoostSecLeft > 0) this.scoreBoostSecLeft = Math.max(0, this.scoreBoostSecLeft - dtSec);

    if (this.freezeSecLeft > 0) {
      this.freezeSecLeft = Math.max(0, this.freezeSecLeft - dtSec);
    } else if (this.mode === 'TIME_ATTACK' || (this.mode === 'ADVENTURE' && this.currentAdvLevel.timeLimitSec)) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dtSec);
      if (this.timeRemainingSec <= 0) {
        this.finishRun(false, 'Tijd is om!');
        return;
      }
    }

    // Adventure survive mission check
    if (
      this.mode === 'ADVENTURE' &&
      this.currentAdvLevel.primaryMission.type === 'SURVIVE_SECONDS' &&
      this.elapsedSec >= this.currentAdvLevel.primaryMission.target
    ) {
      this.finishRun(true, 'Overleefd!');
      return;
    }

    // Line clear animation pause
    if (this.clearingRows.length > 0) {
      this.lineClearTimerMs -= dtMs;
      if (this.lineClearTimerMs <= 0) {
        this.finalizeLineClear();
      }
      return;
    }

    // DAS/ARR horizontal repeat
    if (this.moveDir !== 0) {
      this.dasTimerMs += dtMs;
      if (this.dasTimerMs >= 160) {
        this.arrTimerMs += dtMs;
        while (this.arrTimerMs >= 42) {
          this.arrTimerMs -= 42;
          this.moveHorizontal(this.moveDir);
        }
      }
    }

    // Lava rising in Survival or Fire World Adventure levels
    const lavaInterval =
      this.mode === 'SURVIVAL'
        ? Math.max(12, 26 - Math.floor(this.elapsedSec / 35) * 2)
        : this.mode === 'ADVENTURE'
          ? this.currentAdvLevel.lavaIntervalSec
          : undefined;
    if (lavaInterval && this.freezeSecLeft <= 0) {
      this.lavaAccumSec += dtSec;
      if (this.lavaAccumSec >= lavaInterval) {
        this.lavaAccumSec = 0;
        const rnd = nextRand(this.rngState);
        this.rngState = rnd.state;
        const holeCol = Math.floor(rnd.value * BOARD_COLS);
        const sp: SpecialBlockKind | undefined = this.mode === 'ADVENTURE' && this.currentAdvLevel.world === 3 ? 'FIRE' : 'BOMB';
        const pushed = pushGarbageRow(this.board, holeCol, sp);
        this.board = pushed.board;
        this.triggerShake(4, 150);
        this.showBanner('Lava stijgt!', 1.2);
        if (pushed.overflowed) {
          this.handleOverflow();
          return;
        }
      }
    }

    // Level 9 survival score bonus every 30s (+500)
    if (this.mode === 'ADVENTURE' && this.currentAdvLevel.snowstormIntervalSec) {
      const bucket = Math.floor(this.elapsedSec / 30);
      if (bucket > this.lastSurvivalBonusBucket) {
        this.lastSurvivalBonusBucket = bucket;
        this.score += 500;
        this.spawnText(4, 5, '+500 Overleefd!', '#7DD3FC');
      }
    }

    // Level 9 Snowstorm: freeze 2 valid normal locked blocks every 20s
    if (this.mode === 'ADVENTURE' && this.currentAdvLevel.snowstormIntervalSec && this.freezeSecLeft <= 0) {
      this.snowstormAccumSec += dtSec;
      if (this.snowstormAccumSec >= this.currentAdvLevel.snowstormIntervalSec) {
        this.snowstormAccumSec = 0;
        const fr = freezeRandomNormalCells(this.board, 2, this.rngState);
        this.board = fr.board;
        this.rngState = fr.state;
        if (fr.frozenCount > 0) {
          this.showBanner(`Sneeuwstorm: ${fr.frozenCount} blokken bevroren!`, 1.8);
          for (const pt of fr.positions) {
            this.spawnParticles(pt.x, pt.y, '#7DD3FC', 6);
          }
        }
      }
    }

    // Level 10 Ice Boss 3-phase periodic attacks (never instant Game Over)
    if (this.mode === 'ADVENTURE' && this.currentAdvLevel.isBoss && this.bossHp > 0 && this.freezeSecLeft <= 0) {
      if (this.freezePulseSecLeft > 0) {
        this.freezePulseSecLeft = Math.max(0, this.freezePulseSecLeft - dtSec);
      }
      const attackInterval = this.bossPhase === 1 ? 25 : this.bossPhase === 2 ? 20 : 15;
      this.bossAttackAccumSec += dtSec;
      if (this.bossAttackAccumSec >= attackInterval) {
        this.bossAttackAccumSec = 0;
        if (this.bossPhase === 1) {
          const fr = freezeRandomNormalCells(this.board, 1, this.rngState);
          this.board = fr.board;
          this.rngState = fr.state;
          this.showBanner('Boss: Ice Spawn!', 1.5);
        } else if (this.bossPhase === 2) {
          const fr = freezeRandomNormalCells(this.board, 2, this.rngState);
          this.board = fr.board;
          this.rngState = fr.state;
          this.showBanner('Boss Fase 2: Ice Storm!', 1.6);
        } else {
          const fr = freezeRandomNormalCells(this.board, 2, this.rngState);
          this.board = fr.board;
          this.rngState = fr.state;
          this.freezePulseSecLeft = 10;
          this.showBanner('Boss Fase 3: Freeze Pulse (10s)!', 1.8);
        }
      }
    }

    // Side wind in World 5 Gravity World
    if (this.mode === 'ADVENTURE' && this.currentAdvLevel.gravityMode === 'SIDE_WIND') {
      this.windAccumSec += dtSec;
      if (this.windAccumSec >= 5.5) {
        this.windAccumSec = 0;
        const rnd = nextRand(this.rngState);
        this.rngState = rnd.state;
        const dir: -1 | 1 = rnd.value < 0.5 ? -1 : 1;
        this.moveHorizontal(dir);
      }
    }

    // 3-Stage Automatic Smart Hint System: 8s subtle / 15s position / 25s explanation
    // Adjusts gently based on hintUsage vs cleanNoHintClears, and speeds up when nearly stuck!
    if (this.settings.autoHintEnabled && MODE_CONFIGS[this.mode].allowHints) {
      const nearlyStuck = this.board
        .slice(BOARD_HIDDEN_ROWS, BOARD_HIDDEN_ROWS + 4)
        .some((row) => row.some((c) => c !== null));
      const emergencyShift = nearlyStuck ? -3 : 0;
      const t1 = Math.max(4, 8 + this.hintOffsetSec + emergencyShift);
      const t2 = Math.max(t1 + 4, 15 + this.hintOffsetSec + emergencyShift);
      const t3 = Math.max(t2 + 5, 25 + this.hintOffsetSec + emergencyShift);

      this.idleSinceMoveSec += dtSec;
      if (this.idleSinceMoveSec >= t3 && this.hintStage < 3) {
        this.hintStage = 3;
        this.hintLevel = 3;
        this.currentHint = computeSmartHint(this.board, this.active, 3);
      } else if (this.idleSinceMoveSec >= t2 && this.hintStage < 2) {
        this.hintStage = 2;
        this.hintLevel = 2;
        this.currentHint = computeSmartHint(this.board, this.active, 2);
      } else if (this.idleSinceMoveSec >= t1 && this.hintStage < 1) {
        this.hintStage = 1;
        this.hintLevel = 1;
        this.currentHint = computeSmartHint(this.board, this.active, 1);
      }
    }

    // Gravity (with gentle Zen scaling & single-step adaptive bias between levels)
    const zenMult = this.settings.zenMode ? 0.68 : 1;
    const modeMult =
      this.mode === 'RELAXED'
        ? 0.52
        : this.mode === 'ADVENTURE' && this.currentAdvLevel.gravityMode === 'PULSE'
          ? 1 + 0.45 * Math.sin(this.pulseClockSec * 1.4)
          : this.mode === 'ADVENTURE' && this.currentAdvLevel.gravityMode === 'FAST'
            ? 1.25
            : this.mode === 'ADVENTURE' && this.currentAdvLevel.gravityMode === 'CHAOS'
              ? 1.35 + 0.3 * Math.sin(this.pulseClockSec * 2.1)
              : 1;
    const bossPulseMult = this.freezePulseSecLeft > 0 ? 1.32 : this.bossPhase === 2 ? 1.12 : 1;
    const effectiveBias = this.speedBiasMult * zenMult;

    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
    const baseInterval =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.fallIntervalMs
        ? (this.slowMoSecLeft > 0
            ? this.currentAdvLevel.fallIntervalMs * 2.1
            : this.currentAdvLevel.fallIntervalMs / (diffCfg.speedMultiplier * bossPulseMult * effectiveBias))
        : getGravityIntervalMs(
            diffCfg.baseGravityMs,
            this.level,
            diffCfg.speedMultiplier * modeMult * effectiveBias,
            this.slowMoSecLeft > 0,
          );
    const interval = Math.max(55, this.downHeld ? Math.min(45, baseInterval / 8) : baseInterval);

    if (this.freezeSecLeft <= 0 || this.downHeld) {
      this.gravityAccumMs += dtMs;
      while (this.gravityAccumMs >= interval) {
        this.gravityAccumMs -= interval;
        const moved = tryMovePiece(this.board, this.active, 0, 1);
        if (moved) {
          this.active = moved;
          if (this.downHeld) this.score += 1;
          this.isGrounded = false;
          this.lockAccumMs = 0;
        } else {
          this.isGrounded = true;
          break;
        }
      }
    }

    // Check grounded & lock delay
    const canFall = isValidPosition(this.board, { ...this.active, y: this.active.y + 1 });
    this.isGrounded = !canFall;
    if (this.isGrounded) {
      this.lockAccumMs += dtMs;
      if (this.lockAccumMs >= LOCK_DELAY_MS) {
        this.lockCurrentPiece();
      }
    } else {
      this.lockAccumMs = 0;
    }
  }

  private lockCurrentPiece(): void {
    // Save Undo snapshot in Relaxed mode
    if (MODE_CONFIGS[this.mode].allowUndo) {
      this.undoStack.push({
        board: cloneBoard(this.board),
        active: { ...this.active },
        hold: this.hold,
        canHold: this.canHold,
        bag: [...this.bag],
        nextQueue: [...this.nextQueue],
        rngState: this.rngState,
        score: this.score,
        lines: this.lines,
        combo: this.combo,
        backToBack: this.backToBack,
        piecesUsed: this.piecesUsed,
      });
      if (this.undoStack.length > 20) this.undoStack.shift();
    }

    const tSpin = detectTSpin(this.board, this.active);
    const { board: lockedBoard, overflowed } = lockPieceToBoard(this.board, this.active);
    this.board = lockedBoard;
    this.piecesUsed++;
    this.audio.playLock();

    if (overflowed) {
      this.handleOverflow();
      return;
    }

    // Trigger bomb pieces that landed next to special blocks
    const bombRadius: 1 | 2 =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.bombRadius === 2 ? 2 : 1;
    const adjExp = triggerAdjacentSpecialsOnLock(this.board, this.active, bombRadius);
    if (adjExp) {
      this.applyExplosionFeedback(adjExp);
    }

    // Check full lines
    const fullLines = getFullLineIndices(this.board);
    if (fullLines.length > 0) {
      this.clearingRows = fullLines;
      this.lineClearTimerMs = this.settings.animationSpeed === 'fast' ? Math.floor(LINE_CLEAR_ANIM_MS * 0.5) : LINE_CLEAR_ANIM_MS;
      this.pendingTSpin = tSpin;
      this.flashAlpha = fullLines.length >= 4 ? 0.28 : 0.14;
      this.audio.playLineClear(fullLines.length);
      for (const r of fullLines) {
        for (let c = 0; c < BOARD_COLS; c++) {
          const cell = this.board[r][c];
          if (cell) this.spawnParticles(c, r, cell.color, 5);
        }
      }
      return;
    }

    // No line cleared: reset combo, still reward T-Spin no-line if any
    this.combo = -1;
    if (tSpin !== 'NONE') {
      const res = computeLineClearScore({
        linesCleared: 0,
        level: this.level,
        combo: 0,
        backToBack: false,
        tSpin,
        perfectClear: false,
        scoreBoostMultiplier: this.scoreBoostSecLeft > 0 ? 2 : 1,
      });
      this.score += res.points;
      this.tSpinCount++;
      this.lastCallout = res.label;
      this.spawnText(this.active.x + 1, this.active.y, res.label, '#E879F9');
    }

    this.checkAdventureCompletion();
    if (this.phase === 'PLAYING') {
      this.spawnNextPiece();
    }
  }

  private pendingTSpin: 'NONE' | 'MINI' | 'FULL' = 'NONE';

  private finalizeLineClear(): void {
    const lineIndices = [...this.clearingRows];
    this.clearingRows = [];

    const bombRadius: 1 | 2 =
      this.mode === 'ADVENTURE' && this.currentAdvLevel.bombRadius === 2 ? 2 : 1;
    const cleared = clearLinesAndResolveChains(this.board, lineIndices, bombRadius);
    this.board = cleared.board;
    this.fireCleared += cleared.fireCleared;
    this.electricCleared += cleared.electricCleared;
    this.frozenLinesCleared += cleared.frozenLinesCleared;
    this.frozenDestroyed += cleared.frozenDestroyedInLines;

    if (cleared.explosionResult.explosions.length > 0) {
      this.applyExplosionFeedback(cleared.explosionResult);
    }

    // Frozen line bonus points (spec §9)
    if (cleared.frozenLinesCleared >= 2) {
      this.score += 800;
      this.spawnText(4, 7, 'FROZEN DOUBLE! +800', '#7DD3FC');
    } else if (cleared.frozenLinesCleared === 1) {
      this.score += 300;
      this.spawnText(4, 7, 'FROZEN LINE! +300', '#7DD3FC');
    }

    // Also re-check if explosions created new full lines
    let extraLines = 0;
    let safety = 0;
    while (safety < 4) {
      safety++;
      const more = getFullLineIndices(this.board);
      if (more.length === 0) break;
      const moreRes = clearLinesAndResolveChains(this.board, more, bombRadius);
      this.board = moreRes.board;
      extraLines += more.length;
      this.frozenLinesCleared += moreRes.frozenLinesCleared;
      this.frozenDestroyed += moreRes.frozenDestroyedInLines;
      if (moreRes.explosionResult.explosions.length > 0) {
        this.applyExplosionFeedback(moreRes.explosionResult);
      }
    }

    const totalCleared = cleared.clearedLineCount + extraLines;
    this.lines += totalCleared;
    if (cleared.clearedLineCount === 2) this.doublesCount++;
    if (cleared.clearedLineCount === 3) this.triplesCount++;
    this.combo++;
    if (this.combo > this.maxComboRun) this.maxComboRun = this.combo;

    const perfectClear = isBoardEmpty(this.board);
    if (perfectClear) this.perfectClears++;
    if (totalCleared >= 4) this.tetrisCount++;
    if (this.pendingTSpin !== 'NONE') this.tSpinCount++;

    const scoreRes = computeLineClearScore({
      linesCleared: totalCleared,
      level: this.level,
      combo: this.combo,
      backToBack: this.backToBack,
      tSpin: this.pendingTSpin,
      perfectClear,
      rainbowMultiplier: cleared.rainbowMultiplier,
      scoreBoostMultiplier: this.scoreBoostSecLeft > 0 ? 2 : 1,
      customLineScores: this.mode === 'ADVENTURE' ? this.currentAdvLevel.customLineScores : undefined,
    });
    this.backToBack = scoreRes.isDifficult;
    this.pendingTSpin = 'NONE';

    this.score += scoreRes.points;
    this.lastCallout = scoreRes.label;
    this.spawnText(4, Math.max(4, lineIndices[0] - 1), `+${scoreRes.points} ${scoreRes.label}`, perfectClear ? '#FDE047' : '#FFFFFF');

    if (this.combo >= 1) {
      this.audio.playCombo(this.combo);
      this.spawnText(4, Math.max(6, lineIndices[0]), `Combo ${this.combo + 1}×`, '#34D399');
    }

    // Time Attack bonuses
    if (this.mode === 'TIME_ATTACK') {
      const bonus = getTimeAttackBonusSeconds({
        linesCleared: totalCleared,
        perfectClear,
        explosions: cleared.explosionResult.explosions.length,
        maxChain: cleared.explosionResult.maxChainDepth,
      });
      if (bonus > 0) {
        this.timeRemainingSec = Math.min(TIME_ATTACK_CAP_SEC, this.timeRemainingSec + bonus);
        this.spawnText(7, Math.max(4, lineIndices[0]), `+${bonus}s`, '#22D3EE');
      }
    }

    // Non-Ice-Boss generic damage on lines (Worlds 3–6 bosses)
    if (this.bossMaxHp > 0 && this.bossHp > 0 && this.adventureLevelId !== 10) {
      const dmg =
        totalCleared * 12 +
        cleared.explosionResult.explosions.length * 10 +
        (totalCleared >= 4 ? 22 : 0) +
        (this.combo >= 2 ? 8 : 0);
      this.bossHp = Math.max(0, this.bossHp - dmg);
      this.spawnText(5, 4, `-${dmg} BOSS HP`, '#FB7185');
    } else if (this.adventureLevelId === 10 && cleared.frozenDestroyedInLines > 0 && this.bossHp > 0) {
      const dmg = cleared.frozenDestroyedInLines * 2;
      this.bossHp = Math.max(0, this.bossHp - dmg);
      this.updateBossPhase();
      this.spawnText(5, 4, `-${dmg} ICE BOSS`, '#7DD3FC');
    }

    // Earn power-ups for big plays & score milestones
    if (MODE_CONFIGS[this.mode].allowPowerUps) {
      if (totalCleared >= 4) this.grantRandomPowerUp('4-Lijns Power-Up!');
      else if (this.combo >= 3) this.grantRandomPowerUp('Combo Power-Up!');
      else if (cleared.explosionResult.maxChainDepth >= 3) this.grantRandomPowerUp('Chain Power-Up!');
      if (this.score >= this.nextMilestoneScore) {
        this.nextMilestoneScore += 4500;
        this.grantRandomPowerUp('Score Power-Up!');
      }
    }

    // Level progression every 10 lines
    const baseLvl = this.mode === 'ADVENTURE' ? this.currentAdvLevel.startLevel : 1;
    const computedLevel = baseLvl + Math.floor(this.lines / 10);
    if (computedLevel > this.level) {
      this.level = computedLevel;
      this.audio.playLevelUp();
      this.showBanner(`Level ${this.level}!`, 1.4);
    }

    // Sprint 40 lines win
    if (this.mode === 'SPRINT' && this.lines >= SPRINT_TARGET_LINES) {
      this.finishRun(true, `40 lijnen in ${this.elapsedSec.toFixed(1)}s!`);
      return;
    }

    this.checkAdventureCompletion();
    if (this.phase === 'PLAYING') {
      this.spawnNextPiece();
    }
  }

  private updateBossPhase(): void {
    if (this.bossMaxHp <= 0) return;
    const pct = (this.bossHp / this.bossMaxHp) * 100;
    const nextPhase: 1 | 2 | 3 = pct >= 67 ? 1 : pct >= 34 ? 2 : 3;
    if (nextPhase !== this.bossPhase) {
      this.bossPhase = nextPhase;
      this.audio.playLevelUp();
      this.showBanner(
        nextPhase === 2 ? 'BOSS FASE 2: Ice Storm!' : 'BOSS FASE 3: Frozen Core!',
        2.2,
      );
    }
  }

  private applyExplosionFeedback(res: ReturnType<typeof resolveExplosionQueue>): void {
    this.board = res.board;
    this.explosionsCount += res.explosions.length;
    this.bombsTriggered += res.explosions.filter((e) => e.kind === 'BOMB' || e.kind === 'MEGA_BOMB').length;
    this.explosionCellsDestroyed += res.clearedCells.length;
    this.thawedCount += res.thawedCount;
    this.frozenDestroyed += res.frozenDestroyed;
    this.stoneDestroyed += res.stoneDestroyed;
    this.fireCleared += res.fireCleared;
    this.electricCleared += res.electricCleared;
    if (res.thawedCount > this.maxThawedInOneExplosion) {
      this.maxThawedInOneExplosion = res.thawedCount;
    }
    // Level 6 bonus: 3+ frozen thawed in one explosion -> +500
    if (res.thawedCount >= 3) {
      this.score += 500;
      this.spawnText(4, 9, '3× ONTDOOID! +500', '#7DD3FC');
    }
    if (res.maxChainDepth > this.maxChain) this.maxChain = res.maxChainDepth;
    if (res.maxChainDepth >= 2) this.chainsCount++;
    if (res.maxChainDepth >= 3) {
      this.chains3Count++;
      // Level 5 time bonus (+5s capped at 180s)
      if (this.mode === 'ADVENTURE' && this.currentAdvLevel.chain3TimeBonusSec) {
        this.timeRemainingSec = Math.min(
          180,
          this.timeRemainingSec + this.currentAdvLevel.chain3TimeBonusSec,
        );
        this.spawnText(7, 8, `+${this.currentAdvLevel.chain3TimeBonusSec}s`, '#22D3EE');
      }
    }

    const chainBonus = getChainBonusScore(res.maxChainDepth);
    const boost = this.scoreBoostSecLeft > 0 ? 2 : 1;
    this.score += (res.scoreBonus + chainBonus) * boost;
    this.audio.playExplosion(res.maxChainDepth);
    this.triggerShake(Math.min(7, 2.5 + res.maxChainDepth * 1.4), 170);
    this.flashAlpha = Math.max(this.flashAlpha, 0.22);

    for (const evt of res.explosions) {
      this.spawnShockwave(evt);
    }
    for (const c of res.clearedCells) {
      this.spawnParticles(c.x, c.y, c.color, 6);
    }
    if (res.maxChainDepth >= 2) {
      this.lastCallout = `CHAIN x${res.maxChainDepth}!`;
      this.spawnText(4, 10, `CHAIN x${res.maxChainDepth}!`, '#FACC15');
    }
    if (this.bossMaxHp > 0 && this.bossHp > 0) {
      if (this.adventureLevelId === 10) {
        // Exact spec §12.3 Ice Boss damage rules
        const dmg =
          res.frozenDestroyed * 2 +
          res.stoneDestroyed * 5 +
          res.coreHits * 10 +
          res.megaBombCoreHits * 20;
        if (dmg > 0) {
          this.bossHp = Math.max(0, this.bossHp - dmg);
          this.updateBossPhase();
          this.spawnText(5, 4, `-${dmg} BOSS HP`, '#7DD3FC');
        }
      } else {
        this.bossHp = Math.max(0, this.bossHp - res.explosions.length * 6);
      }
    }
  }

  private showPowerUpToast(text: string): void {
    this.lastPowerUpToast = text;
    this.powerUpToastTimerSec = 2.6;
  }

  private grantRandomPowerUp(banner: string): void {
    const rnd = nextRand(this.rngState);
    this.rngState = rnd.state;
    const pick = ALL_POWERUPS[Math.floor(rnd.value * ALL_POWERUPS.length)];

    if (shouldAutoActivatePowerUp(pick)) {
      // Auto-activate immediately so the player stays focused on gameplay!
      this.powerUps[pick] = (this.powerUps[pick] ?? 0) + 1;
      const friendlyNames: Record<PowerUpKind, string> = {
        FREEZE_TIME: 'Tijd bevroren (10s)',
        SLOW_MOTION: 'Slow Motion (15s)',
        MEGA_BOMB: 'MEGA BOMB!',
        CLEAR_ROW: 'Beste rij gewist!',
        CLEAR_COLUMN: 'Beste kolom gewist!',
        SHIELD: 'Schild actief!',
        SCORE_BOOST: 'Score 2× (20s)',
        BLOCK_SWAP: 'Wissel blok klaar',
      };
      this.showPowerUpToast(`Auto: ${friendlyNames[pick]}`);
      this.usePowerUp(pick);
      return;
    }

    // Only BLOCK_SWAP waits for manual activation
    this.powerUps[pick] = Math.min(3, (this.powerUps[pick] ?? 0) + 1);
    this.showPowerUpToast(`${banner}: Wissel blok klaar`);
    this.showBanner('Wissel blok ontvangen!', 1.8);
  }

  private handleOverflow(): void {
    if (this.shieldActive) {
      this.shieldActive = false;
      this.audio.playShieldSave();
      for (let r = 0; r < BOARD_HIDDEN_ROWS + 6; r++) {
        this.board[r] = Array(BOARD_COLS).fill(null);
      }
      this.triggerShake(5, 220);
      this.showBanner('Schild heeft je gered!', 2.0);
      this.spawnNextPiece();
      return;
    }

    if (!MODE_CONFIGS[this.mode].allowGameOver || this.settings.zenMode) {
      // Relaxed / Zen: gently clear top 8 rows, never force Game Over
      for (let r = 0; r < BOARD_HIDDEN_ROWS + 8; r++) {
        this.board[r] = Array(BOARD_COLS).fill(null);
      }
      this.showBanner('Veld opgeruimd — Zen modus', 1.8);
      this.spawnNextPiece();
      return;
    }

    this.finishRun(false, 'Speelveld vol!');
  }

  private computeMissionProgress(): MissionProgress | null {
    if (this.mode !== 'ADVENTURE') return null;
    const evalSpec = (m: MissionSpec) => {
      let cur = 0;
      switch (m.type) {
        case 'LINES':
          cur = this.lines;
          break;
        case 'DOUBLES':
          cur = this.doublesCount;
          break;
        case 'TRIPLES':
          cur = this.triplesCount;
          break;
        case 'MAX_PIECES':
          return {
            current: this.piecesUsed,
            target: m.target,
            done: this.piecesUsed <= m.target,
            label: m.label,
          };
        case 'BOMBS_TRIGGERED':
          cur = this.bombsTriggered;
          break;
        case 'EXPLOSION_CELLS':
          cur = this.explosionCellsDestroyed;
          break;
        case 'CHAINS_COUNT':
          cur = this.chainsCount;
          break;
        case 'CHAINS_3_COUNT':
          cur = this.chains3Count;
          break;
        case 'THAW_SINGLE_EXPLOSION':
          cur = this.maxThawedInOneExplosion;
          break;
        case 'FROZEN_LINES':
          cur = this.frozenLinesCleared;
          break;
        case 'FROZEN_DESTROYED':
          cur = this.frozenDestroyed;
          break;
        case 'REMAINING_TIME':
          cur = Math.ceil(this.timeRemainingSec);
          break;
        case 'SCORE':
          cur = this.score;
          break;
        case 'EXPLOSIONS':
          cur = this.explosionsCount;
          break;
        case 'CHAIN':
          cur = this.maxChain;
          break;
        case 'THAW_FROZEN':
          cur = this.thawedCount;
          break;
        case 'BREAK_STONE':
          cur = this.stoneDestroyed;
          break;
        case 'CLEAR_FIRE':
          cur = this.fireCleared;
          break;
        case 'CLEAR_ELECTRIC':
          cur = this.electricCleared;
          break;
        case 'TETRIS_COUNT':
          cur = this.tetrisCount;
          break;
        case 'SURVIVE_SECONDS':
          cur = Math.floor(this.elapsedSec);
          break;
        case 'CLEAR_BOSS':
          cur = Math.max(0, this.bossMaxHp - this.bossHp);
          break;
      }
      return { current: cur, target: m.target, done: cur >= m.target, label: m.label };
    };

    const primary = evalSpec(this.currentAdvLevel.primaryMission);
    const bonuses = this.currentAdvLevel.bonusMissions.map(evalSpec);
    const stars = primary.done ? 1 + bonuses.filter((b) => b.done).length : 0;

    return {
      primaryDone: primary.done,
      primaryCurrent: primary.current,
      primaryTarget: primary.target,
      primaryLabel: primary.label,
      bonuses,
      starsEarned: stars,
    };
  }

  private checkAdventureCompletion(): void {
    if (this.mode !== 'ADVENTURE' || this.phase !== 'PLAYING') return;
    const progress = this.computeMissionProgress();
    if (progress && progress.primaryDone) {
      if (this.currentAdvLevel.levelCompleteBonus) {
        this.score += this.currentAdvLevel.levelCompleteBonus;
      }
      if (this.currentAdvLevel.isBoss) {
        this.score += 5000;
        if (this.adventureLevelId === 10) {
          this.worldComplete = true;
        }
      }
      this.starsThisRun = progress.starsEarned;
      recordAdventureLevelClear(this.adventureLevelId, progress.starsEarned, this.score);
      this.finishRun(
        true,
        this.worldComplete
          ? 'WORLD COMPLETE! Fire World vrijgespeeld!'
          : `Level ${this.adventureLevelId} gehaald!`,
      );
    }
  }

  private finishRun(victory: boolean, reason: string): void {
    this.victory = victory;
    this.resultReason = reason;
    this.phase = victory && this.mode === 'ADVENTURE' ? 'LEVEL_CLEAR' : 'GAMEOVER';
    clearSavedRun();
    this.audio.stopMusic();
    if (victory) this.audio.playVictory();
    else this.audio.playGameOver();

    // Evaluate adaptive difficulty strictly AFTER a level finishes (never mid-move!)
    if (this.mode === 'ADVENTURE') {
      const updated = evaluateAdaptiveProgress(loadAdventureProgress(), {
        victory,
        stars: this.starsThisRun,
        hintsUsedThisRun: this.hintsUsedThisRun,
        elapsedSec: this.elapsedSec,
        tetrisCount: this.tetrisCount,
      });
      saveAdventureProgress(updated);
    }

    recordHighScore({
      score: this.score,
      lines: this.lines,
      level: this.level,
      date: new Date().toISOString(),
      mode: this.mode,
      difficulty: this.difficulty,
      timeSec: this.mode === 'SPRINT' ? Number(this.elapsedSec.toFixed(2)) : undefined,
    });
    updateStats({
      lines: this.lines,
      score: this.score,
      pieces: this.piecesUsed,
      tetris: this.tetrisCount,
      tSpins: this.tSpinCount,
      perfectClears: this.perfectClears,
      explosions: this.explosionsCount,
      maxChain: this.maxChain,
      maxCombo: this.maxComboRun,
      sprintTimeSec: this.mode === 'SPRINT' && victory ? this.elapsedSec : null,
    });

    this.onRunComplete?.({
      score: this.score,
      lines: this.lines,
      level: this.level,
      mode: this.mode,
      difficulty: this.difficulty,
      victory,
    });
    this.emitHud(true);
  }

  private fillNextQueue(): void {
    while (this.nextQueue.length < 6) {
      const drawn = drawFromBag(this.bag, this.rngState);
      this.bag = drawn.bag;
      this.rngState = drawn.state;
      this.nextQueue.push(drawn.piece);
    }
  }

  private rollSpecialBlock(): SpecialBlockKind | undefined {
    if (!MODE_CONFIGS[this.mode].allowSpecials) return undefined;
    if (this.mode === 'ADVENTURE') {
      if (this.currentAdvLevel.specialSpawnChance <= 0 && !this.currentAdvLevel.introBombPiece) {
        return undefined;
      }
      // §17 fair boss guarantee: Mega Bomb every N pieces (even faster in Boss Phase 3)
      if (this.currentAdvLevel.guaranteedMegaBombEvery) {
        const freq =
          this.bossPhase === 3
            ? Math.max(3, this.currentAdvLevel.guaranteedMegaBombEvery - 2)
            : this.currentAdvLevel.guaranteedMegaBombEvery;
        if (this.spawnCounter > 0 && this.spawnCounter % freq === 0) {
          return 'MEGA_BOMB';
        }
      }
      // Guaranteed intro Bomb piece on first piece for Levels 3, 4, 6, 7, 8
      if (this.currentAdvLevel.introBombPiece && !this.introBombShown && this.spawnCounter === 0) {
        this.introBombShown = true;
        return 'BOMB';
      }
      // Mega Bomb chance on Boss level
      if (this.currentAdvLevel.megaBombChance) {
        const rndM = nextRand(this.rngState);
        this.rngState = rndM.state;
        const mChance =
          this.bossPhase === 3
            ? this.currentAdvLevel.megaBombChance * 2
            : this.currentAdvLevel.megaBombChance;
        if (rndM.value <= mChance) return 'MEGA_BOMB';
      }
      const rnd1 = nextRand(this.rngState);
      this.rngState = rnd1.state;
      if (rnd1.value > this.currentAdvLevel.specialSpawnChance) return undefined;
      const pool = this.currentAdvLevel.allowedSpecials;
      if (pool.length === 0) return undefined;
      const rnd2 = nextRand(this.rngState);
      this.rngState = rnd2.state;
      return pool[Math.floor(rnd2.value * pool.length)];
    }

    const chance =
      this.mode === 'EXPLOSIVE'
        ? 0.48
        : this.mode === 'TIME_ATTACK'
          ? 0.16
          : this.mode === 'SURVIVAL'
            ? 0.22
            : 0;
    const rnd1 = nextRand(this.rngState);
    this.rngState = rnd1.state;
    if (rnd1.value > chance) return undefined;

    const pool: SpecialBlockKind[] =
      this.mode === 'EXPLOSIVE'
        ? ['BOMB', 'BOMB', 'MEGA_BOMB', 'LINE_BOMB', 'COLUMN_BOMB', 'RAINBOW', 'ELECTRIC']
        : ['BOMB', 'LINE_BOMB', 'RAINBOW', 'COLUMN_BOMB'];
    const rnd2 = nextRand(this.rngState);
    this.rngState = rnd2.state;
    return pool[Math.floor(rnd2.value * pool.length)];
  }

  private spawnNextPiece(): void {
    this.fillNextQueue();
    const kind = this.nextQueue.shift()!;
    this.fillNextQueue();
    const special = this.rollSpecialBlock();
    this.spawnCounter++;
    this.active = spawnPiece(kind, special);
    this.canHold = true;
    this.gravityAccumMs = 0;
    this.lockAccumMs = 0;
    this.lockResets = 0;
    this.isGrounded = false;
    this.idleSinceMoveSec = 0;
    this.currentHint = null;
    this.hintStage = 0;

    if (!isValidPosition(this.board, this.active)) {
      this.handleOverflow();
    }
  }

  // ---------- VFX ----------
  private triggerShake(magnitude: number, durationMs: number): void {
    if (this.settings.reducedMotion) return;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
  }

  private showBanner(text: string, durationSec: number): void {
    this.statusBanner = text;
    this.bannerTimerSec = durationSec;
  }

  private spawnParticles(gridX: number, gridY: number, color: string, count: number): void {
    if (this.settings.reducedMotion) return;
    const visY = gridY - BOARD_HIDDEN_ROWS;
    const cx = BOARD_X + gridX * CELL + CELL / 2;
    const cy = BOARD_Y + visY * CELL + CELL / 2;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3 + Math.random() * 4,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  private spawnShockwave(evt: ExplosionEvent): void {
    if (this.settings.reducedMotion) return;
    const visY = evt.y - BOARD_HIDDEN_ROWS;
    this.shockwaves.push({
      x: BOARD_X + evt.x * CELL + CELL / 2,
      y: BOARD_Y + visY * CELL + CELL / 2,
      radius: 10,
      maxRadius: evt.kind === 'MEGA_BOMB' ? 140 : evt.kind === 'LINE_BOMB' ? 200 : 88,
      color: evt.kind === 'ELECTRIC' ? '#FDE047' : evt.kind === 'COLUMN_BOMB' ? '#22D3EE' : '#F59E0B',
      life: 0.34,
      maxLife: 0.34,
    });
  }

  private spawnText(gridX: number, gridY: number, text: string, color: string): void {
    const visY = Math.max(1, gridY - BOARD_HIDDEN_ROWS);
    this.floatingTexts.push({
      x: BOARD_X + gridX * CELL + CELL / 2,
      y: BOARD_Y + visY * CELL,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  private updateVfx(dtMs: number, dtSec: number): void {
    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs = Math.max(0, this.shakeTimerMs - dtMs);
      if (this.shakeTimerMs <= 0) this.shakeMagnitude = 0;
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtSec * 1.4);
    }
    this.particles = this.particles.filter((p) => {
      p.life -= dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 260 * dtSec;
      return p.life > 0;
    });
    this.shockwaves = this.shockwaves.filter((s) => {
      s.life -= dtSec;
      const pct = 1 - s.life / s.maxLife;
      s.radius = 10 + (s.maxRadius - 10) * pct;
      return s.life > 0;
    });
    this.floatingTexts = this.floatingTexts.filter((t) => {
      t.life -= dtSec;
      t.y -= 32 * dtSec;
      return t.life > 0;
    });
    if (!this.settings.reducedMotion && this.snowflakes.length > 0 && this.phase === 'PLAYING') {
      for (const f of this.snowflakes) {
        f.x += f.vx * dtSec;
        f.y += f.vy * dtSec;
        if (f.y > LOGICAL_HEIGHT + 6) f.y = -6;
        if (f.x < -6) f.x = LOGICAL_WIDTH + 6;
      }
    }
  }

  // ---------- Rendering ----------
  private render(): void {
    const ctx = this.ctx;
    const worldId: WorldId = this.mode === 'ADVENTURE' ? this.currentAdvLevel.world : this.mode === 'EXPLOSIVE' ? 3 : this.mode === 'SURVIVAL' ? 6 : 1;
    const theme = WORLD_THEMES[worldId];

    ctx.save();
    if (this.shakeTimerMs > 0 && !this.settings.reducedMotion) {
      const dx = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      const dy = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      ctx.translate(dx, dy);
    }

    // Outer backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle ambient glow
    const rad = ctx.createRadialGradient(BOARD_X + 150, BOARD_Y + 300, 40, BOARD_X + 150, BOARD_Y + 300, 320);
    rad.addColorStop(0, theme.glow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Left panel: Hold
    this.drawSidePanel(16, 20, 98, 118, 'HOLD');
    if (this.hold) {
      this.drawMiniPiece(this.hold, 65, 80, this.canHold ? 1 : 0.45);
    }

    // Left panel: Active effects / stats badge
    this.drawSidePanel(16, 152, 98, 178, 'STATUS');
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`LVL ${this.level}`, 65, 194);
    ctx.fillText(`LINES ${this.lines}`, 65, 218);
    if (this.combo > 0) {
      ctx.fillStyle = '#34D399';
      ctx.fillText(`COMBO ${this.combo + 1}×`, 65, 244);
    }
    if (this.backToBack) {
      ctx.fillStyle = '#E879F9';
      ctx.fillText('B2B', 65, 268);
    }
    if (this.shieldActive) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('SHIELD', 65, 292);
    }
    if (this.scoreBoostSecLeft > 0) {
      ctx.fillStyle = '#FACC15';
      ctx.fillText(`2× ${Math.ceil(this.scoreBoostSecLeft)}s`, 65, 314);
    }

    // Right panel: Next Queue (5 pieces)
    this.drawSidePanel(BOARD_X + BOARD_COLS * CELL + 16, 20, 98, 396, 'NEXT');
    for (let i = 0; i < Math.min(5, this.nextQueue.length); i++) {
      this.drawMiniPiece(this.nextQueue[i], BOARD_X + BOARD_COLS * CELL + 65, 78 + i * 68, i === 0 ? 1 : 0.82);
    }

    // Playfield frame
    const boardW = BOARD_COLS * CELL;
    const boardH = BOARD_VISIBLE_ROWS * CELL;
    ctx.fillStyle = 'rgba(5, 9, 18, 0.86)';
    ctx.fillRect(BOARD_X, BOARD_Y, boardW, boardH);

    // Subtle danger border when Time Attack < 20s
    const danger = this.mode === 'TIME_ATTACK' && this.timeRemainingSec > 0 && this.timeRemainingSec <= 20;
    ctx.strokeStyle = danger ? '#FB7185' : theme.accent;
    ctx.lineWidth = danger ? 3 : 2;
    ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, boardW + 2, boardH + 2);

    // Grid lines
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    for (let c = 1; c < BOARD_COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(BOARD_X + c * CELL, BOARD_Y);
      ctx.lineTo(BOARD_X + c * CELL, BOARD_Y + boardH);
      ctx.stroke();
    }
    for (let r = 1; r < BOARD_VISIBLE_ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(BOARD_X, BOARD_Y + r * CELL);
      ctx.lineTo(BOARD_X + boardW, BOARD_Y + r * CELL);
      ctx.stroke();
    }

    // Locked cells
    for (let r = BOARD_HIDDEN_ROWS; r < BOARD_HIDDEN_ROWS + BOARD_VISIBLE_ROWS; r++) {
      const isClearing = this.clearingRows.includes(r);
      for (let c = 0; c < BOARD_COLS; c++) {
        const cell = this.board[r][c];
        if (!cell) continue;
        const visR = r - BOARD_HIDDEN_ROWS;
        if (isClearing) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(BOARD_X + c * CELL + 1, BOARD_Y + visR * CELL + 1, CELL - 2, CELL - 2);
        } else {
          this.drawCell(BOARD_X + c * CELL, BOARD_Y + visR * CELL, cell.color, cell.special, cell.hp, 1);
        }
      }
    }

    // 3-Stage Smart Hint projection (8s subtle / 15s landing spot / 25s explanation)
    if (this.phase === 'PLAYING' && this.currentHint && this.hintStage > 0 && this.clearingRows.length === 0) {
      const hintPiece: ActivePiece = {
        ...this.active,
        x: this.currentHint.x,
        y: this.currentHint.y,
        rotation: this.currentHint.rotation,
      };
      const pts = getPieceCells(hintPiece);
      ctx.save();
      if (this.hintStage === 1) {
        // Subtle suggestion glow (low opacity)
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
      } else {
        // Stage 2 & 3: clear recommended landing position
        ctx.strokeStyle = '#FDE047';
        ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 3]);
      }
      for (const p of pts) {
        const visR = p.y - BOARD_HIDDEN_ROWS;
        if (visR < 0) continue;
        ctx.fillRect(BOARD_X + p.x * CELL + 2, BOARD_Y + visR * CELL + 2, CELL - 4, CELL - 4);
        ctx.strokeRect(BOARD_X + p.x * CELL + 2, BOARD_Y + visR * CELL + 2, CELL - 4, CELL - 4);
      }
      ctx.restore();
    }

    // Ghost Piece
    const showGhost = this.settings.showGhost && (this.difficulty !== 'EXPERT' || this.settings.showGhost);
    if (this.phase === 'PLAYING' && showGhost && this.clearingRows.length === 0) {
      const ghostY = getGhostPieceY(this.board, this.active);
      const pts = getPieceCells({ ...this.active, y: ghostY });
      ctx.save();
      ctx.strokeStyle = PIECE_COLORS[this.active.kind];
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = 2;
      for (const p of pts) {
        const visR = p.y - BOARD_HIDDEN_ROWS;
        if (visR < 0) continue;
        ctx.strokeRect(BOARD_X + p.x * CELL + 2, BOARD_Y + visR * CELL + 2, CELL - 4, CELL - 4);
      }
      ctx.restore();
    }

    // Active piece
    if (this.phase !== 'MENU' && this.clearingRows.length === 0) {
      const pts = getPieceCells(this.active);
      pts.forEach((p, idx) => {
        const visR = p.y - BOARD_HIDDEN_ROWS;
        if (visR < 0) return;
        const isSpecial =
          this.active.specialOverride &&
          this.active.specialOverride !== 'NONE' &&
          idx === (this.active.specialCellIndex ?? 1);
        const sp: SpecialBlockKind = isSpecial ? this.active.specialOverride! : 'NONE';
        const color = isSpecial ? SPECIAL_COLORS[sp] : PIECE_COLORS[this.active.kind];
        this.drawCell(BOARD_X + p.x * CELL, BOARD_Y + visR * CELL, color, sp, 1, 1);
      });
    }

    // Shockwaves
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Snowstorm ambient snowflakes
    if (!this.settings.reducedMotion && this.snowflakes.length > 0) {
      ctx.save();
      for (const f of this.snowflakes) {
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Flash overlay
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flashAlpha})`;
      ctx.fillRect(BOARD_X, BOARD_Y, boardW, boardH);
    }

    // Floating callout texts
    for (const t of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (t.life / t.maxLife) * 1.4));
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    // Status Banner
    if (this.statusBanner) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      const bw = 240;
      const bx = BOARD_X + (boardW - bw) / 2;
      const by = BOARD_Y + 46;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 34, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.statusBanner, bx + bw / 2, by + 17);
      ctx.restore();
    }

    // Pause / Menu subtle overlay inside canvas
    if (this.phase === 'PAUSED') {
      ctx.fillStyle = 'rgba(5, 9, 18, 0.65)';
      ctx.fillRect(BOARD_X, BOARD_Y, boardW, boardH);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GEPAUZEERD', BOARD_X + boardW / 2, BOARD_Y + boardH / 2);
    }

    ctx.restore();
  }

  private drawSidePanel(x: number, y: number, w: number, h: number, title: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(9, 14, 26, 0.82)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.82)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y + 18);
    ctx.restore();
  }

  private drawMiniPiece(kind: TetrominoKind, cx: number, cy: number, alpha: number): void {
    const ctx = this.ctx;
    const pts = TETROMINO_SHAPES[kind][0];
    const sz = 16;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const w = (maxX - minX + 1) * sz;
    const h = (maxY - minY + 1) * sz;
    const ox = cx - w / 2;
    const oy = cy - h / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (const p of pts) {
      const px = ox + (p.x - minX) * sz;
      const py = oy + (p.y - minY) * sz;
      ctx.fillStyle = PIECE_COLORS[kind];
      ctx.fillRect(px + 1, py + 1, sz - 2, sz - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(px + 2, py + 2, sz - 4, 4);
    }
    ctx.restore();
  }

  private drawCell(
    x: number,
    y: number,
    color: string,
    special: SpecialBlockKind,
    hp: number,
    alpha: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Beveled jewel fill
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3, 4);
    ctx.fill();

    // Top specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 3, y + 3, CELL - 6, 5);
    // Bottom shadow edge
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + 3, y + CELL - 7, CELL - 6, 4);

    // Special block glyphs
    if (special !== 'NONE') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px system-ui, sans-serif';
      const cx = x + CELL / 2;
      const cy = y + CELL / 2 + 0.5;
      if (special === 'BOMB') {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(cx, cy + 1, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.fillText('B', cx, cy + 1);
      } else if (special === 'MEGA_BOMB') {
        ctx.fillStyle = '#450A0A';
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillText('M!', cx, cy + 0.5);
      } else if (special === 'LINE_BOMB') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('↔', cx, cy);
      } else if (special === 'COLUMN_BOMB') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('↕', cx, cy);
      } else if (special === 'RAINBOW') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('★', cx, cy);
      } else if (special === 'FROZEN') {
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
        ctx.fillStyle = '#0C4A6E';
        ctx.fillText('❄', cx, cy);
      } else if (special === 'STONE') {
        ctx.fillStyle = hp > 1 ? '#1E293B' : '#94A3B8';
        ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.fillText(hp > 1 ? '2' : '1', cx, cy + 0.5);
      } else if (special === 'ELECTRIC') {
        ctx.fillStyle = '#1E1B4B';
        ctx.fillText('⚡', cx, cy);
      } else if (special === 'FIRE') {
        ctx.fillStyle = '#7F1D1D';
        ctx.fillText('🔥', cx, cy);
      } else if (special === 'WILD') {
        ctx.fillStyle = '#064E3B';
        ctx.fillText('◆', cx, cy);
      } else if (special === 'CORE') {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.fillText(hp > 1 ? 'C' : '!', cx, cy + 0.5);
      }
    }

    ctx.restore();
  }

  private emitHud(force = false): void {
    const bestAcross = Math.max(this.score, getBestScoreAcrossModes());
    const stats = loadStats();
    const worldTheme = WORLD_THEMES[this.currentAdvLevel.world];
    const pps = this.elapsedSec > 0.25 ? Number((this.piecesUsed / this.elapsedSec).toFixed(2)) : 0;
    const saved = loadSavedRun();
    const highScores = loadHighScores()[this.mode] ?? [];
    const modeBest = Math.max(this.score, highScores[0]?.score ?? 0);

    const hud: GameHudState = {
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      adventureLevelId: this.adventureLevelId,
      adventureLevelName: this.currentAdvLevel.name,
      worldId: this.currentAdvLevel.world,
      worldName: worldTheme.name,
      isBoss: this.mode === 'ADVENTURE' && this.currentAdvLevel.isBoss,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      bossPhase: this.bossPhase,
      worldComplete: this.worldComplete,
      introText: this.mode === 'ADVENTURE' ? (this.currentAdvLevel.introText ?? null) : null,
      snowstormActive: this.mode === 'ADVENTURE' && !!this.currentAdvLevel.snowstormIntervalSec,
      freezePulseActive: this.freezePulseSecLeft > 0,
      frozenLinesCleared: this.frozenLinesCleared,
      frozenDestroyed: this.frozenDestroyed,
      bombsTriggered: this.bombsTriggered,
      explosionCellsDestroyed: this.explosionCellsDestroyed,
      score: this.score,
      highScore: this.mode === 'ADVENTURE' ? bestAcross : modeBest,
      level: this.level,
      lines: this.lines,
      combo: Math.max(0, this.combo),
      backToBack: this.backToBack,
      elapsedSec: this.elapsedSec,
      timeRemainingSec: this.timeRemainingSec,
      piecesUsed: this.piecesUsed,
      pps,
      maxChain: this.maxChain,
      explosionsCount: this.explosionsCount,
      tetrisCount: this.tetrisCount,
      tSpinCount: this.tSpinCount,
      perfectClears: this.perfectClears,
      shieldActive: this.shieldActive,
      freezeSecLeft: this.freezeSecLeft,
      slowMoSecLeft: this.slowMoSecLeft,
      scoreBoostSecLeft: this.scoreBoostSecLeft,
      powerUps: { ...this.powerUps },
      mission: this.computeMissionProgress(),
      statusBanner: this.statusBanner,
      discoveryToast: this.discoveryToast,
      lastPowerUpToast: this.lastPowerUpToast,
      hintStage: this.hintStage,
      hintReason: this.hintStage >= 3 ? (this.currentHint?.reason ?? null) : null,
      nextLevelName:
        this.mode === 'ADVENTURE' && this.adventureLevelId < 30
          ? getAdventureLevel(this.adventureLevelId + 1).name
          : null,
      lastCallout: this.lastCallout,
      dangerMode: this.mode === 'TIME_ATTACK' && this.timeRemainingSec > 0 && this.timeRemainingSec <= 20,
      canUndo: MODE_CONFIGS[this.mode].allowUndo && this.undoStack.length > 0,
      hasSavedRun: !!saved,
      starsThisRun: this.starsThisRun,
      sprintBestSec: stats.bestSprintSec,
      resultReason: this.resultReason,
      victory: this.victory,
    };
    if (force) this.lastHudEmit = performance.now();
    this.onHudUpdate(hud);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.dispose();
  }
}
