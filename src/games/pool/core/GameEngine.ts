import { chooseAiCueBallPlacement, chooseAiShot, type AiDifficulty } from '../ai/PoolAI';
import { PoolAudioManager } from '../audio/AudioManager';
import {
  FIXED_DT,
  MAX_SIMULATION_SECONDS,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../physics/constants';
import {
  applyCueStrike,
  clampCueBallPosition,
  clampSpin,
  cloneBalls,
  createStandardRack,
  predictTrajectory,
  snapshotBalls,
  stepPhysics,
} from '../physics/PhysicsWorld';
import type {
  BallContactEvent,
  BallPhysicsState,
  PocketEvent,
  RailContactEvent,
  ReplayFrame,
  ShotInput,
  ShotResult,
  TrajectoryPrediction,
  Vector2,
} from '../physics/types';
import {
  createInitialRuleState,
  evaluateEightBallShot,
  getLegalTargetBallIds,
  isShootingForEight,
  spotEightBall,
  type EightBallRuleState,
} from '../rules/EightBallRules';
import type {
  OnlineShotRecord,
  PoolGameMode,
  PoolGamePhase,
  PoolRoomState,
  PoolSettings,
  SerializedPoolBall,
} from './types';

export interface UndoSnapshot {
  balls: BallPhysicsState[];
  ruleState: EightBallRuleState;
  aimAngle: number;
  power: number;
  spinX: number;
  spinY: number;
}

export interface PoolHudSnapshot {
  phase: PoolGamePhase;
  mode: PoolGameMode;
  ruleState: EightBallRuleState;
  playerNames: Record<string, string>;
  localPlayerId: string;
  isMyTurn: boolean;
  aimAngle: number;
  power: number;
  spinX: number;
  spinY: number;
  canUndo: boolean;
  hasReplay: boolean;
  isReplaying: boolean;
  replaySpeed: number;
  shotClockRemaining: number | null;
  matchDurationSeconds: number;
  calledPocket: number;
  mustCallEight: boolean;
  shootingForEight: boolean;
  pocketedBalls: number[];
  lastResult: ShotResult | null;
  zoom: number;
  aiThinking: boolean;
  onlineShotNumber: number;
  bannerText: string | null;
}

export function serializeBalls(balls: BallPhysicsState[]): string {
  const arr: SerializedPoolBall[] = balls.map((b) => ({
    i: b.id,
    x: Math.round(b.position.x * 10) / 10,
    y: Math.round(b.position.y * 10) / 10,
    p: b.isPocketed ? 1 : 0,
    k: b.pocketId,
    w: Math.round(b.orientation.w * 1000) / 1000,
    a: Math.round(b.orientation.x * 1000) / 1000,
    b: Math.round(b.orientation.y * 1000) / 1000,
    c: Math.round(b.orientation.z * 1000) / 1000,
  }));
  return JSON.stringify(arr);
}

export function deserializeBalls(json: string, fallbackSeed = 42): BallPhysicsState[] {
  try {
    const parsed = JSON.parse(json) as SerializedPoolBall[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createStandardRack(fallbackSeed);
    }
    const base = createStandardRack(fallbackSeed);
    const map = new Map(base.map((b) => [b.id, b]));
    for (const row of parsed) {
      const ball = map.get(row.i);
      if (!ball) continue;
      ball.position.x = row.x;
      ball.position.y = row.y;
      ball.position.z = row.p ? -50 : 0;
      ball.velocity.x = 0;
      ball.velocity.y = 0;
      ball.velocity.z = 0;
      ball.angularVelocity.x = 0;
      ball.angularVelocity.y = 0;
      ball.angularVelocity.z = 0;
      ball.isPocketed = row.p === 1;
      ball.pocketId = row.k;
      ball.pocketAnim = row.p ? 1 : 0;
      ball.isMoving = false;
      ball.motionState = 'stationary';
      const len = Math.hypot(row.w, row.a, row.b, row.c) || 1;
      ball.orientation = { w: row.w / len, x: row.a / len, y: row.b / len, z: row.c / len };
    }
    return base;
  } catch {
    return createStandardRack(fallbackSeed);
  }
}

export function buildInitialPoolRoomState(seed = Date.now() & 0xffffff, ruleProfile: 'wpa' | 'bar' = 'wpa'): PoolRoomState {
  const balls = createStandardRack(seed);
  return {
    rackSeed: seed,
    ballsJson: serializeBalls(balls),
    openTable: true,
    hostGroup: '',
    guestGroup: '',
    isBreak: true,
    ballInHand: 'kitchen',
    calledPocket: -1,
    shotNumber: 0,
    lastShot: null,
    lastSummary: 'Break shot — place the cue ball behind the head string and break the rack.',
    ruleProfile,
    hostPots: 0,
    guestPots: 0,
  };
}

export interface PoolEngineCallbacks {
  onHudUpdate: (hud: PoolHudSnapshot) => void;
  onOnlineShotFinished?: (nextState: PoolRoomState, nextTurnUid: string, winnerId: string, winReason: string) => void;
  onMatchOver?: (winnerId: string, reason: string, ruleState: EightBallRuleState, durationSec: number) => void;
}

export class PoolGameEngine {
  public audio: PoolAudioManager;
  private settings: PoolSettings;
  private callbacks: PoolEngineCallbacks;

  public phase: PoolGamePhase = 'MainMenu';
  public mode: PoolGameMode = 'ai';
  public balls: BallPhysicsState[] = createStandardRack(101);
  public ruleState: EightBallRuleState = createInitialRuleState(['p1', 'ai'], 'wpa');
  public playerNames: Record<string, string> = { p1: 'You', ai: 'House AI' };
  public localPlayerId = 'p1';
  public rackSeed = 101;

  // Controls
  public aimAngle = 0;
  public power = 0.62;
  public spinX = 0;
  public spinY = 0;
  public zoom = 1;
  public hoveredPocket = -1;
  public draggingCueBall = false;
  public cuePullbackVisual = 0;

  // Cue strike animation state
  private strikePhase: 'idle' | 'forward' | 'follow' | 'fade' = 'idle';
  private strikeTimer = 0;
  private strikeStartPullback = 0;
  private pendingShot: ShotInput | null = null;
  public cueStrikeOffset = 0;
  public cueAlpha = 1;

  // Shot physics accumulation
  private physicsAccumulator = 0;
  private shotElapsed = 0;
  private activeShotInput: ShotInput | null = null;
  private shotBallContacts: BallContactEvent[] = [];
  private shotRailContacts: RailContactEvent[] = [];
  private shotPocketEvents: PocketEvent[] = [];
  private shotObjectRails = new Set<number>();
  private shotPocketedIds: number[] = [];
  private shotFirstContact: number | null = null;
  private shotFirstContactTime = Infinity;
  private shotCuePocketed = false;
  private shotRailOrPocketAfterHit = false;
  private shotLastResult: ShotResult | null = null;

  // Replay recording & playback
  private replayFrames: ReplayFrame[] = [];
  private replayStepCounter = 0;
  private pendingReplaySounds: { type: 'cue' | 'ball' | 'rail' | 'pocket'; intensity: number }[] = [];
  public isReplaying = false;
  public replaySpeed = 1.0;
  private replayCursor = 0;
  private replayBalls: BallPhysicsState[] | null = null;

  // Practice undo stack
  private undoStack: UndoSnapshot[] = [];

  // Timing & AI
  private matchStartMs = 0;
  private matchDurationSeconds = 0;
  private shotClockRemaining: number | null = null;
  private turnTransitionTimer = 0;
  private aiTimer: number | null = null;
  public aiThinking = false;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  public pulseTime = 0;
  private onlineShotNumber = 0;
  private lastOnlineShotProcessed = 0;
  private onlineSuppressPublish = false;

  // Cached trajectory
  private cachedTrajectory: TrajectoryPrediction | null = null;
  private trajectoryDirty = true;

  constructor(settings: PoolSettings, callbacks: PoolEngineCallbacks) {
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.audio = new PoolAudioManager({
      masterVolume: settings.masterVolume,
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
      muted: settings.muted,
    });
  }

  public updateSettings(next: PoolSettings): void {
    this.settings = { ...next };
    this.audio.updateSettings({
      masterVolume: next.masterVolume,
      sfxVolume: next.sfxVolume,
      musicVolume: next.musicVolume,
      muted: next.muted,
    });
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public startLocalMatch(
    mode: 'practice' | 'ai' | 'local',
    playerNames: [string, string],
    seed = (Date.now() ^ Math.floor(Math.random() * 1e6)) & 0xffffff,
  ): void {
    this.cancelAiTimer();
    this.audio.unlock();
    this.mode = mode;
    this.rackSeed = seed;
    const p1Id = 'p1';
    const p2Id = mode === 'ai' ? 'ai' : mode === 'local' ? 'p2' : 'practice-partner';
    this.localPlayerId = p1Id;
    this.playerNames = { [p1Id]: playerNames[0], [p2Id]: playerNames[1] };

    this.balls = createStandardRack(seed);
    this.ruleState = createInitialRuleState([p1Id, p2Id], this.settings.ruleProfile);
    this.undoStack = [];
    this.replayFrames = [];
    this.isReplaying = false;
    this.replayBalls = null;
    this.shotLastResult = null;
    this.matchStartMs = Date.now();
    this.matchDurationSeconds = 0;
    this.onlineShotNumber = 0;
    this.lastOnlineShotProcessed = 0;
    this.spinX = 0;
    this.spinY = 0;
    this.power = mode === 'practice' ? 0.55 : 0.72;
    this.aimAtFirstTarget();
    this.resetShotClock();
    this.strikePhase = 'idle';
    this.cueAlpha = 1;
    this.cueStrikeOffset = 0;
    this.cuePullbackVisual = 0;
    this.phase = 'Breaking';
    this.showBanner('Break Shot — Drag cue ball behind the line or shoot!', 2.8);
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public syncOnlineRoom(params: {
    hostId: string;
    hostName: string;
    guestId: string;
    guestName: string;
    myUid: string;
    turnUid: string;
    roomStatus: string;
    winnerId: string;
    winReason: string;
    state: PoolRoomState;
  }): void {
    this.mode = 'online';
    this.localPlayerId = params.myUid;
    this.playerNames = {
      [params.hostId]: params.hostName || 'Host',
      [params.guestId || 'guest']: params.guestName || 'Opponent',
    };
    this.rackSeed = params.state.rackSeed;
    this.onlineShotNumber = params.state.shotNumber;

    // If a new opponent shot arrived that we haven't animated/simulated yet, play it deterministically!
    const lastShot = params.state.lastShot;
    if (
      lastShot &&
      lastShot.shotNumber > this.lastOnlineShotProcessed &&
      lastShot.playerId !== params.myUid &&
      (this.phase === 'Aiming' || this.phase === 'Breaking' || this.phase === 'BallInHand' || this.phase === 'Initializing' || this.phase === 'MainMenu')
    ) {
      this.lastOnlineShotProcessed = lastShot.shotNumber;
      this.onlineSuppressPublish = true;
      // Place cue ball accurately from opponent shot payload
      const cue = this.balls.find((b) => b.id === 0);
      if (cue && Number.isFinite(lastShot.cueX) && Number.isFinite(lastShot.cueY)) {
        cue.position.x = lastShot.cueX;
        cue.position.y = lastShot.cueY;
        cue.isPocketed = false;
      }
      this.aimAngle = lastShot.angle;
      this.power = lastShot.power;
      this.spinX = lastShot.spinX;
      this.spinY = lastShot.spinY;
      this.ruleState.calledPocket = lastShot.calledPocket;
      this.beginShotAnimation({
        playerId: lastShot.playerId,
        angle: lastShot.angle,
        power: lastShot.power,
        spinX: lastShot.spinX,
        spinY: lastShot.spinY,
        calledPocket: lastShot.calledPocket,
        cueBallPosition: { x: lastShot.cueX, y: lastShot.cueY },
      });
      return;
    }

    // Ignore mid-animation overwrites from snapshot echo
    if (this.phase === 'Shooting' || this.phase === 'BallsMoving' || this.phase === 'EvaluatingShot') {
      return;
    }

    // Reconstruct authoritative state snapshot cleanly (supports initial join & reconnects!)
    this.balls = deserializeBalls(params.state.ballsJson, params.state.rackSeed);
    this.ruleState = {
      profile: params.state.ruleProfile || 'wpa',
      playerIds: [params.hostId, params.guestId || 'guest'],
      currentPlayerId: params.turnUid || params.hostId,
      openTable: params.state.openTable,
      groups: {
        [params.hostId]: params.state.hostGroup || null,
        [params.guestId || 'guest']: params.state.guestGroup || null,
      },
      isBreak: params.state.isBreak,
      ballInHand: params.state.ballInHand,
      mustCallEightPocket: false,
      calledPocket: params.state.calledPocket,
      turnNumber: params.state.shotNumber + 1,
      winnerId: params.winnerId || null,
      winReason: params.winReason || null,
      stats: {
        [params.hostId]: { shots: 0, pots: params.state.hostPots ?? 0, fouls: 0, successfulShots: 0 },
        [params.guestId || 'guest']: { shots: 0, pots: params.state.guestPots ?? 0, fouls: 0, successfulShots: 0 },
      },
      lastFoulReasons: [],
      lastSummary: params.state.lastSummary || '',
      needsReRack: false,
    };
    this.ruleState.mustCallEightPocket = isShootingForEight(this.ruleState, this.balls, this.ruleState.currentPlayerId);
    this.lastOnlineShotProcessed = params.state.shotNumber;
    this.matchStartMs = this.matchStartMs || Date.now();
    this.strikePhase = 'idle';
    this.cueAlpha = 1;
    this.cueStrikeOffset = 0;

    if (params.roomStatus === 'finished' || params.winnerId) {
      this.phase = 'GameOver';
    } else if (params.state.isBreak) {
      this.phase = 'Breaking';
    } else if (params.state.ballInHand !== 'none') {
      this.phase = 'BallInHand';
    } else {
      this.phase = 'Aiming';
    }
    this.aimAtFirstTarget();
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public isLocalPlayersTurn(): boolean {
    if (this.phase === 'GameOver' || this.phase === 'MainMenu') return false;
    if (this.mode === 'practice') return true;
    if (this.mode === 'local') return true;
    if (this.mode === 'ai') return this.ruleState.currentPlayerId === this.localPlayerId;
    return this.ruleState.currentPlayerId === this.localPlayerId;
  }

  public canAimOrShoot(): boolean {
    return (
      !this.isReplaying &&
      this.isLocalPlayersTurn() &&
      !this.aiThinking &&
      (this.phase === 'Aiming' || this.phase === 'Breaking' || this.phase === 'BallInHand')
    );
  }

  public setAimAngle(angle: number): void {
    this.aimAngle = angle;
    this.trajectoryDirty = true;
  }

  public nudgeAim(deltaRad: number): void {
    if (!this.canAimOrShoot()) return;
    this.aimAngle += deltaRad;
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public setPower(power: number): void {
    this.power = Math.max(0.05, Math.min(1, power));
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public setSpin(sx: number, sy: number): void {
    const clamped = clampSpin(sx, sy);
    this.spinX = clamped.spinX;
    this.spinY = clamped.spinY;
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public resetSpin(): void {
    this.spinX = 0;
    this.spinY = 0;
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public setCalledPocket(pocketId: number): void {
    if (!this.canAimOrShoot()) return;
    this.ruleState = { ...this.ruleState, calledPocket: pocketId };
    this.emitHud();
  }

  public setZoom(nextZoom: number): void {
    this.zoom = Math.max(0.9, Math.min(1.65, nextZoom));
    this.emitHud();
  }

  public moveCueBall(worldX: number, worldY: number): void {
    const canMove =
      this.mode === 'practice'
        ? this.phase === 'Aiming' || this.phase === 'Breaking' || this.phase === 'BallInHand'
        : this.isLocalPlayersTurn() &&
          (this.phase === 'BallInHand' || this.phase === 'Breaking' || this.ruleState.ballInHand !== 'none');
    if (!canMove) return;

    const cue = this.balls.find((b) => b.id === 0);
    if (!cue) return;
    const behindKitchen =
      this.mode !== 'practice' && (this.ruleState.isBreak || this.ruleState.ballInHand === 'kitchen');
    const clamped = clampCueBallPosition(worldX, worldY, this.balls, behindKitchen);
    cue.position.x = clamped.x;
    cue.position.y = clamped.y;
    cue.position.z = 0;
    cue.isPocketed = false;
    cue.pocketAnim = 0;
    cue.velocity.x = 0;
    cue.velocity.y = 0;
    this.trajectoryDirty = true;
  }

  public moveAnyBallInPractice(ballId: number, worldX: number, worldY: number): void {
    if (this.mode !== 'practice' || !this.canAimOrShoot()) return;
    const ball = this.balls.find((b) => b.id === ballId);
    if (!ball) return;
    ball.position.x = Math.max(30, Math.min(TABLE_WIDTH - 30, worldX));
    ball.position.y = Math.max(30, Math.min(TABLE_HEIGHT - 30, worldY));
    ball.isPocketed = false;
    ball.pocketAnim = 0;
    ball.velocity.x = 0;
    ball.velocity.y = 0;
    this.trajectoryDirty = true;
  }

  public undoPracticeShot(): void {
    if (this.mode !== 'practice' || this.undoStack.length === 0) return;
    const snap = this.undoStack.pop()!;
    this.balls = cloneBalls(snap.balls);
    this.ruleState = { ...snap.ruleState, groups: { ...snap.ruleState.groups }, stats: { ...snap.ruleState.stats } };
    this.aimAngle = snap.aimAngle;
    this.power = snap.power;
    this.spinX = snap.spinX;
    this.spinY = snap.spinY;
    this.isReplaying = false;
    this.replayBalls = null;
    this.phase = this.ruleState.isBreak ? 'Breaking' : 'Aiming';
    this.trajectoryDirty = true;
    this.emitHud();
  }

  public fireCurrentShot(powerOverride?: number): void {
    if (!this.canAimOrShoot()) return;
    this.audio.unlock();

    const shootPower = Math.max(0.06, Math.min(1, powerOverride ?? this.power));
    this.power = shootPower;

    // Require calling a pocket on 8-ball shots (auto-pick closest aimed pocket if user didn't click one)
    let calledPocket = this.ruleState.calledPocket;
    if (isShootingForEight(this.ruleState, this.balls, this.ruleState.currentPlayerId) && calledPocket < 0) {
      const pred = this.getTrajectory();
      if (pred?.objectPocketId !== null && pred?.objectPocketId !== undefined) {
        calledPocket = pred.objectPocketId;
      } else {
        this.showBanner('Select a pocket for the 8-ball first!', 2.2);
        this.emitHud();
        return;
      }
    }

    const cue = this.balls.find((b) => b.id === 0);
    if (!cue) return;

    if (this.mode === 'practice') {
      this.undoStack.push({
        balls: cloneBalls(this.balls),
        ruleState: {
          ...this.ruleState,
          groups: { ...this.ruleState.groups },
          stats: { ...this.ruleState.stats },
        },
        aimAngle: this.aimAngle,
        power: this.power,
        spinX: this.spinX,
        spinY: this.spinY,
      });
      if (this.undoStack.length > 20) this.undoStack.shift();
    }

    this.onlineSuppressPublish = false;
    const shot: ShotInput = {
      playerId: this.ruleState.currentPlayerId,
      angle: this.aimAngle,
      power: shootPower,
      spinX: this.spinX,
      spinY: this.spinY,
      calledPocket,
      cueBallPosition: { x: cue.position.x, y: cue.position.y },
    };
    this.beginShotAnimation(shot);
  }

  public startReplay(speed = 0.45): void {
    if (this.replayFrames.length < 2) return;
    if (this.phase === 'Shooting' || this.phase === 'BallsMoving') return;
    this.isReplaying = true;
    this.replaySpeed = speed;
    this.replayCursor = 0;
    this.replayBalls = cloneBalls(this.balls);
    this.emitHud();
  }

  public stopReplay(): void {
    this.isReplaying = false;
    this.replayBalls = null;
    this.emitHud();
  }

  public getRenderBalls(): BallPhysicsState[] {
    if (this.isReplaying && this.replayBalls) {
      return this.replayBalls;
    }
    return this.balls;
  }

  public getTrajectory(): TrajectoryPrediction | null {
    if (!this.canAimOrShoot()) return null;
    if (this.mode === 'practice' && !this.settings.practiceShowTrajectory) return null;

    if (this.trajectoryDirty || !this.cachedTrajectory) {
      const legal = new Set(getLegalTargetBallIds(this.ruleState, this.balls, this.ruleState.currentPlayerId));
      this.cachedTrajectory = predictTrajectory(
        this.balls,
        {
          playerId: this.ruleState.currentPlayerId,
          angle: this.aimAngle,
          power: this.power,
          spinX: this.spinX,
          spinY: this.spinY,
        },
        this.settings.assistLevel,
        (ballId) => legal.has(ballId),
      );
      this.trajectoryDirty = false;
    }
    return this.cachedTrajectory;
  }

  public returnToMainMenu(): void {
    this.cancelAiTimer();
    this.isReplaying = false;
    this.replayBalls = null;
    this.phase = 'MainMenu';
    this.emitHud();
  }

  private beginShotAnimation(shot: ShotInput): void {
    this.cancelAiTimer();
    this.pendingShot = shot;
    this.strikePhase = 'forward';
    this.strikeTimer = 0;
    this.strikeStartPullback = Math.max(this.cuePullbackVisual, shot.power);
    this.cueAlpha = 1;
    this.cueStrikeOffset = 0;
    this.phase = 'Shooting';
    this.trajectoryDirty = true;
    this.emitHud();
  }

  private launchPhysicsFromPendingShot(): void {
    const shot = this.pendingShot;
    if (!shot) return;
    this.pendingShot = null;
    this.activeShotInput = shot;
    this.shotElapsed = 0;
    this.physicsAccumulator = 0;
    this.shotBallContacts = [];
    this.shotRailContacts = [];
    this.shotPocketEvents = [];
    this.shotObjectRails.clear();
    this.shotPocketedIds = [];
    this.shotFirstContact = null;
    this.shotFirstContactTime = Infinity;
    this.shotCuePocketed = false;
    this.shotRailOrPocketAfterHit = false;
    this.replayFrames = [];
    this.replayStepCounter = 0;
    this.pendingReplaySounds = [{ type: 'cue', intensity: shot.power }];

    applyCueStrike(this.balls, shot, 0);
    this.audio.playCueStrike(shot.power);
    this.replayFrames.push({
      time: 0,
      balls: snapshotBalls(this.balls),
      soundEvents: this.pendingReplaySounds,
    });
    this.pendingReplaySounds = [];

    this.phase = 'BallsMoving';
    this.emitHud();
  }

  public tick(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.pulseTime += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
        this.emitHud();
      }
    }

    if (this.phase !== 'MainMenu' && this.phase !== 'GameOver') {
      this.matchDurationSeconds = Math.max(0, (Date.now() - this.matchStartMs) / 1000);
    }

    // Handle active Replay playback
    if (this.isReplaying && this.replayFrames.length >= 2) {
      const prevIdx = Math.floor(this.replayCursor);
      this.replayCursor += dt * 60 * this.replaySpeed;
      const nextIdx = Math.floor(this.replayCursor);
      if (nextIdx >= this.replayFrames.length) {
        this.stopReplay();
        return;
      }
      const frame = this.replayFrames[nextIdx];
      if (!this.replayBalls) this.replayBalls = cloneBalls(this.balls);
      for (const sb of frame.balls) {
        const b = this.replayBalls.find((rb) => rb.id === sb.id);
        if (!b) continue;
        b.position.x = sb.x;
        b.position.y = sb.y;
        b.position.z = sb.z;
        b.orientation.w = sb.qw;
        b.orientation.x = sb.qx;
        b.orientation.y = sb.qy;
        b.orientation.z = sb.qz;
        b.isPocketed = sb.isPocketed;
        b.pocketId = sb.pocketId;
        b.pocketAnim = sb.pocketAnim;
      }
      if (nextIdx !== prevIdx && frame.soundEvents) {
        for (const ev of frame.soundEvents) {
          if (ev.type === 'cue') this.audio.playCueStrike(ev.intensity);
          else if (ev.type === 'ball') this.audio.playBallCollision(ev.intensity);
          else if (ev.type === 'rail') this.audio.playCushionBounce(ev.intensity);
          else if (ev.type === 'pocket') this.audio.playPocketDrop();
        }
      }
      return;
    }

    // Optional shot clock countdown during aiming
    if (
      this.settings.shotClockSeconds > 0 &&
      this.mode !== 'practice' &&
      this.canAimOrShoot() &&
      this.shotClockRemaining !== null
    ) {
      this.shotClockRemaining = Math.max(0, this.shotClockRemaining - dt);
      if (this.shotClockRemaining === 0) {
        this.handleShotClockExpired();
        return;
      }
    }

    // Cue strike animation
    if (this.phase === 'Shooting') {
      this.strikeTimer += dt;
      if (this.strikePhase === 'forward') {
        const dur = 0.11;
        const p = Math.min(1, this.strikeTimer / dur);
        // Accelerate into the cue ball
        const eased = p * p;
        this.cuePullbackVisual = this.strikeStartPullback * (1 - eased);
        this.cueStrikeOffset = eased * 24;
        if (p >= 1) {
          this.strikePhase = 'follow';
          this.strikeTimer = 0;
          this.launchPhysicsFromPendingShot();
        }
      }
      return;
    }

    // Continue gentle cue follow-through fade after ball launches
    if (this.strikePhase === 'follow' || this.strikePhase === 'fade') {
      this.strikeTimer += dt;
      this.cueStrikeOffset = Math.min(54, 24 + this.strikeTimer * 180);
      this.cueAlpha = Math.max(0, 1 - this.strikeTimer * 3.8);
      if (this.cueAlpha <= 0) {
        this.strikePhase = 'idle';
        this.cueStrikeOffset = 0;
        this.cuePullbackVisual = 0;
        this.cueAlpha = 1;
      }
    }

    // 240 Hz fixed-timestep physics simulation
    if (this.phase === 'BallsMoving') {
      this.physicsAccumulator += dt;
      let stillActive = true;

      while (this.physicsAccumulator >= FIXED_DT) {
        this.physicsAccumulator -= FIXED_DT;
        this.shotElapsed += FIXED_DT;
        this.replayStepCounter++;

        stillActive = stepPhysics(this.balls, FIXED_DT, this.shotElapsed, {
          onBallContact: (ev) => {
            this.shotBallContacts.push(ev);
            if (this.shotFirstContact === null && (ev.ballA === 0 || ev.ballB === 0)) {
              this.shotFirstContact = ev.ballA === 0 ? ev.ballB : ev.ballA;
              this.shotFirstContactTime = ev.time;
            }
            const intensity = Math.min(1, ev.impulse / 700);
            this.audio.playBallCollision(intensity);
            this.pendingReplaySounds.push({ type: 'ball', intensity });
          },
          onRailContact: (ev) => {
            this.shotRailContacts.push(ev);
            if (ev.ballId !== 0) this.shotObjectRails.add(ev.ballId);
            if (ev.time >= this.shotFirstContactTime) {
              this.shotRailOrPocketAfterHit = true;
            }
            const intensity = Math.min(1, ev.impulse / 650);
            this.audio.playCushionBounce(intensity);
            this.pendingReplaySounds.push({ type: 'rail', intensity });
          },
          onPocket: (ev) => {
            this.shotPocketEvents.push(ev);
            if (ev.ballId === 0) {
              this.shotCuePocketed = true;
            } else {
              this.shotPocketedIds.push(ev.ballId);
            }
            if (ev.ballId !== 0 && ev.time >= this.shotFirstContactTime) {
              this.shotRailOrPocketAfterHit = true;
            }
            this.audio.playPocketDrop();
            this.pendingReplaySounds.push({ type: 'pocket', intensity: 1 });
          },
        });

        if (this.replayStepCounter % 4 === 0 || !stillActive) {
          this.replayFrames.push({
            time: this.shotElapsed,
            balls: snapshotBalls(this.balls),
            soundEvents: this.pendingReplaySounds.length ? this.pendingReplaySounds : undefined,
          });
          this.pendingReplaySounds = [];
        }

        if (!stillActive || this.shotElapsed >= MAX_SIMULATION_SECONDS) {
          if (this.shotElapsed >= MAX_SIMULATION_SECONDS) {
            for (const b of this.balls) {
              if (!b.isPocketed) {
                b.velocity.x = 0;
                b.velocity.y = 0;
                b.angularVelocity.x = 0;
                b.angularVelocity.y = 0;
                b.angularVelocity.z = 0;
                b.isMoving = false;
                b.motionState = 'stationary';
              }
            }
          }
          this.finishShot();
          break;
        }
      }
      return;
    }

    if (this.phase === 'TurnTransition') {
      this.turnTransitionTimer -= dt;
      if (this.turnTransitionTimer <= 0) {
        this.enterNextAimPhase();
      }
    }
  }

  private finishShot(): void {
    this.phase = 'EvaluatingShot';
    const shot = this.activeShotInput;
    if (!shot) return;

    const rawResult: ShotResult = {
      playerId: shot.playerId,
      shot,
      duration: this.shotElapsed,
      timedOut: this.shotElapsed >= MAX_SIMULATION_SECONDS,
      cueStrike: {
        time: 0,
        playerId: shot.playerId,
        angle: shot.angle,
        power: shot.power,
        speed: 0,
        spinX: shot.spinX,
        spinY: shot.spinY,
      },
      firstContactBallId: this.shotFirstContact,
      pocketedBallIds: this.shotPocketedIds,
      cueBallPocketed: this.shotCuePocketed,
      railContacts: this.shotRailContacts,
      ballContacts: this.shotBallContacts,
      pocketEvents: this.shotPocketEvents,
      objectBallsHitRail: Array.from(this.shotObjectRails),
      railOrPocketAfterFirstContact: this.shotRailOrPocketAfterHit,
      foulReasons: [],
      nextPlayerId: shot.playerId,
      gameOver: false,
      winnerId: null,
      summary: '',
    };

    // In Practice mode: never end the game, simply restore cue ball if scratched and allow unlimited play!
    if (this.mode === 'practice') {
      const cue = this.balls.find((b) => b.id === 0);
      if (cue && cue.isPocketed) {
        const spot = clampCueBallPosition(TABLE_WIDTH * 0.25, TABLE_HEIGHT * 0.5, this.balls, false);
        cue.position.x = spot.x;
        cue.position.y = spot.y;
        cue.position.z = 0;
        cue.isPocketed = false;
        cue.pocketId = -1;
        cue.pocketAnim = 0;
      }
      this.shotLastResult = {
        ...rawResult,
        summary:
          rawResult.pocketedBallIds.length > 0
            ? `Pocketed ball${rawResult.pocketedBallIds.length > 1 ? 's' : ''} ${rawResult.pocketedBallIds.join(', ')}!`
            : 'Shot complete — adjust spin, reposition balls, or shoot again.',
      };
      this.ruleState = { ...this.ruleState, isBreak: false, lastSummary: this.shotLastResult.summary };
      this.phase = 'Aiming';
      this.trajectoryDirty = true;
      this.emitHud();
      return;
    }

    const prevTurn = this.ruleState.currentPlayerId;
    const evaluated = evaluateEightBallShot(this.ruleState, this.balls, rawResult, shot.calledPocket);
    this.ruleState = evaluated.nextState;
    this.shotLastResult = evaluated.result;

    if (evaluated.spotEightOnBreak) {
      spotEightBall(this.balls);
    }

    if (this.ruleState.needsReRack) {
      this.rackSeed = (this.rackSeed + 7919) & 0xffffff;
      this.balls = createStandardRack(this.rackSeed);
      this.ruleState = { ...this.ruleState, needsReRack: false };
    }

    // Restore cue ball onto the felt if scratched
    if (rawResult.cueBallPocketed && !this.ruleState.winnerId) {
      const cue = this.balls.find((b) => b.id === 0);
      if (cue) {
        const behind = this.ruleState.ballInHand === 'kitchen';
        const spot = clampCueBallPosition(TABLE_WIDTH * 0.24, TABLE_HEIGHT * 0.5, this.balls, behind);
        cue.position.x = spot.x;
        cue.position.y = spot.y;
        cue.position.z = 0;
        cue.isPocketed = false;
        cue.pocketId = -1;
        cue.pocketAnim = 0;
        cue.velocity.x = 0;
        cue.velocity.y = 0;
        cue.angularVelocity.x = 0;
        cue.angularVelocity.y = 0;
        cue.angularVelocity.z = 0;
        cue.isMoving = false;
        cue.motionState = 'stationary';
      }
    }

    // Audio & banner feedback
    if (evaluated.result.foulReasons.length > 0 && !this.ruleState.winnerId) {
      this.audio.playFoul();
    } else if (!this.ruleState.winnerId && this.ruleState.currentPlayerId !== prevTurn) {
      this.audio.playTurnChange();
    }
    this.showBanner(this.ruleState.lastSummary, 3.2);

    // Publish online shot result ONLY from the client who took the shot
    if (this.mode === 'online' && !this.onlineSuppressPublish) {
      const nextShotNum = this.onlineShotNumber + 1;
      this.onlineShotNumber = nextShotNum;
      this.lastOnlineShotProcessed = nextShotNum;
      const [hostId, guestId] = this.ruleState.playerIds;
      const roomState: PoolRoomState = {
        rackSeed: this.rackSeed,
        ballsJson: serializeBalls(this.balls),
        openTable: this.ruleState.openTable,
        hostGroup: this.ruleState.groups[hostId] ?? '',
        guestGroup: this.ruleState.groups[guestId] ?? '',
        isBreak: this.ruleState.isBreak,
        ballInHand: this.ruleState.ballInHand,
        calledPocket: this.ruleState.calledPocket,
        shotNumber: nextShotNum,
        lastShot: {
          shotNumber: nextShotNum,
          playerId: shot.playerId,
          angle: shot.angle,
          power: shot.power,
          spinX: shot.spinX,
          spinY: shot.spinY,
          calledPocket: shot.calledPocket ?? -1,
          cueX: shot.cueBallPosition?.x ?? TABLE_WIDTH * 0.25,
          cueY: shot.cueBallPosition?.y ?? TABLE_HEIGHT * 0.5,
        } satisfies OnlineShotRecord,
        lastSummary: this.ruleState.lastSummary.slice(0, 140),
        ruleProfile: this.ruleState.profile,
        hostPots: this.ruleState.stats[hostId]?.pots ?? 0,
        guestPots: this.ruleState.stats[guestId]?.pots ?? 0,
      };
      this.callbacks.onOnlineShotFinished?.(
        roomState,
        this.ruleState.winnerId ? '' : this.ruleState.currentPlayerId,
        this.ruleState.winnerId ?? '',
        this.ruleState.winReason ?? '',
      );
    }

    if (this.ruleState.winnerId) {
      this.phase = 'GameOver';
      this.audio.playVictory();
      this.callbacks.onMatchOver?.(
        this.ruleState.winnerId,
        this.ruleState.winReason ?? 'Game Over',
        this.ruleState,
        this.matchDurationSeconds,
      );
      this.emitHud();
      return;
    }

    this.phase = 'TurnTransition';
    this.turnTransitionTimer = 0.55;
    this.trajectoryDirty = true;
    this.emitHud();
  }

  private handleShotClockExpired(): void {
    const shooter = this.ruleState.currentPlayerId;
    const opponent = this.ruleState.playerIds[0] === shooter ? this.ruleState.playerIds[1] : this.ruleState.playerIds[0];
    this.audio.playFoul();
    this.ruleState = {
      ...this.ruleState,
      currentPlayerId: opponent,
      ballInHand: 'anywhere',
      lastFoulReasons: ['shot-clock'],
      lastSummary: 'Shot clock expired! Opponent gets ball in hand.',
      stats: {
        ...this.ruleState.stats,
        [shooter]: {
          ...this.ruleState.stats[shooter],
          fouls: (this.ruleState.stats[shooter]?.fouls ?? 0) + 1,
        },
      },
    };
    this.showBanner(this.ruleState.lastSummary, 2.8);
    this.enterNextAimPhase();
  }

  private enterNextAimPhase(): void {
    if (this.ruleState.isBreak) {
      this.phase = 'Breaking';
    } else if (this.ruleState.ballInHand !== 'none') {
      this.phase = 'BallInHand';
    } else {
      this.phase = 'Aiming';
    }
    this.resetShotClock();
    this.spinX = 0;
    this.spinY = 0;
    this.aimAtFirstTarget();
    this.trajectoryDirty = true;
    this.emitHud();

    // Schedule physics-based AI turn
    if (this.mode === 'ai' && this.ruleState.currentPlayerId === 'ai' && !this.ruleState.winnerId) {
      this.scheduleAiTurn(this.settings.difficulty);
    }
  }

  private scheduleAiTurn(difficulty: AiDifficulty): void {
    this.cancelAiTimer();
    this.aiThinking = true;
    this.emitHud();
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      if (this.phase === 'GameOver' || this.phase === 'MainMenu') {
        this.aiThinking = false;
        return;
      }

      if (this.ruleState.ballInHand !== 'none' || this.ruleState.isBreak) {
        const pos = chooseAiCueBallPlacement(
          this.balls,
          this.ruleState,
          'ai',
          difficulty,
          (Date.now() ^ 0x51a7) & 0xffffff,
        );
        const cue = this.balls.find((b) => b.id === 0);
        if (cue) {
          cue.position.x = pos.x;
          cue.position.y = pos.y;
          cue.isPocketed = false;
        }
      }

      const shot = chooseAiShot(
        this.balls,
        this.ruleState,
        'ai',
        difficulty,
        (Date.now() ^ 0x9e37) & 0xffffff,
      );
      this.aimAngle = shot.angle;
      this.power = shot.power;
      this.spinX = shot.spinX;
      this.spinY = shot.spinY;
      this.ruleState = { ...this.ruleState, calledPocket: shot.calledPocket ?? -1 };
      this.aiThinking = false;
      this.beginShotAnimation(shot);
    }, 650);
  }

  private cancelAiTimer(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.aiThinking = false;
  }

  private aimAtFirstTarget(): void {
    const cue = this.balls.find((b) => b.id === 0 && !b.isPocketed);
    if (!cue) return;
    if (this.ruleState.isBreak) {
      this.aimAngle = Math.atan2(TABLE_HEIGHT * 0.5 - cue.position.y, TABLE_WIDTH * 0.75 - cue.position.x);
      return;
    }
    const legal = getLegalTargetBallIds(this.ruleState, this.balls, this.ruleState.currentPlayerId);
    let closest: BallPhysicsState | null = null;
    let bestD = Infinity;
    for (const id of legal) {
      const b = this.balls.find((ball) => ball.id === id && !ball.isPocketed);
      if (!b) continue;
      const d = Math.hypot(b.position.x - cue.position.x, b.position.y - cue.position.y);
      if (d < bestD) {
        bestD = d;
        closest = b;
      }
    }
    if (closest) {
      this.aimAngle = Math.atan2(closest.position.y - cue.position.y, closest.position.x - cue.position.x);
    }
  }

  private resetShotClock(): void {
    this.shotClockRemaining =
      this.settings.shotClockSeconds > 0 && this.mode !== 'practice'
        ? this.settings.shotClockSeconds
        : null;
  }

  private showBanner(text: string, seconds = 2.6): void {
    this.bannerText = text;
    this.bannerTimer = seconds;
  }

  public getPocketAtWorld(wx: number, wy: number): number {
    for (const p of POCKETS) {
      if (Math.hypot(wx - p.center.x, wy - p.center.y) <= p.captureRadius + 55) {
        return p.id;
      }
    }
    return -1;
  }

  public getHudSnapshot(): PoolHudSnapshot {
    const shootingEight = isShootingForEight(this.ruleState, this.balls, this.ruleState.currentPlayerId);
    const pocketed = this.balls
      .filter((b) => b.id !== 0 && b.isPocketed)
      .map((b) => b.id)
      .sort((a, b) => a - b);

    return {
      phase: this.phase,
      mode: this.mode,
      ruleState: this.ruleState,
      playerNames: this.playerNames,
      localPlayerId: this.localPlayerId,
      isMyTurn: this.isLocalPlayersTurn(),
      aimAngle: this.aimAngle,
      power: this.power,
      spinX: this.spinX,
      spinY: this.spinY,
      canUndo: this.mode === 'practice' && this.undoStack.length > 0,
      hasReplay: this.replayFrames.length >= 4 && this.phase !== 'BallsMoving' && this.phase !== 'Shooting',
      isReplaying: this.isReplaying,
      replaySpeed: this.replaySpeed,
      shotClockRemaining: this.shotClockRemaining,
      matchDurationSeconds: this.matchDurationSeconds,
      calledPocket: this.ruleState.calledPocket,
      mustCallEight: shootingEight && this.ruleState.calledPocket < 0,
      shootingForEight: shootingEight,
      pocketedBalls: pocketed,
      lastResult: this.shotLastResult,
      zoom: this.zoom,
      aiThinking: this.aiThinking,
      onlineShotNumber: this.onlineShotNumber,
      bannerText: this.bannerText,
    };
  }

  public emitHud(): void {
    this.callbacks.onHudUpdate(this.getHudSnapshot());
  }

  public dispose(): void {
    this.cancelAiTimer();
    this.audio.dispose();
  }
}

export function getCueVisualDirection(vec: Vector2, cuePos: Vector2): number {
  return Math.atan2(vec.y - cuePos.y, vec.x - cuePos.x);
}
