import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Dices, RotateCcw, Trophy } from 'lucide-react';
import { recordMatchResult } from '../../../../lib/firestoreService';
import { ActionBarGraphic, BonusIcon, BonusToast } from '../../rollchain/BonusIcon';
import { DiceCup3D } from '../../rollchain/DiceCup3D';
import { rcAudio } from '../../rollchain/audio';
import { getAvailableActions, type CleverMode, type CleverSettings } from '../../rollchain/types';
import { PrettySheet } from './ThinkFirstDobbleSheet';
import {
  PC_BONUS_LABELS,
  PC_COLOR_LABELS,
  applyPCFreeBonus,
  cancelPCExtraDie,
  choosePCRound4Bonus,
  commitPCMove,
  computePCScores,
  continuePCAfterActive,
  continuePCAfterPassive,
  createPCGame,
  getPCActiveDice,
  getPCFreeBonusTargets,
  getPCPassiveOfferPool,
  getPCSoloRank,
  getPCTrayDice,
  getPCValidTargets,
  hasPCValidActiveMove,
  hasPCValidPassiveMove,
  pickPCAiMove,
  rollPCDice,
  skipPCBonusOrPassive,
  startPCExtraDie,
  type PCColor,
  type PCState,
  type PCTarget,
} from './engine';

const CHIP_STYLE: Record<PCColor, string> = {
  yellow: 'bg-amber-400 text-amber-950 border-amber-600',
  blue: 'bg-blue-600 text-white border-blue-800',
  green: 'bg-emerald-600 text-white border-emerald-800',
  orange: 'bg-orange-500 text-white border-orange-700',
  purple: 'bg-purple-600 text-white border-purple-800',
  white: 'bg-[#FAF8F4] text-slate-900 border-slate-400',
};

const BOT_NAMES = ['Rook Bot', 'Ivory Bot', 'Brass Bot'];

function buildPlayers(user: User, mode: CleverMode, total: number) {
  const myName = user.displayName?.split(' ')[0] || 'Jij';
  if (mode === 'solo' || total <= 1) return [{ id: user.uid, name: myName, isAi: false }];
  const list = [{ id: user.uid, name: myName, isAi: false }];
  for (let i = 1; i < Math.min(4, total); i++) list.push({ id: `ai-${i}`, name: BOT_NAMES[i - 1], isAi: true });
  return list;
}

interface PrettyGameViewProps {
  user: User;
  playerCount: number;
  settings: CleverSettings;
  resetSignal: number;
  onBack: () => void;
  onStatusChange: (text: string) => void;
}

export function PrettyGameView({
  user,
  playerCount,
  settings,
  resetSignal,
  onBack,
  onStatusChange,
}: PrettyGameViewProps) {
  const [state, setState] = useState<PCState>(() =>
    createPCGame({
      mode: playerCount > 1 ? 'classic' : 'solo',
      players: buildPlayers(user, playerCount > 1 ? 'classic' : 'solo', playerCount),
    }),
  );
  const [rollTrigger, setRollTrigger] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [selectedDieId, setSelectedDieId] = useState<number | null>(null);
  const [pendingExtraDieId, setPendingExtraDieId] = useState<number | null>(null);
  const [extraDieConfirmed, setExtraDieConfirmed] = useState(false);
  const [inspectPlayerIdx, setInspectPlayerIdx] = useState<number | null>(null);
  const [showToast, setShowToast] = useState(false);
  const recordedRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.phase !== 'extraDie') {
      setPendingExtraDieId(null);
      setExtraDieConfirmed(false);
    }
  }, [state.phase, state.activePlayerIndex, state.passivePlayerIndex]);

  useEffect(() => {
    const mode: CleverMode = playerCount > 1 ? 'classic' : 'solo';
    recordedRef.current = null;
    setSelectedDieId(null);
    setInspectPlayerIdx(null);
    setIsAnimating(false);
    setState(createPCGame({ mode, players: buildPlayers(user, mode, playerCount) }));
  }, [playerCount, resetSignal, user]);

  useEffect(() => {
    onStatusChange(
      `Ronde ${state.round}/${state.maxRounds}${state.round <= 4 ? ' · Rondebonus' : ''}${
        state.mode === 'solo' ? ` · ${state.soloHalfTurn === 'active' ? 'Actief' : 'Passief'}` : ''
      }`,
    );
  }, [state.round, state.maxRounds, state.mode, state.soloHalfTurn, onStatusChange]);

  useEffect(() => {
    if (!state.latestEvent) return;
    rcAudio.bonusUnlock();
    setShowToast(true);
    const timer = window.setTimeout(() => setShowToast(false), 2600);
    return () => window.clearTimeout(timer);
  }, [state.latestEvent?.id]);

  const viewingIdx =
    state.phase === 'round4Choice' && state.pendingRound4Choice.length > 0
      ? state.pendingRound4Choice[0]
      : state.phase === 'freeBonus' && state.bonusQueue.length > 0
        ? state.bonusQueue[0].playerIdx
        : (state.phase === 'passiveOffer' || state.phase === 'postPassive') && state.passivePlayerIndex !== null
          ? state.passivePlayerIndex
          : state.activePlayerIndex;
  const viewingPlayer = state.players[viewingIdx];
  const displayedIdx = inspectPlayerIdx !== null && inspectPlayerIdx < state.players.length ? inspectPlayerIdx : viewingIdx;
  const displayedPlayer = state.players[displayedIdx];
  const isInspectingOpponent = inspectPlayerIdx !== null && inspectPlayerIdx !== viewingIdx;
  const isHumanTurn = !viewingPlayer.isAi && state.phase !== 'gameOver';

  // AI automation
  useEffect(() => {
    if (state.phase === 'gameOver' || isAnimating || !viewingPlayer.isAi) return;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase === 'gameOver') return prev;
        if (prev.phase === 'round4Choice' && prev.pendingRound4Choice.length > 0) {
          const idx = prev.pendingRound4Choice[0];
          if (!prev.players[idx].isAi) return prev;
          return choosePCRound4Bonus(prev, 'chooseX');
        }
        if (prev.phase === 'freeBonus' && prev.bonusQueue.length > 0) {
          const entry = prev.bonusQueue[0];
          if (!prev.players[entry.playerIdx].isAi) return prev;
          const ts = getPCFreeBonusTargets(prev.players[entry.playerIdx].sheet, entry.kind);
          if (ts.length === 0) return skipPCBonusOrPassive(prev);
          return applyPCFreeBonus(prev, [...ts].sort((a, b) => b.scoreGain - a.scoreGain)[0]);
        }
        if (prev.phase === 'readyToRoll') return rollPCDice(prev);
        if (prev.phase === 'postActive') return continuePCAfterActive(prev);
        if (prev.phase === 'postPassive') return continuePCAfterPassive(prev);
        if (prev.phase === 'selectDie' || prev.phase === 'passiveOffer') {
          const mv = pickPCAiMove(prev);
          if (mv) return commitPCMove(prev, mv.dieId, mv.target);
          return skipPCBonusOrPassive(prev);
        }
        return prev;
      });
    }, 560);
    return () => window.clearTimeout(timer);
  }, [state, isAnimating, viewingPlayer.isAi]);

  // Match result recording
  useEffect(() => {
    if (state.phase !== 'gameOver' || recordedRef.current === state.seed) return;
    recordedRef.current = state.seed;
    rcAudio.victory();
    const myScore = computePCScores(state.players[0].sheet).total;
    const won = state.winnerIds.includes(state.players[0].id);
    void recordMatchResult({
      user,
      gameType: 'yahtzee',
      mode: state.mode === 'solo' ? 'solo' : 'ai',
      difficulty: `pretty-${state.players.length}p`,
      opponentName: state.mode === 'solo' ? 'Think First Dobble Solo' : `${state.players.length - 1} AI Bots`,
      result: state.mode === 'solo' ? 'win' : won ? 'win' : 'loss',
      scoreLabel: `Think First Dobble · ${myScore} pts`,
      yahtzeeScore: Math.min(1575, Math.max(0, myScore)),
    }).catch(() => {});
  }, [state, user]);

  const activeDice = useMemo(() => getPCActiveDice(state), [state]);
  const trayDice = useMemo(() => getPCTrayDice(state), [state]);
  const passivePool = useMemo(() => getPCPassiveOfferPool(state), [state]);
  const opponentThrownDice = state.phase === 'passiveOffer' ? passivePool.opponentDice : [];
  const selectableDice = useMemo(() => {
    if (state.phase === 'passiveOffer') return passivePool.dice;
    if (state.phase === 'extraDie') return state.dice.filter((d) => !state.extraUsedDiceIdsThisTurn.includes(d.id));
    return activeDice;
  }, [state.phase, state.dice, state.extraUsedDiceIdsThisTurn, activeDice, passivePool.dice]);

  const selectedDie = selectableDice.find((d) => d.id === selectedDieId) ?? null;
  const pendingExtraDie = pendingExtraDieId !== null ? state.dice.find((d) => d.id === pendingExtraDieId) ?? null : null;
  const activeHasValidMove = useMemo(() => hasPCValidActiveMove(state), [state]);
  const passiveHasValidMove = useMemo(() => hasPCValidPassiveMove(state), [state]);

  const targetKey = (t: PCTarget) => `${t.area}:${t.row ?? ''}:${t.col ?? ''}:${t.slotIndex ?? ''}`;

  const { validTargets, targetDieMap } = useMemo(() => {
    const map = new Map<string, number>();
    if (!isHumanTurn || isAnimating) return { validTargets: [] as PCTarget[], targetDieMap: map };
    if (state.phase === 'freeBonus' && state.bonusQueue.length > 0) {
      return { validTargets: getPCFreeBonusTargets(viewingPlayer.sheet, state.bonusQueue[0].kind), targetDieMap: map };
    }
    if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer' && state.phase !== 'extraDie') {
      return { validTargets: [] as PCTarget[], targetDieMap: map };
    }
    if (state.phase === 'extraDie') {
      if (!extraDieConfirmed || !selectedDie) return { validTargets: [] as PCTarget[], targetDieMap: map };
      const ts = getPCValidTargets(viewingPlayer.sheet, selectedDie, state.dice);
      for (const t of ts) map.set(targetKey(t), selectedDie.id);
      return { validTargets: ts, targetDieMap: map };
    }
    const pool = selectedDie
      ? [selectedDie]
      : [...selectableDice].sort((a, b) => (a.color === 'white' ? 1 : 0) - (b.color === 'white' ? 1 : 0));
    const unique: PCTarget[] = [];
    for (const d of pool) {
      for (const t of getPCValidTargets(viewingPlayer.sheet, d, state.dice)) {
        const k = targetKey(t);
        if (!map.has(k)) {
          map.set(k, d.id);
          unique.push(t);
        }
      }
    }
    return { validTargets: unique, targetDieMap: map };
  }, [isHumanTurn, isAnimating, state, selectedDie, selectableDice, viewingPlayer.sheet, extraDieConfirmed]);

  const handleRoll = (isReroll = false) => {
    if (!isHumanTurn || isAnimating) return;
    const next = rollPCDice(state, isReroll);
    if (next === state) return;
    setSelectedDieId(null);
    rcAudio.cupPickup();
    rcAudio.cupShake();
    setIsAnimating(true);
    setState(next);
    setRollTrigger((n) => n + 1);
  };

  const handlePickTarget = (target: PCTarget) => {
    if (!isHumanTurn || isAnimating || isInspectingOpponent) return;
    if (state.phase === 'freeBonus') {
      rcAudio.bonusUnlock();
      setState((prev) => applyPCFreeBonus(prev, target));
      setSelectedDieId(null);
      return;
    }
    const dieId = selectedDie?.id ?? targetDieMap.get(targetKey(target));
    if (dieId === undefined) return;
    rcAudio.dieSelect();
    setState((prev) => commitPCMove(prev, dieId, target));
    setSelectedDieId(null);
  };

  const canRollNow =
    isHumanTurn && !isAnimating && state.phase === 'readyToRoll' && (state.rollsLeft > 0 || (state.mode === 'solo' && state.soloHalfTurn === 'passive'));
  const rerollAvail = getAvailableActions(viewingPlayer.sheet.actions.reroll);
  const extraAvail = getAvailableActions(viewingPlayer.sheet.actions.extraDie);
  const myScore = computePCScores(state.players[0].sheet).total;
  const soloRank = getPCSoloRank(myScore);

  const handleDieClick = (id: number) => {
    if (!isHumanTurn || isAnimating) return;
    if (state.phase === 'extraDie') {
      if (state.extraUsedDiceIdsThisTurn.includes(id)) return;
      rcAudio.dieSelect();
      setPendingExtraDieId(id);
      setExtraDieConfirmed(false);
      setSelectedDieId(id);
      return;
    }
    if (
      (state.phase === 'passiveOffer' || state.phase === 'postActive' || state.phase === 'postPassive') &&
      !selectableDice.some((d) => d.id === id) &&
      extraAvail > 0 &&
      !state.extraUsedDiceIdsThisTurn.includes(id)
    ) {
      rcAudio.bonusUnlock();
      setState((prev) => startPCExtraDie(prev));
      setPendingExtraDieId(id);
      setExtraDieConfirmed(false);
      setSelectedDieId(id);
      return;
    }
    if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer') return;
    if (!selectableDice.some((d) => d.id === id)) return;
    rcAudio.dieSelect();
    setSelectedDieId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-3">
      {/* Player score badges (click to inspect opponent scorecard) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {state.players.map((p, idx) => {
          const sc = computePCScores(p.sheet).total;
          const active = idx === viewingIdx && state.phase !== 'gameOver';
          const isDisplayed = idx === displayedIdx;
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
                  ? 'bg-amber-400/20 border-amber-400 text-amber-950 font-semibold'
                  : 'bg-white border-[#CFC3AA] text-[#2A312D] hover:border-[#0F4C35]'
              } ${isDisplayed && isInspectingOpponent ? 'ring-2 ring-cyan-500 border-cyan-500' : ''}`}
              title={idx === viewingIdx ? 'Eigen scoreblad' : `Bekijk scoreblad van ${p.name}`}
            >
              <span className="truncate max-w-[90px]">{p.name}</span>
              <span className="font-mono font-bold tabular-nums">{sc}</span>
            </button>
          );
        })}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* LEFT: 3D Dice Cup + Tray + 2 Action Bars */}
        <div className="lg:col-span-5 space-y-2.5">
          <DiceCup3D
            dice={state.dice}
            diceKey="pretty"
            rollTrigger={rollTrigger}
            selectedDieId={selectedDieId}
            hintedDieId={null}
            canSelectDice={
              isHumanTurn &&
              !isAnimating &&
              (state.phase === 'selectDie' ||
                state.phase === 'passiveOffer' ||
                state.phase === 'postActive' ||
                state.phase === 'postPassive' ||
                state.phase === 'extraDie')
            }
            canRoll={canRollNow}
            animationSpeed={settings.animationSpeed}
            reducedMotion={settings.reducedMotion}
            onSelectDie={handleDieClick}
            onRoll={() => handleRoll(false)}
            onRollAnimationComplete={() => {
              rcAudio.diceRoll();
              setIsAnimating(false);
            }}
          />

          <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#2A312D] leading-snug flex-1 min-w-[160px]">
                {state.phase === 'freeBonus' && state.bonusQueue[0]
                  ? PC_BONUS_LABELS[state.bonusQueue[0].kind]
                  : state.lastMessage}
              </p>

              {canRollNow && (
                <button
                  type="button"
                  onClick={() => handleRoll(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Dices className="w-4 h-4" />
                  Gooi {state.mode === 'solo' && state.soloHalfTurn === 'passive' ? '(passief)' : `(${state.rollsLeft})`}
                </button>
              )}

              {state.phase === 'extraDie' && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingExtraDieId(null);
                    setExtraDieConfirmed(false);
                    setSelectedDieId(null);
                    setState((prev) => cancelPCExtraDie(prev));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Annuleer extra steen
                </button>
              )}

              {((state.phase === 'passiveOffer' && !passiveHasValidMove) ||
                state.phase === 'freeBonus' ||
                (state.phase === 'selectDie' && !activeHasValidMove)) && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => setState((prev) => skipPCBonusOrPassive(prev))}
                  className="px-3 py-1.5 rounded-lg bg-[#E4DDD0] hover:bg-[#D7CEC0] text-xs font-semibold text-[#2A302C] cursor-pointer"
                >
                  Overslaan
                </button>
              )}
            </div>

            {(state.phase === 'postActive' || state.phase === 'postPassive') && isHumanTurn && (
              <div className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Beurt klaar — zet je extra steen (+1) in ({extraAvail} over) of beëindig je beurt handmatig.
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {extraAvail > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        rcAudio.bonusUnlock();
                        setState((prev) => startPCExtraDie(prev));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-pink-700 hover:bg-pink-800 text-white font-semibold cursor-pointer"
                    >
                      Extra steen inzetten ({extraAvail})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      rcAudio.dieSelect();
                      setState((prev) =>
                        prev.phase === 'postActive' ? continuePCAfterActive(prev) : continuePCAfterPassive(prev),
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white font-semibold cursor-pointer"
                  >
                    Beurt beëindigen
                  </button>
                </div>
              </div>
            )}

            {state.phase === 'extraDie' && isHumanTurn && (
              <div className="rounded-xl border border-pink-400 bg-pink-50 px-3 py-2 text-xs text-pink-950 flex flex-wrap items-center justify-between gap-2">
                {!pendingExtraDie ? (
                  <span>Extra steen (+1): kies eerst een dobbelsteen om op te pakken.</span>
                ) : !extraDieConfirmed ? (
                  <>
                    <span>
                      Steen <strong>{PC_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> opgepakt — bevestig als <strong>Extra steen (+1)</strong>?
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
                    Bevestigd: <strong>{PC_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> — klik een oplichtend vakje op het scoreblad.
                  </span>
                )}
              </div>
            )}

            {state.phase === 'round4Choice' && isHumanTurn && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setState((prev) => choosePCRound4Bonus(prev, 'chooseX'))}
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold cursor-pointer"
                >
                  Kies X (Geel/Blauw/Groen)
                </button>
                <button
                  type="button"
                  onClick={() => setState((prev) => choosePCRound4Bonus(prev, 'choose6'))}
                  className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                >
                  Kies 6 (Oranje/Paars)
                </button>
              </div>
            )}

            {state.phase !== 'passiveOffer' && selectableDice.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6A6354]">
                  {state.phase === 'extraDie' ? 'Extra steen: kies 1 van alle 6' : 'Actieve stenen'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectableDice.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleDieClick(d.id)}
                      className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-sm transition-all cursor-pointer ${
                        CHIP_STYLE[d.color]
                      } ${selectedDieId === d.id ? 'ring-3 ring-amber-400 -translate-y-0.5 scale-105' : 'hover:-translate-y-0.5'}`}
                      title={`${PC_COLOR_LABELS[d.color]} ${d.value}`}
                    >
                      {d.value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Silver Platter */}
            <div
              className={`rounded-xl border p-2.5 ${
                state.phase === 'passiveOffer'
                  ? 'bg-gradient-to-br from-slate-300 via-slate-100 to-slate-300 border-slate-600 ring-2 ring-slate-400'
                  : 'bg-gradient-to-br from-slate-200/80 via-slate-50 to-slate-200/80 border-slate-300'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5 flex items-center justify-between">
                <span>Zilveren dienblad</span>
                {state.phase === 'passiveOffer' && <span className="text-slate-950">Kies 1 steen</span>}
              </div>
              {trayDice.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic">Nog leeg.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {trayDice.map((d) => {
                    const canExtraClick =
                      (state.phase === 'postActive' || state.phase === 'postPassive') &&
                      extraAvail > 0 &&
                      !state.extraUsedDiceIdsThisTurn.includes(d.id);
                    const interactive = state.phase === 'passiveOffer' || canExtraClick;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!interactive || !isHumanTurn}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold flex items-center justify-center shadow-xs ${
                          CHIP_STYLE[d.color]
                        } ${
                          interactive
                            ? selectedDieId === d.id
                              ? 'ring-3 ring-amber-400 cursor-pointer'
                              : canExtraClick
                                ? 'ring-2 ring-pink-500 hover:-translate-y-0.5 cursor-pointer'
                                : 'hover:-translate-y-0.5 cursor-pointer'
                            : 'opacity-85 cursor-default'
                        }`}
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {state.phase === 'passiveOffer' && opponentThrownDice.length > 0 && (
              <div
                className={`rounded-xl border p-2.5 space-y-1.5 ${
                  passivePool.usingOpponentFallback
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
                    : 'bg-[#F0EAE0] border-[#CFC3AA]'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-950 flex items-center justify-between gap-2">
                  <span>Gegooide / gekozen stenen van tegenstander</span>
                  {passivePool.usingOpponentFallback && <span className="text-amber-800">Fallback actief</span>}
                </div>
                {passivePool.usingOpponentFallback && (
                  <p className="text-[11px] text-amber-900 font-medium leading-snug">
                    Geen bruikbare steen op het dienblad — je mag 1 steen van de tegenstander gebruiken!
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {opponentThrownDice.map((d) => {
                    const canPickFallback = passivePool.usingOpponentFallback;
                    const canPickAsExtra = !canPickFallback && extraAvail > 0 && !state.extraUsedDiceIdsThisTurn.includes(d.id);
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
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2 Official Action Bars (Reroll + Extra Die) */}
          <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 px-1 pb-0.5 border-b border-white/10">
              <span>Rondebonussen (R1–R4)</span>
              <span className="flex items-center gap-1">
                <BonusIcon kind="reroll" size="xs" title="R1: Opnieuw gooien" className={state.round >= 1 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="extraDie" size="xs" title="R2: Extra steen (+1)" className={state.round >= 2 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="reroll" size="xs" title="R3: Opnieuw gooien" className={state.round >= 3 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
                <BonusIcon kind="chooseColor" size="xs" title="R4: Kies X of 6" className={state.round >= 4 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
              </span>
            </div>
            <ActionBarGraphic
              icon="reroll"
              label="Opnieuw gooien"
              track={viewingPlayer.sheet.actions.reroll}
              totalSlots={6}
              canActivate={isHumanTurn && !isAnimating && rerollAvail > 0 && state.phase === 'selectDie'}
              onActivate={() => handleRoll(true)}
            />
            <ActionBarGraphic
              icon="extraDie"
              label="Extra steen (+1)"
              track={viewingPlayer.sheet.actions.extraDie}
              totalSlots={6}
              canActivate={
                isHumanTurn &&
                !isAnimating &&
                extraAvail > 0 &&
                (state.phase === 'selectDie' ||
                  state.phase === 'readyToRoll' ||
                  state.phase === 'postActive' ||
                  state.phase === 'passiveOffer' ||
                  state.phase === 'postPassive')
              }
              onActivate={() => {
                rcAudio.bonusUnlock();
                setState((prev) => startPCExtraDie(prev));
              }}
            />
          </div>
        </div>

        {/* RIGHT: Score Sheet */}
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
          <PrettySheet
            sheet={displayedPlayer.sheet}
            validTargets={isInspectingOpponent ? [] : validTargets}
            helperBanner={
              isInspectingOpponent
                ? `Scoreblad van ${displayedPlayer.name} (alleen-lezen)`
                : state.phase === 'freeBonus' && state.bonusQueue[0]
                  ? `${PC_BONUS_LABELS[state.bonusQueue[0].kind]} — klik direct een oplichtend vakje.`
                  : selectedDie
                    ? `${PC_COLOR_LABELS[selectedDie.color]} ${selectedDie.value} — klik een oplichtend vakje.`
                    : validTargets.length > 0
                      ? 'Klik direct op een oplichtend vakje om in te vullen!'
                      : null
            }
            onPickTarget={handlePickTarget}
          />
        </div>
      </div>

      {showToast && state.latestEvent && (
        <BonusToast
          icon="points"
          label={state.latestEvent.label}
          detail={state.latestEvent.detail}
        />
      )}

      {/* Game Over Modal */}
      {state.phase === 'gameOver' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">Think First Dobble voltooid!</h2>
                <p className="text-xs text-[#5E5849]">
                  Eindscore: {myScore} pt
                  {state.mode === 'solo' ? ` · ${soloRank.label} (${'★'.repeat(soloRank.stars)})` : ''}
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              {[...state.players]
                .sort((a, b) => computePCScores(b.sheet).total - computePCScores(a.sheet).total)
                .map((p, idx) => {
                  const sc = computePCScores(p.sheet);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-sm ${
                        idx === 0 ? 'bg-amber-50 border-amber-300 font-semibold' : 'bg-white border-[#E4DAC7]'
                      }`}
                    >
                      <span>#{idx + 1} {p.name} (🦉 {p.sheet.foxes}×{sc.lowest})</span>
                      <span className="font-mono font-bold">{sc.total} pt</span>
                    </div>
                  );
                })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm font-medium hover:bg-[#EFE9DC] cursor-pointer"
              >
                Terug
              </button>
              <button
                type="button"
                onClick={() => {
                  recordedRef.current = null;
                  const mode: CleverMode = playerCount > 1 ? 'classic' : 'solo';
                  setState(createPCGame({ mode, players: buildPlayers(user, mode, playerCount) }));
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Opnieuw
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
