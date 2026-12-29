import { ADVENTURE_LEVELS, getAdventureLevel } from './adventureLevels';
import { BreakoutAudioManager } from './audio';
import { BossManager } from './bosses/BossManager';
import { getPartWorldRect } from './bosses/BossMovementController';
import type { BossInstance } from './bosses/types';
import { BREAKOUT_LEVELS, buildAdventureBricks, buildBricksForLevel, getLevel } from './levels';
import {
  applyWallCollisions,
  clamp,
  computeLevelSpeedMultiplier,
  detectCircleRect,
  findEarliestBrickHit,
  getComboMultiplier,
  isExplosiveBrick,
  isLevelCleared,
  normalizeSpeed,
  predictBallLanding,
  reflectVelocity,
  resolveBallPaddleCollision,
  resolveExplosionChain,
  stepMovingBricks,
} from './physics';
import {
  BALL_MAX_SPEED,
  BALL_RADIUS,
  BALL_VARIANT_COLORS,
  FIXED_DT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_LIVES,
  PADDLE_DEFAULT_WIDTH,
  PADDLE_HEIGHT,
  PADDLE_SPEED,
  PADDLE_Y,
  POWERUP_CATALOG,
  POWERUP_FALL_SPEED,
  STARTING_LIVES,
  getChainBonusPoints,
  type ActiveEffect,
  type AdventureLevelDefinition,
  type Ball,
  type BallVariant,
  type BreakoutGameMode,
  type BreakoutHudSnapshot,
  type BreakoutSettings,
  type BreakoutStateName,
  type Brick,
  type FallingPowerUp,
  type LaserBolt,
  type LevelDefinition,
  type LevelTheme,
  type ObjectiveProgress,
  type Paddle,
  type Particle,
  type PowerUpType,
  type ScorePopup,
  type Shockwave,
} from './types';

const THEME_BG: Record<
  LevelTheme,
  { top: string; bottom: string; grid: string; accent: string }
> = {
  classic: { top: '#0B1220', bottom: '#070A12', grid: 'rgba(56,189,248,0.06)', accent: '#22D3EE' },
  emerald: { top: '#081C15', bottom: '#040F0B', grid: 'rgba(52,211,153,0.07)', accent: '#34D399' },
  midnight: { top: '#111127', bottom: '#080814', grid: 'rgba(167,139,250,0.07)', accent: '#A78BFA' },
  amber: { top: '#1E150A', bottom: '#0D0904', grid: 'rgba(251,191,36,0.06)', accent: '#FBBF24' },
  crimson: { top: '#1F0D14', bottom: '#0D0508', grid: 'rgba(244,63,94,0.06)', accent: '#FB7185' },
  frozen: { top: '#0A1E33', bottom: '#050E1B', grid: 'rgba(125,211,252,0.09)', accent: '#38BDF8' },
};

const MULTI_BALL_VARIANTS: BallVariant[] = ['red', 'blue', 'green'];

export interface BreakoutCallbacks {
  onHudUpdate: (snapshot: BreakoutHudSnapshot) => void;
  onRunFinished: (summary: {
    mode: BreakoutGameMode;
    won: boolean;
    score: number;
    level: number;
    bricksDestroyed: number;
    remainingLivesBonus: number;
  }) => void;
  onLevelComplete?: (summary: {
    mode: BreakoutGameMode;
    level: number;
    score: number;
    stars: number;
    frozenWorldComplete: boolean;
  }) => void;
}

export class BreakoutEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: BreakoutCallbacks;
  private audio: BreakoutAudioManager;
  private settings: BreakoutSettings;
  private bossManager = new BossManager();

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private elapsedTime = 0;
  private hudSyncTimer = 0;

  private mode: BreakoutGameMode = 'adventure';
  private state: BreakoutStateName = 'MAIN_MENU';
  private score = 0;
  private lives = STARTING_LIVES;
  private levelNumber = 1;
  private currentClassicLevel: LevelDefinition = getLevel(1);
  private currentAdventureLevel: AdventureLevelDefinition = getAdventureLevel(1);
  private combo = 0;
  private launchSide = 1;
  private shieldActive = false;
  private activeEffects: ActiveEffect[] = [];
  private lastLevelBonus = 0;
  private lastLifeBonus = 0;
  private bricksDestroyedThisRun = 0;
  private isNewHighScore = false;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private stateBannerTimer = 0;
  private uidCounter = 0;

  // Adventure trackers
  private levelElapsed = 0;
  private timeRemaining: number | null = null;
  private livesLostInLevel = 0;
  private bombsTriggeredInLevel = 0;
  private bricksDestroyedByExplosion = 0;
  private iceDestroyedByExplosion = 0;
  private movingIceDestroyed = 0;
  private bricksDestroyedDuringMultiBall = 0;
  private multiBallBonusAwarded = false;
  private threeBombBonusAwarded = false;
  private guaranteedMultiBallDropped = false;
  private firstBombTipShown = false;
  private chainCounts = { length2Plus: 0, length3Plus: 0 };
  private starsEarned = 0;
  private frozenWorldComplete = false;
  private bossDefeatedThisLevel = false;

  // Ball speed progression (brick hits + time without a hit + per-level border hits)
  private brickHitsInLevel = 0;
  private wallHitsInLevel = 0;
  private timeSinceLastBrickHit = 0;
  private timeSpeedSteps = 0;
  private currentSpeedMultiplier = 1.0;

  // Banners & effects
  private chainBanner: string | null = null;
  private chainBannerTimer = 0;
  private noticeBanner: string | null = null;
  private noticeBannerTimer = 0;
  private flashAlpha = 0;
  private flashColor = '#FFFFFF';
  private snowstormTimer = 0;
  private snowstormBoostTimer = 0;

  private paddle: Paddle = {
    x: LOGICAL_WIDTH / 2,
    y: PADDLE_Y,
    width: PADDLE_DEFAULT_WIDTH,
    baseWidth: PADDLE_DEFAULT_WIDTH,
    height: PADDLE_HEIGHT,
    speed: PADDLE_SPEED,
    glowTimer: 0,
    laserCooldown: 0,
    slowTimer: 0,
    frozenShrinkTimer: 0,
  };

  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private powerUps: FallingPowerUp[] = [];
  private lasers: LaserBolt[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private popups: ScorePopup[] = [];
  private stars: { x: number; y: number; r: number; speed: number; alpha: number }[] = [];
  private snowflakes: { x: number; y: number; r: number; speed: number; drift: number }[] = [];

  private keys = new Set<string>();
  private pointerTargetX: number | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    settings: BreakoutSettings,
    callbacks: BreakoutCallbacks,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D canvas context');
    this.ctx = context;
    this.settings = settings;
    this.callbacks = callbacks;
    this.audio = new BreakoutAudioManager(settings);

    // Subscribe to deterministic BossEngine events
    this.bossManager.events.subscribe((ev) => {
      const boss = this.bossManager.getBoss();
      const cx = boss ? boss.x + boss.width / 2 : LOGICAL_WIDTH / 2;
      const cy = boss ? boss.y + boss.height / 2 : 130;

      if (ev.type === 'BossDamaged') {
        this.score += ev.damage * 20;
        this.audio.bossHit(ev.damage >= 10);
        this.spawnParticles(
          cx,
          cy,
          ev.damageType === 'Fireball' ? '#FCA5A5' : '#BAE6FD',
          ev.damage >= 10 ? 18 : 10,
          ev.damage >= 10 ? 1.3 : 1,
        );
        this.spawnPopup(cx, cy - 18, `-${ev.damage} HP`, ev.damage >= 10 ? '#FDE047' : '#FFFFFF', ev.damage >= 10);
        if (ev.damage >= 10) this.triggerShake(8, 0.2);
      } else if (ev.type === 'BossPhaseChanged') {
        this.audio.bossPhaseShift();
        this.flashColor = boss?.definition.id === 'ice_monster' ? '#38BDF8' : '#F59E0B';
        this.flashAlpha = 0.28;
        this.showNotice(`FASE ${ev.newPhase}: ${ev.phaseName}!`, 3.4);
        if (boss?.definition.id === 'ice_monster' && ev.newPhase === 3) {
          this.snowstormBoostTimer = 6;
        }
      } else if (ev.type === 'BossStunned') {
        this.audio.shieldBounce();
        this.triggerShake(10, 0.28);
        this.showNotice(`STUNNED! ${ev.reason} Kern is ${ev.durationSeconds}s kwetsbaar!`, 3.4);
        this.spawnPopup(cx, cy - 26, 'STUNNED!', '#FDE047', true);
      } else if (ev.type === 'BossAttackStarted') {
        if (ev.attackType === 'IceRain' || ev.attackType === 'FreezePaddle' || ev.attackType === 'IceBurst') {
          this.audio.snowstormWarning();
        }
      } else if (ev.type === 'BossDefeated') {
        this.score += ev.scoreBonus;
        this.bossDefeatedThisLevel = true;
        this.spawnPopup(cx, cy, `BOSS VERSLAGEN +${ev.scoreBonus}!`, '#FDE047', true);
      }
    });

    for (let i = 0; i < 42; i++) {
      this.stars.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        r: 0.8 + Math.random() * 1.6,
        speed: 6 + Math.random() * 14,
        alpha: 0.12 + Math.random() * 0.25,
      });
    }
    for (let i = 0; i < 70; i++) {
      this.snowflakes.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        r: 1.4 + Math.random() * 2.6,
        speed: 40 + Math.random() * 55,
        drift: -18 + Math.random() * 36,
      });
    }

    this.loadLevel(1);
    this.emitHud();
  }

  private nextId(prefix: string): string {
    this.uidCounter++;
    return `${prefix}-${this.uidCounter}`;
  }

  updateSettings(next: BreakoutSettings): void {
    this.settings = next;
    this.audio.updateSettings(next);
  }

  setMode(mode: BreakoutGameMode): void {
    this.mode = mode;
    this.loadLevel(1);
    this.emitHud();
  }

  setNewHighScoreFlag(flag: boolean): void {
    this.isNewHighScore = flag;
    this.emitHud();
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      this.elapsedTime += dt;

      if (this.state !== 'PAUSED') {
        this.accumulator += dt;
        while (this.accumulator >= FIXED_DT) {
          this.stepPhysics(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }

      this.render();
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.08) {
        this.hudSyncTimer = 0;
        this.emitHud();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.bossManager.events.clear();
    this.audio.dispose();
  }

  openLevelSelect(): void {
    this.audio.stopMusic();
    this.mode = 'adventure';
    this.state = 'LEVEL_SELECT';
    this.emitHud();
  }

  startNewGame(startLevel = 1, mode: BreakoutGameMode = this.mode): void {
    this.mode = mode;
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.combo = 0;
    this.bricksDestroyedThisRun = 0;
    this.lastLevelBonus = 0;
    this.lastLifeBonus = 0;
    this.isNewHighScore = false;
    this.frozenWorldComplete = false;
    this.clearEffects();
    this.loadLevel(startLevel);
    this.state = 'READY';
    this.audio.startMusic();
    this.emitHud();
  }

  startAdventureLevel(levelNum: number, resetCampaign = false): void {
    this.mode = 'adventure';
    if (resetCampaign || this.lives <= 0) {
      this.score = 0;
      this.lives = STARTING_LIVES;
      this.bricksDestroyedThisRun = 0;
    }
    this.combo = 0;
    this.isNewHighScore = false;
    this.frozenWorldComplete = false;
    this.clearEffects();
    this.loadLevel(levelNum);
    this.state = 'READY';
    this.audio.startMusic();
    this.emitHud();
  }

  restartCurrentLevel(): void {
    this.clearEffects();
    this.combo = 0;
    if (this.lives <= 0) this.lives = STARTING_LIVES;
    this.loadLevel(this.levelNumber);
    this.state = 'READY';
    this.audio.startMusic();
    this.emitHud();
  }

  quitToMenu(): void {
    this.audio.stopMusic();
    this.clearEffects();
    this.loadLevel(1);
    this.state = 'MAIN_MENU';
    this.emitHud();
  }

  nextLevel(): void {
    const total = this.getTotalLevels();
    if (this.levelNumber >= total) {
      this.state = 'GAME_WON';
      this.emitHud();
      return;
    }
    this.clearEffects();
    this.combo = 0;
    this.loadLevel(this.levelNumber + 1);
    this.state = 'READY';
    this.emitHud();
  }

  togglePause(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.state = 'PAUSED';
      this.emitHud();
    } else if (this.state === 'PAUSED') {
      this.state = this.balls.some((b) => !b.attachedToPaddle) ? 'PLAYING' : 'READY';
      this.emitHud();
    }
  }

  forcePause(): void {
    if (this.state === 'PLAYING' || this.state === 'READY') {
      this.state = 'PAUSED';
      this.emitHud();
    }
  }

  launchOrShoot(): void {
    if (this.state === 'READY') {
      this.launchAttachedBalls();
      this.state = 'PLAYING';
      this.emitHud();
      return;
    }
    if (this.state === 'PLAYING') {
      if (this.balls.some((b) => b.attachedToPaddle)) {
        this.launchAttachedBalls();
      } else if (this.hasEffect('laser_paddle')) {
        this.fireLasers();
      }
      return;
    }
    if (this.state === 'LEVEL_COMPLETE') {
      this.nextLevel();
    }
  }

  handleKeyDown(code: string): void {
    if (code === 'KeyP' || code === 'Escape') {
      this.togglePause();
      return;
    }
    if (code === 'Space') {
      this.launchOrShoot();
      return;
    }
    this.keys.add(code);
  }

  handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  clearInputs(): void {
    this.keys.clear();
    this.pointerTargetX = null;
  }

  setPointerLogicalX(x: number): void {
    this.pointerTargetX = clamp(x, this.paddle.width / 2, LOGICAL_WIDTH - this.paddle.width / 2);
  }

  private getTotalLevels(): number {
    return this.mode === 'adventure' ? ADVENTURE_LEVELS.length : BREAKOUT_LEVELS.length;
  }

  private getCurrentTheme(): LevelTheme {
    return this.mode === 'adventure' ? this.currentAdventureLevel.theme : this.currentClassicLevel.theme;
  }

  private getMaxActiveBalls(): number {
    return this.mode === 'adventure' ? this.currentAdventureLevel.maxBalls : 5;
  }

  private getSensitivityMultiplier(): number {
    if (this.settings.sensitivity === 'low') return 0.75;
    if (this.settings.sensitivity === 'high') return 1.3;
    return 1;
  }

  private hasEffect(type: ActiveEffect['type']): boolean {
    return this.activeEffects.some((e) => e.type === type);
  }

  private clearEffects(): void {
    this.activeEffects = [];
    this.shieldActive = false;
    this.paddle.slowTimer = 0;
    this.paddle.frozenShrinkTimer = 0;
    this.paddle.width = this.paddle.baseWidth;
    this.paddle.laserCooldown = 0;
  }

  private recomputePaddleWidth(): void {
    let w = this.paddle.baseWidth;
    if (this.hasEffect('expand_paddle')) w *= 1.5;
    else if (this.hasEffect('shrink_paddle')) w *= 0.7;
    if (this.paddle.frozenShrinkTimer > 0) w *= 0.78;
    this.paddle.width = clamp(w, 68, 260);
    this.paddle.x = clamp(this.paddle.x, this.paddle.width / 2, LOGICAL_WIDTH - this.paddle.width / 2);
  }

  private resetSpeedProgression(): void {
    this.brickHitsInLevel = 0;
    this.wallHitsInLevel = 0;
    this.timeSinceLastBrickHit = 0;
    this.timeSpeedSteps = 0;
    this.currentSpeedMultiplier = 1.0;
  }

  private getDesiredSpeedMultiplier(): number {
    return computeLevelSpeedMultiplier({
      levelNumber: this.levelNumber,
      brickHits: this.brickHitsInLevel,
      timeSteps: this.timeSpeedSteps,
      wallHits: this.wallHitsInLevel,
    });
  }

  private registerBrickHit(): void {
    this.brickHitsInLevel += 1;
    this.timeSinceLastBrickHit = 0;
  }

  private registerWallHit(ball: Ball): void {
    this.wallHitsInLevel += 1;
    this.currentSpeedMultiplier = this.getDesiredSpeedMultiplier();
    normalizeSpeed(ball, this.getTargetBallSpeed());
  }

  private getTargetBallSpeed(): number {
    let base =
      this.mode === 'adventure'
        ? this.currentAdventureLevel.ballSpeed
        : this.currentClassicLevel.ballSpeed;
    // Apply level speed progression (100%..150%), then temporary power-up modifiers
    base *= this.currentSpeedMultiplier;
    if (this.hasEffect('slow_ball')) base *= 0.7;
    if (this.hasEffect('fast_ball')) base *= 1.3;
    return clamp(base, 220, BALL_MAX_SPEED);
  }

  private loadLevel(levelNum: number): void {
    this.levelNumber = clamp(levelNum, 1, this.getTotalLevels());
    this.powerUps = [];
    this.lasers = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.bossManager.clear();
    this.chainBanner = null;
    this.chainBannerTimer = 0;
    this.noticeBanner = null;
    this.noticeBannerTimer = 0;
    this.flashAlpha = 0;

    this.levelElapsed = 0;
    this.livesLostInLevel = 0;
    this.bombsTriggeredInLevel = 0;
    this.bricksDestroyedByExplosion = 0;
    this.iceDestroyedByExplosion = 0;
    this.movingIceDestroyed = 0;
    this.bricksDestroyedDuringMultiBall = 0;
    this.multiBallBonusAwarded = false;
    this.threeBombBonusAwarded = false;
    this.guaranteedMultiBallDropped = false;
    this.firstBombTipShown = false;
    this.chainCounts = { length2Plus: 0, length3Plus: 0 };
    this.starsEarned = 0;
    this.snowstormTimer = 0;
    this.snowstormBoostTimer = 0;
    this.bossDefeatedThisLevel = false;

    if (this.mode === 'adventure') {
      this.currentAdventureLevel = getAdventureLevel(this.levelNumber);
      this.audio.setLevel(this.levelNumber, this.currentAdventureLevel.theme === 'frozen');
      this.paddle.baseWidth = this.currentAdventureLevel.paddleWidth;
      this.timeRemaining = this.currentAdventureLevel.timeLimitSeconds;
      this.bricks = buildAdventureBricks(this.currentAdventureLevel);

      if (this.currentAdventureLevel.boss) {
        this.bossManager.spawn(this.currentAdventureLevel.boss.kind);
      }
      if (this.currentAdventureLevel.snowstorm?.enabled) {
        this.snowstormTimer = this.currentAdventureLevel.snowstorm.intervalSeconds;
      }
    } else {
      this.currentClassicLevel = getLevel(this.levelNumber);
      this.audio.setLevel(this.levelNumber, false);
      this.paddle.baseWidth = PADDLE_DEFAULT_WIDTH;
      this.timeRemaining = null;
      this.bricks = buildBricksForLevel(this.currentClassicLevel);
    }

    this.resetSpeedProgression();
    this.resetPaddleAndBall();
  }

  private resetPaddleAndBall(): void {
    this.paddle.x = LOGICAL_WIDTH / 2;
    this.paddle.slowTimer = 0;
    this.paddle.frozenShrinkTimer = 0;
    this.recomputePaddleWidth();
    this.paddle.glowTimer = 0;

    const speed = this.getTargetBallSpeed();
    this.balls = [
      {
        id: this.nextId('ball'),
        x: this.paddle.x,
        y: this.paddle.y - this.paddle.height / 2 - BALL_RADIUS - 1,
        radius: BALL_RADIUS,
        velocityX: 0,
        velocityY: -speed,
        speed,
        active: true,
        attachedToPaddle: true,
        attachOffsetX: 0,
        variant: 'white',
        firePierceRemaining: 1,
        trail: [],
      },
    ];
  }

  private launchAttachedBalls(): void {
    const speed = this.getTargetBallSpeed();
    for (const ball of this.balls) {
      if (!ball.attachedToPaddle) continue;
      ball.attachedToPaddle = false;
      this.launchSide *= -1;
      const spreadDeg = 14 + Math.random() * 14;
      const angle = ((spreadDeg * Math.PI) / 180) * this.launchSide;
      ball.velocityX = speed * Math.sin(angle);
      ball.velocityY = -speed * Math.cos(angle);
      ball.speed = speed;
      ball.firePierceRemaining = 1;
      this.audio.paddleHit();
    }
  }

  private fireLasers(): void {
    if (this.paddle.laserCooldown > 0) return;
    this.paddle.laserCooldown = 0.24;
    const edgeOffset = this.paddle.width / 2 - 12;
    this.lasers.push(
      {
        id: this.nextId('lsr'),
        x: this.paddle.x - edgeOffset,
        y: this.paddle.y - this.paddle.height / 2 - 8,
        width: 4,
        height: 16,
        velocityY: -680,
        active: true,
      },
      {
        id: this.nextId('lsr'),
        x: this.paddle.x + edgeOffset,
        y: this.paddle.y - this.paddle.height / 2 - 8,
        width: 4,
        height: 16,
        velocityY: -680,
        active: true,
      },
    );
    this.audio.laserShoot();
  }

  private showNotice(text: string, duration = 3.2): void {
    this.noticeBanner = text;
    this.noticeBannerTimer = duration;
  }

  private showChain(text: string, duration = 1.9): void {
    this.chainBanner = text;
    this.chainBannerTimer = duration;
  }

  private pickPowerUpForCurrentLevel(): PowerUpType {
    if (this.mode === 'classic') {
      const pool: { type: PowerUpType; weight: number }[] = [
        { type: 'expand_paddle', weight: 18 },
        { type: 'slow_ball', weight: 14 },
        { type: 'multi_ball', weight: 14 },
        { type: 'laser_paddle', weight: 12 },
        { type: 'sticky_paddle', weight: 12 },
        { type: 'shield', weight: 10 },
        { type: 'extra_life', weight: 6 },
        { type: 'shrink_paddle', weight: 7 },
        { type: 'fast_ball', weight: 7 },
      ];
      const total = pool.reduce((a, b) => a + b.weight, 0);
      let roll = Math.random() * total;
      for (const item of pool) {
        roll -= item.weight;
        if (roll <= 0) return item.type;
      }
      return 'expand_paddle';
    }

    const cfg = this.currentAdventureLevel.powerUps;
    const pool: { type: PowerUpType; weight: number }[] = [
      { type: 'expand_paddle', weight: 16 },
      { type: 'slow_ball', weight: 12 },
      { type: 'shield', weight: 10 },
      { type: 'sticky_paddle', weight: 8 },
      { type: 'extra_life', weight: 5 },
    ];
    if (cfg.multiBall) pool.push({ type: 'multi_ball', weight: 22 });
    if (cfg.fireball) pool.push({ type: 'fireball', weight: 24 });
    if (cfg.laser) pool.push({ type: 'laser_paddle', weight: 16 });
    if (cfg.magnet) pool.push({ type: 'magnet_paddle', weight: 12 });
    if (cfg.timeFreeze) pool.push({ type: 'time_freeze', weight: 12 });
    if (cfg.megaBomb) pool.push({ type: 'mega_bomb', weight: 10 });

    const total = pool.reduce((a, b) => a + b.weight, 0);
    let roll = Math.random() * total;
    for (const item of pool) {
      roll -= item.weight;
      if (roll <= 0) return item.type;
    }
    return cfg.multiBall ? 'multi_ball' : 'expand_paddle';
  }

  private spawnPowerUp(x: number, y: number, forcedType?: PowerUpType): void {
    const type = forcedType ?? this.pickPowerUpForCurrentLevel();
    this.powerUps.push({
      id: this.nextId('pup'),
      type,
      x,
      y,
      width: 48,
      height: 22,
      velocityY: POWERUP_FALL_SPEED,
      active: true,
    });
  }

  private activatePowerUp(type: PowerUpType): void {
    this.audio.powerUpPickup();
    const meta = POWERUP_CATALOG[type];
    this.spawnPopup(this.paddle.x, this.paddle.y - 28, meta.label, meta.color, true);

    switch (type) {
      case 'expand_paddle':
        this.activeEffects = this.activeEffects.filter(
          (e) => e.type !== 'shrink_paddle' && e.type !== 'expand_paddle',
        );
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        this.recomputePaddleWidth();
        break;
      case 'shrink_paddle':
        this.activeEffects = this.activeEffects.filter(
          (e) => e.type !== 'expand_paddle' && e.type !== 'shrink_paddle',
        );
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        this.recomputePaddleWidth();
        break;
      case 'slow_ball':
        this.activeEffects = this.activeEffects.filter(
          (e) => e.type !== 'fast_ball' && e.type !== 'slow_ball',
        );
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        for (const ball of this.balls) normalizeSpeed(ball, this.getTargetBallSpeed());
        break;
      case 'fast_ball':
        this.activeEffects = this.activeEffects.filter(
          (e) => e.type !== 'slow_ball' && e.type !== 'fast_ball',
        );
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        for (const ball of this.balls) normalizeSpeed(ball, this.getTargetBallSpeed());
        break;
      case 'multi_ball': {
        const source = this.balls.find((b) => b.active) ?? this.balls[0];
        if (!source) break;
        const speed = this.getTargetBallSpeed();
        const maxBalls = this.getMaxActiveBalls();
        const offsets = [-0.45, 0.45];
        for (let i = 0; i < offsets.length; i++) {
          if (this.balls.length >= maxBalls) break;
          const baseAngle = Math.atan2(source.velocityX, -source.velocityY);
          const nextAngle = baseAngle + offsets[i];
          const variant = MULTI_BALL_VARIANTS[(this.balls.length + i) % MULTI_BALL_VARIANTS.length];
          this.balls.push({
            id: this.nextId('ball'),
            x: source.x,
            y: source.y,
            radius: BALL_RADIUS,
            velocityX: speed * Math.sin(nextAngle),
            velocityY: -Math.abs(speed * Math.cos(nextAngle)) || -speed * 0.65,
            speed,
            active: true,
            attachedToPaddle: false,
            attachOffsetX: 0,
            variant,
            firePierceRemaining: 1,
            trail: [],
          });
        }
        break;
      }
      case 'extra_life':
        if (this.lives < MAX_LIVES) this.lives++;
        break;
      case 'fireball':
        this.audio.fireballCast();
        this.activeEffects = this.activeEffects.filter((e) => e.type !== 'fireball');
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        for (const b of this.balls) b.firePierceRemaining = 1;
        this.flashColor = '#EF4444';
        this.flashAlpha = 0.22;
        break;
      case 'laser_paddle':
      case 'sticky_paddle':
      case 'magnet_paddle':
      case 'time_freeze':
        this.activeEffects = this.activeEffects.filter((e) => e.type !== type);
        this.activeEffects.push({ type, remaining: meta.duration, duration: meta.duration });
        break;
      case 'shield':
        this.shieldActive = true;
        break;
      case 'mega_bomb': {
        const alive = this.bricks.filter((b) => b.destructible && !b.destroyed && b.health > 0);
        if (alive.length > 0) {
          const target = alive[Math.floor(Math.random() * alive.length)];
          const cx = target.x + target.width / 2;
          const cy = target.y + target.height / 2;
          this.shockwaves.push({
            x: cx,
            y: cy,
            radius: 16,
            maxRadius: 230,
            color: '#FB923C',
            life: 0.45,
            maxLife: 0.45,
          });
          this.triggerShake(11, 0.3);
          this.audio.chainExplosion(4);
          this.flashColor = '#FDBA74';
          this.flashAlpha = 0.3;
          for (const b of alive) {
            if (Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy) <= 170) {
              this.damageBrick(b, { fromExplosion: true, forceDestroy: true });
            }
          }
          this.bossManager.handleExplosion(cx, cy, 200, `mb-${Math.round(this.elapsedTime * 100)}`);
        }
        break;
      }
    }
    this.emitHud();
  }

  private spawnParticles(x: number, y: number, color: string, count = 12, speedScale = 1): void {
    if (!this.settings.particlesEnabled) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (60 + Math.random() * 190) * speedScale;
      const maxLife = 0.28 + Math.random() * 0.36;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        size: 3 + Math.random() * 4.2,
        color,
        life: maxLife,
        maxLife,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, large = false): void {
    this.popups.push({ x, y, text, color, life: large ? 1.15 : 0.9, maxLife: large ? 1.15 : 0.9, large });
  }

  private triggerShake(intensity = 7, duration = 0.22): void {
    if (!this.settings.screenShakeEnabled) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private awardDestroyedBrick(brick: Brick, fromExplosion: boolean): void {
    this.combo += 1;
    const mult = getComboMultiplier(this.combo);
    const pts = Math.round(brick.score * mult);
    this.score += pts;
    this.bricksDestroyedThisRun += 1;

    if (this.balls.length >= 2) {
      this.bricksDestroyedDuringMultiBall += 1;
      if (
        this.mode === 'adventure' &&
        this.levelNumber === 5 &&
        !this.multiBallBonusAwarded &&
        this.bricksDestroyedDuringMultiBall >= 10
      ) {
        this.multiBallBonusAwarded = true;
        this.score += 500;
        this.spawnPopup(LOGICAL_WIDTH / 2, 180, 'MULTI-BALL BONUS +500!', '#C084FC', true);
      }
    }

    if (fromExplosion) {
      this.bricksDestroyedByExplosion += 1;
      if (brick.wasIce || brick.type === 'ice' || brick.type === 'reinforced_ice' || brick.type === 'moving_ice') {
        this.iceDestroyedByExplosion += 1;
      }
    }
    if (brick.type === 'moving_ice') this.movingIceDestroyed += 1;

    const cx = brick.x + brick.width / 2;
    const cy = brick.y + brick.height / 2;
    const isIce = brick.wasIce || brick.type === 'ice' || brick.type === 'reinforced_ice' || brick.type === 'moving_ice';

    this.spawnParticles(cx, cy, isIce ? '#BAE6FD' : brick.color, isIce ? 16 : 12, 1.05);
    this.spawnPopup(
      cx,
      cy,
      mult > 1 ? `+${pts} (${mult}x)` : `+${pts}`,
      isIce ? '#E0F2FE' : '#F8FAFC',
    );

    if (brick.type === 'fire') {
      this.activatePowerUp('fireball');
    } else if (brick.type === 'bonus') {
      this.spawnPowerUp(cx, cy);
    } else if (
      this.mode === 'adventure' &&
      this.currentAdventureLevel.powerUps.enabled &&
      this.currentAdventureLevel.powerUps.guaranteedMultiBallRow !== undefined &&
      !this.guaranteedMultiBallDropped &&
      brick.row === this.currentAdventureLevel.powerUps.guaranteedMultiBallRow
    ) {
      this.guaranteedMultiBallDropped = true;
      this.spawnPowerUp(cx, cy, 'multi_ball');
      this.showNotice('Multi-Ball gedropt! Vang hem op voor 3 ballen!', 2.6);
    } else if (!fromExplosion) {
      const chance =
        this.mode === 'adventure'
          ? this.currentAdventureLevel.powerUps.enabled
            ? this.currentAdventureLevel.powerUps.dropChance
            : 0
          : this.currentClassicLevel.powerUpDropChance;
      if (chance > 0 && Math.random() < chance) {
        this.spawnPowerUp(cx, cy);
      }
    }
  }

  private damageBrick(
    brick: Brick,
    options: { fromExplosion?: boolean; forceDestroy?: boolean; isFireball?: boolean; ballVariant?: BallVariant } = {},
  ): void {
    if (!brick.destructible || brick.destroyed || brick.health <= 0) {
      brick.hitFlash = 0.14;
      if (!options.fromExplosion) this.audio.wallHit();
      return;
    }

    if (brick.type === 'invisible' && !brick.revealed) {
      brick.revealed = true;
      brick.hitFlash = 0.2;
      if (!options.fromExplosion) this.registerBrickHit();
      this.audio.brickHit(this.combo);
      return;
    }

    if (!options.fromExplosion) {
      this.registerBrickHit();
    }

    if (isExplosiveBrick(brick) && !options.fromExplosion) {
      const radius = this.mode === 'adventure' ? this.currentAdventureLevel.explosions.radius : 1;
      const result = resolveExplosionChain(brick, this.bricks, radius);

      this.bombsTriggeredInLevel += result.triggeredBombs.length;
      if (
        this.mode === 'adventure' &&
        this.levelNumber === 6 &&
        !this.firstBombTipShown &&
        this.currentAdventureLevel.firstBombTip
      ) {
        this.firstBombTipShown = true;
        this.showNotice(this.currentAdventureLevel.firstBombTip, 4.2);
      }
      if (
        this.mode === 'adventure' &&
        this.levelNumber === 6 &&
        !this.threeBombBonusAwarded &&
        this.bombsTriggeredInLevel >= 3
      ) {
        this.threeBombBonusAwarded = true;
        this.score += 500;
        this.spawnPopup(LOGICAL_WIDTH / 2, 195, '3 BOMMEN BONUS +500!', '#FDBA74', true);
      }

      if (result.chainLength >= 2) {
        this.chainCounts.length2Plus += 1;
        if (result.chainLength >= 3) this.chainCounts.length3Plus += 1;
        const bonus = getChainBonusPoints(result.chainLength);
        this.score += bonus;
        const label =
          result.chainLength >= 4
            ? `MEGA CHAIN ×${result.chainLength}  +${bonus}`
            : `CHAIN ×${result.chainLength}  +${bonus}`;
        this.showChain(label, 2.2);
        this.audio.chainExplosion(result.chainLength);
      } else {
        this.audio.brickDestroy(this.combo, true);
      }

      this.triggerShake(Math.min(14, 7 + result.chainLength * 2), 0.3);
      this.flashColor = '#FDBA74';
      this.flashAlpha = Math.min(0.4, 0.16 + result.chainLength * 0.05);

      for (const origin of result.blastOrigins) {
        this.shockwaves.push({
          x: origin.x,
          y: origin.y,
          radius: 14,
          maxRadius: origin.radius,
          color: '#FB923C',
          life: 0.38,
          maxLife: 0.38,
        });
        this.spawnParticles(origin.x, origin.y, '#F97316', 24, 1.45);
        this.bossManager.handleExplosion(
          origin.x,
          origin.y,
          origin.radius + 70,
          `${origin.x.toFixed(0)}-${origin.y.toFixed(0)}-${Math.round(this.elapsedTime * 10)}`,
        );
      }

      for (const db of result.destroyedBricks) {
        this.awardDestroyedBrick(db, db.id !== brick.id);
      }
      for (const damaged of result.damagedBricks) {
        if (!damaged.destroyed) {
          this.audio.iceCrack();
          this.spawnParticles(damaged.x + damaged.width / 2, damaged.y + damaged.height / 2, '#BAE6FD', 9, 0.9);
        }
      }
      return;
    }

    const dmg = options.forceDestroy
      ? brick.health
      : options.isFireball || options.ballVariant === 'red'
        ? 2
        : 1;
    const prevHp = brick.health;
    brick.health = Math.max(0, brick.health - dmg);
    brick.hitFlash = 0.16;

    const cx = brick.x + brick.width / 2;
    const cy = brick.y + brick.height / 2;
    const isIce = brick.type === 'ice' || brick.type === 'reinforced_ice' || brick.type === 'moving_ice';

    if (brick.health > 0) {
      if (isIce) {
        this.audio.iceCrack();
        this.spawnParticles(cx, cy, '#BAE6FD', 8, 0.8);
        if (brick.type === 'ice' && prevHp === 2) {
          this.score += 50;
          this.spawnPopup(cx, cy, 'Ontdooid! +50', '#BAE6FD');
        }
      } else {
        this.audio.brickHit(this.combo);
        this.spawnParticles(cx, cy, brick.color, 5, 0.7);
      }
      return;
    }

    brick.destroyed = true;
    this.audio.brickDestroy(this.combo, false);
    this.awardDestroyedBrick(brick, Boolean(options.fromExplosion));
  }

  private spawnBossMinionBricks(types: ('ice' | 'explosive' | 'normal')[]): void {
    const row = 3;
    const cols = 12;
    const totalGap = (cols - 1) * 6;
    const brickWidth = (1112 - totalGap) / cols;
    const startCols = [2, 5, 9];
    for (let i = 0; i < types.length; i++) {
      const col = startCols[i % startCols.length];
      if (this.bricks.some((b) => !b.destroyed && b.row === row && b.col === col)) continue;
      const t = types[i];
      const x = 84 + col * (brickWidth + 6);
      const y = 216 + row * (26 + 6);
      this.bricks.push({
        id: this.nextId('bmin'),
        type: t,
        x,
        y,
        originX: x,
        originY: y,
        width: brickWidth,
        height: 26,
        health: t === 'ice' ? 2 : 1,
        maxHealth: t === 'ice' ? 2 : 1,
        score: t === 'ice' ? 200 : 150,
        color: t === 'ice' ? '#7DD3FC' : t === 'explosive' ? '#F97316' : '#10B981',
        destructible: true,
        hitFlash: 0.25,
        row,
        col,
        destroyed: false,
        wasIce: t === 'ice',
        explosionRadius: 1,
      });
    }
  }

  private triggerSnowstormFreeze(): void {
    const cfg = this.currentAdventureLevel.snowstorm;
    if (!cfg || !cfg.enabled) return;
    const candidates = this.bricks.filter(
      (b) => b.destructible && !b.destroyed && b.health > 0 && b.type === 'normal',
    );
    this.audio.snowstormWarning();
    this.snowstormBoostTimer = 5;
    this.showNotice('SNEEUWSTORM! Normale stenen zijn bevroren!', 3.2);

    const count = Math.min(cfg.freezeCount, candidates.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const target = candidates.splice(idx, 1)[0];
      target.type = 'ice';
      target.wasIce = true;
      target.health = 2;
      target.maxHealth = 2;
      target.score = 200;
      target.color = '#7DD3FC';
      target.hitFlash = 0.35;
      this.spawnParticles(target.x + target.width / 2, target.y + target.height / 2, '#BAE6FD', 10, 0.8);
    }
  }

  private computeObjectives(): ObjectiveProgress[] {
    if (this.mode !== 'adventure') return [];
    const totalDestructible = this.bricks.filter((b) => b.destructible).length;
    const remaining = this.bricks.filter((b) => b.destructible && !b.destroyed && b.health > 0).length;
    const destroyed = totalDestructible - remaining;

    return this.currentAdventureLevel.objectives.map((obj) => {
      let current = 0;
      let completed = false;
      switch (obj.type) {
        case 'DESTROY_ALL_BRICKS':
          current = destroyed;
          completed = remaining === 0;
          break;
        case 'NO_LIFE_LOST':
          current = this.livesLostInLevel === 0 ? 1 : 0;
          completed = this.livesLostInLevel === 0;
          break;
        case 'FINISH_WITHIN_SECONDS':
          current = Math.round(this.levelElapsed);
          completed = this.levelElapsed <= obj.target;
          break;
        case 'MIN_TIME_REMAINING':
          current = Math.round(this.timeRemaining ?? 0);
          completed = (this.timeRemaining ?? 0) >= obj.target;
          break;
        case 'DESTROY_WITH_MULTIBALL':
          current = this.bricksDestroyedDuringMultiBall;
          completed = this.bricksDestroyedDuringMultiBall >= obj.target;
          break;
        case 'TRIGGER_BOMBS':
          current = this.bombsTriggeredInLevel;
          completed = this.bombsTriggeredInLevel >= obj.target && remaining === 0;
          break;
        case 'DESTROY_BY_EXPLOSION':
          current = this.bricksDestroyedByExplosion;
          completed = this.bricksDestroyedByExplosion >= obj.target;
          break;
        case 'CHAIN_REACTION': {
          const minLen = obj.minimumChainLength ?? 2;
          current = minLen >= 3 ? this.chainCounts.length3Plus : this.chainCounts.length2Plus;
          completed = obj.required
            ? current >= obj.target && remaining === 0
            : current >= obj.target;
          break;
        }
        case 'DESTROY_ICE_BY_EXPLOSION':
          current = this.iceDestroyedByExplosion;
          completed = this.iceDestroyedByExplosion >= obj.target;
          break;
        case 'DESTROY_MOVING_ICE':
          current = this.movingIceDestroyed;
          completed = this.movingIceDestroyed >= obj.target;
          break;
        case 'DEFEAT_BOSS':
          current = this.bossDefeatedThisLevel ? 1 : 0;
          completed = this.bossDefeatedThisLevel;
          break;
      }
      return {
        id: obj.id,
        label: obj.label,
        current: Math.min(current, obj.target),
        target: obj.target,
        completed,
        required: obj.required,
      };
    });
  }

  private completeCurrentLevel(): void {
    const levelBonus = this.mode === 'adventure' ? this.currentAdventureLevel.levelBonus : 1000;
    this.score += levelBonus;
    this.lastLevelBonus = levelBonus;

    let stars = 1;
    let isWorld2Boss = false;
    if (this.mode === 'adventure') {
      const objs = this.computeObjectives();
      const bonusesDone = objs.filter((o) => !o.required && o.completed).length;
      stars = Math.max(1, Math.min(3, 1 + bonusesDone));
      this.starsEarned = stars;
      isWorld2Boss = this.levelNumber === 14;
      this.frozenWorldComplete = isWorld2Boss;
    }

    this.callbacks.onLevelComplete?.({
      mode: this.mode,
      level: this.levelNumber,
      score: this.score,
      stars,
      frozenWorldComplete: isWorld2Boss,
    });

    const total = this.getTotalLevels();
    if (this.levelNumber >= total) {
      const lifeBonus = this.lives * 500;
      this.score += lifeBonus;
      this.lastLifeBonus = lifeBonus;
      this.state = 'GAME_WON';
      this.audio.stopMusic();
      this.audio.bossVictory();
      this.callbacks.onRunFinished({
        mode: this.mode,
        won: true,
        score: this.score,
        level: this.levelNumber,
        bricksDestroyed: this.bricksDestroyedThisRun,
        remainingLivesBonus: lifeBonus,
      });
    } else {
      this.state = 'LEVEL_COMPLETE';
      if (this.bossDefeatedThisLevel) this.audio.bossVictory();
      else this.audio.levelComplete();
    }
    this.emitHud();
  }

  private stepPhysics(dt: number): void {
    const isFrozen = this.getCurrentTheme() === 'frozen';

    for (const s of this.stars) {
      s.y += s.speed * dt;
      if (s.y > LOGICAL_HEIGHT) {
        s.y = -4;
        s.x = Math.random() * LOGICAL_WIDTH;
      }
    }
    if (isFrozen) {
      const boost = this.snowstormBoostTimer > 0 ? 2.4 : 1;
      for (const f of this.snowflakes) {
        f.y += f.speed * boost * dt;
        f.x += f.drift * boost * dt;
        if (f.y > LOGICAL_HEIGHT + 6) {
          f.y = -6;
          f.x = Math.random() * LOGICAL_WIDTH;
        }
        if (f.x < -8) f.x = LOGICAL_WIDTH + 6;
        if (f.x > LOGICAL_WIDTH + 8) f.x = -6;
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    if (this.chainBannerTimer > 0) {
      this.chainBannerTimer = Math.max(0, this.chainBannerTimer - dt);
      if (this.chainBannerTimer === 0) this.chainBanner = null;
    }
    if (this.noticeBannerTimer > 0) {
      this.noticeBannerTimer = Math.max(0, this.noticeBannerTimer - dt);
      if (this.noticeBannerTimer === 0) this.noticeBanner = null;
    }
    if (this.snowstormBoostTimer > 0) this.snowstormBoostTimer = Math.max(0, this.snowstormBoostTimer - dt);
    if (this.paddle.glowTimer > 0) this.paddle.glowTimer = Math.max(0, this.paddle.glowTimer - dt);
    if (this.paddle.laserCooldown > 0) this.paddle.laserCooldown = Math.max(0, this.paddle.laserCooldown - dt);
    if (this.paddle.slowTimer > 0) this.paddle.slowTimer = Math.max(0, this.paddle.slowTimer - dt);
    if (this.paddle.frozenShrinkTimer > 0) {
      this.paddle.frozenShrinkTimer = Math.max(0, this.paddle.frozenShrinkTimer - dt);
      if (this.paddle.frozenShrinkTimer === 0) this.recomputePaddleWidth();
    }

    for (const b of this.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.radius = sw.maxRadius * (1 - sw.life / sw.maxLife);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y -= 42 * dt;
    }

    if (this.state === 'LIFE_LOST') {
      this.stateBannerTimer -= dt;
      if (this.stateBannerTimer <= 0) {
        if (this.lives <= 0) {
          this.state = 'GAME_OVER';
          this.audio.stopMusic();
          this.audio.gameOver();
          this.callbacks.onRunFinished({
            mode: this.mode,
            won: false,
            score: this.score,
            level: this.levelNumber,
            bricksDestroyed: this.bricksDestroyedThisRun,
            remainingLivesBonus: 0,
          });
        } else {
          this.clearEffects();
          this.resetSpeedProgression();
          this.resetPaddleAndBall();
          this.state = 'READY';
        }
        this.emitHud();
      }
      return;
    }

    if (this.state !== 'READY' && this.state !== 'PLAYING') return;

    // Paddle movement — Freeze Paddle spec: 0.6× speed multiplier, extends duration without stacking
    const moveDir =
      (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
    const freezeSpeedMult = this.paddle.slowTimer > 0 ? 0.6 : 1;
    const sens = this.getSensitivityMultiplier() * freezeSpeedMult;
    if (moveDir !== 0) {
      this.pointerTargetX = null;
      this.paddle.x += moveDir * this.paddle.speed * sens * dt;
    } else if (this.pointerTargetX !== null) {
      const diff = this.pointerTargetX - this.paddle.x;
      const maxStep = this.paddle.speed * 1.9 * sens * dt;
      if (Math.abs(diff) <= maxStep) this.paddle.x = this.pointerTargetX;
      else this.paddle.x += Math.sign(diff) * maxStep;
    }
    this.paddle.x = clamp(this.paddle.x, this.paddle.width / 2, LOGICAL_WIDTH - this.paddle.width / 2);

    if (this.state === 'READY') {
      for (const ball of this.balls) {
        if (ball.attachedToPaddle) {
          ball.x = this.paddle.x + ball.attachOffsetX;
          ball.y = this.paddle.y - this.paddle.height / 2 - ball.radius - 1;
          ball.trail = [];
        }
      }
      return;
    }

    // Active timers
    this.levelElapsed += dt;
    if (this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.state = 'LEVEL_FAILED';
        this.audio.gameOver();
        this.emitHud();
        return;
      }
    }

    let speedChanged = false;
    let widthChanged = false;
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const eff = this.activeEffects[i];
      eff.remaining -= dt;
      if (eff.remaining <= 0) {
        this.activeEffects.splice(i, 1);
        if (eff.type === 'slow_ball' || eff.type === 'fast_ball') speedChanged = true;
        if (eff.type === 'expand_paddle' || eff.type === 'shrink_paddle') widthChanged = true;
      }
    }
    if (widthChanged) this.recomputePaddleWidth();
    if (speedChanged) {
      for (const ball of this.balls) normalizeSpeed(ball, this.getTargetBallSpeed());
    }

    // Gradual ball speed scaling: +5% every 10 brick hits, +5% every 30s without a hit, max 150%
    this.timeSinceLastBrickHit += dt;
    if (this.timeSinceLastBrickHit >= 30) {
      this.timeSinceLastBrickHit -= 30;
      this.timeSpeedSteps += 1;
    }
    const desiredMult = this.getDesiredSpeedMultiplier();
    if (Math.abs(desiredMult - this.currentSpeedMultiplier) > 0.0005) {
      const blend = Math.min(1, dt * 2.5);
      this.currentSpeedMultiplier += (desiredMult - this.currentSpeedMultiplier) * blend;
      const targetSpeed = this.getTargetBallSpeed();
      for (const ball of this.balls) {
        if (!ball.attachedToPaddle) {
          normalizeSpeed(ball, targetSpeed);
        }
      }
    }

    const timeFrozen = this.hasEffect('time_freeze');
    stepMovingBricks(this.bricks, dt, timeFrozen);

    if (this.mode === 'adventure' && this.currentAdventureLevel.snowstorm?.enabled && !timeFrozen) {
      this.snowstormTimer -= dt;
      if (this.snowstormTimer <= 0) {
        this.snowstormTimer = this.currentAdventureLevel.snowstorm.intervalSeconds;
        this.triggerSnowstormFreeze();
      }
    }

    // Boss Engine update
    const bossTick = this.bossManager.update(dt, timeFrozen, this.paddle);
    if (bossTick.spawnBricks) {
      this.spawnBossMinionBricks(bossTick.spawnBricks);
    }
    if (bossTick.hitPaddleWithProjectile) {
      const proj = bossTick.hitPaddleWithProjectile;
      if (proj.appliesFreeze) {
        // Spec: extends duration (5s), never stacks multiplier!
        this.paddle.slowTimer = Math.max(this.paddle.slowTimer, 5);
        this.spawnPopup(this.paddle.x, this.paddle.y - 26, 'Freeze! (5s)', '#7DD3FC');
        this.audio.iceCrack();
      } else {
        this.triggerShake(7, 0.2);
        this.paddle.slowTimer = Math.max(this.paddle.slowTimer, 2.2);
        this.spawnPopup(this.paddle.x, this.paddle.y - 26, 'Geraakt!', '#FDBA74');
        this.audio.bossHit(false);
      }
    }
    if (bossTick.justDefeated) {
      // Big finale shatter explosion & complete level!
      const b = this.bossManager.getBoss();
      const bx = b ? b.x + b.width / 2 : LOGICAL_WIDTH / 2;
      const by = b ? b.y + b.height / 2 : 120;
      const color = b?.definition.id === 'ice_monster' ? '#7DD3FC' : '#FDBA74';
      this.shockwaves.push({ x: bx, y: by, radius: 20, maxRadius: 360, color, life: 0.72, maxLife: 0.72 });
      this.spawnParticles(bx, by, color, 70, 1.9);
      this.spawnParticles(bx, by, '#FFFFFF', 40, 1.5);
      this.triggerShake(16, 0.55);
      this.flashColor = color;
      this.flashAlpha = 0.5;
      this.completeCurrentLevel();
      return;
    }

    if (this.keys.has('Space') && this.hasEffect('laser_paddle')) this.fireLasers();

    // Update lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.y += l.velocityY * dt;
      if (l.y + l.height < 0) {
        this.lasers.splice(i, 1);
        continue;
      }
      let hitAny = false;
      const bossLaserHit = this.bossManager.handleLaserHit(l.x, l.y, l.width, l.height, l.id);
      if (bossLaserHit) {
        hitAny = true;
      } else {
        for (const b of this.bricks) {
          if (b.destructible && (b.destroyed || b.health <= 0)) continue;
          if (detectCircleRect(l.x, l.y, 4, b.x, b.y, b.width, b.height).hit) {
            this.damageBrick(b);
            hitAny = true;
            break;
          }
        }
      }
      if (hitAny) this.lasers.splice(i, 1);
    }

    // Update falling power-ups
    const pLeft = this.paddle.x - this.paddle.width / 2;
    const pTop = this.paddle.y - this.paddle.height / 2;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pup = this.powerUps[i];
      pup.y += pup.velocityY * dt;
      if (pup.y - pup.height / 2 > LOGICAL_HEIGHT) {
        this.powerUps.splice(i, 1);
        continue;
      }
      const overlaps =
        pup.x + pup.width / 2 >= pLeft &&
        pup.x - pup.width / 2 <= pLeft + this.paddle.width &&
        pup.y + pup.height / 2 >= pTop &&
        pup.y - pup.height / 2 <= pTop + this.paddle.height;
      if (overlaps) {
        this.activatePowerUp(pup.type);
        this.powerUps.splice(i, 1);
      }
    }

    // Update balls
    const isFireball = this.hasEffect('fireball');
    const isMagnet = this.hasEffect('magnet_paddle');

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      if (ball.attachedToPaddle) {
        ball.x = clamp(this.paddle.x + ball.attachOffsetX, ball.radius, LOGICAL_WIDTH - ball.radius);
        ball.y = this.paddle.y - this.paddle.height / 2 - ball.radius - 1;
        continue;
      }

      if (this.settings.ballTrailEnabled) {
        ball.trail.push({ x: ball.x, y: ball.y });
        const maxLen = Math.round(7 + (ball.speed / BALL_MAX_SPEED) * 14);
        while (ball.trail.length > maxLen) ball.trail.shift();
      } else if (ball.trail.length > 0) {
        ball.trail = [];
      }

      if (isMagnet && ball.velocityY > 0 && ball.y > LOGICAL_HEIGHT * 0.45) {
        const pull = clamp(this.paddle.x - ball.x, -260, 260);
        ball.velocityX += pull * 1.45 * dt;
        normalizeSpeed(ball, this.getTargetBallSpeed());
      }

      ball.x += ball.velocityX * dt;
      ball.y += ball.velocityY * dt;

      const wallHit = applyWallCollisions(ball);
      if (wallHit) {
        this.registerWallHit(ball);
        this.audio.wallHit();
      }

      if (this.shieldActive && ball.velocityY > 0 && ball.y + ball.radius >= LOGICAL_HEIGHT - 16) {
        ball.y = LOGICAL_HEIGHT - 16 - ball.radius;
        ball.velocityY = -Math.abs(ball.velocityY);
        this.shieldActive = false;
        this.audio.shieldBounce();
        this.spawnParticles(ball.x, LOGICAL_HEIGHT - 16, '#38BDF8', 18, 1.1);
        this.spawnPopup(ball.x, LOGICAL_HEIGHT - 36, 'Shield Saved!', '#38BDF8');
      }

      if (resolveBallPaddleCollision(ball, this.paddle)) {
        this.paddle.glowTimer = 0.24;
        ball.firePierceRemaining = 1;
        this.combo = 0;
        if (this.hasEffect('sticky_paddle')) {
          ball.attachedToPaddle = true;
          ball.attachOffsetX = clamp(
            ball.x - this.paddle.x,
            -this.paddle.width / 2 + 12,
            this.paddle.width / 2 - 12,
          );
        }
        this.audio.paddleHit();
      }

      // Boss part collision via BossCollisionSystem
      const bossHit = this.bossManager.handleBallHit(ball, isFireball ? 'Fireball' : 'Ball');
      if (bossHit) {
        ball.x += bossHit.nx * bossHit.penetration;
        ball.y += bossHit.ny * bossHit.penetration;
        const refl = reflectVelocity(ball.velocityX, ball.velocityY, bossHit.nx, bossHit.ny);
        ball.velocityX = refl.vx;
        ball.velocityY = refl.vy;
        normalizeSpeed(ball, this.getTargetBallSpeed());
        if (!bossHit.damageResult?.applied) {
          this.audio.wallHit();
        }
      }

      // Brick collision
      const brickHit = findEarliestBrickHit(ball, this.bricks);
      if (brickHit) {
        const { brick, hit } = brickHit;
        const canPierce = isFireball && brick.destructible && ball.firePierceRemaining > 0;
        if (canPierce) {
          ball.firePierceRemaining -= 1;
          this.damageBrick(brick, { isFireball: true, ballVariant: ball.variant });
        } else {
          ball.x += hit.nx * hit.penetration;
          ball.y += hit.ny * hit.penetration;
          const refl = reflectVelocity(ball.velocityX, ball.velocityY, hit.nx, hit.ny);
          const moveBoost = (brick.vx ?? 0) * 0.25;
          ball.velocityX = refl.vx + moveBoost;
          ball.velocityY = refl.vy;
          normalizeSpeed(ball, this.getTargetBallSpeed());
          this.damageBrick(brick, { isFireball, ballVariant: ball.variant });
        }
      }

      if (ball.y - ball.radius > LOGICAL_HEIGHT) {
        this.balls.splice(i, 1);
      }
    }

    // Priority rule: If boss entered Dying in same step as last ball dropped, Victory wins!
    const currentBoss = this.bossManager.getBoss();
    if (currentBoss && currentBoss.state === 'Dying') {
      return;
    }

    // Non-boss level cleared
    if (!this.bossManager.hasLivingOrDyingBoss() && isLevelCleared(this.bricks)) {
      this.completeCurrentLevel();
      return;
    }

    // Final ball lost check
    if (this.balls.length === 0) {
      this.lives = Math.max(0, this.lives - 1);
      this.livesLostInLevel += 1;
      this.combo = 0;
      this.audio.lifeLost();
      this.triggerShake(6, 0.2);
      this.state = 'LIFE_LOST';
      this.stateBannerTimer = 1.05;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const remaining = this.bricks.filter((b) => b.destructible && !b.destroyed && b.health > 0).length;
    const isAdv = this.mode === 'adventure';
    this.callbacks.onHudUpdate({
      mode: this.mode,
      state: this.state,
      score: this.score,
      lives: this.lives,
      level: this.levelNumber,
      levelName: isAdv ? this.currentAdventureLevel.name : this.currentClassicLevel.name,
      world: isAdv ? this.currentAdventureLevel.world : 1,
      worldName: isAdv ? this.currentAdventureLevel.worldName : 'Classic Arcade',
      totalLevels: this.getTotalLevels(),
      combo: this.combo,
      comboMultiplier: getComboMultiplier(this.combo),
      bricksRemaining: remaining,
      activeBalls: this.balls.length,
      maxBalls: this.getMaxActiveBalls(),
      shieldActive: this.shieldActive,
      activeEffects: this.activeEffects.map((e) => ({ ...e })),
      lastLevelBonus: this.lastLevelBonus,
      lastLifeBonus: this.lastLifeBonus,
      bricksDestroyedThisRun: this.bricksDestroyedThisRun,
      isNewHighScore: this.isNewHighScore,
      timeRemaining: this.timeRemaining,
      timeElapsed: this.levelElapsed,
      timeLimit: isAdv ? this.currentAdventureLevel.timeLimitSeconds : null,
      chainBanner: this.chainBanner,
      noticeBanner: this.noticeBanner,
      introText: isAdv ? this.currentAdventureLevel.introText : null,
      snowstormActive: this.snowstormBoostTimer > 0,
      frozenWorldComplete: this.frozenWorldComplete,
      boss: this.bossManager.getHudSnapshot(),
      objectives: this.computeObjectives(),
      starsEarned: this.starsEarned,
      bestStarsForLevel: 0,
      paddleSlowed: this.paddle.slowTimer > 0,
      paddleFrozen: this.paddle.frozenShrinkTimer > 0,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const theme = THEME_BG[this.getCurrentTheme()];
    const isFrozen = this.getCurrentTheme() === 'frozen';

    ctx.save();
    if (this.shakeTimer > 0 && this.settings.screenShakeEnabled) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.25);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, this.settings.highContrast ? '#000000' : theme.top);
    bgGrad.addColorStop(1, this.settings.highContrast ? '#040404' : theme.bottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (!this.settings.highContrast) {
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      for (let x = 0; x <= LOGICAL_WIDTH; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, LOGICAL_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= LOGICAL_HEIGHT; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_WIDTH, y);
        ctx.stroke();
      }
      for (const s of this.stars) {
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isFrozen) {
        const intensity = this.snowstormBoostTimer > 0 ? 0.68 : 0.34;
        for (const f of this.snowflakes) {
          ctx.fillStyle = `rgba(224, 242, 254, ${intensity})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Hint overlays
    if (this.state === 'PLAYING' && this.settings.hintDifficulty !== 'hard' && this.settings.hintDifficulty !== 'expert') {
      this.drawHints(ctx);
    }

    // 2. Bricks
    for (const b of this.bricks) {
      if (b.destructible && (b.destroyed || b.health <= 0)) continue;
      this.drawBrick(ctx, b);
    }

    // 3–5. Boss body, parts, shields & telegraphs
    const boss = this.bossManager.getBoss();
    if (boss && boss.state !== 'Defeated') {
      this.drawBoss(ctx, boss);
    }

    // Shield line
    if (this.shieldActive) {
      const pulse = 0.72 + Math.sin(this.elapsedTime * 6) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(16, LOGICAL_HEIGHT - 16);
      ctx.lineTo(LOGICAL_WIDTH - 16, LOGICAL_HEIGHT - 16);
      ctx.stroke();
      ctx.restore();
    }

    // Falling power-ups
    for (const pup of this.powerUps) {
      const meta = POWERUP_CATALOG[pup.type];
      const rx = pup.x - pup.width / 2;
      const ry = pup.y - pup.height / 2;
      ctx.save();
      ctx.fillStyle = meta.color;
      ctx.shadowColor = meta.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(rx, ry, pup.width, pup.height, 6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0B1220';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.short, pup.x, pup.y + 0.5);
      ctx.restore();
    }

    // Lasers
    for (const l of this.lasers) {
      ctx.save();
      ctx.fillStyle = '#FACC15';
      ctx.shadowColor = '#FACC15';
      ctx.shadowBlur = 8;
      ctx.fillRect(l.x - l.width / 2, l.y, l.width, l.height);
      ctx.restore();
    }

    // 6. Balls + trails
    const isFireball = this.hasEffect('fireball');
    for (const ball of this.balls) {
      const vColor = isFireball
        ? { fill: '#FEE2E2', glow: '#EF4444', trail: 'rgba(239, 68, 68,' }
        : BALL_VARIANT_COLORS[ball.variant];
      if (this.settings.ballTrailEnabled && ball.trail.length > 1) {
        for (let i = 0; i < ball.trail.length; i++) {
          const pt = ball.trail[i];
          const t = (i + 1) / ball.trail.length;
          ctx.fillStyle = `${vColor.trail} ${t * 0.36})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ball.radius * (0.35 + t * 0.58), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.save();
      ctx.fillStyle = vColor.fill;
      ctx.shadowColor = vColor.glow;
      ctx.shadowBlur = isFireball ? 22 : 14;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Boss Projectiles
    if (boss) {
      for (const proj of boss.projectiles) {
        ctx.save();
        const color = proj.kind === 'ice' ? '#7DD3FC' : proj.kind === 'laser' ? '#EF4444' : '#F97316';
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.roundRect(proj.x - proj.width / 2, proj.y - proj.height / 2, proj.width, proj.height, proj.kind === 'laser' ? 3 : 8);
        ctx.fill();
        ctx.restore();
      }
    }

    // Paddle
    this.drawPaddle(ctx);

    // 8. Shockwaves
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.78;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    for (const pop of this.popups) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color;
      ctx.font = pop.large
        ? 'bold 18px "JetBrains Mono", monospace'
        : 'bold 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    if (this.flashAlpha > 0) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawHints(ctx: CanvasRenderingContext2D): void {
    const level = this.settings.hintDifficulty;
    const prediction = predictBallLanding(this.balls, 2.0);
    if (!prediction) return;

    ctx.save();
    if (level === 'beginner' || level === 'easy') {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      prediction.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(prediction.targetX - 17, PADDLE_Y + 14);
    ctx.lineTo(prediction.targetX + 17, PADDLE_Y + 14);
    ctx.stroke();

    if (level === 'beginner' || level === 'easy') {
      const pulse = 0.45 + Math.sin(this.elapsedTime * 5) * 0.25;
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = 2;
      for (const b of this.bricks) {
        if (b.destroyed || b.health <= 0) continue;
        const important =
          (this.levelNumber === 6 || this.levelNumber === 7) && isExplosiveBrick(b)
            ? true
            : this.levelNumber === 9 && b.type === 'ice' && b.health === 1;
        if (important) ctx.strokeRect(b.x - 1, b.y - 1, b.width + 2, b.height + 2);
      }
    }
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D, boss: BossInstance): void {
    const isIce = boss.definition.id === 'ice_monster';
    const hpPct = (boss.health / boss.maxHealth) * 100;
    const barColor = hpPct > 66 ? '#22C55E' : hpPct > 33 ? '#F97316' : '#EF4444';

    ctx.save();
    // Telegraphs behind boss body
    for (const tg of boss.telegraphs) {
      const alpha = 0.14 + Math.sin(this.elapsedTime * 28) * 0.1;
      ctx.save();
      ctx.fillStyle = tg.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(tg.x, tg.y, tg.width, tg.height);
      ctx.strokeStyle = tg.color;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(tg.x, tg.y, tg.width, tg.height);
      ctx.restore();
    }

    // Dying flicker / shake
    if (boss.state === 'Dying') {
      ctx.globalAlpha = 0.55 + Math.sin(this.elapsedTime * 40) * 0.35;
    }

    // Outer boss body
    const bodyColor =
      boss.hitFlash > 0
        ? '#FFFFFF'
        : boss.state === 'Stunned'
          ? '#FDE047'
          : isIce
            ? '#0C4A6E'
            : '#44403C';
    ctx.shadowColor = isIce ? '#38BDF8' : '#F97316';
    ctx.shadowBlur = boss.state === 'Stunned' ? 28 : 16;
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(boss.x, boss.y, boss.width, boss.height, 14);
    ctx.fill();
    ctx.strokeStyle = isIce ? '#7DD3FC' : '#FB923C';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Articulated BossParts
    for (const part of boss.parts) {
      if (!part.isActive) continue;
      const rect = getPartWorldRect(boss, part);
      let partColor = '#94A3B8';
      if (part.hitFlash > 0) partColor = '#FFFFFF';
      else if (part.type === 'Core') partColor = boss.currentPhase === 3 ? '#EF4444' : isIce ? '#38BDF8' : '#F59E0B';
      else if (part.type === 'Shield') partColor = isIce ? '#BAE6FD' : '#CBD5E1';
      else if (part.type === 'WeakPoint') partColor = '#FACC15';
      else if (part.type === 'Weapon') partColor = isIce ? '#0EA5E9' : '#EA580C';

      ctx.fillStyle = partColor;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.width, rect.height, part.type === 'Shield' ? 5 : 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Core diamond emblem
      if (part.isCore) {
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 14);
        ctx.lineTo(cx + 14, cy);
        ctx.lineTo(cx, cy + 14);
        ctx.lineTo(cx - 14, cy);
        ctx.closePath();
        ctx.fill();
      } else if (part.type === 'WeakPoint') {
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        ctx.fillStyle = '#422006';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('◎', cx, cy + 0.5);
      } else if (part.type === 'Shield') {
        // Mini HP bar on each shield
        const ratio = Math.max(0, part.health / part.maxHealth);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(rect.x + 4, rect.y + rect.height - 5, rect.width - 8, 3);
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(rect.x + 4, rect.y + rect.height - 5, (rect.width - 8) * ratio, 3);
      }
    }

    // Spec overhead health bar (Green 100–67%, Orange 66–34%, Red 33–0%)
    const barW = boss.width;
    const barH = 8;
    const barX = boss.x;
    const barY = boss.y - 22;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = barColor;
    ctx.fillRect(barX, barY, barW * Math.max(0, boss.health / boss.maxHealth), barH);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const statusLabel = boss.state === 'Stunned' ? ` · STUNNED ${boss.stateTimer.toFixed(1)}s` : boss.state === 'Intro' ? ' · INTRO' : '';
    ctx.fillText(`${boss.definition.name} · F${boss.currentPhase}/3${statusLabel}`, boss.x + boss.width / 2, barY - 6);
    ctx.restore();
  }

  private drawPaddle(ctx: CanvasRenderingContext2D): void {
    const px = this.paddle.x - this.paddle.width / 2;
    const py = this.paddle.y - this.paddle.height / 2;
    const hasLaser = this.hasEffect('laser_paddle');
    const hasSticky = this.hasEffect('sticky_paddle');
    const hasMagnet = this.hasEffect('magnet_paddle');
    const hasExpand = this.hasEffect('expand_paddle');
    const hasShrink = this.hasEffect('shrink_paddle') || this.paddle.frozenShrinkTimer > 0;
    const isSlowed = this.paddle.slowTimer > 0;

    const baseColor = isSlowed
      ? '#93C5FD'
      : hasLaser
        ? '#FACC15'
        : hasMagnet
          ? '#F472B6'
          : hasSticky
            ? '#2DD4BF'
            : hasShrink
              ? '#F43F5E'
              : hasExpand
                ? '#38BDF8'
                : '#22D3EE';

    ctx.save();
    ctx.shadowColor = baseColor;
    ctx.shadowBlur = this.paddle.glowTimer > 0 ? 24 : 12;
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.roundRect(px, py, this.paddle.width, this.paddle.height, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 3, Math.max(12, this.paddle.width - 16), 4, 2);
    ctx.fill();

    if (hasLaser) {
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(px + 8, py - 5, 6, 7);
      ctx.fillRect(px + this.paddle.width - 14, py - 5, 6, 7);
    }
    ctx.restore();
  }

  private drawBrick(ctx: CanvasRenderingContext2D, b: Brick): void {
    if (b.type === 'invisible' && !b.revealed) return;
    ctx.save();
    const isIce = b.type === 'ice' || b.type === 'reinforced_ice' || b.type === 'moving_ice';
    const fill =
      b.hitFlash > 0 ? '#FFFFFF' : b.type === 'ice' && b.health === 1 ? '#0EA5E9' : b.color;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 4);
    ctx.fill();
    ctx.strokeStyle = this.settings.highContrast
      ? '#FFFFFF'
      : isIce
        ? 'rgba(224,242,254,0.8)'
        : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = this.settings.highContrast ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(b.x + 3, b.y + 2, b.width - 6, 5);

    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;

    if (b.type === 'indestructible') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(b.x + 4, b.y + 4, b.width - 8, b.height - 8);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x + 8, b.y + 6);
      ctx.lineTo(b.x + b.width - 8, b.y + b.height - 6);
      ctx.moveTo(b.x + b.width - 8, b.y + 6);
      ctx.lineTo(b.x + 8, b.y + b.height - 6);
      ctx.stroke();
    } else if (b.type === 'strong') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(b.x + 6, cy - 1.5, 3, 3);
      ctx.fillRect(b.x + b.width - 9, cy - 1.5, 3, 3);
      if (b.health < b.maxHealth) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 10, b.y + 3);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + 8, b.y + b.height - 3);
        ctx.stroke();
      }
    } else if (b.type === 'reinforced' || b.type === 'reinforced_ice') {
      ctx.fillStyle = 'rgba(15,23,42,0.35)';
      ctx.fillRect(b.x + 4, b.y + b.height - 6, b.width - 8, 3);
      for (let i = 0; i < b.health; i++) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx + (i - (b.health - 1) / 2) * 10, cy - 1, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.type === 'ice' || b.type === 'moving_ice') {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 10, b.y + 5);
      ctx.lineTo(cx - 2, cy + 4);
      ctx.lineTo(cx + 9, b.y + 6);
      ctx.stroke();
      if (b.type === 'moving_ice') {
        ctx.fillStyle = '#082F49';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('↔', cx, cy + 1);
      }
    } else if (isExplosiveBrick(b)) {
      ctx.fillStyle = '#431407';
      ctx.beginPath();
      ctx.moveTo(cx, b.y + 5);
      ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, b.y + b.height - 5);
      ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy + 0.5);
    } else if (b.type === 'fire') {
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲', cx, cy + 0.5);
    } else if (b.type === 'bonus') {
      ctx.fillStyle = '#422006';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 0.5);
    }

    ctx.restore();
  }
}
