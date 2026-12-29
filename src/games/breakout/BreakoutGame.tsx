import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Heart,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Snowflake,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ADVENTURE_LEVELS } from './adventureLevels';
import { BreakoutEngine } from './engine';
import {
  loadAdventureProgress,
  loadBreakoutSettings,
  loadHighScores,
  loadLocalStats,
  recordHighScore,
  saveAdventureLevelResult,
  saveBreakoutSettings,
  updateLocalStats,
} from './storage';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  POWERUP_CATALOG,
  type AdventureProgress,
  type BreakoutHighScore,
  type BreakoutHudSnapshot,
  type BreakoutLocalStats,
  type BreakoutSettings,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';
import { useI18n } from '../../i18n/LanguageContext';

interface BreakoutGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'settings' | 'highscores' | 'howtoplay';

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function BreakoutGame({ user, onBack }: BreakoutGameProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BreakoutEngine | null>(null);

  const [settings, setSettings] = useState<BreakoutSettings>(() => loadBreakoutSettings());
  const [highScores, setHighScores] = useState<BreakoutHighScore[]>(() => loadHighScores());
  const [localStats, setLocalStats] = useState<BreakoutLocalStats>(() => loadLocalStats());
  const [advProgress, setAdvProgress] = useState<AdventureProgress>(() => loadAdventureProgress());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [hud, setHud] = useState<BreakoutHudSnapshot>({
    mode: 'adventure',
    state: 'MAIN_MENU',
    score: 0,
    lives: 3,
    level: 1,
    levelName: ADVENTURE_LEVELS[0].name,
    world: 1,
    worldName: ADVENTURE_LEVELS[0].worldName,
    totalLevels: ADVENTURE_LEVELS.length,
    combo: 0,
    comboMultiplier: 1,
    bricksRemaining: ADVENTURE_LEVELS[0].bricks.length,
    activeBalls: 1,
    maxBalls: 1,
    shieldActive: false,
    activeEffects: [],
    lastLevelBonus: 0,
    lastLifeBonus: 0,
    bricksDestroyedThisRun: 0,
    isNewHighScore: false,
    timeRemaining: null,
    timeElapsed: 0,
    timeLimit: null,
    chainBanner: null,
    noticeBanner: null,
    introText: ADVENTURE_LEVELS[0].introText,
    snowstormActive: false,
    frozenWorldComplete: false,
    boss: null,
    objectives: [],
    starsEarned: 0,
    bestStarsForLevel: 0,
    paddleSlowed: false,
    paddleFrozen: false,
  });

  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        const sorted = [...rows]
          .filter((r) => (r.breakoutBest ?? 0) > 0)
          .sort((a, b) => (b.breakoutBest ?? 0) - (a.breakoutBest ?? 0))
          .slice(0, 10);
        setCloudLeaders(sorted);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = LOGICAL_WIDTH;
    canvas.height = LOGICAL_HEIGHT;

    const engine = new BreakoutEngine(canvas, settings, {
      onHudUpdate: (snap) => setHud(snap),
      onLevelComplete: (summary) => {
        if (summary.mode === 'adventure') {
          setAdvProgress(saveAdventureLevelResult(summary.level, summary.stars, summary.score));
        } else {
          setLocalStats(
            updateLocalStats({
              score: summary.score,
              lastCompletedLevel: summary.level,
              bricksDestroyed: 0,
              gamesPlayedDelta: 0,
            }),
          );
        }
      },
      onRunFinished: (summary) => {
        const playerName = user.displayName || 'Player';
        const saved = recordHighScore({
          playerName,
          score: summary.score,
          level: summary.level,
          mode: summary.mode,
        });
        setHighScores(saved.list);
        engine.setNewHighScoreFlag(saved.isNewTop);

        setLocalStats(
          updateLocalStats({
            score: summary.score,
            lastCompletedLevel:
              summary.mode === 'classic'
                ? summary.won
                  ? summary.level
                  : Math.max(0, summary.level - 1)
                : 0,
            bricksDestroyed: summary.bricksDestroyed,
            gamesPlayedDelta: 1,
          }),
        );

        void recordMatchResult({
          user,
          gameType: 'breakout',
          mode: 'solo',
          difficulty: `Level ${summary.level}`,
          opponentName: 'Breakout Extreme',
          result: summary.won ? 'win' : 'loss',
          scoreLabel: `${summary.score.toLocaleString()} pts · Lv ${summary.level}`,
          breakoutScore: summary.score,
        }).then(() => {
          fetchLeaderboard()
            .then((rows) => {
              setCloudLeaders(
                [...rows]
                  .filter((r) => (r.breakoutBest ?? 0) > 0)
                  .sort((a, b) => (b.breakoutBest ?? 0) - (a.breakoutBest ?? 0))
                  .slice(0, 10),
              );
            })
            .catch(() => {});
        });
      },
    });
    engineRef.current = engine;
    engine.start();

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      engine.handleKeyDown(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => engine.handleKeyUp(e.code);
    const onBlur = () => {
      engine.clearInputs();
      engine.forcePause();
    };
    const onVisibility = () => {
      if (document.hidden) {
        engine.clearInputs();
        engine.forcePause();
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
    saveBreakoutSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  function updateSetting<K extends keyof BreakoutSettings>(key: K, value: BreakoutSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function pointerToLogicalX(clientX: number): number | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (hud.state !== 'READY' && hud.state !== 'PLAYING') return;
    const lx = pointerToLogicalX(e.clientX);
    if (lx !== null) engineRef.current?.setPointerLogicalX(lx);
  }

  function handleCanvasClick() {
    if (hud.state === 'READY' || hud.state === 'PLAYING' || hud.state === 'LEVEL_COMPLETE') {
      engineRef.current?.launchOrShoot();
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
    localStats.highestScore,
    highScores[0]?.score ?? 0,
    cloudLeaders[0]?.breakoutBest ?? 0,
  );
  const totalStarsEarned = Object.values(advProgress.starsByLevel).reduce((a, b) => a + b, 0);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DED9CD] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#2F3B35] bg-white border border-[#D4CEC1] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.quickGame.back}
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] truncate">
              Breakout Extreme
            </h1>
            <p className="text-xs text-[#5C6963] truncate">
              {`${hud.worldName} · Level ${hud.level}/${hud.totalLevels} (${hud.levelName})`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateSetting('muted', !settings.muted)}
            aria-label={settings.muted ? t.lobbyBar.unmute : t.lobbyBar.mute}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.forcePause();
              setModal('highscores');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-[#D4CEC1] text-[#17201C] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#B58A44]" />
            {t.quickGame.scores}
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.forcePause();
              setModal('settings');
            }}
            aria-label={t.quickGame.settings}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Volledig scherm sluiten' : 'Volledig scherm'}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Cabinet wrapper */}
      <div
        ref={containerRef}
        className="walnut-frame p-2.5 sm:p-4 rounded-2xl shadow-2xl flex flex-col gap-2"
      >
        {/* In-game HUD header */}
        <div className="bg-[#0B1220] border border-white/10 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1.5 font-sans">
                Score
              </span>
              <span className="font-semibold text-white">{hud.score.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1.5 font-sans">
                Best
              </span>
              <span className="font-semibold text-[#E9C982]">
                {maxScoreDisplay.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1.5 font-sans">
                Level
              </span>
              <span className="font-semibold text-cyan-300">
                {hud.level}/{hud.totalLevels}
              </span>
            </div>
            {hud.timeRemaining !== null && (
              <div
                className={`inline-flex items-center gap-1 font-semibold ${
                  hud.timeRemaining <= 25 ? 'text-rose-400 animate-pulse' : 'text-sky-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatTimer(hud.timeRemaining)}
              </div>
            )}
            <div className="flex items-center gap-1" aria-label={`${hud.lives} levens over`}>
              {Array.from({ length: Math.max(3, hud.lives) }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 ${
                    i < hud.lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            {hud.activeBalls > 1 && (
              <span className="text-xs font-semibold text-fuchsia-300">
                {hud.activeBalls}/{hud.maxBalls} ballen
              </span>
            )}
            {hud.combo >= 3 && (
              <span className="text-xs font-semibold text-amber-300">
                {hud.comboMultiplier}× combo ({hud.combo})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hud.snowstormActive && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-sky-200 animate-pulse">
                <Snowflake className="w-3.5 h-3.5" />
                Sneeuwstorm
              </span>
            )}
            {hud.shieldActive && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-sky-300">
                <Shield className="w-3.5 h-3.5" />
                Shield
              </span>
            )}
            {hud.activeEffects.map((eff) => {
              const meta = POWERUP_CATALOG[eff.type];
              return (
                <span
                  key={eff.type}
                  className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded"
                  style={{ backgroundColor: `${meta.color}25`, color: meta.color }}
                >
                  {meta.short} {Math.ceil(eff.remaining)}s
                </span>
              );
            })}
            {(hud.state === 'PLAYING' || hud.state === 'READY' || hud.state === 'PAUSED') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
              >
                {hud.state === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {hud.state === 'PAUSED' ? t.quickGame.resume : t.quickGame.pause}
              </button>
            )}
          </div>
        </div>

        {/* Adventure mission objectives & Boss HP bar */}
        {hud.mode === 'adventure' &&
          (hud.state === 'READY' || hud.state === 'PLAYING' || hud.state === 'PAUSED') && (
            <div className="bg-[#0B1220]/95 border border-white/10 rounded-lg px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {hud.objectives.map((obj) => (
                  <span
                    key={obj.id}
                    className={`inline-flex items-center gap-1.5 ${
                      obj.completed ? 'text-emerald-300' : obj.required ? 'text-white font-medium' : 'text-slate-400'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        obj.completed ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                    {obj.label}
                    {obj.target > 1 && (
                      <span className="font-mono text-[11px] opacity-80">
                        ({obj.current}/{obj.target})
                      </span>
                    )}
                  </span>
                ))}
              </div>

              {hud.boss && (() => {
                const hpPct = (hud.boss.hp / hud.boss.maxHp) * 100;
                const barClass =
                  hpPct > 66
                    ? 'bg-emerald-500'
                    : hpPct > 33
                      ? 'bg-orange-500'
                      : 'bg-rose-500';
                return (
                  <div className="flex flex-wrap items-center gap-2.5 min-w-[260px]">
                    <span className="font-semibold text-[11px] text-amber-300 whitespace-nowrap">
                      {hud.boss.name} · F{hud.boss.phase} ({hud.boss.phaseName})
                      {hud.boss.state === 'Stunned' && (
                        <span className="ml-1.5 text-yellow-200 animate-pulse">
                          STUNNED {hud.boss.stunRemaining.toFixed(1)}s
                        </span>
                      )}
                    </span>
                    <div className="flex-1 min-w-[90px] h-2.5 bg-slate-800 rounded-full overflow-hidden border border-white/10">
                      <div
                        className={`h-full transition-all duration-150 ${barClass}`}
                        style={{ width: `${Math.max(0, hpPct)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-white whitespace-nowrap">
                      {hud.boss.hp}/{hud.boss.maxHp}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      S:{hud.boss.partsSummary.shieldsAlive}/{hud.boss.partsSummary.shieldsTotal} · W:
                      {hud.boss.partsSummary.weakPointsAlive}/{hud.boss.partsSummary.weakPointsTotal}
                    </span>
                  </div>
                );
              })()}
            </div>
          )}

        {/* Responsive 16:9 Playfield */}
        <div className="relative w-full aspect-[16/9] bg-[#070A12] rounded-lg overflow-hidden select-none touch-none">
          <canvas
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerDown={(e) => {
              handlePointerMove(e);
              handleCanvasClick();
            }}
            className="w-full h-full block cursor-crosshair"
            aria-label="Breakout arcade canvas"
          />

          {/* Chain reaction banner */}
          {hud.chainBanner && (
            <div className="pointer-events-none absolute inset-x-0 top-[26%] flex justify-center">
              <div className="bg-gradient-to-r from-orange-500/95 via-amber-400/95 to-orange-500/95 text-[#1A0D02] px-6 py-2 rounded-xl font-display font-bold text-xl sm:text-2xl shadow-lg tracking-wide">
                {hud.chainBanner}
              </div>
            </div>
          )}

          {/* Contextual tip / Snowstorm / Boss Phase notice */}
          {hud.noticeBanner && (
            <div className="pointer-events-none absolute inset-x-0 top-[10%] flex justify-center px-4">
              <div className="bg-[#0B1220]/90 border border-sky-400/40 px-4 py-1.5 rounded-lg text-xs font-medium text-sky-100 text-center max-w-lg">
                {hud.noticeBanner}
              </div>
            </div>
          )}

          {/* Launch prompt when ball attached */}
          {hud.state === 'READY' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[18%] flex flex-col items-center gap-1.5 px-4">
              {hud.introText && (
                <div className="bg-black/72 border border-white/15 px-4 py-1.5 rounded-lg text-xs text-slate-200 text-center max-w-lg">
                  {hud.introText}
                </div>
              )}
              <div className="bg-cyan-500/20 border border-cyan-300/40 px-4 py-1 rounded-lg text-xs font-medium text-cyan-100">
                Spatie, klik of tik om te lanceren · Level {hud.level}: {hud.levelName}
              </div>
            </div>
          )}

          {/* Life lost brief flash */}
          {hud.state === 'LIFE_LOST' && (
            <div className="pointer-events-none absolute inset-0 bg-rose-950/35 flex items-center justify-center">
              <div className="bg-[#0B1220]/90 border border-rose-400/40 px-8 py-5 rounded-xl text-center">
                <p className="font-display text-3xl text-rose-300 font-semibold">
                  {hud.lives > 0 ? 'Bal verloren' : 'Geen levens meer'}
                </p>
                <p className="text-sm text-slate-300 mt-1">
                  {hud.lives > 0 ? `${hud.lives} ${hud.lives === 1 ? 'leven' : 'levens'} over` : 'Run beëindigen...'}
                </p>
              </div>
            </div>
          )}

          {/* Simplified MAIN MENU overlay */}
          {hud.state === 'MAIN_MENU' && (() => {
            const targetLevelId = Math.max(1, Math.min(ADVENTURE_LEVELS.length, advProgress.unlockedLevel));
            const targetLevel = ADVENTURE_LEVELS[targetLevelId - 1] ?? ADVENTURE_LEVELS[0];
            const isReturning = targetLevelId > 1 || Object.keys(advProgress.starsByLevel).length > 0;
            return (
              <div className="absolute inset-0 bg-[#070A12]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
                <div className="max-w-md w-full text-center space-y-5">
                  <div>
                    <h2 className="font-display text-4xl sm:text-5xl font-semibold text-white tracking-tight">
                      Breakout Extreme
                    </h2>
                    <p className="text-sm text-slate-300 mt-2">
                      {isReturning
                        ? `${t.quickGame.continuePlay} — L${targetLevel.id}: ${targetLevel.name}`
                        : `L1–3 ${t.quickGame.classic} · L4–${ADVENTURE_LEVELS.length} ${t.quickGame.adventure}`}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 max-w-xs mx-auto">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.startAdventureLevel(targetLevelId, true)}
                      className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-cyan-400 text-[#071019] text-base font-bold tracking-wide hover:bg-cyan-300 shadow-lg transition-colors cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      {t.quickGame.play}
                    </button>

                    <button
                      type="button"
                      onClick={() => engineRef.current?.openLevelSelect()}
                      className="w-full py-2.5 px-5 rounded-lg bg-white/10 border border-white/20 text-white text-sm font-medium hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      {t.quickGame.levels} (1–{ADVENTURE_LEVELS.length})
                    </button>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setModal('highscores')}
                        className="py-2 px-2 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                      >
                        {t.quickGame.scores}
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal('settings')}
                        className="py-2 px-2 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                      >
                        {t.quickGame.settings}
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal('howtoplay')}
                        className="py-2 px-2 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                      >
                        {t.quickGame.help}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs font-mono text-amber-300">
                    {t.quickGame.stars}: {totalStarsEarned} / {ADVENTURE_LEVELS.length * 3}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* UNIFIED LEVEL SELECT overlay (1-3 Classic, 4-8 Adventure Arena, 9-14 Frozen World) */}
          {hud.state === 'LEVEL_SELECT' && (
            <div className="absolute inset-0 bg-[#070A12]/90 backdrop-blur-[2px] flex flex-col justify-between p-4 sm:p-6 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {t.quickGame.levels} (1–{ADVENTURE_LEVELS.length})
                  </h2>
                  <p className="text-xs text-slate-300">
                    L1–3 {t.quickGame.classic} · L4–{ADVENTURE_LEVELS.length} {t.quickGame.adventure}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.quitToMenu()}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs hover:bg-white/20 cursor-pointer"
                >
                  {t.quickGame.back}
                </button>
              </div>

              <div className="space-y-3.5 my-auto py-3">
                {([1, 2, 3] as const).map((worldNum) => {
                  const worldLevels = ADVENTURE_LEVELS.filter((l) => l.world === worldNum);
                  const title =
                    worldNum === 1
                      ? 'Classic Start (Level 1–3)'
                      : worldNum === 2
                        ? 'Adventure Arena (Level 4–8)'
                        : 'Frozen World (Level 9–14)';
                  return (
                    <div key={worldNum} className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                        {worldNum === 3 && <Snowflake className="w-3.5 h-3.5" />}
                        {title}
                      </h3>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {worldLevels.map((lvl) => {
                          const unlocked = lvl.id <= advProgress.unlockedLevel;
                          const stars = advProgress.starsByLevel[lvl.id] ?? 0;
                          const isBoss = Boolean(lvl.boss);
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              disabled={!unlocked}
                              onClick={() => engineRef.current?.startAdventureLevel(lvl.id, true)}
                              className={`p-2.5 rounded-xl border text-left transition-all ${
                                unlocked
                                  ? isBoss
                                    ? 'bg-amber-950/40 border-amber-400/50 hover:border-amber-300 cursor-pointer'
                                    : worldNum === 3
                                      ? 'bg-sky-950/45 border-sky-400/35 hover:border-sky-300 cursor-pointer'
                                      : 'bg-white/10 border-white/15 hover:border-cyan-300 cursor-pointer'
                                  : 'bg-black/40 border-white/5 opacity-55 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-xs font-bold text-slate-300">
                                  L{lvl.id}
                                </span>
                                {!unlocked ? (
                                  <Lock className="w-3 h-3 text-slate-500" />
                                ) : isBoss ? (
                                  <span className="text-[9px] font-mono font-bold text-amber-300">
                                    BOSS
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[11px] font-semibold text-white truncate mt-1">
                                {lvl.name}
                              </p>
                              <div className="flex items-center gap-0.5 mt-1.5">
                                {[1, 2, 3].map((n) => (
                                  <Star
                                    key={n}
                                    className={`w-3 h-3 ${
                                      n <= stars
                                        ? 'text-amber-300 fill-amber-300'
                                        : 'text-slate-600'
                                    }`}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PAUSED overlay */}
          {hud.state === 'PAUSED' && !modal && (
            <div className="absolute inset-0 bg-[#070A12]/78 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-xs w-full bg-[#111827] border border-white/15 rounded-2xl p-6 text-center space-y-3">
                <h2 className="font-display text-2xl font-semibold text-white">
                  {t.quickGame.pause}
                </h2>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="w-full py-2.5 rounded-lg bg-cyan-400 text-[#071019] text-sm font-semibold hover:bg-cyan-300 cursor-pointer"
                >
                  {t.quickGame.resume}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartCurrentLevel()}
                  className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                >
                  {t.quickGame.restart}
                </button>
                <button
                  type="button"
                  onClick={() => setModal('settings')}
                  className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                >
                  {t.quickGame.settings}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.quitToMenu()}
                  className="w-full py-2.5 rounded-lg border border-white/15 text-slate-300 text-sm font-medium hover:text-white cursor-pointer"
                >
                  {t.quickGame.mainMenu}
                </button>
              </div>
            </div>
          )}

          {/* LEVEL COMPLETE overlay */}
          {hud.state === 'LEVEL_COMPLETE' && (
            <div className="absolute inset-0 bg-[#070A12]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#111827] border border-emerald-400/35 rounded-2xl p-7 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-emerald-300">
                  {hud.level === 3
                    ? `${t.quickGame.classic} ✓`
                    : hud.level === 8
                      ? 'Arena ✓'
                      : `${t.quickGame.levelComplete} (${hud.level})`}
                </h2>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-8 h-8 ${
                        n <= hud.starsEarned
                          ? 'text-amber-300 fill-amber-300 drop-shadow'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="space-y-1 text-sm font-mono tabular-nums text-slate-200">
                  <p>Level bonus: +{hud.lastLevelBonus.toLocaleString()}</p>
                  <p className="text-lg font-semibold text-white">
                    {t.quickGame.score}: {hud.score.toLocaleString()}
                  </p>
                </div>
                {hud.level === 3 && (
                  <p className="text-xs font-semibold text-cyan-300">
                    {t.quickGame.adventure} — L4!
                  </p>
                )}
                {hud.level === 8 && (
                  <p className="text-xs font-semibold text-sky-300">
                    Frozen World (L9–14)!
                  </p>
                )}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.nextLevel()}
                    className="w-full py-3 rounded-lg bg-cyan-400 text-[#071019] text-sm font-semibold hover:bg-cyan-300 cursor-pointer"
                  >
                    {t.quickGame.nextLevel} (L{hud.level + 1})
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.openLevelSelect()}
                    className="w-full py-2 rounded-lg bg-white/10 text-slate-200 text-xs font-medium hover:bg-white/20 cursor-pointer"
                  >
                    {t.quickGame.levels} (1–{ADVENTURE_LEVELS.length})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LEVEL FAILED (Timer expired) overlay */}
          {hud.state === 'LEVEL_FAILED' && (
            <div className="absolute inset-0 bg-[#070A12]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#111827] border border-rose-400/35 rounded-2xl p-7 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-rose-300">
                  {t.quickGame.gameOver}
                </h2>
                <p className="text-sm text-slate-300">
                  Level {hud.level}: {hud.levelName}
                </p>
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.restartCurrentLevel()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-cyan-400 text-[#071019] text-sm font-semibold hover:bg-cyan-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {t.quickGame.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.openLevelSelect()}
                    className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                  >
                    {t.quickGame.levels}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GAME OVER overlay */}
          {hud.state === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#070A12]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#111827] border border-rose-400/30 rounded-2xl p-7 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-white">
                  {t.quickGame.gameOver}
                </h2>
                {hud.isNewHighScore && (
                  <p className="text-sm font-semibold text-[#E9C982]">
                    {t.quickGame.best}!
                  </p>
                )}
                <div className="space-y-1 text-sm font-mono tabular-nums text-slate-300">
                  <p className="text-2xl font-semibold text-white">
                    {hud.score.toLocaleString()} pts
                  </p>
                  <p>Level {hud.level} / {hud.totalLevels}</p>
                </div>
                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startAdventureLevel(hud.level, true)}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-cyan-400 text-[#071019] text-sm font-semibold hover:bg-cyan-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {t.quickGame.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.quitToMenu()}
                    className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                  >
                    {t.quickGame.mainMenu}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GAME WON overlay */}
          {hud.state === 'GAME_WON' && (
            <div className="absolute inset-0 bg-[#070A12]/82 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#111827] border border-[#E9C982]/45 rounded-2xl p-7 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-[#E9C982]">
                  {t.quickGame.levelComplete} ({ADVENTURE_LEVELS.length}/{ADVENTURE_LEVELS.length})
                </h2>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-8 h-8 ${
                        n <= hud.starsEarned
                          ? 'text-amber-300 fill-amber-300'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="space-y-1 text-sm font-mono tabular-nums text-slate-200">
                  <p>+{hud.lastLifeBonus.toLocaleString()}</p>
                  <p className="text-2xl font-semibold text-white">
                    {t.quickGame.score}: {hud.score.toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.openLevelSelect()}
                    className="w-full py-3 rounded-lg bg-[#E9C982] text-[#17201C] text-sm font-semibold hover:bg-[#DFB968] cursor-pointer"
                  >
                    {t.quickGame.levels}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.quitToMenu()}
                    className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                  >
                    {t.quickGame.mainMenu}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact legend bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#5C6963] px-1">
        <span>Besturing: Pijltjes/A-D, muis of touch · Spatie lanceert & schiet lasers · P/Esc pauzeert</span>
        <span className="font-mono tabular-nums">
          Stenen: Normaal (1) · Sterk (2) · IJs (2, barst) · Versterkt IJs (3) · Bewegend IJs (↔) · Bom (!) · Bonus (★)
        </span>
      </div>

      {/* Modals */}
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
              aria-label="Sluiten"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#5C6963] hover:bg-[#ECE8DF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {modal === 'highscores' && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Breakout High Scores
                </h2>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Classicers Global Best
                  </h3>
                  {cloudLeaders.length === 0 ? (
                    <p className="text-sm text-[#5C6963]">Nog geen cloud scores opgeslagen.</p>
                  ) : (
                    <div className="bg-white border border-[#E3DDD0] rounded-xl divide-y divide-[#F0ECE2] text-sm">
                      {cloudLeaders.map((p, i) => (
                        <div key={p.uid} className="px-4 py-2.5 flex items-center justify-between">
                          <span className="truncate font-medium text-[#17201C]">
                            <span className="font-mono text-xs text-[#64706A] mr-2">#{i + 1}</span>
                            {p.displayName}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#0F4C35]">
                            {(p.breakoutBest ?? 0).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Jouw top 10 runs (Lokaal)
                  </h3>
                  {highScores.length === 0 ? (
                    <p className="text-sm text-[#5C6963]">Speel een run om hier te verschijnen.</p>
                  ) : (
                    <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-[#F4F2EC] text-[#4D5A54] text-left">
                            <th className="py-2 px-3">#</th>
                            <th className="py-2 px-3">Speler</th>
                            <th className="py-2 px-3 text-right">Score</th>
                            <th className="py-2 px-3 text-right">Lv</th>
                            <th className="py-2 px-3 text-right">Datum</th>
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
                              <td className="py-2 px-3 text-right text-[#64706A]">{h.date}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#64706A] font-mono tabular-nums">
                  Sterren: {totalStarsEarned}/{ADVENTURE_LEVELS.length * 3} · Potjes gespeeld:{' '}
                  {localStats.totalGamesPlayed}
                </p>
              </div>
            )}

            {modal === 'settings' && (() => {
              const hintsOn =
                settings.hintDifficulty !== 'hard' && settings.hintDifficulty !== 'expert';
              const effectiveVolume = settings.muted ? 0 : settings.masterVolume;
              return (
                <div className="space-y-5">
                  <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                    {t.quickGame.settings}
                  </h2>

                  <div className="space-y-4 text-sm">
                    {/* 1. Geluidsvolume */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#2F3B35]">Geluidsvolume</span>
                        <span className="font-mono text-xs tabular-nums text-[#4D5A54]">
                          {effectiveVolume}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={effectiveVolume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setSettings((prev) => ({
                            ...prev,
                            masterVolume: v,
                            musicEnabled: v > 0,
                            sfxEnabled: v > 0,
                            muted: v === 0,
                          }));
                        }}
                        className="w-full accent-[#0F4C35] cursor-pointer"
                      />
                    </div>

                    {/* 2. Hoog contrast */}
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#2F3B35]">Hoog contrast</span>
                      <div className="grid grid-cols-2 gap-1.5 w-36">
                        <button
                          type="button"
                          onClick={() => updateSetting('highContrast', true)}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            settings.highContrast
                              ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                              : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                          }`}
                        >
                          Aan
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSetting('highContrast', false)}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            !settings.highContrast
                              ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                              : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                          }`}
                        >
                          Uit
                        </button>
                      </div>
                    </div>

                    {/* 3. Hints (Aan / Uit) */}
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#2F3B35]">Hints</span>
                      <div className="grid grid-cols-2 gap-1.5 w-36">
                        <button
                          type="button"
                          onClick={() => updateSetting('hintDifficulty', 'easy')}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            hintsOn
                              ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                              : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                          }`}
                        >
                          Aan
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSetting('hintDifficulty', 'expert')}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            !hintsOn
                              ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                              : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                          }`}
                        >
                          Uit
                        </button>
                      </div>
                    </div>

                    {/* 4. Moeilijkheidsgraad (bepaalt paddle-gevoeligheid) */}
                    <div className="space-y-1.5">
                      <span className="block font-semibold text-[#2F3B35]">
                        Moeilijkheidsgraad
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['high', 'Makkelijk'],
                            ['medium', 'Normaal'],
                            ['low', 'Moeilijk'],
                          ] as const
                        ).map(([sens, label]) => (
                          <button
                            key={sens}
                            type="button"
                            onClick={() => updateSetting('sensitivity', sens)}
                            className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              settings.sensitivity === sens
                                ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                                : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 5. Level */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#2F3B35]">Level</span>
                        <span className="font-mono text-xs tabular-nums text-[#4D5A54]">
                          {hud.level} / {ADVENTURE_LEVELS.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {ADVENTURE_LEVELS.map((lvl) => {
                          const active = hud.level === lvl.id;
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => {
                                engineRef.current?.startAdventureLevel(lvl.id, true);
                                setModal(null);
                              }}
                              className={`py-1.5 rounded-lg border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                                  : 'bg-white border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35]'
                              }`}
                            >
                              {lvl.id}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {modal === 'howtoplay' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  {t.quickGame.help} — Breakout Extreme
                </h2>
                <ul className="text-sm text-[#2F3B35] space-y-1.5 list-disc pl-5">
                  <li><strong>14 levels in één campagne:</strong> Begin met 3 Classic levels (L1–3), gevolgd door Adventure Arena (L4–8) en Frozen World (L9–14).</li>
                  <li><strong>Explosies & Kettingreacties:</strong> Bommen raken een 3×3-gebied. Activeer meerdere bommen in één ketting voor +500 / +1.000 / +1.750 / +3.000 bonuspunten!</li>
                  <li><strong>Eindbazen (L8 & L14):</strong> Raak de kern van de Stone Guardian (100 HP) en het Ice Monster (150 HP). Ontwijk vallende stenen en ijsprojectielen.</li>
                  <li><strong>Multi-Ball & IJsstenen:</strong> Je verliest pas een leven als alle ballen weg zijn. IJsstenen vragen 2 treffers, versterkt ijs 3 treffers.</li>
                </ul>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  {Object.values(POWERUP_CATALOG).map((p) => (
                    <div
                      key={p.type}
                      className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E3DDD0]"
                    >
                      <span
                        className="font-mono font-bold px-1.5 py-0.5 rounded text-[10px] text-[#0B1220] shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.short}
                      </span>
                      <span className="text-[#2F3B35]">{p.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
