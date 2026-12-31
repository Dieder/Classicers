import { AudioManager } from '../audio/AudioManager';
import { getChickenSkin, isSkinUnlocked } from '../data/chickens';
import { DIFFICULTY_CONFIGS } from '../data/difficulty';
import { getLevelConfig, LEVELS } from '../data/levels';
import type {
  BossKind,
  BossState,
  ChickenSkinId,
  ChickenState,
  CollectibleEntity,
  ControlInput,
  DifficultyId,
  EggEntity,
  EggKind,
  EngineSnapshot,
  FloatingCallout,
  GamePhase,
  GameSettings,
  GameStats,
  HumorEntity,
  LevelConfig,
  MiniMission,
  ObstacleEntity,
  ParticleState,
  ProjectileEntity,
  ToastItem,
} from '../types';
import { evaluateNewAchievements } from './AchievementSystem';
import {
  checkChickenCollectible,
  checkChickenNearMiss,
  checkChickenObstacleHit,
  checkEggBossHit,
  checkEggObstacleHit,
  checkProjectileChickenHit,
} from './CollisionSystem';
import { ObstacleSpawner } from './ObstacleSpawner';
import { stepChickenPhysics, WORLD_MIN_Y } from './PhysicsSystem';
import { ScoreSystem } from './ScoreSystem';
import { loadSaveData, saveSaveData } from './storage';

const FEATHER_POOL_SIZE = 120;

const FUNNY_CAPTIONS = [
  'GRAVITY WINS AGAIN!',
  'THAT WAS NOT FLIGHT!',
  'CONFIDENCE EXCEEDED SKILL!',
  'FLIGHT SCHOOL REJECT!',
  'THAT WASN’T A PILLOW!',
  'EGG-CELLENT LANDING!',
  'BAWK-WARD MOMENT!',
  'WHO PUT THAT BARN THERE?!',
];

const EGG_UPGRADE_LABELS: Record<EggKind, string> = {
  normal: 'Classic Egg',
  double: 'Double Egg',
  golden: 'Golden Egg',
  bouncy: 'Bouncy Egg',
  explosive: 'Explosive Egg',
  drill: 'Drill Egg',
};

export class GameEngine {
  public phase: GamePhase = 'menu';
  public level: LevelConfig = LEVELS[0];
  public settings: GameSettings;
  public stats: GameStats;
  public audio: AudioManager;

  public chicken: ChickenState;
  public obstacles: ObstacleEntity[] = [];
  public collectibles: CollectibleEntity[] = [];
  public eggs: EggEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public humorEntities: HumorEntity[] = [];
  public boss: BossState | null = null;
  public particles: ParticleState[] = [];
  public mission: MiniMission | null = null;

  public distance = 0;
  public cornCollected = 0;
  public eggsLaid = 0;
  public enemiesHit = 0;
  public nearMisses = 0;
  public elapsedTime = 0;
  public hitThisLevel = false;
  public cameraShake = 0;
  public cameraBumpY = 0;
  public hitStopTimer = 0;
  public screenFlash = 0;
  public lastHitReason = '';
  public gameOverCaption = FUNNY_CAPTIONS[0];
  public fps = 60;
  public cameraActive = false;
  public missionsCompleted = 0;
  public comboMilestoneText = '';
  private comboMilestoneTimer = 0;
  private callouts: FloatingCallout[] = [];

  private readonly spawner = new ObstacleSpawner();
  private readonly scorer = new ScoreSystem();
  private spawnTimer = 0.9;
  private groundFenceTimer = 2.4;
  private groundDragTimer = 0;
  private collectibleTimer = 1.6;
  private humorTimer = 7.5;
  private missionCooldown = 2.0;
  private missionIndex = 0;
  private snapshotAccum = 0;
  private nextEntityId = 10000;
  private toastId = 1;
  private calloutId = 1;
  private toastQueue: Array<ToastItem & { ttl: number }> = [];
  private listeners = new Set<(snap: EngineSnapshot) => void>();
  private physicsAccum = 0;
  private readonly fixedDt = 1 / 60;
  private lastLevelStars = 0;
  private lastBreakdown = this.scorer.getLevelBreakdown(false);
  private dustAccum = 0;
  private speedFeatherAccum = 0;
  private lastRecoveryAwardAt = -10;

  constructor(audio?: AudioManager) {
    const saved = loadSaveData();
    this.settings = saved.settings;
    this.stats = saved.stats;
    this.audio = audio ?? new AudioManager();
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setMusicVolume(this.settings.musicVolume);

    for (let i = 0; i < FEATHER_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        kind: 'feather',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        vRot: 0,
        size: 0.2,
        color: 0xffffff,
        life: 0,
        maxLife: 1,
      });
    }

    this.chicken = this.createInitialChicken();
  }

  private createInitialChicken(): ChickenState {
    const diff = DIFFICULTY_CONFIGS[this.settings.difficulty];
    const skin = getChickenSkin(this.settings.selectedSkin);
    const maxLives = diff.lives + (skin.perk.startingLivesBonus ?? 0);
    const maxEggAmmo = 6 + (skin.perk.extraEggAmmo ?? 0);
    this.scorer.setComboDurationBonus(skin.perk.comboTimerBonus ?? 0);

    return {
      x: -2.2,
      y: 4.3,
      vx: 0,
      vy: 0,
      tilt: 0,
      wobble: 0,
      wingAngle: 0,
      wingVelocity: 0,
      squashX: 1,
      squashY: 1,
      scaredLevel: 0.15,
      beakOpen: 0.1,
      happyTimer: 0,
      strainTimer: 0,
      hurtSpinTimer: 0,
      invincibleTimer: 0,
      turboActive: false,
      turboEnergy: 100,
      superSeedTimer: 0,
      goldenFeatherTimer: 0,
      panicModeTimer: 0,
      panicMeter: 0,
      eggAmmo: maxEggAmmo,
      maxEggAmmo,
      eggCooldown: 0,
      activeEggUpgrade: skin.perk.defaultEggKind ?? 'normal',
      eggUpgradeTimer: 0,
      lives: maxLives,
      maxLives,
      lowSkimTime: 0,
      wasDangerouslyLow: false,
    };
  }

  public subscribe(listener: (snap: EngineSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public emitSnapshot(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): EngineSnapshot {
    const skin = getChickenSkin(this.settings.selectedSkin);
    const scoreBonus = this.getTotalScoreMultiplier(skin.perk.scoreMult ?? 1);
    return {
      phase: this.phase,
      levelId: this.level.id,
      levelName: this.level.name,
      levelSubtitle: this.level.subtitle,
      difficulty: this.settings.difficulty,
      skin: this.settings.selectedSkin,
      score: Math.round(this.scorer.score),
      highScore: this.stats.highScore,
      distance: Math.floor(this.distance),
      targetDistance: this.level.targetDistance,
      cornCollected: this.cornCollected,
      eggsLaid: this.eggsLaid,
      enemiesHit: this.enemiesHit,
      nearMisses: this.nearMisses,
      combo: this.scorer.combo,
      comboMultiplier: Math.round(this.scorer.multiplier * scoreBonus * 10) / 10,
      comboTimerRatio: this.scorer.timerRatio,
      comboMilestoneText: this.comboMilestoneTimer > 0 ? this.comboMilestoneText : '',
      lives: this.chicken.lives,
      maxLives: this.chicken.maxLives,
      panicMeter: Math.round(this.chicken.panicMeter),
      panicModeActive: this.chicken.panicModeTimer > 0,
      panicModeRemaining: Math.max(0, this.chicken.panicModeTimer),
      isLowSkimming: this.chicken.y <= 1.65 && this.phase === 'playing',
      turboEnergy: Math.round(this.chicken.turboEnergy),
      turboActive: this.chicken.turboActive,
      eggAmmo: this.chicken.eggAmmo,
      maxEggAmmo: this.chicken.maxEggAmmo,
      activeEggUpgrade: this.chicken.activeEggUpgrade,
      eggUpgradeRemaining: Math.max(0, this.chicken.eggUpgradeTimer),
      goldenFeatherRemaining: Math.max(0, this.chicken.goldenFeatherTimer),
      superSeedRemaining: Math.max(0, this.chicken.superSeedTimer),
      mission: this.mission ? { ...this.mission } : null,
      callouts: this.callouts.map((c) => ({ ...c })),
      missionsCompleted: this.missionsCompleted,
      boss: this.boss
        ? {
            kind: this.boss.kind,
            name: this.boss.name,
            hp: Math.max(0, this.boss.hp),
            maxHp: this.boss.maxHp,
            phase: this.boss.phase,
            defeated: this.boss.defeated,
          }
        : null,
      levelStarsEarned: this.lastLevelStars,
      levelBreakdown: this.lastBreakdown,
      gameOverCaption: this.gameOverCaption,
      elapsedTime: this.elapsedTime,
      fps: Math.round(this.fps),
      velocityX: Number(this.chicken.vx.toFixed(2)),
      velocityY: Number(this.chicken.vy.toFixed(2)),
      chickenY: Number(this.chicken.y.toFixed(2)),
      obstacleCount: this.obstacles.length,
      toastQueue: this.toastQueue.map(({ id, title, subtitle, tone }) => ({ id, title, subtitle, tone })),
      lastHitReason: this.lastHitReason,
      cameraActive: this.cameraActive,
      hitThisLevel: this.hitThisLevel,
    };
  }

  private getTotalScoreMultiplier(skinScoreMult = 1): number {
    const diffMult = DIFFICULTY_CONFIGS[this.settings.difficulty].scoreMultiplier;
    const panicMult = this.chicken.panicModeTimer > 0 ? 2 : 1;
    return diffMult * skinScoreMult * panicMult;
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = {
      ...this.settings,
      ...partial,
      calibration: partial.calibration
        ? { ...this.settings.calibration, ...partial.calibration }
        : this.settings.calibration,
    };
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setMusicVolume(this.settings.musicVolume);
    this.persist();
    this.emitSnapshot();
  }

  public selectSkin(skinId: ChickenSkinId): void {
    const cfg = getChickenSkin(skinId);
    if (!isSkinUnlocked(cfg, this.stats)) return;
    this.updateSettings({ selectedSkin: skinId });
  }

  public startLevel(levelId: number, resetScore = false): void {
    this.audio.unlock();
    this.level = getLevelConfig(levelId);
    this.spawner.reset();
    this.obstacles = [];
    this.collectibles = [];
    this.eggs = [];
    this.projectiles = [];
    this.humorEntities = [];
    this.callouts = [];
    this.distance = 0;
    this.cornCollected = 0;
    this.eggsLaid = 0;
    this.enemiesHit = 0;
    this.nearMisses = 0;
    this.hitThisLevel = false;
    this.lastHitReason = '';
    this.cameraShake = 0;
    this.cameraBumpY = 0;
    this.hitStopTimer = 0;
    this.screenFlash = 0;
    this.comboMilestoneText = '';
    this.comboMilestoneTimer = 0;
    this.spawnTimer = 0.95;
    this.groundFenceTimer = 2.2;
    this.groundDragTimer = 0;
    this.collectibleTimer = 0.85;
    this.humorTimer = 5.5;
    this.mission = null;
    this.missionCooldown = 1.2;

    if (resetScore || this.phase === 'menu' || this.phase === 'gameover' || this.phase === 'victory') {
      this.scorer.reset();
      this.missionsCompleted = 0;
      this.stats.totalRuns += 1;
    } else {
      this.scorer.distancePoints = 0;
      this.scorer.cornPoints = 0;
      this.scorer.enemyPoints = 0;
      this.scorer.nearMissPoints = 0;
      this.scorer.bossPoints = 0;
    }

    this.chicken = this.createInitialChicken();
    this.boss = this.level.boss ? this.createBoss(this.level.boss) : null;

    if (this.level.isSpace) this.stats.reachedSpace = true;
    if (this.level.id > this.stats.bestLevel) this.stats.bestLevel = this.level.id;

    for (const p of this.particles) p.active = false;

    this.phase = 'playing';
    this.audio.startMusic(Boolean(this.boss), false);
    this.audio.playCluck();
    this.pushToast(`Level ${this.level.id}: ${this.level.name}`, this.level.subtitle, this.boss ? 'boss' : 'powerup');
    this.checkAndRecordAchievements();
    this.persist();
    this.emitSnapshot();
  }

  private createBoss(kind: BossKind): BossState {
    const diffMult = DIFFICULTY_CONFIGS[this.settings.difficulty].bossHpMultiplier;
    if (kind === 'angry_rooster') {
      const hp = Math.max(3, Math.round(3 * diffMult));
      return {
        kind,
        name: 'Angry Rooster',
        x: 7.4,
        y: 4.5,
        targetY: 4.5,
        hp,
        maxHp: hp,
        phase: 1,
        attackTimer: 2.2,
        telegraphTimer: 0,
        attackType: 'idle',
        weakPointOffsetY: 0.35,
        hitFlash: 0,
        defeated: false,
        defeatTimer: 0,
      };
    }
    const hp = Math.max(6, Math.round(9 * diffMult));
    return {
      kind,
      name: 'Mega Rooster MK-9',
      x: 7.8,
      y: 4.7,
      targetY: 4.7,
      hp,
      maxHp: hp,
      phase: 1,
      attackTimer: 1.9,
      telegraphTimer: 0,
      attackType: 'idle',
      weakPointOffsetY: 0.45,
      hitFlash: 0,
      defeated: false,
      defeatTimer: 0,
    };
  }

  private spawnNextMission(): void {
    const templates: Array<Omit<MiniMission, 'progress' | 'timeRemaining' | 'completed'>> = [
      { id: 'm_corn', kind: 'corn', title: 'Collect 5 corn', target: 5, duration: 15, rewardLabel: '+600 + Double Egg' },
      { id: 'm_near', kind: 'near_miss', title: 'Score 3 near misses', target: 3, duration: 16, rewardLabel: '+700 + Panic Boost' },
      { id: 'm_smash', kind: 'smash', title: 'Egg-smash 2 hazards', target: 2, duration: 16, rewardLabel: '+650 + Explosive Egg' },
      { id: 'm_low', kind: 'low_skim', title: 'Skim low altitude 5s', target: 5, duration: 16, rewardLabel: '+750 + Golden Shield' },
      { id: 'm_panic', kind: 'panic', title: 'Trigger Super Panic', target: 1, duration: 22, rewardLabel: '+1000 + Full Ammo' },
    ];
    const picked = templates[this.missionIndex % templates.length];
    this.missionIndex += 1;
    this.mission = {
      ...picked,
      progress: 0,
      timeRemaining: picked.duration,
      completed: false,
    };
  }

  private advanceMission(kind: MiniMission['kind'], amount = 1): void {
    if (!this.mission || this.mission.completed || this.mission.kind !== kind) return;
    this.mission.progress = Math.min(this.mission.target, this.mission.progress + amount);
    if (this.mission.progress >= this.mission.target) {
      this.mission.completed = true;
      this.missionsCompleted += 1;
      const skin = getChickenSkin(this.settings.selectedSkin);
      const scoreMult = this.getTotalScoreMultiplier(skin.perk.scoreMult ?? 1);
      if (kind === 'corn') {
        this.scorer.addMissionBonus(600, scoreMult);
        this.grantEggUpgrade('double', 14);
      } else if (kind === 'near_miss') {
        this.scorer.addMissionBonus(700, scoreMult);
        this.addPanicMeter(35);
      } else if (kind === 'smash') {
        this.scorer.addMissionBonus(650, scoreMult);
        this.grantEggUpgrade('explosive', 14);
      } else if (kind === 'low_skim') {
        this.scorer.addMissionBonus(750, scoreMult);
        this.chicken.goldenFeatherTimer = Math.max(this.chicken.goldenFeatherTimer, 5);
        this.chicken.invincibleTimer = Math.max(this.chicken.invincibleTimer, 5);
      } else {
        this.scorer.addMissionBonus(1000, scoreMult);
        this.chicken.eggAmmo = Math.min(this.chicken.maxEggAmmo + 4, this.chicken.eggAmmo + 5);
      }
      this.audio.playMissionComplete();
      this.pushCallout('MISSION CLEAR!', this.mission.rewardLabel, '#34d399');
      this.spawnConfettiBurst(16, this.chicken.x, this.chicken.y, 0x34d399);
      this.missionCooldown = 4.5;
    }
  }

  private grantEggUpgrade(kind: EggKind, duration = 14): void {
    this.chicken.activeEggUpgrade = kind;
    this.chicken.eggUpgradeTimer = duration;
    this.chicken.eggAmmo = Math.min(this.chicken.maxEggAmmo + 4, this.chicken.eggAmmo + 4);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.stopMusic();
      this.emitSnapshot();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.startMusic(Boolean(this.boss), this.chicken.panicModeTimer > 0);
      this.emitSnapshot();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.audio.stopMusic();
    this.obstacles = [];
    this.collectibles = [];
    this.eggs = [];
    this.projectiles = [];
    this.callouts = [];
    this.mission = null;
    this.boss = null;
    this.chicken = this.createInitialChicken();
    this.emitSnapshot();
  }

  public setCameraActive(active: boolean): void {
    this.cameraActive = active;
    this.emitSnapshot();
  }

  public setDifficulty(diff: DifficultyId): void {
    this.updateSettings({ difficulty: diff });
  }

  public pushToast(title: string, subtitle: string, tone: ToastItem['tone']): void {
    this.toastQueue.push({ id: this.toastId++, title, subtitle, tone, ttl: 2.8 });
    if (this.toastQueue.length > 3) this.toastQueue.shift();
  }

  public pushCallout(text: string, subtext: string | undefined, color: string): void {
    this.callouts.push({ id: this.calloutId++, text, subtext, color, ttl: 1.5 });
    if (this.callouts.length > 3) this.callouts.shift();
  }

  public tick(rawDt: number, input: ControlInput): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.fps = this.fps * 0.9 + (1 / dt) * 0.1;

    for (let i = this.toastQueue.length - 1; i >= 0; i--) {
      this.toastQueue[i].ttl -= dt;
      if (this.toastQueue[i].ttl <= 0) this.toastQueue.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].ttl -= dt;
      if (this.callouts[i].ttl <= 0) this.callouts.splice(i, 1);
    }
    if (this.comboMilestoneTimer > 0) this.comboMilestoneTimer = Math.max(0, this.comboMilestoneTimer - dt);

    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    if (this.cameraBumpY !== 0) this.cameraBumpY *= Math.exp(-12 * dt);
    if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - dt * 3.0);

    // Hit-stop micro freeze for crunchy impacts
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    if (this.phase === 'menu') {
      this.elapsedTime += dt;
      this.chicken.y = 4.2 + Math.sin(this.elapsedTime * 2.6) * 0.35;
      this.chicken.wingAngle = Math.sin(this.elapsedTime * 11) * 0.55;
      this.chicken.tilt = Math.cos(this.elapsedTime * 2.6) * 0.12;
      this.chicken.scaredLevel = 0.25 + 0.18 * Math.sin(this.elapsedTime * 3.8);
      this.chicken.beakOpen = Math.max(0, Math.sin(this.elapsedTime * 4.5) * 0.55);
      this.stepParticles(dt);
      return;
    }

    if (input.pausePulse && (this.phase === 'playing' || this.phase === 'paused')) {
      this.setPaused(this.phase === 'playing');
      return;
    }

    if (this.phase !== 'playing') {
      this.stepParticles(dt);
      return;
    }

    this.physicsAccum += dt;
    while (this.physicsAccum >= this.fixedDt) {
      this.stepSimulation(this.fixedDt, input);
      this.physicsAccum -= this.fixedDt;
      input = { ...input, flapPulse: false, eggPulse: false, pausePulse: false };
      if (this.phase !== 'playing') {
        this.physicsAccum = 0;
        break;
      }
    }

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.065) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }
  }

  private stepSimulation(dt: number, input: ControlInput): void {
    this.elapsedTime += dt;
    const diff = DIFFICULTY_CONFIGS[this.settings.difficulty];
    const skin = getChickenSkin(this.settings.selectedSkin);

    // Handle Turbo energy
    const wantsTurbo = input.turboActive && this.chicken.turboEnergy > 2;
    if (wantsTurbo && !this.chicken.turboActive) this.audio.playTurbo();
    this.chicken.turboActive = wantsTurbo;
    if (this.chicken.turboActive) {
      const drain = 26 * (skin.perk.turboDrainMult ?? 1);
      this.chicken.turboEnergy = Math.max(0, this.chicken.turboEnergy - drain * dt);
      if (Math.random() < 0.55) {
        this.spawnParticle('spark', this.chicken.x - 0.6, this.chicken.y, -3.2, (Math.random() - 0.5) * 1.8, 0xfbbf24, 0.16, 0.4);
      }
    } else {
      this.chicken.turboEnergy = Math.min(100, this.chicken.turboEnergy + 11 * dt);
    }

    // Super Panic Mode timer & feather explosion aura
    if (this.chicken.panicModeTimer > 0) {
      this.chicken.panicModeTimer = Math.max(0, this.chicken.panicModeTimer - dt);
      this.chicken.scaredLevel = 1;
      if (Math.random() < 0.72) {
        this.spawnFeatherBurst(2, this.chicken.x, this.chicken.y, Math.random() < 0.35 ? 0xfef08a : skin.bodyColor);
      }
      if (this.chicken.panicModeTimer === 0) {
        this.chicken.panicMeter = 0;
        this.audio.startMusic(Boolean(this.boss), false);
      }
    }

    // Step chicken physics
    stepChickenPhysics({
      chicken: this.chicken,
      dt,
      flapPulse: input.flapPulse,
      flapStrength: input.flapStrength,
      steer: input.steer,
      windStrength: this.level.windStrength,
      elapsedTime: this.elapsedTime,
      level: this.level,
      difficulty: diff,
      skin,
    });

    if (input.flapPulse) {
      this.audio.playFlap();
      this.cameraBumpY = 0.12 * Math.min(1.5, input.flapStrength);
      this.spawnFeatherBurst(4, this.chicken.x - 0.15, this.chicken.y - 0.1, skin.bodyColor);
    }

    // Prevent idling on the ground on land levels — doing nothing costs lives!
    if (!this.level.isSpace && this.chicken.y <= WORLD_MIN_Y + 0.14) {
      this.groundDragTimer += dt;
      if (this.groundDragTimer >= 0.35 && this.chicken.invincibleTimer <= 0) {
        this.groundDragTimer = 0;
        this.handleChickenHazardHit('ground', this.chicken.x, this.chicken.y);
        if (this.phase !== 'playing') return;
        this.chicken.vy = 5.4;
        this.pushCallout('KEEP FLYING!', 'Ground crash -1 life', '#f97316');
      }
    } else {
      this.groundDragTimer = Math.max(0, this.groundDragTimer - dt * 2.5);
    }

    // Low-altitude skimming & "LAST SECOND!" recovery rewards (only while airborne above the floor)
    const scoreMult = this.getTotalScoreMultiplier(skin.perk.scoreMult ?? 1);
    if (this.chicken.y > WORLD_MIN_Y + 0.14 && this.chicken.y <= 1.65) {
      this.chicken.lowSkimTime += dt;
      this.chicken.wasDangerouslyLow = true;
      this.addPanicMeter(9 * (skin.perk.panicGainMult ?? 1) * dt);
      this.scorer.extendComboTimer(dt * 0.65);
      this.advanceMission('low_skim', dt);
      // Kick up low-altitude dust trail!
      this.dustAccum += dt;
      if (this.dustAccum >= 0.05) {
        this.dustAccum = 0;
        this.spawnParticle('dust', this.chicken.x - 0.2, 0.22, -4.5, 0.8 + Math.random() * 1.1, 0xd6d3d1, 0.22, 0.45);
      }
    } else if (this.chicken.wasDangerouslyLow && this.chicken.y >= 3.2) {
      this.chicken.wasDangerouslyLow = false;
      if (this.elapsedTime - this.lastRecoveryAwardAt > 4.0) {
        this.lastRecoveryAwardAt = this.elapsedTime;
        const pts = this.scorer.addNearMiss(scoreMult, 120);
        this.addPanicMeter(12 * (skin.perk.panicGainMult ?? 1));
        this.pushCallout('LAST SECOND!', `+${pts}`, '#38bdf8');
        this.audio.playNearMiss();
      }
    }

    // Speed feather trails at high speed / turbo
    if (this.chicken.turboActive || this.chicken.panicModeTimer > 0 || Math.abs(this.chicken.vy) > 4.8) {
      this.speedFeatherAccum += dt;
      if (this.speedFeatherAccum >= 0.06) {
        this.speedFeatherAccum = 0;
        this.spawnFeatherBurst(1, this.chicken.x - 0.35, this.chicken.y, skin.bodyColor);
      }
    }

    // Egg laying weapon
    if (input.eggPulse && this.chicken.eggCooldown <= 0 && this.chicken.eggAmmo > 0) {
      this.layEgg();
    }

    // Mini-mission lifecycle
    if (this.mission && !this.mission.completed) {
      this.mission.timeRemaining -= dt;
      if (this.mission.timeRemaining <= 0) {
        this.mission = null;
        this.missionCooldown = 3.5;
      }
    } else {
      this.missionCooldown -= dt;
      if (this.missionCooldown <= 0) {
        this.spawnNextMission();
      }
    }

    // Scroll speed
    const turboBoost = this.chicken.turboActive ? 1.55 : 1;
    const panicSpeed = this.chicken.panicModeTimer > 0 ? 1.25 : 1;
    const scrollSpeed = this.level.baseSpeed * diff.speedMultiplier * turboBoost * panicSpeed;
    const distDelta = scrollSpeed * dt;
    this.distance += distDelta;
    this.stats.totalDistance += distDelta;

    this.scorer.tick(dt);
    this.scorer.addDistance(distDelta, scoreMult);

    // Spawn main obstacles (aerial + ground mix)
    this.spawnTimer -= dt * (this.chicken.turboActive ? 1.25 : 1);
    if (this.spawnTimer <= 0 && (!this.boss || !this.boss.defeated)) {
      this.obstacles.push(this.spawner.spawnObstacle(this.level, 15.0));
      this.spawnTimer = this.level.spawnInterval * diff.spawnRateMultiplier * (0.78 + Math.random() * 0.28);
    }

    // Balanced occasional ground fence rhythm (not spammy!)
    if (!this.level.isSpace && (!this.boss || !this.boss.defeated)) {
      this.groundFenceTimer -= dt * (this.chicken.turboActive ? 1.25 : 1);
      if (this.groundFenceTimer <= 0) {
        const recentSameSpot = this.obstacles.some((o) => !o.broken && o.x > 11.0);
        if (!recentSameSpot) {
          this.obstacles.push(this.spawner.spawnGroundFence(15.2));
        }
        const baseFenceGap = Math.max(2.6, 3.8 - this.level.id * 0.12);
        this.groundFenceTimer = baseFenceGap * diff.spawnRateMultiplier * (0.85 + Math.random() * 0.35);
      }
    }

    // Spawn collectibles
    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      this.collectibles.push(...this.spawner.spawnCollectibleArc(15.2));
      this.collectibleTimer = 1.85 + Math.random() * 1.25;
    }

    // Spawn humor comedy events
    this.humorTimer -= dt;
    if (this.humorTimer <= 0) {
      this.humorEntities.push(this.spawner.spawnHumorEvent());
      this.humorTimer = 8.5 + Math.random() * 6.5;
    }

    // Update obstacles with dramatic behaviors!
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.x -= scrollSpeed * dt;
      obs.x += obs.vx * dt;
      obs.y += obs.vy * dt;
      obs.phase += dt * 2.2;

      if (obs.splitHalf) {
        obs.vy -= 12 * dt;
        obs.phase += dt * 5;
        if (obs.y < -2 || obs.x < -12) this.obstacles.splice(i, 1);
        continue;
      }

      // Dramatic obstacle-specific movement
      if (obs.kind === 'crow') {
        // Crows swoop toward the chicken's altitude as they approach!
        if (obs.x < 9 && obs.x > -1 && obs.swoopTargetY === null) {
          obs.swoopTargetY = Math.max(1.5, Math.min(7.5, this.chicken.y));
        }
        if (obs.swoopTargetY !== null) {
          obs.y += (obs.swoopTargetY - obs.y) * Math.min(1, dt * 1.8);
        } else {
          obs.y = obs.baseY + Math.sin(obs.phase * 1.8) * 0.6;
        }
      } else if (obs.kind === 'flyingpig') {
        obs.y = obs.baseY + Math.sin(obs.phase * 1.8) * 0.68;
      } else if (obs.kind === 'balloon' || obs.kind === 'umbrella') {
        obs.y = obs.baseY + Math.sin(obs.phase * 1.1) * 0.85;
      } else if (obs.kind === 'tractor') {
        // Tractors bounce over invisible farm bumps!
        obs.y = obs.baseY + Math.abs(Math.sin(obs.phase * 3.1)) * 0.32;
      } else if (obs.kind === 'scarecrow') {
        if (obs.wobbleAmp > 0) obs.wobbleAmp = Math.max(0, obs.wobbleAmp - dt * 0.9);
        if (!obs.passed && obs.x < this.chicken.x) {
          obs.passed = true;
          obs.wobbleAmp = 0.55;
        }
      } else if (obs.kind === 'stormcloud') {
        obs.y = obs.baseY + Math.sin(obs.phase * 0.8) * 0.3;
        obs.zapTimer -= dt;
        if (obs.zapTimer < 0.7 && obs.zapTimer > 0.25) {
          obs.zapWarning = true;
          obs.zapActive = false;
        } else if (obs.zapTimer <= 0.25 && obs.zapTimer > 0) {
          if (!obs.zapActive) this.audio.playZap();
          obs.zapWarning = false;
          obs.zapActive = true;
          // Zap checks column under the cloud!
          if (Math.abs(this.chicken.x - obs.x) < 0.85 && this.chicken.y < obs.y) {
            this.handleChickenHazardHit('lightning', obs.x, this.chicken.y);
            if (this.phase !== 'playing') return;
          }
        } else if (obs.zapTimer <= 0) {
          obs.zapWarning = false;
          obs.zapActive = false;
          obs.zapTimer = 2.4;
        }
      }

      if (!obs.broken) {
        if (checkChickenObstacleHit(this.chicken.x, this.chicken.y, obs)) {
          this.handleChickenHazardHit(obs.kind, obs.x, obs.y);
          if (obs.destructible) {
            this.breakObstacle(obs, false);
          }
          if (this.phase !== 'playing') return;
        } else if (checkChickenNearMiss(this.chicken.x, this.chicken.y, obs)) {
          obs.nearMissed = true;
          if (obs.kind === 'scarecrow') obs.wobbleAmp = 0.65;
          this.nearMisses += 1;
          this.chicken.scaredLevel = 1;
          const pts = this.scorer.addNearMiss(scoreMult);
          this.addPanicMeter(20 * (skin.perk.panicGainMult ?? 1));
          this.advanceMission('near_miss', 1);
          this.audio.playNearMiss();
          this.pushCallout(obs.w < 1.1 ? 'TIGHT GAP!' : 'NEAR MISS!', `+${pts}`, '#fbbf24');
          this.spawnFeatherBurst(3, this.chicken.x, this.chicken.y, skin.bodyColor);
        }
      }

      if (obs.x < -12 || obs.broken) {
        this.obstacles.splice(i, 1);
      }
    }

    // Update collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const item = this.collectibles[i];
      item.x -= scrollSpeed * dt;
      item.phase += dt * 3.5;

      if (checkChickenCollectible(this.chicken.x, this.chicken.y, item)) {
        item.collected = true;
        this.applyCollectible(item, scoreMult);
        this.collectibles.splice(i, 1);
        continue;
      }
      if (item.x < -12) this.collectibles.splice(i, 1);
    }

    // Update eggs (supports double, golden, bouncy, explosive, drill!)
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      egg.vy -= 14 * dt;
      egg.x += egg.vx * dt;
      egg.y += egg.vy * dt;
      egg.rot += dt * (egg.kind === 'drill' ? 18 : 8);

      // Bouncy egg bounces off ground!
      if (egg.y < 0.35 && egg.bouncesLeft > 0) {
        egg.y = 0.35;
        egg.vy = Math.abs(egg.vy) * 0.78 + 3.2;
        egg.bouncesLeft -= 1;
        this.audio.playEggDrop();
        this.spawnParticle('dust', egg.x, 0.25, -2, 1.5, 0xfde047, 0.2, 0.35);
      }

      let removeEgg = false;
      for (const obs of this.obstacles) {
        if (!obs.broken && obs.destructible && !obs.splitHalf && !egg.hitIds.includes(obs.id) && checkEggObstacleHit(egg, obs)) {
          egg.hitIds.push(obs.id);
          const dmg = egg.kind === 'golden' ? 3 : egg.kind === 'explosive' ? 3 : 1;
          obs.hp -= dmg;

          if (obs.hp <= 0) {
            this.breakObstacle(obs, true);
            const res = this.scorer.addEnemyHit(scoreMult, egg.kind === 'golden' ? 2 : 1);
            if (res.milestone) this.triggerMilestone(res.milestone);
            this.enemiesHit += 1;
            this.stats.totalEggsHit += 1;
            this.advanceMission('smash', 1);
          }

          // Explosive splash damages nearby destructible obstacles!
          if (egg.kind === 'explosive') {
            for (const other of this.obstacles) {
              if (!other.broken && other.destructible && other.id !== obs.id && Math.hypot(other.x - egg.x, other.y - egg.y) < 3.4) {
                this.breakObstacle(other, true);
                this.scorer.addEnemyHit(scoreMult, 1);
                this.enemiesHit += 1;
                this.stats.totalEggsHit += 1;
                this.advanceMission('smash', 1);
              }
            }
            this.cameraShake = Math.max(this.cameraShake, 0.45);
          }

          this.spawnEggSplash(egg.x, egg.y, egg.kind);
          this.audio.playEggSplash();
          this.hitStopTimer = 0.035;
          this.cameraShake = Math.max(this.cameraShake, 0.22);

          if (egg.kind === 'drill' && egg.pierceLeft > 0) {
            egg.pierceLeft -= 1;
          } else {
            removeEgg = true;
            break;
          }
        }
      }

      // Egg hits farmer comedy event for hilarious angry fist shaking!
      if (!removeEgg) {
        for (const h of this.humorEntities) {
          if (h.kind === 'farmer' && Math.hypot(h.x - egg.x, h.y - egg.y) < 1.3) {
            h.angryTimer = 2.5;
            this.pushCallout('HEY!! WATCH IT!', 'Angry Farmer +200', '#fb923c');
            this.scorer.addMissionBonus(200, scoreMult);
            this.spawnEggSplash(egg.x, egg.y, egg.kind);
            removeEgg = true;
            break;
          }
        }
      }

      if (!removeEgg && this.boss && !this.boss.defeated && checkEggBossHit(egg, this.boss)) {
        const dmg = egg.kind === 'golden' || egg.kind === 'explosive' ? 2 : 1;
        this.damageBoss(dmg, scoreMult);
        this.spawnEggSplash(egg.x, egg.y, egg.kind);
        removeEgg = true;
      }

      if (removeEgg || egg.y < 0.1 || egg.x > 16) {
        this.eggs.splice(i, 1);
      }
    }

    // Update boss AI & projectiles
    if (this.boss) this.stepBoss(dt, scoreMult);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (checkProjectileChickenHit(this.chicken.x, this.chicken.y, p)) {
        this.handleChickenHazardHit(p.kind, p.x, p.y);
        this.projectiles.splice(i, 1);
        if (this.phase !== 'playing') return;
        continue;
      }
      if (p.x < -12 || p.y < -1 || p.y > 12) this.projectiles.splice(i, 1);
    }

    // Update humor props
    for (let i = this.humorEntities.length - 1; i >= 0; i--) {
      const h = this.humorEntities[i];
      h.x += h.vx * dt;
      h.phase += dt * 2.5;
      if (h.angryTimer && h.angryTimer > 0) h.angryTimer = Math.max(0, h.angryTimer - dt);
      if (h.x < -18) this.humorEntities.splice(i, 1);
    }

    this.stepParticles(dt);

    if (!this.boss && this.distance >= this.level.targetDistance) {
      this.completeLevel();
    }
    if (this.distance >= 50 && !this.stats.unlockedAchievements.includes('first_flight')) {
      this.checkAndRecordAchievements();
    }
  }

  private breakObstacle(obs: ObstacleEntity, byEgg: boolean): void {
    obs.broken = true;
    // Hay bales split into two tumbling halves when smashed by an egg!
    if (byEgg && obs.kind === 'haybale') {
      for (const dir of [-1, 1]) {
        this.obstacles.push({
          ...obs,
          id: this.nextEntityId++,
          w: obs.w * 0.55,
          h: obs.h * 0.65,
          vx: dir * 2.4,
          vy: 4.5 + Math.random() * 1.6,
          broken: false,
          isDangerous: false,
          destructible: false,
          splitHalf: true,
        });
      }
      this.spawnConfettiBurst(12, obs.x, obs.y, 0xeab308);
    } else {
      this.spawnConfettiBurst(10, obs.x, obs.y, 0xd97706);
    }
  }

  private triggerMilestone(label: string): void {
    this.comboMilestoneText = label;
    this.comboMilestoneTimer = 1.9;
    this.audio.playMilestone();
    this.pushCallout(label, `${this.scorer.multiplier}× Combo`, '#f472b6');
  }

  public layEgg(): void {
    if (this.chicken.eggAmmo <= 0 || this.chicken.eggCooldown > 0) return;
    this.chicken.eggAmmo -= 1;
    this.chicken.eggCooldown = 0.25;
    this.chicken.strainTimer = 0.35;
    this.chicken.squashX = 1.2;
    this.chicken.squashY = 0.82;
    this.cameraBumpY = -0.09;
    this.eggsLaid += 1;

    const kind: EggKind =
      this.chicken.panicModeTimer > 0
        ? 'explosive'
        : this.chicken.activeEggUpgrade !== 'normal'
          ? this.chicken.activeEggUpgrade
          : this.scorer.combo >= 6
            ? 'golden'
            : 'normal';

    const spawnOne = (vxBonus: number, vyBonus: number, eggKind: EggKind) => {
      this.eggs.push({
        id: this.nextEntityId++,
        kind: eggKind,
        x: this.chicken.x + 0.35,
        y: this.chicken.y - 0.15,
        vx: (this.boss ? 12.8 : 9.0) + vxBonus,
        vy: (this.boss ? 3.2 : 1.5) + vyBonus,
        radius: 0.35,
        rot: 0,
        active: true,
        bouncesLeft: eggKind === 'bouncy' ? 3 : 0,
        pierceLeft: eggKind === 'drill' ? 3 : 0,
        hitIds: [],
      });
    };

    if (kind === 'double') {
      spawnOne(0.4, 2.2, 'normal');
      spawnOne(1.2, -0.4, 'normal');
    } else {
      spawnOne(0, 0, kind);
    }

    this.audio.playEggDrop();
    this.spawnFeatherBurst(4, this.chicken.x, this.chicken.y - 0.2, 0xfff8eb);
  }

  private applyCollectible(item: CollectibleEntity, scoreMult: number): void {
    this.chicken.happyTimer = 0.55;
    this.chicken.squashX = 1.16;
    this.chicken.squashY = 1.16;
    switch (item.kind) {
      case 'corn': {
        this.cornCollected += 1;
        this.stats.totalCorn += 1;
        const res = this.scorer.addCorn(100, scoreMult);
        this.addPanicMeter(6);
        this.advanceMission('corn', 1);
        this.audio.playCollectCorn(this.scorer.combo);
        this.spawnConfettiBurst(6, item.x, item.y, 0xfacc15);
        if (res.milestone) this.triggerMilestone(res.milestone);
        break;
      }
      case 'rainbow_corn': {
        this.cornCollected += 1;
        this.stats.totalCorn += 1;
        const res = this.scorer.addCorn(350, scoreMult);
        this.addPanicMeter(18);
        this.advanceMission('corn', 1);
        this.audio.playPowerup();
        this.spawnConfettiBurst(16, item.x, item.y, 0xec4899);
        this.pushCallout('RAINBOW CORN!', `+${res.points}`, '#f472b6');
        if (res.milestone) this.triggerMilestone(res.milestone);
        break;
      }
      case 'egg_upgrade': {
        const up = item.eggUpgradeKind ?? 'explosive';
        this.grantEggUpgrade(up, 16);
        this.audio.playPowerup();
        this.spawnConfettiBurst(14, item.x, item.y, 0xf97316);
        this.pushToast(EGG_UPGRADE_LABELS[up], '16s active + 4 eggs!', 'powerup');
        break;
      }
      case 'golden_feather': {
        this.chicken.goldenFeatherTimer = 6;
        this.chicken.invincibleTimer = Math.max(this.chicken.invincibleTimer, 6);
        this.audio.playPowerup();
        this.spawnConfettiBurst(14, item.x, item.y, 0xfbbf24);
        this.pushToast('Golden Feather', 'Invincible for 6s!', 'powerup');
        break;
      }
      case 'super_seed': {
        this.chicken.superSeedTimer = 7;
        this.audio.playPowerup();
        this.spawnConfettiBurst(12, item.x, item.y, 0x4ade80);
        this.pushToast('Super Seed', 'Extra flap lift for 7s!', 'powerup');
        break;
      }
      case 'egg_basket': {
        this.chicken.eggAmmo = Math.min(this.chicken.maxEggAmmo + 4, this.chicken.eggAmmo + 4);
        this.audio.playPowerup();
        this.spawnConfettiBurst(10, item.x, item.y, 0xfb923c);
        this.pushToast('Egg Basket', '+4 Eggs loaded!', 'powerup');
        break;
      }
      case 'turbo_pepper': {
        this.chicken.turboEnergy = 100;
        this.audio.playTurbo();
        this.spawnConfettiBurst(10, item.x, item.y, 0xef4444);
        this.pushToast('Turbo Pepper', 'Turbo tank refilled!', 'powerup');
        break;
      }
    }
    this.checkAndRecordAchievements();
  }

  private addPanicMeter(amount: number): void {
    if (this.chicken.panicModeTimer > 0) return;
    this.chicken.panicMeter = Math.min(100, this.chicken.panicMeter + amount);
    if (this.chicken.panicMeter >= 100) {
      this.chicken.panicModeTimer = 5.0;
      this.chicken.invincibleTimer = Math.max(this.chicken.invincibleTimer, 5.2);
      this.stats.triggeredPanicMode = true;
      this.advanceMission('panic', 1);
      this.cameraShake = 0.55;
      this.screenFlash = 0.55;
      this.audio.playPanicScream();
      this.audio.startMusic(Boolean(this.boss), true);
      this.spawnFeatherBurst(24, this.chicken.x, this.chicken.y, 0xfef08a);
      this.pushCallout('SUPER PANIC MODE!', '2× POINTS · INVINCIBLE!', '#fb7185');
      this.checkAndRecordAchievements();
    }
  }

  private stepBoss(dt: number, scoreMult: number): void {
    const boss = this.boss;
    if (!boss) return;

    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 4);

    if (boss.defeated) {
      boss.defeatTimer += dt;
      boss.y -= dt * 3.8;
      if (Math.random() < 0.7) {
        this.spawnConfettiBurst(3, boss.x + (Math.random() - 0.5) * 2, boss.y + (Math.random() - 0.5) * 2, 0xfbbf24);
      }
      if (boss.defeatTimer >= 1.7) {
        this.scorer.addBossDefeat(scoreMult);
        if (!this.stats.defeatedBosses.includes(boss.kind)) {
          this.stats.defeatedBosses.push(boss.kind);
        }
        this.completeLevel();
      }
      return;
    }

    const phaseSpeed = boss.phase === 3 ? 2.8 : boss.phase === 2 ? 2.1 : 1.5;
    boss.targetY = 4.5 + Math.sin(this.elapsedTime * phaseSpeed) * 2.4;
    boss.y += (boss.targetY - boss.y) * Math.min(1, dt * 4.5);

    if (this.chicken.eggAmmo === 0 && Math.random() < dt * 0.6) {
      this.collectibles.push({
        id: this.nextEntityId++,
        kind: 'egg_basket',
        x: 10.5,
        y: 3.5 + Math.random() * 2.5,
        radius: 0.6,
        phase: 0,
        collected: false,
      });
    }

    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0) {
      this.audio.playBossAttack();
      if (boss.kind === 'angry_rooster') {
        const count = boss.phase >= 2 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          this.projectiles.push({
            id: this.nextEntityId++,
            kind: 'feather_dart',
            x: boss.x - 1.2,
            y: boss.y + (i - (count - 1) * 0.5) * 0.9,
            vx: -9.5 - boss.phase * 1.1,
            vy: (this.chicken.y - boss.y) * 0.25,
            radius: 0.36,
            active: true,
          });
        }
        boss.attackTimer = boss.phase === 3 ? 1.5 : 2.1;
      } else {
        if (boss.phase === 1) {
          this.projectiles.push({
            id: this.nextEntityId++,
            kind: 'gear',
            x: boss.x - 1.5,
            y: boss.y,
            vx: -10.5,
            vy: (this.chicken.y - boss.y) * 0.22,
            radius: 0.48,
            active: true,
          });
          boss.attackTimer = 1.9;
        } else if (boss.phase === 2) {
          this.projectiles.push({
            id: this.nextEntityId++,
            kind: 'laser',
            x: boss.x - 1.8,
            y: boss.y - 0.1,
            vx: -13.5,
            vy: 0,
            radius: 0.42,
            active: true,
          });
          boss.attackTimer = 1.45;
        } else {
          for (const dy of [-1.2, 0, 1.2]) {
            this.projectiles.push({
              id: this.nextEntityId++,
              kind: 'laser',
              x: boss.x - 1.6,
              y: boss.y + dy * 0.65,
              vx: -12.5,
              vy: dy * 0.7,
              radius: 0.4,
              active: true,
            });
          }
          boss.attackTimer = 1.65;
        }
      }
    }
  }

  public damageBoss(amount: number, scoreMult = 1): void {
    const boss = this.boss;
    if (!boss || boss.defeated) return;
    boss.hp = Math.max(0, boss.hp - amount);
    boss.hitFlash = 1;
    this.enemiesHit += 1;
    this.stats.totalEggsHit += 1;
    const res = this.scorer.addEnemyHit(scoreMult, 2);
    if (res.milestone) this.triggerMilestone(res.milestone);
    this.audio.playBossHit();
    this.hitStopTimer = 0.045;
    this.cameraShake = Math.max(this.cameraShake, 0.4);

    const ratio = boss.hp / boss.maxHp;
    if (ratio <= 0.34) boss.phase = 3;
    else if (ratio <= 0.67) boss.phase = 2;

    if (boss.hp <= 0) {
      boss.defeated = true;
      boss.defeatTimer = 0;
      this.audio.playVictoryFanfare();
      this.pushToast(`${boss.name} Defeated!`, 'Feathers everywhere!', 'boss');
      this.spawnConfettiBurst(32, boss.x, boss.y, 0xfbbf24);
    }
  }

  private handleChickenHazardHit(reason: string, hx: number, hy: number): void {
    if (this.phase !== 'playing') return;
    if (this.chicken.invincibleTimer > 0) {
      this.spawnConfettiBurst(8, hx, hy, 0xfef08a);
      return;
    }

    this.hitThisLevel = true;
    this.lastHitReason = reason;
    this.chicken.lives = Math.max(0, this.chicken.lives - 1);
    this.chicken.invincibleTimer = 1.25;
    this.chicken.hurtSpinTimer = 0.7;
    this.chicken.vy = Math.max(this.chicken.vy, reason === 'ground' ? 5.4 : 3.2);
    this.chicken.scaredLevel = 1;
    this.chicken.beakOpen = 1;
    this.scorer.resetCombo();
    this.hitStopTimer = 0.06;
    this.cameraShake = 0.7;
    this.screenFlash = 0.65;
    this.audio.playImpact();
    this.audio.playPanicScream();
    this.spawnFeatherBurst(26, this.chicken.x, this.chicken.y, getChickenSkin(this.settings.selectedSkin).bodyColor);

    if (this.chicken.lives <= 0) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.audio.stopMusic();
    this.hitStopTimer = 0;
    this.physicsAccum = 0;
    this.gameOverCaption = FUNNY_CAPTIONS[Math.floor(Math.random() * FUNNY_CAPTIONS.length)];
    if (this.scorer.score > this.stats.highScore) {
      this.stats.highScore = Math.round(this.scorer.score);
    }
    const prevBest = this.stats.levelBestScores[this.level.id] ?? 0;
    if (this.scorer.score > prevBest) {
      this.stats.levelBestScores[this.level.id] = Math.round(this.scorer.score);
    }
    this.checkAndRecordAchievements();
    this.persist();

    this.phase = 'gameover';
    this.snapshotAccum = 0;
    this.emitSnapshot();
  }

  public completeLevel(): void {
    this.audio.playVictoryFanfare();

    const wasNoHit = !this.hitThisLevel;
    if (wasNoHit) this.stats.noHitLevelCleared = true;

    const breakdown = this.scorer.getLevelBreakdown(wasNoHit);
    this.lastBreakdown = breakdown;
    if (wasNoHit) this.scorer.score += breakdown.noHitBonus;

    const [, s2, s3] = this.level.starThresholds;
    const stars = breakdown.total >= s3 ? 3 : breakdown.total >= s2 ? 2 : 1;
    this.lastLevelStars = stars;
    this.stats.levelStars[this.level.id] = Math.max(this.stats.levelStars[this.level.id] ?? 0, stars);

    if (this.scorer.score > this.stats.highScore) this.stats.highScore = Math.round(this.scorer.score);
    this.stats.levelBestScores[this.level.id] = Math.max(
      this.stats.levelBestScores[this.level.id] ?? 0,
      Math.round(breakdown.total),
    );

    if (this.level.id < LEVELS.length) {
      // Seamless continuous play — NO Next Level popup!
      const nextLevel = getLevelConfig(this.level.id + 1);
      const clearedId = this.level.id;
      this.stats.bestLevel = Math.max(this.stats.bestLevel, nextLevel.id);

      this.level = nextLevel;
      this.distance = 0;
      this.hitThisLevel = false;
      this.scorer.distancePoints = 0;
      this.scorer.cornPoints = 0;
      this.scorer.enemyPoints = 0;
      this.scorer.nearMissPoints = 0;
      this.scorer.bossPoints = 0;

      // Clear old boss & projectiles; spawn next boss if entering a boss level
      this.projectiles = [];
      this.boss = nextLevel.boss ? this.createBoss(nextLevel.boss) : null;
      this.spawnTimer = 0.85;
      this.groundFenceTimer = 0.8;

      if (nextLevel.isSpace) this.stats.reachedSpace = true;

      // Small continuous-run reward for clearing a level
      this.chicken.eggAmmo = Math.min(this.chicken.maxEggAmmo + 4, this.chicken.eggAmmo + 2);
      if (this.chicken.lives < this.chicken.maxLives) this.chicken.lives += 1;

      this.phase = 'playing';
      this.audio.startMusic(Boolean(this.boss), this.chicken.panicModeTimer > 0);
      this.spawnConfettiBurst(24, this.chicken.x, this.chicken.y, 0xfacc15);
      this.pushCallout(
        `LEVEL ${nextLevel.id}!`,
        wasNoHit ? `${nextLevel.name} · No-Hit +${breakdown.noHitBonus}` : nextLevel.name,
        '#34d399',
      );
      this.pushToast(
        `Level ${clearedId} Cleared → Level ${nextLevel.id}`,
        nextLevel.boss ? `BOSS: ${nextLevel.subtitle}` : `${nextLevel.subtitle} · +2 eggs`,
        nextLevel.boss ? 'boss' : 'powerup',
      );
    } else {
      this.audio.stopMusic();
      this.stats.completedGame = true;
      this.phase = 'victory';
    }

    this.checkAndRecordAchievements();
    this.persist();
    this.emitSnapshot();
  }

  private checkAndRecordAchievements(): void {
    const newOnes = evaluateNewAchievements(this.stats.unlockedAchievements, {
      totalDistance: this.stats.totalDistance,
      totalCorn: this.stats.totalCorn,
      totalEggsHit: this.stats.totalEggsHit,
      completedLevelWithoutHit: this.stats.noHitLevelCleared,
      triggeredPanicMode: this.stats.triggeredPanicMode,
      defeatedBosses: this.stats.defeatedBosses,
      reachedSpace: this.stats.reachedSpace,
      completedGame: this.stats.completedGame,
    });
    for (const ach of newOnes) {
      this.stats.unlockedAchievements.push(ach.id);
      this.pushToast(`Achievement: ${ach.title}`, ach.description, 'achievement');
    }
  }

  private spawnParticle(
    kind: ParticleState['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: number,
    size: number,
    maxLife: number,
  ): void {
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.z = (Math.random() - 0.5) * 0.9;
        p.vx = vx;
        p.vy = vy;
        p.vz = (Math.random() - 0.5) * 1.4;
        p.rotX = Math.random() * Math.PI * 2;
        p.rotY = Math.random() * Math.PI * 2;
        p.rotZ = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 8;
        p.size = size;
        p.color = color;
        p.life = maxLife;
        p.maxLife = maxLife;
        return;
      }
    }
  }

  private spawnFeatherBurst(count: number, x: number, y: number, color: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        'feather',
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.5) * 0.4,
        -2.6 + (Math.random() - 0.5) * 4.4,
        1.4 + Math.random() * 3.8,
        color,
        0.2 + Math.random() * 0.16,
        1.3 + Math.random() * 0.9,
      );
    }
  }

  private spawnEggSplash(x: number, y: number, kind: EggKind): void {
    const color =
      kind === 'explosive' ? 0xf97316 : kind === 'golden' ? 0xfacc15 : kind === 'drill' ? 0x38bdf8 : kind === 'bouncy' ? 0x4ade80 : 0xfde047;
    for (let i = 0; i < 14; i++) {
      this.spawnParticle(
        'yolk',
        x,
        y,
        (Math.random() - 0.5) * 7.5,
        1.2 + Math.random() * 5.2,
        i % 3 === 0 ? 0xffffff : color,
        0.16 + Math.random() * 0.14,
        0.65 + Math.random() * 0.35,
      );
    }
  }

  private spawnConfettiBurst(count: number, x: number, y: number, color: number): void {
    const palette = [color, 0xffffff, 0xfacc15, 0xf472b6, 0x38bdf8];
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        'confetti',
        x,
        y,
        (Math.random() - 0.5) * 6.5,
        1.5 + Math.random() * 4.8,
        palette[i % palette.length],
        0.16 + Math.random() * 0.11,
        0.85 + Math.random() * 0.5,
      );
    }
  }

  private stepParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'feather') {
        p.vy -= 2.1 * dt;
        p.vx += Math.sin(this.elapsedTime * 5 + p.rotZ) * 1.5 * dt;
      } else if (p.kind === 'dust') {
        p.vy += 1.4 * dt;
      } else if (p.kind === 'yolk' || p.kind === 'confetti') {
        p.vy -= 9.5 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rotX += p.vRot * dt;
      p.rotZ += p.vRot * 0.7 * dt;
    }
  }

  public persist(): void {
    saveSaveData({ settings: this.settings, stats: this.stats });
  }

  public dispose(): void {
    this.audio.dispose();
    this.listeners.clear();
  }
}
