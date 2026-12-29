import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Cherry,
  Crown,
  Gamepad2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useI18n } from '../../i18n/LanguageContext';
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
  FRUIT_CATALOG,
  FRUIT_COMBO_WINDOW_SECONDS,
  FRUIT_MAP,
  GHOST_META,
  GHOST_ORDER,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  STARTING_LIVES,
  type CardinalDirection,
  type PacmanAdventureProgress,
  type PacmanHighScore,
  type PacmanHudSnapshot,
  type PacmanLocalStats,
  type PacmanSettings,
  type WorldId,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface PacmanGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'levels' | 'settings' | 'highscores' | 'howtoplay';

export function PacmanGame({ user, onBack }: PacmanGameProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PacmanEngine | null>(null);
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
    levelName: initialLevelDef.name,
    worldId: initialLevelDef.worldId,
    worldName: WORLD_THEMES[initialLevelDef.worldId].name,
    mechanic: initialLevelDef.mechanic,
    lives: STARTING_LIVES,
    pelletsRemaining: 0,
    totalPellets: 0,
    mazeName: initialLevelDef.name,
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
    challengeKind: initialLevelDef.challengeKind,
    challengeFruitsCollected: 0,
    challengeFruitsTarget: initialLevelDef.challengeFruitTarget,
    challengeTimerRemaining: null,
    challengePhase: 'NONE',
    activePowerUps: [],
    hintMessage: null,
    movingWallsPhase: 'NONE',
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
    const initialAdv = loadAdventureProgress();

    const engine = new PacmanEngine(canvas, settings, initialBest, {
      onHudUpdate: (snap) => setHud(snap),
      onAdventureLevelClear: (summary) => {
        const updated = recordAdventureLevelClear(
          summary.level,
          summary.score,
          summary.stars,
          summary.fruitsCollected,
        );
        setAdventure(updated);
      },
      onGameOver: (summary) => {
        const playerName = user.displayName || 'Player';
        const nextScores = savePacmanHighScore({
          playerName,
          score: summary.score,
          level: summary.level,
          mode: summary.mode,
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
          difficulty:
            summary.mode === 'ADVENTURE'
              ? `Adventure Lv ${summary.level}`
              : `Classic Lv ${summary.level}`,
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
    engine.previewMenuLevel(initialAdv.unlockedLevel);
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

  useEffect(() => {
    savePacmanSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  function updateSetting<K extends keyof PacmanSettings>(key: K, value: PacmanSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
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

  const worldTheme = WORLD_THEMES[hud.worldId];
  const worldLevels = useMemo(() => getLevelsForWorld(selectedWorld), [selectedWorld]);
  const totalStars = useMemo(
    () =>
      Object.values(adventure.levels).reduce((sum, entry) => sum + (entry.stars || 0), 0),
    [adventure.levels],
  );
  const resumeLevelDef = getAdventureLevel(adventure.unlockedLevel);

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
            {t.quickGame.back}
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] truncate">
              Pac-Man
            </h1>
            <p className="text-xs text-[#5C6963] truncate">
              {hud.mode === 'ADVENTURE'
                ? `${hud.worldName} · Lv ${hud.level} ${hud.levelName}`
                : `${t.quickGame.classic} · Level ${hud.level}`}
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
            {t.quickGame.scores}
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.pauseIfActive();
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
          <div className="flex items-center gap-3 sm:gap-4 text-sm font-mono tabular-nums min-w-0">
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                {t.quickGame.score}
              </span>
              <span className="font-semibold text-white">{hud.score.toLocaleString()}</span>
            </div>
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                {t.quickGame.best}
              </span>
              <span className="font-semibold text-[#E9C982]">
                {maxScoreDisplay.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                Lv
              </span>
              <span className="font-semibold text-yellow-300">
                {hud.level}
                {hud.mode === 'ADVENTURE' && <span className="text-slate-500 text-xs">/30</span>}
              </span>
            </div>
            {hud.comboMultiplier > 1 && hud.comboRemaining > 0 && (
              <div>
                <span className="block text-[9px] uppercase tracking-wider text-emerald-400 font-sans">
                  Combo
                </span>
                <span className="font-semibold text-emerald-300">
                  {hud.comboMultiplier}×
                </span>
              </div>
            )}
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
                {hud.state === 'PAUSED' ? t.quickGame.resume : t.quickGame.pause}
              </button>
            )}
          </div>
        </div>

        {/* Dynamic challenge / power-up strip (only shown when active during play) */}
        {(hud.state === 'PLAYING' || hud.state === 'READY') &&
          (hud.challengePhase !== 'NONE' ||
            hud.activePowerUps.length > 0 ||
            (hud.comboMultiplier > 1 && hud.comboRemaining > 0) ||
            hud.hintMessage) && (
            <div className="bg-[#090F1E] border border-white/10 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex items-center gap-2 flex-wrap">
                {hud.challengePhase === 'FRENZY' && (
                  <span className="text-amber-300 font-semibold">
                    <Cherry className="w-3 h-3 inline mr-1 -mt-0.5" />
                    {hud.challengeFruitsCollected}/{hud.challengeFruitsTarget} ·{' '}
                    {Math.ceil(hud.challengeTimerRemaining ?? 0)}s
                  </span>
                )}
                {hud.challengePhase === 'PELLETS' && (
                  <span className="text-sky-300 font-semibold">
                    <Crown className="w-3 h-3 inline mr-1 -mt-0.5" />
                    Pellets → King
                  </span>
                )}
                {hud.challengePhase === 'CATCH_KING' && (
                  <span className="text-yellow-300 font-semibold animate-pulse">
                    <Crown className="w-3 h-3 inline mr-1 -mt-0.5" />
                    {Math.ceil(hud.challengeTimerRemaining ?? 0)}s
                  </span>
                )}
                {hud.activePowerUps.map((pu) => (
                  <span
                    key={pu.type}
                    className="px-1.5 py-0.5 rounded bg-white/10 font-semibold"
                    style={{ color: pu.color }}
                  >
                    {pu.shortLabel} {Math.ceil(pu.remaining)}s
                  </span>
                ))}
                {hud.comboMultiplier > 1 && hud.comboRemaining > 0 && (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    {hud.comboMultiplier}×
                    <span className="inline-block w-10 h-1 bg-white/15 rounded overflow-hidden">
                      <span
                        className="block h-full bg-emerald-400"
                        style={{
                          width: `${Math.min(100, (hud.comboRemaining / FRUIT_COMBO_WINDOW_SECONDS) * 100)}%`,
                        }}
                      />
                    </span>
                  </span>
                )}
              </div>
              {hud.hintMessage && (
                <span className="text-amber-200/90 truncate max-w-[230px]">{hud.hintMessage}</span>
              )}
            </div>
          )}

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

          {/* READY banner positioned beneath the ghost house */}
          {hud.state === 'READY' && (
            <div className="pointer-events-none absolute inset-x-0 top-[56%] flex justify-center">
              <span className="font-mono text-base sm:text-lg font-bold tracking-[0.22em] text-yellow-300 bg-[#050811]/85 px-3 py-0.5 rounded">
                READY!
              </span>
            </div>
          )}

          {/* MAIN MENU overlay — clean & direct: 1 big PLAY button + Classic / Levels / Settings */}
          {hud.state === 'MAIN_MENU' && (
            <div className="absolute inset-0 bg-[#050811]/78 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full text-center space-y-5">
                <div>
                  <h2 className="font-display text-4xl sm:text-5xl font-semibold text-yellow-300 tracking-tight">
                    Pac-Man
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
                    30 Levels · 6 Worlds · Wandering Fruit
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-left flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className="block text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: WORLD_THEMES[resumeLevelDef.worldId].accent }}
                    >
                      {WORLD_THEMES[resumeLevelDef.worldId].name}
                    </span>
                    <span className="block text-sm font-semibold text-white truncate">
                      Level {resumeLevelDef.id} · {resumeLevelDef.name}
                    </span>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs text-amber-300">
                    <Star className="w-3.5 h-3.5 inline -mt-0.5 mr-0.5 fill-amber-300" />
                    {totalStars}/{ADVENTURE_LEVELS.length * 3}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 max-w-[270px] mx-auto">
                  <button
                    type="button"
                    onClick={() => handlePlayAdventure()}
                    className="w-full py-3.5 px-5 rounded-xl bg-yellow-400 text-[#050811] text-base font-extrabold tracking-wide hover:bg-yellow-300 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    {t.quickGame.play}
                  </button>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handlePlayClassic}
                      className="py-2.5 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      {t.quickGame.classic}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWorld(resumeLevelDef.worldId);
                        setModal('levels');
                      }}
                      className="py-2.5 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      {t.quickGame.levels}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal('settings')}
                      className="py-2.5 px-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    >
                      {t.quickGame.settings}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModal('howtoplay')}
                    className="text-xs text-slate-400 hover:text-slate-200 underline-offset-4 hover:underline cursor-pointer pt-1"
                  >
                    {t.quickGame.help}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAUSED overlay */}
          {hud.state === 'PAUSED' && !modal && (
            <div className="absolute inset-0 bg-[#050811]/78 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-xs w-full bg-[#0F172A] border border-white/15 rounded-2xl p-6 text-center space-y-3">
                <h2 className="font-display text-2xl font-semibold text-white">
                  {t.quickGame.pause}
                </h2>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="w-full py-2.5 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                >
                  {t.quickGame.resume}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewGame()}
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
                  onClick={() => engineRef.current?.returnToMenu(adventure.unlockedLevel)}
                  className="w-full py-2.5 rounded-lg border border-white/15 text-slate-300 text-sm font-medium hover:text-white cursor-pointer"
                >
                  {t.quickGame.mainMenu}
                </button>
              </div>
            </div>
          )}

          {/* LEVEL COMPLETE overlay */}
          {hud.state === 'LEVEL_COMPLETE' && (
            <div className="absolute inset-0 bg-[#050811]/72 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-xs w-full bg-[#0F172A] border border-yellow-400/50 rounded-2xl p-6 text-center space-y-3.5">
                <p
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: worldTheme.accent }}
                >
                  {hud.worldName}
                </p>
                <h2 className="font-display text-2xl font-semibold text-yellow-300">
                  {t.quickGame.levelComplete.replace('{n}', String(hud.level))}
                </h2>

                {hud.mode === 'ADVENTURE' && hud.levelClear ? (
                  <>
                    <div className="flex justify-center gap-1.5 py-1">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-7 h-7 ${
                            n <= hud.levelClear!.stars
                              ? 'text-yellow-400 fill-yellow-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="text-xs font-mono text-slate-300 space-y-1">
                      <p className="text-lg font-semibold text-white">
                        {hud.score.toLocaleString()} pts
                      </p>
                      <p>Fruits collected: {hud.levelClear.fruitsCollected}</p>
                      {hud.levelClear.challengeBonus > 0 && (
                        <p className="text-amber-300">
                          Challenge bonus: +{hud.levelClear.challengeBonus.toLocaleString()}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 pt-1">
                      {hud.levelClear.hasNextLevel ? (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.startNextAdventureLevel()}
                          className="w-full py-2.5 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                        >
                          {t.quickGame.nextLevel} ({hud.level + 1})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setModal('levels');
                            engineRef.current?.returnToMenu(1);
                          }}
                          className="w-full py-2.5 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                        >
                          Campaign Complete!
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => engineRef.current?.returnToMenu(adventure.unlockedLevel)}
                        className="w-full py-2 rounded-lg bg-white/10 text-slate-200 text-xs font-medium hover:bg-white/20 cursor-pointer"
                      >
                        {t.quickGame.mainMenu}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs font-mono text-slate-200">Loading next maze...</p>
                )}
              </div>
            </div>
          )}

          {/* GAME OVER overlay */}
          {hud.state === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#050811]/82 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="max-w-sm w-full bg-[#0F172A] border border-rose-400/35 rounded-2xl p-6 text-center space-y-4">
                <h2 className="font-display text-3xl font-semibold text-rose-300">
                  {hud.summary?.reason === 'timeout' ? 'Time Up!' : t.quickGame.gameOver}
                </h2>
                {hud.summary?.isNewBest && (
                  <p className="text-xs font-semibold text-[#E9C982]">
                    New personal high score!
                  </p>
                )}
                <div className="space-y-1 text-sm font-mono tabular-nums text-slate-300">
                  <p className="text-2xl font-semibold text-white">
                    {hud.score.toLocaleString()} pts
                  </p>
                  <p>
                    {hud.worldName} · Lv {hud.summary?.level ?? hud.level}
                  </p>
                  <p className="text-xs text-slate-400">
                    Pellets: {hud.summary?.pelletsCollected ?? 0} · Ghosts:{' '}
                    {hud.summary?.ghostsEaten ?? 0} · Fruits: {hud.summary?.fruitsCollected ?? 0}
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-yellow-400 text-[#050811] text-sm font-bold hover:bg-yellow-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {t.quickGame.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu(adventure.unlockedLevel)}
                    className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 cursor-pointer"
                  >
                    {t.quickGame.mainMenu}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cabinet Footer: Lives + Active/Collected Fruits */}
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

          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300 min-w-0">
            {hud.activeFruits.length > 0 && (
              <span className="text-yellow-300 truncate">
                {hud.activeFruits[0].isKing
                  ? 'KING'
                  : hud.activeFruits[0].isGolden
                  ? 'GOLD'
                  : hud.activeFruits[0].label}{' '}
                {hud.activeFruits[0].shielded
                  ? ''
                  : `${Math.ceil(hud.activeFruits[0].remaining)}s`}
              </span>
            )}
            <div className="flex items-center gap-1" aria-label="Collected bonus fruits">
              {hud.collectedFruits.slice(-6).map((ft, idx) => {
                const info = FRUIT_MAP[ft] ?? FRUIT_CATALOG[0];
                return (
                  <span
                    key={`${ft}-${idx}`}
                    title={info.label}
                    className="w-3 h-3 rounded-full inline-block border border-white/30"
                    style={{ backgroundColor: info.color }}
                  />
                );
              })}
            </div>
            <span className="text-slate-400 tabular-nums shrink-0">
              {hud.pelletsRemaining} left
            </span>
          </div>
        </div>
      </div>

      {/* Optional On-Screen D-Pad */}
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
        <span>Arrows / WASD or swipe · P / Esc pauses · Enter plays</span>
        <span className="font-mono tabular-nums">1UP at 10,000 pts</span>
      </div>

      {/* Modals: Levels, High Scores, Settings, How to Play */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 relative shadow-xl max-h-[86vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label={t.quickGame.close}
              className="absolute top-4 right-4 p-2 rounded-lg text-[#5C6963] hover:bg-[#ECE8DF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {modal === 'levels' && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                    Adventure Levels
                  </h2>
                  <p className="text-xs text-[#5C6963] mt-0.5">
                    6 worlds · 30 levels · {totalStars}/{ADVENTURE_LEVELS.length * 3} stars earned
                  </p>
                </div>

                {/* 6 World selector tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {WORLD_ORDER.map((wId) => {
                    const wt = WORLD_THEMES[wId];
                    const isSelected = selectedWorld === wId;
                    const firstLevelId = (wId - 1) * 5 + 1;
                    const unlocked = adventure.unlockedLevel >= firstLevelId;
                    return (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => setSelectedWorld(wId)}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-white text-[#17201C] border-[#DED9CD] hover:border-[#0F4C35]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold truncate">{wt.name}</span>
                          {!unlocked && <Lock className="w-3 h-3 opacity-60 shrink-0" />}
                        </div>
                        <span
                          className={`block text-[10px] truncate ${
                            isSelected ? 'text-slate-300' : 'text-[#5C6963]'
                          }`}
                        >
                          Lv {firstLevelId}–{firstLevelId + 4} · {wt.mechanicLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 5 Levels inside selected world */}
                <div className="grid grid-cols-1 gap-2.5">
                  {worldLevels.map((lvl) => {
                    const prog = adventure.levels[lvl.id];
                    const isUnlocked = lvl.id <= adventure.unlockedLevel;
                    const fruitInfo = FRUIT_MAP[lvl.fruitType] ?? FRUIT_CATALOG[0];
                    const wt = WORLD_THEMES[lvl.worldId];

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={!isUnlocked}
                        onClick={() => handlePlayAdventure(lvl.id)}
                        className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                          isUnlocked
                            ? 'bg-white border-[#DED9CD] hover:border-[#0F4C35] hover:shadow-sm cursor-pointer'
                            : 'bg-[#EFECE4] border-[#DED9CD] opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-lg font-mono font-bold text-sm flex items-center justify-center shrink-0 text-white"
                            style={{ backgroundColor: isUnlocked ? wt.wallColor : '#94A3B8' }}
                          >
                            {isUnlocked ? lvl.id : <Lock className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-[#17201C] truncate">
                                {lvl.name}
                              </span>
                              {lvl.challengeKind !== 'NONE' && (
                                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-[#5C6963] truncate">{lvl.description}</p>
                            <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-[#5C6963]">
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="w-2.5 h-2.5 rounded-full inline-block"
                                  style={{ backgroundColor: fruitInfo.color }}
                                />
                                {fruitInfo.label}
                              </span>
                              <span>· {lvl.fruitBehavior.replace('_', ' ')}</span>
                              {prog?.bestScore ? (
                                <span>· {prog.bestScore.toLocaleString()} pts</span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                (prog?.stars ?? 0) >= n
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-[#D4CEC1]'
                              }`}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {modal === 'highscores' && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Pac-Man High Scores
                </h2>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Classicers Global Best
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
                  Games: {localStats.totalGamesPlayed} · Highest Lv: {localStats.highestLevel} ·
                  Ghosts: {localStats.totalGhostsEaten} · Fruits: {localStats.totalFruitsCollected}
                </p>
              </div>
            )}

            {modal === 'settings' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Pac-Man {t.quickGame.settings}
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
                        checked={settings.showHints}
                        onChange={(e) => updateSetting('showHints', e.target.checked)}
                        className="accent-[#0F4C35]"
                      />
                      <span className="text-xs font-medium text-[#17201C]">
                        Automatic hints (fruit & safety)
                      </span>
                    </label>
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
                  <li>
                    <strong>30 Levels, 6 Worlds:</strong> Classic Maze, Fruit Garden, Frozen Maze
                    (slippery ice), Haunted Maze (teleporters & phasing ghosts), Jungle Maze
                    (moving walls), and Chaos Maze (all mechanics combined).
                  </li>
                  <li>
                    <strong>Wandering & Golden Fruit:</strong> Starting at level 3, bonus fruit
                    moves through the maze and flees when you get within 4 tiles. Rare Golden Fruit
                    awards double points.
                  </li>
                  <li>
                    <strong>Combos & Power-Ups:</strong> Collect fruit within 15 seconds for 1.5× →
                    2× → 3× → 5× multipliers. Adventure Mode also drops Magnet, Freeze, Speed, Radar,
                    Double Fruit, and Extra Life pickups.
                  </li>
                  <li>
                    <strong>Special Challenges:</strong> Every 5th level is a Fruit Frenzy or Fruit
                    King challenge with big bonus points.
                  </li>
                  <li>
                    <strong>Automatic Hints:</strong> After 10s the active fruit glows with an
                    arrow; after 15s a golden route appears; danger arrows point away from nearby
                    ghosts.
                  </li>
                </ul>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {GHOST_ORDER.map((id) => {
                    const g = GHOST_META[id];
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
                        <span className="font-semibold text-[#17201C]">{g.name}</span>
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
