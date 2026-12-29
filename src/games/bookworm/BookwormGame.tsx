import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Flame,
  HelpCircle,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Snowflake,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useI18n } from '../../i18n/LanguageContext';
import { BookwormAudio } from './audio';
import {
  findBonusWordCandidate,
  findWordsOnBoard,
  isWordStillOnBoard,
  loadLanguageDictionary,
  pickProgressiveHint,
  type BookwormDictionary,
} from './dictionary';
import {
  advanceBurningTiles,
  applyGravityAndRefill,
  buildDailyChallengeConfig,
  calculateWordScore,
  computeLevelFromScore,
  determineBonusTileType,
  extinguishOneBurningTile,
  generatePlayableBoard,
  getComboMultiplier,
  getExtraSecondsForWord,
  getProgressiveParams,
  getRareLetters,
  getScarcityDotCount,
  isAdjacent,
  isModeWithBurning,
  isTimedMode,
  maybeAwardPowerUp,
  scrambleBoardLetters,
  validateWordSelection,
} from './logic';
import { getTodayDateKey, hashStringToSeed, SeededRng } from './rng';
import {
  clearBookwormSavedRun,
  computeNewAchievements,
  loadBookwormHighScores,
  loadBookwormSavedRun,
  loadBookwormSettings,
  loadBookwormStats,
  loadDailyLeaderboard,
  saveBookwormHighScore,
  saveBookwormRun,
  saveBookwormSettings,
  saveBookwormStats,
  saveDailyLeaderboardEntry,
} from './storage';
import {
  ACHIEVEMENTS,
  AUTO_HINT_META,
  BONUS_WORD_TIME_SECONDS,
  BURNING_EXTINGUISH_POINTS,
  BURNING_EXTINGUISH_TIME_SECONDS,
  BURNING_KIND_META,
  COMBO_WINDOW_SECONDS,
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  GRID_COLS,
  GRID_ROWS,
  LANGUAGE_CONFIGS,
  LANGUAGE_ORDER,
  MODE_META,
  MODE_ORDER,
  POWERUP_META,
  POWERUP_ORDER,
  SURVIVAL_START_SECONDS,
  TILE_TYPE_META,
  TIME_ATTACK_MAX_SECONDS,
  TIME_ATTACK_START_SECONDS,
  type AutoHintMode,
  type BookwormDifficulty,
  type BookwormGameState,
  type BookwormHighScore,
  type BookwormLanguage,
  type BookwormLocalStats,
  type BookwormMode,
  type BookwormSavedRun,
  type BookwormSettings,
  type BookwormSummary,
  type DailyLeaderboardEntry,
  type DailyObjective,
  type HintLevel,
  type HintResult,
  type PowerUpType,
  type TileData,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface BookwormGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'settings' | 'highscores' | 'stats' | 'howtoplay';
type Coord = { row: number; col: number };

const RARE_LETTERS = getRareLetters();

function emptyPowerUps(): Record<PowerUpType, number> {
  return {
    FREEZE_TIME: 0,
    WORD_FINDER: 0,
    FIRE_EXTINGUISHER: 0,
    DOUBLE_SCORE: 0,
    SHUFFLE: 0,
  };
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

const DUST_PARTICLE_OFFSETS: ReadonlyArray<{ dx: number; dy: number; size: number }> = [
  { dx: -26, dy: -22, size: 7 },
  { dx: 0, dy: -30, size: 6 },
  { dx: 26, dy: -20, size: 7 },
  { dx: 30, dy: 4, size: 6 },
  { dx: 22, dy: 24, size: 8 },
  { dx: -2, dy: 28, size: 6 },
  { dx: -24, dy: 22, size: 7 },
  { dx: -30, dy: 2, size: 6 },
];

function LexMascot({ chomping, worried }: { chomping?: boolean; worried?: boolean }) {
  return (
    <svg
      viewBox="0 0 88 72"
      className={`w-16 h-13 shrink-0 select-none ${
        chomping ? 'bw-lex-chomping' : 'bw-lex-idle'
      }`}
      aria-hidden="true"
    >
      {/* Book cover peeking under Lex */}
      <path
        d="M8 54 C24 48, 38 50, 44 54 C50 50, 64 48, 80 54 L80 65 C64 60, 50 61, 44 65 C38 61, 24 60, 8 65 Z"
        fill="#7C2D12"
        stroke="#431407"
        strokeWidth="2"
      />
      <path
        d="M11 52 C25 46, 38 48, 44 52 C50 48, 63 46, 77 52 L77 60 C63 55, 50 56, 44 60 C38 56, 25 55, 11 60 Z"
        fill="#FEF3C7"
        stroke="#D97706"
        strokeWidth="1"
      />
      {/* Bookworm segmented body */}
      <ellipse cx="27" cy="48" rx="11" ry="9" fill="#16A34A" stroke="#14532D" strokeWidth="2" />
      <ellipse cx="36" cy="43" rx="11" ry="10" fill="#22C55E" stroke="#14532D" strokeWidth="2" />
      {/* Tail highlight */}
      <circle cx="24" cy="45" r="2.2" fill="#86EFAC" opacity="0.7" />
      {/* Head */}
      <circle cx="52" cy="30" r="17" fill="#4ADE80" stroke="#14532D" strokeWidth="2.2" />
      <ellipse cx="47" cy="20" rx="5" ry="2.6" fill="#BBF7D0" opacity="0.65" />
      {/* Tiny bowtie / collar */}
      <polygon points="44,44 52,47 44,50" fill="#B91C1C" />
      <polygon points="60,44 52,47 60,50" fill="#B91C1C" />
      <circle cx="52" cy="47" r="2.2" fill="#FDE047" />
      {/* Glasses */}
      <circle cx="46" cy="28" r="6" fill="#FFFFFF" stroke="#CA8A04" strokeWidth="2" />
      <circle cx="59" cy="28" r="6" fill="#FFFFFF" stroke="#CA8A04" strokeWidth="2" />
      <line x1="52" y1="28" x2="53" y2="28" stroke="#CA8A04" strokeWidth="2" />
      <circle cx="47.2" cy="28" r="2.4" fill="#17201C" />
      <circle cx="60.2" cy="28" r="2.4" fill="#17201C" />
      <circle cx="48" cy="27" r="0.9" fill="#FFFFFF" />
      <circle cx="61" cy="27" r="0.9" fill="#FFFFFF" />
      {/* Mouth */}
      {chomping ? (
        <ellipse cx="52" cy="38" rx="5.5" ry="4.5" fill="#7F1D1D" stroke="#14532D" strokeWidth="1.4" />
      ) : worried ? (
        <path
          d="M47 39 Q52 35 57 39"
          fill="none"
          stroke="#14532D"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M46 37 Q52 43 58 37"
          fill="none"
          stroke="#14532D"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {/* Little antennae */}
      <path d="M44 15 Q40 8 36 8" fill="none" stroke="#14532D" strokeWidth="2" strokeLinecap="round" />
      <circle cx="35.5" cy="8" r="2.2" fill="#FACC15" stroke="#854D0E" strokeWidth="1" />
      <path d="M58 14 Q62 7 66 7" fill="none" stroke="#14532D" strokeWidth="2" strokeLinecap="round" />
      <circle cx="66.5" cy="7" r="2.2" fill="#FACC15" stroke="#854D0E" strokeWidth="1" />
    </svg>
  );
}

export function BookwormGame({ user, onBack }: BookwormGameProps) {
  const { t } = useI18n();
  const audioRef = useRef<BookwormAudio | null>(null);
  const rngRef = useRef<SeededRng>(new SeededRng(Date.now()));
  const dictRef = useRef<BookwormDictionary | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const dragActiveRef = useRef(false);

  const [settings, setSettings] = useState<BookwormSettings>(() => loadBookwormSettings());
  const [highScores, setHighScores] = useState<Record<BookwormMode, BookwormHighScore[]>>(() =>
    loadBookwormHighScores(),
  );
  const [scoreFilterMode, setScoreFilterMode] = useState<BookwormMode>('TIME_ATTACK');
  const [localStats, setLocalStats] = useState<BookwormLocalStats>(() => loadBookwormStats());
  const [dailyEntries, setDailyEntries] = useState<DailyLeaderboardEntry[]>(() =>
    loadDailyLeaderboard(),
  );
  const [savedRun, setSavedRun] = useState<BookwormSavedRun | null>(() => loadBookwormSavedRun());
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);

  const [dictStatus, setDictStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [dictWordCount, setDictWordCount] = useState(0);
  const [dictError, setDictError] = useState<string | null>(null);

  const [gameState, setGameState] = useState<BookwormGameState>('MAIN_MENU');
  const [mode, setMode] = useState<BookwormMode>('TIME_ATTACK');
  const [difficulty, setDifficulty] = useState<BookwormDifficulty>('NORMAL');
  const [pendingMode, setPendingMode] = useState<BookwormMode>('TIME_ATTACK');

  const [board, setBoard] = useState<TileData[][]>([]);
  const [selectedPath, setSelectedPath] = useState<Coord[]>([]);
  const [cursor, setCursor] = useState<Coord>({ row: 3, col: 3 });
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [dropWave, setDropWave] = useState(0);
  const [scrambleWave, setScrambleWave] = useState(0);
  const [shakingInvalid, setShakingInvalid] = useState(false);

  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [wordsFormed, setWordsFormed] = useState(0);
  const [longestWord, setLongestWord] = useState('');
  const [highestWordScore, setHighestWordScore] = useState(0);
  const [burningTilesRemoved, setBurningTilesRemoved] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [scramblesUsed, setScramblesUsed] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Time Attack / Survival clock + orange burn tick
  const [remainingSeconds, setRemainingSeconds] = useState(TIME_ATTACK_START_SECONDS);
  const [orangeTick, setOrangeTick] = useState(10);
  const [freezeTimer, setFreezeTimer] = useState(0);
  const [doubleScoreTimer, setDoubleScoreTimer] = useState(0);

  // Combo system
  const [comboCount, setComboCount] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [comboTimer, setComboTimer] = useState(0);

  // Bonus word & power-ups
  const [bonusWord, setBonusWord] = useState('');
  const [bonusWordsFound, setBonusWordsFound] = useState(0);
  const [powerUps, setPowerUps] = useState<Record<PowerUpType, number>>(emptyPowerUps);

  // Auto-hint idle tracking + dynamic difficulty (Relaxed only)
  const [idleSeconds, setIdleSeconds] = useState(0);
  const [recentInvalidCount, setRecentInvalidCount] = useState(0);
  const [activeHint, setActiveHint] = useState<HintResult | null>(null);
  const [hintStep, setHintStep] = useState<HintLevel>(1);
  const [hintTargetWord, setHintTargetWord] = useState<string | undefined>(undefined);
  const [deadlockDetected, setDeadlockDetected] = useState(false);

  // Daily state
  const [dailyDate, setDailyDate] = useState('');
  const [dailyObjectives, setDailyObjectives] = useState<DailyObjective[]>([]);
  const [longWordsCount, setLongWordsCount] = useState(0);
  const [rareLetterUsed, setRareLetterUsed] = useState(false);

  // Feedback UI
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [timePopup, setTimePopup] = useState<string | null>(null);
  const timePopupTimerRef = useRef<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ newLevel: number } | null>(null);
  const [summary, setSummary] = useState<BookwormSummary | null>(null);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const modalRef = useRef(modal);
  modalRef.current = modal;
  const boardStateRef = useRef(board);
  boardStateRef.current = board;
  const selectedRef = useRef(selectedPath);
  selectedRef.current = selectedPath;
  const activeHintRef = useRef(activeHint);
  activeHintRef.current = activeHint;
  const hintTargetRef = useRef(hintTargetWord);
  hintTargetRef.current = hintTargetWord;
  const lowTimeBeepedRef = useRef(false);

  const showToast = useCallback((msg: string, ms = 2200) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const flashTimeReward = useCallback((msg: string) => {
    setTimePopup(msg);
    if (timePopupTimerRef.current !== null) window.clearTimeout(timePopupTimerRef.current);
    timePopupTimerRef.current = window.setTimeout(() => setTimePopup(null), 1500);
  }, []);

  useEffect(() => {
    const audio = new BookwormAudio();
    audio.applySettings(settings);
    audioRef.current = audio;
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (timePopupTimerRef.current !== null) window.clearTimeout(timePopupTimerRef.current);
      audio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        setCloudLeaders(
          [...rows]
            .filter((r) => (r.bookwormBest ?? 0) > 0)
            .sort((a, b) => (b.bookwormBest ?? 0) - (a.bookwormBest ?? 0))
            .slice(0, 10),
        );
      })
      .catch(() => {});
  }, []);

  const ensureDictionary = useCallback(async (lang: BookwormLanguage) => {
    setDictStatus('loading');
    setDictError(null);
    try {
      const dict = await loadLanguageDictionary(lang);
      dictRef.current = dict;
      setDictWordCount(dict.size);
      setDictStatus('ready');
      return dict;
    } catch (err) {
      setDictStatus('error');
      setDictError(err instanceof Error ? err.message : 'Unable to load dictionary.');
      return null;
    }
  }, []);

  useEffect(() => {
    void ensureDictionary(settings.language);
  }, [settings.language, ensureDictionary]);

  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const hintLimit = mode === 'RELAXED' ? Infinity : diffCfg.hintLimit;
  const hintsRemaining = Number.isFinite(hintLimit) ? Math.max(0, hintLimit - hintsUsed) : Infinity;

  const selectedTiles = useMemo(
    () => selectedPath.map((p) => board[p.row]?.[p.col]).filter((t): t is TileData => Boolean(t)),
    [selectedPath, board],
  );
  const currentWord = useMemo(() => selectedTiles.map((t) => t.letter).join(''), [selectedTiles]);
  const currentValidation = useMemo(() => {
    if (!dictRef.current || selectedPath.length === 0) {
      return { valid: false, word: currentWord, reason: '' };
    }
    return validateWordSelection(board, selectedPath, dictRef.current, diffCfg.minimumWordLength);
  }, [board, selectedPath, diffCfg.minimumWordLength, currentWord, dictWordCount]);

  const nextComboPreview = comboTimer > 0 ? comboCount + 1 : 1;
  const comboMult = getComboMultiplier(comboCount);

  const isCurrentWordBonus = Boolean(bonusWord) && currentWord === bonusWord;

  const potentialScore = useMemo(() => {
    if (selectedTiles.length === 0) return 0;
    return calculateWordScore(selectedTiles, level, {
      comboCount: nextComboPreview,
      doubleScoreActive: doubleScoreTimer > 0,
      isBonusWord: isCurrentWordBonus,
    }).total;
  }, [selectedTiles, level, nextComboPreview, doubleScoreTimer, isCurrentWordBonus]);

  const highScoreForMode = useMemo(() => {
    const list = highScores[mode] ?? [];
    return Math.max(list[0]?.score ?? 0, localStats.highestTotalScore);
  }, [highScores, mode, localStats.highestTotalScore]);

  // Dynamic vowel boost (ONLY in Relaxed mode when player struggles!)
  const getDynamicVowelBoost = useCallback(() => {
    if (mode !== 'RELAXED') return 1;
    if (recentInvalidCount >= 3 || idleSeconds >= 18) return 1.28;
    if (comboCount >= 4 && hintsUsed === 0) return 0.92;
    return 1;
  }, [mode, recentInvalidCount, idleSeconds, comboCount, hintsUsed]);

  const ensureValidBonusWord = useCallback(
    (targetBoard: TileData[][], currentBonus: string, exclude?: string) => {
      const dict = dictRef.current;
      if (!dict) return currentBonus;
      if (currentBonus && currentBonus !== exclude && isWordStillOnBoard(targetBoard, currentBonus, dict)) {
        return currentBonus;
      }
      const next = findBonusWordCandidate(targetBoard, dict, 5, exclude);
      return next?.word ?? '';
    },
    [],
  );

  const persistRun = useCallback(
    (overrides?: Partial<BookwormSavedRun>) => {
      const targetBoard = overrides?.board ?? boardStateRef.current;
      if (!targetBoard || targetBoard.length !== GRID_ROWS) return;
      const run: BookwormSavedRun = {
        version: 2,
        mode: overrides?.mode ?? mode,
        difficulty: overrides?.difficulty ?? difficulty,
        language: overrides?.language ?? settings.language,
        board: targetBoard,
        score: overrides?.score ?? score,
        level: overrides?.level ?? level,
        wordsFormed: overrides?.wordsFormed ?? wordsFormed,
        longestWord: overrides?.longestWord ?? longestWord,
        highestWordScore: overrides?.highestWordScore ?? highestWordScore,
        burningTilesRemoved: overrides?.burningTilesRemoved ?? burningTilesRemoved,
        hintsUsed: overrides?.hintsUsed ?? hintsUsed,
        scramblesUsed: overrides?.scramblesUsed ?? scramblesUsed,
        elapsedSeconds: overrides?.elapsedSeconds ?? elapsedSeconds,
        remainingSeconds: overrides?.remainingSeconds ?? remainingSeconds,
        bonusWord: overrides?.bonusWord ?? bonusWord,
        powerUps: overrides?.powerUps ?? powerUps,
        rngState: rngRef.current.getState(),
        dailyDate: overrides?.dailyDate ?? dailyDate,
        dailyObjectives: overrides?.dailyObjectives ?? dailyObjectives,
        longWordsCount: overrides?.longWordsCount ?? longWordsCount,
        rareLetterUsed: overrides?.rareLetterUsed ?? rareLetterUsed,
        savedAt: new Date().toISOString(),
      };
      saveBookwormRun(run);
      setSavedRun(run);
    },
    [
      mode,
      difficulty,
      settings.language,
      score,
      level,
      wordsFormed,
      longestWord,
      highestWordScore,
      burningTilesRemoved,
      hintsUsed,
      scramblesUsed,
      elapsedSeconds,
      remainingSeconds,
      bonusWord,
      powerUps,
      dailyDate,
      dailyObjectives,
      longWordsCount,
      rareLetterUsed,
    ],
  );

  const finishRun = useCallback(
    (
      targetState: 'GAME_OVER' | 'COMPLETED',
      endReason: 'time' | 'burning' | 'daily',
      opts?: {
        finalScore?: number;
        finalLevel?: number;
        finalWords?: number;
        finalLongest?: string;
        finalHighestWord?: number;
        finalMaxCombo?: number;
        finalBonusWords?: number;
        finalBurning?: number;
        finalHints?: number;
        finalScrambles?: number;
      },
    ) => {
      clearBookwormSavedRun();
      setSavedRun(null);
      const completedDaily = endReason === 'daily';
      const finalScore = opts?.finalScore ?? score;
      const finalLevel = opts?.finalLevel ?? level;
      const finalWords = opts?.finalWords ?? wordsFormed;
      const finalLongest = opts?.finalLongest ?? longestWord;
      const finalHighestWord = opts?.finalHighestWord ?? highestWordScore;
      const finalMaxCombo = opts?.finalMaxCombo ?? maxCombo;
      const finalBonusWords = opts?.finalBonusWords ?? bonusWordsFound;
      const finalBurning = opts?.finalBurning ?? burningTilesRemoved;
      const finalHints = opts?.finalHints ?? hintsUsed;
      const finalScrambles = opts?.finalScrambles ?? scramblesUsed;

      const prevBest = highScores[mode][0]?.score ?? 0;
      const isNew = finalScore > prevBest && finalScore > 0;

      const nextScores = saveBookwormHighScore({
        playerName: user.displayName || 'Player',
        score: finalScore,
        levelReached: finalLevel,
        wordsFormed: finalWords,
        longestWord: finalLongest,
        maxCombo: finalMaxCombo,
        mode,
        difficulty,
        language: settings.language,
      });
      setHighScores(nextScores);
      setScoreFilterMode(mode);

      const nextStats: BookwormLocalStats = { ...localStats };
      nextStats.gamesPlayed += 1;
      nextStats.highestTotalScore = Math.max(nextStats.highestTotalScore, finalScore);
      nextStats.highestCombo = Math.max(nextStats.highestCombo, finalMaxCombo);
      if (completedDaily && dailyDate) {
        if (nextStats.lastDailyDate !== dailyDate) {
          nextStats.dailyChallengesCompleted += 1;
          const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
          nextStats.dailyStreak =
            nextStats.lastDailyDate === yesterday ? nextStats.dailyStreak + 1 : 1;
          nextStats.lastDailyDate = dailyDate;
        }
        setDailyEntries(
          saveDailyLeaderboardEntry({
            date: dailyDate,
            score: finalScore,
            timeSeconds: elapsedSeconds,
            longestWord: finalLongest,
            hintsUsed: finalHints,
            scramblesUsed: finalScrambles,
            language: settings.language,
          }),
        );
      }

      const newly = computeNewAchievements(nextStats, {
        completedDailyNoHints: completedDaily && finalHints === 0,
      });
      saveBookwormStats(nextStats);
      setLocalStats(nextStats);

      if (newly.length > 0) {
        const ach = ACHIEVEMENTS.find((a) => a.id === newly[0]);
        if (ach) showToast(`Achievement: ${ach.title}!`, 3000);
      }

      setSummary({
        mode,
        difficulty,
        language: settings.language,
        score: finalScore,
        levelReached: finalLevel,
        wordsFormed: finalWords,
        longestWord: finalLongest,
        highestWordScore: finalHighestWord,
        maxCombo: finalMaxCombo,
        bonusWordsFound: finalBonusWords,
        burningTilesRemoved: finalBurning,
        hintsUsed: finalHints,
        scramblesUsed: finalScrambles,
        elapsedSeconds,
        completedDaily,
        endReason,
        isNewHighScore: isNew,
      });

      setGameState(targetState);
      if (completedDaily) audioRef.current?.playLevelUp();
      else audioRef.current?.playGameOver();

      void recordMatchResult({
        user,
        gameType: 'bookworm',
        mode: 'solo',
        difficulty: `${MODE_META[mode].label} · ${DIFFICULTY_CONFIGS[difficulty].label}`,
        opponentName: `${settings.language.toUpperCase()} Dictionary`,
        result: completedDaily || finalScore >= 1500 ? 'win' : 'loss',
        scoreLabel: `${finalScore.toLocaleString()} pts · ${finalWords} words`,
        bookwormScore: finalScore,
      }).then(() => {
        fetchLeaderboard()
          .then((rows) => {
            setCloudLeaders(
              [...rows]
                .filter((r) => (r.bookwormBest ?? 0) > 0)
                .sort((a, b) => (b.bookwormBest ?? 0) - (a.bookwormBest ?? 0))
                .slice(0, 10),
            );
          })
          .catch(() => {});
      });
    },
    [
      score,
      level,
      wordsFormed,
      longestWord,
      highestWordScore,
      maxCombo,
      bonusWordsFound,
      burningTilesRemoved,
      hintsUsed,
      scramblesUsed,
      highScores,
      mode,
      difficulty,
      settings.language,
      user,
      localStats,
      dailyDate,
      elapsedSeconds,
      showToast,
    ],
  );

  // Unified 1-second gameplay ticker: clock, Freeze, Double Score, Combo timer, Orange burning tick, and Auto-Hints!
  useEffect(() => {
    if (gameState !== 'PLAYING' && gameState !== 'WORD_SELECTED') return;

    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);

      if (freezeTimer > 0) {
        setFreezeTimer((f) => Math.max(0, f - 1));
      } else if (isTimedMode(mode)) {
        setRemainingSeconds((prev) => {
          const next = Math.max(0, prev - 1);
          if (next <= 20 && next > 0 && !lowTimeBeepedRef.current) {
            lowTimeBeepedRef.current = true;
            audioRef.current?.playBurningAppear();
            showToast('Under 20 seconds left!', 2000);
          } else if (next > 25) {
            lowTimeBeepedRef.current = false;
          }
          if (next === 0) {
            window.setTimeout(() => finishRun('GAME_OVER', 'time'), 0);
          }
          return next;
        });

        // Orange burning tiles drop every 10s
        setOrangeTick((prev) => {
          if (prev <= 1) {
            const hasOrange = boardStateRef.current.flat().some((t) => t.burning && t.burningKind === 'ORANGE');
            if (hasOrange || mode === 'SURVIVAL') {
              const res = advanceBurningTiles(
                boardStateRef.current,
                difficulty,
                level,
                rngRef.current,
                {
                  allowSpawn: mode === 'SURVIVAL' && level >= 2,
                  kindFilter: 'TIMER',
                },
              );
              setBoard(res.nextBoard);
              if (res.spawnedNew) audioRef.current?.playBurningAppear();
              if (res.gameOver) {
                window.setTimeout(() => finishRun('GAME_OVER', 'burning'), 0);
              }
            }
            return 10;
          }
          return prev - 1;
        });
      }

      if (doubleScoreTimer > 0) {
        setDoubleScoreTimer((d) => Math.max(0, d - 1));
      }

      if (comboTimer > 0) {
        setComboTimer((ct) => {
          if (ct <= 1) {
            setComboCount(0);
            return 0;
          }
          return ct - 1;
        });
      }

      // Pause auto-hint timer briefly while actively selecting letters
      if (selectedRef.current.length === 0 && settings.autoHintMode !== 'OFF') {
        setIdleSeconds((prev) => prev + 1);
      }
    }, 1000);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState, mode, difficulty, level, freezeTimer, doubleScoreTimer, comboTimer, settings.autoHintMode]);

  // Automatic Progressive Hint Escalation (7s -> 12s -> 18s -> 25s relative to mode/level base)
  useEffect(() => {
    if (settings.autoHintMode === 'OFF') return;
    if (gameState !== 'PLAYING') return;
    const dict = dictRef.current;
    if (!dict || board.length !== GRID_ROWS) return;

    const progBase = getProgressiveParams(level).hintBaseDelay;
    const modeBase =
      mode === 'TIME_ATTACK'
        ? progBase
        : MODE_META[mode].autoHintBaseSec;
    const dynamicOffset = mode === 'RELAXED' && recentInvalidCount >= 2 ? -3 : 0;
    const t1 = Math.max(4, modeBase + dynamicOffset);
    const t2 = t1 + 5;
    const t3 = t1 + 11;
    const t4 = t1 + 18;

    let desiredLevel: HintLevel | null = null;
    if (idleSeconds >= t4 && settings.autoHintMode === 'FULL') desiredLevel = 4;
    else if (idleSeconds >= t3 && (settings.autoHintMode === 'NORMAL' || settings.autoHintMode === 'FULL')) desiredLevel = 3;
    else if (idleSeconds >= t2 && (settings.autoHintMode === 'NORMAL' || settings.autoHintMode === 'FULL')) desiredLevel = 2;
    else if (idleSeconds >= t1) desiredLevel = 1;

    if (!desiredLevel) return;
    if (activeHintRef.current?.isAuto && activeHintRef.current.level >= desiredLevel) return;

    const hint = pickProgressiveHint(
      board,
      dict,
      DIFFICULTY_CONFIGS[difficulty].minimumWordLength,
      desiredLevel,
      hintTargetRef.current,
      { isAuto: true, preferMinLength: 5 },
    );
    if (!hint) {
      setDeadlockDetected(true);
      return;
    }
    setActiveHint(hint);
    setHintStep(desiredLevel);
    setHintTargetWord(hint.word);
    if (desiredLevel === 3) showToast(hint.message, 2800);
  }, [idleSeconds, settings.autoHintMode, gameState, board, mode, level, difficulty, recentInvalidCount, showToast]);

  const checkDeadlock = useCallback(
    (nextBoard: TileData[][], minLen: number) => {
      const dict = dictRef.current;
      if (!dict) return false;
      const found = findWordsOnBoard(nextBoard, dict, minLen, { maxResults: 2, maxVisits: 10000 });
      const dead = found.length === 0;
      setDeadlockDetected(dead);
      if (dead) showToast('No valid words left — free Scramble ready!', 3500);
      return dead;
    },
    [showToast],
  );

  const startNewGame = useCallback(
    async (nextMode: BookwormMode, nextDiff: BookwormDifficulty) => {
      audioRef.current?.unlock();
      setGameState('GENERATING');
      setSelectedPath([]);
      setActiveHint(null);
      setHintStep(1);
      setHintTargetWord(undefined);
      setDeadlockDetected(false);
      setSummary(null);
      setLevelUpInfo(null);
      setIdleSeconds(0);
      setRecentInvalidCount(0);
      lowTimeBeepedRef.current = false;

      const dict =
        dictRef.current?.language === settings.language
          ? dictRef.current
          : await ensureDictionary(settings.language);
      if (!dict) {
        setGameState('MAIN_MENU');
        return;
      }

      let seed = Date.now() ^ hashStringToSeed(`${nextMode}-${nextDiff}-${settings.language}`);
      let effDiff = nextDiff;
      let effDate = '';
      let effObjectives: DailyObjective[] = [];
      if (nextMode === 'DAILY') {
        effDate = getTodayDateKey();
        const cfg = buildDailyChallengeConfig(effDate, settings.language);
        seed = cfg.seed;
        effDiff = cfg.difficulty;
        effObjectives = cfg.objectives;
      }

      const rng = new SeededRng(seed);
      rngRef.current = rng;

      const generated = generatePlayableBoard(
        settings.language,
        rng,
        dict,
        DIFFICULTY_CONFIGS[effDiff].minimumWordLength,
        {
          initialGreenCount: nextMode === 'RELAXED' ? 3 : 2,
          seedPrefix: nextMode === 'DAILY' ? effDate : undefined,
        },
      );
      const initialBonus = findBonusWordCandidate(generated, dict, 5)?.word ?? '';
      const startSecs =
        nextMode === 'TIME_ATTACK'
          ? TIME_ATTACK_START_SECONDS
          : nextMode === 'SURVIVAL'
            ? SURVIVAL_START_SECONDS
            : 0;
      const startPowerUps = emptyPowerUps();

      setMode(nextMode);
      setDifficulty(effDiff);
      setBoard(generated);
      setBonusWord(initialBonus);
      setBonusWordsFound(0);
      setPowerUps(startPowerUps);
      setScore(0);
      setLevel(1);
      setWordsFormed(0);
      setLongestWord('');
      setHighestWordScore(0);
      setBurningTilesRemoved(0);
      setHintsUsed(0);
      setScramblesUsed(0);
      setElapsedSeconds(0);
      setRemainingSeconds(startSecs);
      setOrangeTick(10);
      setFreezeTimer(0);
      setDoubleScoreTimer(0);
      setComboCount(0);
      setMaxCombo(0);
      setComboTimer(0);
      setDailyDate(effDate);
      setDailyObjectives(effObjectives);
      setLongWordsCount(0);
      setRareLetterUsed(false);
      setCursor({ row: 3, col: 3 });

      persistRun({
        mode: nextMode,
        difficulty: effDiff,
        language: settings.language,
        board: generated,
        score: 0,
        level: 1,
        wordsFormed: 0,
        longestWord: '',
        highestWordScore: 0,
        burningTilesRemoved: 0,
        hintsUsed: 0,
        scramblesUsed: 0,
        elapsedSeconds: 0,
        remainingSeconds: startSecs,
        bonusWord: initialBonus,
        powerUps: startPowerUps,
        dailyDate: effDate,
        dailyObjectives: effObjectives,
        longWordsCount: 0,
        rareLetterUsed: false,
      });

      setGameState('PLAYING');
      showToast(
        nextMode === 'TIME_ATTACK'
          ? 'Time Attack! 3:00 — earn +time for long words!'
          : `${MODE_META[nextMode].label} · ${LANGUAGE_CONFIGS[settings.language].nativeLabel}`,
        2400,
      );
    },
    [settings.language, ensureDictionary, persistRun, showToast],
  );

  const continueSavedRun = useCallback(async () => {
    if (!savedRun) return;
    audioRef.current?.unlock();
    setGameState('GENERATING');
    const dict = await ensureDictionary(savedRun.language);
    if (!dict) {
      setGameState('MAIN_MENU');
      return;
    }
    setSettings((prev) => {
      const next = { ...prev, language: savedRun.language };
      saveBookwormSettings(next);
      return next;
    });
    rngRef.current = new SeededRng(savedRun.rngState);
    setMode(savedRun.mode);
    setDifficulty(savedRun.difficulty);
    setBoard(savedRun.board);
    setScore(savedRun.score);
    setLevel(savedRun.level);
    setWordsFormed(savedRun.wordsFormed);
    setLongestWord(savedRun.longestWord);
    setHighestWordScore(savedRun.highestWordScore);
    setBurningTilesRemoved(savedRun.burningTilesRemoved);
    setHintsUsed(savedRun.hintsUsed);
    setScramblesUsed(savedRun.scramblesUsed);
    setElapsedSeconds(savedRun.elapsedSeconds);
    setRemainingSeconds(savedRun.remainingSeconds ?? TIME_ATTACK_START_SECONDS);
    setBonusWord(savedRun.bonusWord || findBonusWordCandidate(savedRun.board, dict, 5)?.word || '');
    setPowerUps(savedRun.powerUps ?? emptyPowerUps());
    setDailyDate(savedRun.dailyDate);
    setDailyObjectives(savedRun.dailyObjectives ?? []);
    setLongWordsCount(savedRun.longWordsCount ?? 0);
    setRareLetterUsed(Boolean(savedRun.rareLetterUsed));
    setSelectedPath([]);
    setActiveHint(null);
    setIdleSeconds(0);
    setGameState('PLAYING');
    showToast(`Resumed ${MODE_META[savedRun.mode].label} run!`);
  }, [savedRun, ensureDictionary, showToast]);

  const submitWord = useCallback(() => {
    const curState = gameStateRef.current;
    if (curState !== 'PLAYING' && curState !== 'WORD_SELECTED') return;
    const dict = dictRef.current;
    const path = selectedRef.current;
    const curBoard = boardStateRef.current;
    if (!dict || path.length === 0) return;

    const validation = validateWordSelection(
      curBoard,
      path,
      dict,
      DIFFICULTY_CONFIGS[difficulty].minimumWordLength,
    );
    if (!validation.valid) {
      audioRef.current?.playInvalidWord();
      setRecentInvalidCount((c) => c + 1);
      setShakingInvalid(true);
      showToast(validation.reason || 'Invalid word', 1800);
      window.setTimeout(() => setShakingInvalid(false), 380);
      return;
    }

    const usedTiles = path.map((p) => curBoard[p.row][p.col]);
    const nextCombo = comboTimer > 0 ? comboCount + 1 : 1;
    const nextMaxCombo = Math.max(maxCombo, nextCombo);

    const hitBonusWord = Boolean(bonusWord) && validation.word === bonusWord;
    const calc = calculateWordScore(usedTiles, level, {
      comboCount: nextCombo,
      doubleScoreActive: doubleScoreTimer > 0,
      isBonusWord: hitBonusWord,
    });
    const removedBurning = usedTiles.filter((t) => t.burning).length;
    const goldOrGreenCount = usedTiles.filter(
      (t) => t.type === 'GOLD' || t.type === 'GREEN',
    ).length;
    const usedSpecial = usedTiles.filter(
      (t) =>
        t.type === 'GREEN' ||
        t.type === 'GOLD' ||
        t.type === 'SAPPHIRE' ||
        t.type === 'DIAMOND',
    ).length;
    const usedDiamonds = usedTiles.filter((t) => t.type === 'DIAMOND').length;
    const hasRare = usedTiles.some((t) => RARE_LETTERS.has(t.letter));

    // Rewards: Burning extinguish (+100 pts, +3s), Long Bonus Word (2× word score, +10s), Length (+time)
    const burnBonusPts = removedBurning * BURNING_EXTINGUISH_POINTS;
    const totalWordPts = calc.total + burnBonusPts;

    const extraSeconds = isTimedMode(mode)
      ? getExtraSecondsForWord(validation.word.length, level) +
        removedBurning * BURNING_EXTINGUISH_TIME_SECONDS +
        (hitBonusWord ? BONUS_WORD_TIME_SECONDS : 0)
      : 0;

    // Power-up drop check (unlocked from level 2!)
    const awardedPowerUp = maybeAwardPowerUp(
      validation.word.length,
      nextCombo,
      removedBurning,
      level,
      rngRef.current,
    );
    const nextPowerUps = { ...powerUps };
    if (awardedPowerUp) {
      nextPowerUps[awardedPowerUp] = Math.min(5, nextPowerUps[awardedPowerUp] + 1);
    }

    audioRef.current?.playValidWord(validation.word.length);
    if (removedBurning > 0) audioRef.current?.playBurningExtinguish();
    if (hitBonusWord || awardedPowerUp) audioRef.current?.playBonusCreated();
    audioRef.current?.playTilePop();

    setGameState('ANIMATING');
    setActiveHint(null);
    setHintStep(1);
    setHintTargetWord(undefined);
    setIdleSeconds(0);
    setRecentInvalidCount(0);
    setRemovingIds(new Set(usedTiles.map((t) => t.id)));

    const bonusToSpawn = determineBonusTileType(
      validation.word.length,
      goldOrGreenCount,
      difficulty,
      rngRef.current,
    );

    const nextScore = score + totalWordPts;
    const nextLevel = computeLevelFromScore(nextScore);
    const nextWords = wordsFormed + 1;
    const nextLongest =
      validation.word.length > longestWord.length ? validation.word : longestWord;
    const nextHighestWord = Math.max(highestWordScore, totalWordPts);
    const nextBurningRemoved = burningTilesRemoved + removedBurning;
    const nextBonusWordsFound = bonusWordsFound + (hitBonusWord ? 1 : 0);
    const nextLongWords = longWordsCount + (validation.word.length >= 6 ? 1 : 0);
    const nextRareUsed = rareLetterUsed || hasRare;
    const nextRemaining = isTimedMode(mode)
      ? Math.min(TIME_ATTACK_MAX_SECONDS, remainingSeconds + extraSeconds)
      : remainingSeconds;

    if (extraSeconds > 0) {
      flashTimeReward(`+${extraSeconds}s`);
    }

    const parts = [`+${totalWordPts.toLocaleString()} pts`];
    if (nextCombo >= 2) parts.push(`COMBO ${getComboMultiplier(nextCombo)}×`);
    if (hitBonusWord) parts.push(`BONUS WORD 2×!`);
    if (bonusToSpawn) parts.push(`+${TILE_TYPE_META[bonusToSpawn].label} Tile!`);
    if (awardedPowerUp) parts.push(`+${POWERUP_META[awardedPowerUp].label}`);
    showToast(parts.join(' · '), 2600);

    // Update persistent stats & achievements
    const statsCopy: BookwormLocalStats = { ...localStats };
    statsCopy.totalWordsFormed += 1;
    statsCopy.totalLettersUsed += validation.word.length;
    if (validation.word.length > statsCopy.longestWord.length) {
      statsCopy.longestWord = validation.word;
    }
    statsCopy.highestWordScore = Math.max(statsCopy.highestWordScore, totalWordPts);
    statsCopy.highestTotalScore = Math.max(statsCopy.highestTotalScore, nextScore);
    statsCopy.highestCombo = Math.max(statsCopy.highestCombo, nextMaxCombo);
    statsCopy.bonusWordsFound += hitBonusWord ? 1 : 0;
    statsCopy.totalBurningRemoved += removedBurning;
    statsCopy.totalSpecialTilesUsed += usedSpecial;
    statsCopy.totalDiamondTilesUsed += usedDiamonds;
    const newlyUnlocked = computeNewAchievements(statsCopy);
    saveBookwormStats(statsCopy);
    setLocalStats(statsCopy);
    if (newlyUnlocked.length > 0) {
      const a = ACHIEVEMENTS.find((x) => x.id === newlyUnlocked[0]);
      if (a) showToast(`Achievement: ${a.title}!`, 2800);
    }

    const nextObjectives = dailyObjectives.map((obj) => {
      let progress = obj.progress;
      if (obj.kind === 'words') progress = nextWords;
      else if (obj.kind === 'score') progress = nextScore;
      else if (obj.kind === 'longWords') progress = nextLongWords;
      else if (obj.kind === 'burning') progress = nextBurningRemoved;
      else if (obj.kind === 'rareLetter') progress = nextRareUsed ? 1 : 0;
      return { ...obj, progress, completed: progress >= obj.target };
    });

    const animMs = settings.reducedMotion ? 80 : 460;
    window.setTimeout(() => {
      const { nextBoard: gravBoard } = applyGravityAndRefill(
        curBoard,
        path,
        settings.language,
        rngRef.current,
        bonusToSpawn,
        getDynamicVowelBoost(),
      );
      audioRef.current?.playTileFall();

      let finalBoard = gravBoard;
      let fireGameOver = false;

      // Burning tiles: Classic/Daily from lvl 1, Time Attack from lvl 3, Survival from lvl 1, Relaxed never
      const allowBurningThisLevel =
        isModeWithBurning(mode) && (mode !== 'TIME_ATTACK' || nextLevel >= 3);

      if (allowBurningThisLevel) {
        const burnRes = advanceBurningTiles(gravBoard, difficulty, nextLevel, rngRef.current, {
          allowSpawn: true,
          kindFilter: 'TURN',
          lastWordLength: validation.word.length,
        });
        finalBoard = burnRes.nextBoard;
        fireGameOver = burnRes.gameOver;
        if (burnRes.spawnedNew) audioRef.current?.playBurningAppear();
      }

      const nextBonus = ensureValidBonusWord(
        finalBoard,
        hitBonusWord ? '' : bonusWord,
        hitBonusWord ? bonusWord : undefined,
      );

      setBoard(finalBoard);
      setDropWave((w) => w + 1);
      setRemovingIds(new Set());
      setSelectedPath([]);
      setScore(nextScore);
      setLevel(nextLevel);
      setWordsFormed(nextWords);
      setLongestWord(nextLongest);
      setHighestWordScore(nextHighestWord);
      setBurningTilesRemoved(nextBurningRemoved);
      setComboCount(nextCombo);
      setMaxCombo(nextMaxCombo);
      setComboTimer(COMBO_WINDOW_SECONDS);
      setBonusWord(nextBonus);
      setBonusWordsFound(nextBonusWordsFound);
      setPowerUps(nextPowerUps);
      setRemainingSeconds(nextRemaining);
      setDailyObjectives(nextObjectives);
      setLongWordsCount(nextLongWords);
      setRareLetterUsed(nextRareUsed);

      if (fireGameOver) {
        finishRun('GAME_OVER', 'burning', {
          finalScore: nextScore,
          finalLevel: nextLevel,
          finalWords: nextWords,
          finalLongest: nextLongest,
          finalHighestWord: nextHighestWord,
          finalMaxCombo: nextMaxCombo,
          finalBonusWords: nextBonusWordsFound,
          finalBurning: nextBurningRemoved,
        });
        return;
      }

      if (mode === 'DAILY' && nextObjectives.length > 0 && nextObjectives.every((o) => o.completed)) {
        finishRun('COMPLETED', 'daily', {
          finalScore: nextScore,
          finalLevel: nextLevel,
          finalWords: nextWords,
          finalLongest: nextLongest,
          finalHighestWord: nextHighestWord,
          finalMaxCombo: nextMaxCombo,
          finalBonusWords: nextBonusWordsFound,
          finalBurning: nextBurningRemoved,
        });
        return;
      }

      checkDeadlock(finalBoard, DIFFICULTY_CONFIGS[difficulty].minimumWordLength);
      persistRun({
        board: finalBoard,
        score: nextScore,
        level: nextLevel,
        wordsFormed: nextWords,
        longestWord: nextLongest,
        highestWordScore: nextHighestWord,
        burningTilesRemoved: nextBurningRemoved,
        remainingSeconds: nextRemaining,
        bonusWord: nextBonus,
        powerUps: nextPowerUps,
        dailyObjectives: nextObjectives,
        longWordsCount: nextLongWords,
        rareLetterUsed: nextRareUsed,
      });

      if (nextLevel > level) {
        audioRef.current?.playLevelUp();
        setLevelUpInfo({ newLevel: nextLevel });
        setGameState('LEVEL_UP');
      } else {
        setGameState('PLAYING');
      }
    }, animMs);
  }, [
    difficulty,
    comboTimer,
    comboCount,
    maxCombo,
    level,
    doubleScoreTimer,
    bonusWord,
    bonusWordsFound,
    mode,
    powerUps,
    score,
    wordsFormed,
    longestWord,
    highestWordScore,
    burningTilesRemoved,
    longWordsCount,
    rareLetterUsed,
    remainingSeconds,
    localStats,
    dailyObjectives,
    settings.language,
    settings.reducedMotion,
    getDynamicVowelBoost,
    ensureValidBonusWord,
    flashTimeReward,
    showToast,
    checkDeadlock,
    persistRun,
    finishRun,
  ]);

  const usePowerUp = useCallback(
    (type: PowerUpType) => {
      if ((powerUps[type] ?? 0) <= 0) return;
      if (gameState !== 'PLAYING' && gameState !== 'WORD_SELECTED') return;
      const dict = dictRef.current;
      audioRef.current?.playBonusCreated();

      const nextCounts = { ...powerUps, [type]: Math.max(0, powerUps[type] - 1) };
      setPowerUps(nextCounts);

      if (type === 'FREEZE_TIME') {
        setFreezeTimer(8);
        showToast('Clock frozen for 8s!', 2000);
      } else if (type === 'DOUBLE_SCORE') {
        setDoubleScoreTimer(15);
        showToast('Double Score active for 15s!', 2000);
      } else if (type === 'FIRE_EXTINGUISHER') {
        const res = extinguishOneBurningTile(board);
        if (res.removed) {
          setBoard(res.nextBoard);
          setScore((s) => s + BURNING_EXTINGUISH_POINTS);
          setBurningTilesRemoved((b) => b + 1);
          audioRef.current?.playBurningExtinguish();
          showToast(`Fire extinguished! +${BURNING_EXTINGUISH_POINTS} pts`, 2000);
        } else {
          showToast('No burning tiles on board!', 1600);
          setPowerUps(powerUps); // refund
        }
      } else if (type === 'WORD_FINDER' && dict) {
        const found = findWordsOnBoard(board, dict, 6, { maxResults: 5, maxVisits: 26000 });
        const pick = found[0] ?? findWordsOnBoard(board, dict, 4, { maxResults: 5 })[0];
        if (pick) {
          setActiveHint({
            level: 4,
            word: pick.word,
            message: `Word Finder: ${pick.word} (${pick.word.length} letters)!`,
            highlightedCoords: pick.path,
          });
          setHintStep(4);
          setHintTargetWord(pick.word);
          showToast(`Found: ${pick.word}!`, 3000);
        }
      } else if (type === 'SHUFFLE' && dict) {
        const scrambled = scrambleBoardLetters(
          board,
          settings.language,
          dict,
          DIFFICULTY_CONFIGS[difficulty].minimumWordLength,
          rngRef.current,
        );
        setBoard(scrambled);
        setScrambleWave((w) => w + 1);
        setBonusWord(ensureValidBonusWord(scrambled, bonusWord));
        setSelectedPath([]);
        setActiveHint(null);
        setDeadlockDetected(false);
        audioRef.current?.playScramble();
        showToast('Free Shuffle applied!', 1800);
      }
    },
    [powerUps, gameState, board, settings.language, difficulty, bonusWord, ensureValidBonusWord, showToast],
  );

  const requestHint = useCallback(() => {
    const dict = dictRef.current;
    if (!dict || (gameState !== 'PLAYING' && gameState !== 'WORD_SELECTED')) return;
    if (hintsRemaining <= 0 && !activeHint) {
      showToast('No manual hints remaining.', 1800);
      return;
    }

    const nextLevel: HintLevel = activeHint ? (Math.min(4, hintStep + 1) as HintLevel) : 1;
    const hint = pickProgressiveHint(
      board,
      dict,
      DIFFICULTY_CONFIGS[difficulty].minimumWordLength,
      nextLevel,
      hintTargetWord,
      { preferMinLength: 5 },
    );
    if (!hint) {
      setDeadlockDetected(true);
      showToast('No valid words found! Use Scramble (free).', 2400);
      return;
    }
    if (!activeHint) {
      setHintsUsed((h) => h + 1);
    }
    setActiveHint(hint);
    setHintStep(nextLevel);
    setHintTargetWord(hint.word);
    audioRef.current?.playSelect(nextLevel);
    showToast(hint.message, 3000);
  }, [activeHint, hintStep, hintTargetWord, board, difficulty, hintsRemaining, gameState, showToast]);

  const handleScramble = useCallback(() => {
    const dict = dictRef.current;
    if (!dict || (gameState !== 'PLAYING' && gameState !== 'WORD_SELECTED')) return;

    const penalty =
      mode === 'RELAXED' || deadlockDetected ? 0 : DIFFICULTY_CONFIGS[difficulty].scramblePenalty;
    const nextScore = Math.max(0, score - penalty);
    audioRef.current?.playScramble();

    let nextBoard = scrambleBoardLetters(
      board,
      settings.language,
      dict,
      DIFFICULTY_CONFIGS[difficulty].minimumWordLength,
      rngRef.current,
    );

    let fireGameOver = false;
    if (isModeWithBurning(mode) && !deadlockDetected && (mode !== 'TIME_ATTACK' || level >= 3)) {
      const burnRes = advanceBurningTiles(nextBoard, difficulty, level, rngRef.current, {
        allowSpawn: false,
        kindFilter: 'TURN',
      });
      nextBoard = burnRes.nextBoard;
      fireGameOver = burnRes.gameOver;
    }

    const nextBonus = ensureValidBonusWord(nextBoard, bonusWord);
    setBoard(nextBoard);
    setScrambleWave((w) => w + 1);
    setBonusWord(nextBonus);
    setScore(nextScore);
    setScramblesUsed((s) => s + 1);
    setSelectedPath([]);
    setActiveHint(null);
    setHintStep(1);
    setHintTargetWord(undefined);
    setIdleSeconds(0);
    setDeadlockDetected(false);

    if (fireGameOver) {
      finishRun('GAME_OVER', 'burning', { finalScore: nextScore });
      return;
    }

    showToast(penalty > 0 ? `Scrambled (-${penalty} pts)` : 'Scrambled (Free!)', 1800);
    persistRun({ board: nextBoard, bonusWord: nextBonus, score: nextScore, scramblesUsed: scramblesUsed + 1 });
  }, [
    board,
    difficulty,
    mode,
    score,
    level,
    deadlockDetected,
    settings.language,
    bonusWord,
    scramblesUsed,
    ensureValidBonusWord,
    persistRun,
    showToast,
    finishRun,
  ]);

  const addOrToggleTile = useCallback((row: number, col: number, isDrag = false) => {
    if (gameStateRef.current !== 'PLAYING' && gameStateRef.current !== 'WORD_SELECTED') return;
    audioRef.current?.unlock();

    setSelectedPath((prev) => {
      const existingIdx = prev.findIndex((p) => p.row === row && p.col === col);
      if (existingIdx >= 0) {
        if (prev.length >= 2 && existingIdx === prev.length - 2) return prev.slice(0, prev.length - 1);
        if (!isDrag && existingIdx === prev.length - 1) return prev.slice(0, prev.length - 1);
        return prev;
      }
      if (prev.length === 0) {
        audioRef.current?.playSelect(0);
        setGameState('WORD_SELECTED');
        return [{ row, col }];
      }
      const last = prev[prev.length - 1];
      if (isAdjacent(last, { row, col })) {
        audioRef.current?.playSelect(prev.length);
        return [...prev, { row, col }];
      }
      if (!isDrag) {
        audioRef.current?.playSelect(0);
        return [{ row, col }];
      }
      return prev;
    });
  }, []);

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragActiveRef.current) return;
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    if (!el) return;
    const tileEl = el.closest('[data-bw-cell]') as HTMLElement | null;
    if (!tileEl) return;
    const r = Number(tileEl.getAttribute('data-row'));
    const c = Number(tileEl.getAttribute('data-col'));
    if (Number.isInteger(r) && Number.isInteger(c)) {
      addOrToggleTile(r, c, true);
    }
  };

  useEffect(() => {
    const stopDrag = () => {
      dragActiveRef.current = false;
    };
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setModal(null);
        }
        return;
      }
      const st = gameStateRef.current;
      if (e.code === 'KeyP') {
        if (st === 'PLAYING' || st === 'WORD_SELECTED' || st === 'PAUSED') {
          e.preventDefault();
          setGameState(st === 'PAUSED' ? 'PLAYING' : 'PAUSED');
        }
        return;
      }
      if (st !== 'PLAYING' && st !== 'WORD_SELECTED') {
        if (e.code === 'Escape' && st === 'PAUSED') setGameState('PLAYING');
        return;
      }
      if (e.code === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => ({ row: Math.max(0, c.row - 1), col: c.col }));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => ({ row: Math.min(GRID_ROWS - 1, c.row + 1), col: c.col }));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCursor((c) => ({ row: c.row, col: Math.max(0, c.col - 1) }));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCursor((c) => ({ row: c.row, col: Math.min(GRID_COLS - 1, c.col + 1) }));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        const cur = selectedRef.current;
        const last = cur[cur.length - 1];
        if (last && last.row === cursor.row && last.col === cursor.col && cur.length >= 2) submitWord();
        else addOrToggleTile(cursor.row, cursor.col, false);
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        setSelectedPath((prev) => prev.slice(0, Math.max(0, prev.length - 1)));
      } else if (e.code === 'Escape') {
        e.preventDefault();
        setSelectedPath([]);
        setGameState('PLAYING');
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        requestHint();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        handleScramble();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cursor, addOrToggleTile, submitWord, requestHint, handleScramble]);

  function updateSetting<K extends keyof BookwormSettings>(key: K, val: BookwormSettings[K]) {
    setSettings((prev) => {
      const next = { ...prev, [key]: val };
      saveBookwormSettings(next);
      return next;
    });
  }

  const hintSet = useMemo(
    () => new Set((activeHint?.highlightedCoords ?? []).map((p) => `${p.row},${p.col}`)),
    [activeHint],
  );
  const selectedIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedPath.forEach((p, idx) => map.set(`${p.row},${p.col}`, idx + 1));
    return map;
  }, [selectedPath]);

  const activeLanguageMeta = LANGUAGE_CONFIGS[settings.language];
  const isInActiveGame =
    gameState === 'PLAYING' ||
    gameState === 'WORD_SELECTED' ||
    gameState === 'ANIMATING' ||
    gameState === 'PAUSED' ||
    gameState === 'LEVEL_UP' ||
    gameState === 'GENERATING';
  const burningCountOnBoard = useMemo(() => board.flat().filter((t) => t.burning).length, [board]);
  const isLowTime = isTimedMode(mode) && remainingSeconds <= 20;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (gameState === 'PLAYING' || gameState === 'WORD_SELECTED') persistRun();
            onBack();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#2F3B35] hover:text-[#0F4C35] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.quickGame.back}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isInActiveGame && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#F4F2EC] border border-[#D4CEC1] text-[#3F4B45]">
              <BookOpen className="w-3.5 h-3.5 text-[#0F4C35]" />
              {activeLanguageMeta.nativeLabel} ({settings.language.toUpperCase()})
            </span>
          )}
          <button
            type="button"
            onClick={() => setModal('highscores')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#B58A44]" />
            Scores
          </button>
          <button
            type="button"
            onClick={() => setModal('stats')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-[#0F4C35]" />
            Stats
          </button>
          <button
            type="button"
            onClick={() => setModal('howtoplay')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Help
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateSetting('muted', !settings.muted)}
            aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {(gameState === 'PLAYING' || gameState === 'WORD_SELECTED' || gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={() => setGameState(gameState === 'PAUSED' ? 'PLAYING' : 'PAUSED')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] cursor-pointer"
            >
              {gameState === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {gameState === 'PAUSED' ? 'Resume' : 'Pause'}
            </button>
          )}
        </div>
      </div>

      {/* Main Walnut Frame */}
      <div className="walnut-frame rounded-2xl p-3 sm:p-5 shadow-xl">
        <div
          className={`relative rounded-xl bg-[#2A2118] text-[#F7F1E3] p-4 sm:p-6 min-h-[560px] border transition-colors ${
            isLowTime ? 'border-red-500/80' : 'border-[#6B543A]/60'
          }`}
        >
          {/* Toast */}
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-[#1C150F]/95 border border-amber-300/50 text-amber-100 text-xs sm:text-sm font-semibold shadow-lg whitespace-nowrap">
              {toast}
            </div>
          )}

          {dictStatus === 'error' && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/50 border border-red-400/40 text-red-100 text-xs">
              {dictError}
            </div>
          )}

          {/* MAIN MENU */}
          {gameState === 'MAIN_MENU' && (
            <div className="flex flex-col items-center justify-center text-center py-10 sm:py-14 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                {activeLanguageMeta.sourceLabel} ·{' '}
                {dictWordCount > 0 ? `${dictWordCount.toLocaleString()} words` : 'Loading...'}
              </div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold text-[#FBF6EA] tracking-tight">
                Bookworm
              </h1>
              <p className="text-sm sm:text-base text-[#E2D6BE] max-w-lg leading-relaxed">
                Form words so Lex crumbles tiles to dust! Earn <strong>Gold</strong> for 5+ letters,{' '}
                <strong>Sapphire &amp; Diamond</strong> by combining 2+ bonus tiles, and chase the
                long <strong>2× Bonus Word</strong> below the board.
              </p>

              {/* Step 1: Choose Dictionary Language before starting */}
              <div className="w-full max-w-xl bg-[#3A2E22]/90 border border-[#8C7050]/60 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <BookOpen className="w-3.5 h-3.5" />
                  1. Choose language before starting
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {LANGUAGE_ORDER.map((code) => {
                    const cfg = LANGUAGE_CONFIGS[code];
                    const active = settings.language === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => updateSetting('language', code)}
                        className={`px-2.5 py-2.5 rounded-lg border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-600 border-amber-300 text-white font-semibold shadow'
                            : 'bg-[#2A2118] border-[#7A6144]/70 text-[#E2D6BE] hover:border-amber-300/70'
                        }`}
                      >
                        <div className="text-xs leading-tight">{cfg.nativeLabel}</div>
                        <div
                          className={`text-[10px] font-mono mt-0.5 ${
                            active ? 'text-amber-100' : 'text-[#BDAE92]'
                          }`}
                        >
                          {code.toUpperCase()}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#D9CBB0]">
                  {dictStatus === 'loading'
                    ? `Loading ${activeLanguageMeta.nativeLabel} dictionary...`
                    : dictStatus === 'ready'
                      ? `${activeLanguageMeta.nativeLabel} · ${dictWordCount.toLocaleString()} words ready`
                      : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={dictStatus !== 'ready'}
                  onClick={() => void startNewGame('TIME_ATTACK', 'NORMAL')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-sm shadow-lg cursor-pointer"
                >
                  <Timer className="w-4 h-4" />
                  Play Time Attack (3:00)
                </button>
                <button
                  type="button"
                  disabled={dictStatus !== 'ready'}
                  onClick={() => setGameState('MODE_SELECTION')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#0F4C35] hover:bg-[#146346] disabled:opacity-50 text-white font-semibold text-sm border border-emerald-400/30 shadow-lg cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  All Modes
                </button>
                <button
                  type="button"
                  disabled={dictStatus !== 'ready'}
                  onClick={() => void startNewGame('DAILY', 'NORMAL')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-50 text-[#FBF6EA] font-semibold text-sm cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  Daily
                </button>
                {savedRun && (
                  <button
                    type="button"
                    disabled={dictStatus !== 'ready'}
                    onClick={() => void continueSavedRun()}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Continue ({savedRun.score.toLocaleString()})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs">
                <span className="text-[#D9CBB0]">Auto-hints:</span>
                {(['OFF', 'SUBTLE', 'NORMAL', 'FULL'] as AutoHintMode[]).map((hm) => (
                  <button
                    key={hm}
                    type="button"
                    onClick={() => updateSetting('autoHintMode', hm)}
                    className={`px-3 py-1 rounded-full border cursor-pointer transition-colors ${
                      settings.autoHintMode === hm
                        ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                        : 'bg-white/5 border-white/15 text-[#D9CBB0] hover:bg-white/10'
                    }`}
                  >
                    {AUTO_HINT_META[hm].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MODE SELECTION */}
          {gameState === 'MODE_SELECTION' && (
            <div className="flex flex-col items-center justify-center py-6 space-y-5">
              <div className="text-center">
                <h2 className="font-display text-3xl font-semibold text-[#FBF6EA]">Choose Mode</h2>
                <p className="text-xs sm:text-sm text-[#D9CBB0] mt-1">
                  Dictionary: {activeLanguageMeta.nativeLabel} ({dictWordCount.toLocaleString()}{' '}
                  words)
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-3xl">
                {MODE_ORDER.map((m) => {
                  const meta = MODE_META[m];
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        if (m === 'DAILY') void startNewGame('DAILY', 'NORMAL');
                        else {
                          setPendingMode(m);
                          setGameState('DIFFICULTY_SELECTION');
                        }
                      }}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        m === 'TIME_ATTACK'
                          ? 'border-amber-300/80 bg-amber-900/25 hover:bg-amber-900/40'
                          : 'border-[#8C7050]/60 bg-[#3B2E22] hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-display text-xl font-semibold text-[#FBF6EA]">
                          {meta.label}
                        </span>
                        <span className="text-[10px] font-mono text-amber-300">{meta.badge}</span>
                      </div>
                      <p className="text-xs text-[#E2D6BE] leading-relaxed">{meta.description}</p>
                      <div className="text-[11px] font-mono text-sky-300 mt-2">
                        Auto-hint after {meta.autoHintBaseSec}s
                      </div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setGameState('MAIN_MENU')}
                className="text-xs text-[#D9CBB0] hover:text-white cursor-pointer"
              >
                ← Back to Menu
              </button>
            </div>
          )}

          {/* DIFFICULTY SELECTION */}
          {gameState === 'DIFFICULTY_SELECTION' && (
            <div className="flex flex-col items-center justify-center py-6 space-y-5">
              <div className="text-center">
                <h2 className="font-display text-3xl font-semibold text-[#FBF6EA]">
                  {MODE_META[pendingMode].label} Difficulty
                </h2>
                <p className="text-xs sm:text-sm text-[#D9CBB0] mt-1">
                  Pick minimum word length, burning frequency, hints, and scramble penalty.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-2xl">
                {DIFFICULTY_ORDER.map((d) => {
                  const cfg = DIFFICULTY_CONFIGS[d];
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => void startNewGame(pendingMode, d)}
                      className="text-left p-4 rounded-xl border border-[#8C7050]/60 bg-[#3B2E22] hover:border-emerald-400 transition-colors cursor-pointer"
                    >
                      <div className="font-semibold text-base text-[#FBF6EA]">{cfg.label}</div>
                      <div className="text-xs text-[#D9CBB0] mt-1">{cfg.summary}</div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setGameState('MODE_SELECTION')}
                className="text-xs text-[#D9CBB0] hover:text-white cursor-pointer"
              >
                ← Back to Modes
              </button>
            </div>
          )}

          {gameState === 'GENERATING' && (
            <div className="flex items-center justify-center py-28 text-amber-200 font-mono text-sm">
              Preparing {activeLanguageMeta.label} board...
            </div>
          )}

          {/* ACTIVE GAMEPLAY */}
          {(gameState === 'PLAYING' ||
            gameState === 'WORD_SELECTED' ||
            gameState === 'ANIMATING' ||
            gameState === 'PAUSED' ||
            gameState === 'LEVEL_UP' ||
            gameState === 'GAME_OVER' ||
            gameState === 'COMPLETED') &&
            board.length === GRID_ROWS && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT: HUD + Active Bonus Word + 7x7 Grid */}
                <div className="lg:col-span-8 flex flex-col items-center space-y-3">
                  {/* Top HUD */}
                  <div className="w-full grid grid-cols-4 gap-2 text-center bg-[#1D1610]/85 border border-[#6B543A]/60 rounded-xl p-2.5">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#B8A58B]">
                        Score
                      </div>
                      <div className="font-mono font-bold text-lg text-amber-300">
                        {score.toLocaleString()}
                      </div>
                    </div>
                    <div className="relative">
                      <div className="text-[10px] uppercase tracking-wider text-[#B8A58B]">
                        {isTimedMode(mode) ? 'Time Left' : 'Level'}
                      </div>
                      <div
                        className={`font-mono font-bold text-lg flex items-center justify-center gap-1 ${
                          freezeTimer > 0
                            ? 'text-sky-300'
                            : isLowTime
                              ? 'text-red-400'
                              : isTimedMode(mode)
                                ? 'text-emerald-300'
                                : 'text-white'
                        }`}
                      >
                        {freezeTimer > 0 && <Snowflake className="w-3.5 h-3.5" />}
                        {isTimedMode(mode) ? formatClock(remainingSeconds) : level}
                      </div>
                      {timePopup && (
                        <span className="pointer-events-none absolute -top-3 right-2 text-xs font-mono font-bold text-emerald-300 bg-black/80 px-1.5 py-0.5 rounded">
                          {timePopup}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#B8A58B]">
                        {comboCount >= 2 ? 'Combo' : 'Best'}
                      </div>
                      <div
                        className={`font-mono font-bold text-lg ${
                          comboCount >= 2 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {comboCount >= 2 ? `${comboMult}×` : highScoreForMode.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#B8A58B]">
                        {isTimedMode(mode) ? `Lvl ${level}` : 'Burning'}
                      </div>
                      <div
                        className={`font-mono font-bold text-lg ${
                          burningCountOnBoard > 0 ? 'text-red-400' : 'text-[#D9CBB0]'
                        }`}
                      >
                        {burningCountOnBoard} 🔥
                      </div>
                    </div>
                  </div>

                  {/* Combo & Double Score Bar (shown when active) */}
                  {(comboTimer > 0 && comboCount >= 1) || doubleScoreTimer > 0 ? (
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#1D1610]/85 border border-amber-400/35 text-xs">
                      {comboTimer > 0 && comboCount >= 1 ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-amber-300">
                            COMBO {comboMult}×
                          </span>
                          <div className="w-20 h-1.5 rounded-full bg-white/15 overflow-hidden">
                            <div
                              className="h-full bg-amber-400 transition-all duration-300"
                              style={{ width: `${(comboTimer / COMBO_WINDOW_SECONDS) * 100}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#D9CBB0] font-mono">Keep chaining words!</span>
                      )}
                      {doubleScoreTimer > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/30 border border-amber-300 text-amber-200 font-mono text-[11px]">
                          <Zap className="w-3 h-3" /> 2× Score {doubleScoreTimer}s
                        </span>
                      )}
                    </div>
                  ) : null}

                  {/* 7x7 Parchment Tile Grid */}
                  <div className="relative w-full max-w-[468px] mx-auto">
                    <div
                      ref={boardRef}
                      onPointerMove={handleBoardPointerMove}
                      className={`relative grid grid-cols-7 gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-2xl bg-[#1A140F] border-2 border-[#7C6042] shadow-inner select-none touch-none overflow-hidden ${
                        shakingInvalid ? 'ring-2 ring-red-500' : ''
                      }`}
                    >
                      {selectedPath.length >= 2 && (
                        <svg
                          viewBox="0 0 700 700"
                          className="pointer-events-none absolute inset-2.5 sm:inset-3 z-10 w-[calc(100%-20px)] h-[calc(100%-20px)] sm:w-[calc(100%-24px)] sm:h-[calc(100%-24px)]"
                        >
                          <polyline
                            fill="none"
                            stroke={currentValidation.valid ? '#22C55E' : '#F59E0B'}
                            strokeWidth="12"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity="0.78"
                            points={selectedPath
                              .map((p) => `${p.col * 100 + 50},${p.row * 100 + 50}`)
                              .join(' ')}
                          />
                        </svg>
                      )}

                      {board.map((row, r) =>
                        row.map((tile, c) => {
                          const key = `${r},${c}`;
                          const selOrder = selectedIndexMap.get(key);
                          const isSelected = selOrder !== undefined;
                          const isHinted = hintSet.has(key);
                          const isRemoving = removingIds.has(tile.id);
                          const isCursor = cursor.row === r && cursor.col === c;
                          const bMeta = tile.burning
                            ? BURNING_KIND_META[tile.burningKind ?? 'RED']
                            : null;
                          const meta = TILE_TYPE_META[tile.type];
                          const scarcityDots = getScarcityDotCount(tile.baseValue);
                          const isDropping =
                            !isRemoving &&
                            !settings.reducedMotion &&
                            dropWave > 0 &&
                            (Boolean(tile.isNew) || (tile.fallDistance ?? 0) > 0);
                          const isScrambled =
                            !isRemoving && !isDropping && !settings.reducedMotion && scrambleWave > 0;
                          const dustColor = tile.burning
                            ? '#FB923C'
                            : tile.type === 'GOLD'
                              ? '#FDE047'
                              : tile.type === 'GREEN'
                                ? '#86EFAC'
                                : tile.type === 'SAPPHIRE'
                                  ? '#93C5FD'
                                  : tile.type === 'DIAMOND'
                                    ? '#A5F3FC'
                                    : '#E7D3B0';
                          const animStyle: Record<string, string | number> = {
                            backgroundColor: isSelected
                              ? '#15803D'
                              : bMeta
                                ? bMeta.bg
                                : meta.bg,
                            borderColor: isSelected
                              ? '#86EFAC'
                              : isHinted
                                ? '#38BDF8'
                                : bMeta
                                  ? bMeta.border
                                  : meta.border,
                            color: isSelected ? '#FFFFFF' : bMeta ? bMeta.text : meta.text,
                          };
                          if (isDropping) {
                            animStyle['--bw-fall'] = Math.max(1, tile.fallDistance ?? 1);
                            animStyle['--bw-start-opacity'] = tile.isNew ? 0.2 : 0.96;
                            animStyle.animationDelay = `${c * 24 + (GRID_ROWS - 1 - r) * 14}ms`;
                          }

                          return (
                            <div
                              key={`${tile.id}-${isDropping ? `d${dropWave}` : `s${scrambleWave}`}`}
                              className="relative aspect-square"
                            >
                              <button
                                type="button"
                                data-bw-cell="1"
                                data-row={r}
                                data-col={c}
                                title={`${tile.letter} (${tile.baseValue} pt${tile.baseValue === 1 ? '' : 's'}${
                                  tile.type !== 'NORMAL' ? ` · ${meta.label}` : ''
                                })`}
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  dragActiveRef.current = true;
                                  addOrToggleTile(r, c, false);
                                  setCursor({ row: r, col: c });
                                }}
                                style={animStyle}
                                className={`relative w-full h-full rounded-lg sm:rounded-xl border-2 flex items-center justify-center font-display font-bold text-xl sm:text-2xl shadow-md transition-transform cursor-pointer ${
                                  isSelected
                                    ? 'scale-105 z-20 ring-2 ring-emerald-200'
                                    : 'hover:scale-[1.03]'
                                } ${isHinted && !isSelected ? 'ring-2 ring-sky-300 z-20' : ''} ${
                                  isCursor && !isSelected
                                    ? 'outline outline-2 outline-amber-200/70'
                                    : ''
                                } ${
                                  isRemoving
                                    ? 'bw-tile-crumble z-30'
                                    : isDropping
                                      ? 'bw-tile-drop'
                                      : isScrambled
                                        ? 'bw-tile-scramble'
                                        : 'duration-150'
                                } ${
                                  tile.burning && !isRemoving && !settings.reducedMotion
                                    ? 'animate-pulse'
                                    : ''
                                }`}
                              >
                                <span className="leading-none">{tile.letter}</span>
                                {scarcityDots > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute bottom-1 right-1 flex items-center gap-[2px]"
                                  >
                                    {Array.from({ length: scarcityDots }).map((_, dotIdx) => (
                                      <span
                                        key={dotIdx}
                                        className={`w-[5px] h-[5px] sm:w-[6px] sm:h-[6px] rounded-full border ${
                                          tile.type === 'GOLD' && !isSelected
                                            ? 'bg-amber-100 border-amber-900/80'
                                            : tile.burning && !isSelected
                                              ? 'bg-[#FDE047] border-red-950/90'
                                              : 'bg-[#FACC15] border-[#854D0E]'
                                        }`}
                                      />
                                    ))}
                                  </span>
                                )}
                                {selOrder !== undefined && (
                                  <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-amber-300 text-[#1C150F] font-mono text-[10px] font-bold flex items-center justify-center shadow">
                                    {selOrder}
                                  </span>
                                )}
                                {tile.burning && (
                                  <Flame className="w-3.5 h-3.5 absolute top-0.5 right-0.5 text-amber-200" />
                                )}
                                {tile.burning && r === GRID_ROWS - 1 && (
                                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 rounded bg-black/80 text-amber-300 font-mono text-[9px]">
                                    {tile.remainingTurns}
                                  </span>
                                )}
                                {!tile.burning && tile.type !== 'NORMAL' && (
                                  <span className="absolute top-0.5 left-1 font-mono text-[8px] font-bold opacity-85">
                                    {tile.multiplier}×
                                  </span>
                                )}
                              </button>

                              {/* Crumble-to-dust particle burst */}
                              {isRemoving && !settings.reducedMotion && (
                                <div className="pointer-events-none absolute inset-0 z-40">
                                  {DUST_PARTICLE_OFFSETS.map((pt, idx) => (
                                    <span
                                      key={idx}
                                      className="bw-dust-mote absolute left-1/2 top-1/2 rounded-full"
                                      style={
                                        {
                                          width: pt.size,
                                          height: pt.size,
                                          backgroundColor: dustColor,
                                          '--dx': `${pt.dx}px`,
                                          '--dy': `${pt.dy}px`,
                                        } as CSSProperties
                                      }
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }),
                      )}
                    </div>

                    {/* LONG BONUS WORD BAR — presented at the bottom of the board (2× points!) */}
                    <div
                      className={`mt-3 w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-colors ${
                        isCurrentWordBonus
                          ? 'bg-emerald-950/90 border-emerald-300 shadow-lg'
                          : 'bg-[#1D1610]/95 border-amber-400/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <Target className="w-4 h-4 text-amber-300 shrink-0" />
                        <span className="text-[11px] uppercase tracking-wider text-[#D9CBB0] font-semibold">
                          Bonus Word:
                        </span>
                        {bonusWord ? (
                          <div className="flex items-center gap-1 flex-wrap">
                            {bonusWord.split('').map((ch, idx) => (
                              <span
                                key={`${ch}-${idx}`}
                                className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#E8D5B5] border border-[#B89B72] text-[#2B2118] font-display font-bold text-xs shadow-sm"
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="font-mono text-sm text-[#D9CBB0]">—</span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-300/70 text-amber-200 font-mono text-[11px] font-bold shrink-0">
                        2× POINTS{isTimedMode(mode) ? ` · +${BONUS_WORD_TIME_SECONDS}s` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* RIGHT: Word Panel, Power-Ups, Actions & Legends */}
                <div className="lg:col-span-4 space-y-3.5">
                  {/* Word Panel */}
                  <div className="rounded-xl bg-[#1D1610] border border-[#6B543A]/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#B8A58B]">
                      <span>Selected Word</span>
                      <span>Min {diffCfg.minimumWordLength} letters</span>
                    </div>
                    <div className="min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#2E241B] border border-[#6B543A]/50">
                      <span className="font-display text-2xl font-bold tracking-wide text-[#FBF6EA] truncate">
                        {currentWord || '—'}
                      </span>
                      {currentWord.length > 0 && (
                        <span
                          className={`font-mono text-xs font-bold shrink-0 ${
                            currentValidation.valid ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          +{potentialScore}
                          {isTimedMode(mode) && currentValidation.valid && getExtraSecondsForWord(currentWord.length, level) > 0
                            ? ` / +${getExtraSecondsForWord(currentWord.length, level)}s`
                            : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-xs min-h-[18px]">
                      {currentWord.length === 0 ? (
                        <span className="text-[#B8A58B]">Drag or click adjacent letters.</span>
                      ) : currentValidation.valid ? (
                        <span className="text-emerald-300 font-semibold">
                          {isCurrentWordBonus
                            ? `BONUS WORD! Submit for 2× POINTS${isTimedMode(mode) ? ` & +${BONUS_WORD_TIME_SECONDS}s` : ''}!`
                            : `Valid ${activeLanguageMeta.label} word!`}
                        </span>
                      ) : (
                        <span className="text-amber-200/80">{currentValidation.reason}</span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!currentValidation.valid || gameState === 'ANIMATING'}
                        onClick={submitWord}
                        className="flex-1 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] disabled:opacity-40 text-white font-semibold text-sm cursor-pointer"
                      >
                        Submit
                      </button>
                      <button
                        type="button"
                        disabled={selectedPath.length === 0}
                        onClick={() => {
                          setSelectedPath([]);
                          setGameState('PLAYING');
                        }}
                        className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-sm font-medium cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Lex the Bookworm Scramble Mascot + Hint */}
                  <button
                    type="button"
                    onClick={handleScramble}
                    title="Click Lex the Bookworm to scramble all letter tiles"
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      deadlockDetected
                        ? 'bg-amber-700/90 border-amber-300 text-white shadow-lg'
                        : 'bg-[#2C3A26]/90 border-emerald-500/50 hover:border-amber-300 text-[#F7F1E3]'
                    }`}
                  >
                    <LexMascot
                      chomping={gameState === 'ANIMATING'}
                      worried={burningCountOnBoard >= 2}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm text-emerald-200 leading-tight">
                        Lex · Scramble Board
                      </div>
                      <div className="text-[11px] text-[#E2D6BE] leading-snug mt-0.5">
                        {deadlockDetected
                          ? 'No words left! Click Lex for a free scramble.'
                          : gameState === 'ANIMATING'
                            ? 'Nom nom! Crumbling tiles...'
                            : 'Stuck? Click Lex to shuffle tiles.'}
                      </div>
                      <div className="text-[10px] font-mono font-semibold text-amber-300 mt-1">
                        Cost:{' '}
                        {mode === 'RELAXED' || deadlockDetected
                          ? 'Free'
                          : `-${diffCfg.scramblePenalty} pts`}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={requestHint}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[#3B2E22] border border-[#8C7050]/60 hover:border-sky-300 text-xs font-medium cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4 text-sky-300" />
                    <span>Hint {activeHint ? `(${hintStep}/4)` : ''}</span>
                    <span className="text-[10px] text-[#B8A58B] font-mono">
                      · {Number.isFinite(hintsRemaining) ? `${hintsRemaining} left` : 'Unlimited'}
                    </span>
                  </button>

                  {/* Power-Ups Tray */}
                  <div className="rounded-xl bg-[#1D1610] border border-[#6B543A]/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#B8A58B]">
                      <span>Power-Ups</span>
                      <span className="font-mono text-[10px]">From Lvl 2</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {POWERUP_ORDER.map((pt) => {
                        const meta = POWERUP_META[pt];
                        const count = powerUps[pt] ?? 0;
                        return (
                          <button
                            key={pt}
                            type="button"
                            disabled={count <= 0}
                            title={`${meta.label}: ${meta.description}`}
                            onClick={() => usePowerUp(pt)}
                            className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg border text-[10px] font-mono transition-colors ${
                              count > 0
                                ? 'bg-[#3B2E22] border-amber-300/70 text-white hover:bg-[#4E3D2D] cursor-pointer'
                                : 'bg-white/5 border-white/10 text-white/35 cursor-not-allowed'
                            }`}
                          >
                            <span className="font-bold" style={{ color: count > 0 ? meta.color : undefined }}>
                              {meta.shortLabel}
                            </span>
                            <span className="text-[9px] mt-0.5">×{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Hint Banner */}
                  {activeHint && (
                    <div className="rounded-xl bg-sky-950/70 border border-sky-400/50 p-3 text-xs text-sky-100">
                      <strong className="text-sky-300">
                        {activeHint.isAuto ? 'Auto-Hint' : 'Hint'} {activeHint.level}/4:
                      </strong>{' '}
                      {activeHint.message}
                    </div>
                  )}

                  {/* Daily Challenge Objectives */}
                  {mode === 'DAILY' && dailyObjectives.length > 0 && (
                    <div className="rounded-xl bg-[#1D1610] border border-amber-400/40 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                        <span>Daily ({dailyDate})</span>
                        <span>Streak: {localStats.dailyStreak}</span>
                      </div>
                      {dailyObjectives.map((obj) => (
                        <div key={obj.id} className="text-xs flex items-center justify-between">
                          <span className={obj.completed ? 'line-through text-emerald-300' : 'text-[#E2D6BE]'}>
                            {obj.label}
                          </span>
                          <span className="font-mono text-[#D9CBB0]">
                            {Math.min(obj.progress, obj.target)}/{obj.target}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Compact Special Tiles & Hazard Legend */}
                  <div className="rounded-xl bg-[#1D1610] border border-[#6B543A]/60 p-3 text-[11px] space-y-2">
                    <div>
                      <div className="text-[#B8A58B] uppercase tracking-wider text-[10px] mb-1">
                        Special Tiles &amp; Dots
                      </div>
                      <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[#E2D6BE]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#86EFAC] border border-[#16A34A]" />
                          Green (random)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#FACC15] border border-[#CA8A04]" />
                          Gold (5+ letters)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#60A5FA] border border-[#1D4ED8]" />
                          Sapphire /
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#67E8F9] border border-[#0891B2]" />
                          Diamond (2+ G/G)
                        </span>
                      </div>
                      <div className="text-[10px] text-[#BDAE92] mt-1">
                        Yellow dots bottom-right = rarer letter, higher score.
                      </div>
                    </div>
                    <div className="border-t border-[#6B543A]/40 pt-1.5">
                      <div className="text-[#B8A58B] uppercase tracking-wider text-[10px] mb-1">
                        Burning Hazards (longer words = fewer fires)
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {(['RED', 'ORANGE', 'PURPLE'] as const).map((bk) => (
                          <span key={bk} className="inline-flex items-center gap-1 text-[#E2D6BE]">
                            <span
                              className="w-2.5 h-2.5 rounded-sm"
                              style={{ backgroundColor: BURNING_KIND_META[bk].bg }}
                            />
                            {BURNING_KIND_META[bk].tip}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* PAUSED OVERLAY */}
          {gameState === 'PAUSED' && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-xl bg-black/75 backdrop-blur-[2px] p-6">
              <h2 className="font-display text-4xl font-bold text-[#FBF6EA] mb-5">Paused</h2>
              <div className="flex flex-col gap-2.5 w-56">
                <button
                  type="button"
                  onClick={() => setGameState('PLAYING')}
                  className="py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => void startNewGame(mode, difficulty)}
                  className="py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium cursor-pointer"
                >
                  New Board
                </button>
                <button
                  type="button"
                  onClick={() => {
                    persistRun();
                    setGameState('MAIN_MENU');
                  }}
                  className="py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#E2D6BE] text-sm font-medium cursor-pointer"
                >
                  Save & Main Menu
                </button>
              </div>
            </div>
          )}

          {/* LEVEL UP OVERLAY */}
          {gameState === 'LEVEL_UP' && levelUpInfo && (
            <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-black/70 p-6">
              <div className="bg-[#3B2E22] border border-amber-300/60 rounded-2xl p-6 text-center max-w-sm w-full shadow-2xl space-y-3">
                <div className="text-xs font-mono uppercase tracking-widest text-amber-300">
                  Level Up!
                </div>
                <h3 className="font-display text-4xl font-bold text-[#FBF6EA]">
                  Level {levelUpInfo.newLevel}
                </h3>
                <div className="text-sm text-[#E2D6BE] space-y-1 font-mono">
                  <div>Score: {score.toLocaleString()}</div>
                  <div>Words: {wordsFormed}</div>
                  <div>Max Combo: {maxCombo} ({getComboMultiplier(maxCombo)}×)</div>
                </div>
                <button
                  type="button"
                  onClick={() => setGameState('PLAYING')}
                  className="mt-2 w-full py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* GAME OVER / DAILY COMPLETE */}
          {(gameState === 'GAME_OVER' || gameState === 'COMPLETED') && summary && (
            <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-black/78 p-5">
              <div className="bg-[#3B2E22] border border-amber-300/50 rounded-2xl p-6 text-center max-w-md w-full shadow-2xl">
                <h2 className="font-display text-4xl font-bold text-[#FBF6EA]">
                  {summary.completedDaily
                    ? 'Daily Complete!'
                    : summary.endReason === 'time'
                      ? 'Time Up!'
                      : 'Game Over'}
                </h2>
                {summary.isNewHighScore && (
                  <p className="text-xs font-semibold uppercase tracking-widest text-amber-300 mt-1">
                    New High Score!
                  </p>
                )}
                <div className="mt-5 grid grid-cols-2 gap-3 text-left bg-black/30 rounded-xl p-4 font-mono text-xs sm:text-sm">
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Final Score</div>
                    <div className="text-amber-300 font-bold text-lg">
                      {summary.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Level / Max Combo</div>
                    <div className="text-white font-bold text-lg">
                      {summary.levelReached} / {getComboMultiplier(summary.maxCombo)}×
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Words Formed</div>
                    <div className="text-white font-semibold">{summary.wordsFormed}</div>
                  </div>
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Longest Word</div>
                    <div className="text-emerald-300 font-semibold truncate">
                      {summary.longestWord || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Bonus Words</div>
                    <div className="text-amber-300 font-semibold">{summary.bonusWordsFound}</div>
                  </div>
                  <div>
                    <div className="text-[#B8A58B] text-[11px]">Burning Removed</div>
                    <div className="text-red-300 font-semibold">{summary.burningTilesRemoved}</div>
                  </div>
                </div>
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => void startNewGame(summary.mode, summary.difficulty)}
                    className="flex-1 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146346] text-white font-semibold text-sm cursor-pointer"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameState('MAIN_MENU')}
                    className="flex-1 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium cursor-pointer"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer hints */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D5A54] px-1">
        <span>
          <strong className="text-[#17201C]">Controls:</strong> Click/Drag · Touch Drag · Arrows +
          Enter · Backspace · H Hint · S Scramble · P Pause
        </span>
        <span>
          Auto-Hints: <strong className="text-[#17201C]">{AUTO_HINT_META[settings.autoHintMode].label}</strong> ·{' '}
          {activeLanguageMeta.sourceLabel}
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
              <h3 className="font-display text-2xl font-semibold text-[#17201C]">
                Bookworm Settings
              </h3>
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
                <div className="mb-1 font-medium">Automatic Hints</div>
                <select
                  value={settings.autoHintMode}
                  onChange={(e) => updateSetting('autoHintMode', e.target.value as AutoHintMode)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D4CEC1] bg-white"
                >
                  {(['OFF', 'SUBTLE', 'NORMAL', 'FULL'] as AutoHintMode[]).map((hm) => (
                    <option key={hm} value={hm}>
                      {AUTO_HINT_META[hm].label} — {AUTO_HINT_META[hm].description}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <div className="mb-1 font-medium">Dictionary Language (LibreOffice)</div>
                <select
                  disabled={isInActiveGame}
                  value={settings.language}
                  onChange={(e) => updateSetting('language', e.target.value as BookwormLanguage)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D4CEC1] bg-white disabled:bg-[#F1EEE7] disabled:text-[#64706A] disabled:cursor-not-allowed"
                >
                  {LANGUAGE_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {LANGUAGE_CONFIGS[c].nativeLabel} — {LANGUAGE_CONFIGS[c].sourceLabel}
                    </option>
                  ))}
                </select>
                {isInActiveGame && (
                  <p className="text-xs text-[#64706A] mt-1">
                    Language is locked during an active game. Return to the main menu to switch.
                  </p>
                )}
              </label>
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
              <div className="pt-2 space-y-2 border-t border-[#E3DDD0]">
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
                Bookworm High Scores
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 text-[#4D5A54] hover:text-[#17201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="inline-flex flex-wrap gap-1 p-1 bg-[#E9E4D8] rounded-lg">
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
                      <th className="py-2 px-3 text-right">Combo</th>
                      <th className="py-2 px-3 text-right">Lang</th>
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
                        <td className="py-2 px-3 text-right font-mono">
                          {getComboMultiplier(row.maxCombo)}×
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-xs uppercase">
                          {row.language}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {dailyEntries.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C6963] mb-2">
                  Recent Daily Completions
                </h4>
                <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden text-xs">
                  <table className="w-full">
                    <tbody className="divide-y divide-[#F0ECE2]">
                      {dailyEntries.slice(0, 5).map((d) => (
                        <tr key={`${d.date}-${d.language}`}>
                          <td className="py-2 px-3 font-mono">{d.date}</td>
                          <td className="py-2 px-3 uppercase font-mono">{d.language}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-[#0F4C35]">
                            {d.score.toLocaleString()} pts
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{d.longestWord || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C6963] mb-2">
                Classicers Cloud Top 10
              </h4>
              {cloudLeaders.length === 0 ? (
                <p className="text-xs text-[#5C6963]">No cloud Bookworm scores yet.</p>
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
                            {(row.bookwormBest ?? 0).toLocaleString()}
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

      {/* STATS & ACHIEVEMENTS MODAL */}
      {modal === 'stats' && (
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
                Statistics & Achievements
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 text-[#4D5A54] hover:text-[#17201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ['Games Played', localStats.gamesPlayed],
                ['Words Formed', localStats.totalWordsFormed],
                ['Longest Word', localStats.longestWord || '—'],
                ['Max Combo', `${getComboMultiplier(localStats.highestCombo)}×`],
                ['Bonus Words', localStats.bonusWordsFound],
                ['Burning Cleared', localStats.totalBurningRemoved],
                ['Special Tiles', localStats.totalSpecialTilesUsed],
                ['Daily Streak', `${localStats.dailyStreak}d`],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-white border border-[#E3DDD0] rounded-xl p-3">
                  <div className="text-[11px] text-[#5C6963]">{label}</div>
                  <div className="font-mono font-bold text-[#17201C] mt-0.5 truncate">{val}</div>
                </div>
              ))}
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C6963] mb-2">
                Achievements ({localStats.achievements.length}/{ACHIEVEMENTS.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ACHIEVEMENTS.map((ach) => {
                  const done = localStats.achievements.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-3 rounded-xl border text-sm ${
                        done
                          ? 'bg-emerald-50 border-emerald-300 text-[#14532D]'
                          : 'bg-white border-[#E3DDD0] text-[#5C6963]'
                      }`}
                    >
                      <div className="font-semibold flex items-center justify-between">
                        <span>{ach.title}</span>
                        <span className="text-[11px] font-mono">{done ? 'Unlocked' : 'Locked'}</span>
                      </div>
                      <p className="text-xs mt-0.5">{ach.description}</p>
                    </div>
                  );
                })}
              </div>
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
                How to Play Bookworm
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
                <strong>Crumble &amp; Refill:</strong> Submit a word and Lex eats those tiles—they
                crumble to dust while letters above drop down and new tiles fill the top.
              </li>
              <li>
                <strong>Click Lex to Scramble:</strong> Stuck? Click Lex the Bookworm to shuffle
                every tile (costs points, or free in Relaxed / deadlock).
              </li>
              <li>
                <strong>Long Bonus Word (2× Points):</strong> Shown at the bottom of the board —
                form it to earn <strong>double word score</strong>
                {isTimedMode(mode) ? ' and +10s' : ''}!
              </li>
              <li>
                <strong>Special Tiles:</strong> <strong>Green</strong> tiles appear randomly (1.5×).
                Words of <strong>5+ letters</strong> earn a <strong>Gold</strong> tile (2×). Use{' '}
                <strong>2+ Gold or Green</strong> tiles in one word to earn{' '}
                <strong>Sapphire (3×)</strong> or <strong>Diamond (5×)</strong>!
              </li>
              <li>
                <strong>Letter Scarcity Dots:</strong> Yellow dots in the bottom-right corner show
                how rare a letter is — more dots mean higher Scrabble-like points.
              </li>
              <li>
                <strong>Burning Tiles:</strong> If a red burning tile reaches the bottom and burns
                through, the library catches fire! Creating <strong>longer words</strong> spawns
                fewer red tiles.
              </li>
              <li>
                <strong>Scoring:</strong> Combines word length, letter scarcity, reward tiles, and
                your current level (plus combos up to <strong>3×</strong>).
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
