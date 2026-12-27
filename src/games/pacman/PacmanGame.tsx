import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PacmanEngine } from './engine';
import {
  loadPacmanHighScores,
  loadPacmanLocalStats,
  loadPacmanSettings,
  savePacmanHighScore,
  savePacmanSettings,
  updatePacmanLocalStats,
} from './storage';
import {
  FRUIT_CATALOG,
  GHOST_META,
  GHOST_ORDER,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  STARTING_LIVES,
  type CardinalDirection,
  type PacmanHighScore,
  type PacmanHudSnapshot,
  type PacmanLocalStats,
  type PacmanSettings,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface PacmanGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'settings' | 'highscores' | 'howtoplay';

export function PacmanGame({ user, onBack }: PacmanGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PacmanEngine | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [settings, setSettings] = useState<PacmanSettings>(() => loadPacmanSettings());
  const [highScores, setHighScores] = useState<PacmanHighScore[]>(() => loadPacmanHighScores());
  const [localStats, setLocalStats] = useState<PacmanLocalStats>(() => loadPacmanLocalStats());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [hud, setHud] = useState<PacmanHudSnapshot>({
    state: 'MAIN_MENU',
    score: 0,
    highScore: loadPacmanLocalStats().highestScore,
    level: 1,
    lives: STARTING_LIVES,
    pelletsRemaining: 0,
    totalPellets: 0,
    mazeName: 'Classic Arcade',
    frightenedRemaining: 0,
    frightenedDuration: 8,
    ghostMode: 'SCATTER',
    collectedFruits: [],
    muted: loadPacmanSettings().muted,
    summary: null,
    activeFruit: null,
    extraLifeAwarded: false,
  });

  // Load synced Tablehouse Pac-Man leaderboard on mount
  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        const sorted = [...rows]
          .filter((r) => (r.pacmanBest ?? 0) > 0)
          .sort((a, b) => (b.pacmanBest ?? 0) - (a.pacmanBest ?? 0))
          .slice(0, 10);
        setCloudLeaders(sorted);
        const topCloud = sorted[0]?.pacmanBest ?? 0;
        if (topCloud > 0) {
          engineRef.current?.setHighScore(topCloud);
        }
      })
      .catch(() => {});
  }, []);

  // Boot PacmanEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialBest = Math.max(
      loadPacmanLocalStats().highestScore,
      loadPacmanHighScores()[0]?.score ?? 0,
    );

    const engine = new PacmanEngine(canvas, settings, initialBest, {
      onHudUpdate: (snap) => setHud(snap),
      onGameOver: (summary) => {
        const playerName = user.displayName || 'Player';
        const nextScores = savePacmanHighScore({
          playerName,
          score: summary.score,
          level: summary.level,
        });
        setHighScores(nextScores);

        const nextStats = updatePacmanLocalStats({
          score: summary.score,
          level: summary.level,
          pelletsCollected: summary.pelletsCollected,
          ghostsEaten: summary.ghostsEaten,
          fruitsCollected: summary.fruitsCollected,
        });
        setLocalStats(nextStats);

        void recordMatchResult({
          user,
          gameType: 'pacman',
          mode: 'solo',
          difficulty: `Level ${summary.level}`,
          opponentName: 'Arcade Cabinet',
          result: summary.level >= 3 ? 'win' : 'loss',
          scoreLabel: `${summary.score.toLocaleString()} pts · Lv ${summary.level}`,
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
        });
      },
    });
    engineRef.current = engine;
    engine.startLoop();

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
        if (cur === 'MAIN_MENU' || cur === 'GAME_OVER') {
          engine.startNewGame();
          return;
        }
      }

      let dir: CardinalDirection | null = null;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') dir = 'UP';
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') dir = 'DOWN';
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') dir = 'LEFT';
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') dir = 'RIGHT';

      if (dir) {
        engine.setDirectionInput(dir);
      }
    };

    const onBlur = () => engine.pauseIfActive();
    const onVisibility = () => {
      if (document.hidden) engine.pauseIfActive();
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onResize = () => engine.setupCanvasResolution();

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFsChange);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push settings into engine + persist locally
  useEffect(() => {
    savePacmanSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  function updateSetting<K extends keyof PacmanSettings>(key: K, value: PacmanSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function handleTouchStart(e: React.TouchEvent<HTMLCanvasElement>) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLCanvasElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const minSwipe = 22;
    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      engineRef.current?.setDirectionInput(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      engineRef.current?.setDirectionInput(dy > 0 ? 'DOWN' : 'UP');
    }
  }

  async function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) await el.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  }

  const maxScoreDisplay = Math.max(
    hud.highScore,
    localStats.highestScore,
    highScores[0]?.score ?? 0,
    cloudLeaders[0]?.pacmanBest ?? 0,
  );

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DED9CD] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#2F3B35] bg-white border border-[#D4CEC1] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Parlor
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] truncate">
              Pac-Man
            </h1>
            <p className="text-xs text-[#5C6963] truncate">
              Single-player arcade · Level {hud.level} ({hud.mazeName})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateSetting('showDPad', !settings.showDPad)}
            aria-label={settings.showDPad ? 'Hide on-screen D-pad' : 'Show on-screen D-pad'}
            title="Toggle on-screen D-pad"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              settings.showDPad
                ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateSetting('muted', !settings.muted)}
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.pauseIfActive();
              setModal('highscores');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-[#D4CEC1] text-[#17201C] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#B58A44]" />
            High Scores
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.pauseIfActive();
              setModal('settings');
            }}
            aria-label="Settings"
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Walnut Arcade Cabinet */}
      <div
        ref={containerRef}
        className="walnut-frame max-w-[580px] mx-auto p-2.5 sm:p-4 rounded-2xl shadow-2xl flex flex-col gap-2"
      >
        {/* In-game HUD header */}
        <div className="bg-[#050811] border border-white/10 rounded-lg px-3.5 py-2 flex items-center justify-between gap-2 text-slate-100">
          <div className="flex items-center gap-4 text-sm font-mono tabular-nums min-w-0">
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                Score
              </span>
              <span className="font-semibold text-white">{hud.score.toLocaleString()}</span>
            </div>
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                High
              </span>
              <span className="font-semibold text-[#E9C982]">
                {maxScoreDisplay.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                Level
              </span>
              <span className="font-semibold text-yellow-300">{hud.level}</span>
            </div>
            {hud.frightenedRemaining > 0 && (
              <div className="hidden sm:block">
                <span className="block text-[9px] uppercase tracking-wider text-sky-400 font-sans">
                  Power
                </span>
                <span className="font-semibold text-sky-300">
                  {hud.frightenedRemaining.toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(hud.state === 'PLAYING' || hud.state === 'READY' || hud.state === 'PAUSED') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
              >
                {hud.state === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {hud.state === 'PAUSED' ? 'Resume' : 'Pause'}
              </button>
            )}
          </div>
        </div>

        {/* Playfield */}
        <div
          className="relative w-full bg-[#050811] rounded-lg overflow-hidden select-none touch-none"
          style={{ aspectRatio: `${LOGICAL_WIDTH} / ${LOGICAL_HEIGHT}` }}
        >
          <canvas
            ref={canvasRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="w-full h-full block"
            aria-label="Pac-Man arcade maze"
          />

          {/* READY banner positioned directly beneath the ghost house */}
          {hud.state === 'READY' && (
            <div className="pointer-events-none absolute inset-x-0 top-[55.5%] flex justify-center">
              <span className="font-mono text-base sm:text-lg font-bold tracking-[0.22em] text-yellow-300 bg-[#050811]/80 px-3 py-0.5 rounded">
                READY!
              </span>
            </div>
          )}

          {/* MAIN MENU overlay */}
          {hud.state === 'MAIN_MENU' && (
            <div className="absolute inset-0 bg-[#050811]/74 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full text-center space-y-5">
                <div>
                  <h2 className="font-display text-4xl sm:text-5xl font-semibold text-yellow-300 tracking-tight">
                    Pac-Man
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-2">
                    Clear the maze · Outsmart Blinky, Pinky, Inky & Clyde
                  </p>
                </div>

                {/* Ghost roster */}
                <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                  {GHOST_ORDER.map((id) => {
                    const g = GHOST_META[id];
                    return (
                      <div
                        key={id}
                        className="bg-white/5 border border-white/10 rounded-lg py-1.5 px-1 text-center"
                      >
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full mb-1"
                          style={{ backgroundColor: g.color }}
                        />
                        <span className="block text-slate-200">{g.name}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2.5 max-w-[260px] mx-auto">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    className="w-full py-3 px-5 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 transition-colors cursor-pointer"
                  >
                    Start Game
                  </button>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setModal('highscores')}
                      className="py-2 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      Scores
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal('settings')}
                      className="py-2 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal('howtoplay')}
                      className="py-2 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      Rules
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PAUSED overlay */}
          {hud.state === 'PAUSED' && !modal && (
            <div className="absolute inset-0 bg-[#050811]/78 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-xs w-full bg-[#0F172A] border border-white/15 rounded-2xl p-6 text-center space-y-3">
                <h2 className="font-display text-2xl font-semibold text-white">Paused</h2>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="w-full py-2.5 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewGame()}
                  className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                >
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="w-full py-2.5 rounded-lg border border-white/15 text-slate-300 text-sm font-medium hover:text-white cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}

          {/* LEVEL COMPLETE subtle badge */}
          {hud.state === 'LEVEL_COMPLETE' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="bg-[#050811]/85 border border-yellow-400/50 px-6 py-4 rounded-xl text-center">
                <p className="font-display text-2xl font-semibold text-yellow-300">
                  Level {hud.level} Clear!
                </p>
                <p className="text-xs font-mono text-slate-200 mt-1">
                  Loading next maze...
                </p>
              </div>
            </div>
          )}

          {/* GAME OVER overlay */}
          {hud.state === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#050811]/82 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#0F172A] border border-rose-400/35 rounded-2xl p-6 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-rose-300">Game Over</h2>
                {hud.summary?.isNewBest && (
                  <p className="text-xs font-semibold text-[#E9C982]">
                    New personal high score!
                  </p>
                )}
                <div className="space-y-1 text-sm font-mono tabular-nums text-slate-300">
                  <p className="text-2xl font-semibold text-white">
                    {hud.score.toLocaleString()} pts
                  </p>
                  <p>Level {hud.summary?.level ?? hud.level}</p>
                  <p className="text-xs text-slate-400">
                    Pellets: {hud.summary?.pelletsCollected ?? 0} · Ghosts: {hud.summary?.ghostsEaten ?? 0} · Fruits: {hud.summary?.fruitsCollected ?? 0}
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu()}
                    className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cabinet Footer: Lives + Collected Fruits */}
        <div className="bg-[#050811] border border-white/10 rounded-lg px-3.5 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-label={`${hud.lives} lives remaining`}>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1">Lives</span>
            {Array.from({ length: Math.max(0, hud.lives) }).map((_, i) => (
              <svg
                key={i}
                viewBox="0 0 24 24"
                className="w-4 h-4 text-yellow-400 fill-current"
                aria-hidden="true"
              >
                <path d="M12 2a10 10 0 1 0 9.16 14L12 12l9.16-4A10 10 0 0 0 12 2z" />
              </svg>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300">
            {hud.activeFruit && (
              <span className="text-yellow-300">
                {hud.activeFruit.label} {hud.activeFruit.points}
              </span>
            )}
            <div className="flex items-center gap-1" aria-label="Collected bonus fruits">
              {hud.collectedFruits.slice(-6).map((ft, idx) => {
                const info = FRUIT_CATALOG.find((f) => f.type === ft);
                return (
                  <span
                    key={`${ft}-${idx}`}
                    title={info?.label ?? ft}
                    className="w-3 h-3 rounded-full inline-block border border-white/30"
                    style={{ backgroundColor: info?.color ?? '#facc15' }}
                  />
                );
              })}
            </div>
            <span className="text-slate-400 tabular-nums">
              {hud.pelletsRemaining} left
            </span>
          </div>
        </div>
      </div>

      {/* Optional On-Screen D-Pad for Touch / Mobile */}
      {settings.showDPad && (
        <div className="max-w-[200px] mx-auto grid grid-cols-3 gap-2 pt-1 select-none">
          <div />
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setDirectionInput('UP')}
            aria-label="Move up"
            className="h-12 rounded-xl bg-white border border-[#D4CEC1] active:bg-[#0F4C35] active:text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setDirectionInput('LEFT')}
            aria-label="Move left"
            className="h-12 rounded-xl bg-white border border-[#D4CEC1] active:bg-[#0F4C35] active:text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setDirectionInput('DOWN')}
            aria-label="Move down"
            className="h-12 rounded-xl bg-white border border-[#D4CEC1] active:bg-[#0F4C35] active:text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setDirectionInput('RIGHT')}
            aria-label="Move right"
            className="h-12 rounded-xl bg-white border border-[#D4CEC1] active:bg-[#0F4C35] active:text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Compact controls hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6963] px-1 max-w-[580px] mx-auto">
        <span>Arrows / WASD or swipe to steer · P / Esc pauses · Enter starts</span>
        <span className="font-mono tabular-nums">1UP at 10,000 pts</span>
      </div>

      {/* Modals: High Scores, Settings, How to Play */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-lg bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 relative shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#5C6963] hover:bg-[#ECE8DF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {modal === 'highscores' && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Pac-Man High Scores
                </h2>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Tablehouse Global Best
                  </h3>
                  {cloudLeaders.length === 0 ? (
                    <p className="text-sm text-[#5C6963]">No cloud high scores recorded yet.</p>
                  ) : (
                    <div className="bg-white border border-[#E3DDD0] rounded-xl divide-y divide-[#F0ECE2] text-sm">
                      {cloudLeaders.map((p, i) => (
                        <div key={p.uid} className="px-4 py-2.5 flex items-center justify-between">
                          <span className="truncate font-medium text-[#17201C]">
                            <span className="font-mono text-xs text-[#64706A] mr-2">#{i + 1}</span>
                            {p.displayName}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#0F4C35]">
                            {(p.pacmanBest ?? 0).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Your Top 10 Runs (Local)
                  </h3>
                  {highScores.length === 0 ? (
                    <p className="text-sm text-[#5C6963]">Complete a run to appear here.</p>
                  ) : (
                    <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-[#F4F2EC] text-[#4D5A54] text-left">
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">Player</th>
                            <th className="py-2 px-3 text-right">Score</th>
                            <th className="py-2 px-3 text-right">Lv</th>
                            <th className="py-2 px-3 text-right">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0ECE2] font-mono tabular-nums">
                          {highScores.map((h, i) => (
                            <tr key={h.id}>
                              <td className="py-2 px-3 text-[#64706A]">{i + 1}</td>
                              <td className="py-2 px-3 font-sans text-[#17201C] truncate max-w-[140px]">
                                {h.playerName}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold text-[#0F4C35]">
                                {h.score.toLocaleString()}
                              </td>
                              <td className="py-2 px-3 text-right text-[#4D5A54]">{h.level}</td>
                              <td className="py-2 px-3 text-right text-[#64706A]">
                                {new Date(h.date).toLocaleDateString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#64706A] font-mono tabular-nums">
                  Games: {localStats.totalGamesPlayed} · Highest Lv: {localStats.highestLevel} · Ghosts eaten: {localStats.totalGhostsEaten} · Pellets: {localStats.totalPelletsCollected}
                </p>
              </div>
            )}

            {modal === 'settings' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Pac-Man Settings
                </h2>

                <div className="space-y-3 text-sm">
                  <label className="flex items-center justify-between gap-4">
                    <span>Master volume ({Math.round(settings.masterVolume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(settings.masterVolume * 100)}
                      onChange={(e) => updateSetting('masterVolume', Number(e.target.value) / 100)}
                      className="w-40 accent-[#0F4C35]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-4">
                    <span>SFX volume ({Math.round(settings.sfxVolume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(settings.sfxVolume * 100)}
                      onChange={(e) => updateSetting('sfxVolume', Number(e.target.value) / 100)}
                      className="w-40 accent-[#0F4C35]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-4">
                    <span>Music volume ({Math.round(settings.musicVolume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(settings.musicVolume * 100)}
                      onChange={(e) => updateSetting('musicVolume', Number(e.target.value) / 100)}
                      className="w-40 accent-[#0F4C35]"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E3DDD0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.muted}
                        onChange={(e) => updateSetting('muted', e.target.checked)}
                        className="accent-[#0F4C35]"
                      />
                      <span className="text-xs font-medium text-[#17201C]">Mute all audio</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E3DDD0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.highContrast}
                        onChange={(e) => updateSetting('highContrast', e.target.checked)}
                        className="accent-[#0F4C35]"
                      />
                      <span className="text-xs font-medium text-[#17201C]">
                        High contrast & ghost badges
                      </span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E3DDD0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.reducedMotion}
                        onChange={(e) => updateSetting('reducedMotion', e.target.checked)}
                        className="accent-[#0F4C35]"
                      />
                      <span className="text-xs font-medium text-[#17201C]">Reduced motion</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E3DDD0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showDPad}
                        onChange={(e) => updateSetting('showDPad', e.target.checked)}
                        className="accent-[#0F4C35]"
                      />
                      <span className="text-xs font-medium text-[#17201C]">On-screen D-Pad</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {modal === 'howtoplay' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  How to Play Pac-Man
                </h2>
                <ul className="text-sm text-[#2F3B35] space-y-2 list-disc pl-5">
                  <li>Steer with Arrow keys, WASD, touch swipes, or the optional on-screen D-Pad. Inputs buffer ahead of corners.</li>
                  <li>Regular pellets award 10 pts. Power Pellets award 50 pts and frighten ghosts for a combo chain (200 → 400 → 800 → 1,600).</li>
                  <li>Bonus fruits appear beneath the ghost house at 30% and 70% pellets cleared, scaling from Cherry (100) to Key (5,000).</li>
                  <li>Earn one extra life at 10,000 points. Use the side tunnels to wrap across the maze and outrun pursuers.</li>
                </ul>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {GHOST_ORDER.map((id) => {
                    const g = GHOST_META[id];
                    const desc =
                      id === 'blinky'
                        ? 'Direct chaser'
                        : id === 'pinky'
                        ? 'Ambushes 4 tiles ahead'
                        : id === 'inky'
                        ? 'Flanks with Blinky'
                        : 'Shy within 8 tiles';
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E3DDD0]"
                      >
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-bold font-mono text-[#050811] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: g.color }}
                        >
                          {g.badge}
                        </span>
                        <div>
                          <span className="font-semibold text-[#17201C] block">{g.name}</span>
                          <span className="text-[#5C6963]">{desc}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
