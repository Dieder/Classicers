import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Camera,
  HelpCircle,
  Play,
  RotateCcw,
  Settings,
  Target,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BALL_RADIUS, TABLE_THEME_LIST, getBallAppearance } from '../physics/constants';
import { PoolGameEngine, type PoolHudSnapshot } from '../core/GameEngine';
import {
  loadPoolSettings,
  savePoolSettings,
  type PoolRoomState,
  type PoolSettings,
} from '../core/types';
import {
  TableRenderer,
  computeTableTransform,
  screenToPhysics,
  type TableTransform,
} from '../rendering/TableRenderer';
import { getLegalTargetBallIds, isSolid, isStripe } from '../rules/EightBallRules';
import { SpinSelector } from './SpinSelector';
import { recordMatchResult, resignOrAbandonRoom, submitRoomMove } from '../../../lib/firestoreService';
import type { GameRoom, RoomVisibility } from '../../../types/game';

interface PoolGameProps {
  user: User;
  room?: GameRoom<PoolRoomState> | null;
  openRooms: GameRoom[];
  onJoinRoom: (roomId: string) => void;
  onCreateRoom: (opts: { maxPlayers: number; visibility: RoomVisibility }) => void;
  creatingRoom?: boolean;
  onBack: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function GroupBallRow({
  group,
  pocketed,
}: {
  group: 'solids' | 'stripes' | null;
  pocketed: number[];
}) {
  if (!group) {
    return <span className="text-[10px] uppercase tracking-wider text-[#BFA97E]">Open</span>;
  }
  const ids = group === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  return (
    <div className="flex items-center gap-0.5">
      {ids.map((id) => {
        const app = getBallAppearance(id);
        const gone = pocketed.includes(id);
        return (
          <span
            key={id}
            title={`Ball ${id}${gone ? ' (pocketed)' : ''}`}
            className={`w-3.5 h-3.5 rounded-full border border-black/40 flex items-center justify-center text-[7px] font-bold transition-opacity ${
              gone ? 'opacity-20' : 'opacity-100'
            }`}
            style={{
              background: app.isStripe
                ? `linear-gradient(180deg, #F7F5EE 24%, ${app.color} 24%, ${app.color} 76%, #F7F5EE 76%)`
                : app.color,
              color: app.isStripe ? '#111111' : '#FFFFFF',
            }}
          >
            {id}
          </span>
        );
      })}
    </div>
  );
}

export function PoolGame({
  user,
  room,
  openRooms,
  onJoinRoom,
  onCreateRoom,
  creatingRoom = false,
  onBack,
}: PoolGameProps) {
  const [settings, setSettings] = useState<PoolSettings>(() => loadPoolSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [localNames, setLocalNames] = useState<[string, string]>(() => [
    user.displayName?.split(' ')[0] || 'Player 1',
    'Player 2',
  ]);
  const [localSetupOpen, setLocalSetupOpen] = useState(false);
  const [onlineMenuOpen, setOnlineMenuOpen] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [dragMode, setDragMode] = useState<'none' | 'aim' | 'pullback' | 'cueball' | 'practiceball'>('none');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<TableRenderer | null>(null);
  const engineRef = useRef<PoolGameEngine | null>(null);
  const transformRef = useRef<TableTransform | null>(null);
  const settingsRef = useRef<PoolSettings>(settings);
  const roomRef = useRef<GameRoom<PoolRoomState> | null | undefined>(room);
  const recordedMatchRef = useRef<string | null>(null);

  const interactionRef = useRef<{
    mode: 'none' | 'aim' | 'pullback' | 'cueball' | 'practiceball';
    dragBallId: number;
    startScreenX: number;
    startScreenY: number;
    startPower: number;
  }>({ mode: 'none', dragBallId: 0, startScreenX: 0, startScreenY: 0, startPower: 0.6 });

  const [hud, setHud] = useState<PoolHudSnapshot | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
    savePoolSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  // Initialize engine, renderer, and 60fps animation loop once
  useEffect(() => {
    rendererRef.current = new TableRenderer();
    const engine = new PoolGameEngine(settingsRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onOnlineShotFinished: (nextState, nextTurnUid, winnerId, winReason) => {
        const activeRoom = roomRef.current;
        if (!activeRoom) return;
        void submitRoomMove({
          roomId: activeRoom.id,
          state: nextState,
          turnUid: nextTurnUid,
          nextMoveCount: activeRoom.moveCount + 1,
          status: winnerId ? 'finished' : 'playing',
          winnerId,
          winReason,
        }).catch(() => {});
      },
      onMatchOver: (winnerId, reason, ruleState, durationSec) => {
        if (engine.mode === 'practice' || engine.mode === 'local') return;
        const key = engine.mode === 'online' ? roomRef.current?.id ?? 'online' : `ai-${durationSec}-${winnerId}`;
        if (recordedMatchRef.current === key) return;
        recordedMatchRef.current = key;
        const won = winnerId === engine.localPlayerId;
        void recordMatchResult({
          user,
          gameType: 'pool',
          mode: engine.mode === 'online' ? 'online' : 'ai',
          difficulty: engine.mode === 'ai' ? settingsRef.current.difficulty : '',
          opponentName:
            engine.mode === 'online'
              ? (roomRef.current?.hostId === user.uid ? roomRef.current?.guestName : roomRef.current?.hostName) || 'Opponent'
              : 'House AI',
          result: won ? 'win' : 'loss',
          scoreLabel: reason.slice(0, 58),
          roomId: engine.mode === 'online' ? roomRef.current?.id : '',
        }).catch(() => {});
        void ruleState;
      },
    });
    engineRef.current = engine;
    setHud(engine.getHudSnapshot());

    let rafId = 0;
    let lastMs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastMs) / 1000);
      lastMs = now;
      engine.tick(dt);

      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      const renderer = rendererRef.current;
      if (canvas && wrap && renderer) {
        const rect = wrap.getBoundingClientRect();
        const cssW = Math.max(200, Math.floor(rect.width));
        const cssH = Math.max(180, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
          canvas.width = Math.floor(cssW * dpr);
          canvas.height = Math.floor(cssH * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const tr = computeTableTransform(cssW, cssH, settingsRef.current.cameraMode, engine.zoom);
          transformRef.current = tr;

          const canAim = engine.canAimOrShoot();
          const showCue =
            engine.phase !== 'MainMenu' &&
            engine.phase !== 'GameOver' &&
            !engine.isReplaying &&
            (canAim || engine.phase === 'Shooting' || engine.cueAlpha > 0.03);

          const legalTargetIds =
            engine.mode === 'practice'
              ? []
              : getLegalTargetBallIds(engine.ruleState, engine.balls, engine.ruleState.currentPlayerId);

          const zone =
            engine.phase === 'MainMenu' || !engine.isLocalPlayersTurn() || engine.isReplaying
              ? 'none'
              : engine.ruleState.isBreak
                ? 'kitchen'
                : engine.ruleState.ballInHand !== 'none'
                  ? engine.ruleState.ballInHand
                  : 'none';

          renderer.render(ctx, tr, {
            themeId: settingsRef.current.theme,
            cameraMode: settingsRef.current.cameraMode,
            quality: settingsRef.current.graphicsQuality,
            zoom: engine.zoom,
            balls: engine.getRenderBalls(),
            trajectory: engine.getTrajectory(),
            showTrajectory: canAim,
            cue: {
              visible: showCue && (canAim || engine.phase === 'Shooting' || engine.phase === 'BallsMoving'),
              angle: engine.aimAngle,
              pullback: engine.phase === 'Shooting' ? engine.cuePullbackVisual : engine.cuePullbackVisual,
              strikeOffset: engine.cueStrikeOffset,
              alpha: engine.cueAlpha,
            },
            showBallInHandZone: zone,
            draggingCueBall: engine.draggingCueBall,
            highlightPocketsForEight:
              canAim &&
              engine.balls.some((b) => b.id === 8 && !b.isPocketed) &&
              getLegalTargetBallIds(engine.ruleState, engine.balls, engine.ruleState.currentPlayerId).every((id) => id === 8),
            calledPocket: engine.ruleState.calledPocket,
            hoveredPocket: engine.hoveredPocket,
            legalTargetIds: canAim ? legalTargetIds : [],
            pulseTime: engine.pulseTime,
            isMyTurn: engine.isLocalPlayersTurn(),
            cueSpinX: engine.spinX,
            cueSpinY: engine.spinY,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      engine.dispose();
      engineRef.current = null;
    };
  }, [user]);

  // Synchronize incoming Firestore online room snapshots
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !room || room.gameType !== 'pool') return;
    if (room.status === 'playing' || room.status === 'finished') {
      engine.syncOnlineRoom({
        hostId: room.hostId,
        hostName: room.hostName,
        guestId: room.guestId,
        guestName: room.guestName,
        myUid: user.uid,
        turnUid: room.turnUid,
        roomStatus: room.status,
        winnerId: room.winnerId,
        winReason: room.winReason,
        state: room.state,
      });
    }
  }, [room, user.uid]);

  // Keyboard shortcuts (Arrow Left/Right fine aim, Space shoot, R replay)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || settingsOpen || helpOpen || localSetupOpen || onlineMenuOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        engine.nudgeAim(0.012 * settingsRef.current.aimSensitivity);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        engine.nudgeAim(-0.012 * settingsRef.current.aimSensitivity);
      } else if (e.key === ' ' && engine.canAimOrShoot()) {
        e.preventDefault();
        engine.fireCurrentShot();
      } else if ((e.key === 'r' || e.key === 'R') && engine.getHudSnapshot().hasReplay) {
        engine.startReplay(0.45);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, helpOpen, localSetupOpen, onlineMenuOpen]);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const tr = transformRef.current;
    if (!canvas || !tr) return null;
    const rect = canvas.getBoundingClientRect();
    return screenToPhysics(tr, clientX - rect.left, clientY - rect.top);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || !engine.canAimOrShoot()) return;
    engine.audio.unlock();
    const w = toWorld(e.clientX, e.clientY);
    if (!w) return;

    // 1. Clicking a pocket ring when shooting for the 8-ball calls that pocket
    const hitPocket = engine.getPocketAtWorld(w.x, w.y);
    if (hitPocket >= 0 && engine.getHudSnapshot().shootingForEight) {
      engine.setCalledPocket(hitPocket);
      return;
    }

    // 2. Check if grabbing cue ball (ball-in-hand / break / practice) or object ball (practice)
    const canMoveCue =
      engine.mode === 'practice' ||
      engine.ruleState.isBreak ||
      engine.ruleState.ballInHand !== 'none';

    const cue = engine.balls.find((b) => b.id === 0 && !b.isPocketed);
    if (cue && canMoveCue && Math.hypot(w.x - cue.position.x, w.y - cue.position.y) <= BALL_RADIUS * 2.15) {
      engine.draggingCueBall = true;
      interactionRef.current = {
        mode: 'cueball',
        dragBallId: 0,
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startPower: engine.power,
      };
      setDragMode('cueball');
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (engine.mode === 'practice') {
      for (const b of engine.balls) {
        if (b.id === 0 || b.isPocketed) continue;
        if (Math.hypot(w.x - b.position.x, w.y - b.position.y) <= BALL_RADIUS * 1.8) {
          interactionRef.current = {
            mode: 'practiceball',
            dragBallId: b.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            startPower: engine.power,
          };
          setDragMode('practiceball');
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    // 3. Otherwise drag directly to aim toward cursor (desktop & mobile)
    if (cue) {
      engine.setAimAngle(Math.atan2(w.y - cue.position.y, w.x - cue.position.x));
      engine.emitHud();
    }
    interactionRef.current = {
      mode: 'aim',
      dragBallId: 0,
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      startPower: engine.power,
    };
    setDragMode('aim');
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const w = toWorld(e.clientX, e.clientY);
    if (!w) return;

    engine.hoveredPocket = engine.getPocketAtWorld(w.x, w.y);

    const state = interactionRef.current;
    if (state.mode === 'none') return;

    if (state.mode === 'cueball') {
      engine.moveCueBall(w.x, w.y);
      return;
    }
    if (state.mode === 'practiceball') {
      engine.moveAnyBallInPractice(state.dragBallId, w.x, w.y);
      return;
    }
    if (state.mode === 'aim' && engine.canAimOrShoot()) {
      const cue = engine.balls.find((b) => b.id === 0 && !b.isPocketed);
      if (cue) {
        engine.setAimAngle(Math.atan2(w.y - cue.position.y, w.x - cue.position.x));
      }
    }
  };

  const handlePointerUp = () => {
    const engine = engineRef.current;
    if (engine) {
      engine.draggingCueBall = false;
      engine.emitHud();
    }
    interactionRef.current.mode = 'none';
    setDragMode('none');
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || !engine.canAimOrShoot()) return;
    e.preventDefault();
    engine.nudgeAim(Math.sign(e.deltaY) * 0.0065 * settingsRef.current.aimSensitivity);
  };

  const updateSetting = <K extends keyof PoolSettings>(key: K, value: PoolSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const isMenu = !hud || hud.phase === 'MainMenu';
  const isOnlinePlaying = Boolean(room && room.gameType === 'pool');
  const p1Id = hud?.ruleState.playerIds[0] ?? 'p1';
  const p2Id = hud?.ruleState.playerIds[1] ?? 'ai';
  const p1Name = hud?.playerNames[p1Id] ?? 'Player 1';
  const p2Name = hud?.playerNames[p2Id] ?? 'Opponent';
  const p1Group = hud?.ruleState.groups[p1Id] ?? null;
  const p2Group = hud?.ruleState.groups[p2Id] ?? null;
  const activeTurnId = hud?.ruleState.currentPlayerId ?? p1Id;

  const isWinLocal = hud?.phase === 'GameOver' && hud.ruleState.winnerId === hud.localPlayerId;
  const winnerName = hud?.ruleState.winnerId ? hud.playerNames[hud.ruleState.winnerId] ?? 'Player' : '';

  const remainingSolids = hud ? [1, 2, 3, 4, 5, 6, 7].filter((id) => !hud.pocketedBalls.includes(id)).length : 7;
  const remainingStripes = hud ? [9, 10, 11, 12, 13, 14, 15].filter((id) => !hud.pocketedBalls.includes(id)).length : 7;
  void isSolid;
  void isStripe;
  void remainingSolids;
  void remainingStripes;

  return (
    <div className="relative h-screen w-full flex flex-col overflow-hidden bg-[#0E1713] text-[#F5EFE0] select-none">
      {/* Ultra-compact top bar during gameplay */}
      <header className="shrink-0 h-11 px-2 sm:px-4 bg-[#141D18]/95 border-b border-[#C9A255]/25 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (!isMenu && !isOnlinePlaying) {
                engineRef.current?.returnToMainMenu();
              } else {
                onBack();
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-xs font-medium text-[#E9D9B8] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{!isMenu && !isOnlinePlaying ? 'Menu' : 'Exit'}</span>
          </button>

          {!isMenu && hud && (
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              {/* Player 1 */}
              <div
                className={`flex items-center gap-2 px-2 py-0.5 rounded-md border transition-colors min-w-0 ${
                  activeTurnId === p1Id && hud.phase !== 'GameOver'
                    ? 'bg-[#0F4C35]/70 border-[#D4AF5A]'
                    : 'bg-black/25 border-white/10 opacity-75'
                }`}
              >
                <span className="text-xs font-semibold truncate max-w-[84px] sm:max-w-[120px]">{p1Name}</span>
                {hud.mode !== 'practice' && (
                  <div className="hidden md:flex">
                    <GroupBallRow group={p1Group} pocketed={hud.pocketedBalls} />
                  </div>
                )}
              </div>

              {hud.mode !== 'practice' && (
                <>
                  <span className="text-[10px] font-mono text-[#B8A57E] hidden sm:inline">VS</span>
                  <div
                    className={`flex items-center gap-2 px-2 py-0.5 rounded-md border transition-colors min-w-0 ${
                      activeTurnId === p2Id && hud.phase !== 'GameOver'
                        ? 'bg-[#0F4C35]/70 border-[#D4AF5A]'
                        : 'bg-black/25 border-white/10 opacity-75'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate max-w-[84px] sm:max-w-[120px]">
                      {p2Name}
                      {hud.aiThinking ? '…' : ''}
                    </span>
                    <div className="hidden md:flex">
                      <GroupBallRow group={p2Group} pocketed={hud.pocketedBalls} />
                    </div>
                  </div>
                </>
              )}

              {hud.shotClockRemaining !== null && (
                <span
                  className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                    hud.shotClockRemaining <= 8
                      ? 'bg-[#991B1B] text-white'
                      : 'bg-black/35 text-[#F6D88B]'
                  }`}
                >
                  {Math.ceil(hud.shotClockRemaining)}s
                </span>
              )}
            </div>
          )}

          {isMenu && (
            <span className="font-display text-sm font-semibold tracking-wide text-[#F3E5C5]">
              8-Ball Pool
            </span>
          )}
        </div>

        {/* Right utility buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {!isMenu && hud?.hasReplay && (
            <button
              type="button"
              onClick={() =>
                hud.isReplaying
                  ? engineRef.current?.stopReplay()
                  : engineRef.current?.startReplay(0.45)
              }
              title={hud.isReplaying ? 'Stop replay' : 'Instant slow-motion replay (R)'}
              className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                hud.isReplaying
                  ? 'bg-[#D4AF5A] text-[#17201C]'
                  : 'bg-white/5 hover:bg-white/10 text-[#E9D9B8]'
              }`}
            >
              {hud.isReplaying ? 'Stop' : 'Replay'}
            </button>
          )}
          <button
            type="button"
            onClick={() => updateSetting('cameraMode', settings.cameraMode === 'top-down' ? 'angled' : 'top-down')}
            title="Toggle camera angle"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-[11px] font-medium text-[#E9D9B8] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{settings.cameraMode === 'top-down' ? 'Top' : '3D'}</span>
          </button>
          <button
            type="button"
            onClick={() => updateSetting('muted', !settings.muted)}
            title="Mute / unmute audio"
            className="p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-[#E9D9B8] cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
            className="p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-[#E9D9B8] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title="How to play"
            className="p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-[#E9D9B8] cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          {isOnlinePlaying && room?.status === 'playing' && (
            <button
              type="button"
              onClick={() => {
                if (room) void resignOrAbandonRoom({ room, userUid: user.uid });
              }}
              className="px-2 py-1 rounded-md bg-[#7F1D1D]/70 hover:bg-[#991B1B] text-[11px] font-medium text-white cursor-pointer"
            >
              Resign
            </button>
          )}
        </div>
      </header>

      {/* Main Table Viewport */}
      <div ref={wrapRef} className="relative flex-1 min-h-0 w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          style={{ touchAction: 'none' }}
          className={`w-full h-full block ${
            dragMode === 'cueball' || dragMode === 'practiceball'
              ? 'cursor-grabbing'
              : hud?.phase === 'MainMenu'
                ? 'cursor-default'
                : 'cursor-crosshair'
          }`}
        />

        {/* Compact transient status banner (foul, break, group claimed, call 8-ball pocket) */}
        {!isMenu && hud?.bannerText && hud.phase !== 'GameOver' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#111915]/88 border border-[#D4AF5A]/50 text-xs sm:text-sm font-medium text-[#FAF3E1] shadow-xl pointer-events-none max-w-[92%] text-center backdrop-blur-sm">
            {hud.bannerText}
          </div>
        )}

        {/* Must call pocket indicator */}
        {!isMenu && hud?.mustCallEight && hud.isMyTurn && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#854D0E]/90 border border-[#FACC15] text-xs font-semibold text-[#FEF9C3] shadow-lg pointer-events-none">
            Tap a glowing pocket to call your 8-ball shot
          </div>
        )}

        {/* Replay indicator */}
        {hud?.isReplaying && (
          <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-[#D4AF5A] text-[#17201C] text-xs font-bold shadow-lg">
            SLOW-MO REPLAY ({hud.replaySpeed}×)
          </div>
        )}

        {/* Main Menu Overlay */}
        {isMenu && !isOnlinePlaying && (
          <div className="absolute inset-0 bg-black/52 backdrop-blur-[2px] flex items-center justify-center p-4 z-10">
            <div className="w-full max-w-md bg-[#16201B]/95 border border-[#C9A255]/45 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
              <div className="text-center space-y-1">
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7EDD4]">
                  8-Ball Pool
                </h1>
                <p className="text-xs text-[#C8B894]">
                  240 Hz rigid-body physics · Full spin & English · WPA/BCA rules
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    engineRef.current?.startLocalMatch('ai', [
                      user.displayName?.split(' ')[0] || 'You',
                      `AI (${settings.difficulty.toUpperCase()})`,
                    ])
                  }
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#0F5A3E] hover:bg-[#136E4C] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Bot className="w-4 h-4" />
                    Play vs AI
                  </span>
                  <span className="text-xs font-mono opacity-80 capitalize">{settings.difficulty}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLocalSetupOpen(true)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[#F5EFE0] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Users className="w-4 h-4" />
                    Local Multiplayer
                  </span>
                  <span className="text-xs opacity-70">2 Players</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlineMenuOpen(true)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[#F5EFE0] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Target className="w-4 h-4" />
                    Online Multiplayer
                  </span>
                  <span className="text-xs opacity-70">
                    {openRooms.length > 0 ? `${openRooms.length} open` : 'Host / Join'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    engineRef.current?.startLocalMatch('practice', [
                      user.displayName?.split(' ')[0] || 'You',
                      'Practice',
                    ])
                  }
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#27332C] hover:bg-[#314037] border border-[#D4AF5A]/30 text-[#F3E5C5] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="w-4 h-4" />
                    Single Player Practice
                  </span>
                  <span className="text-xs opacity-70">Undo · Move Balls</span>
                </button>
              </div>

              <div className="flex items-center justify-center gap-4 pt-1 text-xs text-[#C8B894]">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  How to Play
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Results Modal */}
        {hud?.phase === 'GameOver' && (
          <div className="absolute inset-0 bg-black/62 backdrop-blur-[2px] flex items-center justify-center p-4 z-20">
            <div className="w-full max-w-md bg-[#16201B] border-2 border-[#D4AF5A]/70 rounded-2xl p-6 shadow-2xl space-y-5 text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#D4AF5A]/20 text-[#F6D88B] mx-auto">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#FAF3E1]">
                  {hud.mode === 'local' ? `${winnerName} Wins!` : isWinLocal ? 'Victory!' : `${winnerName} Wins`}
                </h2>
                <p className="text-sm text-[#D6C5A2] mt-1">{hud.ruleState.winReason}</p>
              </div>

              {/* Match stats grid */}
              <div className="grid grid-cols-2 gap-3 text-left bg-black/25 rounded-xl p-3.5 border border-white/10 text-xs">
                {[p1Id, p2Id].map((pid) => {
                  const st = hud.ruleState.stats[pid] ?? { shots: 0, pots: 0, fouls: 0, successfulShots: 0 };
                  const acc = st.shots > 0 ? Math.round((st.successfulShots / st.shots) * 100) : 0;
                  return (
                    <div key={pid} className="space-y-1">
                      <p className="font-semibold text-[#F6D88B] truncate">{hud.playerNames[pid]}</p>
                      <p className="text-[#D8CEBA]">Balls pocketed: <strong>{st.pots}</strong></p>
                      <p className="text-[#D8CEBA]">Shots: <strong>{st.shots}</strong></p>
                      <p className="text-[#D8CEBA]">Fouls: <strong>{st.fouls}</strong></p>
                      <p className="text-[#D8CEBA]">Accuracy: <strong>{acc}%</strong></p>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs font-mono text-[#BFA97E]">
                Duration: {formatDuration(hud.matchDurationSeconds)}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {hud.hasReplay && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startReplay(0.45)}
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#FAF3E1] cursor-pointer"
                  >
                    Replay Last Shot
                  </button>
                )}
                {hud.mode !== 'online' ? (
                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.startLocalMatch(
                        hud.mode === 'ai' ? 'ai' : hud.mode === 'local' ? 'local' : 'practice',
                        [p1Name, p2Name],
                      )
                    }
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F5A3E] hover:bg-[#136E4C] text-white text-sm font-semibold cursor-pointer"
                  >
                    Rematch
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onBack}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F5A3E] hover:bg-[#136E4C] text-white text-sm font-semibold cursor-pointer"
                  >
                    Back to Lobby
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Bottom Controls Dock (hidden on main menu) */}
      {!isMenu && hud && (
        <footer className="shrink-0 bg-[#141D18]/96 border-t border-[#C9A255]/25 px-3 py-2 flex flex-wrap items-center justify-between gap-3 z-20">
          {/* Left: Spin Selector + Power Meter */}
          <div className="flex items-center gap-3">
            <SpinSelector
              spinX={hud.spinX}
              spinY={hud.spinY}
              onChange={(sx, sy) => engineRef.current?.setSpin(sx, sy)}
              onReset={() => engineRef.current?.resetSpin()}
              disabled={!hud.isMyTurn || hud.phase === 'BallsMoving' || hud.phase === 'Shooting'}
              size={54}
            />

            <div className="flex flex-col gap-1 w-32 sm:w-44">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#E9D9B8]">
                <span>Power</span>
                <span className="font-mono text-[#F6D88B]">{Math.round(hud.power * 100)}%</span>
              </div>
              <input
                type="range"
                min={8}
                max={100}
                value={Math.round(hud.power * 100)}
                onChange={(e) => engineRef.current?.setPower(Number(e.target.value) / 100)}
                disabled={!hud.isMyTurn || hud.phase === 'BallsMoving' || hud.phase === 'Shooting'}
                className="w-full accent-[#D4AF5A] cursor-pointer"
              />
            </div>

            {/* Fine-aim buttons */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => engineRef.current?.nudgeAim(0.008 * settings.aimSensitivity)}
                disabled={!hud.isMyTurn || hud.phase === 'BallsMoving' || hud.phase === 'Shooting'}
                title="Fine aim left"
                className="w-7 h-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40 text-sm font-bold cursor-pointer"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.nudgeAim(-0.008 * settings.aimSensitivity)}
                disabled={!hud.isMyTurn || hud.phase === 'BallsMoving' || hud.phase === 'Shooting'}
                title="Fine aim right"
                className="w-7 h-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40 text-sm font-bold cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>

          {/* Middle: Practice tools & zoom */}
          <div className="flex items-center gap-1.5">
            {hud.mode === 'practice' && (
              <>
                <button
                  type="button"
                  onClick={() => engineRef.current?.undoPracticeShot()}
                  disabled={!hud.canUndo}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-xs font-medium cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() =>
                    engineRef.current?.startLocalMatch('practice', [p1Name, 'Practice'])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => updateSetting('practiceShowTrajectory', !settings.practiceShowTrajectory)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    settings.practiceShowTrajectory
                      ? 'bg-[#D4AF5A]/25 text-[#F6D88B] border border-[#D4AF5A]/45'
                      : 'bg-white/10 text-[#C8B894]'
                  }`}
                >
                  Guide {settings.practiceShowTrajectory ? 'On' : 'Off'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => engineRef.current?.setZoom(hud.zoom - 0.15)}
              title="Zoom out"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#E9D9B8] cursor-pointer hidden sm:inline-flex"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.setZoom(hud.zoom + 0.15)}
              title="Zoom in"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#E9D9B8] cursor-pointer hidden sm:inline-flex"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right: Shoot action */}
          <button
            type="button"
            disabled={
              !hud.isMyTurn ||
              hud.aiThinking ||
              hud.isReplaying ||
              (hud.phase !== 'Aiming' && hud.phase !== 'Breaking' && hud.phase !== 'BallInHand')
            }
            onClick={() => engineRef.current?.fireCurrentShot()}
            className="px-6 py-2.5 rounded-xl bg-[#D4AF5A] hover:bg-[#E2C273] active:scale-95 disabled:opacity-40 text-[#141D18] text-sm font-bold tracking-wide shadow-lg transition-all cursor-pointer"
          >
            {hud.aiThinking
              ? 'AI Thinking…'
              : hud.phase === 'BallsMoving' || hud.phase === 'Shooting'
                ? 'Rolling…'
                : !hud.isMyTurn
                  ? 'Opponent Turn'
                  : hud.ruleState.isBreak
                    ? 'BREAK'
                    : 'SHOOT'}
          </button>
        </footer>
      )}

      {/* Local Multiplayer Setup Modal */}
      {localSetupOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setLocalSetupOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#16201B] border border-[#C9A255]/50 rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">Local Multiplayer</h2>
              <button type="button" onClick={() => setLocalSetupOpen(false)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block text-xs text-[#D6C5A2]">
                Player 1
                <input
                  value={localNames[0]}
                  onChange={(e) => setLocalNames([e.target.value, localNames[1]])}
                  maxLength={24}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-[#D6C5A2]">
                Player 2
                <input
                  value={localNames[1]}
                  onChange={(e) => setLocalNames([localNames[0], e.target.value])}
                  maxLength={24}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-sm text-white"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalSetupOpen(false);
                engineRef.current?.startLocalMatch('local', [
                  localNames[0].trim() || 'Player 1',
                  localNames[1].trim() || 'Player 2',
                ]);
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F5A3E] hover:bg-[#136E4C] text-white text-sm font-semibold cursor-pointer"
            >
              Start Match
            </button>
          </div>
        </div>
      )}

      {/* Online Multiplayer Lobby Modal */}
      {onlineMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setOnlineMenuOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#16201B] border border-[#C9A255]/50 rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">Online Pool Tables</h2>
              <button type="button" onClick={() => setOnlineMenuOpen(false)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={creatingRoom}
                onClick={() => {
                  setOnlineMenuOpen(false);
                  onCreateRoom({ maxPlayers: 2, visibility: 'public' });
                }}
                className="flex-1 py-2.5 rounded-lg bg-[#0F5A3E] hover:bg-[#136E4C] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingRoom ? 'Creating…' : 'Host Public Table'}
              </button>
              <button
                type="button"
                disabled={creatingRoom}
                onClick={() => {
                  setOnlineMenuOpen(false);
                  onCreateRoom({ maxPlayers: 2, visibility: 'invite' });
                }}
                className="flex-1 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Host Invite Table
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter room code"
                className="flex-1 px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-sm font-mono uppercase text-white"
              />
              <button
                type="button"
                disabled={!roomCodeInput.trim()}
                onClick={() => {
                  const code = roomCodeInput.trim();
                  setOnlineMenuOpen(false);
                  onJoinRoom(code);
                }}
                className="px-4 py-2 rounded-lg bg-[#D4AF5A] text-[#141D18] text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Join
              </button>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              <p className="text-[11px] uppercase tracking-wider text-[#BFA97E]">Open public tables</p>
              {openRooms.length === 0 ? (
                <p className="text-xs text-[#A5B1AA] py-3 text-center">No open Pool tables yet — host the first one!</p>
              ) : (
                openRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-black/25 border border-white/10 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#FAF3E1]">{r.hostName}</p>
                      <p className="font-mono text-[10px] text-[#BFA97E]">{r.id}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlineMenuOpen(false);
                        onJoinRoom(r.id);
                      }}
                      className="px-3 py-1 rounded-md bg-[#0F5A3E] hover:bg-[#136E4C] text-white font-semibold cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[#16201B] border border-[#C9A255]/50 rounded-2xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Pool Settings</h2>
              <button type="button" onClick={() => setSettingsOpen(false)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Table Theme */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#E9D9B8]">Table Theme</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TABLE_THEME_LIST.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => updateSetting('theme', theme.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      settings.theme === theme.id
                        ? 'border-[#D4AF5A] bg-[#D4AF5A]/15 text-white'
                        : 'border-white/10 bg-black/20 text-[#CFC5AE]'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full border border-white/30 shrink-0" style={{ backgroundColor: theme.feltCenter }} />
                    {theme.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Difficulty */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">AI Difficulty</span>
                <select
                  value={settings.difficulty}
                  onChange={(e) => updateSetting('difficulty', e.target.value as PoolSettings['difficulty'])}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>

              {/* Aim Assist */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">Aiming Assistance</span>
                <select
                  value={settings.assistLevel}
                  onChange={(e) => updateSetting('assistLevel', e.target.value as PoolSettings['assistLevel'])}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value="beginner">Beginner (Full path & ghost ball)</option>
                  <option value="intermediate">Intermediate (Short guides)</option>
                  <option value="expert">Expert (Cue line only)</option>
                </select>
              </label>

              {/* Ruleset */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">Rules Profile</span>
                <select
                  value={settings.ruleProfile}
                  onChange={(e) => updateSetting('ruleProfile', e.target.value as PoolSettings['ruleProfile'])}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value="wpa">WPA / BCA Standard</option>
                  <option value="bar">Casual Bar Rules</option>
                </select>
              </label>

              {/* Shot Clock */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">Shot Clock</span>
                <select
                  value={settings.shotClockSeconds}
                  onChange={(e) => updateSetting('shotClockSeconds', Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value={0}>Off</option>
                  <option value={30}>30 seconds</option>
                  <option value={45}>45 seconds</option>
                  <option value={60}>60 seconds</option>
                </select>
              </label>

              {/* Graphics */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">Graphics Quality</span>
                <select
                  value={settings.graphicsQuality}
                  onChange={(e) => updateSetting('graphicsQuality', e.target.value as PoolSettings['graphicsQuality'])}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value="high">High (Felt grain, lamp sheen, trails)</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low (Performance)</option>
                </select>
              </label>

              {/* Camera */}
              <label className="text-xs space-y-1">
                <span className="text-[#E9D9B8] font-semibold">Camera Mode</span>
                <select
                  value={settings.cameraMode}
                  onChange={(e) => updateSetting('cameraMode', e.target.value as PoolSettings['cameraMode'])}
                  className="w-full px-3 py-2 rounded-lg bg-black/35 border border-white/15 text-white"
                >
                  <option value="top-down">Top-Down (Accurate Aim)</option>
                  <option value="angled">Angled Perspective</option>
                </select>
              </label>
            </div>

            {/* Volume & Sensitivity sliders */}
            <div className="space-y-3 pt-1">
              <label className="flex items-center justify-between gap-4 text-xs">
                <span className="text-[#E9D9B8] w-28">Master Volume</span>
                <input type="range" min={0} max={100} value={Math.round(settings.masterVolume * 100)} onChange={(e) => updateSetting('masterVolume', Number(e.target.value) / 100)} className="flex-1 accent-[#D4AF5A]" />
                <span className="font-mono w-9 text-right">{Math.round(settings.masterVolume * 100)}%</span>
              </label>
              <label className="flex items-center justify-between gap-4 text-xs">
                <span className="text-[#E9D9B8] w-28">SFX Volume</span>
                <input type="range" min={0} max={100} value={Math.round(settings.sfxVolume * 100)} onChange={(e) => updateSetting('sfxVolume', Number(e.target.value) / 100)} className="flex-1 accent-[#D4AF5A]" />
                <span className="font-mono w-9 text-right">{Math.round(settings.sfxVolume * 100)}%</span>
              </label>
              <label className="flex items-center justify-between gap-4 text-xs">
                <span className="text-[#E9D9B8] w-28">Ambient Music</span>
                <input type="range" min={0} max={100} value={Math.round(settings.musicVolume * 100)} onChange={(e) => updateSetting('musicVolume', Number(e.target.value) / 100)} className="flex-1 accent-[#D4AF5A]" />
                <span className="font-mono w-9 text-right">{Math.round(settings.musicVolume * 100)}%</span>
              </label>
              <label className="flex items-center justify-between gap-4 text-xs">
                <span className="text-[#E9D9B8] w-28">Aim Sensitivity</span>
                <input type="range" min={40} max={180} value={Math.round(settings.aimSensitivity * 100)} onChange={(e) => updateSetting('aimSensitivity', Number(e.target.value) / 100)} className="flex-1 accent-[#D4AF5A]" />
                <span className="font-mono w-9 text-right">{settings.aimSensitivity.toFixed(1)}×</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* How to Play Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#16201B] border border-[#C9A255]/50 rounded-2xl p-6 space-y-4 shadow-2xl text-sm text-[#E2D8C3]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-white">How to Play 8-Ball</h2>
              <button type="button" onClick={() => setHelpOpen(false)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="space-y-2 list-disc pl-5 text-xs leading-relaxed">
              <li><strong>Aim:</strong> Click or drag anywhere on the felt. Use the <strong>‹ ›</strong> buttons, Arrow keys, or mouse wheel for fine control.</li>
              <li><strong>Spin / English:</strong> Drag the red dot on the cue-ball diagram to apply topspin (follow), backspin (draw), or side English.</li>
              <li><strong>Power & Shoot:</strong> Adjust the power bar, then tap <strong>SHOOT</strong> (or press <strong>Space</strong>).</li>
              <li><strong>Ball in Hand:</strong> Drag the white cue ball directly to any spot inside the highlighted region.</li>
              <li><strong>8-Ball Rules:</strong> Table stays open after the break. Claim Solids (1–7) or Stripes (9–15), clear your group, then tap a glowing pocket to call your 8-ball shot.</li>
              <li><strong>Practice Mode:</strong> Drag any ball to set up drills, undo shots, toggle trajectory guides, and watch slow-motion replays (<strong>R</strong>).</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
