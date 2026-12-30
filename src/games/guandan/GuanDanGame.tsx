import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Flame, Lightbulb, Play, SkipForward, Trophy, Users } from 'lucide-react';
import { CardTableLayout } from '../cards/CardTableLayout';
import { CardRulesModal } from '../cards/CardRulesModal';
import { PlayingCardSvg } from '../cards/PlayingCardSvg';
import {
  isCardSoundMuted,
  playBombSound,
  playCardClick,
  playCardSlide,
  playVictoryChime,
  setCardSoundMuted,
} from '../cards/audio';
import { recordMatchResult } from '../../lib/firestoreService';
import { RANK_LABEL, type Rank } from '../cards/types';
import {
  chooseAiGuandanMove,
  createGuandanGame,
  dealGuandanRound,
  findLegalGuandanMoves,
  isGuandanWildcard,
  isLevelCard,
  passGuandanTurn,
  playGuandanCards,
  type GuandanState,
} from './engine';
import { GUANDAN_RULES_NL } from './rulesContent';

interface GuanDanGameProps {
  user: User;
  onBack: () => void;
}

function lvLabel(r: Rank): string {
  return RANK_LABEL[r];
}

export function GuanDanGame({ user, onBack }: GuanDanGameProps) {
  const playerName = user.displayName?.split(' ')[0] || 'Jij';
  const [state, setState] = useState<GuandanState>(() => createGuandanGame(playerName));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [muted, setMuted] = useState(isCardSoundMuted());
  const recordedRoundRef = useRef<number>(0);

  const isHumanTurn = state.phase === 'playing' && state.currentPlayer === 0;

  // Drive AI turns
  useEffect(() => {
    if (state.phase !== 'playing' || state.currentPlayer === 0) return;

    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase !== 'playing' || prev.currentPlayer === 0) return prev;
        const move = chooseAiGuandanMove(prev, prev.currentPlayer);
        if (!move) {
          playCardClick();
          return passGuandanTurn(prev, prev.currentPlayer);
        }
        const res = playGuandanCards(prev, prev.currentPlayer, move);
        if (
          res.state.lastCombo?.type === 'bomb' ||
          res.state.lastCombo?.type === 'straightFlush' ||
          res.state.lastCombo?.type === 'heavenlyBomb'
        ) {
          playBombSound();
        } else {
          playCardSlide();
        }
        return res.state;
      });
    }, 780);

    return () => window.clearTimeout(timer);
  }, [state.phase, state.currentPlayer, state.passStreak, state.players]);

  // Record finished match / round
  useEffect(() => {
    if (
      (state.phase !== 'roundEnd' && state.phase !== 'matchOver') ||
      recordedRoundRef.current === state.round
    ) {
      return;
    }
    recordedRoundRef.current = state.round;
    playVictoryChime();
    const won = state.declarerTeam === 0;
    void recordMatchResult({
      user,
      gameType: 'guandan',
      mode: 'ai',
      difficulty: 'medium',
      opponentName: 'Wei & Xiao',
      result: won ? 'win' : 'loss',
      scoreLabel: `Lv ${lvLabel(state.teamLevels[0])} vs ${lvLabel(state.teamLevels[1])}`,
    }).catch(() => {});
  }, [state, user]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setCardSoundMuted(next);
  }

  function handleNewGame() {
    recordedRoundRef.current = 0;
    setSelectedIds([]);
    setErrorMsg(null);
    setState(createGuandanGame(playerName));
  }

  function handleNextRound() {
    setSelectedIds([]);
    setErrorMsg(null);
    setState((prev) =>
      dealGuandanRound({ ...prev, round: prev.round + 1 }, prev.finishedOrder),
    );
  }

  function handleToggleCard(id: string) {
    if (!isHumanTurn) return;
    playCardClick();
    setErrorMsg(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handlePlay() {
    if (!isHumanTurn || selectedIds.length === 0) return;
    const res = playGuandanCards(state, 0, selectedIds);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (
      res.state.lastCombo?.type === 'bomb' ||
      res.state.lastCombo?.type === 'straightFlush' ||
      res.state.lastCombo?.type === 'heavenlyBomb'
    ) {
      playBombSound();
    } else {
      playCardSlide();
    }
    setErrorMsg(null);
    setSelectedIds([]);
    setState(res.state);
  }

  function handlePass() {
    if (!isHumanTurn || !state.lastCombo) return;
    playCardClick();
    setErrorMsg(null);
    setSelectedIds([]);
    setState((prev) => passGuandanTurn(prev, 0));
  }

  function handleHint() {
    if (!isHumanTurn) return;
    const moves = findLegalGuandanMoves(
      state.players[0].hand,
      state.levelRank,
      state.lastCombo,
    );
    if (moves.length === 0) {
      setErrorMsg('Geen slaande zet gevonden — pas!');
      return;
    }
    playCardClick();
    setSelectedIds(moves[0].cards.map((c) => c.id));
    setErrorMsg(null);
  }

  const human = state.players[0];
  const renderPill = (idx: number) => {
    const p = state.players[idx];
    const active = state.phase === 'playing' && state.currentPlayer === idx;
    const isPartner = p.team === 0;
    return (
      <div
        className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
          active
            ? 'bg-amber-400 text-stone-950 border-amber-200 font-bold shadow-lg'
            : isPartner
              ? 'bg-emerald-800/70 text-emerald-50 border-emerald-400/50'
              : 'bg-black/40 text-stone-100 border-white/15'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span>{p.name}</span>
          {p.finishOrder !== null ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-bold">
              #{p.finishOrder}
            </span>
          ) : (
            <span className="font-mono text-[10px] opacity-80">{p.hand.length} krt</span>
          )}
        </div>
        {state.lastActionByPlayer[idx] && (
          <span className={`text-[10px] ${active ? 'text-stone-900' : 'text-amber-200'}`}>
            {state.lastActionByPlayer[idx]}
          </span>
        )}
      </div>
    );
  };

  return (
    <CardTableLayout
      title="Guan Dan"
      subtitle={`Ronde ${state.round} · Level ${lvLabel(state.levelRank)} · ♥${lvLabel(state.levelRank)} = Wildcard`}
      muted={muted}
      onToggleMute={handleToggleMute}
      onOpenRules={() => setRulesOpen(true)}
      onNewGame={handleNewGame}
      onBack={onBack}
      headerExtra={
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/35 border border-amber-300/30 text-[11px] font-mono">
          <Users className="w-3.5 h-3.5 text-emerald-300" />
          <span className="text-emerald-200">Wij: {lvLabel(state.teamLevels[0])}</span>
          <span className="opacity-50">|</span>
          <span className="text-rose-200">Zij: {lvLabel(state.teamLevels[1])}</span>
        </div>
      }
    >
      {/* North partner */}
      <div className="shrink-0 flex flex-col items-center gap-1 pt-1">
        {renderPill(2)}
        {state.tributeSummary && (
          <span className="text-[10px] text-amber-200/90 bg-black/35 px-2.5 py-0.5 rounded-full">
            {state.tributeSummary}
          </span>
        )}
      </div>

      {/* Middle row: West + Center + East */}
      <div className="flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-4 my-1">
        <div className="hidden sm:flex">{renderPill(1)}</div>

        <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-2.5">
          <div className="flex sm:hidden justify-between w-full gap-2">
            {renderPill(1)}
            {renderPill(3)}
          </div>

          <div className="w-full max-w-xl min-h-[145px] rounded-2xl bg-black/25 border border-amber-200/20 px-4 py-3 flex flex-col items-center justify-center gap-2 shadow-inner">
            {state.lastCombo ? (
              <>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  {(state.lastCombo.tier > 0) && <Flame className="w-4 h-4 text-orange-400" />}
                  <span>
                    {state.players[state.lastComboPlayer ?? 0]?.name}: {state.lastCombo.label}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1">
                  {state.lastCombo.cards.map((c) => (
                    <PlayingCardSvg
                      key={c.id}
                      card={c}
                      size="sm"
                      wildcard={isGuandanWildcard(c, state.levelRank)}
                      levelCard={isLevelCard(c, state.levelRank)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <span className="text-xs sm:text-sm text-emerald-100/75">Vrije uitkomst!</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="px-3.5 py-1 rounded-full bg-black/40 border border-white/15 text-amber-50 text-center">
              {state.message}
            </span>
            {errorMsg && (
              <span className="px-3 py-1 rounded-full bg-red-600/90 text-white font-semibold">
                {errorMsg}
              </span>
            )}
          </div>
        </div>

        <div className="hidden sm:flex">{renderPill(3)}</div>
      </div>

      {/* Controls + 27-card scrollable fanned hand */}
      <div className="shrink-0 flex flex-col items-center gap-2 pb-1">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {renderPill(0)}

          <button
            type="button"
            disabled={!isHumanTurn}
            onClick={handleHint}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold text-amber-100 cursor-pointer disabled:cursor-not-allowed"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Hint
          </button>
          <button
            type="button"
            disabled={!isHumanTurn || !state.lastCombo}
            onClick={handlePass}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-700 hover:bg-stone-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Pas
          </button>
          <button
            type="button"
            disabled={!isHumanTurn || selectedIds.length === 0}
            onClick={handlePlay}
            className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-stone-600 disabled:text-stone-300 text-xs font-bold text-stone-950 cursor-pointer disabled:cursor-not-allowed shadow"
          >
            <Play className="w-3.5 h-3.5" />
            Speel ({selectedIds.length})
          </button>
        </div>

        <div className="w-full overflow-x-auto pt-4 pb-2 flex justify-start sm:justify-center">
          <div className="flex items-end -space-x-5 sm:-space-x-4 px-4 min-w-max">
            {human.hand.map((card) => {
              const selected = selectedIds.includes(card.id);
              const wild = isGuandanWildcard(card, state.levelRank);
              const lv = isLevelCard(card, state.levelRank);
              return (
                <PlayingCardSvg
                  key={card.id}
                  card={card}
                  size="sm"
                  selected={selected}
                  playable={isHumanTurn}
                  wildcard={wild}
                  levelCard={lv && !wild}
                  badge={wild ? 'WILD' : lv ? 'LV' : undefined}
                  onClick={() => handleToggleCard(card.id)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Round End / Match Over */}
      {(state.phase === 'roundEnd' || state.phase === 'matchOver') && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#FAF8F3] text-[#17201C] border-2 border-[#C8BFA9] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#0F4C35]">
              <Trophy className="w-5 h-5" />
              <h2 className="font-display text-2xl font-semibold">
                {state.phase === 'matchOver' ? 'Match afgelopen!' : `Ronde ${state.round} klaar`}
              </h2>
            </div>

            <p className="text-sm text-[#324039]">{state.lastRoundSummary}</p>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                <p className="text-xs text-emerald-800">Wij (Jij + Noord)</p>
                <p className="font-display text-2xl font-bold text-[#0F4C35]">
                  Lv {lvLabel(state.teamLevels[0])}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-center">
                <p className="text-xs text-rose-800">Zij (West + Oost)</p>
                <p className="font-display text-2xl font-bold text-rose-900">
                  Lv {lvLabel(state.teamLevels[1])}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleNewGame}
                className="px-4 py-2 rounded-lg border border-[#C8BFA9] bg-white text-sm font-medium text-[#2F3B35] cursor-pointer"
              >
                Nieuw spel
              </button>
              {state.phase === 'roundEnd' && (
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] cursor-pointer"
                >
                  Volgende ronde
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <CardRulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        content={GUANDAN_RULES_NL}
      />
    </CardTableLayout>
  );
}
