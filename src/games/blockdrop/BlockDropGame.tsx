import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  BarChart3,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Star,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { recordMatchResult } from '../../lib/firestoreService';
import { useI18n } from '../../i18n/LanguageContext';
import { BlockDropEngine } from './engine';
import { ADVENTURE_LEVELS, WORLD_THEMES } from './levels';
import { buildQuickPlayConfig, isTouchDeviceLikely } from './quickPlay';
import {
  loadAdventureProgress,
  loadHighScores,
  loadSavedRun,
  loadSettings,
  loadStats,
  saveSettings,
} from './storage';
import {
  MODE_CONFIGS,
  SPRINT_TARGET_LINES,
  type BlockDropDifficulty,
  type BlockDropMode,
  type BlockDropSettings,
  type GameHudState,
  type WorldId,
} from './types';

interface BlockDropGameProps {
  user: User;
  onBack: () => void;
}

type ModalKind = null | 'settings' | 'scores' | 'stats' | 'help' | 'adventure';

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function BlockDropGame({ user, onBack }: BlockDropGameProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BlockDropEngine | null>(null);

  const [settings, setSettings] = useState<BlockDropSettings>(() => loadSettings());
  const [advProgress, setAdvProgress] = useState(() => loadAdventureProgress());
  const [selectedMode, setSelectedMode] = useState<BlockDropMode>(() =>
    loadSettings().lastMode === 'CLASSIC' ? 'CLASSIC' : 'ADVENTURE',
  );
  const [selectedWorld, setSelectedWorld] = useState<WorldId>(() => {
    const unlocked = Math.max(1, Math.min(30, loadAdventureProgress().unlockedLevel));
    return ADVENTURE_LEVELS[unlocked - 1]?.world ?? 1;
  });
  const [selectedLevelId, setSelectedLevelId] = useState<number>(() =>
    Math.max(1, Math.min(30, loadAdventureProgress().unlockedLevel)),
  );
  const [modal, setModal] = useState<ModalKind>(null);
  const [scoresTab, setScoresTab] = useState<'ADVENTURE' | 'CLASSIC'>('ADVENTURE');
  const [bonusOpen, setBonusOpen] = useState(false);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [isTouchLikely, setIsTouchLikely] = useState<boolean>(() => isTouchDeviceLikely());
  const [scoresVersion, setScoresVersion] = useState(0);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [hud, setHud] = useState<GameHudState>({
    phase: 'MENU',
    mode: selectedMode,
    difficulty: settings.lastDifficulty,
    adventureLevelId: selectedLevelId,
    adventureLevelName: ADVENTURE_LEVELS[selectedLevelId - 1]?.name ?? ADVENTURE_LEVELS[0].name,
    worldId: ADVENTURE_LEVELS[selectedLevelId - 1]?.world ?? 1,
    worldName: WORLD_THEMES[ADVENTURE_LEVELS[selectedLevelId - 1]?.world ?? 1].name,
    isBoss: false,
    bossHp: 0,
    bossMaxHp: 0,
    bossPhase: 1,
    worldComplete: false,
    introText: ADVENTURE_LEVELS[selectedLevelId - 1]?.introText ?? null,
    snowstormActive: false,
    freezePulseActive: false,
    frozenLinesCleared: 0,
    frozenDestroyed: 0,
    bombsTriggered: 0,
    explosionCellsDestroyed: 0,
    score: 0,
    highScore: 0,
    level: 1,
    lines: 0,
    combo: 0,
    backToBack: false,
    elapsedSec: 0,
    timeRemainingSec: 180,
    piecesUsed: 0,
    pps: 0,
    maxChain: 0,
    explosionsCount: 0,
    tetrisCount: 0,
    tSpinCount: 0,
    perfectClears: 0,
    shieldActive: false,
    freezeSecLeft: 0,
    slowMoSecLeft: 0,
    scoreBoostSecLeft: 0,
    powerUps: {
      FREEZE_TIME: 0,
      SLOW_MOTION: 0,
      MEGA_BOMB: 0,
      CLEAR_ROW: 0,
      CLEAR_COLUMN: 0,
      SHIELD: 0,
      SCORE_BOOST: 0,
      BLOCK_SWAP: 0,
    },
    mission: null,
    statusBanner: null,
    lastCallout: null,
    dangerMode: false,
    canUndo: false,
    hasSavedRun: !!loadSavedRun(),
    starsThisRun: 0,
    sprintBestSec: null,
    resultReason: '',
    victory: false,
    discoveryToast: null,
    lastPowerUpToast: null,
    hintStage: 0,
    hintReason: null,
    nextLevelName: null,
  });

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const modalRef = useRef<ModalKind>(modal);
  modalRef.current = modal;

  const highScores = useMemo(() => {
    void scoresVersion;
    return loadHighScores();
  }, [scoresVersion]);

  const stats = useMemo(() => {
    void scoresVersion;
    return loadStats();
  }, [scoresVersion]);

  const persistSettings = useCallback((next: BlockDropSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  useEffect(() => {
    const updateTouch = () => setIsTouchLikely(isTouchDeviceLikely());
    window.addEventListener('resize', updateTouch);
    return () => window.removeEventListener('resize', updateTouch);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new BlockDropEngine(
      canvas,
      (nextHud) => setHud(nextHud),
      (info) => {
        setAdvProgress(loadAdventureProgress());
        setScoresVersion((v) => v + 1);
        setSyncNotice('Score opslaan in Classicers...');
        void recordMatchResult({
          user,
          gameType: 'blockdrop',
          mode: 'solo',
          difficulty: `${info.mode.toLowerCase()}-${info.difficulty.toLowerCase()}`,
          opponentName:
            info.mode === 'ADVENTURE' ? `Level ${info.level}` : MODE_CONFIGS[info.mode].label,
          result: info.victory || info.score >= 1500 ? 'win' : 'loss',
          scoreLabel: `${info.score.toLocaleString()} pts · ${info.lines} lijnen`,
          blockDropScore: info.score,
        })
          .then(() => setSyncNotice('Hoogste score gesynchroniseerd'))
          .catch(() => setSyncNotice('Lokaal opgeslagen (offline)'));
      },
    );
    engineRef.current = engine;

    const onResize = () => engine.handleResize();
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape') {
        if (modalRef.current !== null) {
          setModal(null);
          return;
        }
        if (hudRef.current.phase === 'PLAYING' || hudRef.current.phase === 'PAUSED') {
          engine.togglePause();
        }
        return;
      }
      if (modalRef.current !== null) return;
      if (e.code === 'KeyP') {
        engine.togglePause();
        return;
      }
      if (
        e.repeat &&
        ['Space', 'ArrowUp', 'KeyX', 'KeyZ', 'KeyC', 'KeyH', 'KeyU'].includes(e.code)
      ) {
        return;
      }
      engine.setKeyState(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.setKeyState(e.code, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.persistCurrentRun();
      engine.dispose();
      engineRef.current = null;
    };
  }, [user]);

  const startQuickPlay = useCallback(
    (mode: BlockDropMode, overrideLevelId?: number, overrideDifficulty?: BlockDropDifficulty) => {
      setSyncNotice(null);
      setAutoNextCountdown(null);
      setBonusOpen(false);
      const freshProgress = loadAdventureProgress();
      setAdvProgress(freshProgress);
      const cfg = buildQuickPlayConfig(freshProgress, settings, mode, overrideLevelId);
      const diff = overrideDifficulty ?? cfg.difficulty;
      setSelectedMode(mode);
      setSelectedLevelId(cfg.levelId);
      setSelectedWorld(ADVENTURE_LEVELS[cfg.levelId - 1]?.world ?? 1);
      setScoresTab(mode === 'CLASSIC' ? 'CLASSIC' : 'ADVENTURE');

      const nextSettings: BlockDropSettings = {
        ...settings,
        lastMode: mode,
        lastDifficulty: diff,
      };
      persistSettings(nextSettings);
      engineRef.current?.startNewGame({
        mode,
        difficulty: diff,
        adventureLevelId: cfg.levelId,
      });
      setModal(null);
    },
    [persistSettings, settings],
  );

  // Optional auto-advance countdown after clearing an Adventure level
  useEffect(() => {
    if (
      hud.phase !== 'LEVEL_CLEAR' ||
      !settings.autoNextLevel ||
      hud.adventureLevelId >= 30 ||
      modal !== null
    ) {
      setAutoNextCountdown(null);
      return;
    }

    setAutoNextCountdown(3);
    const interval = window.setInterval(() => {
      setAutoNextCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [hud.phase, hud.adventureLevelId, settings.autoNextLevel, modal]);

  useEffect(() => {
    if (autoNextCountdown === 0 && hud.phase === 'LEVEL_CLEAR' && hud.adventureLevelId < 30) {
      startQuickPlay('ADVENTURE', hud.adventureLevelId + 1);
    }
  }, [autoNextCountdown, hud.phase, hud.adventureLevelId, startQuickPlay]);

  const worldLevels = useMemo(
    () => ADVENTURE_LEVELS.filter((l) => l.world === selectedWorld),
    [selectedWorld],
  );

  const totalStars = useMemo(
    () => Object.values(advProgress.starsByLevel).reduce((sum, s) => sum + s, 0),
    [advProgress],
  );

  const isReturningPlayer =
    Object.keys(advProgress.starsByLevel).length > 0 || advProgress.unlockedLevel > 1;
  const playTargetLevel = Math.max(1, Math.min(30, advProgress.unlockedLevel));
  const playTargetLevelInfo = ADVENTURE_LEVELS[playTargetLevel - 1] ?? ADVENTURE_LEVELS[0];

  const showTouchControls =
    settings.controlScheme === 'touch' ||
    (settings.controlScheme === 'auto' && isTouchLikely && hud.phase === 'PLAYING');

  const hasActiveEffects =
    hud.powerUps.BLOCK_SWAP > 0 ||
    hud.freezeSecLeft > 0 ||
    hud.slowMoSecLeft > 0 ||
    hud.scoreBoostSecLeft > 0 ||
    hud.shieldActive;

  const bonusDoneCount = hud.mission ? hud.mission.bonuses.filter((b) => b.done).length : 0;
  const primaryProgressPct = hud.mission
    ? Math.min(100, Math.round((hud.mission.primaryCurrent / Math.max(1, hud.mission.primaryTarget)) * 100))
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              engineRef.current?.persistCurrentRun();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.quickGame.back}
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#17201C] leading-tight">
              Block Drop Extreme
            </h1>
            <p className="text-xs text-[#4D5A54]">
              {t.quickGame.adventure} · {t.quickGame.classic}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => persistSettings({ ...settings, muted: !settings.muted })}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={settings.muted ? t.lobbyBar.unmute : t.lobbyBar.mute}
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setModal('adventure')}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={`${t.quickGame.levels} 1–30`}
          >
            <Star className="w-3.5 h-3.5 text-amber-500" />
            {totalStars}/90
          </button>
          <button
            type="button"
            onClick={() => {
              setScoresTab(hud.mode === 'CLASSIC' ? 'CLASSIC' : 'ADVENTURE');
              setModal('scores');
            }}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={t.quickGame.scores}
          >
            <Award className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setModal('stats')}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={t.quickGame.stats}
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={t.quickGame.settings}
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setModal('help')}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
            title={t.quickGame.help}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Cabinet Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left / Center Cabinet Canvas */}
        <div className="lg:col-span-8">
          <div className="walnut-frame rounded-2xl p-3 sm:p-4 shadow-xl">
            {/* Compact HUD Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 text-white">
              <div className="bg-[#0B1220] border border-white/10 rounded-lg px-3 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t.quickGame.score}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#0B1220] border border-white/10 rounded-lg px-3 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t.quickGame.best}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums text-amber-300">
                  {hud.highScore.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#0B1220] border border-white/10 rounded-lg px-3 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {hud.mode === 'SPRINT'
                    ? `${t.quickGame.lines} / ${SPRINT_TARGET_LINES}`
                    : `${t.quickGame.lines} · Level`}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {hud.mode === 'SPRINT'
                    ? `${hud.lines}/${SPRINT_TARGET_LINES}`
                    : `${hud.lines} · L${hud.mode === 'ADVENTURE' ? hud.adventureLevelId : hud.level}`}
                </div>
              </div>
              <div
                className={`bg-[#0B1220] border rounded-lg px-3 py-1.5 ${
                  hud.dangerMode ||
                  (hud.mode === 'ADVENTURE' &&
                    hud.timeRemainingSec <= 20 &&
                    !!ADVENTURE_LEVELS[hud.adventureLevelId - 1]?.timeLimitSec)
                    ? 'border-rose-400'
                    : 'border-white/10'
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {hud.mode === 'TIME_ATTACK' ||
                  (hud.mode === 'ADVENTURE' &&
                    !!ADVENTURE_LEVELS[hud.adventureLevelId - 1]?.timeLimitSec)
                    ? t.quickGame.timeLeft
                    : 'PPS'}
                </div>
                <div
                  className={`font-mono text-lg font-bold tabular-nums ${
                    hud.dangerMode ? 'text-rose-400' : 'text-cyan-300'
                  }`}
                >
                  {hud.mode === 'TIME_ATTACK' ||
                  (hud.mode === 'ADVENTURE' &&
                    !!ADVENTURE_LEVELS[hud.adventureLevelId - 1]?.timeLimitSec)
                    ? formatClock(hud.timeRemainingSec)
                    : `${formatClock(hud.elapsedSec)} · ${hud.pps.toFixed(1)}`}
                </div>
              </div>
            </div>

            {/* Boss HP Bar */}
            {hud.isBoss && hud.bossMaxHp > 0 && hud.phase !== 'MENU' && (
              <div className="mb-3 bg-[#1A0D18] border border-sky-400/40 rounded-lg p-2">
                <div className="flex items-center justify-between text-xs text-sky-100 font-semibold mb-1">
                  <span>
                    BOSS: {hud.adventureLevelName} · Fase {hud.bossPhase}/3
                    {hud.freezePulseActive ? ' · FREEZE PULSE!' : ''}
                  </span>
                  <span className="font-mono">
                    {hud.bossHp} / {hud.bossMaxHp} HP
                  </span>
                </div>
                <div className="h-2.5 w-full bg-black/50 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      hud.bossPhase === 3
                        ? 'bg-gradient-to-r from-rose-500 to-sky-400'
                        : hud.bossPhase === 2
                          ? 'bg-gradient-to-r from-sky-400 to-indigo-400'
                          : 'bg-gradient-to-r from-cyan-400 to-sky-500'
                    }`}
                    style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Canvas Container */}
            <div className="relative w-full max-w-[560px] mx-auto rounded-xl overflow-hidden bg-[#0A101E]">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block select-none"
                style={{ aspectRatio: '560 / 640' }}
              />

              {/* Inline Contextual Toasts during gameplay */}
              {hud.phase === 'PLAYING' && (hud.discoveryToast || hud.lastPowerUpToast) && (
                <div className="pointer-events-none absolute top-3 inset-x-3 flex flex-col items-center gap-1.5 z-10">
                  {hud.discoveryToast && (
                    <div className="max-w-md px-3.5 py-2 rounded-lg bg-[#0F4C35]/95 border border-emerald-300/50 text-white text-xs font-medium shadow-lg text-center">
                      {hud.discoveryToast}
                    </div>
                  )}
                  {hud.lastPowerUpToast && (
                    <div className="px-3 py-1.5 rounded-lg bg-amber-500/95 border border-amber-200/70 text-slate-950 text-xs font-semibold shadow-lg text-center">
                      {hud.lastPowerUpToast}
                    </div>
                  )}
                </div>
              )}

              {/* Simplified Menu Overlay */}
              {hud.phase === 'MENU' && (
                <div className="absolute inset-0 bg-[#0A101E]/92 backdrop-blur-[2px] p-6 flex flex-col justify-center items-center text-center text-white">
                  <h2 className="font-display text-4xl font-semibold tracking-tight mb-2">
                    Block Drop Extreme
                  </h2>
                  <p className="text-xs text-slate-300 max-w-xs mb-6 leading-relaxed">
                    {isReturningPlayer
                      ? `${t.quickGame.continuePlay} — L${playTargetLevel}: ${playTargetLevelInfo.name}`
                      : `${t.quickGame.adventure} · L1–30`}
                  </p>

                  <div className="flex flex-col w-full max-w-[240px] gap-2.5">
                    <button
                      type="button"
                      onClick={() => startQuickPlay('ADVENTURE')}
                      className="w-full inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#0F4C35] hover:bg-[#146546] border border-emerald-400/30 text-white text-lg font-bold tracking-wide shadow-lg cursor-pointer transition-colors"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      {t.quickGame.play}
                    </button>

                    <button
                      type="button"
                      onClick={() => startQuickPlay('CLASSIC', 1, 'NORMAL')}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-medium cursor-pointer transition-colors"
                    >
                      {t.quickGame.classic}
                    </button>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-300">
                    {hud.hasSavedRun && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.resumeSavedRun()}
                        className="text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
                      >
                        {t.quickGame.continuePlay}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setModal('adventure')}
                      className="inline-flex items-center gap-1 hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-300" />
                      {t.quickGame.levels} (1–30)
                    </button>
                  </div>
                </div>
              )}

              {/* Pause Overlay Buttons */}
              {hud.phase === 'PAUSED' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pt-16 bg-black/25">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146546] text-white text-sm font-semibold cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {t.quickGame.resume}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      startQuickPlay(
                        hud.mode,
                        hud.mode === 'ADVENTURE' ? hud.adventureLevelId : 1,
                        hud.mode === 'CLASSIC' ? 'NORMAL' : undefined,
                      )
                    }
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-white/15 border border-white/25 text-white text-xs font-medium hover:bg-white/25 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.quickGame.restart}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu()}
                    className="px-5 py-2 rounded-lg bg-black/40 border border-white/20 text-slate-200 text-xs hover:bg-black/60 cursor-pointer"
                  >
                    {t.quickGame.mainMenu}
                  </button>
                </div>
              )}

              {/* Streamlined Post-Level / Game Over Overlay */}
              {(hud.phase === 'LEVEL_CLEAR' || hud.phase === 'GAMEOVER') && (
                <div className="absolute inset-0 bg-[#0A101E]/93 backdrop-blur-sm p-6 flex flex-col items-center justify-center text-center text-white">
                  <h2 className="font-display text-3xl font-semibold mb-1.5">
                    {hud.worldComplete
                      ? 'WORLD COMPLETE!'
                      : hud.phase === 'LEVEL_CLEAR'
                        ? `${t.quickGame.levelComplete} (${hud.adventureLevelId})`
                        : hud.victory
                          ? 'Victory!'
                          : t.quickGame.gameOver}
                  </h2>

                  {hud.phase === 'LEVEL_CLEAR' && (
                    <div className="flex items-center gap-2 my-2.5">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-8 h-8 ${
                            n <= hud.starsThisRun
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  <div className="font-mono text-2xl font-bold text-amber-300 mt-1">
                    {hud.score.toLocaleString()} pts
                  </div>
                  <p className="text-xs text-slate-300 mt-1 mb-4">
                    {hud.lines} {t.quickGame.lines}{hud.maxChain > 1 ? ` · Max ${hud.maxChain}×` : ''}
                  </p>

                  {hud.phase === 'LEVEL_CLEAR' && hud.adventureLevelId < 30 && hud.nextLevelName && (
                    <div className="text-xs text-emerald-300 mb-4 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-400/25">
                      {t.quickGame.nextLevel}: <span className="font-semibold">{hud.nextLevelName}</span>
                    </div>
                  )}

                  {hud.phase === 'GAMEOVER' && hud.resultReason && (
                    <p className="text-xs text-slate-300 mb-4">{hud.resultReason}</p>
                  )}

                  {syncNotice && <p className="text-[11px] text-emerald-300 mb-3">{syncNotice}</p>}

                  <div className="flex flex-col items-center gap-2.5 w-full max-w-[230px]">
                    {hud.phase === 'LEVEL_CLEAR' && hud.adventureLevelId < 30 ? (
                      <button
                        type="button"
                        onClick={() => startQuickPlay('ADVENTURE', hud.adventureLevelId + 1)}
                        className="w-full px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer"
                      >
                        {autoNextCountdown !== null && autoNextCountdown > 0
                          ? `${t.quickGame.nextLevel} (${autoNextCountdown}s)`
                          : t.quickGame.nextLevel}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          startQuickPlay(
                            hud.mode,
                            hud.mode === 'ADVENTURE' ? hud.adventureLevelId : 1,
                            hud.mode === 'CLASSIC' ? 'NORMAL' : undefined,
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F4C35] hover:bg-[#146546] text-white text-sm font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        {t.quickGame.retry}
                      </button>
                    )}

                    <div className="flex items-center gap-4 text-xs text-slate-300 pt-1">
                      {hud.phase === 'LEVEL_CLEAR' && hud.adventureLevelId < 30 && (
                        <button
                          type="button"
                          onClick={() => startQuickPlay('ADVENTURE', hud.adventureLevelId)}
                          className="hover:text-white underline underline-offset-4 cursor-pointer"
                        >
                          {t.quickGame.retry}
                        </button>
                      )}
                      {autoNextCountdown !== null && (
                        <button
                          type="button"
                          onClick={() => setAutoNextCountdown(null)}
                          className="hover:text-white underline underline-offset-4 cursor-pointer"
                        >
                          {t.quickGame.pause}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAutoNextCountdown(null);
                          engineRef.current?.returnToMenu();
                        }}
                        className="hover:text-white underline underline-offset-4 cursor-pointer"
                      >
                        {t.quickGame.mainMenu}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Slim Smart-Hint Bar */}
            {hud.phase === 'PLAYING' && hud.hintStage > 0 && (
              <div className="mt-2.5 max-w-[560px] mx-auto px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-100 text-xs flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {hud.hintStage >= 3 && hud.hintReason
                    ? hud.hintReason
                    : 'Tip: bekijk de gele projectie op het bord.'}
                </span>
              </div>
            )}

            {/* Action Bar under Canvas */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={hud.phase !== 'PLAYING' && hud.phase !== 'PAUSED'}
                  onClick={() => engineRef.current?.togglePause()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-white text-xs font-medium hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                >
                  {hud.phase === 'PAUSED' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                  {hud.phase === 'PAUSED' ? t.quickGame.resume : t.quickGame.pause}
                </button>
                <button
                  type="button"
                  disabled={hud.phase !== 'PLAYING'}
                  onClick={() => engineRef.current?.requestManualHint()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-medium hover:bg-amber-500/30 disabled:opacity-40 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  Hint (H)
                </button>
                {hud.canUndo && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.performUndo()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-medium hover:bg-sky-500/30 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo (U)
                  </button>
                )}
              </div>
              <div className="text-[11px] text-slate-300 font-mono">
                ←→ Move · ↑/X/Z Rot · Space Drop · C Hold
              </div>
            </div>

            {/* Touch Controls (auto-detected or user preference) */}
            {showTouchControls && (
              <div className="mt-3 grid grid-cols-6 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.moveHorizontal(-1)}
                  className="py-3 rounded-lg bg-white/15 text-white text-sm font-bold active:bg-white/30"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.moveHorizontal(1)}
                  className="py-3 rounded-lg bg-white/15 text-white text-sm font-bold active:bg-white/30"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.rotate(1)}
                  className="py-3 rounded-lg bg-white/15 text-white text-sm font-bold active:bg-white/30"
                >
                  ↻
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.softDropStep()}
                  className="py-3 rounded-lg bg-white/15 text-white text-sm font-bold active:bg-white/30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.hardDrop()}
                  className="py-3 rounded-lg bg-amber-500/80 text-slate-950 text-xs font-bold active:bg-amber-400"
                >
                  DROP
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.holdPiece()}
                  className="py-3 rounded-lg bg-white/15 text-white text-xs font-bold active:bg-white/30"
                >
                  HOLD
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Calm Right Side Column */}
        <div className="lg:col-span-4 space-y-4">
          {/* Adventure Primary Mission + Collapsible Bonus Objectives */}
          {hud.mode === 'ADVENTURE' && hud.mission && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#17201C] truncate">
                  L{hud.adventureLevelId}: {hud.adventureLevelName}
                </h3>
                <span className="text-[11px] font-mono text-[#0F4C35] font-semibold shrink-0">
                  Wereld {hud.worldId}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#17201C]">
                  <span>★ {hud.mission.primaryLabel}</span>
                  <span className="font-mono text-[#0F4C35]">
                    {Math.min(hud.mission.primaryCurrent, hud.mission.primaryTarget)}/
                    {hud.mission.primaryTarget}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#EAE5D9] overflow-hidden">
                  <div
                    className="h-full bg-[#0F4C35] transition-all duration-200"
                    style={{ width: `${primaryProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="border-t border-[#EFECE3] pt-2">
                <button
                  type="button"
                  onClick={() => setBonusOpen((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-[#4D5A54] hover:text-[#17201C] cursor-pointer py-1"
                >
                  <span>Bonusdoelen ({bonusDoneCount}/{hud.mission.bonuses.length})</span>
                  {bonusOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {bonusOpen && (
                  <div className="mt-1.5 space-y-1.5">
                    {hud.mission.bonuses.map((b, i) => (
                      <div
                        key={i}
                        className={`text-xs flex items-center justify-between px-2.5 py-1.5 rounded-lg ${
                          b.done
                            ? 'text-[#0F4C35] font-semibold bg-emerald-50'
                            : 'text-[#5C6963] bg-[#F7F5EF]'
                        }`}
                      >
                        <span>
                          {b.done ? '★' : '☆'} {b.label}
                        </span>
                        <span className="font-mono">
                          {Math.min(b.current, b.target)}/{b.target}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {hud.snowstormActive && (
                <p className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                  Sneeuwstorm actief: elke 20s bevriezen 2 normale blokken.
                </p>
              )}
            </div>
          )}

          {/* Active Effects & Manual Block Swap (only shown when active/available) */}
          {hasActiveEffects && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-4 space-y-2.5">
              {(hud.freezeSecLeft > 0 ||
                hud.slowMoSecLeft > 0 ||
                hud.scoreBoostSecLeft > 0 ||
                hud.shieldActive) && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {hud.freezeSecLeft > 0 && (
                    <span className="px-2 py-1 rounded bg-sky-100 text-sky-800">
                      Freeze {Math.ceil(hud.freezeSecLeft)}s
                    </span>
                  )}
                  {hud.slowMoSecLeft > 0 && (
                    <span className="px-2 py-1 rounded bg-indigo-100 text-indigo-800">
                      Slow {Math.ceil(hud.slowMoSecLeft)}s
                    </span>
                  )}
                  {hud.scoreBoostSecLeft > 0 && (
                    <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">
                      2× {Math.ceil(hud.scoreBoostSecLeft)}s
                    </span>
                  )}
                  {hud.shieldActive && (
                    <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Shield actief
                    </span>
                  )}
                </div>
              )}

              {hud.powerUps.BLOCK_SWAP > 0 && (
                <button
                  type="button"
                  disabled={hud.phase !== 'PLAYING'}
                  onClick={() => engineRef.current?.usePowerUp('BLOCK_SWAP')}
                  className="w-full inline-flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#F9F7F2] border border-[#0F4C35]/40 hover:bg-[#EEF4F0] text-[#17201C] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowLeftRight className="w-4 h-4 text-[#0F4C35]" />
                    Wissel blok
                  </span>
                  <span className="font-mono text-[#0F4C35]">×{hud.powerUps.BLOCK_SWAP}</span>
                </button>
              )}
            </div>
          )}

          {/* Compact Quick Switch Card */}
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#17201C]">
                  {hud.mode === 'CLASSIC' ? t.quickGame.classic : t.quickGame.adventure}
                </span>
                {settings.zenMode && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-[#0F4C35] border border-emerald-200">
                    Zen
                  </span>
                )}
              </div>
              <span className="text-[11px] text-[#5C6963]">
                {hud.mode === 'CLASSIC' ? t.quickGame.classic : t.quickGame.auto}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  startQuickPlay(
                    hud.mode === 'CLASSIC' ? 'ADVENTURE' : 'CLASSIC',
                    hud.mode === 'CLASSIC' ? undefined : 1,
                    hud.mode === 'CLASSIC' ? undefined : 'NORMAL',
                  )
                }
                className="px-2.5 py-2 rounded-lg bg-[#F9F7F2] border border-[#DED9CD] hover:border-[#0F4C35] text-[#17201C] font-medium cursor-pointer"
              >
                {hud.mode === 'CLASSIC' ? t.quickGame.adventure : t.quickGame.classic}
              </button>
              <button
                type="button"
                onClick={() => setModal('adventure')}
                className="px-2.5 py-2 rounded-lg bg-[#F9F7F2] border border-[#DED9CD] hover:border-[#0F4C35] text-[#17201C] font-medium cursor-pointer"
              >
                {t.quickGame.levels} (1–30)
              </button>
              <button
                type="button"
                onClick={() =>
                  startQuickPlay(
                    hud.mode,
                    hud.mode === 'ADVENTURE' ? hud.adventureLevelId : 1,
                    hud.mode === 'CLASSIC' ? 'NORMAL' : undefined,
                  )
                }
                className="px-2.5 py-2 rounded-lg bg-[#F9F7F2] border border-[#DED9CD] hover:border-[#0F4C35] text-[#17201C] font-medium cursor-pointer"
              >
                {t.quickGame.retry}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoNextCountdown(null);
                  engineRef.current?.returnToMenu();
                }}
                className="px-2.5 py-2 rounded-lg bg-[#F9F7F2] border border-[#DED9CD] hover:border-[#0F4C35] text-[#17201C] font-medium cursor-pointer"
              >
                {t.quickGame.mainMenu}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Adventure 30-Level Selector Modal */}
      {modal === 'adventure' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  Adventure Levels · 1–30
                </h2>
                <p className="text-xs text-[#4D5A54]">
                  Totaal {totalStars}/90 sterren · Vrijgespeeld t/m level {advProgress.unlockedLevel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-3 py-1.5 rounded-lg border border-[#D4CEC1] bg-white text-xs cursor-pointer"
              >
                Sluit
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-4">
              {([1, 2, 3, 4, 5, 6] as WorldId[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setSelectedWorld(w)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                    selectedWorld === w
                      ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                      : 'bg-white text-[#17201C] border-[#D4CEC1]'
                  }`}
                >
                  W{w}
                </button>
              ))}
            </div>

            <p className="text-xs font-semibold text-[#0F4C35] mb-3">
              {WORLD_THEMES[selectedWorld].name} — {WORLD_THEMES[selectedWorld].subtitle}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {worldLevels.map((lvl) => {
                const unlocked = lvl.id <= advProgress.unlockedLevel;
                const stars = advProgress.starsByLevel[lvl.id] ?? 0;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => startQuickPlay('ADVENTURE', lvl.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      unlocked
                        ? 'bg-white border-[#D4CEC1] hover:border-[#0F4C35] cursor-pointer'
                        : 'bg-[#EDEAE2] border-[#DED9CD] opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-xs font-bold text-[#0F4C35]">
                        L{lvl.id} {lvl.isBoss ? '· BOSS' : ''}
                      </span>
                      {unlocked ? (
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= stars ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#64706A]" />
                      )}
                    </div>
                    <div className="font-semibold text-sm text-[#17201C]">{lvl.name}</div>
                    <div className="text-[11px] text-[#5C6963] mt-0.5">{lvl.primaryMission.label}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {modal === 'settings' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-2xl font-semibold text-[#17201C]">
              {t.quickGame.settings}
            </h2>

            <div className="space-y-3">
              <label className="block text-xs font-medium text-[#3F4B45]">
                Hoofdvolume ({Math.round(settings.masterVolume * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) =>
                    persistSettings({ ...settings, masterVolume: Number(e.target.value) })
                  }
                  className="w-full mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[#3F4B45]">
                SFX volume ({Math.round(settings.sfxVolume * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    persistSettings({ ...settings, sfxVolume: Number(e.target.value) })
                  }
                  className="w-full mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-[#3F4B45]">
                Muziek volume ({Math.round(settings.musicVolume * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    persistSettings({ ...settings, musicVolume: Number(e.target.value) })
                  }
                  className="w-full mt-1"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-[#E6E0D3] space-y-3">
              <div>
                <div className="text-xs font-medium text-[#3F4B45] mb-1.5">
                  {t.quickGame.controls}
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  {(
                    [
                      ['auto', t.quickGame.auto],
                      ['desktop', t.quickGame.keyboard],
                      ['touch', t.quickGame.touch],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => persistSettings({ ...settings, controlScheme: val })}
                      className={`py-2 rounded-lg border font-medium cursor-pointer ${
                        settings.controlScheme === val
                          ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                          : 'bg-white text-[#17201C] border-[#D4CEC1]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#3F4B45] mb-1.5">
                  {t.quickGame.animationSpeed}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {(
                    [
                      ['normal', t.quickGame.normal],
                      ['fast', t.quickGame.fast],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => persistSettings({ ...settings, animationSpeed: val })}
                      className={`py-2 rounded-lg border font-medium cursor-pointer ${
                        settings.animationSpeed === val
                          ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                          : 'bg-white text-[#17201C] border-[#D4CEC1]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E6E0D3] space-y-2 text-sm text-[#17201C]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showGhost}
                  onChange={(e) => persistSettings({ ...settings, showGhost: e.target.checked })}
                />
                {t.quickGame.ghostPiece}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoHintEnabled}
                  onChange={(e) =>
                    persistSettings({ ...settings, autoHintEnabled: e.target.checked })
                  }
                />
                {t.quickGame.autoHints}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoNextLevel}
                  onChange={(e) =>
                    persistSettings({ ...settings, autoNextLevel: e.target.checked })
                  }
                />
                {t.quickGame.autoNextLevel}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.zenMode}
                  onChange={(e) => persistSettings({ ...settings, zenMode: e.target.checked })}
                />
                {t.quickGame.zenMode}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) =>
                    persistSettings({ ...settings, reducedMotion: e.target.checked })
                  }
                />
                {t.quickGame.reducedMotion}
              </label>
            </div>

            <button
              type="button"
              onClick={() => setModal(null)}
              className="w-full py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
            >
              {t.quickGame.done}
            </button>
          </div>
        </div>
      )}

      {/* High Scores Modal */}
      {modal === 'scores' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-lg bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-2xl max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                {t.quickGame.scores}
              </h2>
              <div className="flex gap-1.5 text-xs">
                {(['ADVENTURE', 'CLASSIC'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setScoresTab(tab)}
                    className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                      scoresTab === tab
                        ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                        : 'bg-white text-[#17201C] border-[#D4CEC1]'
                    }`}
                  >
                    {tab === 'ADVENTURE' ? t.quickGame.adventure : t.quickGame.classic}
                  </button>
                ))}
              </div>
            </div>
            {(highScores[scoresTab] ?? []).length === 0 ? (
              <p className="text-sm text-[#5C6963] py-6 text-center">
                — ({scoresTab === 'ADVENTURE' ? t.quickGame.adventure : t.quickGame.classic})
              </p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#DED9CD] text-[#4D5A54]">
                    <th className="py-2">#</th>
                    <th className="py-2">{t.quickGame.score}</th>
                    <th className="py-2">{t.quickGame.lines}</th>
                    <th className="py-2">Lvl</th>
                    <th className="py-2">Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE7DA]">
                  {(highScores[scoresTab] ?? []).map((e, i) => (
                    <tr key={`${e.date}-${i}`}>
                      <td className="py-2 font-mono">{i + 1}</td>
                      <td className="py-2 font-mono font-semibold">{e.score.toLocaleString()}</td>
                      <td className="py-2 font-mono">{e.lines}</td>
                      <td className="py-2 font-mono">{e.level}</td>
                      <td className="py-2">{e.difficulty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-4 w-full py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-medium cursor-pointer"
            >
              {t.quickGame.close}
            </button>
          </div>
        </div>
      )}

      {/* Stats Modal */}
      {modal === 'stats' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-2xl font-semibold text-[#17201C] mb-4">
              {t.quickGame.stats}
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">{t.leaderboard.played}</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.totalGames}</div>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">{t.quickGame.lines}</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.totalLines}</div>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">Explosions</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.totalExplosions}</div>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">{t.quickGame.best} Chain</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.bestChain}×</div>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">Quad Clears</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.totalTetris}</div>
              </div>
              <div className="bg-white border border-[#DED9CD] rounded-lg p-3">
                <div className="text-[#64706A]">T-Spins</div>
                <div className="font-mono text-lg font-bold text-[#17201C]">{stats.totalTSpins}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-4 w-full py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-medium cursor-pointer"
            >
              {t.quickGame.close}
            </button>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {modal === 'help' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-2xl font-semibold text-[#17201C]">
              {t.quickGame.help}
            </h2>
            <ul className="text-xs text-[#3F4B45] space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>← / → (A/D):</strong> Move · <strong>↑ / X / Z:</strong> Rotate.
              </li>
              <li>
                <strong>↓ (S):</strong> Soft Drop · <strong>Space:</strong> Hard Drop · <strong>C:</strong> Hold.
              </li>
              <li>
                <strong>{t.quickGame.autoHints}:</strong> Press <strong>H</strong> for a hint anytime.
              </li>
              <li>
                <strong>{t.quickGame.zenMode}:</strong> Available in {t.quickGame.settings}.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="w-full py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-medium cursor-pointer"
            >
              {t.quickGame.understood}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
