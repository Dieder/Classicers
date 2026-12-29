import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  HelpCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useI18n } from '../../i18n/LanguageContext';
import { PetchEngine } from './engine';
import {
  loadPetchHighScores,
  loadPetchLocalStats,
  loadPetchSavedRun,
  loadPetchSettings,
  savePetchHighScore,
  savePetchSettings,
  updatePetchLocalStats,
} from './storage';
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MODE_META,
  MODE_ORDER,
  type Direction,
  type PetchDifficulty,
  type PetchHighScore,
  type PetchHudSnapshot,
  type PetchLocalStats,
  type PetchMode,
  type PetchSavedRun,
  type PetchSettings,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface PetchGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'settings' | 'highscores' | 'howtoplay';

export function PetchGame({ user, onBack }: PetchGameProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PetchEngine | null>(null);

  const [settings, setSettings] = useState<PetchSettings>(() => loadPetchSettings());
  const [highScores, setHighScores] = useState<Record<PetchMode, PetchHighScore[]>>(() =>
    loadPetchHighScores(),
  );
  const [scoreFilterMode, setScoreFilterMode] = useState<PetchMode>('CLASSIC');
  const [localStats, setLocalStats] = useState<PetchLocalStats>(() => loadPetchLocalStats());
  const [savedRun, setSavedRun] = useState<PetchSavedRun | null>(() => loadPetchSavedRun());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pendingMode, setPendingMode] = useState<PetchMode>('CLASSIC');
  const [pendingDifficulty, setPendingDifficulty] = useState<PetchDifficulty>('NORMAL');

  const [hud, setHud] = useState<PetchHudSnapshot>({
    state: 'MAIN_MENU',
    mode: 'CLASSIC',
    difficulty: 'NORMAL',
    score: 0,
    highScore: loadPetchLocalStats().highestScore,
    level: 1,
    levelName: 'Frozen Beginning',
    lives: 4,
    remainingTime: 120,
    enemiesRemaining: 3,
    shieldActive: false,
    activePowerUps: [],
    muted: loadPetchSettings().muted,
    toast: null,
    readyCountdown: 0,
    levelBonus: null,
    summary: null,
    hasSavedRun: Boolean(loadPetchSavedRun()),
  });

  const hudStateRef = useRef(hud.state);
  hudStateRef.current = hud.state;
  const modalRef = useRef<ModalPanel>(modal);
  modalRef.current = modal;

  // Fetch Tablehouse global Petch leaders
  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        const sorted = [...rows]
          .filter((r) => (r.petchBest ?? 0) > 0)
          .sort((a, b) => (b.petchBest ?? 0) - (a.petchBest ?? 0))
          .slice(0, 10);
        setCloudLeaders(sorted);
        const top = sorted[0]?.petchBest ?? 0;
        if (top > 0) engineRef.current?.setHighScore(top);
      })
      .catch(() => {});
  }, []);

  // Boot PetchEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const allLocal = loadPetchHighScores();
    const initialBest = Math.max(
      loadPetchLocalStats().highestScore,
      allLocal.CLASSIC[0]?.score ?? 0,
      allLocal.ARCADE[0]?.score ?? 0,
      allLocal.ENDLESS[0]?.score ?? 0,
    );

    const engine = new PetchEngine(canvas, settings, initialBest, {
      onHudUpdate: (snap) => {
        setHud(snap);
        if (snap.state === 'MAIN_MENU' || snap.state === 'GAME_OVER') {
          setSavedRun(loadPetchSavedRun());
        }
      },
      onGameOver: (summary) => {
        setSavedRun(null);
        const playerName = user.displayName || 'Player';
        const nextScores = savePetchHighScore({
          playerName,
          score: summary.score,
          levelReached: summary.levelReached,
          difficulty: summary.difficulty,
          mode: summary.mode,
        });
        setHighScores(nextScores);
        setScoreFilterMode(summary.mode);

        const nextStats = updatePetchLocalStats({
          score: summary.score,
          levelReached: summary.levelReached,
          enemiesDefeated: summary.enemiesDefeated,
          blocksDestroyed: summary.blocksDestroyed,
          diamondBonuses: summary.diamondBonuses,
        });
        setLocalStats(nextStats);

        void recordMatchResult({
          user,
          gameType: 'petch',
          mode: 'solo',
          difficulty: `${MODE_META[summary.mode].label} · ${DIFFICULTY_CONFIGS[summary.difficulty].label}`,
          opponentName: 'Ice Maze',
          result: summary.levelReached >= 3 ? 'win' : 'loss',
          scoreLabel: `${summary.score.toLocaleString()} pts · Lvl ${summary.levelReached}`,
          petchScore: summary.score,
        }).then(() => {
          fetchLeaderboard()
            .then((rows) => {
              setCloudLeaders(
                [...rows]
                  .filter((r) => (r.petchBest ?? 0) > 0)
                  .sort((a, b) => (b.petchBest ?? 0) - (a.petchBest ?? 0))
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
        e.preventDefault();
        if (modalRef.current) {
          setModal(null);
          return;
        }
        engine.togglePause();
        return;
      }
      if (e.code === 'Enter') {
        if (hudStateRef.current === 'MAIN_MENU') engine.openModeSelection();
        else if (hudStateRef.current === 'LEVEL_COMPLETE') engine.advanceFromLevelComplete();
        else if (hudStateRef.current === 'GAME_OVER') engine.startNewGame();
        return;
      }
      engine.setKey(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => engine.setKey(e.code, false);
    const onBlur = () => {
      engine.clearInputs();
      engine.pause();
    };
    const onVisibility = () => {
      if (document.hidden) {
        engine.clearInputs();
        engine.pause();
      }
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFsChange);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  function updateSetting<K extends keyof PetchSettings>(key: K, value: PetchSettings[K]) {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      savePetchSettings(next);
      return next;
    });
  }

  function handleToggleMute() {
    const nextMuted = engineRef.current?.toggleMute() ?? !settings.muted;
    setSettings((prev) => {
      const next = { ...prev, muted: nextMuted };
      savePetchSettings(next);
      return next;
    });
  }

  function handleToggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }

  function bindDirButton(dir: Direction) {
    return {
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        engineRef.current?.setVirtualDirection(dir);
      },
      onPointerUp: () => engineRef.current?.setVirtualDirection(null),
      onPointerLeave: () => engineRef.current?.setVirtualDirection(null),
      onPointerCancel: () => engineRef.current?.setVirtualDirection(null),
    };
  }

  return (
    <div ref={containerRef} className="max-w-5xl mx-auto space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            engineRef.current?.pause();
            onBack();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#2F3B35] hover:text-[#0F4C35] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.quickGame.back}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModal('highscores')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#B58A44]" />
            High Scores
          </button>
          <button
            type="button"
            onClick={() => setModal('howtoplay')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Controls
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {(hud.state === 'PLAYING' || hud.state === 'PAUSED' || hud.state === 'READY') && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] cursor-pointer"
            >
              {hud.state === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Active Power-Up Status Bar */}
      {(hud.shieldActive || hud.activePowerUps.length > 0) && hud.state !== 'MAIN_MENU' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {hud.shieldActive && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F4C35] text-teal-200 font-medium">
              <Shield className="w-3.5 h-3.5" />
              Shield Active
            </span>
          )}
          {hud.activePowerUps.map((p) => (
            <span
              key={p.type}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B253C] text-white font-mono"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.label}: {p.remaining}s
            </span>
          ))}
        </div>
      )}

      {/* Walnut Arcade Cabinet */}
      <div className="walnut-frame rounded-2xl p-2.5 sm:p-4 shadow-xl">
        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#061523]">
          <canvas
            ref={canvasRef}
            width={LOGICAL_WIDTH}
            height={LOGICAL_HEIGHT}
            className="w-full h-full block select-none"
          />

          {/* Floating Toast */}
          {hud.toast && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-black/75 border border-sky-300/40 text-sky-100 text-xs sm:text-sm font-semibold shadow-lg whitespace-nowrap">
              {hud.toast}
            </div>
          )}

          {/* MAIN MENU OVERLAY */}
          {hud.state === 'MAIN_MENU' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#061523]/80 backdrop-blur-[2px] p-6 text-center">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-sky-300 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                Ice Maze Action Puzzle
              </div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold text-white tracking-tight drop-shadow">
                Petch
              </h1>
              <p className="mt-3 text-sm sm:text-base text-sky-100/85 max-w-md">
                Slide ice blocks to flatten patrolling enemies, shatter pathways, and align three
                golden diamonds for a 5,000-point bonus.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => engineRef.current?.openModeSelection()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm border border-emerald-400/30 shadow-lg cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Start Game
                </button>
                {savedRun && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.continueSavedRun(savedRun)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm shadow-lg cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Continue (Lvl {savedRun.level} · {savedRun.score.toLocaleString()})
                  </button>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setModal('highscores')}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 text-xs font-medium cursor-pointer"
                >
                  High Scores
                </button>
                <button
                  type="button"
                  onClick={() => setModal('howtoplay')}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 text-xs font-medium cursor-pointer"
                >
                  How to Play
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 text-xs font-medium cursor-pointer"
                >
                  Settings
                </button>
              </div>
            </div>
          )}

          {/* MODE SELECTION */}
          {hud.state === 'MODE_SELECTION' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#061523]/90 p-5 sm:p-8">
              <h2 className="font-display text-3xl font-semibold text-white mb-2">Choose Mode</h2>
              <p className="text-xs sm:text-sm text-sky-200/80 mb-6">
                Each mode tracks its own top-10 local leaderboard.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl">
                {MODE_ORDER.map((m) => {
                  const meta = MODE_META[m];
                  const active = pendingMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPendingMode(m);
                        engineRef.current?.openDifficultySelection(m);
                      }}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/20 border-sky-300 text-white'
                          : 'bg-white/5 border-white/15 text-sky-100 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-display text-xl font-semibold">{meta.label}</span>
                        <span className="text-[11px] font-mono text-sky-300">{meta.badge}</span>
                      </div>
                      <p className="text-xs text-sky-100/75 leading-relaxed">{meta.description}</p>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="mt-6 px-4 py-2 text-xs text-sky-200 hover:text-white cursor-pointer"
              >
                ← Back
              </button>
            </div>
          )}

          {/* DIFFICULTY SELECTION */}
          {hud.state === 'DIFFICULTY_SELECTION' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#061523]/90 p-5 sm:p-8">
              <h2 className="font-display text-3xl font-semibold text-white mb-1">
                {MODE_META[pendingMode].label} Difficulty
              </h2>
              <p className="text-xs text-sky-200/80 mb-5">
                Pick enemy speed, cap, starting lives, and power-up rate.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 w-full max-w-2xl">
                {DIFFICULTY_ORDER.map((d) => {
                  const cfg = DIFFICULTY_CONFIGS[d];
                  const selected = pendingDifficulty === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setPendingDifficulty(d);
                        engineRef.current?.startNewGame(pendingMode, d);
                      }}
                      className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-600/30 border-emerald-300 text-white'
                          : 'bg-white/5 border-white/15 text-sky-100 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold text-sm">{cfg.label}</div>
                      <div className="text-[11px] text-sky-200/80 mt-0.5">{cfg.summary}</div>
                      <div className="text-[11px] text-sky-300/80 mt-1">
                        Power-ups: {cfg.powerUpLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.openModeSelection()}
                className="mt-5 px-4 py-2 text-xs text-sky-200 hover:text-white cursor-pointer"
              >
                ← Back to Modes
              </button>
            </div>
          )}

          {/* READY BANNER */}
          {hud.state === 'READY' && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="px-7 py-4 rounded-xl bg-black/70 border border-sky-300/40 text-center">
                <div className="text-xs font-mono uppercase tracking-widest text-sky-300">
                  Level {hud.level}
                </div>
                <div className="font-display text-3xl font-bold text-white mt-0.5">
                  {hud.levelName}
                </div>
                <div className="text-sm text-amber-300 font-semibold mt-1">Get Ready!</div>
              </div>
            </div>
          )}

          {/* PAUSED OVERLAY */}
          {hud.state === 'PAUSED' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/70 backdrop-blur-[2px] p-6">
              <h2 className="font-display text-4xl font-bold text-white mb-5">Paused</h2>
              <div className="flex flex-col gap-2.5 w-56">
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartLevel()}
                  className="py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium cursor-pointer"
                >
                  Restart Level
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium cursor-pointer"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-sky-200 text-sm font-medium cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}

          {/* LEVEL COMPLETE OVERLAY */}
          {hud.state === 'LEVEL_COMPLETE' && hud.levelBonus && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/65 p-6">
              <div className="bg-[#0B253C] border border-sky-300/40 rounded-2xl p-6 text-center max-w-sm w-full shadow-2xl">
                <div className="text-xs font-mono uppercase tracking-widest text-amber-300">
                  {hud.levelBonus.reason === 'cleared' ? 'Maze Cleared' : 'Survival Timer Complete'}
                </div>
                <h3 className="font-display text-3xl font-bold text-white mt-1">
                  Level {hud.levelBonus.level}
                </h3>
                <div className="mt-4 space-y-2 text-sm text-sky-100 font-mono">
                  <div className="flex justify-between">
                    <span>Level Bonus</span>
                    <span className="text-amber-300">+{hud.levelBonus.levelBonus}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Time Bonus</span>
                    <span className="text-emerald-300">+{hud.levelBonus.timeBonus}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.advanceFromLevelComplete()}
                  className="mt-5 w-full py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                >
                  Next Level
                </button>
              </div>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {hud.state === 'GAME_OVER' && hud.summary && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/78 p-5">
              <div className="bg-[#0B253C] border border-sky-300/40 rounded-2xl p-6 text-center max-w-md w-full shadow-2xl">
                <h2 className="font-display text-4xl font-bold text-white">Game Over</h2>
                {hud.summary.isNewHighScore && (
                  <p className="text-xs font-semibold uppercase tracking-widest text-amber-300 mt-1">
                    New High Score!
                  </p>
                )}
                <div className="mt-5 grid grid-cols-2 gap-3 text-left bg-black/30 rounded-xl p-4 font-mono text-xs sm:text-sm">
                  <div>
                    <div className="text-sky-300/75 text-[11px]">Final Score</div>
                    <div className="text-amber-300 font-bold text-lg">
                      {hud.summary.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-sky-300/75 text-[11px]">Level Reached</div>
                    <div className="text-white font-bold text-lg">{hud.summary.levelReached}</div>
                  </div>
                  <div>
                    <div className="text-sky-300/75 text-[11px]">Enemies Flattened</div>
                    <div className="text-white font-semibold">{hud.summary.enemiesDefeated}</div>
                  </div>
                  <div>
                    <div className="text-sky-300/75 text-[11px]">Blocks Shattered</div>
                    <div className="text-white font-semibold">{hud.summary.blocksDestroyed}</div>
                  </div>
                  <div className="col-span-2 flex justify-between pt-1 border-t border-white/10">
                    <span className="text-sky-300/75">Diamond Alignments</span>
                    <span className="text-amber-300 font-semibold">
                      {hud.summary.diamondBonuses}
                    </span>
                  </div>
                </div>
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    className="flex-1 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu()}
                    className="flex-1 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium cursor-pointer"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Responsive Mobile / Touch Controls */}
      <div className="flex items-center justify-between gap-4 sm:hidden px-2">
        <div className="grid grid-cols-3 gap-1.5 w-36">
          <div />
          <button
            type="button"
            aria-label="Move Up"
            {...bindDirButton('UP')}
            className="h-11 rounded-lg bg-white border border-[#D4CEC1] flex items-center justify-center active:bg-[#0F4C35] active:text-white touch-none"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move Left"
            {...bindDirButton('LEFT')}
            className="h-11 rounded-lg bg-white border border-[#D4CEC1] flex items-center justify-center active:bg-[#0F4C35] active:text-white touch-none"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Move Down"
            {...bindDirButton('DOWN')}
            className="h-11 rounded-lg bg-white border border-[#D4CEC1] flex items-center justify-center active:bg-[#0F4C35] active:text-white touch-none"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Move Right"
            {...bindDirButton('RIGHT')}
            className="h-11 rounded-lg bg-white border border-[#D4CEC1] flex items-center justify-center active:bg-[#0F4C35] active:text-white touch-none"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            engineRef.current?.triggerAction();
          }}
          className="h-20 px-6 rounded-2xl bg-[#0F4C35] text-white font-bold text-sm tracking-wide shadow-md active:scale-95 touch-none"
        >
          PUSH /
          <br />
          BREAK
        </button>
      </div>

      {/* Desktop Compact Status Strip */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D5A54] px-1">
        <span>
          <strong className="text-[#17201C]">Controls:</strong> Arrow Keys / WASD move · Space push
          or shatter ice block · P / Esc pause
        </span>
        <span>
          Mode: <strong className="text-[#17201C]">{MODE_META[hud.mode].label}</strong> ·{' '}
          {DIFFICULTY_CONFIGS[hud.difficulty].label} · Enemies Left:{' '}
          <strong className="font-mono text-[#17201C]">{hud.enemiesRemaining}</strong>
        </span>
      </div>

      {/* SETTINGS MODAL */}
      {modal === 'settings' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">Petch Settings</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 text-[#4D5A54] hover:text-[#17201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>Master Volume</span>
                  <span className="font-mono">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => updateSetting('masterVolume', Number(e.target.value))}
                  className="w-full accent-[#0F4C35]"
                />
              </label>
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>Music Volume</span>
                  <span className="font-mono">{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => updateSetting('musicVolume', Number(e.target.value))}
                  className="w-full accent-[#0F4C35]"
                />
              </label>
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>SFX Volume</span>
                  <span className="font-mono">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => updateSetting('sfxVolume', Number(e.target.value))}
                  className="w-full accent-[#0F4C35]"
                />
              </label>
              <div className="pt-2 space-y-2.5 border-t border-[#E3DDD0]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Mute All Audio</span>
                  <input
                    type="checkbox"
                    checked={settings.muted}
                    onChange={(e) => updateSetting('muted', e.target.checked)}
                    className="w-4 h-4 accent-[#0F4C35]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Reduced Motion</span>
                  <input
                    type="checkbox"
                    checked={settings.reducedMotion}
                    onChange={(e) => updateSetting('reducedMotion', e.target.checked)}
                    className="w-4 h-4 accent-[#0F4C35]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>High Contrast</span>
                  <input
                    type="checkbox"
                    checked={settings.highContrast}
                    onChange={(e) => updateSetting('highContrast', e.target.checked)}
                    className="w-4 h-4 accent-[#0F4C35]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HIGH SCORES MODAL */}
      {modal === 'highscores' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">
                Petch High Scores
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 text-[#4D5A54] hover:text-[#17201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Local cumulative stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ['Games Played', localStats.gamesPlayed],
                ['Best Score', localStats.highestScore.toLocaleString()],
                ['Enemies Flattened', localStats.totalEnemiesDefeated],
                ['Diamond Bonuses', localStats.totalDiamondBonuses],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-white border border-[#E3DDD0] rounded-xl p-3">
                  <div className="text-[11px] text-[#5C6963]">{label}</div>
                  <div className="font-mono font-bold text-[#17201C] mt-0.5">{val}</div>
                </div>
              ))}
            </div>

            {/* Per-mode local scores */}
            <div>
              <div className="inline-flex gap-1 p-1 bg-[#E9E4D8] rounded-lg mb-3">
                {MODE_ORDER.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setScoreFilterMode(m)}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      scoreFilterMode === m ? 'bg-white text-[#17201C] shadow-sm' : 'text-[#4D5A54]'
                    }`}
                  >
                    {MODE_META[m].label}
                  </button>
                ))}
              </div>
              {highScores[scoreFilterMode].length === 0 ? (
                <p className="text-sm text-[#5C6963] bg-white border border-[#E3DDD0] rounded-xl p-5 text-center">
                  No {MODE_META[scoreFilterMode].label} runs saved yet.
                </p>
              ) : (
                <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F2EEE4] text-xs text-[#4D5A54]">
                      <tr>
                        <th className="py-2 px-3 text-left">#</th>
                        <th className="py-2 px-3 text-left">Player</th>
                        <th className="py-2 px-3 text-right">Score</th>
                        <th className="py-2 px-3 text-right">Lvl</th>
                        <th className="py-2 px-3 text-right">Difficulty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE2]">
                      {highScores[scoreFilterMode].map((row, idx) => (
                        <tr key={row.id}>
                          <td className="py-2 px-3 font-mono text-[#5C6963]">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-[#17201C]">{row.playerName}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-[#0F4C35]">
                            {row.score.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{row.levelReached}</td>
                          <td className="py-2 px-3 text-right text-xs text-[#4D5A54]">
                            {DIFFICULTY_CONFIGS[row.difficulty].label}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Tablehouse Cloud Leaderboard */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C6963] mb-2">
                Classicers Cloud Top 10
              </h4>
              {cloudLeaders.length === 0 ? (
                <p className="text-xs text-[#5C6963]">No cloud Petch scores yet.</p>
              ) : (
                <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-[#F0ECE2]">
                      {cloudLeaders.map((row, idx) => (
                        <tr key={row.uid}>
                          <td className="py-2 px-3 w-8 font-mono text-[#5C6963]">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-[#17201C]">
                            {row.displayName}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-[#0F4C35]">
                            {(row.petchBest ?? 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL */}
      {modal === 'howtoplay' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">
                How to Play Petch
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 text-[#4D5A54] hover:text-[#17201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="space-y-2 text-sm text-[#2F3B35] list-disc pl-5 leading-relaxed">
              <li>
                Move smoothly with <strong>Arrow Keys</strong> or <strong>WASD</strong> (or the
                on-screen D-pad on mobile).
              </li>
              <li>
                Press <strong>Space</strong> facing an ice or diamond block to slide it into open
                space and flatten enemies in its path (up to 4× combo!).
              </li>
              <li>
                Press <strong>Space</strong> facing an ice block backed by a wall or block to
                shatter it for 10 points and open new lanes.
              </li>
              <li>
                Align <strong>3 golden diamond blocks</strong> horizontally or vertically for a
                5,000-point bonus.
              </li>
              <li>
                <strong>Arcade & Endless</strong> modes drop 6 power-ups: Freeze, Speed, Shield,
                Extra Life, 2× Points, and Ice Blast.
              </li>
              <li>
                Extra lives are awarded at 5,000 points and every 10,000 points thereafter (max 5).
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
