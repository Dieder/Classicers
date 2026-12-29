import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Dices,
  RotateCcw,
  SkipForward,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameRoom, RoomVisibility } from '../../types/game';
import { useI18n } from '../../i18n/LanguageContext';
import { recordMatchResult } from '../../lib/firestoreService';
import { UnifiedStartLobby } from '../../components/UnifiedStartLobby';
import { BonusIcon, BonusToast } from '../yahtzee/rollchain/BonusIcon';
import { rcAudio } from '../yahtzee/rollchain/audio';
import { EncoreSheetView } from './EncoreSheet';
import {
  ENCORE_COLOR_LABELS,
  ENCORE_COLORS,
  ENCORE_SPECIAL_LABELS,
  ENCORE_VARIANT_META,
  applyEncoreMove,
  computeEncoreScores,
  createEncoreGame,
  getContiguousColorBlock,
  getEncoreSoloRank,
  isAllDiceSharedTurn,
  passEncoreTurn,
  pickEncoreAiMove,
  validateEncoreSelection,
  type EncoreColor,
  type EncoreColorDieFace,
  type EncoreState,
  type EncoreVariant,
} from './engine';

const COLOR_DIE_STYLE: Record<EncoreColorDieFace, string> = {
  green: 'bg-lime-500 border-lime-200 text-lime-950',
  yellow: 'bg-yellow-400 border-yellow-100 text-amber-950',
  blue: 'bg-sky-500 border-sky-200 text-white',
  pink: 'bg-rose-500 border-rose-200 text-white',
  orange: 'bg-orange-500 border-orange-200 text-white',
  joker: 'bg-zinc-900 border-amber-300 text-amber-300',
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
  onCreateRoom?: (opts: { maxPlayers: number; visibility: RoomVisibility }) => void;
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
  const [hasStarted, setHasStarted] = useState(false);
  const [variant, setVariant] = useState<EncoreVariant>('classic');
  const [playerCount, setPlayerCount] = useState<number>(Math.min(4, Math.max(1, initialPlayers)));
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [state, setState] = useState<EncoreState>(() =>
    createEncoreGame({
      variant: 'classic',
      players: buildEncorePlayers(user, 1),
    }),
  );
  const [selColorDieIdx, setSelColorDieIdx] = useState<number | null>(null);
  const [selNumDieIdx, setSelNumDieIdx] = useState<number | null>(null);
  const [jokerColorPick, setJokerColorPick] = useState<EncoreColor>('green');
  const [jokerNumPick, setJokerNumPick] = useState<number>(3);
  const [usingSpecial, setUsingSpecial] = useState(false);
  const [selectedCells, setSelectedCells] = useState<[number, number][]>([]);
  const [inspectPlayerIdx, setInspectPlayerIdx] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const recordedRef = useRef<number | null>(null);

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
          });
        }
        return passEncoreTurn(prev);
      });
    }, 620);
    return () => window.clearTimeout(timer);
  }, [hasStarted, state, currentPlayer.isAi]);

  // Record finished match
  useEffect(() => {
    if (!hasStarted || !state.gameOver || recordedRef.current === state.seed) return;
    recordedRef.current = state.seed;
    rcAudio.victory();
    const myPlayer = state.players[0];
    const myScore = computeEncoreScores(
      myPlayer.sheet,
      state.variant,
      Math.max(0, state.maxTurns - state.turn),
      myPlayer.endedByColors,
    ).total;
    const won = state.mode === 'solo' ? true : state.winnerIds.includes(myPlayer.id);
    void recordMatchResult({
      user,
      gameType: 'encore',
      mode: state.mode === 'solo' ? 'solo' : 'ai',
      difficulty: `${state.variant}-${state.players.length}p`,
      opponentName:
        state.mode === 'solo'
          ? state.variant === 'classic'
            ? 'Keer op Keer Solo'
            : 'Keer op Keer 2 Solo'
          : `${state.players.length - 1} AI Bots`,
      result: won ? 'win' : 'loss',
      scoreLabel: `${state.variant === 'classic' ? 'Encore!' : 'Encore 2'} · ${myScore} pts`,
    }).catch(() => {});
  }, [hasStarted, state, user]);

  function startMatch(nextCount = playerCount, nextVariant = variant) {
    recordedRef.current = null;
    setSelColorDieIdx(null);
    setSelNumDieIdx(null);
    setUsingSpecial(false);
    setSelectedCells([]);
    setInspectPlayerIdx(null);
    setValidationError(null);
    setPlayerCount(nextCount);
    setVariant(nextVariant);
    setHasStarted(true);
    rcAudio.roundStart();
    setState(
      createEncoreGame({
        variant: nextVariant,
        players: buildEncorePlayers(user, nextCount),
      }),
    );
  }

  const displayedIdx =
    inspectPlayerIdx !== null && inspectPlayerIdx < state.players.length
      ? inspectPlayerIdx
      : 0;
  const displayedPlayer = state.players[displayedIdx];
  const isInspectingOpponent = inspectPlayerIdx !== null && inspectPlayerIdx !== 0;

  const isFirstActive = state.turnOffset === 0;
  const sharedTurn = isAllDiceSharedTurn(state);
  const mySheet = state.players[0].sheet;
  const colorDie = selColorDieIdx !== null ? state.colorDice[selColorDieIdx] : null;
  const numDie = selNumDieIdx !== null ? state.numberDice[selNumDieIdx] : null;
  const specialAvail =
    state.variant === 'encore2' ? Math.max(0, mySheet.specialUnlocked - mySheet.specialUsed) : 0;
  const specialBlockedByActive =
    state.mode === 'multi' && !isFirstActive && !sharedTurn && state.specialUsedByActive;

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

  const activeMode = state.pendingBombBonus
    ? ({ kind: 'bomb' } as const)
    : usingSpecial && state.variant === 'encore2'
      ? state.specialDie === 'bomb'
        ? ({ kind: 'bomb' } as const)
        : state.specialDie === 'stars'
          ? ({ kind: 'stars' } as const)
          : state.specialDie === 'threeInRow'
            ? ({ kind: 'threeInRow' } as const)
            : state.specialDie === 'colorBlock'
              ? ({ kind: 'colorBlock' } as const)
              : null
      : activeColor && activeCount
        ? ({ kind: 'normal', color: activeColor, count: activeCount } as const)
        : null;

  const commitMove = (cells: [number, number][]) => {
    if (!activeMode || !isHumanTurn || isInspectingOpponent) return;
    if (!state.pendingBombBonus && !usingSpecial && jokersNeeded > mySheet.jokersRemaining) {
      setValidationError('Niet genoeg jokers (!) over.');
      rcAudio.error();
      return;
    }
    const res = validateEncoreSelection(mySheet, cells, activeMode);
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
        jokersUsed: !prev.pendingBombBonus && !usingSpecial ? jokersNeeded : 0,
        useSpecialDie: !prev.pendingBombBonus && usingSpecial,
        isRowBombBonus: prev.pendingBombBonus,
      }),
    );
    setSelectedCells([]);
    setSelColorDieIdx(null);
    setSelNumDieIdx(null);
    setUsingSpecial(false);
    setValidationError(null);
  };

  const handleCellClick = (r: number, c: number) => {
    if (!isHumanTurn || isInspectingOpponent) return;
    if (!activeMode) {
      setValidationError(
        state.variant === 'encore2'
          ? 'Kies eerst 1 kleur + 1 getal (of de speciale steen!).'
          : 'Kies eerst 1 kleur + 1 getal.',
      );
      return;
    }
    setValidationError(null);

    if (activeMode.kind === 'colorBlock') {
      const block = getContiguousColorBlock(mySheet, r, c);
      setSelectedCells(block);
      commitMove(block);
      return;
    }

    const exists = selectedCells.some(([sr, sc]) => sr === r && sc === c);
    const next = exists
      ? selectedCells.filter(([sr, sc]) => !(sr === r && sc === c))
      : [...selectedCells, [r, c] as [number, number]];
    setSelectedCells(next);

    if (activeMode.kind === 'normal' && next.length === activeMode.count) {
      const check = validateEncoreSelection(mySheet, next, activeMode);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige selectie.');
    }
  };

  const handleUseHeartSpecial = () => {
    if (!isHumanTurn || specialAvail <= 0 || specialBlockedByActive || state.specialDie !== 'heart') return;
    rcAudio.bonusUnlock();
    setState((prev) => applyEncoreMove(prev, [], { useSpecialDie: true, isHeartSpecial: true }));
    setSelectedCells([]);
    setUsingSpecial(false);
  };

  const myScores = computeEncoreScores(
    mySheet,
    state.variant,
    Math.max(0, state.maxTurns - state.turn),
    state.players[0].endedByColors,
  );
  const soloRank = getEncoreSoloRank(myScores.total, state.variant);
  const activeMeta = ENCORE_VARIANT_META.find((v) => v.id === variant)!;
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
            <h1 className="font-display text-xl sm:text-2xl font-semibold leading-none tracking-tight">
              {activeMeta.title}
            </h1>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {!hasStarted
                ? 'Kies eerst het aantal spelers en de variant'
                : state.mode === 'solo'
                  ? `Beurt ${Math.min(state.turn + 1, state.maxTurns)}/${state.maxTurns} · ${completedColorsMine}/2 kleuren`
                  : `Ronde ${state.turn + 1} · ${sharedTurn ? 'Alle stenen vrij' : 'Actieve speler kiest eerst'} · ${completedColorsMine}/2 kleuren`}
            </p>
          </div>

          {hasStarted && state.players.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              {state.players.map((p, idx) => {
                const sc = computeEncoreScores(p.sheet, state.variant).total;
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
                    <span className="font-mono font-bold tabular-nums">{sc}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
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
          onJoinRoom={(id) => onJoinRoom?.(id)}
          soloMinPlayers={2}
          friendPlayerOptions={[2, 3, 4, 5]}
          creatingRoom={creatingRoom}
          onStartSolo={() => startMatch(2, variant)}
          onCreateFriendRoom={(opts) => onCreateRoom?.(opts)}
        >
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6A6354]">
              1. Choose variant
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ENCORE_VARIANT_META.map((v) => {
                const active = variant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      rcAudio.dieSelect();
                      setVariant(v.id);
                    }}
                    className={`text-left px-4 py-3.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      active
                        ? 'bg-[#1A1C1E] border-amber-400 text-white shadow-md ring-2 ring-amber-400/50'
                        : 'bg-white border-[#CFC3AA] text-[#2A312D] hover:border-[#0F4C35]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`font-display text-base font-bold ${active ? 'text-amber-300' : 'text-[#1E2420]'}`}>
                        {v.title}
                      </div>
                      <div className={`text-[11px] font-medium ${active ? 'text-slate-300' : 'text-[#6A6354]'}`}>
                        {v.subtitle}
                      </div>
                      <p className={`text-[11px] mt-1 leading-snug ${active ? 'text-slate-400' : 'text-[#5C6963]'}`}>
                        {v.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0 pt-1">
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

      {/* Active Game */}
      {hasStarted && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* LEFT: Dice Panel */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3.5 space-y-3 text-[#1E2420]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold leading-none">
                    {state.mode === 'solo'
                      ? state.variant === 'encore2'
                        ? '5 Dobbelstenen'
                        : '4 Dobbelstenen'
                      : state.variant === 'encore2'
                        ? '7 Dobbelstenen'
                        : '6 Dobbelstenen'}
                  </h3>
                  <p className="text-[11px] text-[#5E5849] mt-0.5">
                    {state.pendingBombBonus
                      ? 'GRATIS BOM actief!'
                      : isHumanTurn
                        ? 'Jouw beurt'
                        : `${currentPlayer.name} denkt...`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isHumanTurn || state.gameOver}
                  onClick={() => {
                    setSelectedCells([]);
                    setSelColorDieIdx(null);
                    setSelNumDieIdx(null);
                    setUsingSpecial(false);
                    setState((p) => passEncoreTurn(p));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E4DDD0] hover:bg-[#D7CEC0] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Passen
                </button>
              </div>

              <p className="text-xs font-medium bg-white/80 rounded-xl px-2.5 py-2 border border-[#E2D8C5]">
                {validationError ? (
                  <span className="text-red-700 font-bold">{validationError}</span>
                ) : (
                  state.lastMessage
                )}
              </p>

              {/* Color Dice */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">
                  Kleur (kies 1)
                </div>
                <div className="flex gap-2">
                  {state.colorDice.map((d, i) => {
                    const disabled =
                      !isHumanTurn ||
                      state.pendingBombBonus ||
                      (!isFirstActive && !sharedTurn && d.usedByActive);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          rcAudio.dieSelect();
                          setUsingSpecial(false);
                          setSelectedCells([]);
                          setSelColorDieIdx((p) => (p === i ? null : i));
                        }}
                        className={`flex-1 h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center shadow-sm transition-all ${
                          COLOR_DIE_STYLE[d.face]
                        } ${
                          disabled
                            ? 'opacity-30 line-through cursor-default'
                            : selColorDieIdx === i && !usingSpecial
                              ? 'ring-3 ring-amber-400 scale-105 cursor-pointer'
                              : 'opacity-95 hover:opacity-100 cursor-pointer'
                        }`}
                      >
                        {d.face === 'joker' ? 'X (!)' : ENCORE_COLOR_LABELS[d.face]}
                      </button>
                    );
                  })}
                </div>
                {colorDie?.face === 'joker' && !usingSpecial && isHumanTurn && (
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

              {/* Number Dice */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">
                  Aantal (kies 1)
                </div>
                <div className="flex gap-2">
                  {state.numberDice.map((d, i) => {
                    const disabled =
                      !isHumanTurn ||
                      state.pendingBombBonus ||
                      (!isFirstActive && !sharedTurn && d.usedByActive);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          rcAudio.dieSelect();
                          setUsingSpecial(false);
                          setSelectedCells([]);
                          setSelNumDieIdx((p) => (p === i ? null : i));
                        }}
                        className={`flex-1 h-12 rounded-xl border-2 font-mono text-lg font-black flex items-center justify-center shadow-sm transition-all ${
                          disabled
                            ? 'bg-zinc-400 border-zinc-400 text-zinc-700 opacity-35 line-through cursor-default'
                            : selNumDieIdx === i && !usingSpecial
                              ? 'bg-[#0F4C35] border-amber-400 text-white ring-3 ring-amber-400 scale-105 cursor-pointer'
                              : 'bg-zinc-900 border-zinc-600 text-white hover:bg-zinc-800 cursor-pointer'
                        }`}
                      >
                        {d.value === 0 ? '?' : d.value}
                      </button>
                    );
                  })}
                </div>
                {numDie?.value === 0 && !usingSpecial && isHumanTurn && (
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

              {/* Special Die (One More Encore! only) */}
              {state.variant === 'encore2' && (
                <div className="pt-2 border-t border-[#DED4C1]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354] mb-1.5 flex justify-between">
                    <span>Speciale dobbelsteen</span>
                    <span className="text-amber-700">{specialAvail} klaar</span>
                  </div>
                  <button
                    type="button"
                    disabled={!isHumanTurn || specialAvail <= 0 || specialBlockedByActive || state.pendingBombBonus}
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
                        : specialAvail > 0 && !specialBlockedByActive && isHumanTurn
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

              {/* Selection confirm button */}
              {selectedCells.length > 0 && activeMode && activeMode.kind !== 'colorBlock' && !isInspectingOpponent && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => commitMove(selectedCells)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Bevestig ({selectedCells.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCells([])}
                    className="px-3 py-2 rounded-xl bg-[#E4DDD0] text-xs font-semibold cursor-pointer"
                  >
                    Wis
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: 7x15 Grid Score Sheet (with opponent read-only viewer) */}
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
              variant={state.variant}
              sheet={displayedPlayer.sheet}
              selectedCells={isInspectingOpponent ? [] : selectedCells}
              claimedColsFirst={state.claimedColsFirst}
              claimedColorsFirst={state.claimedColorsFirst}
              claimedRowsFirst={state.claimedRowsFirst}
              turnsUsed={state.turn}
              maxTurns={state.maxTurns}
              readOnly={isInspectingOpponent || !isHumanTurn}
              endedByColors={displayedPlayer.endedByColors}
              onCellClick={handleCellClick}
            />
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

      {/* Game Over Modal */}
      {hasStarted && state.gameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">{activeMeta.title} voltooid!</h2>
                <p className="text-xs text-[#5E5849]">
                  {myScores.total} pt
                  {state.mode === 'solo' ? ` · ${soloRank.label} (${'★'.repeat(soloRank.stars)})` : ''}
                </p>
              </div>
            </div>

            {state.players.length > 1 && (
              <div className="space-y-1.5">
                {[...state.players]
                  .sort(
                    (a, b) =>
                      computeEncoreScores(b.sheet, state.variant, Math.max(0, state.maxTurns - state.turn), b.endedByColors).total -
                      computeEncoreScores(a.sheet, state.variant, Math.max(0, state.maxTurns - state.turn), a.endedByColors).total,
                  )
                  .map((p, idx) => {
                    const tot = computeEncoreScores(
                      p.sheet,
                      state.variant,
                      Math.max(0, state.maxTurns - state.turn),
                      p.endedByColors,
                    ).total;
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
                        <span className="font-mono font-bold">{tot} pt</span>
                      </div>
                    );
                  })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-white rounded-xl p-3 border border-[#E4DAC7]">
              <span>Kleuren: {myScores.colors}</span>
              <span>
                {state.variant === 'encore2' ? 'Kolommen+Rijen' : 'Kolommen'}:{' '}
                {myScores.cols + myScores.rows}
              </span>
              {state.variant === 'encore2' && <span>Harten: +{myScores.hearts}</span>}
              <span>Jokers (!): +{myScores.jokers}</span>
              {state.variant === 'encore2' && <span>Speciale stenen: +{myScores.unusedSpecial}</span>}
              {state.variant === 'encore2' && myScores.earlyBonus > 0 && (
                <span className="text-emerald-700">Snelle finish: +{myScores.earlyBonus}</span>
              )}
              <span className="text-red-700">Sterren: {myScores.starPenalty}</span>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm cursor-pointer"
              >
                {t.quickGame.back}
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasStarted(false);
                  setInspectPlayerIdx(null);
                  setSelectedCells([]);
                }}
                className="px-4 py-2 rounded-lg border border-[#0F4C35]/40 text-sm font-medium text-[#0F4C35] hover:bg-[#0F4C35]/5 cursor-pointer"
              >
                Andere variant
              </button>
              <button
                type="button"
                onClick={() => startMatch(playerCount, variant)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Opnieuw spelen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
