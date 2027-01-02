import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bot,
  Dices,
  Lightbulb,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Settings,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GameRoom, RoomVisibility, YahtzeeState } from '../../types/game';
import { useI18n } from '../../i18n/LanguageContext';
import { recordMatchResult } from '../../lib/firestoreService';
import { UnifiedStartLobby } from '../../components/UnifiedStartLobby';
import { ActionBarGraphic, BonusIcon, BonusToast, type BonusIconKind } from './rollchain/BonusIcon';
import { DiceCup3D } from './rollchain/DiceCup3D';
import { ScoreSheet } from './rollchain/ScoreSheet';
import { rcAudio } from './rollchain/audio';
import { PrettyGameView } from './variants/thinkfirstdobble/ThinkFirstDobbleGameView';
import { Clever3GameView } from './variants/doubletrouble/DoubleTroubleGameView';
import { Clever4EverGameView } from './variants/doubledutch/DoubleDutchGameView';
import {
  applyFreeBonusMove,
  applySilverExtraMove,
  cancelExtraDiePhase,
  cancelReturnDie,
  canPassCurrentPhase,
  canRollNext,
  canUseExtraDieNow,
  commitDieMove,
  computeAreaScores,
  continueAfterActive,
  continueAfterPassive,
  createInitialGame,
  getActiveDice,
  getCurrentControlPlayerIndex,
  getFreeBonusTargets,
  getPassiveOfferPool,
  getPendingExtraPlayerIndices,
  getRemainingExtraDice,
  getSilverExtraTargets,
  getTrayDice,
  getValidTargetsForDie,
  hasAnyValidPassiveMove,
  pickBestMoveForAi,
  returnDieFromTray,
  rollDice,
  shouldAiReroll,
  skipFreeBonus,
  skipPassive,
  skipSilverExtra,
  startExtraDiePhase,
  startReturnDiePhase,
  stopTurnEarly,
} from './rollchain/engine';
import { computeHintSuggestion } from './rollchain/hints';
import { loadLocalHighScore, loadSettings, saveLocalHighScore, saveSettings } from './rollchain/storage';
import {
  CLEVER_COLOR_LABELS,
  getAvailableActions,
  getRoundsForPlayerCount,
  getSoloRank,
  type AnimationSpeed,
  type CleverColor,
  type CleverMode,
  type CleverSettings,
  type CleverState,
  type CleverTarget,
  type HintLevel,
} from './rollchain/types';

interface YahtzeeGameProps {
  user: User;
  mode: 'ai' | 'room';
  aiPlayerCount?: number;
  room?: GameRoom<YahtzeeState> | null;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
  openRooms?: GameRoom[];
  onJoinRoom?: (roomId: string) => void;
  onCreateRoom?: (opts: { maxPlayers: number; visibility: RoomVisibility; inviteEmails?: string[] }) => void;
  creatingRoom?: boolean;
}

const CHIP_STYLE: Record<CleverColor, string> = {
  silver: 'bg-slate-300 text-slate-950 border-slate-500',
  yellow: 'bg-amber-400 text-amber-950 border-amber-600',
  blue: 'bg-blue-600 text-white border-blue-800',
  green: 'bg-emerald-600 text-white border-emerald-800',
  pink: 'bg-pink-500 text-white border-pink-700',
  white: 'bg-[#FAF8F4] text-slate-900 border-slate-400',
};

const BOT_NAMES = ['Rook Bot', 'Ivory Bot', 'Brass Bot'];

type GameVariant = 'pretty' | 'dobbel' | 'clever3' | 'clever4ever';

const VARIANT_META: { id: GameVariant; title: string; subtitle: string; dots: string[] }[] = [
  { id: 'pretty', title: 'Think First Dobble', subtitle: 'Geel · Blauw · Groen · Oranje · Paars', dots: ['bg-amber-400', 'bg-blue-500', 'bg-emerald-500', 'bg-orange-400', 'bg-purple-500'] },
  { id: 'dobbel', title: 'Dobble ^2', subtitle: 'Zilver · Geel · Blauw · Groen · Roze', dots: ['bg-slate-300', 'bg-amber-400', 'bg-blue-500', 'bg-emerald-500', 'bg-pink-400'] },
  { id: 'clever3', title: 'Double Trouble', subtitle: 'Geel · Turquoise · Blauw · Bruin · Roze', dots: ['bg-amber-400', 'bg-cyan-400', 'bg-indigo-500', 'bg-amber-700', 'bg-pink-400'] },
  { id: 'clever4ever', title: 'Double Dutch', subtitle: 'Geel · Blauw · Grijs · Groen · Roze', dots: ['bg-amber-400', 'bg-sky-500', 'bg-zinc-400', 'bg-emerald-500', 'bg-pink-400'] },
];

function inferEventIcon(label: string, detail: string): BonusIconKind {
  const txt = `${label} ${detail}`.toLowerCase();
  if (txt.includes('uil') || txt.includes('owl') || txt.includes('vos') || txt.includes('fox')) return 'fox';
  if (txt.includes('opnieuw') || txt.includes('reroll')) return 'reroll';
  if (txt.includes('terug')) return 'returnDie';
  if (txt.includes('extra')) return 'extraDie';
  if (txt.includes('zilver')) return 'freeSilver';
  if (txt.includes('geel')) return 'freeYellow';
  if (txt.includes('blauw')) return 'freeBlue';
  if (txt.includes('groen')) return 'freeGreen';
  if (txt.includes('roze')) return 'freePink';
  if (txt.includes('kleur')) return 'chooseColor';
  return 'points';
}

function buildPlayers(user: User, mode: CleverMode, totalPlayers: number) {
  const myName = user.displayName?.split(' ')[0] || 'Jij';
  if (mode === 'solo' || totalPlayers <= 1) {
    return [{ id: user.uid, name: myName, isAi: false }];
  }
  const clamped = Math.min(4, Math.max(2, totalPlayers));
  const list = [{ id: user.uid, name: myName, isAi: false }];
  for (let i = 1; i < clamped; i++) {
    list.push({ id: `ai-${i}`, name: BOT_NAMES[i - 1] ?? `Bot ${i}`, isAi: true });
  }
  return list;
}

export function YahtzeeGame({
  user,
  aiPlayerCount = 2,
  onBack,
  openRooms = [],
  onJoinRoom,
  onCreateRoom,
  creatingRoom = false,
}: YahtzeeGameProps) {
  const { t } = useI18n();
  const initialCount = Math.min(4, Math.max(1, aiPlayerCount));
  const [hasStarted, setHasStarted] = useState(false);
  const [variant, setVariant] = useState<GameVariant>('dobbel');
  const [variantResetSignal, setVariantResetSignal] = useState(0);
  const [variantStatus, setVariantStatus] = useState('');
  const [settings, setSettings] = useState<CleverSettings>(() => loadSettings());
  const [playerCount, setPlayerCount] = useState<number>(initialCount);
  const [state, setState] = useState<CleverState>(() =>
    createInitialGame({
      mode: initialCount > 1 ? 'classic' : 'solo',
      players: buildPlayers(user, initialCount > 1 ? 'classic' : 'solo', initialCount),
    }),
  );
  const [rollTrigger, setRollTrigger] = useState(0);
  const [isRollAnimating, setIsRollAnimating] = useState(false);
  const [selectedDieId, setSelectedDieId] = useState<number | null>(null);
  const [pendingExtraDieId, setPendingExtraDieId] = useState<number | null>(null);
  const [extraDieConfirmed, setExtraDieConfirmed] = useState(false);
  const [inspectPlayerIdx, setInspectPlayerIdx] = useState<number | null>(null);
  const [idleSeconds, setIdleSeconds] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showEventBadge, setShowEventBadge] = useState(false);
  const [localBest, setLocalBest] = useState(() => loadLocalHighScore());
  const recordedGameRef = useRef<number | null>(null);
  const aiTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.phase !== 'extraDie') {
      setPendingExtraDieId(null);
      setExtraDieConfirmed(false);
    }
  }, [state.phase, state.activePlayerIndex, state.passivePlayerIndex]);

  useEffect(() => {
    rcAudio.setEnabled(settings.soundEnabled);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    setIdleSeconds(0);
  }, [state.phase, state.rollsUsedThisTurn, state.round, state.activePlayerIndex, state.passivePlayerIndex, selectedDieId]);

  useEffect(() => {
    if (!hasStarted || isRollAnimating || state.phase === 'gameOver' || settings.hintLevel === 'off') return;
    const id = window.setInterval(() => setIdleSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isRollAnimating, state.phase, settings.hintLevel]);

  useEffect(() => {
    if (!hasStarted || variant !== 'dobbel' || !state.latestEvent) return;
    rcAudio.bonusUnlock();
    setShowEventBadge(true);
    const t = window.setTimeout(() => setShowEventBadge(false), 2600);
    return () => window.clearTimeout(t);
  }, [hasStarted, variant, state.latestEvent?.id]);

  useEffect(() => {
    if (!hasStarted || variant !== 'dobbel' || state.phase !== 'gameOver' || recordedGameRef.current === state.seed) return;
    recordedGameRef.current = state.seed;
    rcAudio.victory();
    const myPlayer = state.players[0];
    const myScore = computeAreaScores(myPlayer.sheet).total;
    setLocalBest(saveLocalHighScore(myScore));
    const won = state.winnerIds.includes(myPlayer.id);
    void recordMatchResult({
      user,
      gameType: 'yahtzee',
      mode: state.mode === 'classic' ? 'ai' : 'solo',
      difficulty: `${state.players.length}p-${state.maxRounds}r`,
      opponentName: state.mode === 'solo' ? 'Think Double Solo' : `${state.players.length - 1} AI Bots`,
      result: state.mode === 'solo' ? 'win' : won ? 'win' : 'loss',
      scoreLabel: `${myScore} pts · ${state.maxRounds} ronden`,
      yahtzeeScore: Math.min(1575, Math.max(0, myScore)),
    }).catch(() => {});
  }, [state, user]);

  const viewingIdx = getCurrentControlPlayerIndex(state);
  const viewingPlayer = state.players[viewingIdx];
  const displayedIdx = inspectPlayerIdx !== null && inspectPlayerIdx < state.players.length ? inspectPlayerIdx : viewingIdx;
  const displayedPlayer = state.players[displayedIdx];
  const isInspectingOpponent = inspectPlayerIdx !== null && inspectPlayerIdx !== viewingIdx;
  const isHumanTurn = hasStarted && !viewingPlayer.isAi && state.phase !== 'gameOver';

  // AI automation (handles silverExtras, freeBonus, passiveOffer, postActive, postPassive, active rolls + reroll)
  useEffect(() => {
    if (!hasStarted || variant !== 'dobbel' || state.phase === 'gameOver' || isRollAnimating || !viewingPlayer.isAi) return;
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    aiTimerRef.current = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase === 'gameOver') return prev;
        const pIdx = getCurrentControlPlayerIndex(prev);
        if (!prev.players[pIdx].isAi) return prev;
        if (prev.phase === 'readyToRoll') return rollDice(prev);
        if (prev.phase === 'silverExtras') {
          const ts = getSilverExtraTargets(prev);
          if (ts.length === 0) return skipSilverExtra(prev);
          return applySilverExtraMove(prev, [...ts].sort((a, b) => b.scoreGain - a.scoreGain)[0]);
        }
        if (prev.phase === 'freeBonus') {
          const fts = getFreeBonusTargets(prev);
          if (fts.length === 0) return skipFreeBonus(prev);
          return applyFreeBonusMove(prev, [...fts].sort((a, b) => b.scoreGain - a.scoreGain)[0]);
        }
        if (prev.phase === 'postActive') {
          if (canUseExtraDieNow(prev)) {
            const extraState = startExtraDiePhase(prev);
            const mv = pickBestMoveForAi(extraState);
            if (mv && mv.target.scoreGain > 0) {
              return commitDieMove(extraState, mv.dieId, mv.target);
            }
          }
          return continueAfterActive(prev, true);
        }
        if (prev.phase === 'postPassive') {
          if (canUseExtraDieNow(prev)) {
            const extraState = startExtraDiePhase(prev);
            const mv = pickBestMoveForAi(extraState);
            if (mv && mv.target.scoreGain > 0) {
              return commitDieMove(extraState, mv.dieId, mv.target);
            }
          }
          return continueAfterPassive(prev);
        }
        if (prev.phase === 'selectDie' || prev.phase === 'passiveOffer' || prev.phase === 'extraDie') {
          if (prev.phase === 'selectDie' && shouldAiReroll(prev)) {
            return rollDice(prev, true);
          }
          const mv = pickBestMoveForAi(prev);
          if (mv) return commitDieMove(prev, mv.dieId, mv.target);
          if (prev.phase === 'passiveOffer') return skipPassive(prev);
          if (prev.rollsLeft > 0) return rollDice(prev);
          return stopTurnEarly(prev);
        }
        return prev;
      });
    }, 580);
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [hasStarted, variant, state, isRollAnimating, viewingPlayer.isAi]);

  const activeDice = useMemo(() => getActiveDice(state), [state]);
  const chosenDiceThisTurn = useMemo(
    () => state.dice.filter((d) => state.usedDiceIdsThisTurn.includes(d.id)),
    [state.dice, state.usedDiceIdsThisTurn],
  );
  const trayDice = useMemo(() => getTrayDice(state), [state]);
  const passivePool = useMemo(() => getPassiveOfferPool(state), [state]);
  const opponentThrownDice = useMemo(
    () => (state.phase === 'passiveOffer' || state.phase === 'postPassive' ? passivePool.opponentDice : []),
    [state.phase, passivePool.opponentDice],
  );
  const pendingExtraIndices = useMemo(() => getPendingExtraPlayerIndices(state), [state]);
  const remainingExtraDice = useMemo(
    () => getRemainingExtraDice(state, viewingIdx),
    [state, viewingIdx],
  );
  const selectableDice = useMemo(() => {
    if (state.phase === 'returnDie') return trayDice;
    if (state.phase === 'passiveOffer') return passivePool.dice;
    if (state.phase === 'extraDie') {
      return remainingExtraDice;
    }
    return activeDice;
  }, [state.phase, activeDice, trayDice, passivePool.dice, remainingExtraDice]);

  const selectedDie = useMemo(
    () => selectableDice.find((d) => d.id === selectedDieId) ?? null,
    [selectableDice, selectedDieId],
  );
  const pendingExtraDie = useMemo(
    () => (pendingExtraDieId !== null ? state.dice.find((d) => d.id === pendingExtraDieId) ?? null : null),
    [pendingExtraDieId, state.dice],
  );
  const pendingExtraDieTargets = useMemo(
    () =>
      pendingExtraDie
        ? getValidTargetsForDie(viewingPlayer.sheet, pendingExtraDie, state.dice)
        : [],
    [pendingExtraDie, viewingPlayer.sheet, state.dice],
  );
  const canPassNow = useMemo(() => canPassCurrentPhase(state), [state]);
  const canRollNow = isHumanTurn && !isRollAnimating && canRollNext(state);
  const canExtraNow = isHumanTurn && !isRollAnimating && canUseExtraDieNow(state);
  const passiveHasValidMove = useMemo(() => hasAnyValidPassiveMove(state), [state]);

  const targetKey = (t: CleverTarget) =>
    `${t.area}:${t.silverRow ?? ''}:${t.row ?? ''}:${t.col ?? ''}:${t.slotIndex ?? ''}`;

  const { validTargets, targetDieMap } = useMemo(() => {
    const map = new Map<string, number>();
    if (!isHumanTurn || isRollAnimating) return { validTargets: [] as CleverTarget[], targetDieMap: map };
    if (state.phase === 'silverExtras') {
      return { validTargets: getSilverExtraTargets(state), targetDieMap: map };
    }
    if (state.phase === 'freeBonus') {
      return { validTargets: getFreeBonusTargets(state), targetDieMap: map };
    }
    if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer' && state.phase !== 'extraDie') {
      return { validTargets: [] as CleverTarget[], targetDieMap: map };
    }
    if (state.phase === 'extraDie') {
      if (!extraDieConfirmed || !selectedDie) {
        return { validTargets: [] as CleverTarget[], targetDieMap: map };
      }
      const ts = getValidTargetsForDie(viewingPlayer.sheet, selectedDie, state.dice);
      for (const t of ts) map.set(targetKey(t), selectedDie.id);
      return { validTargets: ts, targetDieMap: map };
    }
    const diceToCheck = selectedDie
      ? [selectedDie]
      : [...selectableDice].sort((a, b) => (a.color === 'white' ? 1 : 0) - (b.color === 'white' ? 1 : 0));

    const unique: CleverTarget[] = [];
    for (const die of diceToCheck) {
      const ts = getValidTargetsForDie(viewingPlayer.sheet, die, state.dice);
      for (const t of ts) {
        const k = targetKey(t);
        if (!map.has(k)) {
          map.set(k, die.id);
          unique.push(t);
        }
      }
    }
    return { validTargets: unique, targetDieMap: map };
  }, [isHumanTurn, isRollAnimating, state, selectedDie, selectableDice, viewingPlayer.sheet, extraDieConfirmed]);

  const hint = useMemo(
    () => (isHumanTurn ? computeHintSuggestion(state, settings.hintLevel, idleSeconds) : null),
    [isHumanTurn, state, settings.hintLevel, idleSeconds],
  );

  function startNewGame(nextCount: number) {
    const nextMode: CleverMode = nextCount > 1 ? 'classic' : 'solo';
    setPlayerCount(nextCount);
    setSelectedDieId(null);
    setInspectPlayerIdx(null);
    setIsRollAnimating(false);
    recordedGameRef.current = null;
    rcAudio.roundStart();
    setState(
      createInitialGame({
        mode: nextMode,
        players: buildPlayers(user, nextMode, nextCount),
      }),
    );
  }

  function handleStartSolo() {
    setInspectPlayerIdx(null);
    setSelectedDieId(null);
    setIsRollAnimating(false);
    setPlayerCount(2);
    setHasStarted(true);
    if (variant === 'dobbel') {
      startNewGame(2);
    } else {
      rcAudio.roundStart();
      setVariantResetSignal((n) => n + 1);
    }
  }

  function handleRoll(isReroll = false) {
    if (!isHumanTurn || isRollAnimating) return;
    const next = rollDice(state, isReroll);
    if (next === state) {
      rcAudio.error();
      return;
    }
    setSelectedDieId(null);
    rcAudio.cupPickup();
    rcAudio.cupShake();
    setIsRollAnimating(true);
    setState(next);
    setRollTrigger((n) => n + 1);
  }

  function handleDieClick(dieId: number) {
    if (!isHumanTurn || isRollAnimating) return;
    if (state.phase === 'returnDie') {
      rcAudio.bonusUnlock();
      setState((prev) => returnDieFromTray(prev, dieId));
      setSelectedDieId(null);
      return;
    }
    if (state.phase === 'extraDie') {
      if (!remainingExtraDice.some((d) => d.id === dieId)) return;
      rcAudio.dieSelect();
      setPendingExtraDieId(dieId);
      setExtraDieConfirmed(false);
      setSelectedDieId(dieId);
      return;
    }
    if (
      (state.phase === 'passiveOffer' || state.phase === 'postActive' || state.phase === 'postPassive') &&
      !selectableDice.some((d) => d.id === dieId) &&
      canUseExtraDieNow(state) &&
      remainingExtraDice.some((d) => d.id === dieId)
    ) {
      rcAudio.bonusUnlock();
      setState((prev) => startExtraDiePhase(prev));
      setPendingExtraDieId(dieId);
      setExtraDieConfirmed(false);
      setSelectedDieId(dieId);
      return;
    }
    if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer') return;
    if (!selectableDice.some((d) => d.id === dieId)) return;
    rcAudio.dieSelect();
    setSelectedDieId((prev) => (prev === dieId ? null : dieId));
  }

  function handlePickTarget(target: CleverTarget) {
    if (!isHumanTurn || isRollAnimating || isInspectingOpponent) return;
    if (state.phase === 'silverExtras') {
      rcAudio.dieSelect();
      setState((prev) => applySilverExtraMove(prev, target));
      return;
    }
    if (state.phase === 'freeBonus') {
      rcAudio.bonusUnlock();
      setState((prev) => applyFreeBonusMove(prev, target));
      setSelectedDieId(null);
      return;
    }
    const dieId = selectedDie?.id ?? targetDieMap.get(targetKey(target));
    if (dieId === undefined) {
      rcAudio.error();
      return;
    }
    const next = commitDieMove(state, dieId, target);
    if (next !== state) {
      rcAudio.dieSelect();
      setState(next);
      setSelectedDieId(null);
    } else {
      rcAudio.error();
    }
  }

  const canSelectDice =
    isHumanTurn &&
    !isRollAnimating &&
    (state.phase === 'selectDie' ||
      state.phase === 'passiveOffer' ||
      state.phase === 'postActive' ||
      state.phase === 'postPassive' ||
      state.phase === 'extraDie' ||
      state.phase === 'returnDie');

  const rerollAvail = getAvailableActions(viewingPlayer.sheet.actions.reroll);
  const returnAvail = getAvailableActions(viewingPlayer.sheet.actions.returnDie);
  const extraAvail = getAvailableActions(viewingPlayer.sheet.actions.extraDie);
  const activeBonus = state.phase === 'freeBonus' ? state.bonusQueue[0] : null;
  const activeSilverExtra = state.phase === 'silverExtras' ? state.pendingSilverMarks[0] : null;
  const myScoreNow = computeAreaScores(state.players[0].sheet).total;
  const soloRank = getSoloRank(myScoreNow);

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
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-semibold leading-none tracking-tight">
                {VARIANT_META.find((v) => v.id === variant)?.title}
              </h1>
              {hasStarted && variant === 'dobbel' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/60 text-amber-200 font-mono text-xs font-bold tabular-nums">
                  Ronde {state.round}/{state.maxRounds}
                </span>
              )}
              {hasStarted && variant === 'dobbel' && state.postTurnExtraPhase && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-pink-500/25 border border-pink-400/70 text-pink-100 text-[11px] font-bold">
                  Extra steen fase · {viewingPlayer.name}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {!hasStarted
                ? 'Kies een variant en het aantal spelers voordat je start'
                : variant === 'dobbel'
                  ? `Worp ${Math.min(3, state.rollsUsedThisTurn)}/3${state.round <= 4 ? ' · Rondebonus' : ''} · Beste: ${localBest} pt`
                  : variantStatus || VARIANT_META.find((v) => v.id === variant)?.subtitle}
            </p>
          </div>

          {hasStarted && variant === 'dobbel' && (
            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              {state.players.map((p, idx) => {
                const sc = computeAreaScores(p.sheet);
                const active = idx === viewingIdx && state.phase !== 'gameOver';
                const isDisplayed = idx === displayedIdx;
                const hasPendingExtra = pendingExtraIndices.includes(idx);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (idx === viewingIdx || inspectPlayerIdx === idx) setInspectPlayerIdx(null);
                      else setInspectPlayerIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer transition-all ${
                      active
                        ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                        : 'bg-white/5 border-white/15 text-slate-200 hover:border-white/40'
                    } ${isDisplayed && isInspectingOpponent ? 'ring-2 ring-cyan-400 border-cyan-400' : ''}`}
                    title={idx === viewingIdx ? 'Eigen scoreblad' : `Bekijk scoreblad van ${p.name}`}
                  >
                    <span className="font-semibold truncate max-w-[80px]">{p.name}</span>
                    {hasPendingExtra && (
                      <span
                        className="px-1 rounded bg-pink-500/80 text-white text-[9px] font-bold leading-tight"
                        title={`${p.name} heeft nog een extra steen (+1)`}
                      >
                        +1
                      </span>
                    )}
                    <span className="font-mono font-bold tabular-nums">{sc.total}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
            aria-label="Geluid"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Instellingen"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          {hasStarted && (
            <button
              type="button"
              onClick={() => {
                setHasStarted(false);
                setInspectPlayerIdx(null);
                setSelectedDieId(null);
                setIsRollAnimating(false);
              }}
              aria-label="Nieuw spel / variant kiezen"
              title="Nieuw spel"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Unified One-Time Start Lobby: Open public tables left, Variant + Solo/Friends right */}
      {!hasStarted && (
        <UnifiedStartLobby
          theme="emerald"
          openRooms={openRooms}
          currentUid={user.uid}
          onJoinRoom={(id) => onJoinRoom?.(id)}
          soloMinPlayers={2}
          friendPlayerOptions={[2, 3, 4, 5]}
          creatingRoom={creatingRoom}
          onStartSolo={handleStartSolo}
          onCreateFriendRoom={(opts) => onCreateRoom?.(opts)}
        >
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6A6354]">
              1. Choose variant
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VARIANT_META.map((v) => {
                const active = variant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      rcAudio.dieSelect();
                      setVariant(v.id);
                    }}
                    className={`text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#1A1C1E] border-amber-400 text-white shadow-md ring-2 ring-amber-400/50'
                        : 'bg-white border-[#CFC3AA] text-[#2A312D] hover:border-[#0F4C35]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`font-display text-sm font-bold truncate ${active ? 'text-amber-300' : 'text-[#1E2420]'}`}>
                        {v.title}
                      </div>
                      <div className={`text-[11px] truncate ${active ? 'text-slate-300' : 'text-[#6A6354]'}`}>
                        {v.subtitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {v.dots.map((dot, idx) => (
                        <span key={idx} className={`w-2 h-2 rounded-full ${dot}`} />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </UnifiedStartLobby>
      )}

      {hasStarted && variant === 'pretty' && (
        <PrettyGameView
          user={user}
          playerCount={playerCount === 1 ? 2 : playerCount}
          settings={settings}
          resetSignal={variantResetSignal}
          onBack={onBack}
          onStatusChange={setVariantStatus}
        />
      )}

      {hasStarted && variant === 'clever3' && (
        <Clever3GameView
          user={user}
          playerCount={playerCount === 1 ? 2 : playerCount}
          settings={settings}
          resetSignal={variantResetSignal}
          onBack={onBack}
          onStatusChange={setVariantStatus}
        />
      )}

      {hasStarted && variant === 'clever4ever' && (
        <Clever4EverGameView
          user={user}
          playerCount={playerCount === 1 ? 2 : playerCount}
          settings={settings}
          resetSignal={variantResetSignal}
          onBack={onBack}
          onStatusChange={setVariantStatus}
        />
      )}

      {hasStarted && variant === 'dobbel' && (
      <>
      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* LEFT: 3D Dice Cup + Active Dice + Metallic Silver Platter */}
        <div className="lg:col-span-5 space-y-2.5">
          <DiceCup3D
            dice={state.dice}
            diceKey="dobbel"
            rollTrigger={rollTrigger}
            selectedDieId={selectedDieId}
            hintedDieId={hint?.dieId ?? null}
            canSelectDice={canSelectDice}
            canRoll={canRollNow}
            animationSpeed={settings.animationSpeed}
            reducedMotion={settings.reducedMotion}
            onSelectDie={handleDieClick}
            onRoll={() => handleRoll(false)}
            onRollAnimationComplete={() => {
              rcAudio.diceRoll();
              setIsRollAnimating(false);
            }}
          />

          <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#2A312D] leading-snug flex-1 min-w-[165px]">
                {activeSilverExtra ? (
                  <span className="font-bold text-slate-900">
                    Zilver extra: streep {activeSilverExtra.label} af!
                  </span>
                ) : activeBonus ? (
                  <span className="font-bold text-amber-800">{activeBonus.effect.label}</span>
                ) : (
                  state.lastMessage
                )}
              </p>

              {canRollNow && (
                <button
                  type="button"
                  disabled={isRollAnimating}
                  onClick={() => handleRoll(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Dices className="w-4 h-4" />
                  Gooi ({state.rollsLeft})
                </button>
              )}

              {state.phase === 'silverExtras' && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => setState((prev) => skipSilverExtra(prev))}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Overslaan
                </button>
              )}

              {state.phase === 'returnDie' && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => setState((prev) => cancelReturnDie(prev))}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Annuleren
                </button>
              )}

              {state.phase === 'extraDie' && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingExtraDieId(null);
                    setExtraDieConfirmed(false);
                    setSelectedDieId(null);
                    setState((prev) => cancelExtraDiePhase(prev));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Annuleer extra steen
                </button>
              )}

              {((state.phase === 'passiveOffer' && !passiveHasValidMove) || state.phase === 'freeBonus') && isHumanTurn && (
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) =>
                      prev.phase === 'passiveOffer' ? skipPassive(prev) : skipFreeBonus(prev),
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#E4DDD0] hover:bg-[#D7CEC0] text-xs font-semibold text-[#2A302C] cursor-pointer"
                >
                  Overslaan
                </button>
              )}
            </div>

            {/* Post-active / Post-passive decision bar (use extra die OR decline / advance) */}
            {(state.phase === 'postActive' || state.phase === 'postPassive') && isHumanTurn && (
              <div
                className={`rounded-xl border px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  state.postTurnExtraPhase
                    ? 'border-pink-400 bg-pink-50 text-pink-950'
                    : 'border-amber-400 bg-amber-50 text-amber-950'
                }`}
              >
                <span className="font-semibold">
                  {state.phase === 'postActive'
                    ? `Beurt klaar — zet extra steen (+1) in (${extraAvail} over) of beëindig je beurt handmatig.`
                    : state.postTurnExtraPhase
                      ? `${viewingPlayer.name}: nog ${extraAvail} extra steen (+1) over! Zet in of geef aan deze beurt niet meer te willen.`
                      : state.round >= state.maxRounds
                        ? canExtraNow
                          ? `Laatste ronde: nog ${extraAvail} extra steen over! Zet in of geef aan niet meer te willen.`
                          : 'Laatste ronde voltooid! Klaar voor de eindscore.'
                        : canExtraNow
                          ? `Steen gekozen! Extra steen inzetten (${extraAvail} over) of deze beurt niet meer inzetten?`
                          : 'Steen gekozen! Door naar de volgende ronde.'}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {canExtraNow && (
                    <button
                      type="button"
                      onClick={() => {
                        rcAudio.bonusUnlock();
                        setState((prev) => startExtraDiePhase(prev));
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pink-700 hover:bg-pink-800 text-white font-semibold cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Extra steen inzetten ({extraAvail})
                    </button>
                  )}
                  {state.phase === 'postActive' && state.players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        rcAudio.dieSelect();
                        setState((prev) => continueAfterActive(prev, false));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 font-semibold cursor-pointer"
                    >
                      Later inzetten → dienblad
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      rcAudio.dieSelect();
                      setState((prev) =>
                        prev.phase === 'postActive'
                          ? continueAfterActive(prev, true)
                          : continueAfterPassive(prev),
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white font-semibold cursor-pointer"
                  >
                    {state.phase === 'postActive'
                      ? 'Beurt beëindigen'
                      : canExtraNow
                        ? 'Geen extra steen meer deze beurt'
                        : state.round >= state.maxRounds &&
                            (state.mode === 'solo' ||
                              ((state.passivePlayerIndex ?? 0) + 1) % state.players.length ===
                                state.activePlayerIndex)
                          ? state.activePlayerIndex === state.players.length - 1
                            ? 'Eindscore bekijken'
                            : 'Volgende speler'
                          : 'Volgende ronde'}
                  </button>
                </div>
              </div>
            )}

            {/* Extra die pickup confirmation bar */}
            {state.phase === 'extraDie' && isHumanTurn && (
              <div className="rounded-xl border border-pink-400 bg-pink-50 px-3 py-2 text-xs text-pink-950 flex flex-wrap items-center justify-between gap-2">
                {!pendingExtraDie ? (
                  <span>Extra steen (+1) voor <strong>{viewingPlayer.name}</strong>: kies eerst een dobbelsteen om op te pakken.</span>
                ) : pendingExtraDieTargets.length === 0 ? (
                  <>
                    <span>
                      Geen geldig vakje voor <strong>{CLEVER_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> op het blad van {viewingPlayer.name}.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingExtraDieId(null);
                        setExtraDieConfirmed(false);
                        setSelectedDieId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-pink-300 text-pink-900 font-medium cursor-pointer"
                    >
                      Andere steen
                    </button>
                  </>
                ) : !extraDieConfirmed ? (
                  <>
                    <span>
                      Steen <strong>{CLEVER_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> opgepakt — bevestig als <strong>Extra steen (+1)</strong> voor {viewingPlayer.name}?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          rcAudio.bonusUnlock();
                          setExtraDieConfirmed(true);
                          setSelectedDieId(pendingExtraDie.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-pink-700 hover:bg-pink-800 text-white font-semibold cursor-pointer"
                      >
                        Bevestig Extra steen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingExtraDieId(null);
                          setExtraDieConfirmed(false);
                          setSelectedDieId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-pink-300 text-pink-900 font-medium cursor-pointer"
                      >
                        Andere steen
                      </button>
                    </div>
                  </>
                ) : (
                  <span>
                    Bevestigd: <strong>{CLEVER_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> — klik een oplichtend vakje op het scoreblad van {viewingPlayer.name}.
                  </span>
                )}
              </div>
            )}

            {/* Active / Extra dice strip */}
            {state.phase !== 'passiveOffer' &&
              state.phase !== 'postPassive' &&
              state.phase !== 'returnDie' &&
              selectableDice.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6A6354]">
                  {state.phase === 'extraDie'
                    ? 'Extra steen: kies een beschikbare dobbelsteen'
                    : 'Actieve dobbelstenen (te gooien / kiezen)'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectableDice.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={!canSelectDice}
                      onClick={() => handleDieClick(d.id)}
                      className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-sm transition-all cursor-pointer ${
                        CHIP_STYLE[d.color]
                      } ${
                        selectedDieId === d.id
                          ? 'ring-3 ring-amber-400 -translate-y-0.5 scale-105'
                          : hint?.dieId === d.id
                            ? 'ring-2 ring-emerald-500'
                            : 'hover:-translate-y-0.5'
                      }`}
                      title={`${CLEVER_COLOR_LABELS[d.color]} ${d.value}`}
                    >
                      {d.value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Gekozen dobbelstenen (deze beurt) */}
            {chosenDiceThisTurn.length > 0 && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 mb-1.5 flex items-center justify-between">
                  <span>Gekozen dobbelstenen (deze beurt)</span>
                  <span className="font-mono text-emerald-700">
                    {(state.phase === 'postActive' || state.phase === 'postPassive') && canExtraNow
                      ? 'Klik als Extra +1'
                      : `${chosenDiceThisTurn.length}/3`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {chosenDiceThisTurn.map((d) => {
                    const canPickAsExtra =
                      isHumanTurn &&
                      !isRollAnimating &&
                      (state.phase === 'postActive' || state.phase === 'postPassive') &&
                      canExtraNow &&
                      remainingExtraDice.some((rd) => rd.id === d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!canPickAsExtra}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-xs transition-all ${
                          CHIP_STYLE[d.color]
                        } ${
                          canPickAsExtra
                            ? 'ring-2 ring-pink-500 hover:-translate-y-0.5 cursor-pointer'
                            : 'ring-2 ring-emerald-500/50 cursor-default'
                        }`}
                        title={
                          canPickAsExtra
                            ? `Klik om ${CLEVER_COLOR_LABELS[d.color]} ${d.value} als Extra steen (+1) in te zetten`
                            : `Gekozen: ${CLEVER_COLOR_LABELS[d.color]} ${d.value}`
                        }
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Zilveren Dienblad (Silver Platter) */}
            <div
              className={`rounded-xl border p-2.5 transition-colors ${
                state.phase === 'returnDie' ||
                state.phase === 'passiveOffer' ||
                ((state.phase === 'postActive' || state.phase === 'postPassive') && canExtraNow)
                  ? 'bg-gradient-to-br from-slate-300 via-slate-100 to-slate-300 border-slate-600 ring-2 ring-slate-400'
                  : 'bg-gradient-to-br from-slate-200/80 via-slate-50 to-slate-200/80 border-slate-300'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5 flex items-center justify-between">
                <span>Zilveren dienblad (afgelegd)</span>
                {state.phase === 'returnDie' && <span className="text-slate-950">Kies 1 steen terug</span>}
                {state.phase === 'passiveOffer' && <span className="text-slate-950">Kies 1 steen</span>}
                {(state.phase === 'postActive' || state.phase === 'postPassive') && canExtraNow && (
                  <span className="text-pink-800">Klik als Extra +1</span>
                )}
              </div>
              {trayDice.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic">Nog leeg.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {trayDice.map((d) => {
                    const canPickAsExtra =
                      (state.phase === 'postActive' || state.phase === 'postPassive') &&
                      canExtraNow &&
                      remainingExtraDice.some((rd) => rd.id === d.id);
                    const interactive =
                      state.phase === 'returnDie' ||
                      state.phase === 'passiveOffer' ||
                      canPickAsExtra;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!interactive || !isHumanTurn}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-xs transition-all ${
                          CHIP_STYLE[d.color]
                        } ${
                          interactive
                            ? selectedDieId === d.id
                              ? 'ring-3 ring-amber-400 cursor-pointer'
                              : canPickAsExtra
                                ? 'ring-2 ring-pink-500 hover:-translate-y-0.5 cursor-pointer'
                                : 'hover:-translate-y-0.5 cursor-pointer'
                            : 'opacity-85 cursor-default'
                        }`}
                        title={
                          canPickAsExtra
                            ? `Klik om ${CLEVER_COLOR_LABELS[d.color]} ${d.value} als Extra steen (+1) in te zetten`
                            : `${CLEVER_COLOR_LABELS[d.color]} ${d.value}`
                        }
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Always show opponent's thrown/used dice during passiveOffer or postPassive with extra dice */}
            {(state.phase === 'passiveOffer' || (state.phase === 'postPassive' && canExtraNow)) &&
              opponentThrownDice.length > 0 && (
              <div
                className={`rounded-xl border p-2.5 space-y-1.5 ${
                  passivePool.usingOpponentFallback
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
                    : 'bg-[#F0EAE0] border-[#CFC3AA]'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-950 flex items-center justify-between gap-2">
                  <span>Gegooide / gekozen stenen van tegenstander</span>
                  {passivePool.usingOpponentFallback && (
                    <span className="text-amber-800">Fallback actief</span>
                  )}
                </div>
                {passivePool.usingOpponentFallback && (
                  <p className="text-[11px] text-amber-900 font-medium leading-snug">
                    Geen bruikbare steen op het dienblad — je mag 1 steen van de tegenstander gebruiken!
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {opponentThrownDice.map((d) => {
                    const canPickFallback = passivePool.usingOpponentFallback;
                    const canPickAsExtra =
                      !canPickFallback &&
                      extraAvail > 0 &&
                      remainingExtraDice.some((rd) => rd.id === d.id);
                    const interactive = isHumanTurn && (canPickFallback || canPickAsExtra);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!interactive}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-xs transition-all ${
                          CHIP_STYLE[d.color]
                        } ${
                          interactive
                            ? selectedDieId === d.id
                              ? 'ring-3 ring-amber-400 -translate-y-0.5 cursor-pointer'
                              : 'hover:-translate-y-0.5 cursor-pointer'
                            : 'opacity-70 cursor-default'
                        }`}
                        title={
                          canPickFallback
                            ? `${CLEVER_COLOR_LABELS[d.color]} ${d.value} (tegenstander-fallback)`
                            : canPickAsExtra
                              ? `${CLEVER_COLOR_LABELS[d.color]} ${d.value} (klik om als Extra steen +1 op te pakken)`
                              : `${CLEVER_COLOR_LABELS[d.color]} ${d.value} (gekozen door tegenstander)`
                        }
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {canPassNow &&
              isHumanTurn &&
              (state.phase === 'readyToRoll' || state.phase === 'selectDie') && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setState((prev) => stopTurnEarly(prev))}
                    className="text-[11px] font-medium text-[#6B5F4E] hover:text-[#1E2420] underline underline-offset-2 cursor-pointer"
                  >
                    Beurt afronden → rest naar dienblad
                  </button>
                </div>
              )}
          </div>

          {/* 3 Official Graphical 7-Circle Action Bars */}
          <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 px-1 pb-0.5 border-b border-white/10">
              <span>Rondebonussen (R1–R4)</span>
              <span className="flex items-center gap-1">
                <BonusIcon kind="reroll" size="xs" title="Ronde 1: Opnieuw gooien" className={state.round >= 1 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="extraDie" size="xs" title="Ronde 2: Extra steen (+1)" className={state.round >= 2 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="returnDie" size="xs" title="Ronde 3: Terughalen" className={state.round >= 3 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="chooseColor" size="xs" title="Ronde 4: Vrije kleur (?)" className={state.round >= 4 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
              </span>
            </div>
            <ActionBarGraphic
              icon="reroll"
              label="Opnieuw gooien"
              track={viewingPlayer.sheet.actions.reroll}
              endBonus="fox"
              canActivate={isHumanTurn && !isRollAnimating && rerollAvail > 0 && state.phase === 'selectDie'}
              onActivate={() => handleRoll(true)}
            />
            <ActionBarGraphic
              icon="returnDie"
              label="Terughalen (dienblad)"
              track={viewingPlayer.sheet.actions.returnDie}
              endBonus="freePink"
              canActivate={
                isHumanTurn &&
                !isRollAnimating &&
                returnAvail > 0 &&
                trayDice.length > 0 &&
                (state.phase === 'selectDie' || state.phase === 'readyToRoll')
              }
              onActivate={() => {
                rcAudio.bonusUnlock();
                setState((prev) => startReturnDiePhase(prev));
              }}
            />
            <ActionBarGraphic
              icon="extraDie"
              label="Extra steen (+1)"
              track={viewingPlayer.sheet.actions.extraDie}
              endBonus="freePink"
              canActivate={canExtraNow}
              onActivate={() => {
                rcAudio.bonusUnlock();
                setState((prev) => startExtraDiePhase(prev));
              }}
            />
          </div>
        </div>

        {/* RIGHT: Official Dark Score Sheet */}
        <div className="lg:col-span-7 space-y-2">
          {isInspectingOpponent && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cyan-950/90 border border-cyan-400/50 text-cyan-100 text-xs">
              <span>Scoreblad van <strong>{displayedPlayer.name}</strong> (alleen-lezen)</span>
              <button
                type="button"
                onClick={() => setInspectPlayerIdx(null)}
                className="px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-semibold hover:bg-cyan-300 cursor-pointer"
              >
                Terug naar {viewingPlayer.name}
              </button>
            </div>
          )}
          <ScoreSheet
            sheet={displayedPlayer.sheet}
            validTargets={isInspectingOpponent ? [] : validTargets}
            hintedAreas={
              isInspectingOpponent
                ? []
                : state.phase === 'silverExtras'
                  ? ['silver']
                  : selectedDie
                    ? [selectedDie.color === 'white' ? (hint?.areas[0] ?? 'silver') : selectedDie.color]
                    : (hint?.areas ?? [])
            }
            isBonusBanner={!isInspectingOpponent && Boolean(activeBonus || activeSilverExtra)}
            helperBanner={
              isInspectingOpponent
                ? `Scoreblad van ${displayedPlayer.name} (alleen-lezen)`
                : activeSilverExtra
                  ? `Zilver extra (${activeSilverExtra.label}): klik direct het bijpassende vakje in het zilveren gebied!`
                  : activeBonus
                    ? `${activeBonus.effect.label} — klik direct een oplichtend vakje.`
                    : state.phase === 'returnDie'
                      ? 'Terughalen: klik een dobbelsteen op het zilveren dienblad.'
                      : selectedDie
                        ? validTargets.length > 0
                          ? `${CLEVER_COLOR_LABELS[selectedDie.color]} ${selectedDie.value} — klik direct een vakje.`
                          : `Geen vakje beschikbaar voor ${CLEVER_COLOR_LABELS[selectedDie.color]} ${selectedDie.value}.`
                        : validTargets.length > 0
                          ? 'Klik direct op een oplichtend vakje om meteen in te vullen!'
                          : null
            }
            onPickTarget={handlePickTarget}
          />
        </div>
      </div>

      {/* Bottom Action Dock */}
      <div className="relative bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 shadow-lg flex flex-wrap items-center justify-between gap-3 text-[#FAF6EC]">
        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
          <button
            type="button"
            onClick={() => {
              setIdleSeconds(30);
              rcAudio.dieSelect();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold shrink-0 cursor-pointer"
          >
            <Lightbulb className="w-4 h-4" />
            Hint
          </button>
          <div className="text-xs leading-tight min-w-0">
            <div className="font-semibold text-amber-200 truncate">
              {hint ? hint.title : state.lastRoundBonusLabel || 'Kies een vakje op het scoreblad'}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {hint ? hint.detail : 'Actiebalk 7/7: Reroll = 🦉 · Terughalen/Extra = Roze?'}
            </div>
          </div>
        </div>

        {/* 3 Official Action Bars (available / unlocked of 7) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isHumanTurn || isRollAnimating || rerollAvail <= 0 || state.phase !== 'selectDie'}
            onClick={() => handleRoll(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              isHumanTurn && !isRollAnimating && rerollAvail > 0 && state.phase === 'selectDie'
                ? 'bg-blue-900 hover:bg-blue-800 border-blue-400 text-white cursor-pointer'
                : 'bg-white/5 border-white/10 text-white/40 cursor-default'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Opnieuw ({rerollAvail})
          </button>

          <button
            type="button"
            disabled={
              !isHumanTurn ||
              isRollAnimating ||
              returnAvail <= 0 ||
              trayDice.length === 0 ||
              (state.phase !== 'selectDie' && state.phase !== 'readyToRoll')
            }
            onClick={() => {
              rcAudio.bonusUnlock();
              setState((prev) => startReturnDiePhase(prev));
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              isHumanTurn &&
              !isRollAnimating &&
              returnAvail > 0 &&
              trayDice.length > 0 &&
              (state.phase === 'selectDie' || state.phase === 'readyToRoll')
                ? 'bg-slate-600 hover:bg-slate-500 border-slate-300 text-white cursor-pointer'
                : 'bg-white/5 border-white/10 text-white/40 cursor-default'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
            Terughalen ({returnAvail})
          </button>

          <button
            type="button"
            disabled={!canExtraNow}
            title={
              !canExtraNow && extraAvail > 0
                ? 'Pas beschikbaar na je worpen of op het dienblad'
                : 'Extra steen inzetten'
            }
            onClick={() => {
              rcAudio.bonusUnlock();
              setState((prev) => startExtraDiePhase(prev));
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              canExtraNow
                ? 'bg-pink-900 hover:bg-pink-800 border-pink-400 text-white cursor-pointer'
                : 'bg-white/5 border-white/10 text-white/40 cursor-default'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Extra +1 ({extraAvail})
          </button>
        </div>

        {showEventBadge && state.latestEvent && (
          <BonusToast
            icon={inferEventIcon(state.latestEvent.label, state.latestEvent.detail)}
            label={state.latestEvent.label}
            detail={state.latestEvent.detail}
          />
        )}
      </div>
      </>
      )}

      {/* Game Over Modal with Full Per-Color Scorecard for All Players */}
      {hasStarted && variant === 'dobbel' && state.phase === 'gameOver' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">Think Double voltooid!</h2>
                <p className="text-xs text-[#5E5849]">
                  {state.maxRounds} ronden gespeeld · Eindscore: {myScoreNow} pt
                  {state.mode === 'solo' ? ` · ${soloRank.label} (${'★'.repeat(soloRank.stars)})` : ''}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#DDD2BC] bg-white">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#EFE9DC] text-[#4C473C] border-b border-[#DDD2BC]">
                    <th className="py-2.5 px-3 font-bold">Speler</th>
                    <th className="py-2.5 px-2 text-center font-bold text-slate-700">Zilver</th>
                    <th className="py-2.5 px-2 text-center font-bold text-amber-700">Geel</th>
                    <th className="py-2.5 px-2 text-center font-bold text-blue-700">Blauw</th>
                    <th className="py-2.5 px-2 text-center font-bold text-emerald-700">Groen</th>
                    <th className="py-2.5 px-2 text-center font-bold text-pink-700">Roze</th>
                    <th className="py-2.5 px-2 text-center font-bold text-amber-800">🦉 Uil</th>
                    <th className="py-2.5 px-3 text-right font-bold text-[#1E2420]">Totaal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE3D3]">
                  {[...state.players]
                    .sort((a, b) => computeAreaScores(b.sheet).total - computeAreaScores(a.sheet).total)
                    .map((p, idx) => {
                      const sc = computeAreaScores(p.sheet);
                      return (
                        <tr key={p.id} className={idx === 0 ? 'bg-amber-50/70 font-semibold' : ''}>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-[#6E6759] mr-1.5">#{idx + 1}</span>
                            {p.name}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums">{sc.silver}</td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums">{sc.yellow}</td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums">{sc.blue}</td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums">{sc.green}</td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums">{sc.pink}</td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums text-amber-800">
                            +{sc.foxBonus}
                            <span className="block text-[10px] text-[#7D7465]">
                              ({p.sheet.foxes}×{sc.lowestPositiveArea})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-sm font-extrabold tabular-nums">
                            {sc.total} pt
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm font-medium hover:bg-[#EFE9DC] cursor-pointer"
              >
                {t.quickGame.back}
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasStarted(false);
                  setInspectPlayerIdx(null);
                  setSelectedDieId(null);
                }}
                className="px-4 py-2 rounded-lg border border-[#0F4C35]/40 text-sm font-medium text-[#0F4C35] hover:bg-[#0F4C35]/5 cursor-pointer"
              >
                Andere variant
              </button>
              <button
                type="button"
                onClick={() => startNewGame(playerCount)}
                className="px-5 py-2 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-sm font-semibold cursor-pointer"
              >
                Opnieuw spelen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-xl text-[#1E2420] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">Instellingen</h2>
              <button type="button" onClick={() => setSettingsOpen(false)} className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Animatiesnelheid</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['normal', 'fast', 'instant'] as AnimationSpeed[]).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, animationSpeed: spd }))}
                      className={`py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                        settings.animationSpeed === spd ? 'bg-[#0F4C35] text-white border-[#0F4C35]' : 'bg-white border-[#CFC3AA]'
                      }`}
                    >
                      {spd === 'normal' ? 'Normaal' : spd === 'fast' ? 'Snel' : 'Direct'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Automatische hints</label>
                <select
                  value={settings.hintLevel}
                  onChange={(e) => setSettings((s) => ({ ...s, hintLevel: e.target.value as HintLevel }))}
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC3AA] bg-white text-sm"
                >
                  <option value="auto">Automatisch (timer 10–30s)</option>
                  <option value="subtle">Subtiel</option>
                  <option value="normal">Normaal</option>
                  <option value="detailed">Uitgebreid</option>
                  <option value="off">Uit</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Geluidseffecten</span>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => setSettings((s) => ({ ...s, soundEnabled: e.target.checked }))}
                  className="accent-[#0F4C35] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Verminderde beweging</span>
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => setSettings((s) => ({ ...s, reducedMotion: e.target.checked }))}
                  className="accent-[#0F4C35] w-4 h-4"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
