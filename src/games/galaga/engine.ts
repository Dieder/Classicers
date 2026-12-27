import { GalagaAudio } from './audio';
import {
  buildChallengingStageEnemies,
  buildStandardFormation,
  createDivePath,
  createReturnPath,
  evaluateBezier,
  evaluateBezierTangent,
  getAttackIntervalForStage,
  getComboMultiplier,
  getEnemyKillScore,
  getNextExtraLifeThreshold,
  getRotationFromVelocity,
  getStageSpeedMultiplier,
  isChallengingStage,
  rectOverlap,
  sweptRectHit,
} from './paths';
import {
  CAPTURE_PULL_DURATION,
  CHALLENGING_ENEMY_SCORE,
  CHALLENGING_GROUP_BONUS,
  CHALLENGING_PERFECT_BONUS,
  DIFFICULTY_CONFIGS,
  DUAL_MAX_SHOTS,
  DUAL_PLAYER_WIDTH,
  ENEMY_META,
  ENEMY_SHOT_HEIGHT,
  ENEMY_SHOT_SPEED_BASE,
  ENEMY_SHOT_WIDTH,
  FIXED_DT,
  FORMATION_SWAY_PERIOD,
  FORMATION_SWAY_RANGE,
  INVULNERABILITY_DURATION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_ENEMY_PROJECTILES,
  MAX_LIVES,
  PLAYER_HEIGHT,
  PLAYER_SPEED,
  PLAYER_WIDTH,
  PLAYER_Y,
  PLAYFIELD,
  POWERUP_META,
  STANDARD_FIRE_COOLDOWN,
  STANDARD_MAX_SHOTS,
  STANDARD_SHOT_HEIGHT,
  STANDARD_SHOT_SPEED,
  STANDARD_SHOT_WIDTH,
  TRACTOR_BEAM_DURATION,
  TRACTOR_BEAM_WIDTH,
  type ActivePowerUpHud,
  type CapturedFighterEntity,
  type ChallengingResult,
  type EnemyEntity,
  type EnemyProjectileType,
  type GalagaDifficulty,
  type GalagaGameState,
  type GalagaHudSnapshot,
  type GalagaMode,
  type GalagaSettings,
  type GalagaSummary,
  type Particle,
  type PlayerEntity,
  type PowerUpEntity,
  type PowerUpType,
  type ProjectileEntity,
  type ScorePopup,
} from './types';

export interface GalagaEngineCallbacks {
  onHudUpdate: (snapshot: GalagaHudSnapshot) => void;
  onGameOver: (summary: GalagaSummary) => void;
}

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  color: string;
}

const POWERUP_POOL: PowerUpType[] = [
  'RAPID_FIRE',
  'TRIPLE_SHOT',
  'SHIELD',
  'SLOW_MOTION',
  'EXTRA_LIFE',
  'SCORE_MULTIPLIER',
  'PIERCING_LASER',
];

const STAR_COLORS = ['#F8FAFC', '#BAE6FD', '#FDE68A', '#FBCFE8', '#A7F3D0'];

export class GalagaEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GalagaEngineCallbacks;
  private audio = new GalagaAudio();
  private settings: GalagaSettings;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hudThrottle = 0;
  private entityIdCounter = 1;

  private state: GalagaGameState = 'MAIN_MENU';
  private prePauseState: GalagaGameState = 'PLAYING';
  private mode: GalagaMode = 'CLASSIC';
  private difficulty: GalagaDifficulty = 'NORMAL';

  private score = 0;
  private highScore = 0;
  private nextExtraLifeAt = 20000;
  private stage = 1;
  private isChallenging = false;
  private challengingGroupKills = [0, 0, 0, 0, 0];
  private challengingTotalDestroyed = 0;
  private challengingResult: ChallengingResult | null = null;
  private challengingCompleted = 0;
  private perfectChallenging = 0;

  private formationTime = 0;
  private formationAssembled = false;
  private attackTimer = 2.5;
  private captureCooldown = 9.0;
  private animTimer = 0;
  private animFrame = 0;

  private readyTimer = 0;
  private deathTimer = 0;
  private stageCompleteTimer = 0;
  private slowTimer = 0;
  private scoreMultTimer = 0;
  private powerUpCooldown = 0;
  private combo = 0;

  private toast: string | null = null;
  private toastTimer = 0;

  private enemiesDestroyed = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private fightersCaptured = 0;
  private fightersRescued = 0;
  private playtimeSeconds = 0;
  private summary: GalagaSummary | null = null;

  private shakeTimer = 0;
  private shakeIntensity = 0;

  private keys = new Set<string>();
  private pointerX: number | null = null;
  private pointerActive = false;
  private pointerFiring = false;
  private touchFiring = false;

  private player: PlayerEntity;
  private enemies: EnemyEntity[] = [];
  private capturedFighters: CapturedFighterEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private particles: Particle[] = [];
  private popups: ScorePopup[] = [];
  private stars: Star[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    settings: GalagaSettings,
    initialHighScore: number,
    callbacks: GalagaEngineCallbacks,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D context for Galaga');
    }
    this.ctx = context;
    this.canvas.width = LOGICAL_WIDTH;
    this.canvas.height = LOGICAL_HEIGHT;
    this.settings = { ...settings };
    this.highScore = initialHighScore;
    this.callbacks = callbacks;
    this.audio.applySettings(this.settings);

    this.player = this.createPlayer(DIFFICULTY_CONFIGS[this.difficulty].startingLives);
    this.initStars();
    // Show live attractive formation preview behind main menu
    this.enemies = buildStandardFormation(this.mode, 1, this.difficulty, () => this.nextId());
    for (const e of this.enemies) {
      e.state = 'FORMATION';
      e.x = e.homeX;
      e.y = e.homeY;
      e.rotation = 0;
      e.pathQueue = [];
    }
    this.emitHud(true);
  }

  private nextId(): number {
    return this.entityIdCounter++;
  }

  private createPlayer(lives: number): PlayerEntity {
    return {
      x: LOGICAL_WIDTH / 2,
      y: PLAYER_Y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      speed: PLAYER_SPEED,
      lives,
      modeState: 'SINGLE',
      weapon: 'STANDARD',
      weaponTimer: 0,
      fireCooldown: 0,
      invulnerableTimer: 0,
      shieldActive: false,
      muzzleFlashTimer: 0,
      tilt: 0,
    };
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 95; i++) {
      this.stars.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        size: i % 6 === 0 ? 2.6 : i % 3 === 0 ? 1.8 : 1.1,
        speed: 35 + (i % 5) * 28,
        color: STAR_COLORS[i % STAR_COLORS.length],
      });
    }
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
      this.hudThrottle += dt;
      if (this.hudThrottle >= 0.08) {
        this.hudThrottle = 0;
        this.emitHud(false);
      }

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

  public updateSettings(settings: GalagaSettings): void {
    this.settings = { ...settings };
    this.audio.applySettings(this.settings);
    this.emitHud(true);
  }

  public setHighScore(score: number): void {
    if (score > this.highScore) {
      this.highScore = score;
      this.emitHud(true);
    }
  }

  public toggleMute(): boolean {
    this.settings = { ...this.settings, muted: !this.settings.muted };
    this.audio.applySettings(this.settings);
    this.emitHud(true);
    return this.settings.muted;
  }

  public openModeSelection(): void {
    this.audio.unlock();
    this.audio.setMusicMode('off');
    this.state = 'MODE_SELECTION';
    this.emitHud(true);
  }

  public selectMode(mode: GalagaMode): void {
    this.mode = mode;
    this.state = 'DIFFICULTY_SELECTION';
    this.emitHud(true);
  }

  public backToModeSelection(): void {
    this.state = 'MODE_SELECTION';
    this.emitHud(true);
  }

  public backToMainMenu(): void {
    this.audio.setMusicMode('off');
    this.state = 'MAIN_MENU';
    this.summary = null;
    this.challengingResult = null;
    this.emitHud(true);
  }

  public startNewGame(
    mode: GalagaMode = this.mode,
    difficulty: GalagaDifficulty = this.difficulty,
  ): void {
    this.audio.unlock();
    this.mode = mode;
    this.difficulty = difficulty;
    this.score = 0;
    this.nextExtraLifeAt = 20000;
    this.stage = 1;
    this.combo = 0;
    this.enemiesDestroyed = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.fightersCaptured = 0;
    this.fightersRescued = 0;
    this.challengingCompleted = 0;
    this.perfectChallenging = 0;
    this.playtimeSeconds = 0;
    this.summary = null;
    this.challengingResult = null;
    this.slowTimer = 0;
    this.scoreMultTimer = 0;
    this.powerUpCooldown = 0;
    this.toast = null;
    this.toastTimer = 0;
    this.capturedFighters = [];
    this.projectiles = [];
    this.powerUps = [];
    this.particles = [];
    this.popups = [];

    const diff = DIFFICULTY_CONFIGS[difficulty];
    this.player = this.createPlayer(diff.startingLives);
    this.loadStage(1);
    this.emitHud(true);
  }

  private loadStage(stageNum: number): void {
    this.stage = stageNum;
    this.isChallenging = isChallengingStage(stageNum);
    this.projectiles = [];
    this.powerUps = [];
    this.formationTime = 0;
    this.formationAssembled = false;
    this.challengingResult = null;
    this.attackTimer = getAttackIntervalForStage(stageNum, this.difficulty);
    this.captureCooldown = Math.max(6.0, 12.0 - stageNum * 0.5);

    if (this.isChallenging) {
      this.challengingGroupKills = [0, 0, 0, 0, 0];
      this.challengingTotalDestroyed = 0;
      this.enemies = buildChallengingStageEnemies(this.mode, () => this.nextId());
      this.state = 'CHALLENGING_STAGE';
      this.showToast(`Challenging Stage ${stageNum} · Bonus Round!`, 2.4);
      this.audio.playChallengingStart();
      this.audio.setMusicMode('challenging');
    } else {
      this.enemies = buildStandardFormation(this.mode, stageNum, this.difficulty, () => this.nextId());
      // Keep any carried fighter alive across stages by re-attaching if its boss is gone
      this.capturedFighters = [];
      this.state = 'READY';
      this.readyTimer = 1.4;
      this.showToast(`Stage ${stageNum}`, 1.4);
      this.audio.setMusicMode('gameplay');
    }
  }

  public pause(): void {
    if (
      this.state === 'PLAYING' ||
      this.state === 'CHALLENGING_STAGE' ||
      this.state === 'READY' ||
      this.state === 'PLAYER_DYING' ||
      this.state === 'PLAYER_CAPTURED' ||
      this.state === 'FIGHTER_RESCUE' ||
      this.state === 'STAGE_COMPLETE'
    ) {
      this.prePauseState = this.state;
      this.state = 'PAUSED';
      this.audio.setMusicMode('off');
      this.emitHud(true);
    }
  }

  public resume(): void {
    if (this.state === 'PAUSED') {
      this.state = this.prePauseState;
      this.audio.setMusicMode(this.isChallenging ? 'challenging' : 'gameplay');
      this.emitHud(true);
    }
  }

  public togglePause(): void {
    if (this.state === 'PAUSED') this.resume();
    else this.pause();
  }

  public setKey(code: string, pressed: boolean): void {
    if (pressed) {
      this.keys.add(code);
      this.audio.unlock();
      if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'KeyA' || code === 'KeyD') {
        this.pointerActive = false;
      }
    } else {
      this.keys.delete(code);
    }
  }

  public clearInputs(): void {
    this.keys.clear();
    this.pointerFiring = false;
    this.touchFiring = false;
  }

  public setPointerX(logicalX: number): void {
    this.pointerX = Math.max(PLAYFIELD.left, Math.min(PLAYFIELD.right, logicalX));
    this.pointerActive = true;
  }

  public clearPointer(): void {
    this.pointerActive = false;
    this.pointerFiring = false;
  }

  public setPointerFiring(firing: boolean): void {
    if (firing) this.audio.unlock();
    this.pointerFiring = firing;
  }

  public setTouchFiring(firing: boolean): void {
    if (firing) this.audio.unlock();
    this.touchFiring = firing;
  }

  public movePlayerByDelta(deltaX: number): void {
    this.pointerActive = false;
    const halfW = this.getPlayerWidth() / 2;
    this.player.x = Math.max(
      PLAYFIELD.left + halfW,
      Math.min(PLAYFIELD.right - halfW, this.player.x + deltaX),
    );
  }

  private getPlayerWidth(): number {
    return this.player.modeState === 'DUAL' ? DUAL_PLAYER_WIDTH : PLAYER_WIDTH;
  }

  private showToast(msg: string, duration = 1.8): void {
    this.toast = msg;
    this.toastTimer = duration;
  }

  private triggerShake(intensity: number, duration: number): void {
    if (this.settings.reducedMotion) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnParticles(x: number, y: number, color: string, count = 12, speed = 155): void {
    const actual = this.settings.reducedMotion ? Math.min(4, Math.ceil(count * 0.35)) : count;
    for (let i = 0; i < actual; i++) {
      const angle = (Math.PI * 2 * i) / actual + (Math.random() - 0.5) * 0.5;
      const mag = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        size: 2 + Math.random() * 3,
        life: 0.28 + Math.random() * 0.34,
        maxLife: 0.62,
        color,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color = '#FDE047'): void {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  private awardScore(basePoints: number, x?: number, y?: number, color = '#FDE047'): void {
    const comboMult = this.mode === 'ARCADE' ? getComboMultiplier(this.combo) : 1;
    const powerMult = this.scoreMultTimer > 0 ? 2 : 1;
    const total = Math.round(basePoints * comboMult * powerMult);
    this.score += total;
    if (this.score > this.highScore) this.highScore = this.score;

    // Extra life thresholds (20,000, 70,000, every +70,000, cap 5)
    while (this.score >= this.nextExtraLifeAt) {
      if (this.player.lives < MAX_LIVES) {
        this.player.lives++;
        this.showToast('1UP · Extra Fighter Awarded!', 2.2);
        this.audio.playPowerUp();
      }
      this.nextExtraLifeAt = getNextExtraLifeThreshold(this.nextExtraLifeAt);
    }

    if (x !== undefined && y !== undefined) {
      const suffix = comboMult > 1 ? ` ×${comboMult}` : '';
      this.spawnPopup(x, y, `${total}${suffix}`, color);
    }
  }

  private step(dt: number): void {
    if (this.state === 'PAUSED') return;

    this.updateStars(dt);
    this.updateEffects(dt);

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) this.toast = null;
    }

    if (this.state === 'READY') {
      this.updatePlayerMovement(dt);
      this.readyTimer -= dt;
      if (this.readyTimer <= 0) {
        this.state = 'PLAYING';
        this.emitHud(true);
      }
      return;
    }

    if (this.state === 'STAGE_COMPLETE') {
      this.updatePlayerMovement(dt);
      this.stageCompleteTimer -= dt;
      if (this.stageCompleteTimer <= 0) {
        this.loadStage(this.stage + 1);
        this.emitHud(true);
      }
      return;
    }

    if (this.state === 'PLAYER_DYING') {
      this.deathTimer -= dt;
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      if (this.deathTimer <= 0) {
        if (this.player.lives <= 0) {
          this.triggerGameOver();
        } else {
          this.player.x = LOGICAL_WIDTH / 2;
          this.player.modeState = 'SINGLE';
          this.player.width = PLAYER_WIDTH;
          this.player.invulnerableTimer = INVULNERABILITY_DURATION;
          this.state = this.isChallenging ? 'CHALLENGING_STAGE' : 'PLAYING';
          this.emitHud(true);
        }
      }
      return;
    }

    if (this.state !== 'PLAYING' && this.state !== 'CHALLENGING_STAGE' && this.state !== 'PLAYER_CAPTURED' && this.state !== 'FIGHTER_RESCUE') {
      return;
    }

    this.playtimeSeconds += dt;
    this.updateTimers(dt);

    if (this.state !== 'PLAYER_CAPTURED') {
      this.updatePlayerMovement(dt);
      this.updatePlayerFiring();
    }

    this.updateEnemies(dt);
    this.updateCapturedFighters(dt);
    this.updateProjectiles(dt);
    this.updatePowerUps(dt);
    this.checkCollisions();
    this.checkStageEnd();
  }

  private updateStars(dt: number): void {
    if (this.settings.reducedMotion) return;
    const speedBoost = this.state === 'CHALLENGING_STAGE' ? 1.5 : 1.0;
    for (const s of this.stars) {
      s.y += s.speed * speedBoost * dt;
      if (s.y > LOGICAL_HEIGHT) {
        s.y = -3;
        s.x = Math.random() * LOGICAL_WIDTH;
      }
    }
  }

  private updateEffects(dt: number): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 34 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  private updateTimers(dt: number): void {
    if (this.player.invulnerableTimer > 0) {
      this.player.invulnerableTimer = Math.max(0, this.player.invulnerableTimer - dt);
    }
    if (this.player.muzzleFlashTimer > 0) {
      this.player.muzzleFlashTimer = Math.max(0, this.player.muzzleFlashTimer - dt);
    }
    if (this.player.fireCooldown > 0) {
      this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    }
    if (this.player.weaponTimer > 0) {
      this.player.weaponTimer = Math.max(0, this.player.weaponTimer - dt);
      if (this.player.weaponTimer === 0) this.player.weapon = 'STANDARD';
    }
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.scoreMultTimer > 0) this.scoreMultTimer = Math.max(0, this.scoreMultTimer - dt);
    if (this.powerUpCooldown > 0) this.powerUpCooldown = Math.max(0, this.powerUpCooldown - dt);
  }

  private updatePlayerMovement(dt: number): void {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const halfW = this.getPlayerWidth() / 2;
    const minX = PLAYFIELD.left + halfW;
    const maxX = PLAYFIELD.right - halfW;
    const sens = this.settings.controlSensitivity;

    let moveDir = 0;
    if (left && !right) moveDir = -1;
    else if (right && !left) moveDir = 1;

    if (moveDir !== 0) {
      this.player.x += moveDir * this.player.speed * sens * dt;
      this.player.tilt += (moveDir - this.player.tilt) * Math.min(1, dt * 12);
    } else if (this.pointerActive && this.pointerX !== null) {
      const target = Math.max(minX, Math.min(maxX, this.pointerX));
      const diff = target - this.player.x;
      const maxStep = this.player.speed * 1.65 * sens * dt;
      this.player.x += Math.max(-maxStep, Math.min(maxStep, diff));
      this.player.tilt += (Math.max(-1, Math.min(1, diff / 40)) - this.player.tilt) * Math.min(1, dt * 12);
    } else {
      this.player.tilt *= Math.max(0, 1 - dt * 12);
    }

    this.player.x = Math.max(minX, Math.min(maxX, this.player.x));
  }

  private updatePlayerFiring(): void {
    if (this.player.modeState === 'CAPTURING' || this.player.modeState === 'DYING') return;
    const wantsFire =
      this.keys.has('Space') || this.pointerFiring || this.touchFiring || this.settings.autoFire;
    if (!wantsFire || this.player.fireCooldown > 0) return;

    const isDual = this.player.modeState === 'DUAL';
    const maxActive = isDual
      ? this.player.weapon === 'TRIPLE_SHOT'
        ? 9
        : DUAL_MAX_SHOTS * (this.player.weapon === 'RAPID_FIRE' ? 2 : 1)
      : this.player.weapon === 'TRIPLE_SHOT'
        ? 6
        : this.player.weapon === 'RAPID_FIRE'
          ? 6
          : STANDARD_MAX_SHOTS;

    const activeCount = this.projectiles.filter((p) => p.active && p.owner === 'PLAYER').length;
    if (activeCount >= maxActive) return;

    const cooldown =
      this.player.weapon === 'RAPID_FIRE'
        ? STANDARD_FIRE_COOLDOWN * 0.55
        : STANDARD_FIRE_COOLDOWN;

    const spawnShot = (x: number, vx: number, vy: number) => {
      const piercing = this.player.weapon === 'PIERCING_LASER';
      this.projectiles.push({
        id: this.nextId(),
        owner: 'PLAYER',
        kind: this.player.weapon,
        x,
        y: this.player.y - this.player.height / 2 - 4,
        prevX: x,
        prevY: this.player.y - this.player.height / 2 - 4,
        vx,
        vy,
        width: piercing ? 6 : STANDARD_SHOT_WIDTH,
        height: piercing ? 20 : STANDARD_SHOT_HEIGHT,
        damage: 1,
        pierceRemaining: piercing ? 4 : 1,
        hitIds: new Set<string>(),
        active: true,
      });
      this.shotsFired++;
    };

    if (this.player.weapon === 'TRIPLE_SHOT') {
      const offsets = isDual ? [-20, 0, 20] : [0];
      for (const ox of offsets) {
        spawnShot(this.player.x + ox, 0, -STANDARD_SHOT_SPEED);
        if (!isDual) {
          spawnShot(this.player.x - 6, -120, -STANDARD_SHOT_SPEED * 0.96);
          spawnShot(this.player.x + 6, 120, -STANDARD_SHOT_SPEED * 0.96);
        }
      }
      if (isDual) {
        spawnShot(this.player.x - 28, -120, -STANDARD_SHOT_SPEED * 0.95);
        spawnShot(this.player.x + 28, 120, -STANDARD_SHOT_SPEED * 0.95);
      }
    } else if (isDual) {
      spawnShot(this.player.x - 20, 0, -STANDARD_SHOT_SPEED);
      spawnShot(this.player.x + 20, 0, -STANDARD_SHOT_SPEED);
    } else {
      spawnShot(this.player.x, 0, -STANDARD_SHOT_SPEED);
    }

    this.player.fireCooldown = cooldown;
    this.player.muzzleFlashTimer = 0.08;
    this.audio.playLaser();
  }

  private getFormationSwayOffset(): number {
    return Math.sin((this.formationTime / FORMATION_SWAY_PERIOD) * Math.PI * 2) * (FORMATION_SWAY_RANGE * 0.5);
  }

  private updateEnemies(dt: number): void {
    const slowMult = this.slowTimer > 0 ? 0.55 : 1.0;
    const effDt = dt * slowMult;
    this.animTimer += effDt;
    if (this.animTimer >= 0.34) {
      this.animTimer = 0;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
      for (const e of this.enemies) e.animFrame = this.animFrame;
    }

    const alive = this.enemies.filter((e) => e.state !== 'DESTROYED');
    const stillEntering = alive.some((e) => e.state === 'ENTERING');
    if (!stillEntering && !this.isChallenging) {
      this.formationAssembled = true;
    }
    if (this.formationAssembled) {
      this.formationTime += effDt;
    }
    const sway = this.getFormationSwayOffset();

    // Update individual enemy states
    for (const e of alive) {
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);

      if (e.type === 'SHIELDED') {
        e.shieldCycleTimer -= effDt;
        if (e.shieldCycleTimer <= 0) {
          e.shieldUp = !e.shieldUp;
          e.shieldCycleTimer = e.shieldUp ? 1.8 : 3.2;
        }
      }

      if (e.state === 'ENTERING' || e.state === 'DIVING' || e.state === 'RETURNING') {
        if (e.entryDelay > 0) {
          e.entryDelay -= effDt;
          continue;
        }

        const path = e.pathQueue[0];
        if (!path) {
          if (e.diveExitOut) {
            e.state = 'DESTROYED';
          } else {
            e.state = e.carryingFighterId !== null ? 'CARRYING_FIGHTER' : 'FORMATION';
            e.x = e.homeX + sway;
            e.y = e.homeY;
            e.rotation = 0;
            e.escortCountOnDive = 0;
          }
          continue;
        }

        e.pathProgress += effDt / Math.max(0.25, path.duration);
        if (e.pathProgress >= 1) {
          e.pathQueue.shift();
          e.pathProgress = 0;
          if (e.pathQueue.length === 0) {
            if (e.diveExitOut) {
              e.state = 'DESTROYED';
            } else if (e.state === 'DIVING') {
              // Wrap cleanly from top back to assigned formation slot
              e.state = 'RETURNING';
              const targetX = e.homeX + sway;
              e.pathQueue = [createReturnPath(targetX, e.homeY, e.x)];
              e.pathProgress = 0;
            } else {
              e.state = e.carryingFighterId !== null ? 'CARRYING_FIGHTER' : 'FORMATION';
              e.x = e.homeX + sway;
              e.y = e.homeY;
              e.rotation = 0;
              e.escortCountOnDive = 0;
            }
          }
          continue;
        }

        const pos = evaluateBezier(path, e.pathProgress);
        const tan = evaluateBezierTangent(path, e.pathProgress);
        e.x = pos.x;
        e.y = pos.y;
        e.rotation = getRotationFromVelocity(tan.x, tan.y);

        // Enemies fire while diving (never during Challenging Stages)
        if (!this.isChallenging && e.state === 'DIVING' && e.y > 120 && e.y < 640) {
          e.fireTimer -= effDt;
          if (e.fireTimer <= 0) {
            e.fireTimer = 1.1 + Math.random() * 0.9;
            this.fireEnemyShot(e);
          }
        }
      } else if (e.state === 'FORMATION' || e.state === 'CARRYING_FIGHTER') {
        e.x = e.homeX + sway;
        e.y = e.homeY;
        e.rotation *= 0.85;
        if (!this.isChallenging && e.state === 'FORMATION' && Math.random() < effDt * 0.04 * DIFFICULTY_CONFIGS[this.difficulty].attackFrequencyMultiplier) {
          this.fireEnemyShot(e);
        }
      } else if (e.state === 'CAPTURING') {
        this.updateBossCaptureSequence(e, effDt);
      }
    }

    // Attack scheduler & tractor-beam capture trigger
    if (!this.isChallenging && this.formationAssembled && this.state === 'PLAYING') {
      this.captureCooldown -= effDt;
      this.attackTimer -= effDt;

      const activeDivers = alive.filter((e) => e.state === 'DIVING' || e.state === 'CAPTURING').length;
      const anyCapturing = alive.some((e) => e.state === 'CAPTURING');

      // Trigger tractor-beam capture if single fighter & boss available
      if (
        !anyCapturing &&
        this.captureCooldown <= 0 &&
        this.player.modeState === 'SINGLE' &&
        this.capturedFighters.length === 0 &&
        this.player.invulnerableTimer <= 0
      ) {
        const eligibleBoss = alive.find(
          (e) =>
            e.type === 'BOSS_GALAGA' &&
            e.state === 'FORMATION' &&
            e.tractorBeamAvailable &&
            e.carryingFighterId === null,
        );
        if (eligibleBoss) {
          eligibleBoss.state = 'CAPTURING';
          eligibleBoss.capturePhase = 'DESCENDING';
          eligibleBoss.captureTargetX = Math.max(
            PLAYFIELD.left + 80,
            Math.min(PLAYFIELD.right - 80, this.player.x),
          );
          eligibleBoss.captureTargetY = 555;
          eligibleBoss.tractorBeamTimer = 0;
          eligibleBoss.tractorBeamActive = false;
          this.captureCooldown = Math.max(9.0, 15.0 - this.stage * 0.5);
          this.audio.playTractorBeam();
          this.showToast('Boss deploying tractor beam!', 1.8);
          return;
        }
      }

      if (this.attackTimer <= 0 && activeDivers < 5) {
        this.attackTimer = getAttackIntervalForStage(this.stage, this.difficulty);
        this.scheduleDivingAttack(alive);
      }
    }
  }

  private scheduleDivingAttack(alive: EnemyEntity[]): void {
    const candidates = alive.filter(
      (e) => e.state === 'FORMATION' || e.state === 'CARRYING_FIGHTER',
    );
    if (candidates.length === 0) return;

    const speedScale = getStageSpeedMultiplier(this.stage, this.difficulty);
    const leader = candidates[Math.floor(Math.random() * candidates.length)];
    const styles: Array<'s_curve' | 'wide' | 'direct'> = ['s_curve', 'wide', 'direct'];
    const style = styles[Math.floor(Math.random() * styles.length)];

    const group: EnemyEntity[] = [leader];
    // Coordinated Boss + escort formation dive!
    if (leader.type === 'BOSS_GALAGA' && leader.carryingFighterId === null) {
      const escorts = candidates
        .filter((e) => e.id !== leader.id && e.type === 'BUTTERFLY')
        .slice(0, 2);
      group.push(...escorts);
      leader.escortCountOnDive = escorts.length;
    } else if (Math.random() < 0.35) {
      const wingman = candidates.find(
        (e) => e.id !== leader.id && e.type === leader.type && Math.abs(e.formationCol - leader.formationCol) <= 2,
      );
      if (wingman) group.push(wingman);
    }

    group.forEach((e, idx) => {
      const offsetX = idx === 0 ? 0 : idx === 1 ? -46 : 46;
      e.state = 'DIVING';
      e.pathQueue = [
        createDivePath(
          e.x,
          e.y,
          Math.max(PLAYFIELD.left + 40, Math.min(PLAYFIELD.right - 40, this.player.x + offsetX)),
          style,
          speedScale,
        ),
      ];
      e.pathProgress = 0;
      e.fireTimer = 0.55 + idx * 0.25;
    });
    this.audio.playDive();
  }

  private updateBossCaptureSequence(boss: EnemyEntity, dt: number): void {
    const sway = this.getFormationSwayOffset();
    if (boss.capturePhase === 'DESCENDING') {
      const dx = boss.captureTargetX - boss.x;
      const dy = boss.captureTargetY - boss.y;
      const dist = Math.hypot(dx, dy);
      const spd = 230;
      if (dist <= spd * dt + 4) {
        boss.x = boss.captureTargetX;
        boss.y = boss.captureTargetY;
        boss.rotation = 0;
        boss.capturePhase = 'BEAMING';
        boss.tractorBeamActive = true;
        boss.tractorBeamTimer = TRACTOR_BEAM_DURATION;
        this.audio.playTractorBeam();
      } else {
        boss.x += (dx / dist) * spd * dt;
        boss.y += (dy / dist) * spd * dt;
        boss.rotation = getRotationFromVelocity(dx, dy);
      }
    } else if (boss.capturePhase === 'BEAMING') {
      boss.tractorBeamTimer -= dt;
      // Check if unprotected single fighter enters tractor beam
      if (
        this.player.modeState === 'SINGLE' &&
        this.player.invulnerableTimer <= 0 &&
        Math.abs(this.player.x - boss.x) <= TRACTOR_BEAM_WIDTH * 0.48
      ) {
        const fighterId = this.nextId();
        boss.capturePhase = 'PULLING';
        boss.carryingFighterId = fighterId;
        boss.tractorBeamAvailable = false;
        this.fightersCaptured++;
        this.player.modeState = 'CAPTURING';
        this.state = 'PLAYER_CAPTURED';
        this.capturedFighters.push({
          id: fighterId,
          x: this.player.x,
          y: this.player.y,
          state: 'PULLING',
          captorId: boss.id,
          rotation: 0,
          pullTimer: 0,
          startX: this.player.x,
          startY: this.player.y,
        });
        this.audio.playCapture();
        this.showToast('Fighter Captured! Shoot the diving Boss to rescue it.', 2.6);
        this.emitHud(true);
        return;
      }

      if (boss.tractorBeamTimer <= 0) {
        boss.tractorBeamActive = false;
        boss.capturePhase = 'RETURNING';
      }
    } else if (boss.capturePhase === 'PULLING') {
      // Wait for captured fighter pull animation to complete
      const cf = this.capturedFighters.find((f) => f.id === boss.carryingFighterId);
      if (!cf || cf.state !== 'PULLING') {
        boss.tractorBeamActive = false;
        boss.capturePhase = 'RETURNING';
      }
    } else if (boss.capturePhase === 'RETURNING') {
      const tx = boss.homeX + sway;
      const ty = boss.homeY;
      const dx = tx - boss.x;
      const dy = ty - boss.y;
      const dist = Math.hypot(dx, dy);
      const spd = 250;
      if (dist <= spd * dt + 4) {
        boss.x = tx;
        boss.y = ty;
        boss.rotation = 0;
        boss.capturePhase = 'NONE';
        boss.state = boss.carryingFighterId !== null ? 'CARRYING_FIGHTER' : 'FORMATION';
      } else {
        boss.x += (dx / dist) * spd * dt;
        boss.y += (dy / dist) * spd * dt;
        boss.rotation = getRotationFromVelocity(dx, dy);
      }
    }
  }

  private updateCapturedFighters(dt: number): void {
    for (let i = this.capturedFighters.length - 1; i >= 0; i--) {
      const cf = this.capturedFighters[i];
      if (cf.state === 'DESTROYED') {
        this.capturedFighters.splice(i, 1);
        continue;
      }

      if (cf.state === 'PULLING') {
        const boss = this.enemies.find((e) => e.id === cf.captorId && e.state !== 'DESTROYED');
        if (!boss) {
          // Boss destroyed mid-pull -> rescue immediately!
          cf.state = 'RESCUING';
          this.state = 'FIGHTER_RESCUE';
          this.audio.playRescueMelody();
          continue;
        }
        cf.pullTimer += dt;
        const t = Math.min(1, cf.pullTimer / CAPTURE_PULL_DURATION);
        cf.x = cf.startX + (boss.x - cf.startX) * t;
        cf.y = cf.startY + (boss.y - 40 - cf.startY) * t;
        cf.rotation = t * Math.PI * 6;
        if (t >= 1) {
          cf.state = 'CARRIED';
          cf.rotation = 0;
          // Consume 1 reserve life and spawn replacement fighter
          this.player.lives = Math.max(0, this.player.lives - 1);
          if (this.player.lives <= 0) {
            this.triggerGameOver();
            return;
          }
          this.player.x = LOGICAL_WIDTH / 2;
          this.player.modeState = 'SINGLE';
          this.player.width = PLAYER_WIDTH;
          this.player.invulnerableTimer = INVULNERABILITY_DURATION;
          this.state = 'PLAYING';
          this.emitHud(true);
        }
      } else if (cf.state === 'CARRIED') {
        const boss = this.enemies.find((e) => e.id === cf.captorId && e.state !== 'DESTROYED');
        if (!boss) {
          cf.state = 'DESTROYED';
          continue;
        }
        cf.x = boss.x;
        cf.y = boss.y - 38;
        cf.rotation = boss.rotation;
      } else if (cf.state === 'RESCUING') {
        // Glide down beside player and combine into Dual Fighter!
        const targetX = this.player.x + 20;
        const targetY = this.player.y;
        const dx = targetX - cf.x;
        const dy = targetY - cf.y;
        const dist = Math.hypot(dx, dy);
        const spd = 290;
        if (dist <= spd * dt + 6) {
          this.capturedFighters.splice(i, 1);
          this.fightersRescued++;
          this.player.modeState = 'DUAL';
          this.player.width = DUAL_PLAYER_WIDTH;
          this.player.invulnerableTimer = 1.2;
          this.state = this.isChallenging ? 'CHALLENGING_STAGE' : 'PLAYING';
          this.spawnParticles(this.player.x, this.player.y, '#38BDF8', 22, 180);
          this.showToast('Dual Fighter Activated!', 2.2);
          this.audio.playRescueMelody();
          this.emitHud(true);
        } else {
          cf.x += (dx / dist) * spd * dt;
          cf.y += (dy / dist) * spd * dt;
          cf.rotation *= 0.88;
        }
      }
    }
  }

  private fireEnemyShot(enemy: EnemyEntity): void {
    const activeEnemyShots = this.projectiles.filter((p) => p.active && p.owner === 'ENEMY').length;
    if (activeEnemyShots >= MAX_ENEMY_PROJECTILES) return;

    const baseSpd = ENEMY_SHOT_SPEED_BASE * (1 + Math.min(0.65, (this.stage - 1) * 0.05)) * (this.slowTimer > 0 ? 0.65 : 1);
    let kind: EnemyProjectileType = 'STANDARD';
    if (this.mode !== 'CLASSIC') {
      if (enemy.type === 'FAST') kind = 'FAST';
      else if (enemy.type === 'BOSS_GALAGA' && Math.random() < 0.4) kind = 'SPREAD';
      else if (Math.random() < 0.35) kind = 'AIMED';
    }

    const sx = enemy.x;
    const sy = enemy.y + enemy.height / 2 + 2;

    if (kind === 'SPREAD') {
      for (const ang of [-0.25, 0, 0.25]) {
        this.spawnEnemyProjectile(sx, sy, Math.sin(ang) * baseSpd, Math.cos(ang) * baseSpd, kind);
      }
    } else if (kind === 'AIMED' || enemy.state === 'DIVING') {
      const dx = this.player.x - sx;
      const dy = Math.max(90, this.player.y - sy);
      const len = Math.hypot(dx, dy);
      this.spawnEnemyProjectile(sx, sy, (dx / len) * baseSpd, (dy / len) * baseSpd, 'AIMED');
    } else if (kind === 'FAST') {
      this.spawnEnemyProjectile(sx, sy, 0, baseSpd * 1.35, 'FAST');
    } else {
      this.spawnEnemyProjectile(sx, sy, 0, baseSpd, 'STANDARD');
    }
  }

  private spawnEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    kind: EnemyProjectileType,
  ): void {
    this.projectiles.push({
      id: this.nextId(),
      owner: 'ENEMY',
      kind,
      x,
      y,
      prevX: x,
      prevY: y,
      vx,
      vy,
      width: ENEMY_SHOT_WIDTH,
      height: ENEMY_SHOT_HEIGHT,
      damage: 1,
      pierceRemaining: 1,
      hitIds: new Set<string>(),
      active: true,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (
        p.y < -30 ||
        p.y > LOGICAL_HEIGHT + 30 ||
        p.x < -30 ||
        p.x > LOGICAL_WIDTH + 30
      ) {
        if (p.owner === 'PLAYER' && p.hitIds.size === 0 && this.mode === 'ARCADE') {
          this.combo = 0;
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      if (!pu.active) {
        this.powerUps.splice(i, 1);
        continue;
      }
      pu.y += pu.vy * dt;
      pu.pulse += dt * 5;
      if (pu.y > LOGICAL_HEIGHT + 24) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private maybeSpawnPowerUp(x: number, y: number): void {
    if (this.mode === 'CLASSIC') return;
    if (this.isChallenging || this.powerUpCooldown > 0) return;
    if (Math.random() > 0.08) return;
    const type = POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)];
    this.powerUps.push({
      id: this.nextId(),
      type,
      x,
      y,
      vy: 130,
      size: 24,
      pulse: 0,
      active: true,
    });
    this.powerUpCooldown = 3.5;
  }

  private applyPowerUp(type: PowerUpType): void {
    const meta = POWERUP_META[type];
    this.audio.playPowerUp();
    this.showToast(`${meta.label} activated!`, 1.8);
    switch (type) {
      case 'RAPID_FIRE':
      case 'TRIPLE_SHOT':
      case 'PIERCING_LASER':
        this.player.weapon = type;
        this.player.weaponTimer = meta.duration;
        break;
      case 'SHIELD':
        this.player.shieldActive = true;
        break;
      case 'SLOW_MOTION':
        this.slowTimer = meta.duration;
        break;
      case 'EXTRA_LIFE':
        this.player.lives = Math.min(MAX_LIVES, this.player.lives + 1);
        break;
      case 'SCORE_MULTIPLIER':
        this.scoreMultTimer = meta.duration;
        break;
    }
    this.emitHud(true);
  }

  private checkCollisions(): void {
    // 1. Player projectiles vs captured fighters (risk-reward!) & enemies
    for (const p of this.projectiles) {
      if (!p.active || p.owner !== 'PLAYER') continue;

      // Check accidental hit on carried captured fighter
      for (const cf of this.capturedFighters) {
        if (cf.state !== 'CARRIED' || p.hitIds.has(`cf-${cf.id}`)) continue;
        const t = sweptRectHit(p.prevX, p.prevY, p.x, p.y, p.width, p.height, cf.x, cf.y, 34, 28);
        if (t !== null) {
          p.hitIds.add(`cf-${cf.id}`);
          p.active = false;
          cf.state = 'DESTROYED';
          const captor = this.enemies.find((e) => e.id === cf.captorId);
          if (captor) captor.carryingFighterId = null;
          this.spawnParticles(cf.x, cf.y, '#FB7185', 16, 170);
          this.showToast('Captured fighter destroyed!', 1.8);
          this.audio.playEnemyDestroyed();
          break;
        }
      }
      if (!p.active) continue;

      // Check enemies (earliest swept hit)
      let hitEnemy: EnemyEntity | null = null;
      let earliestT = Infinity;
      for (const e of this.enemies) {
        if (e.state === 'DESTROYED' || p.hitIds.has(`e-${e.id}`)) continue;
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          e.x,
          e.y,
          e.width,
          e.height,
        );
        if (t !== null && t < earliestT) {
          earliestT = t;
          hitEnemy = e;
        }
      }

      if (hitEnemy) {
        p.hitIds.add(`e-${hitEnemy.id}`);
        if (hitEnemy.type === 'SHIELDED' && hitEnemy.shieldUp) {
          this.spawnParticles(p.x, p.y, '#818CF8', 5, 90);
          p.active = false;
          continue;
        }

        this.shotsHit++;
        this.combo++;
        hitEnemy.health -= p.damage;
        hitEnemy.flashTimer = 0.08;

        if (hitEnemy.health <= 0) {
          this.handleEnemyKilled(hitEnemy);
        } else {
          this.spawnParticles(hitEnemy.x, hitEnemy.y, '#BAE6FD', 6, 100);
        }

        p.pierceRemaining--;
        if (p.pierceRemaining <= 0) p.active = false;
      }
    }

    // 2. Enemy projectiles & diving aliens vs player (never during Challenging Stages or capture)
    if (
      !this.isChallenging &&
      this.player.modeState !== 'CAPTURING' &&
      this.player.modeState !== 'DYING' &&
      this.player.invulnerableTimer <= 0
    ) {
      const pw = this.getPlayerWidth() - 8;
      const ph = this.player.height - 6;

      for (const p of this.projectiles) {
        if (!p.active || p.owner !== 'ENEMY') continue;
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          this.player.x,
          this.player.y,
          pw,
          ph,
        );
        if (t !== null) {
          p.active = false;
          this.handlePlayerHit();
          return;
        }
      }

      for (const e of this.enemies) {
        if (e.state !== 'DIVING') continue;
        if (
          rectOverlap(
            e.x - e.width / 2 + 4,
            e.y - e.height / 2 + 4,
            e.width - 8,
            e.height - 8,
            this.player.x - pw / 2,
            this.player.y - ph / 2,
            pw,
            ph,
          )
        ) {
          this.handleEnemyKilled(e);
          this.handlePlayerHit();
          return;
        }
      }
    }

    // 3. Power-ups vs player
    const pw = this.getPlayerWidth();
    for (const pu of this.powerUps) {
      if (!pu.active) continue;
      if (
        rectOverlap(
          pu.x - pu.size / 2,
          pu.y - pu.size / 2,
          pu.size,
          pu.size,
          this.player.x - pw / 2,
          this.player.y - this.player.height / 2,
          pw,
          this.player.height,
        )
      ) {
        pu.active = false;
        this.applyPowerUp(pu.type);
      }
    }
  }

  private handleEnemyKilled(enemy: EnemyEntity): void {
    const wasDiving = enemy.state === 'DIVING' || enemy.state === 'CAPTURING';
    const carryingId = enemy.carryingFighterId;
    enemy.state = 'DESTROYED';
    enemy.tractorBeamActive = false;
    this.enemiesDestroyed++;

    const meta = ENEMY_META[enemy.type];
    this.spawnParticles(enemy.x, enemy.y, meta.primary, 14, 170);
    this.spawnParticles(enemy.x, enemy.y, meta.secondary, 8, 120);
    this.triggerShake(wasDiving ? 4 : 2.5, 0.09);
    this.audio.playEnemyDestroyed();

    if (this.isChallenging) {
      this.challengingTotalDestroyed++;
      if (enemy.challengingGroup !== undefined) {
        this.challengingGroupKills[enemy.challengingGroup]++;
        if (this.challengingGroupKills[enemy.challengingGroup] === 8) {
          this.awardScore(CHALLENGING_GROUP_BONUS, enemy.x, enemy.y - 16, '#38BDF8');
          this.showToast('Group Cleared! +1,000', 1.3);
        }
      }
      this.awardScore(CHALLENGING_ENEMY_SCORE, enemy.x, enemy.y, meta.secondary);
      return;
    }

    // Check captured fighter rescue!
    if (carryingId !== null) {
      const cf = this.capturedFighters.find((f) => f.id === carryingId);
      if (cf) {
        if (wasDiving) {
          cf.state = 'RESCUING';
          this.state = 'FIGHTER_RESCUE';
          this.showToast('Fighter Rescued! Docking for Dual Fighter!', 2.2);
          this.audio.playRescueMelody();
        } else {
          // Destroyed in formation: do not auto-grant Dual Fighter
          cf.state = 'DESTROYED';
          this.showToast('Captor destroyed in formation — fighter lost', 2.0);
        }
      }
    }

    // Arcade Splitter alien divides into 2 Mini Bees
    if (this.mode !== 'CLASSIC' && enemy.type === 'SPLITTER') {
      const miniMeta = ENEMY_META.MINI_BEE;
      for (const offset of [-22, 22]) {
        this.enemies.push({
          id: this.nextId(),
          type: 'MINI_BEE',
          x: enemy.x + offset,
          y: enemy.y,
          width: miniMeta.width,
          height: miniMeta.height,
          health: 1,
          maxHealth: 1,
          state: 'DIVING',
          formationRow: enemy.formationRow,
          formationCol: enemy.formationCol,
          homeX: enemy.homeX + offset,
          homeY: enemy.homeY,
          rotation: Math.PI,
          animFrame: 0,
          flashTimer: 0,
          pathQueue: [createDivePath(enemy.x + offset, enemy.y, this.player.x + offset, 'direct', 1.15)],
          pathProgress: 0,
          entryDelay: 0,
          fireTimer: 1.0,
          tractorBeamAvailable: false,
          tractorBeamActive: false,
          tractorBeamTimer: 0,
          capturePhase: 'NONE',
          captureTargetX: 0,
          captureTargetY: 0,
          carryingFighterId: null,
          escortCountOnDive: 0,
          shieldCycleTimer: 999,
          shieldUp: false,
        });
      }
    }

    const pts = getEnemyKillScore(enemy.type, wasDiving, enemy.escortCountOnDive);
    this.awardScore(pts, enemy.x, enemy.y, meta.secondary);
    this.maybeSpawnPowerUp(enemy.x, enemy.y);
  }

  private handlePlayerHit(): void {
    if (this.player.shieldActive) {
      this.player.shieldActive = false;
      this.player.invulnerableTimer = 1.4;
      this.spawnParticles(this.player.x, this.player.y, '#2DD4BF', 18, 175);
      this.showToast('Shield absorbed hit!', 1.5);
      this.triggerShake(4, 0.14);
      this.emitHud(true);
      return;
    }

    // Dual Fighter absorbs one hit and drops back to Single Fighter
    if (this.player.modeState === 'DUAL') {
      this.player.modeState = 'SINGLE';
      this.player.width = PLAYER_WIDTH;
      this.player.invulnerableTimer = INVULNERABILITY_DURATION;
      this.spawnParticles(this.player.x + 20, this.player.y, '#F8FAFC', 20, 190);
      this.showToast('Wingman lost — Single Fighter remaining', 1.8);
      this.audio.playPlayerHit();
      this.triggerShake(6, 0.2);
      this.emitHud(true);
      return;
    }

    this.player.lives = Math.max(0, this.player.lives - 1);
    this.player.modeState = 'DYING';
    this.combo = 0;
    this.spawnParticles(this.player.x, this.player.y, '#F8FAFC', 26, 220);
    this.spawnParticles(this.player.x, this.player.y, '#FB7185', 16, 170);
    this.triggerShake(9, 0.28);
    this.audio.playPlayerHit();
    this.projectiles = this.projectiles.filter((p) => p.owner === 'PLAYER' || p.y < 520);
    this.state = 'PLAYER_DYING';
    this.deathTimer = 1.25;
    this.emitHud(true);
  }

  private checkStageEnd(): void {
    if (this.state === 'FIGHTER_RESCUE' || this.state === 'PLAYER_CAPTURED') return;
    const remaining = this.enemies.filter((e) => e.state !== 'DESTROYED').length;
    if (remaining > 0) return;

    this.projectiles = [];
    if (this.isChallenging) {
      this.challengingCompleted++;
      const perfectGroups = this.challengingGroupKills.filter((c) => c === 8).length;
      const groupBonus = perfectGroups * CHALLENGING_GROUP_BONUS;
      const perfectBonus = this.challengingTotalDestroyed >= 40 ? CHALLENGING_PERFECT_BONUS : 0;
      if (perfectBonus > 0) {
        this.perfectChallenging++;
        this.awardScore(perfectBonus);
        this.audio.playPerfectVictory();
      } else {
        this.audio.playStageComplete();
      }
      this.challengingResult = {
        stage: this.stage,
        destroyed: this.challengingTotalDestroyed,
        total: 40,
        accuracy: Math.round((this.challengingTotalDestroyed / 40) * 100),
        perfectGroups,
        groupBonus,
        perfectBonus,
        totalBonus: this.challengingTotalDestroyed * CHALLENGING_ENEMY_SCORE + groupBonus + perfectBonus,
      };
      this.stageCompleteTimer = 3.2;
    } else {
      this.audio.playStageComplete();
      this.stageCompleteTimer = 1.8;
    }
    this.state = 'STAGE_COMPLETE';
    this.emitHud(true);
  }

  private triggerGameOver(): void {
    this.audio.setMusicMode('off');
    this.audio.playGameOver();
    this.state = 'GAME_OVER';
    const accuracy =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;

    this.summary = {
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      isNewHighScore: this.score > 0 && this.score >= this.highScore,
      stageReached: this.stage,
      enemiesDestroyed: this.enemiesDestroyed,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      accuracy,
      fightersCaptured: this.fightersCaptured,
      fightersRescued: this.fightersRescued,
      challengingCompleted: this.challengingCompleted,
      perfectChallenging: this.perfectChallenging,
      playtimeSeconds: Math.max(1, Math.round(this.playtimeSeconds)),
      mode: this.mode,
      difficulty: this.difficulty,
    };
    this.callbacks.onGameOver(this.summary);
    this.emitHud(true);
  }

  private emitHud(_force: boolean): void {
    const activePowerUps: ActivePowerUpHud[] = [];
    if (this.player.weapon !== 'STANDARD' && this.player.weaponTimer > 0) {
      const m = POWERUP_META[this.player.weapon as PowerUpType];
      activePowerUps.push({
        type: this.player.weapon as PowerUpType,
        label: m.label,
        color: m.color,
        remaining: this.player.weaponTimer,
        duration: m.duration,
      });
    }
    if (this.slowTimer > 0) {
      activePowerUps.push({
        type: 'SLOW_MOTION',
        label: 'Slow Motion',
        color: POWERUP_META.SLOW_MOTION.color,
        remaining: this.slowTimer,
        duration: POWERUP_META.SLOW_MOTION.duration,
      });
    }
    if (this.scoreMultTimer > 0) {
      activePowerUps.push({
        type: 'SCORE_MULTIPLIER',
        label: '2× Score',
        color: POWERUP_META.SCORE_MULTIPLIER.color,
        remaining: this.scoreMultTimer,
        duration: POWERUP_META.SCORE_MULTIPLIER.duration,
      });
    }

    this.callbacks.onHudUpdate({
      state: this.state,
      playerState: this.player.modeState,
      mode: this.mode,
      difficulty: this.difficulty,
      score: this.score,
      highScore: this.highScore,
      stage: this.stage,
      lives: this.player.lives,
      isChallengingStage: this.isChallenging,
      enemiesRemaining: this.enemies.filter((e) => e.state !== 'DESTROYED').length,
      weapon: this.player.weapon,
      weaponTimer: this.player.weaponTimer,
      shieldActive: this.player.shieldActive,
      dualFighterActive: this.player.modeState === 'DUAL',
      activePowerUps,
      combo: this.combo,
      comboMultiplier: this.mode === 'ARCADE' ? getComboMultiplier(this.combo) : 1,
      muted: this.settings.muted,
      toast: this.toast,
      readyCountdown: Math.max(0, Math.ceil(this.readyTimer)),
      challengingResult: this.challengingResult,
      summary: this.summary,
    });
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTimer > 0 && !this.settings.reducedMotion) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.25);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // Space background
    ctx.fillStyle = '#03050B';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Stars
    for (const s of this.stars) {
      ctx.fillStyle = this.settings.highContrast ? '#FFFFFF' : s.color;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // Subtle playfield frame
    ctx.strokeStyle = this.settings.highContrast ? '#FFFFFF' : 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      PLAYFIELD.left,
      PLAYFIELD.top,
      PLAYFIELD.right - PLAYFIELD.left,
      PLAYFIELD.bottom - PLAYFIELD.top,
    );

    // Header
    this.renderHeader(ctx);

    // Tractor beams behind ships
    for (const e of this.enemies) {
      if (e.state === 'CAPTURING' && e.tractorBeamActive) {
        this.renderTractorBeam(ctx, e);
      }
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.state !== 'DESTROYED') this.renderEnemy(ctx, e);
    }

    // Captured / Rescuing Fighters
    for (const cf of this.capturedFighters) {
      if (cf.state !== 'DESTROYED') this.renderCapturedFighter(ctx, cf);
    }

    // Power-ups
    for (const pu of this.powerUps) {
      if (pu.active) this.renderPowerUp(ctx, pu);
    }

    // Projectiles
    for (const p of this.projectiles) {
      if (p.active) this.renderProjectile(ctx, p);
    }

    // Player fighter (hide when pulled inside tractor beam or dying)
    if (this.player.modeState !== 'CAPTURING' && this.player.modeState !== 'DYING') {
      this.renderPlayer(ctx);
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Score Popups
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // Footer lives & stage badge
    this.renderFooter(ctx);
    ctx.restore();
  }

  private renderHeader(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, PLAYFIELD.top - 2);

    ctx.font = '600 12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#F87171';
    ctx.textAlign = 'left';
    ctx.fillText('1UP', 30, 26);
    ctx.textAlign = 'center';
    ctx.fillText('HIGH SCORE', LOGICAL_WIDTH / 2, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38BDF8';
    ctx.fillText(this.isChallenging ? `BONUS ${this.stage}` : `STAGE ${this.stage}`, LOGICAL_WIDTH - 30, 26);

    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.fillText(this.score.toLocaleString(), 30, 56);
    ctx.fillStyle = '#E9C982';
    ctx.textAlign = 'center';
    ctx.fillText(this.highScore.toLocaleString(), LOGICAL_WIDTH / 2, 56);
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = this.mode === 'ARCADE' && this.combo >= 5 ? '#38BDF8' : '#94A3B8';
    ctx.fillText(
      this.mode === 'ARCADE' && this.combo >= 5
        ? `COMBO ×${getComboMultiplier(this.combo)}`
        : `${this.mode} · ${DIFFICULTY_CONFIGS[this.difficulty].label}`,
      LOGICAL_WIDTH - 30,
      54,
    );
  }

  private renderFooter(ctx: CanvasRenderingContext2D): void {
    const y = LOGICAL_HEIGHT - 28;
    for (let i = 0; i < Math.max(0, this.player.lives - 1); i++) {
      this.drawFighterSprite(ctx, 46 + i * 38, y, '#F8FAFC', '#38BDF8', '#EF4444', 0.72);
    }
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'right';
    ctx.fillText(
      this.player.modeState === 'DUAL' ? 'DUAL FIGHTER' : 'SINGLE FIGHTER',
      LOGICAL_WIDTH - 28,
      y + 4,
    );
  }

  private drawFighterSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    body: string,
    wing: string,
    accent: string,
    scale = 1,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(5, -4);
    ctx.lineTo(18, 12);
    ctx.lineTo(12, 16);
    ctx.lineTo(5, 8);
    ctx.lineTo(0, 14);
    ctx.lineTo(-5, 8);
    ctx.lineTo(-12, 16);
    ctx.lineTo(-18, 12);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = wing;
    ctx.fillRect(-14, 6, 6, 7);
    ctx.fillRect(8, 6, 6, 7);
    ctx.fillStyle = accent;
    ctx.fillRect(-3, -6, 6, 8);
    ctx.fillRect(-1, -16, 2, 7);
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const blink =
      p.invulnerableTimer > 0 &&
      (this.settings.reducedMotion ? true : Math.floor(p.invulnerableTimer * 14) % 2 === 0);

    ctx.save();
    if (blink) ctx.globalAlpha = 0.4;

    if (p.shieldActive) {
      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, this.getPlayerWidth() * 0.56, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.modeState === 'DUAL') {
      this.drawFighterSprite(ctx, p.x - 20, p.y, '#F8FAFC', '#38BDF8', '#EF4444', 1);
      this.drawFighterSprite(ctx, p.x + 20, p.y, '#F8FAFC', '#38BDF8', '#EF4444', 1);
    } else {
      this.drawFighterSprite(ctx, p.x, p.y, '#F8FAFC', '#38BDF8', '#EF4444', 1);
    }

    if (p.muzzleFlashTimer > 0) {
      ctx.fillStyle = '#FEF08A';
      if (p.modeState === 'DUAL') {
        ctx.fillRect(p.x - 22, p.y - 22, 4, 8);
        ctx.fillRect(p.x + 18, p.y - 22, 4, 8);
      } else {
        ctx.fillRect(p.x - 2, p.y - 22, 4, 8);
      }
    }
    ctx.restore();
  }

  private renderCapturedFighter(ctx: CanvasRenderingContext2D, cf: CapturedFighterEntity): void {
    ctx.save();
    ctx.translate(cf.x, cf.y);
    ctx.rotate(cf.rotation);
    // Captured ship turns distinctive red/amber when held by Boss
    this.drawFighterSprite(
      ctx,
      0,
      0,
      cf.state === 'RESCUING' ? '#F8FAFC' : '#FB7185',
      cf.state === 'RESCUING' ? '#38BDF8' : '#FDE047',
      '#EF4444',
      0.92,
    );
    ctx.restore();
  }

  private renderTractorBeam(ctx: CanvasRenderingContext2D, boss: EnemyEntity): void {
    const beamBottom = PLAYFIELD.bottom - 10;
    const topY = boss.y + boss.height / 2;
    const pulse = this.settings.reducedMotion ? 1 : 0.85 + Math.sin(performance.now() * 0.015) * 0.15;

    ctx.save();
    const grad = ctx.createLinearGradient(boss.x, topY, boss.x, beamBottom);
    grad.addColorStop(0, `rgba(56, 189, 248, ${0.58 * pulse})`);
    grad.addColorStop(1, `rgba(6, 182, 212, ${0.18 * pulse})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(boss.x - 16, topY);
    ctx.lineTo(boss.x + 16, topY);
    ctx.lineTo(boss.x + TRACTOR_BEAM_WIDTH / 2, beamBottom);
    ctx.lineTo(boss.x - TRACTOR_BEAM_WIDTH / 2, beamBottom);
    ctx.closePath();
    ctx.fill();

    // Animated energy rings
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 2;
    const rings = 6;
    const phase = this.settings.reducedMotion ? 0 : (performance.now() * 0.002) % 1;
    for (let i = 0; i < rings; i++) {
      const t = (i + phase) / rings;
      const ry = topY + (beamBottom - topY) * t;
      const rw = 16 + (TRACTOR_BEAM_WIDTH / 2 - 16) * t;
      ctx.beginPath();
      ctx.moveTo(boss.x - rw, ry);
      ctx.lineTo(boss.x + rw, ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    const meta = ENEMY_META[e.type];
    const flap = e.animFrame === 0 ? 1 : 0.76;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.rotation);

    const primary =
      e.flashTimer > 0
        ? '#FFFFFF'
        : e.type === 'BOSS_GALAGA' && e.health === 1
          ? '#38BDF8' // Classic damaged Boss turns blue!
          : meta.primary;
    const secondary = e.flashTimer > 0 ? '#FFFFFF' : meta.secondary;

    if (e.type === 'BOSS_GALAGA') {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(14, -4);
      ctx.lineTo(22 * flap, 10);
      ctx.lineTo(8, 16);
      ctx.lineTo(0, 10);
      ctx.lineTo(-8, 16);
      ctx.lineTo(-22 * flap, 10);
      ctx.lineTo(-14, -4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.fillRect(-6, -10, 12, 12);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-8, -14, 4, 4);
      ctx.fillRect(4, -14, 4, 4);
    } else if (e.type === 'BUTTERFLY' || e.type === 'FAST') {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(18 * flap, -8);
      ctx.lineTo(14 * flap, 10);
      ctx.lineTo(0, 6);
      ctx.lineTo(-14 * flap, 10);
      ctx.lineTo(-18 * flap, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.fillRect(-4, -10, 8, 18);
    } else if (e.type === 'ARMOURED') {
      ctx.fillStyle = primary;
      ctx.fillRect(-18, -14, 36, 26);
      ctx.fillStyle = secondary;
      ctx.fillRect(-12, -8, 24, 10);
      for (let i = 0; i < e.maxHealth; i++) {
        ctx.fillStyle = i < e.health ? '#FEF08A' : 'rgba(0,0,0,0.4)';
        ctx.fillRect(-10 + i * 8, -20, 6, 3);
      }
    } else if (e.type === 'SPLITTER') {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(-6, 0, 11, 0, Math.PI * 2);
      ctx.arc(6, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.fillRect(-3, -10, 6, 20);
    } else if (e.type === 'SHIELDED') {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(17, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-17, 0);
      ctx.closePath();
      ctx.fill();
      if (e.shieldUp) {
        ctx.strokeStyle = '#E0E7FF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Bee & Mini Bee
      const sc = e.type === 'MINI_BEE' ? 0.68 : 1;
      ctx.scale(sc, sc);
      ctx.fillStyle = secondary;
      ctx.fillRect(-9, -11, 18, 20);
      ctx.fillStyle = primary;
      ctx.fillRect(-16 * flap, -5, 10, 12);
      ctx.fillRect(6 * flap, -5, 10, 12);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-7, 0, 14, 3);
      ctx.fillRect(-6, -7, 4, 4);
      ctx.fillRect(2, -7, 4, 4);
    }

    ctx.restore();
  }

  private renderPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUpEntity): void {
    const meta = POWERUP_META[pu.type];
    const scale = this.settings.reducedMotion ? 1 : 1 + Math.sin(pu.pulse) * 0.08;
    ctx.save();
    ctx.translate(pu.x, pu.y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -12, 28, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = meta.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.shortLabel, 0, 1);
    ctx.restore();
  }

  private renderProjectile(ctx: CanvasRenderingContext2D, p: ProjectileEntity): void {
    ctx.save();
    if (p.owner === 'PLAYER') {
      ctx.fillStyle =
        p.kind === 'PIERCING_LASER'
          ? '#F472B6'
          : p.kind === 'TRIPLE_SHOT'
            ? '#A78BFA'
            : p.kind === 'RAPID_FIRE'
              ? '#38BDF8'
              : '#F8FAFC';
      ctx.fillRect(p.x - p.width / 2, p.y - p.height / 2, p.width, p.height);
    } else {
      ctx.fillStyle =
        p.kind === 'SPREAD'
          ? '#E879F9'
          : p.kind === 'FAST'
            ? '#FBBF24'
            : '#FB7185';
      ctx.fillRect(p.x - p.width / 2, p.y - p.height / 2, p.width, p.height);
    }
    ctx.restore();
  }
}
