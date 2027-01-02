import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Dices,
  Lightbulb,
  Lock,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameRoom, RoomVisibility } from '../../types/game';
import { useI18n } from '../../i18n/LanguageContext';
import { recordMatchResult } from '../../lib/firestoreService';
import { UnifiedStartLobby } from '../../components/UnifiedStartLobby';
import { BonusIcon, BonusToast } from '../thinkdouble/rollchain/BonusIcon';
import { rcAudio } from '../thinkdouble/rollchain/audio';
import { MiniBoardPreview } from './components/MiniBoardPreview';
import {
  ChainBanner,
  JokerCardBadge,
  MysteryTileIcon,
  PowerDieIcon,
} from './components/EncoreIcons';
import { EncoreRulesModal } from './components/RulesModal';
import { EncoreSheetView } from './EncoreSheet';
import {
  ENCORE_COLOR_LABELS,
  ENCORE_COLORS,
  ENCORE_LEVELS,
  ENCORE_SPECIAL_LABELS,
  POWER_DIE_META,
  applyEncoreMove,
  computeEncoreScores,
  createEncoreGame,
  generateRandomBoard,
  getContiguousColorBlock,
  getEncoreHint,
  getEncoreSoloRank,
  getJokerProgressionStats,
  getLevelConfig,
  getPresetBoardForLevel,
  getRemainingXTokens,
  getRemovedXTokens,
  getSpecialDieAvailability,
  isAllDiceSharedTurn,
  passEncoreTurn,
  pickEncoreAiMove,
  undoEncoreMove,
  validateEncoreSelection,
  type EncoreColor,
  type EncoreColorDieFace,
  type EncoreHintSuggestion,
  type EncoreLevelId,
  type EncoreSelectionMode,
  type EncoreState,
} from './engine';
import {
  loadEncorePrefs,
  loadEncoreProgress,
  recordLevelCompletion,
  saveEncorePrefs,
} from './storage';

const COLOR_DIE_STYLE: Record<EncoreColorDieFace, string> = {
  green: 'bg-lime-500 border-lime-200 text-lime-950',
  yellow: 'bg-yellow-400 border-yellow-100 text-amber-950',
  blue: 'bg-sky-500 border-sky-200 text-white',
  pink: 'bg-rose-500 border-rose-200 text-white',
  orange: 'bg-orange-500 border-orange-200 text-white',
  joker: 'bg-zinc-900 border-amber-300 text-amber-300',
};

const DIFFICULTY_BADGE: Record<string, string> = {
  easy: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  medium: 'bg-amber-100 text-amber-900 border-amber-300',
  hard: 'bg-orange-100 text-orange-950 border-orange-300',
  expert: 'bg-rose-100 text-rose-950 border-rose-300',
};

const BOT_NAMES = ['Rook Bot', 'Ivory Bot', 'Brass Bot'];

function buildEncorePlayers(user: User, totalPlayers: number) {
  const myName = user.displayName?.split(' ')[0] || 'Jij';
  if (totalPlayers <= 1) return [{ id: user.uid, name: myName, isAi: false }];
  const list = [{ id: user.uid, name: myName, isAi: false }];
  for (let i = 1; i < Math.min(4, totalPlayers); i++) {
    list.push({ id: `ai-${i}`, name: BOT_NAMES[i - 1] ?? `Bot ${i}`, isAi: true });
  }
  return list;
}

interface EncoreGameProps {
  user: User;
  initialPlayers?: number;
  openRooms?: GameRoom[];
  onJoinRoom?: (roomId: string) => void;
  onCreateRoom?: (opts: { maxPlayers: number; visibility: RoomVisibility; inviteEmails?: string[] }) => void;
  creatingRoom?: boolean;
  onBack: () => void;
}

export function EncoreGame({
  user,
  initialPlayers = 2,
  openRooms = [],
  onJoinRoom,
  onCreateRoom,
  creatingRoom = false,
  onBack,
}: EncoreGameProps) {
  const { t } = useI18n();
  const initialPrefs = useMemo(() => loadEncorePrefs(), []);

  const [hasStarted, setHasStarted] = useState(false);
  const [selectedLevelId, setSelectedLevelId] = useState<EncoreLevelId>(1);
  const [playerCount, setPlayerCount] = useState<number>(Math.min(4, Math.max(1, initialPlayers)));
  const [progress, setProgress] = useState(() => loadEncoreProgress());
  const [soundEnabled, setSoundEnabled] = useState(initialPrefs.soundEnabled);
  const [reducedMotion, setReducedMotion] = useState(initialPrefs.reducedMotion);
  const [randomizeScorecard, setRandomizeScorecard] = useState(initialPrefs.randomizeScorecard);
  const [boardSeed, setBoardSeed] = useState<number>(() => Math.floor(Math.random() * 99999) + 1);
  const [showRules, setShowRules] = useState(false);
  const [newlyUnlockedLevel, setNewlyUnlockedLevel] = useState<EncoreLevelId | null>(null);

  const [state, setState] = useState<EncoreState>(() =>
    createEncoreGame({
      levelId: 1,
      players: buildEncorePlayers(user, 1),
    }),
  );
  const [selColorDieIdx, setSelColorDieIdx] = useState<number | null>(null);
  const [selNumDieIdx, setSelNumDieIdx] = useState<number | null>(null);
  const [jokerColorPick, setJokerColorPick] = useState<EncoreColor>('green');
  const [jokerNumPick, setJokerNumPick] = useState<number>(3);
  const [usingSpecial, setUsingSpecial] = useState(false);
  const [usingPower, setUsingPower] = useState(false);
  const [selectedCells, setSelectedCells] = useState<[number, number][]>([]);
  const [hintSuggestion, setHintSuggestion] = useState<EncoreHintSuggestion | null>(null);
  const [inspectPlayerIdx, setInspectPlayerIdx] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [showChainBanner, setShowChainBanner] = useState(false);
  const [showMysteryBanner, setShowMysteryBanner] = useState(false);
  const recordedRef = useRef<number | null>(null);

  // Persist user prefs
  useEffect(() => {
    saveEncorePrefs({ reducedMotion, randomizeScorecard, soundEnabled });
  }, [reducedMotion, randomizeScorecard, soundEnabled]);

  useEffect(() => {
    rcAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!hasStarted || !state.latestEvent) return;
    rcAudio.bonusUnlock();
    setShowToast(true);
    const timer = window.setTimeout(() => setShowToast(false), 2600);
    return () => window.clearTimeout(timer);
  }, [hasStarted, state.latestEvent?.id]);

  useEffect(() => {
    if (!hasStarted || !state.chainEvent) return;
    setShowChainBanner(true);
    const timer = window.setTimeout(() => setShowChainBanner(false), 4200);
    return () => window.clearTimeout(timer);
  }, [hasStarted, state.chainEvent?.count, state.chainEvent?.bonus, state.turn]);

  useEffect(() => {
    if (!hasStarted || !state.mysteryReveal) return;
    setShowMysteryBanner(true);
    const timer = window.setTimeout(() => setShowMysteryBanner(false), 3800);
    return () => window.clearTimeout(timer);
  }, [hasStarted, state.mysteryReveal?.row, state.mysteryReveal?.col, state.mysteryReveal?.reward]);

  // Clear stale hint when turn changes
  useEffect(() => {
    setHintSuggestion(null);
  }, [
    state.turn,
    state.currentPlayerIndex,
    state.pendingBombBonus,
    state.pendingFreeCrosses,
    state.pendingAnyFreeCrosses,
    state.pendingExplosionCount,
  ]);

  // AI turn automation
  const currentPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn = hasStarted && !state.gameOver && !currentPlayer.isAi;

  useEffect(() => {
    if (!hasStarted || state.gameOver || !currentPlayer.isAi) return;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.gameOver || !prev.players[prev.currentPlayerIndex].isAi) return prev;
        const mv = pickEncoreAiMove(prev);
        if (mv) {
          return applyEncoreMove(prev, mv.cells, {
            colorDieIdx: mv.colorDieIdx,
            numDieIdx: mv.numDieIdx,
            jokersUsed: mv.jokersUsed,
            usePowerDie: mv.usePowerDie,
          });
        }
        return passEncoreTurn(prev);
      });
    }, reducedMotion ? 260 : 600);
    return () => window.clearTimeout(timer);
  }, [hasStarted, state, currentPlayer.isAi, reducedMotion]);

  // Record finished match + unlock next level
  useEffect(() => {
    if (!hasStarted || !state.gameOver || recordedRef.current === state.seed) return;
    recordedRef.current = state.seed;
    rcAudio.victory();

    const myPlayer = state.players[0];
    const levelCfg = getLevelConfig(state.levelId);
    const myScores = computeEncoreScores(
      myPlayer.sheet,
      levelCfg.ruleset,
      Math.max(0, state.maxTurns - state.turn),
      myPlayer.endedByColors,
      state.board.cells,
    );
    const won =
      state.mode === 'solo'
        ? levelCfg.hasXTokens
          ? getRemainingXTokens(myPlayer.sheet) === 0
          : true
        : state.winnerIds.includes(myPlayer.id);

    const { nextProgress, unlockedLevel } = recordLevelCompletion({
      progress,
      levelId: state.levelId,
      won,
      score: levelCfg.hasXTokens ? null : myScores.total,
      xTokensRemoved: levelCfg.hasXTokens ? myScores.xTokensRemoved : null,
      turns: state.turn,
    });
    setProgress(nextProgress);
    setNewlyUnlockedLevel(unlockedLevel);

    void recordMatchResult({
      user,
      gameType: 'encore',
      mode: state.mode === 'solo' ? 'solo' : 'ai',
      difficulty: `L${state.levelId}-${levelCfg.ruleset}-${state.players.length}p`,
      opponentName:
        state.mode === 'solo'
          ? `CrossQuest L${state.levelId} Solo`
          : `${state.players.length - 1} AI Bots`,
      result: won ? 'win' : 'loss',
      scoreLabel: levelCfg.hasXTokens
        ? `CrossQuest L${state.levelId} · ${myScores.xTokensRemoved}/10 X`
        : `CrossQuest L${state.levelId} · ${myScores.total} pts`,
      encoreScore: levelCfg.hasXTokens ? myScores.xTokensRemoved : myScores.total,
    }).catch(() => {});
  }, [hasStarted, state, user, progress]);

  // Memoize preview boards for all 7 level cards
  const previewBoards = useMemo(() => {
    return ENCORE_LEVELS.map((lvl) =>
      randomizeScorecard ? generateRandomBoard(lvl.id, boardSeed) : getPresetBoardForLevel(lvl.id),
    );
  }, [randomizeScorecard, boardSeed]);

  function startMatch(
    nextCount = playerCount,
    nextLevelId: EncoreLevelId = selectedLevelId,
    nextRandom = randomizeScorecard,
    nextBoardSeed = boardSeed,
  ) {
    recordedRef.current = null;
    setNewlyUnlockedLevel(null);
    setSelColorDieIdx(null);
    setSelNumDieIdx(null);
    setUsingSpecial(false);
    setUsingPower(false);
    setSelectedCells([]);
    setHintSuggestion(null);
    setInspectPlayerIdx(null);
    setValidationError(null);
    setShowChainBanner(false);
    setShowMysteryBanner(false);
    setPlayerCount(nextCount);
    setSelectedLevelId(nextLevelId);
    setHasStarted(true);
    rcAudio.roundStart();
    setState(
      createEncoreGame({
        levelId: nextLevelId,
        players: buildEncorePlayers(user, nextCount),
        randomizeBoard: nextRandom,
        boardSeed: nextBoardSeed,
      }),
    );
  }

  const levelConfig = getLevelConfig(hasStarted ? state.levelId : selectedLevelId);
  const isV2 = levelConfig.ruleset === 'keeropkeer2';
  const isV3 = levelConfig.ruleset === 'keeropkeer3';
  const isTreasure = levelConfig.ruleset === 'treasure';

  const displayedIdx =
    inspectPlayerIdx !== null && inspectPlayerIdx < state.players.length
      ? inspectPlayerIdx
      : 0;
  const displayedPlayer = state.players[displayedIdx];
  const isInspectingOpponent = inspectPlayerIdx !== null && inspectPlayerIdx !== 0;

  const isFirstActive = state.turnOffset === 0;
  const sharedTurn = isAllDiceSharedTurn(state);
  const mySheet = state.players[0].sheet;
  const myJokerStats = getJokerProgressionStats(mySheet, levelConfig.totalJokers);
  const colorDie = selColorDieIdx !== null ? state.colorDice[selColorDieIdx] : null;
  const numDie = selNumDieIdx !== null ? state.numberDice[selNumDieIdx] : null;
  const specialStats = getSpecialDieAvailability(mySheet);
  const specialBlockedByActive =
    state.mode === 'multi' && !isFirstActive && !sharedTurn && state.specialUsedByActive;
  const powerBlockedByActive =
    state.mode === 'multi' && !isFirstActive && !sharedTurn && state.powerDieUsedByActive;
  const powerMeta = POWER_DIE_META[state.powerDie];

  const activeColor: EncoreColor | null = colorDie
    ? colorDie.face === 'joker'
      ? jokerColorPick
      : colorDie.face
    : null;
  const activeCount: number | null = numDie
    ? numDie.value === 0
      ? jokerNumPick
      : numDie.value
    : null;
  const jokersNeeded = (colorDie?.face === 'joker' ? 1 : 0) + (numDie?.value === 0 ? 1 : 0);

  const hasPendingBonus =
    state.pendingBombBonus ||
    state.pendingFreeCrosses > 0 ||
    state.pendingAnyFreeCrosses > 0 ||
    (state.pendingExplosionCount > 0 && state.pendingExplosionCols.length > 0);

  const activeMode: EncoreSelectionMode | null =
    state.pendingExplosionCount > 0 && state.pendingExplosionCols.length > 0
      ? {
          kind: 'explosionBonus',
          allowedCols: state.pendingExplosionCols,
          maxCells: Math.min(3, state.pendingExplosionCount),
        }
      : state.pendingAnyFreeCrosses > 0
        ? { kind: 'anyFreeCross' }
        : state.pendingFreeCrosses > 0
          ? { kind: 'freeCross' }
          : state.pendingBombBonus
            ? { kind: 'bomb' }
            : usingPower
              ? { kind: 'power', face: state.powerDie }
              : usingSpecial && levelConfig.hasSpecialDie
                ? state.specialDie === 'bomb'
                  ? { kind: 'bomb' }
                  : state.specialDie === 'stars'
                    ? { kind: 'stars' }
                    : state.specialDie === 'threeInRow'
                      ? { kind: 'threeInRow' }
                      : state.specialDie === 'colorBlock'
                        ? { kind: 'colorBlock' }
                        : null
                : activeColor && activeCount
                  ? { kind: 'normal', color: activeColor, count: activeCount }
                  : null;

  const commitMove = (cells: [number, number][]) => {
    if (!activeMode || !isHumanTurn || isInspectingOpponent) return;
    if (!hasPendingBonus && !usingSpecial && !usingPower && jokersNeeded > mySheet.jokersRemaining) {
      setValidationError('Niet genoeg jokers beschikbaar.');
      rcAudio.error();
      return;
    }
    const res = validateEncoreSelection(mySheet, cells, activeMode, state.board.cells);
    if (!res.valid) {
      setValidationError(res.reason ?? 'Ongeldige zet.');
      rcAudio.error();
      return;
    }
    rcAudio.dieSelect();
    setState((prev) =>
      applyEncoreMove(prev, cells, {
        colorDieIdx: selColorDieIdx,
        numDieIdx: selNumDieIdx,
        jokersUsed: !hasPendingBonus && !usingSpecial && !usingPower ? jokersNeeded : 0,
        useSpecialDie: !hasPendingBonus && usingSpecial,
        usePowerDie: !hasPendingBonus && usingPower,
        isRowBombBonus: prev.pendingBombBonus,
        isFreeCrossBonus: prev.pendingFreeCrosses > 0,
        isAnyFreeCrossBonus: prev.pendingAnyFreeCrosses > 0 && !(prev.pendingExplosionCount > 0 && prev.pendingExplosionCols.length > 0),
        isExplosionBonus: prev.pendingExplosionCount > 0 && prev.pendingExplosionCols.length > 0,
      }),
    );
    setSelectedCells([]);
    setSelColorDieIdx(null);
    setSelNumDieIdx(null);
    setUsingSpecial(false);
    setUsingPower(false);
    setHintSuggestion(null);
    setValidationError(null);
  };

  const handleCellClick = (r: number, c: number) => {
    if (!isHumanTurn || isInspectingOpponent) return;
    if (!activeMode) {
      setValidationError(`Kies eerst 1 kleur + 1 getal, of de Power Die (${powerMeta.name})!`);
      return;
    }
    setValidationError(null);

    if (activeMode.kind === 'freeCross' || activeMode.kind === 'anyFreeCross') {
      commitMove([[r, c]]);
      return;
    }

    if (activeMode.kind === 'power' && activeMode.face === 'freeze') {
      commitMove([[r, c]]);
      return;
    }

    if (activeMode.kind === 'colorBlock') {
      const block = getContiguousColorBlock(mySheet, r, c, state.board.cells);
      setSelectedCells(block);
      commitMove(block);
      return;
    }

    if (activeMode.kind === 'explosionBonus' && !activeMode.allowedCols.includes(c)) {
      setValidationError('Kies een vakje in een van de oranje gemarkeerde buurkolommen.');
      return;
    }

    const exists = selectedCells.some(([sr, sc]) => sr === r && sc === c);
    const next = exists
      ? selectedCells.filter(([sr, sc]) => !(sr === r && sc === c))
      : [...selectedCells, [r, c] as [number, number]];
    setSelectedCells(next);

    if (activeMode.kind === 'normal' && next.length === activeMode.count) {
      const check = validateEncoreSelection(mySheet, next, activeMode, state.board.cells);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige selectie.');
    }
    if (activeMode.kind === 'power' && activeMode.face === 'bomb' && next.length === 4) {
      const check = validateEncoreSelection(mySheet, next, activeMode, state.board.cells);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige 2×2 selectie.');
    }
    if (activeMode.kind === 'power' && activeMode.face === 'lightning' && next.length === 3) {
      const check = validateEncoreSelection(mySheet, next, activeMode, state.board.cells);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige Lightning selectie.');
    }
    if (activeMode.kind === 'power' && activeMode.face === 'rainbow' && next.length === 4) {
      const check = validateEncoreSelection(mySheet, next, activeMode, state.board.cells);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige Rainbow selectie.');
    }
    if (activeMode.kind === 'power' && activeMode.face === 'swap' && next.length === 3) {
      const check = validateEncoreSelection(mySheet, next, activeMode, state.board.cells);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige Swap selectie.');
    }
  };

  const handleUseHeartSpecial = () => {
    if (!isHumanTurn || specialStats.available <= 0 || specialBlockedByActive || state.specialDie !== 'heart') return;
    rcAudio.bonusUnlock();
    setState((prev) => applyEncoreMove(prev, [], { useSpecialDie: true, isHeartSpecial: true }));
    setSelectedCells([]);
    setUsingSpecial(false);
  };

  const handleRequestHint = () => {
    if (!isHumanTurn || isInspectingOpponent) return;
    const hint = getEncoreHint(state);
    if (!hint) {
      setHintSuggestion(null);
      setValidationError('Geen geldige zet beschikbaar — gebruik Passen.');
      return;
    }
    setHintSuggestion(hint);
    setValidationError(null);
    if (hint.colorDieIdx !== null) setSelColorDieIdx(hint.colorDieIdx);
    if (hint.numDieIdx !== null) setSelNumDieIdx(hint.numDieIdx);
    if (hint.jokerColorPick) setJokerColorPick(hint.jokerColorPick);
    if (hint.jokerNumPick) setJokerNumPick(hint.jokerNumPick);
    setUsingSpecial(false);
    setUsingPower(Boolean(hint.usePowerDie));
    setSelectedCells([]);
    rcAudio.dieSelect();
  };

  const handleUndo = () => {
    if (state.history.length === 0 || state.gameOver) return;
    setState((prev) => undoEncoreMove(prev));
    setSelectedCells([]);
    setHintSuggestion(null);
    setValidationError(null);
  };

  const myScores = computeEncoreScores(
    mySheet,
    levelConfig.ruleset,
    Math.max(0, state.maxTurns - state.turn),
    state.players[0].endedByColors,
    state.board.cells,
  );
  const soloRank = getEncoreSoloRank(
    isV3 ? myScores.xTokensRemoved : myScores.total,
    levelConfig.ruleset,
  );
  const completedColorsMine = ENCORE_COLORS.filter((c) => mySheet.completedColors[c] !== null).length;

  return (
    <div className="space-y-3">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1A1C1E] text-[#FAF6EC] rounded-2xl px-4 py-3 border border-[#3C4146] shadow-md">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.quickGame.back}
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-semibold leading-none tracking-tight">
                CrossQuest
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-400/40">
                L{levelConfig.id} · {levelConfig.rulesetLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {!hasStarted
                ? 'Kies een level (1–9), eventueel een willekeurig scoreblad, en start!'
                : isV3
                  ? `Ronde ${state.turn + 1} · ${getRemainingXTokens(mySheet)} X-fiches over · ${levelConfig.nameNl}`
                  : state.mode === 'solo'
                    ? `Beurt ${Math.min(state.turn + 1, state.maxTurns)}/${state.maxTurns} · ${completedColorsMine}/2 kleuren`
                    : `Ronde ${state.turn + 1} · ${sharedTurn ? 'Alle stenen vrij' : 'Actieve speler kiest eerst'} · ${completedColorsMine}/2 kleuren`}
            </p>
          </div>

          {hasStarted && state.players.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              {state.players.map((p, idx) => {
                const sc = isV3
                  ? getRemovedXTokens(p.sheet)
                  : computeEncoreScores(p.sheet, levelConfig.ruleset, 0, p.endedByColors, state.board.cells).total;
                const isTurn = idx === state.currentPlayerIndex && !state.gameOver;
                const isDisplayed = idx === displayedIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (idx === 0 || inspectPlayerIdx === idx) setInspectPlayerIdx(null);
                      else setInspectPlayerIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer transition-all ${
                      isTurn
                        ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                        : 'bg-white/5 border-white/15 text-slate-200 hover:border-white/40'
                    } ${isDisplayed && isInspectingOpponent ? 'ring-2 ring-cyan-400 border-cyan-400' : ''}`}
                    title={idx === 0 ? 'Eigen scoreblad' : `Bekijk scoreblad van ${p.name}`}
                  >
                    <span className="font-semibold truncate max-w-[80px]">{p.name}</span>
                    <span className="font-mono font-bold tabular-nums">
                      {isV3 ? `${10 - sc}X` : sc}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
            title="Spelregels"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Regels</span>
          </button>
          <button
            type="button"
            onClick={() => setReducedMotion((m) => !m)}
            aria-label="Minder animaties"
            title={reducedMotion ? 'Animaties aan' : 'Minder animaties'}
            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer border ${
              reducedMotion
                ? 'bg-amber-400/25 border-amber-400/50 text-amber-200'
                : 'bg-white/10 border-transparent hover:bg-white/15 text-slate-300'
            }`}
          >
            {reducedMotion ? 'FX Uit' : 'FX Aan'}
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label="Geluid"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {hasStarted && (
            <button
              type="button"
              onClick={() => {
                setHasStarted(false);
                setInspectPlayerIdx(null);
                setSelectedCells([]);
                setHintSuggestion(null);
              }}
              aria-label="Terug naar leveloverzicht"
              title="Levels"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Menu: 7 Selectable Levels + Randomize Scorecard + Unified Start Lobby */}
      {!hasStarted && (
        <UnifiedStartLobby
          theme="emerald"
          openRooms={openRooms}
          currentUid={user.uid}
          onJoinRoom={(id) => onJoinRoom?.(id)}
          soloMinPlayers={1}
          friendPlayerOptions={[2, 3, 4]}
          creatingRoom={creatingRoom}
          onStartSolo={() => startMatch(2, selectedLevelId, randomizeScorecard, boardSeed)}
          onCreateFriendRoom={(opts) => onCreateRoom?.(opts)}
        >
          <div className="space-y-3">
            {/* Header + Randomize Scorecard Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6A6354]">
                Kies Level (1–9)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRandomizeScorecard((prev) => !prev);
                    rcAudio.dieSelect();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${
                    randomizeScorecard
                      ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                      : 'bg-white text-[#2A312D] border-[#CFC3AA] hover:border-[#0F4C35]'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Willekeurig blad: {randomizeScorecard ? 'Aan' : 'Uit'}
                </button>
                {randomizeScorecard && (
                  <button
                    type="button"
                    onClick={() => {
                      setBoardSeed(Math.floor(Math.random() * 99999) + 1);
                      rcAudio.diceRoll();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400 bg-amber-50 text-amber-950 text-[11px] font-mono font-bold cursor-pointer hover:bg-amber-100"
                    title="Nieuw willekeurig scoreblad genereren"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    #{boardSeed}
                  </button>
                )}
              </div>
            </div>

            {/* Solo vs AI Players Count selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#5E5849] mr-1">Spelers:</span>
              {[1, 2, 3, 4].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setPlayerCount(cnt)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    playerCount === cnt
                      ? 'bg-[#1A1C1E] text-amber-300 border-amber-400'
                      : 'bg-white text-[#2A312D] border-[#CFC3AA]'
                  }`}
                >
                  {cnt === 1 ? 'Solo' : `${cnt}p (met bots)`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => startMatch(playerCount, selectedLevelId, randomizeScorecard, boardSeed)}
                className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Speel Level {selectedLevelId}
              </button>
            </div>

            {/* 7 Level Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {ENCORE_LEVELS.map((lvl, idx) => {
                const prog = progress[lvl.id];
                const isSelected = selectedLevelId === lvl.id;
                const locked = !prog.unlocked;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      rcAudio.dieSelect();
                      setSelectedLevelId(lvl.id);
                    }}
                    className={`text-left rounded-xl p-2.5 border transition-all flex flex-col gap-2 ${
                      locked
                        ? 'bg-stone-200/70 border-stone-300 text-stone-500 cursor-not-allowed opacity-75'
                        : isSelected
                          ? 'bg-[#1A1C1E] border-amber-400 text-white shadow-lg ring-2 ring-amber-400/50 cursor-pointer'
                          : 'bg-white border-[#CFC3AA] text-[#1E2420] hover:border-[#0F4C35] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                              isSelected ? 'bg-amber-400 text-slate-950' : 'bg-[#1A1C1E] text-white'
                            }`}
                          >
                            L{lvl.id}
                          </span>
                          <span className={`font-display text-sm font-bold ${isSelected ? 'text-amber-300' : ''}`}>
                            {lvl.nameNl}
                          </span>
                        </div>
                        <div className={`text-[10px] mt-0.5 font-medium ${isSelected ? 'text-slate-300' : 'text-[#6A6354]'}`}>
                          {lvl.rulesetLabel}
                        </div>
                      </div>
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                          locked
                            ? 'bg-stone-300 text-stone-600 border-stone-400'
                            : DIFFICULTY_BADGE[lvl.difficulty]
                        }`}
                      >
                        {locked ? (
                          <span className="inline-flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            Slot
                          </span>
                        ) : (
                          lvl.difficultyLabel
                        )}
                      </span>
                    </div>

                    <MiniBoardPreview board={previewBoards[idx]} />

                    <div className="flex items-center justify-between text-[10px] mt-auto pt-0.5">
                      <span className={isSelected ? 'text-slate-300' : 'text-[#5C6963]'}>
                        {prog.completed ? '✓ Voltooid' : locked ? `Voltooi L${lvl.id - 1}` : 'Speelbaar'}
                      </span>
                      <span className={`font-mono font-bold ${isSelected ? 'text-amber-300' : 'text-[#0F4C35]'}`}>
                        {lvl.hasXTokens
                          ? prog.bestXTokensRemoved !== null
                            ? `Best: ${prog.bestXTokensRemoved}/10 X`
                            : 'Doel: 10 X'
                          : prog.bestScore !== null
                            ? `Best: ${prog.bestScore} pt`
                            : '—'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </UnifiedStartLobby>
      )}

      {/* Active Game */}
      {hasStarted && (
        <div className="space-y-3">
          {/* Chain Reaction Banner */}
          {showChainBanner && state.chainEvent && (
            <ChainBanner
              count={state.chainEvent.count}
              bonus={state.chainEvent.bonus}
              summary={state.chainEvent.summary}
            />
          )}

          {/* Mystery Reveal Banner (Level 9) */}
          {showMysteryBanner && state.mysteryReveal && (
            <div className="rounded-2xl border-2 border-fuchsia-300 bg-gradient-to-r from-purple-900 via-fuchsia-800 to-indigo-900 px-4 py-2.5 text-white shadow-lg flex items-center gap-3">
              <MysteryTileIcon size="md" />
              <div>
                <div className="font-display text-sm font-black tracking-wide">{state.mysteryReveal.label}</div>
                <div className="text-xs text-fuchsia-100 font-semibold">{state.mysteryReveal.reward}</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            {/* LEFT: Dice Panel (2 color + 2 number + Power Die 3rd choice + Joker Card Badge) */}
            <div className="lg:col-span-4 space-y-2.5">
              {/* Prominent Joker Card Display */}
              <div className="flex items-center justify-between gap-2 bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-2.5 text-white">
                <JokerCardBadge
                  remaining={isV3 ? myJokerStats.available : mySheet.jokersRemaining}
                  total={isV3 ? levelConfig.totalJokers : mySheet.jokersUnlocked}
                  used={mySheet.jokersUsed}
                  locked={isV3 ? myJokerStats.locked : 0}
                />
                <div className="text-right text-[11px] leading-snug pr-1">
                  <div className="text-amber-300 font-bold">
                    {isV3 ? 'Joker-progressie' : 'Jokers over'}
                  </div>
                  <div className="text-slate-300">
                    {isV3
                      ? 'Speel vrij via sporen'
                      : 'Gebruik bij X / ? steen (+1 pt/stuk)'}
                  </div>
                </div>
              </div>

              <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3.5 space-y-3 text-[#1E2420]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold leading-none">
                      Dobbelstenen (2 + 2 + Power)
                    </h3>
                    <p className="text-[11px] text-[#5E5849] mt-0.5">
                      {state.pendingExplosionCount > 0 && state.pendingExplosionCols.length > 0
                        ? `EXPLOSIE actief! (tot ${Math.min(3, state.pendingExplosionCount)} vakjes)`
                        : state.pendingAnyFreeCrosses > 0
                          ? 'VRIJ KRUISJE (overal)!'
                          : state.pendingFreeCrosses > 0
                            ? 'GRATIS KRUISJE actief!'
                            : state.pendingBombBonus
                              ? 'GRATIS BOM actief!'
                              : isHumanTurn
                                ? 'Jouw beurt'
                                : `${currentPlayer.name} denkt...`}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1A1C1E] text-amber-300">
                    {levelConfig.nameNl}
                  </span>
                </div>

                <p className="text-xs font-medium bg-white/85 rounded-xl px-2.5 py-2 border border-[#E2D8C5]">
                  {validationError ? (
                    <span className="text-red-700 font-bold">{validationError}</span>
                  ) : hintSuggestion ? (
                    <span className="text-cyan-900 font-semibold">{hintSuggestion.reason}</span>
                  ) : (
                    state.lastMessage
                  )}
                </p>

                {/* Color Dice (2) */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">
                    1. Kleur (2 stenen — kies 1)
                  </div>
                  <div className="flex gap-2">
                    {state.colorDice.map((d, i) => {
                      const disabled =
                        !isHumanTurn ||
                        hasPendingBonus ||
                        (!isFirstActive && !sharedTurn && d.usedByActive);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            rcAudio.dieSelect();
                            setUsingSpecial(false);
                            setUsingPower(false);
                            setSelectedCells([]);
                            setSelColorDieIdx((p) => (p === i ? null : i));
                          }}
                          className={`flex-1 h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center shadow-sm transition-all ${
                            COLOR_DIE_STYLE[d.face]
                          } ${
                            disabled
                              ? 'opacity-30 line-through cursor-default'
                              : selColorDieIdx === i && !usingSpecial && !usingPower
                                ? 'ring-3 ring-amber-400 scale-105 cursor-pointer'
                                : 'opacity-95 hover:opacity-100 cursor-pointer'
                          }`}
                        >
                          {d.face === 'joker' ? 'Joker (X)' : ENCORE_COLOR_LABELS[d.face]}
                        </button>
                      );
                    })}
                  </div>
                  {colorDie?.face === 'joker' && !usingSpecial && !usingPower && isHumanTurn && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {ENCORE_COLORS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => {
                            setJokerColorPick(col);
                            setSelectedCells([]);
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                            COLOR_DIE_STYLE[col]
                          } ${jokerColorPick === col ? 'ring-2 ring-black' : 'opacity-70'}`}
                        >
                          {ENCORE_COLOR_LABELS[col]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Number Dice (2) */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">
                    2. Aantal (2 stenen — kies 1)
                  </div>
                  <div className="flex gap-2">
                    {state.numberDice.map((d, i) => {
                      const disabled =
                        !isHumanTurn ||
                        hasPendingBonus ||
                        (!isFirstActive && !sharedTurn && d.usedByActive);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            rcAudio.dieSelect();
                            setUsingSpecial(false);
                            setUsingPower(false);
                            setSelectedCells([]);
                            setSelNumDieIdx((p) => (p === i ? null : i));
                          }}
                          className={`flex-1 h-12 rounded-xl border-2 font-mono text-lg font-black flex items-center justify-center shadow-sm transition-all ${
                            disabled
                              ? 'bg-zinc-400 border-zinc-400 text-zinc-700 opacity-35 line-through cursor-default'
                              : selNumDieIdx === i && !usingSpecial && !usingPower
                                ? 'bg-[#0F4C35] border-amber-400 text-white ring-3 ring-amber-400 scale-105 cursor-pointer'
                                : 'bg-zinc-900 border-zinc-600 text-white hover:bg-zinc-800 cursor-pointer'
                          }`}
                        >
                          {d.value === 0 ? '?' : d.value}
                        </button>
                      );
                    })}
                  </div>
                  {numDie?.value === 0 && !usingSpecial && !usingPower && isHumanTurn && (
                    <div className="flex gap-1 pt-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setJokerNumPick(n);
                            setSelectedCells([]);
                          }}
                          className={`flex-1 py-1 rounded-md border font-mono text-xs font-black cursor-pointer ${
                            jokerNumPick === n
                              ? 'bg-amber-400 border-amber-700 text-slate-950'
                              : 'bg-white border-zinc-300'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Power Die — NEW 3RD CHOICE OPTION (ALL LEVELS from Level 1!) */}
                <div className="pt-2 border-t border-[#DED4C1] space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-violet-900 flex items-center justify-between">
                    <span>3. Power Die (vrije kleurkeuze!)</span>
                    <span className="text-violet-700">{powerMeta.targetCountLabel}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!isHumanTurn || hasPendingBonus || powerBlockedByActive}
                    onClick={() => {
                      rcAudio.dieSelect();
                      setUsingSpecial(false);
                      setSelColorDieIdx(null);
                      setSelNumDieIdx(null);
                      setSelectedCells([]);
                      setValidationError(null);
                      setUsingPower((p) => !p);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border-2 text-left transition-all ${
                      usingPower
                        ? 'bg-violet-900 border-amber-400 text-white ring-3 ring-amber-400/70 scale-[1.01] cursor-pointer shadow-lg'
                        : powerBlockedByActive
                          ? 'bg-zinc-200 border-zinc-300 text-zinc-500 opacity-50 cursor-default'
                          : isHumanTurn && !hasPendingBonus
                            ? 'bg-gradient-to-r from-violet-100 via-fuchsia-50 to-amber-50 border-violet-400 text-violet-950 cursor-pointer hover:brightness-95'
                            : 'bg-zinc-200 border-zinc-300 text-zinc-500 cursor-default'
                    }`}
                  >
                    <PowerDieIcon face={state.powerDie} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-display font-black leading-tight flex items-center justify-between gap-2">
                        <span>{powerMeta.name}</span>
                        {usingPower && (
                          <span className="text-[10px] font-mono bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded font-black">
                            ACTIEF
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] leading-snug mt-0.5 ${usingPower ? 'text-violet-100' : 'text-violet-800'}`}>
                        {powerBlockedByActive ? 'Al gebruikt door actieve speler' : powerMeta.shortRule}
                      </div>
                    </div>
                  </button>

                  {usingPower && isHumanTurn && (
                    <div className="rounded-xl bg-violet-950 text-violet-100 border border-violet-400/50 p-2.5 text-[11px] space-y-1">
                      <div className="font-bold text-amber-300">Actie — {powerMeta.name}:</div>
                      <p className="leading-snug">{powerMeta.detailRule}</p>
                      <div className="flex items-center justify-between pt-1 text-[10.5px] font-mono text-violet-200 border-t border-white/10">
                        <span>Gekozen: {selectedCells.length}</span>
                        <span>
                          Kleuren: {new Set(selectedCells.map(([r, c]) => state.board.cells[r][c].color)).size}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Extra Special Die (Levels 3–4 ONLY) */}
                {levelConfig.hasSpecialDie && (
                  <div className="pt-2 border-t border-[#DED4C1]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354] mb-1.5 flex justify-between">
                      <span>Extra speciale steen</span>
                      <span className="text-amber-700">
                        {specialStats.available} klaar · {specialStats.used} gebr · {specialStats.earned}/{levelConfig.maxSpecialDice}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={
                        !isHumanTurn ||
                        specialStats.available <= 0 ||
                        specialBlockedByActive ||
                        state.pendingBombBonus
                      }
                      onClick={() => {
                        if (state.specialDie === 'heart') {
                          handleUseHeartSpecial();
                          return;
                        }
                        setSelectedCells([]);
                        setUsingSpecial((p) => !p);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 text-left transition-all ${
                        usingSpecial
                          ? 'bg-amber-300 border-amber-700 text-slate-950 ring-2 ring-amber-500 cursor-pointer'
                          : specialStats.available > 0 && !specialBlockedByActive && isHumanTurn
                            ? 'bg-gradient-to-r from-amber-100 to-orange-100 border-amber-500 text-amber-950 cursor-pointer hover:brightness-95'
                            : 'bg-zinc-200 border-zinc-300 text-zinc-500 cursor-default'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <BonusIcon
                          kind={state.specialDie === 'stars' ? 'star' : state.specialDie}
                          size="md"
                        />
                        <div>
                          <div className="text-xs font-black">
                            {ENCORE_SPECIAL_LABELS[state.specialDie]}
                          </div>
                          <div className="text-[10px] opacity-80">
                            {specialBlockedByActive
                              ? 'Al gebruikt door actieve speler'
                              : state.specialDie === 'heart'
                                ? 'Direct +1 kolombonus-hart'
                                : state.specialDie === 'bomb'
                                  ? 'Klik tot 4 vakjes (2×2)'
                                  : state.specialDie === 'colorBlock'
                                    ? 'Klik 1 vakje in een blok'
                                    : 'Selecteer vakjes en bevestig'}
                          </div>
                        </div>
                      </div>
                      <Dices className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                )}

                {/* Pass Combo Display (Levels 5–7 ONLY) */}
                {isV3 && state.passCombo && (
                  <div className="pt-2 border-t border-[#DED4C1] flex items-center justify-between text-xs">
                    <span className="text-[11px] font-bold text-[#5E5849]">Pass-dobbelstenen:</span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${COLOR_DIE_STYLE[state.passCombo.color]}`}>
                        {ENCORE_COLOR_LABELS[state.passCombo.color]}
                      </span>
                      <span className="px-2 py-0.5 rounded border border-zinc-500 bg-zinc-900 text-white font-mono text-xs font-black">
                        {state.passCombo.number}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: 7×15 Interactive Score Sheet */}
            <div className="lg:col-span-8 space-y-2">
              {isInspectingOpponent && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cyan-950/90 border border-cyan-400/50 text-cyan-100 text-xs">
                  <span>
                    Scoreblad van <strong>{displayedPlayer.name}</strong> (alleen-lezen)
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectPlayerIdx(null)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-semibold hover:bg-cyan-300 cursor-pointer"
                  >
                    Terug naar {state.players[0].name}
                  </button>
                </div>
              )}
              <EncoreSheetView
                levelId={state.levelId}
                board={state.board}
                sheet={displayedPlayer.sheet}
                selectedCells={isInspectingOpponent ? [] : selectedCells}
                hintCells={isInspectingOpponent ? [] : hintSuggestion?.cells ?? []}
                claimedColsFirst={state.claimedColsFirst}
                claimedColorsFirst={state.claimedColorsFirst}
                claimedRowsFirst={state.claimedRowsFirst}
                highlightCols={isInspectingOpponent ? [] : state.pendingExplosionCols}
                passCombo={state.passCombo}
                lastAnimation={state.lastAnimation}
                reducedMotion={reducedMotion}
                turnsUsed={state.turn}
                maxTurns={state.maxTurns}
                readOnly={isInspectingOpponent || !isHumanTurn}
                endedByColors={displayedPlayer.endedByColors}
                onCellClick={handleCellClick}
              />
            </div>
          </div>

          {/* Bottom Control Bar: Confirm, Undo, Pass, Hint, Rules */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1A1C1E] border border-[#3C4146] rounded-2xl px-4 py-2.5 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  !isHumanTurn ||
                  isInspectingOpponent ||
                  selectedCells.length === 0 ||
                  !activeMode ||
                  activeMode.kind === 'colorBlock'
                }
                onClick={() => commitMove(selectedCells)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <CheckCircle2 className="w-4 h-4" />
                Bevestig {selectedCells.length > 0 ? `(${selectedCells.length})` : ''}
              </button>
              <button
                type="button"
                disabled={state.history.length === 0 || state.gameOver}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Ongedaan maken
              </button>
              <button
                type="button"
                disabled={!isHumanTurn || state.gameOver}
                onClick={() => {
                  setSelectedCells([]);
                  setSelColorDieIdx(null);
                  setSelNumDieIdx(null);
                  setUsingSpecial(false);
                  setUsingPower(false);
                  setHintSuggestion(null);
                  setState((p) => passEncoreTurn(p));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Passen
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!isHumanTurn || isInspectingOpponent}
                onClick={handleRequestHint}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/50 hover:bg-cyan-500/30 text-cyan-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Hint
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Spelregels
              </button>
            </div>
          </div>
        </div>
      )}

      {hasStarted && showToast && state.latestEvent && (
        <BonusToast
          icon={state.latestEvent.icon}
          label={state.latestEvent.label}
          detail={state.latestEvent.detail}
        />
      )}

      {showRules && (
        <EncoreRulesModal
          activeRuleset={levelConfig.ruleset}
          onClose={() => setShowRules(false)}
        />
      )}

      {/* Level Complete / Game Over Modal */}
      {hasStarted && state.gameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Level {state.levelId} · {levelConfig.nameNl}
                </h2>
                <p className="text-xs text-[#5E5849]">
                  {isV3
                    ? `${myScores.xTokensRemoved}/10 X-fiches verwijderd`
                    : `${myScores.total} pt`}
                  {` · ${soloRank.label} (${'★'.repeat(soloRank.stars)})`}
                </p>
              </div>
            </div>

            {newlyUnlockedLevel && (
              <div className="rounded-xl bg-emerald-100 border border-emerald-400 px-3 py-2 text-xs font-bold text-emerald-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                Level {newlyUnlockedLevel} ({getLevelConfig(newlyUnlockedLevel).nameNl}) vrijgespeeld!
              </div>
            )}

            {state.players.length > 1 && (
              <div className="space-y-1.5">
                {[...state.players]
                  .sort((a, b) => {
                    if (isV3) return getRemovedXTokens(b.sheet) - getRemovedXTokens(a.sheet);
                    return (
                      computeEncoreScores(b.sheet, levelConfig.ruleset, Math.max(0, state.maxTurns - state.turn), b.endedByColors, state.board.cells).total -
                      computeEncoreScores(a.sheet, levelConfig.ruleset, Math.max(0, state.maxTurns - state.turn), a.endedByColors, state.board.cells).total
                    );
                  })
                  .map((p, idx) => {
                    const tot = isV3
                      ? getRemovedXTokens(p.sheet)
                      : computeEncoreScores(p.sheet, levelConfig.ruleset, Math.max(0, state.maxTurns - state.turn), p.endedByColors, state.board.cells).total;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border text-sm ${
                          idx === 0 ? 'bg-amber-50 border-amber-300 font-semibold' : 'bg-white border-[#E4DAC7]'
                        }`}
                      >
                        <span>
                          #{idx + 1} {p.name}
                        </span>
                        <span className="font-mono font-bold">
                          {isV3 ? `${tot}/10 X` : `${tot} pt`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}

            {!isV3 && (
              <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-white rounded-xl p-3 border border-[#E4DAC7]">
                <span>Kleuren: {myScores.colors}</span>
                <span>
                  {isV2 || isTreasure ? 'Kolommen+Rijen' : 'Kolommen'}: {myScores.cols + myScores.rows}
                </span>
                {isV2 && <span>Harten: +{myScores.hearts}</span>}
                {isTreasure && (
                  <>
                    <span className="text-amber-700">Schatten: +{myScores.treasurePoints}</span>
                    {myScores.treasureSetBonus > 0 && (
                      <span className="text-amber-700 font-bold">Schattenset: +{myScores.treasureSetBonus}</span>
                    )}
                    <span className="text-orange-700">Chain Bonus: +{myScores.chainBonusPoints}</span>
                    {levelConfig.hasComboMultiplier && (
                      <span className="text-rose-700">Combo Bonus: +{myScores.comboBonusPoints}</span>
                    )}
                    {levelConfig.hasMysteryTiles && (
                      <span className="text-purple-700">Mysterie: +{myScores.mysteryBonusPoints}</span>
                    )}
                  </>
                )}
                <span>Jokers: +{myScores.jokers}</span>
                {isV2 && <span>Speciale stenen: +{myScores.unusedSpecial}</span>}
                {isV2 && myScores.earlyBonus > 0 && (
                  <span className="text-emerald-700">Snelle finish: +{myScores.earlyBonus}</span>
                )}
                <span className="text-red-700">Sterren: {myScores.starPenalty}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setHasStarted(false);
                  setInspectPlayerIdx(null);
                  setSelectedCells([]);
                }}
                className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm cursor-pointer"
              >
                Levels
              </button>
              <button
                type="button"
                onClick={() => startMatch(playerCount, state.levelId, randomizeScorecard, boardSeed)}
                className="px-4 py-2 rounded-lg border border-[#0F4C35]/40 text-sm font-medium text-[#0F4C35] hover:bg-[#0F4C35]/5 cursor-pointer"
              >
                Opnieuw
              </button>
              {state.levelId < 9 && progress[(state.levelId + 1) as EncoreLevelId].unlocked && (
                <button
                  type="button"
                  onClick={() =>
                    startMatch(
                      playerCount,
                      (state.levelId + 1) as EncoreLevelId,
                      randomizeScorecard,
                      Math.floor(Math.random() * 99999) + 1,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
                >
                  Volgend level (L{state.levelId + 1})
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
