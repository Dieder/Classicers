import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useI18n } from '../../i18n/LanguageContext';
import { GalagaEngine } from './engine';
import {
  loadGalagaHighScores,
  loadGalagaLocalStats,
  loadGalagaSettings,
  saveGalagaHighScore,
  saveGalagaSettings,
  updateGalagaLocalStats,
} from './storage';
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MODE_META,
  MODE_ORDER,
  type GalagaDifficulty,
  type GalagaHighScore,
  type GalagaHudSnapshot,
  type GalagaLocalStats,
  type GalagaMode,
  type GalagaSettings,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface GalagaGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'settings' | 'highscores' | 'howtoplay';

export function GalagaGame({ user, onBack }: GalagaGameProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GalagaEngine | null>(null);
  const dragLastXRef = useRef<number | null>(null);

  const [settings, setSettings] = useState<GalagaSettings>(() => loadGalagaSettings());
  const [highScores, setHighScores] = useState<Record<GalagaMode, GalagaHighScore[]>>(() =>
    loadGalagaHighScores(),
  );
  const [scoreFilterMode, setScoreFilterMode] = useState<GalagaMode>('CLASSIC');
  const [localStats, setLocalStats] = useState<GalagaLocalStats>(() => loadGalagaLocalStats());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pendingMode, setPendingMode] = useState<GalagaMode>('CLASSIC');
  const [pendingDifficulty, setPendingDifficulty] = useState<GalagaDifficulty>('NORMAL');

  const [hud, setHud] = useState<GalagaHudSnapshot>({
    state: 'MAIN_MENU',
    playerState: 'SINGLE',
    mode: 'CLASSIC',
    difficulty: 'NORMAL',
    score: 0,
    highScore: loadGalagaLocalStats().highestScore,
    stage: 1,
    lives: 3,
    isChallengingStage: false,
    enemiesRemaining: 40,
    weapon: 'STANDARD',
    weaponTimer: 0,
    shieldActive: false,
    dualFighterActive: false,
    activePowerUps: [],
    combo: 0,
    comboMultiplier: 1,
    muted: loadGalagaSettings().muted,
    toast: null,
    readyCountdown: 0,
    challengingResult: null,
    summary: null,
  });

  const hudStateRef = useRef(hud.state);
  hudStateRef.current = hud.state;
  const modalRef = useRef<ModalPanel>(modal);
  modalRef.current = modal;

  // Fetch Tablehouse global Galaga leaders
  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        const sorted = [...rows]
          .filter((r) => (r.galagaBest ?? 0) > 0)
          .sort((a, b) => (b.galagaBest ?? 0) - (a.galagaBest ?? 0))
          .slice(0, 10);
        setCloudLeaders(sorted);
        const top = sorted[0]?.galagaBest ?? 0;
        if (top > 0) engineRef.current?.setHighScore(top);
      })
      .catch(() => {});
  }, []);

  // Boot GalagaEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const allLocal = loadGalagaHighScores();
    const initialBest = Math.max(
      loadGalagaLocalStats().highestScore,
      allLocal.CLASSIC[0]?.score ?? 0,
      allLocal.ARCADE[0]?.score ?? 0,
      allLocal.ENDLESS[0]?.score ?? 0,
    );

    const engine = new GalagaEngine(canvas, settings, initialBest, {
      onHudUpdate: (snap) => setHud(snap),
      onGameOver: (summary) => {
        const playerName = user.displayName || 'Player';
        const nextScores = saveGalagaHighScore({
          playerName,
          score: summary.score,
          stageReached: summary.stageReached,
          difficulty: summary.difficulty,
          mode: summary.mode,
          accuracy: summary.accuracy,
        });
        setHighScores(nextScores);
        setScoreFilterMode(summary.mode);

        const nextStats = updateGalagaLocalStats({
          score: summary.score,
          stageReached: summary.stageReached,
          enemiesDestroyed: summary.enemiesDestroyed,
          shotsFired: summary.shotsFired,
          shotsHit: summary.shotsHit,
          fightersCaptured: summary.fightersCaptured,
          fightersRescued: summary.fightersRescued,
          challengingCompleted: summary.challengingCompleted,
          perfectChallenging: summary.perfectChallenging,
          playtimeSeconds: summary.playtimeSeconds,
        });
        setLocalStats(nextStats);

        void recordMatchResult({
          user,
          gameType: 'galaga',
          mode: 'solo',
          difficulty: `${MODE_META[summary.mode].label} · ${DIFFICULTY_CONFIGS[summary.difficulty].label}`,
          opponentName: 'Arcade Cabinet',
          result: summary.stageReached >= 3 ? 'win' : 'loss',
          scoreLabel: `${summary.score.toLocaleString()} pts · Stg ${summary.stageReached}`,
          galagaScore: summary.score,
        }).then(() => {
          fetchLeaderboard()
            .then((rows) => {
              setCloudLeaders(
                [...rows]
                  .filter((r) => (r.galagaBest ?? 0) > 0)
                  .sort((a, b) => (b.galagaBest ?? 0) - (a.galagaBest ?? 0))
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
      if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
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

  function updateSetting<K extends keyof GalagaSettings>(key: K, value: GalagaSettings[K]) {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      saveGalagaSettings(next);
      return next;
    });
  }

  function handleToggleMute() {
    const nextMuted = engineRef.current?.toggleMute() ?? !settings.muted;
    setSettings((prev) => {
      const next = { ...prev, muted: nextMuted };
      saveGalagaSettings(next);
      return next;
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      void containerRef.current?.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  }

  function mapClientXToLogical(clientX: number): number {
    const canvas = canvasRef.current;
    if (!canvas) return LOGICAL_WIDTH / 2;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return LOGICAL_WIDTH / 2;
    return ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
  }

  const isPlay =
    hud.state === 'PLAYING' ||
    hud.state === 'CHALLENGING_STAGE' ||
    hud.state === 'PLAYER_CAPTURED' ||
    hud.state === 'FIGHTER_RESCUE';

  return (
    <div ref={containerRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4D5A54] hover:text-[#0F4C35] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.quickGame.back}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModal('highscores')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D4CEC1] text-xs font-medium text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#B58A44]" />
            High Scores
          </button>
          <button
            type="button"
            onClick={() => setModal('howtoplay')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D4CEC1] text-xs font-medium text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-[#0F4C35]" />
            Guide
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            aria-label="Settings"
            className="p-1.5 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="p-1.5 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="p-1.5 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {(isPlay || hud.state === 'PAUSED' || hud.state === 'READY') && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C35] text-white text-xs font-medium hover:bg-[#0B3A28] cursor-pointer"
            >
              {hud.state === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {hud.state === 'PAUSED' ? 'Resume' : 'Pause'}
            </button>
          )}
        </div>
      </div>

      {/* Portrait arcade cabinet frame */}
      <div className="walnut-frame rounded-2xl p-2.5 sm:p-4 max-w-[640px] mx-auto">
        <div className="relative w-full aspect-[6/7] bg-[#03050B] rounded-xl overflow-hidden shadow-inner select-none">
          <canvas
            ref={canvasRef}
            width={LOGICAL_WIDTH}
            height={LOGICAL_HEIGHT}
            className="w-full h-full block touch-none"
            onMouseMove={(e) => {
              if (isPlay || hud.state === 'READY') {
                engineRef.current?.setPointerX(mapClientXToLogical(e.clientX));
              }
            }}
            onMouseDown={(e) => {
              if (e.button === 0 && (isPlay || hud.state === 'READY')) {
                engineRef.current?.setPointerX(mapClientXToLogical(e.clientX));
                engineRef.current?.setPointerFiring(true);
              }
            }}
            onMouseUp={() => engineRef.current?.setPointerFiring(false)}
            onMouseLeave={() => engineRef.current?.clearPointer()}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) dragLastXRef.current = t.clientX;
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t || dragLastXRef.current === null) return;
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const scale = rect.width > 0 ? LOGICAL_WIDTH / rect.width : 1;
              const dx = (t.clientX - dragLastXRef.current) * scale * settings.controlSensitivity;
              dragLastXRef.current = t.clientX;
              engineRef.current?.movePlayerByDelta(dx);
            }}
            onTouchEnd={() => {
              dragLastXRef.current = null;
            }}
          />

          {/* In-game toast */}
          {hud.toast && (isPlay || hud.state === 'READY') && (
            <div className="pointer-events-none absolute top-[84px] left-1/2 -translate-x-1/2 px-3.5 py-1 rounded bg-slate-950/90 border border-sky-400/60 text-[11px] font-mono font-semibold text-sky-200 uppercase tracking-wider whitespace-nowrap">
              {hud.toast}
            </div>
          )}

          {/* MAIN MENU */}
          {hud.state === 'MAIN_MENU' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#03050B]/72 backdrop-blur-[2px] p-6 text-center">
              <p className="font-mono text-xs tracking-[0.26em] text-sky-400 uppercase mb-2">
                Single-Player Arcade Cabinet
              </p>
              <h2 className="font-display text-5xl sm:text-6xl font-bold text-white tracking-tight">
                Galaga
              </h2>
              <p className="mt-3 text-sm text-slate-300 max-w-sm leading-relaxed">
                Curved diving squadrons, Boss tractor beams, Dual Fighter rescues, and Challenging bonus stages.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.openModeSelection()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Game
                </button>
                <button
                  type="button"
                  onClick={() => setModal('highscores')}
                  className="px-4 py-3 rounded-lg bg-slate-800/90 border border-slate-600 text-white text-sm font-medium hover:bg-slate-700 cursor-pointer"
                >
                  High Scores
                </button>
                <button
                  type="button"
                  onClick={() => setModal('howtoplay')}
                  className="px-4 py-3 rounded-lg bg-slate-800/90 border border-slate-600 text-white text-sm font-medium hover:bg-slate-700 cursor-pointer"
                >
                  Guide
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="px-4 py-3 rounded-lg bg-slate-800/90 border border-slate-600 text-white text-sm font-medium hover:bg-slate-700 cursor-pointer"
                >
                  Settings
                </button>
              </div>
            </div>
          )}

          {/* MODE SELECTION */}
          {hud.state === 'MODE_SELECTION' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#03050B]/90 backdrop-blur-xs p-5 text-center">
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Select Game Mode
              </h3>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                High scores are tracked separately for each mode.
              </p>
              <div className="flex flex-col gap-2.5 w-full max-w-md text-left">
                {MODE_ORDER.map((m) => {
                  const meta = MODE_META[m];
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPendingMode(m);
                        engineRef.current?.selectMode(m);
                      }}
                      className="p-4 rounded-xl border bg-slate-900/90 border-slate-700 text-slate-100 hover:border-sky-400 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xl font-semibold">{meta.label}</span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-sky-400">
                          {meta.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.backToMainMenu()}
                className="mt-5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                ← Back to Menu
              </button>
            </div>
          )}

          {/* DIFFICULTY SELECTION */}
          {hud.state === 'DIFFICULTY_SELECTION' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#03050B]/90 backdrop-blur-xs p-5 text-center">
              <p className="font-mono text-[11px] uppercase tracking-widest text-sky-400 mb-1">
                {MODE_META[pendingMode].label} Mode
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-white mb-4">
                Select Difficulty
              </h3>
              <div className="flex flex-col gap-2 w-full max-w-sm text-left">
                {DIFFICULTY_ORDER.map((d) => {
                  const cfg = DIFFICULTY_CONFIGS[d];
                  const active = pendingDifficulty === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPendingDifficulty(d)}
                      className={`px-4 py-3 rounded-xl border flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span className="font-semibold text-sm">{cfg.label}</span>
                      <span className="font-mono text-[11px] text-slate-300">{cfg.summary}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => engineRef.current?.backToModeSelection()}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-200 text-sm hover:bg-slate-700 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewGame(pendingMode, pendingDifficulty)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Launch Fighter
                </button>
              </div>
            </div>
          )}

          {/* READY */}
          {hud.state === 'READY' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="px-6 py-3 rounded-xl bg-slate-950/80 border border-sky-400/50 text-center">
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-sky-400">
                  Stage {hud.stage}
                </p>
                <p className="font-display text-3xl font-bold text-white mt-0.5">
                  {hud.readyCountdown > 0 ? `Ready · ${hud.readyCountdown}` : 'Launch!'}
                </p>
              </div>
            </div>
          )}

          {/* STAGE COMPLETE / CHALLENGING RESULTS */}
          {hud.state === 'STAGE_COMPLETE' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
              {hud.challengingResult ? (
                <div className="px-7 py-5 rounded-xl bg-slate-950/92 border border-amber-400/70 text-center w-full max-w-xs">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-300">
                    Challenging Stage {hud.challengingResult.stage}
                  </p>
                  <p className="font-display text-3xl font-bold text-white mt-1">
                    {hud.challengingResult.destroyed} / {hud.challengingResult.total}
                  </p>
                  <div className="mt-3 space-y-1 text-xs font-mono text-slate-300">
                    <p>Hit Rate: {hud.challengingResult.accuracy}%</p>
                    <p>Group Bonus: +{hud.challengingResult.groupBonus.toLocaleString()}</p>
                    {hud.challengingResult.perfectBonus > 0 && (
                      <p className="text-amber-300 font-bold">
                        Perfect Bonus: +{hud.challengingResult.perfectBonus.toLocaleString()}
                      </p>
                    )}
                    <p className="text-sky-300 pt-1 font-bold">
                      Total: +{hud.challengingResult.totalBonus.toLocaleString()}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="px-7 py-4 rounded-xl bg-slate-950/88 border border-sky-400/60 text-center">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-sky-300">
                    Stage {hud.stage} Clear
                  </p>
                  <p className="font-display text-2xl font-bold text-white mt-1">
                    Preparing Stage {hud.stage + 1}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* PAUSED */}
          {hud.state === 'PAUSED' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#03050B]/84 backdrop-blur-xs p-6 text-center">
              <h3 className="font-display text-3xl font-semibold text-white mb-6">Paused</h3>
              <div className="flex flex-col gap-2.5 w-52">
                <button
                  type="button"
                  onClick={() => engineRef.current?.resume()}
                  className="py-2.5 px-4 rounded-lg bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400 cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewGame(hud.mode, hud.difficulty)}
                  className="py-2.5 px-4 rounded-lg bg-slate-800 border border-slate-600 text-white text-sm hover:bg-slate-700 cursor-pointer"
                >
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="py-2.5 px-4 rounded-lg bg-slate-800 border border-slate-600 text-white text-sm hover:bg-slate-700 cursor-pointer"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.backToMainMenu()}
                  className="py-2.5 px-4 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 text-sm hover:text-white cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}

          {/* GAME OVER */}
          {hud.state === 'GAME_OVER' && hud.summary && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#03050B]/90 backdrop-blur-xs p-5 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-rose-400">
                Mission Ended
              </p>
              <h3 className="font-display text-4xl font-bold text-white mt-1">Game Over</h3>
              {hud.summary.isNewHighScore && (
                <p className="mt-2 font-mono text-xs font-semibold text-amber-300 uppercase tracking-wider">
                  ★ New High Score
                </p>
              )}

              <div className="mt-5 grid grid-cols-2 gap-2.5 w-full max-w-sm text-left">
                <div className="bg-slate-900/90 border border-slate-700 rounded-lg p-3">
                  <p className="text-[10px] font-mono text-slate-400 uppercase">Score</p>
                  <p className="font-mono text-lg font-bold text-white">
                    {hud.summary.score.toLocaleString()}
                  </p>
                </div>
                <div className="bg-slate-900/90 border border-slate-700 rounded-lg p-3">
                  <p className="text-[10px] font-mono text-slate-400 uppercase">Stage</p>
                  <p className="font-mono text-lg font-bold text-sky-400">
                    {hud.summary.stageReached}
                  </p>
                </div>
                <div className="bg-slate-900/90 border border-slate-700 rounded-lg p-3">
                  <p className="text-[10px] font-mono text-slate-400 uppercase">Accuracy</p>
                  <p className="font-mono text-lg font-bold text-emerald-400">
                    {hud.summary.accuracy}%
                  </p>
                </div>
                <div className="bg-slate-900/90 border border-slate-700 rounded-lg p-3">
                  <p className="text-[10px] font-mono text-slate-400 uppercase">Rescues</p>
                  <p className="font-mono text-lg font-bold text-amber-300">
                    {hud.summary.fightersRescued} / {hud.summary.fightersCaptured}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewGame(hud.summary!.mode, hud.summary!.difficulty)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.backToMainMenu()}
                  className="px-5 py-2.5 rounded-lg bg-slate-800 border border-slate-600 text-white text-sm font-medium hover:bg-slate-700 cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Status strip */}
        <div className="mt-2.5 px-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F2EC]/85">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[#E9C982]">
              {hud.dualFighterActive ? 'Dual Fighter' : 'Single Fighter'}
            </span>
            {hud.shieldActive && (
              <span className="inline-flex items-center gap-1 font-mono text-teal-300">
                <Shield className="w-3.5 h-3.5" />
                Shield
              </span>
            )}
            {hud.activePowerUps.map((pu) => (
              <span key={pu.type} className="font-mono" style={{ color: pu.color }}>
                {pu.label} ({Math.ceil(pu.remaining)}s)
              </span>
            ))}
          </div>
          <span className="font-mono text-[10px] text-[#F4F2EC]/60 hidden sm:inline">
            ←/→ or A/D · Space / Click · P / Esc
          </span>
        </div>

        {/* Mobile controls */}
        <div className="mt-3 flex sm:hidden items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onTouchStart={() => engineRef.current?.setKey('ArrowLeft', true)}
              onTouchEnd={() => engineRef.current?.setKey('ArrowLeft', false)}
              onTouchCancel={() => engineRef.current?.setKey('ArrowLeft', false)}
              aria-label="Move Left"
              className="w-14 h-12 rounded-lg bg-[#1C2A24] border border-[#E9C982]/40 text-white flex items-center justify-center active:bg-sky-700"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onTouchStart={() => engineRef.current?.setKey('ArrowRight', true)}
              onTouchEnd={() => engineRef.current?.setKey('ArrowRight', false)}
              onTouchCancel={() => engineRef.current?.setKey('ArrowRight', false)}
              aria-label="Move Right"
              className="w-14 h-12 rounded-lg bg-[#1C2A24] border border-[#E9C982]/40 text-white flex items-center justify-center active:bg-sky-700"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onTouchStart={() => engineRef.current?.setTouchFiring(true)}
            onTouchEnd={() => engineRef.current?.setTouchFiring(false)}
            onTouchCancel={() => engineRef.current?.setTouchFiring(false)}
            aria-label="Fire"
            className="flex-1 h-12 rounded-lg bg-sky-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 active:bg-sky-400"
          >
            <Crosshair className="w-4 h-4" />
            FIRE
          </button>
        </div>
      </div>

      {/* Modals */}
      {modal === 'settings' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">Settings</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#E9E4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>Master Volume</span>
                  <span className="font-mono text-xs">{Math.round(settings.masterVolume * 100)}%</span>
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
                  <span className="font-mono text-xs">{Math.round(settings.musicVolume * 100)}%</span>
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
                  <span className="font-mono text-xs">{Math.round(settings.sfxVolume * 100)}%</span>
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
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>Control Sensitivity</span>
                  <span className="font-mono text-xs">{settings.controlSensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.1}
                  value={settings.controlSensitivity}
                  onChange={(e) => updateSetting('controlSensitivity', Number(e.target.value))}
                  className="w-full accent-[#0F4C35]"
                />
              </label>
              <div className="pt-2 space-y-2 border-t border-[#E3DDD0]">
                {(
                  [
                    ['muted', 'Mute all audio'],
                    ['autoFire', 'Automatic firing'],
                    ['reducedMotion', 'Reduced motion (disable shake & star drift)'],
                    ['highContrast', 'High-contrast visuals'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => updateSetting(key, e.target.checked)}
                      className="w-4 h-4 accent-[#0F4C35]"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {modal === 'highscores' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">
                Galaga High Scores
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#E9E4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5 text-xs">
              <div className="bg-white border border-[#DED9CD] rounded-lg p-2.5">
                <p className="text-[#64706A]">Games</p>
                <p className="font-mono font-bold text-base">{localStats.gamesPlayed}</p>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-2.5">
                <p className="text-[#64706A]">Best Stage</p>
                <p className="font-mono font-bold text-base">{localStats.highestStage}</p>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-2.5">
                <p className="text-[#64706A]">Rescues</p>
                <p className="font-mono font-bold text-base">
                  {localStats.totalFightersRescued}/{localStats.totalFightersCaptured}
                </p>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-2.5">
                <p className="text-[#64706A]">Perfect Bonus</p>
                <p className="font-mono font-bold text-base">{localStats.totalPerfectChallenging}</p>
              </div>
            </div>

            <h4 className="font-semibold text-sm text-[#17201C] mb-2">Classicers Global Best</h4>
            {cloudLeaders.length === 0 ? (
              <p className="text-xs text-[#64706A] mb-5">No global scores recorded yet.</p>
            ) : (
              <div className="bg-white border border-[#DED9CD] rounded-xl overflow-hidden mb-5">
                <table className="w-full text-xs">
                  <thead className="bg-[#F4F2EC] text-[#4D5A54]">
                    <tr>
                      <th className="py-2 px-3 text-left">#</th>
                      <th className="py-2 px-3 text-left">Player</th>
                      <th className="py-2 px-3 text-right">Best Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE2]">
                    {cloudLeaders.map((r, i) => (
                      <tr key={r.uid}>
                        <td className="py-2 px-3 font-mono">{i + 1}</td>
                        <td className="py-2 px-3">{r.displayName}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {(r.galagaBest ?? 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="font-semibold text-sm text-[#17201C]">Local Top 10 by Mode</h4>
              <div className="inline-flex gap-1 p-0.5 bg-[#E9E4D8] rounded-lg">
                {MODE_ORDER.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setScoreFilterMode(m)}
                    className={`px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                      scoreFilterMode === m
                        ? 'bg-white text-[#17201C] font-semibold shadow-sm'
                        : 'text-[#4D5A54]'
                    }`}
                  >
                    {MODE_META[m].label}
                  </button>
                ))}
              </div>
            </div>

            {highScores[scoreFilterMode].length === 0 ? (
              <p className="text-xs text-[#64706A]">
                No local scores yet in {MODE_META[scoreFilterMode].label} mode.
              </p>
            ) : (
              <div className="bg-white border border-[#DED9CD] rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F4F2EC] text-[#4D5A54]">
                    <tr>
                      <th className="py-2 px-3 text-left">#</th>
                      <th className="py-2 px-3 text-left">Player</th>
                      <th className="py-2 px-3 text-left">Difficulty</th>
                      <th className="py-2 px-3 text-right">Stage</th>
                      <th className="py-2 px-3 text-right">Acc</th>
                      <th className="py-2 px-3 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE2]">
                    {highScores[scoreFilterMode].map((row, idx) => (
                      <tr key={row.id}>
                        <td className="py-2 px-3 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3">{row.playerName}</td>
                        <td className="py-2 px-3">{DIFFICULTY_CONFIGS[row.difficulty].label}</td>
                        <td className="py-2 px-3 text-right font-mono">{row.stageReached}</td>
                        <td className="py-2 px-3 text-right font-mono">{row.accuracy}%</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {row.score.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {modal === 'howtoplay' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">How to Play</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#E9E4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-sm text-[#2F3B35] list-disc pl-5 leading-relaxed">
              <li>Move horizontally with Arrow Keys, A/D, mouse, or touch drag. Hold Space, click, or tap Fire for rapid shooting.</li>
              <li>Shooting diving aliens scores double (and Boss Galaga with diving escorts awards up to 1,600 pts!).</li>
              <li><strong>Tractor Beam & Dual Fighter:</strong> Let a Boss capture a single ship, then destroy that Boss <em>while it dives</em> to rescue the ship and double your firepower. Avoid shooting your captured red ship!</li>
              <li>Stages 3, 7, 11, and every 4th stage are Challenging bonus rounds — enemies do not shoot. Hit all 40 for +10,000 pts.</li>
              <li>Extra ships unlock at 20,000, 70,000, and every +70,000 pts (max 5 lives).</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
