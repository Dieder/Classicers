import { SpaceInvadersAudio } from './audio';
import {
  BOSS_HEIGHT,
  BOSS_SCORE,
  BOSS_WIDTH,
  BOUNDS,
  DIFFICULTY_CONFIGS,
  ENEMY_STATS,
  FIXED_DT,
  FORMATION_DESCENT,
  INVULNERABILITY_DURATION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_ENEMY_PROJECTILES,
  MAX_LIVES,
  PLAYER_HEIGHT,
  PLAYER_SPEED,
  PLAYER_WIDTH,
  PLAYER_Y,
  POWERUP_META,
  UFO_HEIGHT,
  UFO_SPEED,
  UFO_WIDTH,
  UFO_Y,
  WEAPON_SPECS,
  type ActivePowerUpHud,
  type BossEntity,
  type EnemyEntity,
  type EnemyProjectileType,
  type EnemyType,
  type Particle,
  type PlayerEntity,
  type PowerUpEntity,
  type PowerUpType,
  type ProjectileEntity,
  type ScorePopup,
  type ShieldEntity,
  type SpaceInvadersDifficulty,
  type SpaceInvadersGameState,
  type SpaceInvadersHudSnapshot,
  type SpaceInvadersMode,
  type SpaceInvadersSettings,
  type SpaceInvadersSummary,
  type UfoEntity,
  type WaveConfig,
  type WeaponType,
} from './types';
import {
  buildFormation,
  buildShields,
  computeEnemySpeed,
  computeWaveBonus,
  damageShieldAt,
  getBossHealthForWave,
  getBossPhase,
  getComboMultiplier,
  getWaveConfig,
  rectOverlap,
  selectUfoBonus,
  sweptRectHit,
} from './waves';

export interface SpaceInvadersEngineCallbacks {
  onHudUpdate: (snapshot: SpaceInvadersHudSnapshot) => void;
  onGameOver: (summary: SpaceInvadersSummary) => void;
}

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
}

const WAVE_NEBULA_COLORS = [
  'rgba(16, 185, 129, 0.08)',
  'rgba(56, 189, 248, 0.09)',
  'rgba(168, 85, 247, 0.09)',
  'rgba(251, 191, 36, 0.07)',
  'rgba(244, 63, 94, 0.08)',
];

const POWERUP_POOL: PowerUpType[] = [
  'RAPID_FIRE',
  'DOUBLE_SHOT',
  'TRIPLE_SHOT',
  'SHIELD',
  'EXTRA_LIFE',
  'SLOW_ENEMIES',
  'PIERCING_LASER',
  'SCORE_MULTIPLIER',
];

export class SpaceInvadersEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: SpaceInvadersEngineCallbacks;
  private audio = new SpaceInvadersAudio();
  private settings: SpaceInvadersSettings;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hudThrottle = 0;
  private entityIdCounter = 1;

  private state: SpaceInvadersGameState = 'MAIN_MENU';
  private prePauseState: SpaceInvadersGameState = 'PLAYING';
  private mode: SpaceInvadersMode = 'ARCADE';
  private difficulty: SpaceInvadersDifficulty = 'NORMAL';

  private score = 0;
  private highScore = 0;
  private waveNumber = 1;
  private waveConfig: WaveConfig;
  private waveInitialEnemies = 55;
  private formationDir: 1 | -1 = 1;
  private enemyFireTimer = 1.2;
  private animTimer = 0;
  private animFrame = 0;
  private kamikazeTimer = 6.5;

  private readyTimer = 0;
  private hitPauseTimer = 0;
  private waveCompleteTimer = 0;
  private lastWaveBonus = 0;
  private pendingBossAfterComplete = false;

  private slowTimer = 0;
  private scoreMultTimer = 0;
  private powerUpCooldown = 0;
  private ufoTimer = 22;

  private combo = 0;
  private toast: string | null = null;
  private toastTimer = 0;

  private enemiesDestroyed = 0;
  private ufosDestroyed = 0;
  private bossesDefeated = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private playtimeSeconds = 0;
  private summary: SpaceInvadersSummary | null = null;

  private shakeTimer = 0;
  private shakeIntensity = 0;

  private keys = new Set<string>();
  private pointerX: number | null = null;
  private pointerActive = false;
  private pointerFiring = false;
  private touchFiring = false;

  private player: PlayerEntity;
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private shields: ShieldEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private particles: Particle[] = [];
  private popups: ScorePopup[] = [];
  private stars: Star[] = [];

  private ufo: UfoEntity = {
    active: false,
    x: -UFO_WIDTH,
    y: UFO_Y,
    width: UFO_WIDTH,
    height: UFO_HEIGHT,
    dir: 1,
    speed: UFO_SPEED,
    bonusScore: 100,
  };

  private boss: BossEntity = {
    active: false,
    x: LOGICAL_WIDTH / 2,
    y: 155,
    width: BOSS_WIDTH,
    height: BOSS_HEIGHT,
    vx: 110,
    health: 30,
    maxHealth: 30,
    phase: 1,
    attackTimer: 1.5,
    patternIndex: 0,
    flashTimer: 0,
    warningTimer: 0,
    level: 1,
  };

  constructor(
    canvas: HTMLCanvasElement,
    settings: SpaceInvadersSettings,
    initialHighScore: number,
    callbacks: SpaceInvadersEngineCallbacks,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D context for Space Invaders');
    }
    this.ctx = context;
    this.canvas.width = LOGICAL_WIDTH;
    this.canvas.height = LOGICAL_HEIGHT;
    this.settings = { ...settings };
    this.highScore = initialHighScore;
    this.callbacks = callbacks;
    this.audio.applySettings(this.settings);

    this.waveConfig = getWaveConfig(this.mode, 1, this.difficulty);
    this.player = this.createPlayer(DIFFICULTY_CONFIGS[this.difficulty].startingLives);
    this.initStars();
    this.shields = buildShields(this.difficulty);
    this.enemies = buildFormation(this.mode, this.waveConfig, () => this.nextId());
    this.waveInitialEnemies = this.enemies.length;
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
      weapon: 'STANDARD',
      weaponTimer: 0,
      fireCooldown: 0,
      invulnerableTimer: 0,
      shieldActive: false,
      hitFlashTimer: 0,
      muzzleFlashTimer: 0,
      tilt: 0,
    };
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 85; i++) {
      this.stars.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        size: i % 5 === 0 ? 2.4 : i % 2 === 0 ? 1.5 : 1,
        speed: 14 + (i % 4) * 16,
        alpha: 0.35 + Math.random() * 0.65,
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

  public updateSettings(settings: SpaceInvadersSettings): void {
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

  public selectMode(mode: SpaceInvadersMode): void {
    this.mode = mode;
    this.state = 'DIFFICULTY_SELECTION';
    this.emitHud(true);
  }

  public backToMainMenu(): void {
    this.audio.setMusicMode('off');
    this.state = 'MAIN_MENU';
    this.summary = null;
    this.emitHud(true);
  }

  public backToModeSelection(): void {
    this.state = 'MODE_SELECTION';
    this.emitHud(true);
  }

  public startNewGame(
    mode: SpaceInvadersMode = this.mode,
    difficulty: SpaceInvadersDifficulty = this.difficulty,
  ): void {
    this.audio.unlock();
    this.mode = mode;
    this.difficulty = difficulty;
    this.score = 0;
    this.waveNumber = 1;
    this.combo = 0;
    this.enemiesDestroyed = 0;
    this.ufosDestroyed = 0;
    this.bossesDefeated = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.playtimeSeconds = 0;
    this.summary = null;
    this.slowTimer = 0;
    this.scoreMultTimer = 0;
    this.powerUpCooldown = 0;
    this.lastWaveBonus = 0;
    this.toast = null;
    this.toastTimer = 0;
    this.projectiles = [];
    this.powerUps = [];
    this.particles = [];
    this.popups = [];
    this.ufo.active = false;
    this.boss.active = false;
    this.ufoTimer = 20 + Math.random() * 15;

    const diff = DIFFICULTY_CONFIGS[difficulty];
    this.player = this.createPlayer(diff.startingLives);
    this.loadWave(1);
    this.audio.setMusicMode('gameplay');
    this.emitHud(true);
  }

  private loadWave(num: number): void {
    this.waveNumber = num;
    this.waveConfig = getWaveConfig(this.mode, num, this.difficulty);
    this.projectiles = [];
    this.powerUps = [];
    this.ufo.active = false;
    this.ufoTimer = 20 + Math.random() * 15;
    this.shields = buildShields(this.difficulty);
    this.formationDir = 1;
    this.enemyFireTimer = this.waveConfig.enemyFireInterval;
    this.kamikazeTimer = Math.max(3.5, 7.5 - num * 0.25);

    if (this.waveConfig.bossWave) {
      this.enemies = [];
      this.waveInitialEnemies = 0;
      const maxHp = getBossHealthForWave(num, this.difficulty);
      this.boss = {
        active: true,
        x: LOGICAL_WIDTH / 2,
        y: 165,
        width: BOSS_WIDTH,
        height: BOSS_HEIGHT,
        vx: 105 + Math.floor(num / 5) * 18,
        health: maxHp,
        maxHealth: maxHp,
        phase: 1,
        attackTimer: 1.4,
        patternIndex: 0,
        flashTimer: 0,
        warningTimer: 1.8,
        level: Math.max(1, Math.floor(num / 5)),
      };
      this.pendingBossAfterComplete = false;
      this.state = 'BOSS_BATTLE';
      this.showToast(`Warning: Boss Wave ${num}`, 2.2);
      this.audio.playBossWarning();
      this.audio.setMusicMode('boss');
    } else {
      this.boss.active = false;
      this.enemies = buildFormation(this.mode, this.waveConfig, () => this.nextId());
      this.waveInitialEnemies = this.enemies.length;
      this.state = 'READY';
      this.readyTimer = 1.4;
      this.audio.setMusicMode('gameplay');
    }
  }

  public pause(): void {
    if (
      this.state === 'PLAYING' ||
      this.state === 'BOSS_BATTLE' ||
      this.state === 'READY' ||
      this.state === 'WAVE_COMPLETE' ||
      this.state === 'PLAYER_HIT'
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
      this.audio.setMusicMode(this.state === 'BOSS_BATTLE' ? 'boss' : 'gameplay');
      this.emitHud(true);
    }
  }

  public togglePause(): void {
    if (this.state === 'PAUSED') {
      this.resume();
    } else {
      this.pause();
    }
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
    this.pointerX = Math.max(BOUNDS.left, Math.min(BOUNDS.right, logicalX));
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
    const minX = BOUNDS.left + this.player.width / 2;
    const maxX = BOUNDS.right - this.player.width / 2;
    this.player.x = Math.max(minX, Math.min(maxX, this.player.x + deltaX));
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

  private spawnParticles(x: number, y: number, color: string, count = 12, speed = 150): void {
    const actualCount = this.settings.reducedMotion ? Math.min(4, Math.ceil(count * 0.35)) : count;
    for (let i = 0; i < actualCount; i++) {
      const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.5;
      const mag = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        size: 2 + Math.random() * 3,
        life: 0.3 + Math.random() * 0.32,
        maxLife: 0.62,
        color,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string): void {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private awardScore(basePoints: number, x?: number, y?: number, color = '#FDE047'): number {
    const comboMult = this.mode === 'ARCADE' ? getComboMultiplier(this.combo) : 1;
    const powerMult = this.scoreMultTimer > 0 ? 2 : 1;
    const total = Math.round(basePoints * comboMult * powerMult);
    this.score += total;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    if (x !== undefined && y !== undefined) {
      const suffix = comboMult > 1 ? ` ×${comboMult}` : '';
      this.spawnPopup(x, y, `+${total}${suffix}`, color);
    }
    return total;
  }

  private step(dt: number): void {
    // Pause freezes all timers, animations, and simulation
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

    if (this.state === 'WAVE_COMPLETE') {
      this.updatePlayerMovement(dt);
      this.waveCompleteTimer -= dt;
      if (this.waveCompleteTimer <= 0) {
        this.loadWave(this.waveNumber + 1);
        this.emitHud(true);
      }
      return;
    }

    if (this.state === 'PLAYER_HIT') {
      this.hitPauseTimer -= dt;
      if (this.hitPauseTimer <= 0) {
        if (this.player.lives <= 0) {
          this.triggerGameOver('lives');
        } else {
          this.player.x = LOGICAL_WIDTH / 2;
          this.player.invulnerableTimer = INVULNERABILITY_DURATION;
          this.state = this.boss.active ? 'BOSS_BATTLE' : 'PLAYING';
          this.emitHud(true);
        }
      }
      return;
    }

    if (this.state !== 'PLAYING' && this.state !== 'BOSS_BATTLE') {
      return;
    }

    this.playtimeSeconds += dt;
    this.updateTimers(dt);
    this.updatePlayerMovement(dt);
    this.updatePlayerFiring(dt);

    if (this.state === 'BOSS_BATTLE') {
      this.updateBoss(dt);
      this.updateEnemies(dt, true);
    } else {
      this.updateEnemies(dt, false);
      this.updateUfo(dt);
    }

    this.updateProjectiles(dt);
    this.updatePowerUps(dt);
    this.checkCollisions();
  }

  private updateStars(dt: number): void {
    if (this.settings.reducedMotion) return;
    for (const s of this.stars) {
      s.y += s.speed * dt;
      if (s.y > LOGICAL_HEIGHT) {
        s.y = -2;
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
      pop.y -= 36 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  private updateTimers(dt: number): void {
    if (this.player.invulnerableTimer > 0) {
      this.player.invulnerableTimer = Math.max(0, this.player.invulnerableTimer - dt);
    }
    if (this.player.hitFlashTimer > 0) {
      this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    }
    if (this.player.muzzleFlashTimer > 0) {
      this.player.muzzleFlashTimer = Math.max(0, this.player.muzzleFlashTimer - dt);
    }
    if (this.player.fireCooldown > 0) {
      this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    }
    if (this.player.weaponTimer > 0) {
      this.player.weaponTimer = Math.max(0, this.player.weaponTimer - dt);
      if (this.player.weaponTimer === 0) {
        this.player.weapon = 'STANDARD';
      }
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
    }
    if (this.scoreMultTimer > 0) {
      this.scoreMultTimer = Math.max(0, this.scoreMultTimer - dt);
    }
    if (this.powerUpCooldown > 0) {
      this.powerUpCooldown = Math.max(0, this.powerUpCooldown - dt);
    }
  }

  private updatePlayerMovement(dt: number): void {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const sens = this.settings.controlSensitivity;
    const minX = BOUNDS.left + this.player.width / 2;
    const maxX = BOUNDS.right - this.player.width / 2;
    let moveDir = 0;

    if (left && !right) moveDir = -1;
    else if (right && !left) moveDir = 1;

    if (moveDir !== 0) {
      this.player.x += moveDir * this.player.speed * sens * dt;
      this.player.tilt += (moveDir - this.player.tilt) * Math.min(1, dt * 12);
    } else if (this.pointerActive && this.pointerX !== null) {
      const target = Math.max(minX, Math.min(maxX, this.pointerX));
      const diff = target - this.player.x;
      const maxStep = this.player.speed * 1.6 * sens * dt;
      const stepX = Math.max(-maxStep, Math.min(maxStep, diff));
      this.player.x += stepX;
      const desiredTilt = Math.max(-1, Math.min(1, diff / 45));
      this.player.tilt += (desiredTilt - this.player.tilt) * Math.min(1, dt * 12);
    } else {
      this.player.tilt *= Math.max(0, 1 - dt * 12);
    }

    this.player.x = Math.max(minX, Math.min(maxX, this.player.x));
  }

  private updatePlayerFiring(_dt: number): void {
    const wantsFire =
      this.keys.has('Space') ||
      this.pointerFiring ||
      this.touchFiring ||
      this.settings.autoFire;

    if (!wantsFire || this.player.fireCooldown > 0) return;

    const spec = WEAPON_SPECS[this.player.weapon];
    const activePlayerShots = this.projectiles.filter((p) => p.active && p.owner === 'PLAYER').length;
    if (activePlayerShots >= spec.maxActive) return;

    const muzzleY = this.player.y - this.player.height / 2 - 4;
    const spawnShot = (ox: number, vx: number, vy: number) => {
      this.projectiles.push({
        id: this.nextId(),
        owner: 'PLAYER',
        weaponType: spec.id,
        x: this.player.x + ox,
        y: muzzleY,
        prevX: this.player.x + ox,
        prevY: muzzleY,
        vx,
        vy,
        width: spec.width,
        height: spec.height,
        damage: spec.damage,
        pierceRemaining: spec.pierce,
        hitIds: new Set<string>(),
        active: true,
      });
      this.shotsFired++;
    };

    if (spec.id === 'DOUBLE_SHOT') {
      spawnShot(-11, 0, -spec.speed);
      spawnShot(11, 0, -spec.speed);
    } else if (spec.id === 'TRIPLE_SHOT') {
      spawnShot(0, 0, -spec.speed);
      spawnShot(-8, -110, -spec.speed * 0.96);
      spawnShot(8, 110, -spec.speed * 0.96);
    } else {
      spawnShot(0, 0, -spec.speed);
    }

    this.player.fireCooldown = spec.cooldown;
    this.player.muzzleFlashTimer = 0.08;
    this.audio.playLaser();
  }

  private updateEnemies(dt: number, summonedOnly: boolean): void {
    const alive = this.enemies.filter((e) => e.alive);
    if (alive.length === 0) {
      if (!summonedOnly && this.state === 'PLAYING') {
        this.completeWave();
      }
      return;
    }

    const formation = alive.filter((e) => !e.diving);
    const speed = computeEnemySpeed(
      this.waveConfig.enemySpeed,
      alive.length,
      Math.max(1, this.waveInitialEnemies || alive.length),
      this.difficulty,
      this.slowTimer > 0,
    );

    // 2-frame enemy animation accelerates with speed
    this.animTimer += dt * (speed / 40);
    if (this.animTimer >= 0.45) {
      this.animTimer = 0;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
      for (const e of alive) e.animationFrame = this.animFrame;
    }

    // Move formation horizontally and bounce + descend at boundaries
    if (formation.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      for (const e of formation) {
        minX = Math.min(minX, e.x - e.width / 2);
        maxX = Math.max(maxX, e.x + e.width / 2);
      }

      const dx = this.formationDir * speed * dt;
      const wouldHitRight = this.formationDir === 1 && maxX + dx >= BOUNDS.right - 8;
      const wouldHitLeft = this.formationDir === -1 && minX + dx <= BOUNDS.left + 8;

      if (wouldHitRight || wouldHitLeft) {
        this.formationDir = this.formationDir === 1 ? -1 : 1;
        for (const e of formation) {
          e.y += FORMATION_DESCENT;
        }
      } else {
        for (const e of formation) {
          e.x += dx;
        }
      }
    }

    // Kamikaze diving raiders (Arcade Mode only)
    if (this.mode === 'ARCADE' && !summonedOnly) {
      this.kamikazeTimer -= dt;
      if (this.kamikazeTimer <= 0) {
        const candidates = formation.filter((e) => e.type === 'KAMIKAZE');
        if (candidates.length > 0) {
          const diver = candidates[Math.floor(Math.random() * candidates.length)];
          diver.diving = true;
          const dx = this.player.x - diver.x;
          const dy = Math.max(120, this.player.y - diver.y);
          const len = Math.hypot(dx, dy);
          const diveSpeed = 210 * (this.slowTimer > 0 ? 0.65 : 1);
          diver.diveVx = (dx / len) * diveSpeed * 0.72;
          diver.diveVy = diveSpeed;
        }
        this.kamikazeTimer = Math.max(3.2, 7.2 - this.waveNumber * 0.2);
      }
    }

    // Update diving enemies & check invasion boundary
    for (const e of alive) {
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);

      if (e.diving) {
        e.x += e.diveVx * dt;
        e.y += e.diveVy * dt;
        // Gentle homing steering
        const steer = Math.sign(this.player.x - e.x) * 45 * dt;
        e.diveVx = Math.max(-180, Math.min(180, e.diveVx + steer));
        if (e.y > BOUNDS.bottom + 24) {
          e.alive = false;
        }
      } else if (!summonedOnly && e.y + e.height / 2 >= PLAYER_Y - 12) {
        this.triggerGameOver('invasion');
        return;
      }
    }

    // Enemy firing from lowest living alien in each column
    this.enemyFireTimer -= dt;
    if (this.enemyFireTimer <= 0) {
      this.enemyFireTimer =
        this.waveConfig.enemyFireInterval * (0.75 + Math.random() * 0.5);
      const activeEnemyShots = this.projectiles.filter((p) => p.active && p.owner === 'ENEMY').length;
      if (activeEnemyShots < MAX_ENEMY_PROJECTILES) {
        const lowestByCol = new Map<number, EnemyEntity>();
        for (const e of alive) {
          if (e.diving) continue;
          const prev = lowestByCol.get(e.col);
          if (!prev || e.y > prev.y) lowestByCol.set(e.col, e);
        }
        const shooters = Array.from(lowestByCol.values());
        if (shooters.length > 0) {
          // Prefer scouts/elites slightly more often
          const shooter = shooters[Math.floor(Math.random() * shooters.length)];
          this.fireEnemyProjectile(shooter);
        }
      }
    }
  }

  private fireEnemyProjectile(enemy: EnemyEntity): void {
    const baseSpeed = this.waveConfig.enemyProjectileSpeed * (this.slowTimer > 0 ? 0.72 : 1);
    let pType: EnemyProjectileType = 'STANDARD';

    if (this.mode !== 'CLASSIC') {
      if (enemy.type === 'ELITE') {
        pType = Math.random() < 0.45 ? 'SPREAD' : 'AIMED';
      } else if (enemy.type === 'SCOUT') {
        pType = Math.random() < 0.5 ? 'FAST' : 'STANDARD';
      } else if (enemy.type === 'ARMOURED' && Math.random() < 0.25) {
        pType = 'AIMED';
      }
    }

    const sx = enemy.x;
    const sy = enemy.y + enemy.height / 2 + 2;

    if (pType === 'SPREAD') {
      for (const angle of [-0.26, 0, 0.26]) {
        this.spawnEnemyShot(sx, sy, Math.sin(angle) * baseSpeed, Math.cos(angle) * baseSpeed, pType);
      }
    } else if (pType === 'AIMED') {
      const dx = this.player.x - sx;
      const dy = Math.max(80, this.player.y - sy);
      const len = Math.hypot(dx, dy);
      this.spawnEnemyShot(sx, sy, (dx / len) * baseSpeed, (dy / len) * baseSpeed, pType);
    } else if (pType === 'FAST') {
      this.spawnEnemyShot(sx, sy, 0, baseSpeed * 1.38, pType);
    } else {
      this.spawnEnemyShot(sx, sy, 0, baseSpeed, pType);
    }
    this.audio.playEnemyShot();
  }

  private spawnEnemyShot(
    x: number,
    y: number,
    vx: number,
    vy: number,
    type: EnemyProjectileType,
  ): void {
    this.projectiles.push({
      id: this.nextId(),
      owner: 'ENEMY',
      weaponType: type,
      x,
      y,
      prevX: x,
      prevY: y,
      vx,
      vy,
      width: type === 'FAST' ? 5 : 6,
      height: type === 'FAST' ? 16 : 12,
      damage: 1,
      pierceRemaining: 1,
      hitIds: new Set<string>(),
      active: true,
    });
  }

  private updateBoss(dt: number): void {
    if (!this.boss.active) return;
    if (this.boss.flashTimer > 0) {
      this.boss.flashTimer = Math.max(0, this.boss.flashTimer - dt);
    }
    if (this.boss.warningTimer > 0) {
      this.boss.warningTimer = Math.max(0, this.boss.warningTimer - dt);
      return;
    }

    const phase = getBossPhase(this.boss.health, this.boss.maxHealth);
    this.boss.phase = phase;
    const speedMult = phase === 3 ? 1.55 : phase === 2 ? 1.25 : 1.0;
    const slowMult = this.slowTimer > 0 ? 0.65 : 1.0;
    this.boss.x += this.boss.vx * speedMult * slowMult * dt;

    if (this.boss.x - this.boss.width / 2 <= BOUNDS.left + 12) {
      this.boss.x = BOUNDS.left + 12 + this.boss.width / 2;
      this.boss.vx = Math.abs(this.boss.vx);
    } else if (this.boss.x + this.boss.width / 2 >= BOUNDS.right - 12) {
      this.boss.x = BOUNDS.right - 12 - this.boss.width / 2;
      this.boss.vx = -Math.abs(this.boss.vx);
    }

    this.boss.attackTimer -= dt;
    if (this.boss.attackTimer <= 0) {
      const baseCooldown = phase === 3 ? 0.95 : phase === 2 ? 1.3 : 1.65;
      this.boss.attackTimer = baseCooldown;
      const pattern = this.boss.patternIndex % 4;
      this.boss.patternIndex++;
      const by = this.boss.y + this.boss.height / 2;
      const spd = 240 + this.boss.level * 18;

      if (pattern === 0) {
        // Pattern 1: Standard Barrage
        const cols = phase === 3 ? 5 : 3;
        for (let i = 0; i < cols; i++) {
          const offset = (i - (cols - 1) / 2) * 32;
          this.spawnEnemyShot(this.boss.x + offset, by, 0, spd, 'STANDARD');
        }
        this.audio.playEnemyShot();
      } else if (pattern === 1) {
        // Pattern 2: Spread Attack
        const count = phase === 3 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const angle = ((i - (count - 1) / 2) / ((count - 1) / 2)) * 0.55;
          this.spawnEnemyShot(this.boss.x, by, Math.sin(angle) * spd, Math.cos(angle) * spd, 'FAST');
        }
        this.audio.playEnemyShot();
      } else if (pattern === 2) {
        // Pattern 3: Aimed Attack
        const shots = phase >= 2 ? 3 : 2;
        for (let i = 0; i < shots; i++) {
          const ox = (i - (shots - 1) / 2) * 36;
          const dx = this.player.x - (this.boss.x + ox);
          const dy = Math.max(80, this.player.y - by);
          const len = Math.hypot(dx, dy);
          this.spawnEnemyShot(
            this.boss.x + ox,
            by,
            (dx / len) * (spd * 1.1),
            (dy / len) * (spd * 1.1),
            'AIMED',
          );
        }
        this.audio.playEnemyShot();
      } else {
        // Pattern 4: Summon Invaders
        const currentSummoned = this.enemies.filter((e) => e.alive && e.summoned).length;
        if (currentSummoned < 5) {
          const count = phase === 3 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const type: EnemyType = i === 0 ? 'SCOUT' : 'BASIC';
            const meta = ENEMY_STATS[type];
            this.enemies.push({
              id: this.nextId(),
              type,
              row: 0,
              col: i,
              x: Math.max(
                BOUNDS.left + 40,
                Math.min(BOUNDS.right - 40, this.boss.x + (i - (count - 1) / 2) * 70),
              ),
              y: this.boss.y + this.boss.height / 2 + 28,
              width: meta.width,
              height: meta.height,
              health: meta.health,
              maxHealth: meta.health,
              score: meta.score,
              alive: true,
              animationFrame: 0,
              flashTimer: 0,
              diving: false,
              diveVx: 0,
              diveVy: 0,
              summoned: true,
            });
          }
          this.showToast('Boss summoned reinforcements', 1.4);
        }
      }
    }
  }

  private updateUfo(dt: number): void {
    if (this.ufo.active) {
      this.ufo.x += this.ufo.dir * this.ufo.speed * dt;
      if (this.ufo.x < -UFO_WIDTH || this.ufo.x > LOGICAL_WIDTH + UFO_WIDTH) {
        this.ufo.active = false;
      }
      return;
    }

    this.ufoTimer -= dt;
    if (this.ufoTimer <= 0) {
      const fromLeft = Math.random() < 0.5;
      this.ufo = {
        active: true,
        x: fromLeft ? -UFO_WIDTH / 2 : LOGICAL_WIDTH + UFO_WIDTH / 2,
        y: UFO_Y,
        width: UFO_WIDTH,
        height: UFO_HEIGHT,
        dir: fromLeft ? 1 : -1,
        speed: UFO_SPEED,
        bonusScore: selectUfoBonus(this.shotsFired),
      };
      this.ufoTimer = 20 + Math.random() * 15;
      this.audio.playUfoSpawn();
    }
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
        p.y < BOUNDS.top - 24 ||
        p.y > BOUNDS.bottom + 24 ||
        p.x < BOUNDS.left - 24 ||
        p.x > BOUNDS.right + 24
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
      if (pu.y > BOUNDS.bottom + 20) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private maybeSpawnPowerUp(x: number, y: number): void {
    if (this.mode === 'CLASSIC') return;
    if (this.powerUpCooldown > 0) return;
    if (Math.random() > this.waveConfig.powerUpDropChance) return;

    const type = POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)];
    const meta = POWERUP_META[type];
    this.powerUps.push({
      id: this.nextId(),
      type,
      x,
      y,
      vy: 120,
      size: 24,
      duration: meta.duration,
      active: true,
      pulse: 0,
    });
    this.powerUpCooldown = 3.5;
  }

  private applyPowerUp(type: PowerUpType): void {
    const meta = POWERUP_META[type];
    this.audio.playPowerUp();
    this.showToast(`${meta.label} activated`, 1.8);

    switch (type) {
      case 'RAPID_FIRE':
      case 'DOUBLE_SHOT':
      case 'TRIPLE_SHOT':
      case 'PIERCING_LASER': {
        if (this.player.weapon === type) {
          this.player.weaponTimer = WEAPON_SPECS[type].duration;
        } else {
          this.player.weapon = type;
          this.player.weaponTimer = WEAPON_SPECS[type].duration;
        }
        break;
      }
      case 'SHIELD':
        this.player.shieldActive = true;
        break;
      case 'EXTRA_LIFE':
        this.player.lives = Math.min(MAX_LIVES, this.player.lives + 1);
        break;
      case 'SLOW_ENEMIES':
        this.slowTimer = meta.duration;
        break;
      case 'SCORE_MULTIPLIER':
        this.scoreMultTimer = meta.duration;
        break;
    }
    this.emitHud(true);
  }

  private checkCollisions(): void {
    // 1. Player projectiles vs shields, enemies, UFO, Boss
    for (const p of this.projectiles) {
      if (!p.active || p.owner !== 'PLAYER') continue;

      // Shields
      for (const s of this.shields) {
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          s.x + s.width / 2,
          s.y + s.height / 2,
          s.width,
          s.height,
        );
        if (t !== null) {
          const hitX = p.prevX + (p.x - p.prevX) * t;
          const hitY = p.prevY + (p.y - p.prevY) * t;
          if (damageShieldAt(s, hitX, hitY, 1)) {
            this.audio.playShieldHit();
            this.spawnParticles(hitX, hitY, '#4ADE80', 4, 80);
            if (p.weaponType !== 'PIERCING_LASER') {
              p.active = false;
              break;
            }
          }
        }
      }
      if (!p.active) continue;

      // UFO
      if (this.ufo.active && !p.hitIds.has('ufo')) {
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          this.ufo.x,
          this.ufo.y,
          this.ufo.width,
          this.ufo.height,
        );
        if (t !== null) {
          p.hitIds.add('ufo');
          this.shotsHit++;
          this.combo++;
          this.ufosDestroyed++;
          this.ufo.active = false;
          this.awardScore(this.ufo.bonusScore, this.ufo.x, this.ufo.y, '#F472B6');
          this.spawnParticles(this.ufo.x, this.ufo.y, '#F472B6', 18, 190);
          this.triggerShake(5, 0.16);
          this.audio.playUfoDestroyed();
          p.pierceRemaining--;
          if (p.pierceRemaining <= 0) p.active = false;
          continue;
        }
      }

      // Boss
      if (this.boss.active && this.boss.warningTimer <= 0 && !p.hitIds.has('boss')) {
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          this.boss.x,
          this.boss.y,
          this.boss.width,
          this.boss.height,
        );
        if (t !== null) {
          p.hitIds.add('boss');
          this.shotsHit++;
          this.combo++;
          this.boss.health -= p.damage;
          this.boss.flashTimer = 0.08;
          this.spawnParticles(p.x, p.y, '#FBBF24', 6, 120);
          p.pierceRemaining--;
          if (p.pierceRemaining <= 0) p.active = false;

          if (this.boss.health <= 0) {
            this.handleBossDefeated();
            return;
          }
          continue;
        }
      }

      // Enemies (check earliest swept hit)
      let hitEnemy: EnemyEntity | null = null;
      let earliestT = Infinity;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const key = `e-${e.id}`;
        if (p.hitIds.has(key)) continue;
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
        this.shotsHit++;
        this.combo++;
        hitEnemy.health -= p.damage;
        hitEnemy.flashTimer = 0.09;

        if (hitEnemy.health <= 0) {
          hitEnemy.alive = false;
          this.enemiesDestroyed++;
          const meta = ENEMY_STATS[hitEnemy.type];
          this.awardScore(hitEnemy.score, hitEnemy.x, hitEnemy.y, meta.color);
          this.spawnParticles(hitEnemy.x, hitEnemy.y, meta.color, 14, 160);
          this.triggerShake(3, 0.08);
          this.audio.playExplosion(false);
          this.maybeSpawnPowerUp(hitEnemy.x, hitEnemy.y);
        } else {
          this.audio.playShieldHit();
          this.spawnParticles(hitEnemy.x, hitEnemy.y, '#FDE68A', 5, 100);
        }

        p.pierceRemaining--;
        if (p.pierceRemaining <= 0) p.active = false;
      }
    }

    // 2. Enemy projectiles vs shields & player
    for (const p of this.projectiles) {
      if (!p.active || p.owner !== 'ENEMY') continue;

      let blocked = false;
      for (const s of this.shields) {
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          s.x + s.width / 2,
          s.y + s.height / 2,
          s.width,
          s.height,
        );
        if (t !== null) {
          const hitX = p.prevX + (p.x - p.prevX) * t;
          const hitY = p.prevY + (p.y - p.prevY) * t;
          if (damageShieldAt(s, hitX, hitY, 1)) {
            this.audio.playShieldHit();
            this.spawnParticles(hitX, hitY, '#4ADE80', 4, 70);
            p.active = false;
            blocked = true;
            break;
          }
        }
      }
      if (blocked) continue;

      // Player hit check
      if (this.player.invulnerableTimer <= 0) {
        const t = sweptRectHit(
          p.prevX,
          p.prevY,
          p.x,
          p.y,
          p.width,
          p.height,
          this.player.x,
          this.player.y,
          this.player.width - 8,
          this.player.height - 6,
        );
        if (t !== null) {
          p.active = false;
          this.handlePlayerHit();
          return;
        }
      }
    }

    // 3. Diving Kamikaze collision vs player
    if (this.player.invulnerableTimer <= 0) {
      for (const e of this.enemies) {
        if (!e.alive || !e.diving) continue;
        if (
          rectOverlap(
            e.x - e.width / 2,
            e.y - e.height / 2,
            e.width,
            e.height,
            this.player.x - this.player.width / 2 + 4,
            this.player.y - this.player.height / 2 + 4,
            this.player.width - 8,
            this.player.height - 8,
          )
        ) {
          e.alive = false;
          this.spawnParticles(e.x, e.y, '#FB7185', 14, 170);
          this.handlePlayerHit();
          return;
        }
      }
    }

    // 4. Power-ups vs player
    for (const pu of this.powerUps) {
      if (!pu.active) continue;
      if (
        rectOverlap(
          pu.x - pu.size / 2,
          pu.y - pu.size / 2,
          pu.size,
          pu.size,
          this.player.x - this.player.width / 2,
          this.player.y - this.player.height / 2,
          this.player.width,
          this.player.height,
        )
      ) {
        pu.active = false;
        this.applyPowerUp(pu.type);
      }
    }
  }

  private handlePlayerHit(): void {
    if (this.player.shieldActive) {
      this.player.shieldActive = false;
      this.player.invulnerableTimer = 1.2;
      this.spawnParticles(this.player.x, this.player.y, '#2DD4BF', 16, 170);
      this.showToast('Energy shield absorbed the hit', 1.5);
      this.audio.playShieldHit();
      this.triggerShake(4, 0.14);
      this.emitHud(true);
      return;
    }

    this.player.lives = Math.max(0, this.player.lives - 1);
    this.combo = 0;
    this.player.hitFlashTimer = 0.6;
    this.spawnParticles(this.player.x, this.player.y, '#4ADE80', 24, 220);
    this.spawnParticles(this.player.x, this.player.y, '#FDE047', 12, 160);
    this.triggerShake(9, 0.28);
    this.audio.playPlayerHit();
    // Clear hostile shots nearby for fair respawn
    this.projectiles = this.projectiles.filter((p) => p.owner === 'PLAYER' || p.y < 430);
    this.state = 'PLAYER_HIT';
    this.hitPauseTimer = 1.05;
    this.emitHud(true);
  }

  private handleBossDefeated(): void {
    const bx = this.boss.x;
    const by = this.boss.y;
    this.boss.active = false;
    this.bossesDefeated++;
    this.enemies = [];
    this.projectiles = [];
    this.awardScore(BOSS_SCORE, bx, by, '#FDE047');
    this.spawnParticles(bx, by, '#FBBF24', 36, 260);
    this.spawnParticles(bx, by, '#FB7185', 22, 220);
    this.triggerShake(12, 0.45);
    this.audio.playBossDefeated();
    this.completeWave();
  }

  private completeWave(): void {
    const bonus = computeWaveBonus(this.waveNumber, this.player.lives);
    this.lastWaveBonus = bonus;
    this.score += bonus;
    if (this.score > this.highScore) this.highScore = this.score;
    this.projectiles = [];
    this.ufo.active = false;
    this.waveCompleteTimer = 1.9;
    this.state = 'WAVE_COMPLETE';
    this.audio.playWaveComplete();
    this.emitHud(true);
  }

  private triggerGameOver(reason: 'lives' | 'invasion'): void {
    this.audio.setMusicMode('off');
    this.audio.playGameOver();
    this.state = 'GAME_OVER';
    const accuracy =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;
    const isNewHighScore = this.score > 0 && this.score >= this.highScore;

    this.summary = {
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      isNewHighScore,
      waveReached: this.waveNumber,
      enemiesDestroyed: this.enemiesDestroyed,
      ufosDestroyed: this.ufosDestroyed,
      bossesDefeated: this.bossesDefeated,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      accuracy,
      playtimeSeconds: Math.max(1, Math.round(this.playtimeSeconds)),
      mode: this.mode,
      difficulty: this.difficulty,
      reason,
    };
    this.callbacks.onGameOver(this.summary);
    this.emitHud(true);
  }

  private emitHud(_force: boolean): void {
    const activePowerUps: ActivePowerUpHud[] = [];
    if (this.player.weapon !== 'STANDARD' && this.player.weaponTimer > 0) {
      const spec = WEAPON_SPECS[this.player.weapon];
      activePowerUps.push({
        type: this.player.weapon as PowerUpType,
        label: spec.label,
        color: '#38BDF8',
        remaining: this.player.weaponTimer,
        duration: spec.duration,
      });
    }
    if (this.slowTimer > 0) {
      activePowerUps.push({
        type: 'SLOW_ENEMIES',
        label: 'Slow Enemies',
        color: POWERUP_META.SLOW_ENEMIES.color,
        remaining: this.slowTimer,
        duration: POWERUP_META.SLOW_ENEMIES.duration,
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
      mode: this.mode,
      difficulty: this.difficulty,
      score: this.score,
      highScore: this.highScore,
      wave: this.waveNumber,
      lives: this.player.lives,
      enemiesRemaining: this.enemies.filter((e) => e.alive).length,
      weapon: this.player.weapon,
      weaponTimer: this.player.weaponTimer,
      shieldActive: this.player.shieldActive,
      activePowerUps,
      combo: this.combo,
      comboMultiplier: this.mode === 'ARCADE' ? getComboMultiplier(this.combo) : 1,
      bossHealth: this.boss.active ? Math.max(0, this.boss.health) : 0,
      bossMaxHealth: this.boss.active ? this.boss.maxHealth : 0,
      bossPhase: this.boss.active ? this.boss.phase : 0,
      muted: this.settings.muted,
      toast: this.toast,
      readyCountdown: Math.max(0, Math.ceil(this.readyTimer)),
      waveBonus: this.lastWaveBonus,
      summary: this.summary,
      autoFire: this.settings.autoFire,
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

    // Space backdrop
    ctx.fillStyle = this.settings.highContrast ? '#000000' : '#060A14';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle wave-themed nebula
    if (!this.settings.highContrast && !this.settings.reducedMotion) {
      const nebula = ctx.createRadialGradient(
        LOGICAL_WIDTH / 2,
        240,
        40,
        LOGICAL_WIDTH / 2,
        260,
        420,
      );
      nebula.addColorStop(0, WAVE_NEBULA_COLORS[this.waveConfig.themeIndex]);
      nebula.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // Stars
    for (const s of this.stars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${this.settings.highContrast ? 0.55 : s.alpha})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // Playfield frame & invasion boundary
    ctx.strokeStyle = this.settings.highContrast ? '#FFFFFF' : 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      BOUNDS.left,
      BOUNDS.top,
      BOUNDS.right - BOUNDS.left,
      BOUNDS.bottom - BOUNDS.top,
    );

    // Subtle invasion threshold line
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = this.settings.highContrast ? '#FDE047' : 'rgba(248, 113, 113, 0.28)';
    ctx.beginPath();
    ctx.moveTo(BOUNDS.left + 2, PLAYER_Y - 12);
    ctx.lineTo(BOUNDS.right - 2, PLAYER_Y - 12);
    ctx.stroke();
    ctx.restore();

    // Top in-canvas status strip
    this.renderCanvasHeader(ctx);

    // Shields
    this.renderShields(ctx);

    // UFO
    if (this.ufo.active) {
      this.renderUfo(ctx);
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.alive) this.renderEnemy(ctx, e);
    }

    // Boss
    if (this.boss.active) {
      this.renderBoss(ctx);
    }

    // Power-Ups
    for (const pu of this.powerUps) {
      if (pu.active) this.renderPowerUp(ctx, pu);
    }

    // Projectiles
    for (const p of this.projectiles) {
      if (p.active) this.renderProjectile(ctx, p);
    }

    // Player spaceship
    if (this.state !== 'PLAYER_HIT' || this.player.lives > 0) {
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

    ctx.restore();
  }

  private renderCanvasHeader(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, BOUNDS.top - 2);

    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', 34, 24);
    ctx.fillText('HIGH SCORE', 190, 24);
    ctx.textAlign = 'center';
    ctx.fillText(`WAVE ${this.waveNumber} · ${this.mode}`, LOGICAL_WIDTH / 2, 24);
    ctx.textAlign = 'right';
    ctx.fillText('LIVES', BOUNDS.right - 4, 24);

    ctx.font = 'bold 22px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(this.score.toLocaleString(), 34, 50);
    ctx.fillStyle = '#E9C982';
    ctx.fillText(this.highScore.toLocaleString(), 190, 50);

    // Mini combo / mode info
    ctx.font = 'bold 15px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    if (this.mode === 'ARCADE' && this.combo >= 5) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(`COMBO ${this.combo} (×${getComboMultiplier(this.combo)})`, LOGICAL_WIDTH / 2, 48);
    } else if (this.scoreMultTimer > 0) {
      ctx.fillStyle = '#FBBF24';
      ctx.fillText(`2× SCORE (${Math.ceil(this.scoreMultTimer)}s)`, LOGICAL_WIDTH / 2, 48);
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(DIFFICULTY_CONFIGS[this.difficulty].label.toUpperCase(), LOGICAL_WIDTH / 2, 48);
    }

    // Mini ship life icons
    for (let i = 0; i < this.player.lives; i++) {
      const lx = BOUNDS.right - 18 - i * 24;
      const ly = 42;
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.moveTo(lx, ly - 7);
      ctx.lineTo(lx - 8, ly + 6);
      ctx.lineTo(lx + 8, ly + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  private renderShields(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shields) {
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const hp = s.tiles[r * s.cols + c];
          if (hp <= 0) continue;
          if (this.settings.highContrast) {
            ctx.fillStyle = hp >= 2 ? '#FFFFFF' : '#FDE047';
          } else {
            ctx.fillStyle = hp >= 2 ? '#22C55E' : '#84CC16';
          }
          ctx.fillRect(s.x + c * s.tileSize, s.y + r * s.tileSize, s.tileSize, s.tileSize);
        }
      }
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const blinking =
      p.invulnerableTimer > 0 &&
      (this.settings.reducedMotion
        ? true
        : Math.floor(p.invulnerableTimer * 14) % 2 === 0);

    ctx.save();
    ctx.translate(p.x, p.y);
    if (blinking) ctx.globalAlpha = 0.4;
    if (!this.settings.reducedMotion) ctx.rotate(p.tilt * 0.08);

    // Shield bubble
    if (p.shieldActive) {
      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Muzzle flash
    if (p.muzzleFlashTimer > 0) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, -p.height / 2 - 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ship body
    ctx.fillStyle = this.settings.highContrast ? '#00FF88' : '#22C55E';
    ctx.beginPath();
    ctx.moveTo(0, -p.height / 2);
    ctx.lineTo(10, -4);
    ctx.lineTo(p.width / 2, p.height / 2 - 4);
    ctx.lineTo(p.width / 2 - 6, p.height / 2);
    ctx.lineTo(-p.width / 2 + 6, p.height / 2);
    ctx.lineTo(-p.width / 2, p.height / 2 - 4);
    ctx.lineTo(-10, -4);
    ctx.closePath();
    ctx.fill();

    // Cockpit & thruster
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-4, -4, 8, 9);
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(-2, -p.height / 2 - 2, 4, 8);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-6, p.height / 2 - 1, 12, 4);

    if (this.settings.highContrast) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    const meta = ENEMY_STATS[e.type];
    const f = e.animationFrame;
    const x = e.x;
    const y = e.y;
    const hw = e.width / 2;
    const hh = e.height / 2;

    ctx.save();
    ctx.translate(x, y);

    const fill =
      e.flashTimer > 0
        ? '#FFFFFF'
        : this.settings.highContrast
          ? e.type === 'ARMOURED'
            ? '#FDE047'
            : e.type === 'KAMIKAZE'
              ? '#FF4D6D'
              : e.type === 'ELITE'
                ? '#E879F9'
                : e.type === 'SCOUT'
                  ? '#38BDF8'
                  : '#4ADE80'
          : meta.color;

    ctx.fillStyle = fill;

    // Distinct silhouettes for accessibility + 2-frame animation
    if (e.type === 'SCOUT') {
      // Squid-like diamond saucer
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, -2);
      ctx.lineTo(hw - 6, hh - 4);
      ctx.lineTo(-hw + 6, hh - 4);
      ctx.lineTo(-hw, -2);
      ctx.closePath();
      ctx.fill();
      // Animated tentacles
      ctx.fillRect(-hw + 4, hh - 4, 4, f === 0 ? 5 : 2);
      ctx.fillRect(-2, hh - 4, 4, f === 0 ? 3 : 6);
      ctx.fillRect(hw - 8, hh - 4, 4, f === 0 ? 5 : 2);
    } else if (e.type === 'ARMOURED') {
      // Heavy hexagonal tank with damage cracks
      ctx.fillRect(-hw + 3, -hh + 3, e.width - 6, e.height - 6);
      ctx.fillRect(-hw, -4, e.width, 10);
      ctx.fillRect(-hw + 6, hh - 3, 6, f === 0 ? 5 : 2);
      ctx.fillRect(hw - 12, hh - 3, 6, f === 0 ? 5 : 2);
      if (e.health < e.maxHealth && e.maxHealth > 1) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-6, -8);
        ctx.lineTo(3, 0);
        ctx.lineTo(-2, 8);
        ctx.stroke();
      }
    } else if (e.type === 'KAMIKAZE') {
      // Sharp downward chevron raider
      ctx.beginPath();
      ctx.moveTo(0, hh);
      ctx.lineTo(hw, -hh + 4);
      ctx.lineTo(hw - 8, -hh);
      ctx.lineTo(0, -2);
      ctx.lineTo(-hw + 8, -hh);
      ctx.lineTo(-hw, -hh + 4);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'ELITE') {
      // Crowned command cruiser
      ctx.fillRect(-hw + 2, -4, e.width - 4, hh + 2);
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -4);
      ctx.lineTo(-hw + 10, -hh);
      ctx.lineTo(-4, -6);
      ctx.lineTo(0, -hh - 2);
      ctx.lineTo(4, -6);
      ctx.lineTo(hw - 10, -hh);
      ctx.lineTo(hw - 4, -4);
      ctx.closePath();
      ctx.fill();
      // Small HP pips above elite
      for (let i = 0; i < e.maxHealth; i++) {
        ctx.fillStyle = i < e.health ? '#FDE047' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(-10 + i * 8, -hh - 8, 5, 3);
      }
      ctx.fillStyle = fill;
    } else {
      // Classic Basic Invader crab
      ctx.fillRect(-hw + 6, -hh + 4, e.width - 12, e.height - 10);
      ctx.fillRect(-hw + 2, -4, e.width - 4, 10);
      // Animated pincers/legs
      if (f === 0) {
        ctx.fillRect(-hw, -hh + 2, 4, 8);
        ctx.fillRect(hw - 4, -hh + 2, 4, 8);
        ctx.fillRect(-hw + 4, hh - 6, 5, 5);
        ctx.fillRect(hw - 9, hh - 6, 5, 5);
      } else {
        ctx.fillRect(-hw, -2, 4, 8);
        ctx.fillRect(hw - 4, -2, 4, 8);
        ctx.fillRect(-hw + 9, hh - 6, 5, 5);
        ctx.fillRect(hw - 14, hh - 6, 5, 5);
      }
    }

    // Eyes
    ctx.fillStyle = '#060A14';
    ctx.fillRect(-7, -3, 4, 4);
    ctx.fillRect(3, -3, 4, 4);
    ctx.restore();
  }

  private renderUfo(ctx: CanvasRenderingContext2D): void {
    const { x, y, width, height } = this.ufo;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.ellipse(0, 2, width / 2, height / 2 - 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDA4AF';
    ctx.beginPath();
    ctx.arc(0, -4, 12, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * 15, 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderBoss(ctx: CanvasRenderingContext2D): void {
    const b = this.boss;
    const hw = b.width / 2;
    const hh = b.height / 2;
    const phaseColor = b.phase === 3 ? '#EF4444' : b.phase === 2 ? '#F59E0B' : '#A855F7';

    ctx.save();
    ctx.translate(b.x, b.y);

    // Armored wings
    ctx.fillStyle = b.flashTimer > 0 ? '#FFFFFF' : '#334155';
    ctx.beginPath();
    ctx.moveTo(-hw, 10);
    ctx.lineTo(-hw + 22, -hh + 14);
    ctx.lineTo(hw - 22, -hh + 14);
    ctx.lineTo(hw, 10);
    ctx.lineTo(hw - 18, hh);
    ctx.lineTo(26, hh - 12);
    ctx.lineTo(0, hh + 6);
    ctx.lineTo(-26, hh - 12);
    ctx.lineTo(-hw + 18, hh);
    ctx.closePath();
    ctx.fill();

    // Glowing phase core
    ctx.fillStyle = b.flashTimer > 0 ? '#FEF08A' : phaseColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 38, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Side cannons
    ctx.fillStyle = phaseColor;
    ctx.fillRect(-hw + 28, hh - 18, 14, 18);
    ctx.fillRect(hw - 42, hh - 18, 14, 18);
    ctx.restore();

    // Boss HP bar
    const barW = 360;
    const barX = (LOGICAL_WIDTH - barW) / 2;
    const barY = BOUNDS.top + 14;
    const pct = Math.max(0, b.health / b.maxHealth);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, 14);
    ctx.fillStyle = phaseColor;
    ctx.fillRect(barX, barY, barW * pct, 10);
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.fillText(`MOTHERSHIP · PHASE ${b.phase} (${b.health}/${b.maxHealth})`, LOGICAL_WIDTH / 2, barY + 22);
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
        p.weaponType === 'PIERCING_LASER'
          ? '#F472B6'
          : p.weaponType === 'PLASMA_SHOT'
            ? '#FBBF24'
            : p.weaponType === 'TRIPLE_SHOT'
              ? '#A78BFA'
              : p.weaponType === 'RAPID_FIRE'
                ? '#38BDF8'
                : '#86EFAC';
      ctx.fillRect(p.x - p.width / 2, p.y - p.height / 2, p.width, p.height);
    } else {
      ctx.fillStyle =
        p.weaponType === 'AIMED'
          ? '#F97316'
          : p.weaponType === 'SPREAD'
            ? '#E879F9'
            : p.weaponType === 'FAST'
              ? '#FB7185'
              : '#F87171';
      ctx.fillRect(p.x - p.width / 2, p.y - p.height / 2, p.width, p.height);
    }
    ctx.restore();
  }
}
