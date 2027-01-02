import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Dices, RotateCcw, Trophy } from 'lucide-react';
import { recordMatchResult } from '../../../../lib/firestoreService';
import { ActionBarGraphic, BonusIcon, BonusToast } from '../../rollchain/BonusIcon';
import { DiceCup3D } from '../../rollchain/DiceCup3D';
import { rcAudio } from '../../rollchain/audio';
import type { CleverMode, CleverSettings } from '../../rollchain/types';
import { Clever4EverSheet } from './DoubleDutchSheet';
import {
  C4_COLOR_LABELS,
  applyC4FreeBonus,
  applyC4Polish,
  cancelC4ExtraDie,
  canC4RollNext,
  commitC4Move,
  computeC4Scores,
  continueC4AfterActive,
  continueC4AfterPassive,
  createC4Game,
  getC4ActiveDice,
  getC4FreeBonusTargets,
  getC4PassiveOfferPool,
  getC4SoloRank,
  getC4TrayDice,
  getC4ValidTargets,
  hasC4ValidPassiveMove,
  pickC4AiMove,
  rollC4Dice,
  skipC4BonusOrPassive,
  startC4ExtraDie,
  type C4Color,
  type C4State,
  type C4Target,
} from './engine';

const CHIP_STYLE: Record<C4Color, string> = {
  yellow: 'bg-amber-400 text-amber-950 border-amber-600',
  blue: 'bg-blue-600 text-white border-blue-800',
  grey: 'bg-zinc-400 text-zinc-950 border-zinc-600',
  green: 'bg-emerald-600 text-white border-emerald-800',
  pink: 'bg-pink-500 text-white border-pink-700',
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

interface Clever4EverGameViewProps {
  user: User;
  playerCount: number;
  settings: CleverSettings;
  resetSignal: number;
  onBack: () => void;
  onStatusChange: (text: string) => void;
}

export function Clever4EverGameView({
  user,
  playerCount,
  settings,
  resetSignal,
  onBack,
  onStatusChange,
}: Clever4EverGameViewProps) {
  const [state, setState] = useState<C4State>(() =>
    createC4Game({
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
    setState(createC4Game({ mode, players: buildPlayers(user, mode, playerCount) }));
  }, [playerCount, resetSignal, user]);

  useEffect(() => {
    onStatusChange(`Ronde ${state.round}/${state.maxRounds}${state.round <= 4 ? ' · Rondebonus' : ''}`);
  }, [state.round, state.maxRounds, onStatusChange]);

  useEffect(() => {
    if (!state.latestEvent) return;
    rcAudio.bonusUnlock();
    setShowToast(true);
    const t = window.setTimeout(() => setShowToast(false), 2600);
    return () => window.clearTimeout(t);
  }, [state.latestEvent?.id]);

  useEffect(() => {
    if (state.phase !== 'gameOver' || recordedRef.current === state.seed) return;
    recordedRef.current = state.seed;
    rcAudio.victory();
    const score = computeC4Scores(state.players[0].sheet).total;
    void recordMatchResult({
      user,
      gameType: 'yahtzee',
      mode: state.mode === 'classic' ? 'ai' : 'solo',
      difficulty: `c4-${state.players.length}p`,
      opponentName: state.mode === 'solo' ? 'Double Dutch Solo' : `${state.players.length - 1} AI Bots`,
      result: state.mode === 'solo' ? 'win' : state.winnerIds.includes(state.players[0].id) ? 'win' : 'loss',
      scoreLabel: `Double Dutch · ${score} pts`,
      yahtzeeScore: Math.min(1575, Math.max(0, score)),
    }).catch(() => {});
  }, [state, user]);

  const viewingIdx =
    (state.phase === 'passiveOffer' || state.phase === 'postPassive') && state.passivePlayerIndex !== null
      ? state.passivePlayerIndex
      : state.activePlayerIndex;
  const viewingPlayer = state.players[viewingIdx];
  const displayedIdx = inspectPlayerIdx !== null && inspectPlayerIdx < state.players.length ? inspectPlayerIdx : viewingIdx;
  const displayedPlayer = state.players[displayedIdx];
  const isInspectingOpponent = inspectPlayerIdx !== null && inspectPlayerIdx !== viewingIdx;
  const isHumanTurn = !viewingPlayer.isAi && state.phase !== 'gameOver';

  useEffect(() => {
    if (state.phase === 'gameOver' || isAnimating || !viewingPlayer.isAi) return;
    const t = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase === 'readyToRoll') return rollC4Dice(prev);
        if (prev.phase === 'postActive') return continueC4AfterActive(prev);
        if (prev.phase === 'postPassive') return continueC4AfterPassive(prev);
        if (prev.phase === 'freeBonus') {
          const fts = getC4FreeBonusTargets(prev);
          return fts.length ? applyC4FreeBonus(prev, fts[0]) : skipC4BonusOrPassive(prev);
        }
        if (prev.phase === 'selectDie' || prev.phase === 'passiveOffer') {
          const mv = pickC4AiMove(prev);
          if (mv) return commitC4Move(prev, mv.dieId, mv.target);
          return prev.phase === 'selectDie' && prev.rollsLeft > 0 ? rollC4Dice(prev) : skipC4BonusOrPassive(prev);
        }
        return prev;
      });
    }, 560);
    return () => window.clearTimeout(t);
  }, [state, isAnimating, viewingPlayer.isAi]);

  const activeDice = useMemo(() => getC4ActiveDice(state), [state]);
  const trayDice = useMemo(() => getC4TrayDice(state), [state]);
  const passivePool = useMemo(() => getC4PassiveOfferPool(state), [state]);
  const opponentThrownDice = state.phase === 'passiveOffer' ? passivePool.opponentDice : [];
  const selectableDice =
    state.phase === 'passiveOffer'
      ? passivePool.dice
      : state.phase === 'extraDie'
        ? state.dice.filter((d) => !state.extraUsedDiceIdsThisRound.includes(d.id))
        : activeDice;
  const selectedDie = selectableDice.find((d) => d.id === selectedDieId) ?? null;
  const pendingExtraDie = pendingExtraDieId !== null ? state.dice.find((d) => d.id === pendingExtraDieId) ?? null : null;
  const canRollNow = isHumanTurn && !isAnimating && canC4RollNext(state);
  const passiveHasValidMove = useMemo(() => hasC4ValidPassiveMove(state), [state]);

  const targetKey = (t: C4Target) => `${t.area}:${t.row ?? ''}:${t.col ?? ''}:${t.slotIndex ?? ''}:${t.greenHalf ?? ''}:${t.greyZoneId ?? ''}`;

  const { validTargets, targetDieMap } = useMemo(() => {
    const map = new Map<string, number>();
    if (!isHumanTurn || isAnimating) return { validTargets: [] as C4Target[], targetDieMap: map };
    if (state.phase === 'freeBonus') return { validTargets: getC4FreeBonusTargets(state), targetDieMap: map };
    if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer' && state.phase !== 'extraDie') {
      return { validTargets: [] as C4Target[], targetDieMap: map };
    }
    if (state.phase === 'extraDie') {
      if (!extraDieConfirmed || !selectedDie) return { validTargets: [] as C4Target[], targetDieMap: map };
      const ts = getC4ValidTargets(viewingPlayer.sheet, selectedDie, state.dice, state.polishDelta);
      for (const t of ts) map.set(targetKey(t), selectedDie.id);
      return { validTargets: ts, targetDieMap: map };
    }
    const pool = selectedDie ? [selectedDie] : [...selectableDice].sort((a, b) => (a.color === 'white' ? 1 : 0) - (b.color === 'white' ? 1 : 0));
    const list: C4Target[] = [];
    for (const d of pool) {
      const ts = getC4ValidTargets(viewingPlayer.sheet, d, state.dice, state.polishDelta);
      for (const t of ts) {
        const k = targetKey(t);
        if (!map.has(k)) {
          map.set(k, d.id);
          list.push(t);
        }
      }
    }
    return { validTargets: list, targetDieMap: map };
  }, [isHumanTurn, isAnimating, state, selectedDie, selectableDice, viewingPlayer.sheet, extraDieConfirmed]);

  const handleRoll = (reroll = false) => {
    if (!isHumanTurn || isAnimating) return;
    const next = rollC4Dice(state, reroll);
    if (next === state) return rcAudio.error();
    rcAudio.cupShake();
    setSelectedDieId(null);
    setIsAnimating(true);
    setState(next);
    setRollTrigger((n) => n + 1);
  };

  const handlePickTarget = (t: C4Target) => {
    if (!isHumanTurn || isAnimating || isInspectingOpponent) return;
    if (state.phase === 'freeBonus') {
      rcAudio.bonusUnlock();
      setState((p) => applyC4FreeBonus(p, t));
      return;
    }
    const dieId = selectedDie?.id ?? targetDieMap.get(targetKey(t));
    if (dieId === undefined) return;
    rcAudio.dieSelect();
    setState((p) => commitC4Move(p, dieId, t));
    setSelectedDieId(null);
  };

  const myScore = computeC4Scores(state.players[0].sheet).total;
  const soloRank = getC4SoloRank(myScore);
  const actions = viewingPlayer.sheet.actions;
  const extraAvail = actions.extraDie.unlocked - actions.extraDie.used;
  const activeBonus = state.phase === 'freeBonus' ? state.bonusQueue[0] : null;
  const polishAvail = actions.polishSilver.unlocked - actions.polishSilver.used;

  const handleDieClick = (id: number) => {
    if (!isHumanTurn || isAnimating) return;
    if (state.phase === 'extraDie') {
      if (state.extraUsedDiceIdsThisRound.includes(id)) return;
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
      !state.extraUsedDiceIdsThisRound.includes(id)
    ) {
      rcAudio.bonusUnlock();
      setState((prev) => startC4ExtraDie(prev));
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
      <div className="flex flex-wrap items-center gap-1.5">
        {state.players.map((p, idx) => {
          const isTurn = idx === viewingIdx && state.phase !== 'gameOver';
          const isDisplayed = idx === displayedIdx;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (idx === viewingIdx || inspectPlayerIdx === idx) setInspectPlayerIdx(null);
                else setInspectPlayerIdx(idx);
              }}
              className={`px-3 py-1 rounded-xl border text-xs flex items-center gap-2 cursor-pointer transition-all ${
                isTurn
                  ? 'bg-amber-400/40 border-amber-500 text-black font-semibold'
                  : 'bg-[#1A1C1E] border-white/15 text-slate-200 hover:border-white/40'
              } ${isDisplayed && isInspectingOpponent ? 'ring-2 ring-cyan-400 border-cyan-400' : ''}`}
              title={idx === viewingIdx ? 'Eigen scoreblad' : `Bekijk scoreblad van ${p.name}`}
            >
              <span className="font-semibold">{p.name}</span>
              <span className="font-mono font-black">{computeC4Scores(p.sheet).total} pt</span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-300">
          <span className="opacity-70">Rondebonussen:</span>
          <BonusIcon kind="reroll" size="xs" title="Ronde 1" className={state.round >= 1 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
          <BonusIcon kind="extraDie" size="xs" title="Ronde 2" className={state.round >= 2 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
          <BonusIcon kind="polishSilver" size="xs" title="Ronde 3" className={state.round >= 3 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
          <BonusIcon kind="chooseColor" size="xs" title="Ronde 4" className={state.round >= 4 ? 'ring-1 ring-amber-300' : 'opacity-40'} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div className="lg:col-span-5 space-y-2.5">
          <DiceCup3D
            dice={state.dice}
            diceKey="clever4ever"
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

          <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3 space-y-2.5 text-[#1E2420]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium flex-1 min-w-[150px]">{state.lastMessage}</p>
              {canRollNow && (
                <button
                  type="button"
                  disabled={isAnimating}
                  onClick={() => handleRoll(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-semibold cursor-pointer"
                >
                  <Dices className="w-4 h-4" />
                  Gooi ({state.rollsLeft})
                </button>
              )}
              {state.phase === 'extraDie' && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingExtraDieId(null);
                    setExtraDieConfirmed(false);
                    setSelectedDieId(null);
                    setState((p) => cancelC4ExtraDie(p));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Annuleer extra steen
                </button>
              )}
              {((state.phase === 'passiveOffer' && !passiveHasValidMove) || state.phase === 'freeBonus') && isHumanTurn && (
                <button
                  type="button"
                  onClick={() => setState((p) => skipC4BonusOrPassive(p))}
                  className="px-3 py-1.5 rounded-lg bg-[#E4DDD0] hover:bg-[#D7CEC0] text-xs font-semibold cursor-pointer"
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
                        setState((p) => startC4ExtraDie(p));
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
                      setState((p) =>
                        p.phase === 'postActive' ? continueC4AfterActive(p) : continueC4AfterPassive(p),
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
                      Steen <strong>{C4_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> opgepakt — bevestig als <strong>Extra steen (+1)</strong>?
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
                    Bevestigd: <strong>{C4_COLOR_LABELS[pendingExtraDie.color]} {pendingExtraDie.value}</strong> — klik een oplichtend vakje op het scoreblad.
                  </span>
                )}
              </div>
            )}

            {selectableDice.length > 0 && state.phase !== 'passiveOffer' && (
              <div className="flex flex-wrap gap-1.5">
                {selectableDice.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleDieClick(d.id)}
                    className={`w-10 h-10 rounded-xl border-2 font-mono text-base font-extrabold cursor-pointer ${CHIP_STYLE[d.color]} ${
                      selectedDieId === d.id ? 'ring-3 ring-amber-400 -translate-y-0.5 scale-105' : ''
                    }`}
                    title={`${C4_COLOR_LABELS[d.color]} ${d.value}`}
                  >
                    {d.value}
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-xl border p-2.5 bg-gradient-to-br from-slate-200/85 via-slate-50 to-slate-200/85 border-slate-300">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1 flex justify-between">
                <span>Zilveren dienblad ({trayDice.length})</span>
                {polishAvail > 0 && (state.phase === 'passiveOffer' || state.phase === 'extraDie') && (
                  <span className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={() => setState((p) => applyC4Polish(p, -1))}
                      className="px-1.5 rounded bg-slate-800 text-white text-[10px] font-black cursor-pointer"
                    >
                      −1
                    </button>
                    <button
                      type="button"
                      onClick={() => setState((p) => applyC4Polish(p, 1))}
                      className="px-1.5 rounded bg-slate-800 text-white text-[10px] font-black cursor-pointer"
                    >
                      +1
                    </button>
                  </span>
                )}
              </div>
              {trayDice.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic">Nog leeg.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {trayDice.map((d) => {
                    const canExtraClick =
                      (state.phase === 'postActive' || state.phase === 'postPassive') &&
                      extraAvail > 0 &&
                      !state.extraUsedDiceIdsThisRound.includes(d.id);
                    const interactive = state.phase === 'passiveOffer' || canExtraClick;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!interactive || !isHumanTurn}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-9 h-9 rounded-xl border-2 font-mono text-sm font-extrabold ${CHIP_STYLE[d.color]} ${
                          interactive
                            ? canExtraClick
                              ? 'ring-2 ring-pink-500 cursor-pointer hover:-translate-y-0.5'
                              : 'cursor-pointer'
                            : 'opacity-85 cursor-default'
                        } ${selectedDieId === d.id ? 'ring-3 ring-amber-400' : ''}`}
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
                    const canPickAsExtra = !canPickFallback && extraAvail > 0 && !state.extraUsedDiceIdsThisRound.includes(d.id);
                    const interactive = isHumanTurn && (canPickFallback || canPickAsExtra);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!interactive}
                        onClick={() => handleDieClick(d.id)}
                        className={`w-9 h-9 rounded-xl border-2 font-mono text-sm font-extrabold ${CHIP_STYLE[d.color]} ${
                          interactive ? 'cursor-pointer hover:-translate-y-0.5' : 'opacity-70 cursor-default'
                        } ${selectedDieId === d.id ? 'ring-3 ring-amber-400' : ''}`}
                      >
                        {d.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-2.5 space-y-2">
            <ActionBarGraphic
              icon="reroll"
              label="Opnieuw gooien"
              track={actions.reroll}
              endBonus="fox"
              canActivate={isHumanTurn && !isAnimating && state.phase === 'selectDie' && actions.reroll.unlocked - actions.reroll.used > 0}
              onActivate={() => handleRoll(true)}
            />
            <ActionBarGraphic
              icon="extraDie"
              label="Extra steen (+1)"
              track={actions.extraDie}
              endBonus="freePink"
              canActivate={
                isHumanTurn &&
                !isAnimating &&
                actions.extraDie.unlocked - actions.extraDie.used > 0 &&
                (state.phase === 'selectDie' ||
                  state.phase === 'readyToRoll' ||
                  state.phase === 'postActive' ||
                  state.phase === 'passiveOffer' ||
                  state.phase === 'postPassive')
              }
              onActivate={() => setState((p) => startC4ExtraDie(p))}
            />
            <ActionBarGraphic
              icon="polishSilver"
              label={`Zilver polijsten (±1)${state.polishDelta !== 0 ? ` · nu ${state.polishDelta > 0 ? '+' : ''}${state.polishDelta}` : ''}`}
              track={actions.polishSilver}
              endBonus="freeBlue"
              canActivate={isHumanTurn && !isAnimating && polishAvail > 0 && (state.phase === 'passiveOffer' || state.phase === 'extraDie' || state.phase === 'selectDie')}
              onActivate={() => setState((p) => applyC4Polish(p, 1))}
            />
          </div>
        </div>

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
          <Clever4EverSheet
            sheet={displayedPlayer.sheet}
            validTargets={isInspectingOpponent ? [] : validTargets}
            isBonusBanner={!isInspectingOpponent && Boolean(activeBonus)}
            helperBanner={
              isInspectingOpponent
                ? `Scoreblad van ${displayedPlayer.name} (alleen-lezen)`
                : activeBonus
                  ? `${activeBonus.effect.label} — klik direct een oplichtend vakje.`
                  : state.polishDelta !== 0
                    ? `Zilver polijsten actief (${state.polishDelta > 0 ? '+' : ''}${state.polishDelta}) — klik direct een vakje.`
                    : validTargets.length > 0
                      ? 'Klik direct op een oplichtend vakje om meteen in te vullen!'
                      : null
            }
            onPickTarget={handlePickTarget}
          />
        </div>
      </div>

      {showToast && state.latestEvent && (
        <BonusToast icon={state.latestEvent.icon} label={state.latestEvent.label} detail={state.latestEvent.detail} />
      )}

      {state.phase === 'gameOver' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">Double Dutch voltooid!</h2>
                <p className="text-xs text-[#5E5849]">
                  {myScore} pt {state.mode === 'solo' ? `· ${soloRank.label} (${'★'.repeat(soloRank.stars)})` : ''}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {[...state.players]
                .sort((a, b) => computeC4Scores(b.sheet).total - computeC4Scores(a.sheet).total)
                .map((p, i) => (
                  <div key={p.id} className={`flex justify-between px-3 py-2 rounded-xl border ${i === 0 ? 'bg-amber-50 border-amber-300 font-semibold' : 'bg-white border-[#E4DAC7]'}`}>
                    <span>#{i + 1} {p.name}</span>
                    <span className="font-mono font-bold">{computeC4Scores(p.sheet).total} pt</span>
                  </div>
                ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onBack} className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm cursor-pointer">Terug</button>
              <button
                type="button"
                onClick={() => {
                  recordedRef.current = null;
                  setInspectPlayerIdx(null);
                  const mode: CleverMode = playerCount > 1 ? 'classic' : 'solo';
                  setState(createC4Game({ mode, players: buildPlayers(user, mode, playerCount) }));
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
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
