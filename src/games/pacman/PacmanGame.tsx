import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ChevronLeft,
  Cookie,
  Crown,
  Gamepad2,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Star,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PacmanEngine } from './engine';
import {
  ADVENTURE_LEVELS,
  getAdventureLevel,
  getLevelsForWorld,
  WORLD_ORDER,
  WORLD_THEMES,
} from './levels';
import {
  loadAdventureProgress,
  loadPacmanHighScores,
  loadPacmanLocalStats,
  loadPacmanSettings,
  recordAdventureLevelClear,
  savePacmanHighScore,
  savePacmanSettings,
  setLastPacmanMode,
  updatePacmanLocalStats,
} from './storage';
import {
  BONUS_FOOD_CATALOG,
  CAT_META,
  DEFAULT_CHEESE_CAMERA_SETTINGS,
  getCheeseLevelDisplayName,
  GHOST_ORDER,
  STARTING_LIVES,
  type CardinalDirection,
  type CheeseCameraSettings,
  type PacmanAdventureProgress,
  type PacmanHighScore,
  type PacmanHudSnapshot,
  type PacmanLocalStats,
  type PacmanSettings,
  type WorldId,
} from './types';
import {
  CheeseOrCatScene,
  type CheeseOverlayFrame,
} from './three/CheeseOrCatScene';
import { getLevelTheme3D } from './three/themes3d';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface PacmanGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'levels' | 'settings' | 'highscores' | 'howtoplay';

function CheeseIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M3 16.5L12.5 5L21 10.5V18.5C21 19.3 20.3 20 19.5 20H4.5C3.7 20 3 19.3 3 18.5V16.5Z"
        fill="#FACC15"
        stroke="#B45309"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="8.5" cy="16" r="1.6" fill="#D97706" />
      <circle cx="14.2" cy="13.8" r="2.1" fill="#D97706" />
      <circle cx="18" cy="16.5" r="1.2" fill="#D97706" />
      <path d="M4.2 15.6L12.2 6.5L19.4 10.9" stroke="#FEF08A" strokeWidth="1.1" fill="none" />
    </svg>
  );
}

function MouseLifeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="7" cy="7.5" r="4.2" fill="#9CA3AF" stroke="#374151" strokeWidth="1" />
      <circle cx="7" cy="7.5" r="2.3" fill="#F9A8D4" />
      <circle cx="17" cy="7.5" r="4.2" fill="#9CA3AF" stroke="#374151" strokeWidth="1" />
      <circle cx="17" cy="7.5" r="2.3" fill="#F9A8D4" />
      <ellipse cx="12" cy="13.5" rx="6.2" ry="5.6" fill="#A8A29E" stroke="#374151" strokeWidth="1" />
      <circle cx="9.8" cy="12.2" r="1.1" fill="#111827" />
      <circle cx="14.2" cy="12.2" r="1.1" fill="#111827" />
      <circle cx="12" cy="15.3" r="1.5" fill="#F472B6" />
    </svg>
  );
}

function SourCandyIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <polygon points="2,8 7,12 2,16" fill="#22D3EE" />
      <polygon points="22,8 17,12 22,16" fill="#22D3EE" />
      <circle cx="12" cy="12" r="6.2" fill="#A3E635" stroke="#365314" strokeWidth="1.2" />
      <circle cx="10.2" cy="10.2" r="1.6" fill="#ECFCCB" opacity="0.9" />
    </svg>
  );
}

export function PacmanGame({ user, onBack }: PacmanGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneMountRef = useRef<HTMLDivElement>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PacmanEngine | null>(null);
  const sceneRef = useRef<CheeseOrCatScene | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [settings, setSettings] = useState<PacmanSettings>(() => loadPacmanSettings());
  const [adventure, setAdventure] = useState<PacmanAdventureProgress>(() => loadAdventureProgress());
  const [selectedWorld, setSelectedWorld] = useState<WorldId>(() => {
    const unlocked = loadAdventureProgress().unlockedLevel;
    return getAdventureLevel(unlocked).worldId;
  });
  const [highScores, setHighScores] = useState<PacmanHighScore[]>(() => loadPacmanHighScores());
  const [localStats, setLocalStats] = useState<PacmanLocalStats>(() => loadPacmanLocalStats());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [overlay, setOverlay] = useState<CheeseOverlayFrame>({
    popups: [],
    catWarnings: [],
    nearestCatDanger: 0,
    powerPulse: 0,
    themeMood: 'bright',
    styleName: 'Cheese Castle',
    highContrastHud: false,
  });

  const initialLevelDef = useMemo(
    () => getAdventureLevel(adventure.unlockedLevel),
    [adventure.unlockedLevel],
  );

  const [hud, setHud] = useState<PacmanHudSnapshot>({
    state: 'MAIN_MENU',
    mode: 'ADVENTURE',
    score: 0,
    highScore: loadPacmanLocalStats().highestScore,
    level: initialLevelDef.id,
    levelName: getCheeseLevelDisplayName(initialLevelDef.id, initialLevelDef.name),
    worldId: initialLevelDef.worldId,
    worldName: WORLD_THEMES[initialLevelDef.worldId].name,
    mechanic: initialLevelDef.mechanic,
    lives: STARTING_LIVES,
    pelletsRemaining: 0,
    totalPellets: 0,
    mazeName: getCheeseLevelDisplayName(initialLevelDef.id, initialLevelDef.name),
    frightenedRemaining: 0,
    frightenedDuration: 8,
    ghostMode: 'SCATTER',
    collectedFruits: [],
    muted: loadPacmanSettings().muted,
    summary: null,
    levelClear: null,
    activeFruits: [],
    extraLifeAwarded: false,
    comboCount: 0,
    comboMultiplier: 1,
    comboRemaining: 0,
    challengeKind: 'NONE',
    challengeFruitsCollected: 0,
    challengeFruitsTarget: 0,
    challengeTimerRemaining: null,
    challengePhase: 'NONE',
    activePowerUps: [],
    hintMessage: null,
    movingWallsPhase: 'NONE',
  });

  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        setCloudLeaders(
          [...rows]
            .filter((r) => (r.pacmanBest ?? 0) > 0)
            .sort((a, b) => (b.pacmanBest ?? 0) - (a.pacmanBest ?? 0))
            .slice(0, 10),
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const canvas = hiddenCanvasRef.current;
    const mount = sceneMountRef.current;
    if (!canvas || !mount) return;

    const initialSettings = loadPacmanSettings();
    const initialStats = loadPacmanLocalStats();
    const initialAdv = loadAdventureProgress();

    const engine = new PacmanEngine(canvas, initialSettings, initialStats.highestScore, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onAdventureLevelClear: (summary) => {
        const updatedAdv = recordAdventureLevelClear(
          summary.level,
          summary.score,
          summary.stars,
          summary.fruitsCollected,
        );
        setAdventure(updatedAdv);
        if (summary.score > 0) {
          setHighScores(
            savePacmanHighScore({
              playerName: user.displayName || 'Player',
              score: summary.score,
              level: summary.level,
              mode: 'ADVENTURE',
            }),
          );
        }
      },
      onGameOver: (summary) => {
        const nextStats = updatePacmanLocalStats({
          score: summary.score,
          level: summary.level,
          pelletsCollected: summary.pelletsCollected,
          ghostsEaten: summary.ghostsEaten,
          fruitsCollected: summary.fruitsCollected,
        });
        setLocalStats(nextStats);
        if (summary.score > 0) {
          const nextScores = savePacmanHighScore({
            playerName: user.displayName || 'Player',
            score: summary.score,
            level: summary.level,
            mode: summary.mode,
          });
          setHighScores(nextScores);
        }
        recordMatchResult({
          user,
          gameType: 'pacman',
          mode: 'solo',
          difficulty: `Level ${summary.level}`,
          opponentName: summary.mode === 'CLASSIC' ? 'Classic Cats' : 'Adventure Cats',
          result: summary.score > 0 ? 'win' : 'draw',
          scoreLabel: `${summary.score.toLocaleString()} pts`,
          pacmanScore: summary.score,
        }).then(() => {
          fetchLeaderboard()
            .then((rows) => {
              setCloudLeaders(
                [...rows]
                  .filter((r) => (r.pacmanBest ?? 0) > 0)
                  .sort((a, b) => (b.pacmanBest ?? 0) - (a.pacmanBest ?? 0))
                  .slice(0, 10),
              );
            })
            .catch(() => {});
        }).catch(() => {});
      },
    });
    engine.setExternalRenderer(true);
    engineRef.current = engine;
    engine.previewMenuLevel(initialAdv.unlockedLevel);
    engine.startLoop();

    const scene3d = new CheeseOrCatScene(
      mount,
      () => engine.getRenderSnapshot(),
      (frame) => setOverlay(frame),
    );
    sceneRef.current = scene3d;

    const sendScreenDir = (dir: CardinalDirection) => {
      const mapped = scene3d.mapScreenDirectionToMaze(dir);
      engine.setDirectionInput(mapped);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        engine.togglePause();
        return;
      }
      if (e.code === 'Enter') {
        const cur = engine.getState();
        if (cur === 'MAIN_MENU') {
          const latest = loadAdventureProgress().unlockedLevel;
          setLastPacmanMode('ADVENTURE');
          engine.startAdventureLevel(latest, false);
          return;
        }
        if (cur === 'GAME_OVER') {
          engine.startNewGame();
          return;
        }
        if (cur === 'LEVEL_COMPLETE' && engine.getMode() === 'ADVENTURE') {
          engine.startNextAdventureLevel();
          return;
        }
      }

      let dir: CardinalDirection | null = null;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') dir = 'UP';
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') dir = 'DOWN';
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') dir = 'LEFT';
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') dir = 'RIGHT';
      if (dir) sendScreenDir(dir);
    };

    const onBlur = () => engine.pauseIfActive();
    const onVisibility = () => {
      if (document.hidden) engine.pauseIfActive();
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFsChange);
      scene3d.dispose();
      sceneRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    savePacmanSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  const cameraSettings: CheeseCameraSettings = settings.camera ?? DEFAULT_CHEESE_CAMERA_SETTINGS;

  function updateSetting<K extends keyof PacmanSettings>(key: K, value: PacmanSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function updateCameraSetting<K extends keyof CheeseCameraSettings>(
    key: K,
    value: CheeseCameraSettings[K],
  ) {
    setSettings((prev) => ({
      ...prev,
      camera: {
        ...DEFAULT_CHEESE_CAMERA_SETTINGS,
        ...(prev.camera ?? {}),
        [key]: value,
      },
    }));
  }

  function sendDirection(dir: CardinalDirection) {
    const mapped = sceneRef.current?.mapScreenDirectionToMaze(dir) ?? dir;
    engineRef.current?.setDirectionInput(mapped);
  }

  function handlePlayAdventure(levelId?: number) {
    const target = levelId ?? adventure.unlockedLevel;
    setLastPacmanMode('ADVENTURE');
    setModal(null);
    engineRef.current?.startAdventureLevel(target, false);
  }

  function handlePlayClassic() {
    setLastPacmanMode('CLASSIC');
    setModal(null);
    engineRef.current?.startClassicGame();
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.hypot(dx, dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      sendDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      sendDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  }

  function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  const collectedCount = Math.max(0, hud.totalPellets - hud.pelletsRemaining);
  const progressPct =
    hud.totalPellets > 0 ? Math.round((collectedCount / hud.totalPellets) * 100) : 0;

  // High-contrast solid HUD palette for Levels 9 & 10 (NO backdrop-blur over WebGL!)
  const hudPanelClass = overlay.highContrastHud
    ? 'bg-[#070B18]/94 border-amber-300/60 text-amber-50 shadow-xl'
    : 'bg-[#1F1610]/88 border-amber-400/45 text-amber-50 shadow-lg';

  const isPlaying = hud.state === 'PLAYING' || hud.state === 'READY' || hud.state === 'DYING';
  const powerPct =
    hud.frightenedDuration > 0
      ? Math.max(0, Math.min(100, (hud.frightenedRemaining / hud.frightenedDuration) * 100))
      : 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[calc(100vh-4.5rem)] min-h-[560px] max-h-[920px] overflow-hidden bg-[#121622] select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Hidden 2D canvas feeding existing PacmanEngine untouched */}
      <canvas ref={hiddenCanvasRef} className="hidden" aria-hidden="true" />

      {/* Full-bleed Three.js 3D Viewport */}
      <div ref={sceneMountRef} className="absolute inset-0 w-full h-full" />

      {/* Brief lime energy pulse vignette when collecting Super Sour candy */}
      {overlay.powerPulse > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 border-8 border-lime-300/80"
          style={{
            opacity: overlay.powerPulse * 0.75,
            boxShadow: 'inset 0 0 80px rgba(163, 230, 53, 0.55)',
          }}
        />
      )}

      {/* Subtle off-light Cat Warning Indicators (Levels 9 & 10) */}
      {overlay.catWarnings.map((w) => (
        <div
          key={w.id}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1 rounded-full bg-rose-950/90 border border-rose-400/80 px-2 py-0.5 text-[10px] font-bold text-rose-100"
          style={{ left: w.x, top: w.y, opacity: Math.min(1, w.intensity + 0.15) }}
        >
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: CAT_META[w.id].eyeColor }}
          />
          {CAT_META[w.id].name}
        </div>
      ))}

      {/* Projected 3D-to-screen Score Popups */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {overlay.popups.map((p) => (
          <div
            key={p.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 font-extrabold tracking-wide whitespace-nowrap"
            style={{
              left: p.x,
              top: p.y,
              color: p.color,
              opacity: p.alpha,
              transform: `translate(-50%, -50%) scale(${p.scale})`,
              textShadow: '0 2px 6px rgba(0,0,0,0.92), 0 0 2px #000',
              fontSize: p.isGhostBonus ? '1.1rem' : '0.9rem',
            }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* ==================== TOP FLOATING HUD ==================== */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        {/* TOP LEFT: Score + Cheese Icon */}
        <div
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-3.5 py-2 ${hudPanelClass}`}
        >
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 transition cursor-pointer"
            title="Back to Classicers"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <CheeseIcon className="w-7 h-7 shrink-0" />
          <div>
            <div className="text-[10px] uppercase tracking-widest text-amber-300/90 font-semibold">
              Score
            </div>
            <div className="text-xl font-black tabular-nums leading-none text-amber-50">
              {hud.score.toLocaleString()}
            </div>
            <div className="text-[10px] text-amber-200/75 tabular-nums mt-0.5">
              Best: {hud.highScore.toLocaleString()}
            </div>
          </div>
          {hud.comboMultiplier > 1 && (
            <div className="ml-1 rounded-lg bg-amber-400 text-[#1F1610] px-2 py-0.5 text-xs font-black tabular-nums">
              {hud.comboMultiplier}×
            </div>
          )}
        </div>

        {/* TOP CENTER: Level Name, # & Cheese Progress */}
        <div
          className={`pointer-events-auto flex flex-col items-center rounded-2xl border px-4 py-1.5 min-w-[200px] ${hudPanelClass}`}
        >
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-amber-300 font-bold">
            {overlay.themeMood === 'twilight' && <Sunset className="w-3.5 h-3.5 text-orange-400" />}
            {overlay.themeMood === 'night' && <Moon className="w-3.5 h-3.5 text-sky-300" />}
            <span>
              Level {hud.level} · {overlay.styleName}
            </span>
          </div>
          <div className="text-sm sm:text-base font-black text-white leading-tight mt-0.5">
            {hud.levelName}
          </div>
          {hud.totalPellets > 0 && (
            <div className="w-full mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[10px] font-bold tabular-nums text-amber-200">
                {collectedCount}/{hud.totalPellets}
              </span>
            </div>
          )}
        </div>

        {/* TOP RIGHT: Mouse Lives + Controls */}
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-2xl border px-3 py-2 ${hudPanelClass}`}
        >
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-white/15" aria-label="Lives">
            {Array.from({ length: Math.max(0, hud.lives) }).map((_, i) => (
              <MouseLifeIcon key={i} className="w-6 h-6" />
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              updateCameraSetting(
                'viewMode',
                cameraSettings.viewMode === 'chase' ? 'overview' : 'chase',
              )
            }
            className="flex h-8 px-2 items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-amber-100 transition cursor-pointer"
            title="Toggle Camera View"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {cameraSettings.viewMode === 'chase' ? 'Chase' : 'Top'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => updateSetting('muted', !settings.muted)}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 transition cursor-pointer"
            title={settings.muted ? 'Unmute' : 'Mute'}
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 transition cursor-pointer"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          {isPlaying && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1F1610] transition cursor-pointer"
              title="Pause"
            >
              <Pause className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 transition cursor-pointer"
            title="Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ==================== BOTTOM POWER-UP & STATUS BAR ==================== */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        {hud.frightenedRemaining > 0 && (
          <div
            className={`flex items-center gap-2.5 rounded-2xl border border-lime-400/80 px-4 py-2 ${hudPanelClass}`}
          >
            <SourCandyIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-[140px]">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-lime-300">
                <span>SUPER SOUR!</span>
                <span className="tabular-nums">{hud.frightenedRemaining.toFixed(1)}s</span>
              </div>
              <div className="h-2 mt-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    hud.frightenedRemaining < 2.2 ? 'bg-rose-400' : 'bg-lime-400'
                  }`}
                  style={{ width: `${powerPct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {hud.activePowerUps.length > 0 && (
          <div className="flex items-center gap-1.5">
            {hud.activePowerUps.map((p) => (
              <div
                key={p.type}
                className="rounded-xl border border-white/25 bg-[#121622]/90 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums"
              >
                <span style={{ color: p.color }}>{p.shortLabel}</span> {Math.ceil(p.remaining)}s
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Optional On-Screen D-Pad */}
      {settings.showDPad && hud.state === 'PLAYING' && (
        <div className="absolute bottom-5 right-5 z-20 grid grid-cols-3 gap-1.5">
          <div />
          <button
            type="button"
            onClick={() => sendDirection('UP')}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1F1610]/85 border border-amber-400/50 text-amber-100 active:scale-95 cursor-pointer"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => sendDirection('LEFT')}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1F1610]/85 border border-amber-400/50 text-amber-100 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => sendDirection('DOWN')}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1F1610]/85 border border-amber-400/50 text-amber-100 active:scale-95 cursor-pointer"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => sendDirection('RIGHT')}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1F1610]/85 border border-amber-400/50 text-amber-100 active:scale-95 cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* ==================== READY BANNER ==================== */}
      {hud.state === 'READY' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="rounded-3xl border-2 border-amber-400 bg-[#1B130D]/92 px-8 py-4 text-center shadow-2xl">
            <div className="text-xs uppercase tracking-[0.25em] text-amber-300 font-bold">
              Level {hud.level} · {hud.levelName}
            </div>
            <div className="text-3xl font-black text-amber-50 mt-1">READY!</div>
          </div>
        </div>
      )}

      {/* ==================== MAIN MENU OVERLAY ==================== */}
      {hud.state === 'MAIN_MENU' && modal === null && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto max-w-md w-full rounded-3xl border-2 border-amber-400/70 bg-[#1B130D]/90 px-6 py-7 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2 mb-2">
              <CheeseIcon className="w-9 h-9" />
              <SourCandyIcon className="w-8 h-8" />
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-amber-300 drop-shadow">
              CHEESE OR CAT
            </h1>
            <p className="text-sm sm:text-base font-medium text-amber-100/90 mt-1.5">
              Grab the cheese. Dodge the cats. Own the maze!
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handlePlayAdventure(adventure.unlockedLevel)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#1F1610] font-black text-lg py-3 shadow-lg transition cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Play Level {adventure.unlockedLevel}
              </button>
              <button
                type="button"
                onClick={handlePlayClassic}
                className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold py-2.5 border border-amber-300/30 transition cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
                Classic Run (Lv 1)
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setModal('levels')}
                className="flex flex-col items-center gap-1 rounded-xl bg-white/8 hover:bg-white/18 py-2 text-[11px] font-bold text-amber-100 transition cursor-pointer"
              >
                <Crown className="w-4 h-4 text-amber-300" />
                Levels
              </button>
              <button
                type="button"
                onClick={() => setModal('highscores')}
                className="flex flex-col items-center gap-1 rounded-xl bg-white/8 hover:bg-white/18 py-2 text-[11px] font-bold text-amber-100 transition cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                Scores
              </button>
              <button
                type="button"
                onClick={() => setModal('howtoplay')}
                className="flex flex-col items-center gap-1 rounded-xl bg-white/8 hover:bg-white/18 py-2 text-[11px] font-bold text-amber-100 transition cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-amber-300" />
                Guide
              </button>
              <button
                type="button"
                onClick={() => setModal('settings')}
                className="flex flex-col items-center gap-1 rounded-xl bg-white/8 hover:bg-white/18 py-2 text-[11px] font-bold text-amber-100 transition cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-300" />
                Options
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PAUSED OVERLAY ==================== */}
      {hud.state === 'PAUSED' && modal === null && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-sm rounded-3xl border-2 border-amber-400/70 bg-[#1B130D]/95 p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-black text-amber-300">Paused</h2>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1F1610] font-black py-2.5 cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold py-2.5 cursor-pointer"
              >
                Restart Level
              </button>
              <button
                type="button"
                onClick={() => setModal('settings')}
                className="rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold py-2.5 cursor-pointer"
              >
                Camera & Settings
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="rounded-xl bg-white/5 hover:bg-white/15 text-amber-200/85 font-semibold py-2 cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== LEVEL COMPLETE OVERLAY ==================== */}
      {hud.state === 'LEVEL_COMPLETE' && hud.levelClear && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-amber-400 bg-[#1B130D]/96 p-6 text-center shadow-2xl">
            <div className="text-xs uppercase tracking-[0.22em] text-amber-300 font-bold">
              Level {hud.levelClear.level} Cleared!
            </div>
            <h2 className="text-3xl font-black text-white mt-1">{hud.levelClear.levelName}</h2>
            <div className="flex items-center justify-center gap-2 mt-3">
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-8 h-8 ${
                    s <= hud.levelClear!.stars
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-white/20'
                  }`}
                />
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-white/8 p-2.5">
                <div className="text-[10px] uppercase text-amber-200/70">Score</div>
                <div className="font-black text-amber-300 tabular-nums">
                  {hud.levelClear.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 p-2.5">
                <div className="text-[10px] uppercase text-amber-200/70">Bonus Foods</div>
                <div className="font-black text-white tabular-nums">
                  {hud.levelClear.fruitsCollected}
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              {hud.levelClear.hasNextLevel && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNextAdventureLevel()}
                  className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1F1610] font-black py-3 cursor-pointer"
                >
                  Next Level
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold px-4 py-3 cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER OVERLAY ==================== */}
      {hud.state === 'GAME_OVER' && hud.summary && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-rose-400/70 bg-[#1B130D]/96 p-6 text-center shadow-2xl">
            <h2 className="text-3xl font-black text-amber-200">Caught by the Cats!</h2>
            {hud.summary.isNewBest && (
              <div className="mt-1.5 text-xs font-extrabold uppercase tracking-wider text-lime-300">
                New High Score!
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-xl bg-white/8 p-2.5">
                <div className="text-[10px] uppercase text-amber-200/70">Score</div>
                <div className="font-black text-amber-300 tabular-nums">
                  {hud.summary.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 p-2.5">
                <div className="text-[10px] uppercase text-amber-200/70">Cheese</div>
                <div className="font-black text-white tabular-nums">
                  {hud.summary.pelletsCollected}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 p-2.5">
                <div className="text-[10px] uppercase text-amber-200/70">Cats</div>
                <div className="font-black text-lime-300 tabular-nums">
                  {hud.summary.ghostsEaten}
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1F1610] font-black py-3 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold px-4 py-3 cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: LEVELS ==================== */}
      {modal === 'levels' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border-2 border-amber-400/60 bg-[#1B130D] p-5 text-amber-50 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-amber-300">Select Level</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3">
              {WORLD_ORDER.map((wid) => (
                <button
                  key={wid}
                  type="button"
                  onClick={() => setSelectedWorld(wid)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    selectedWorld === wid
                      ? 'bg-amber-400 text-[#1F1610]'
                      : 'bg-white/10 text-amber-100 hover:bg-white/20'
                  }`}
                >
                  W{wid}: {WORLD_THEMES[wid].name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {getLevelsForWorld(selectedWorld).map((lvl) => {
                const unlocked = lvl.id <= adventure.unlockedLevel;
                const progress = adventure.levels[lvl.id];
                const t3d = getLevelTheme3D(lvl.id, lvl.worldId);
                const displayName = getCheeseLevelDisplayName(lvl.id, lvl.name);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handlePlayAdventure(lvl.id)}
                    className={`flex items-center justify-between rounded-2xl border p-3 text-left transition ${
                      unlocked
                        ? 'border-amber-400/40 bg-white/8 hover:bg-white/15 cursor-pointer'
                        : 'border-white/10 bg-white/5 opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                        <span>Lv {lvl.id}</span>
                        <span>· {t3d.styleName}</span>
                        {t3d.mood === 'twilight' && (
                          <span className="inline-flex items-center gap-0.5 text-orange-300">
                            <Sunset className="w-3 h-3" /> Twilight
                          </span>
                        )}
                        {t3d.mood === 'night' && (
                          <span className="inline-flex items-center gap-0.5 text-sky-300">
                            <Moon className="w-3 h-3" /> Night
                          </span>
                        )}
                      </div>
                      <div className="font-black text-white text-sm mt-0.5">{displayName}</div>
                    </div>
                    {unlocked ? (
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              s <= (progress?.stars ?? 0)
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-white/20'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <Lock className="w-4 h-4 text-white/40" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 text-right">
              <span className="text-[11px] text-amber-200/70">
                Total Levels: {ADVENTURE_LEVELS.length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: SETTINGS (incl. Camera Controls) ==================== */}
      {modal === 'settings' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border-2 border-amber-400/60 bg-[#1B130D] p-5 text-amber-50 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-amber-300">Camera & Settings</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                  Camera View
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateCameraSetting('viewMode', 'chase')}
                    className={`rounded-xl py-2 font-bold cursor-pointer ${
                      cameraSettings.viewMode === 'chase'
                        ? 'bg-amber-400 text-[#1F1610]'
                        : 'bg-white/10 text-amber-100'
                    }`}
                  >
                    3rd-Person Chase
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCameraSetting('viewMode', 'overview')}
                    className={`rounded-xl py-2 font-bold cursor-pointer ${
                      cameraSettings.viewMode === 'overview'
                        ? 'bg-amber-400 text-[#1F1610]'
                        : 'bg-white/10 text-amber-100'
                    }`}
                  >
                    Elevated Overview
                  </button>
                </div>
              </div>

              <label className="block">
                <div className="flex justify-between text-xs mb-1">
                  <span>Camera Distance</span>
                  <span className="tabular-nums">{cameraSettings.distance.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={4.5}
                  max={10.5}
                  step={0.1}
                  value={cameraSettings.distance}
                  onChange={(e) => updateCameraSetting('distance', Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs mb-1">
                  <span>Camera Height</span>
                  <span className="tabular-nums">{cameraSettings.height.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={4.8}
                  max={11.5}
                  step={0.1}
                  value={cameraSettings.height}
                  onChange={(e) => updateCameraSetting('height', Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs mb-1">
                  <span>Camera Smoothing</span>
                  <span className="tabular-nums">{Math.round(cameraSettings.smoothing * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1.0}
                  step={0.05}
                  value={cameraSettings.smoothing}
                  onChange={(e) => updateCameraSetting('smoothing', Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs mb-1">
                  <span>Rotation Follow (0 = fixed north)</span>
                  <span className="tabular-nums">
                    {Math.round(cameraSettings.rotationSpeed * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cameraSettings.rotationSpeed}
                  onChange={(e) => updateCameraSetting('rotationSpeed', Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>

              <div className="border-t border-white/10 pt-3 space-y-2.5">
                <label className="flex items-center justify-between">
                  <span>Sound Effects Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => updateSetting('sfxVolume', Number(e.target.value))}
                    className="w-36 accent-amber-400"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span>Reduced Camera Motion</span>
                  <input
                    type="checkbox"
                    checked={settings.reducedMotion}
                    onChange={(e) => updateSetting('reducedMotion', e.target.checked)}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span>On-Screen D-Pad</span>
                  <input
                    type="checkbox"
                    checked={settings.showDPad}
                    onChange={(e) => updateSetting('showDPad', e.target.checked)}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: HIGH SCORES ==================== */}
      {modal === 'highscores' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border-2 border-amber-400/60 bg-[#1B130D] p-5 text-amber-50 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-amber-300">High Scores</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
              Your Top Runs
            </div>
            <div className="space-y-1.5 mb-4">
              {highScores.length === 0 ? (
                <div className="text-xs text-amber-100/60 py-2">No scores yet. Grab some cheese!</div>
              ) : (
                highScores.slice(0, 5).map((hs, idx) => (
                  <div
                    key={hs.id}
                    className="flex items-center justify-between rounded-xl bg-white/8 px-3 py-2 text-xs"
                  >
                    <span className="font-bold">
                      #{idx + 1} · Lv {hs.level}
                    </span>
                    <span className="font-black text-amber-300 tabular-nums">
                      {hs.score.toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
            {cloudLeaders.length > 0 && (
              <>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                  Global Leaders
                </div>
                <div className="space-y-1.5">
                  {cloudLeaders.slice(0, 5).map((r, idx) => (
                    <div
                      key={r.uid}
                      className="flex items-center justify-between rounded-xl bg-white/8 px-3 py-2 text-xs"
                    >
                      <span className="font-bold truncate pr-2">
                        #{idx + 1} {r.displayName}
                      </span>
                      <span className="font-black text-lime-300 tabular-nums">
                        {(r.pacmanBest ?? 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-amber-200/70 flex justify-between">
              <span>Games: {localStats.totalGamesPlayed}</span>
              <span>Cheese: {localStats.totalPelletsCollected}</span>
              <span>Cats: {localStats.totalGhostsEaten}</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: HOW TO PLAY (Cats & Bonus Foods) ==================== */}
      {modal === 'howtoplay' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl border-2 border-amber-400/60 bg-[#1B130D] p-5 text-amber-50 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-amber-300">How to Play</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-amber-100/90 leading-relaxed mb-4">
              Use Arrow keys, WASD, touch swipes, or the on-screen D-Pad to steer your mouse through
              the 3D maze. Collect every golden cheese wedge, eat <strong>SUPER SOUR!</strong>{' '}
              candies to turn the tables on the cats, and watch your spotlight ahead in Level 9{' '}
              <em>(The Last Light)</em> and Level 10 <em>(Midnight Cheese Run)</em>!
            </p>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
              Meet the 4 Cats
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
              {GHOST_ORDER.map((id) => {
                const cat = CAT_META[id];
                return (
                  <div
                    key={id}
                    className="rounded-xl border border-white/15 bg-white/8 p-2.5 flex items-start gap-2.5"
                  >
                    <span
                      className="w-7 h-7 rounded-full shrink-0 border-2 mt-0.5"
                      style={{ backgroundColor: cat.color, borderColor: cat.eyeColor }}
                    />
                    <div>
                      <div className="text-xs font-black text-white">
                        {cat.name}{' '}
                        <span className="text-[10px] font-semibold text-amber-300">
                          · {cat.role}
                        </span>
                      </div>
                      <div className="text-[11px] text-amber-100/75 leading-snug mt-0.5">
                        {cat.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
              Bonus Foods
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.values(BONUS_FOOD_CATALOG).map((food) => (
                <div
                  key={food.kind}
                  className="rounded-xl border border-white/15 bg-white/8 p-2 text-center"
                >
                  <Cookie className="w-4 h-4 mx-auto mb-1" style={{ color: food.accent }} />
                  <div className="text-[11px] font-bold text-white">{food.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
