import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Check, Flame, Trophy } from 'lucide-react';
import { CardTableLayout } from '../cards/CardTableLayout';
import { CardRulesModal } from '../cards/CardRulesModal';
import { PlayingCardSvg } from '../cards/PlayingCardSvg';
import {
  isCardSoundMuted,
  playCardClick,
  playCardSlide,
  playPenaltySound,
  playTrickWin,
  playVictoryChime,
  setCardSoundMuted,
} from '../cards/audio';
import { recordMatchResult } from '../../lib/firestoreService';
import {
  advanceAfterHeartsTrick,
  applyHeartsPassing,
  cardPenaltyPoints,
  chooseAiHeartsCard,
  createHeartsGame,
  dealHeartsRound,
  getHeartsWinnerIndex,
  getLegalHeartsCards,
  isQueenOfSpades,
  playHeartsCard,
  type HeartsState,
} from './engine';
import { HEARTS_RULES_NL } from './rulesContent';

interface HeartsGameProps {
  user: User;
  onBack: () => void;
}

export function HeartsGame({ user, onBack }: HeartsGameProps) {
  const playerName = user.displayName?.split(' ')[0] || 'Jij';
  const [state, setState] = useState<HeartsState>(() => createHeartsGame(playerName));
  const [rulesOpen, setRulesOpen] = useState(false);
  const [muted, setMuted] = useState(isCardSoundMuted());
  const recordedRef = useRef(false);

  const legalIds = useMemo(() => {
    if (state.phase !== 'playing' || state.currentPlayer !== 0) return new Set<string>();
    return new Set(getLegalHeartsCards(state, 0).map((c) => c.id));
  }, [state]);

  // AI turn driver
  useEffect(() => {
    if (state.phase === 'playing' && state.currentPlayer !== 0) {
      const timer = window.setTimeout(() => {
        setState((prev) => {
          if (prev.phase !== 'playing' || prev.currentPlayer === 0) return prev;
          const card = chooseAiHeartsCard(prev, prev.currentPlayer);
          playCardSlide();
          return playHeartsCard(prev, prev.currentPlayer, card.id);
        });
      }, 620);
      return () => window.clearTimeout(timer);
    }

    if (state.phase === 'trickEnd') {
      const pts = state.lastTrickCards.reduce((s, t) => s + cardPenaltyPoints(t.card), 0);
      if (pts > 0 && state.lastTrickWinner === 0) playPenaltySound();
      else playTrickWin();

      const timer = window.setTimeout(() => {
        setState((prev) => advanceAfterHeartsTrick(prev));
      }, 1350);
      return () => window.clearTimeout(timer);
    }
  }, [state.phase, state.currentPlayer, state.trick.length, state.trickNumber]);

  // Record finished match once
  useEffect(() => {
    if (state.phase !== 'gameOver' || recordedRef.current) return;
    recordedRef.current = true;
    const winnerIdx = getHeartsWinnerIndex(state);
    playVictoryChime();
    void recordMatchResult({
      user,
      gameType: 'hearts',
      mode: 'ai',
      difficulty: 'medium',
      opponentName: 'Anna, Bram & Clara',
      result: winnerIdx === 0 ? 'win' : 'loss',
      scoreLabel: `${state.players[0].totalPoints} pts (winnaar: ${state.players[winnerIdx].totalPoints})`,
    }).catch(() => {});
  }, [state, user]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setCardSoundMuted(next);
  }

  function handleNewGame() {
    recordedRef.current = false;
    setState(createHeartsGame(playerName));
  }

  function handleCardClick(cardId: string) {
    if (state.phase === 'passing') {
      playCardClick();
      setState((prev) => {
        const has = prev.humanPassSelection.includes(cardId);
        if (has) {
          return {
            ...prev,
            humanPassSelection: prev.humanPassSelection.filter((id) => id !== cardId),
          };
        }
        if (prev.humanPassSelection.length >= 3) return prev;
        return {
          ...prev,
          humanPassSelection: [...prev.humanPassSelection, cardId],
        };
      });
      return;
    }

    if (state.phase === 'playing' && state.currentPlayer === 0 && legalIds.has(cardId)) {
      playCardSlide();
      setState((prev) => playHeartsCard(prev, 0, cardId));
    }
  }

  function handleConfirmPass() {
    if (state.humanPassSelection.length !== 3) return;
    playCardSlide();
    setState((prev) => applyHeartsPassing(prev, prev.humanPassSelection));
  }

  function handleNextRound() {
    playCardSlide();
    setState((prev) => dealHeartsRound(prev, prev.round + 1));
  }

  const passLabel =
    state.passDir === 'left'
      ? '← Links'
      : state.passDir === 'right'
        ? 'Rechts →'
        : state.passDir === 'across'
          ? '↑ Overkant'
          : 'Bewaren';

  const trickByPlayer = new Map(state.trick.map((t) => [t.playerIndex, t.card]));
  const human = state.players[0];
  const west = state.players[1];
  const north = state.players[2];
  const east = state.players[3];

  const renderPlayerPill = (idx: number) => {
    const p = state.players[idx];
    const active = state.phase === 'playing' && state.currentPlayer === idx;
    return (
      <div
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
          active
            ? 'bg-amber-400 text-stone-950 border-amber-200 font-bold shadow-lg'
            : 'bg-black/35 text-stone-100 border-white/15'
        }`}
      >
        <span className="truncate max-w-[90px]">{p.name}</span>
        <span className="px-1.5 py-0.5 rounded bg-black/20 font-mono text-[11px]">
          {p.totalPoints}
          {p.roundPoints > 0 && <span className={active ? 'text-red-800' : 'text-red-300'}> (+{p.roundPoints})</span>}
        </span>
        {idx !== 0 && <span className="opacity-75 font-mono text-[10px]">{p.hand.length} krt</span>}
      </div>
    );
  };

  return (
    <CardTableLayout
      title="Hearts"
      subtitle={`Ronde ${state.round} · Doorgeven: ${passLabel}`}
      muted={muted}
      onToggleMute={handleToggleMute}
      onOpenRules={() => setRulesOpen(true)}
      onNewGame={handleNewGame}
      onBack={onBack}
      headerExtra={
        state.heartsBroken ? (
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-600/25 border border-red-400/50 text-[11px] font-semibold text-red-100">
            <Flame className="w-3 h-3" />
            Harten gebroken
          </span>
        ) : null
      }
    >
      {/* Top seat (North) */}
      <div className="shrink-0 flex flex-col items-center gap-1.5 pt-1">
        {renderPlayerPill(north.index)}
        <div className="flex items-center justify-center -space-x-6">
          {north.hand.slice(0, Math.min(north.hand.length, 9)).map((c) => (
            <PlayingCardSvg key={c.id} faceDown size="xs" />
          ))}
        </div>
      </div>

      {/* Middle row: West + Center Trick + East */}
      <div className="flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-4 my-1">
        {/* West seat */}
        <div className="hidden sm:flex flex-col items-center gap-2 w-28 shrink-0">
          {renderPlayerPill(west.index)}
          <div className="flex flex-col items-center -space-y-10">
            {west.hand.slice(0, Math.min(west.hand.length, 6)).map((c) => (
              <PlayingCardSvg key={c.id} faceDown size="xs" className="rotate-90" />
            ))}
          </div>
        </div>

        {/* Center felt trick area */}
        <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-3">
          {/* Mobile pills for West/East */}
          <div className="flex sm:hidden items-center justify-between w-full px-1 gap-2">
            {renderPlayerPill(west.index)}
            {renderPlayerPill(east.index)}
          </div>

          <div className="relative w-full max-w-[340px] h-[200px] sm:h-[225px] rounded-2xl bg-black/20 border border-amber-200/20 flex items-center justify-center shadow-inner">
            {/* North played */}
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2">
              {trickByPlayer.has(2) && (
                <PlayingCardSvg
                  card={trickByPlayer.get(2)}
                  size="sm"
                  penalty={cardPenaltyPoints(trickByPlayer.get(2)!) > 0}
                />
              )}
            </div>
            {/* West played */}
            <div className="absolute left-3.5 sm:left-6 top-1/2 -translate-y-1/2">
              {trickByPlayer.has(1) && (
                <PlayingCardSvg
                  card={trickByPlayer.get(1)}
                  size="sm"
                  penalty={cardPenaltyPoints(trickByPlayer.get(1)!) > 0}
                />
              )}
            </div>
            {/* East played */}
            <div className="absolute right-3.5 sm:right-6 top-1/2 -translate-y-1/2">
              {trickByPlayer.has(3) && (
                <PlayingCardSvg
                  card={trickByPlayer.get(3)}
                  size="sm"
                  penalty={cardPenaltyPoints(trickByPlayer.get(3)!) > 0}
                />
              )}
            </div>
            {/* South played */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2">
              {trickByPlayer.has(0) && (
                <PlayingCardSvg
                  card={trickByPlayer.get(0)}
                  size="sm"
                  penalty={cardPenaltyPoints(trickByPlayer.get(0)!) > 0}
                />
              )}
            </div>

            {state.trick.length === 0 && state.phase === 'playing' && (
              <span className="text-xs font-medium text-emerald-100/70">
                Slag {state.trickNumber} / 13
              </span>
            )}
          </div>

          {/* Status & Action bar */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
            <span className="px-3.5 py-1.5 rounded-full bg-black/40 border border-white/15 text-amber-50 text-center">
              {state.message}
            </span>
            {state.phase === 'passing' && (
              <button
                type="button"
                disabled={state.humanPassSelection.length !== 3}
                onClick={handleConfirmPass}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 disabled:bg-stone-600 disabled:text-stone-300 text-stone-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:cursor-not-allowed shadow"
              >
                <Check className="w-4 h-4" />
                Geef 3 kaarten door ({state.humanPassSelection.length}/3)
              </button>
            )}
          </div>
        </div>

        {/* East seat */}
        <div className="hidden sm:flex flex-col items-center gap-2 w-28 shrink-0">
          {renderPlayerPill(east.index)}
          <div className="flex flex-col items-center -space-y-10">
            {east.hand.slice(0, Math.min(east.hand.length, 6)).map((c) => (
              <PlayingCardSvg key={c.id} faceDown size="xs" className="rotate-90" />
            ))}
          </div>
        </div>
      </div>

      {/* South (Human) Hand */}
      <div className="shrink-0 flex flex-col items-center gap-1.5 pb-1">
        {renderPlayerPill(human.index)}
        <div className="w-full overflow-x-auto pt-4 pb-1 flex justify-center">
          <div className="flex items-end -space-x-4 sm:-space-x-3 px-4 min-w-max">
            {human.hand.map((card) => {
              const selected = state.humanPassSelection.includes(card.id);
              const isTurn = state.phase === 'playing' && state.currentPlayer === 0;
              const isLegal = state.phase === 'passing' || (isTurn && legalIds.has(card.id));
              const disabled = isTurn && !legalIds.has(card.id);

              return (
                <PlayingCardSvg
                  key={card.id}
                  card={card}
                  size="md"
                  selected={selected}
                  playable={isLegal}
                  disabled={disabled}
                  penalty={isQueenOfSpades(card)}
                  badge={isQueenOfSpades(card) ? '13' : undefined}
                  onClick={() => handleCardClick(card.id)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Round End / Game Over overlay */}
      {(state.phase === 'roundEnd' || state.phase === 'gameOver') && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#FAF8F3] text-[#17201C] border-2 border-[#C8BFA9] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#0F4C35]">
              <Trophy className="w-5 h-5" />
              <h2 className="font-display text-2xl font-semibold">
                {state.phase === 'gameOver' ? 'Eindstand Hearts' : `Stand na ronde ${state.round}`}
              </h2>
            </div>

            {state.moonShooter !== null && (
              <p className="text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 rounded-lg px-3 py-2">
                {state.players[state.moonShooter].name} schoot de Maan! (0 punten, rest +26)
              </p>
            )}

            <div className="divide-y divide-[#E5DFD2] rounded-xl border border-[#DED8C8] bg-white overflow-hidden">
              {[...state.players]
                .sort((a, b) => a.totalPoints - b.totalPoints)
                .map((p, rank) => (
                  <div
                    key={p.index}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                      rank === 0 ? 'bg-emerald-50 font-bold' : ''
                    }`}
                  >
                    <span>
                      {rank + 1}. {p.name}
                    </span>
                    <span className="font-mono">
                      +{p.roundPoints} · <strong>{p.totalPoints}</strong> pts
                    </span>
                  </div>
                ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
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
        content={HEARTS_RULES_NL}
      />
    </CardTableLayout>
  );
}
