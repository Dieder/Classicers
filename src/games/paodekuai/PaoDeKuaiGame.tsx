import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertTriangle, ArrowRight, Flame, Lightbulb, Play, SkipForward, Trophy } from 'lucide-react';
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
import {
  chooseAiPdkMove,
  createPdkGame,
  dealPdkRound,
  findLegalPdkMoves,
  getPdkHintCards,
  passPdkTurn,
  playPdkCards,
  type PdkState,
} from './engine';
import { PDK_RULES_NL } from './rulesContent';

interface PaoDeKuaiGameProps {
  user: User;
  onBack: () => void;
}

export function PaoDeKuaiGame({ user, onBack }: PaoDeKuaiGameProps) {
  const playerName = user.displayName?.split(' ')[0] || 'Jij';
  const [state, setState] = useState<PdkState>(() => createPdkGame(playerName));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [muted, setMuted] = useState(isCardSoundMuted());
  const roundRecordedRef = useRef<number>(0);

  const isHumanTurn = state.phase === 'playing' && state.currentPlayer === 0;
  const canPass =
    isHumanTurn &&
    state.lastCombo !== null &&
    findLegalPdkMoves(
      state.players[0].hand,
      state.lastCombo,
      false,
      state.players[1].hand.length === 1,
    ).length === 0;

  // AI turn driver
  useEffect(() => {
    if (state.phase !== 'playing' || state.currentPlayer === 0) return;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase !== 'playing' || prev.currentPlayer === 0) return prev;
        const move = chooseAiPdkMove(prev, prev.currentPlayer);
        if (!move) {
          playCardClick();
          return passPdkTurn(prev, prev.currentPlayer).state;
        }
        const res = playPdkCards(prev, prev.currentPlayer, move);
        if (res.state.lastCombo?.type === 'bomb') playBombSound();
        else playCardSlide();
        return res.state;
      });
    }, 820);
    return () => window.clearTimeout(timer);
  }, [state.phase, state.currentPlayer, state.passStreak, state.players]);

  // Record finished round
  useEffect(() => {
    if (state.phase !== 'roundEnd' || roundRecordedRef.current === state.round) return;
    roundRecordedRef.current = state.round;
    playVictoryChime();
    void recordMatchResult({
      user,
      gameType: 'paodekuai',
      mode: 'ai',
      difficulty: 'medium',
      opponentName: 'Lin & Mei',
      result: state.winnerIndex === 0 ? 'win' : 'loss',
      scoreLabel: `Ronde ${state.round}: ${state.players[0].score} pts`,
    }).catch(() => {});
  }, [state, user]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setCardSoundMuted(next);
  }

  function handleNewGame() {
    roundRecordedRef.current = 0;
    setSelectedIds([]);
    setErrorMsg(null);
    setState(createPdkGame(playerName));
  }

  function handleNextRound() {
    setSelectedIds([]);
    setErrorMsg(null);
    setState((prev) => dealPdkRound(prev, prev.round + 1, prev.winnerIndex));
  }

  function handleToggleCard(id: string) {
    if (!isHumanTurn) return;
    playCardClick();
    setErrorMsg(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handlePlay() {
    if (!isHumanTurn || selectedIds.length === 0) return;
    const res = playPdkCards(state, 0, selectedIds);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (res.state.lastCombo?.type === 'bomb') playBombSound();
    else playCardSlide();
    setErrorMsg(null);
    setSelectedIds([]);
    setState(res.state);
  }

  function handlePass() {
    if (!isHumanTurn) return;
    const res = passPdkTurn(state, 0);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    playCardClick();
    setErrorMsg(null);
    setSelectedIds([]);
    setState(res.state);
  }

  function handleHint() {
    if (!isHumanTurn) return;
    const hint = getPdkHintCards(state, 0);
    if (hint) {
      playCardClick();
      setSelectedIds(hint);
      setErrorMsg(null);
    } else {
      setErrorMsg('Geen slaande combinatie — pas!');
    }
  }

  const human = state.players[0];
  const leftAi = state.players[1];
  const rightAi = state.players[2];

  const renderOpponent = (p: typeof leftAi) => {
    const active = state.phase === 'playing' && state.currentPlayer === p.index;
    const oneCard = p.hand.length === 1;
    return (
      <div
        className={`flex flex-col items-center gap-1.5 px-3 py-2 rounded-2xl border transition-colors min-w-[130px] ${
          active
            ? 'bg-amber-400/20 border-amber-300 shadow-lg'
            : 'bg-black/30 border-white/15'
        }`}
      >
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-amber-50">{p.name}</span>
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-black/30 text-amber-100">
            {p.score} pts
          </span>
        </div>
        <div className="flex items-center gap-1">
          {oneCard && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold animate-pulse">
              <AlertTriangle className="w-3 h-3" />
              1 krt!
            </span>
          )}
          <span className="text-[11px] text-emerald-100/85 font-mono">{p.hand.length} kaarten</span>
        </div>
        <div className="flex items-center -space-x-6">
          {p.hand.slice(0, Math.min(p.hand.length, 6)).map((c) => (
            <PlayingCardSvg key={c.id} faceDown size="xs" />
          ))}
        </div>
        {state.lastActionByPlayer[p.index] && (
          <span className="text-[10px] font-semibold text-amber-200">
            {state.lastActionByPlayer[p.index]}
          </span>
        )}
      </div>
    );
  };

  return (
    <CardTableLayout
      title="Pao De Kuai"
      subtitle={`Run Fast · Ronde ${state.round} · 48 kaarten`}
      muted={muted}
      onToggleMute={handleToggleMute}
      onOpenRules={() => setRulesOpen(true)}
      onNewGame={handleNewGame}
      onBack={onBack}
    >
      {/* Opponents top row */}
      <div className="shrink-0 flex items-start justify-around gap-3 pt-1">
        {renderOpponent(rightAi)}
        {renderOpponent(leftAi)}
      </div>

      {/* Center played combination zone */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 my-2">
        <div className="w-full max-w-lg min-h-[150px] rounded-2xl bg-black/25 border border-amber-200/20 px-4 py-4 flex flex-col items-center justify-center gap-2 shadow-inner">
          {state.lastCombo ? (
            <>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                {state.lastCombo.type === 'bomb' && <Flame className="w-4 h-4 text-orange-400" />}
                <span>
                  {state.players[state.lastComboPlayer ?? 0]?.name}: {state.lastCombo.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {state.lastCombo.cards.map((c) => (
                  <PlayingCardSvg
                    key={c.id}
                    card={c}
                    size="sm"
                    wildcard={state.lastCombo?.type === 'bomb'}
                  />
                ))}
              </div>
            </>
          ) : (
            <span className="text-xs sm:text-sm text-emerald-100/75">
              {state.mustInclude3Spades ? 'Open de ronde met een combinatie met ♠3' : 'Vrije uitkomst!'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="px-3.5 py-1.5 rounded-full bg-black/40 border border-white/15 text-amber-50 text-center">
            {state.message}
          </span>
          {errorMsg && (
            <span className="px-3 py-1 rounded-full bg-red-600/90 text-white font-semibold">
              {errorMsg}
            </span>
          )}
        </div>
      </div>

      {/* Action buttons + Human hand */}
      <div className="shrink-0 flex flex-col items-center gap-2 pb-1">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-black/35 border border-white/15 text-xs flex items-center gap-2">
            <span className="font-semibold text-amber-50">{human.name}</span>
            <span className="font-mono text-amber-200">{human.score} pts</span>
            <span className="text-emerald-100/70">· {human.hand.length} krt</span>
          </div>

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
            disabled={!canPass}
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

        <div className="w-full overflow-x-auto pt-4 pb-1 flex justify-center">
          <div className="flex items-end -space-x-5 sm:-space-x-3 px-4 min-w-max">
            {human.hand.map((card) => {
              const selected = selectedIds.includes(card.id);
              const isThreeSpades = state.mustInclude3Spades && card.suit === 'S' && card.rank === 3;
              return (
                <PlayingCardSvg
                  key={card.id}
                  card={card}
                  size="md"
                  selected={selected}
                  playable={isHumanTurn}
                  wildcard={isThreeSpades}
                  badge={isThreeSpades ? 'START' : undefined}
                  onClick={() => handleToggleCard(card.id)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Round End Modal */}
      {state.phase === 'roundEnd' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#FAF8F3] text-[#17201C] border-2 border-[#C8BFA9] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#0F4C35]">
              <Trophy className="w-5 h-5" />
              <h2 className="font-display text-2xl font-semibold">
                Ronde {state.round} gewonnen door {state.players[state.winnerIndex ?? 0].name}!
              </h2>
            </div>

            <div className="divide-y divide-[#E5DFD2] rounded-xl border border-[#DED8C8] bg-white overflow-hidden">
              {[...state.players]
                .sort((a, b) => b.score - a.score)
                .map((p) => (
                  <div
                    key={p.index}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                      p.index === state.winnerIndex ? 'bg-emerald-50 font-bold' : ''
                    }`}
                  >
                    <span>
                      {p.name} ({p.hand.length} over)
                    </span>
                    <span className="font-mono">
                      <span className={p.lastRoundDelta >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                        {p.lastRoundDelta >= 0 ? `+${p.lastRoundDelta}` : p.lastRoundDelta}
                      </span>{' '}
                      · <strong>{p.score}</strong> pts
                    </span>
                  </div>
                ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleNewGame}
                className="px-4 py-2 rounded-lg border border-[#C8BFA9] bg-white text-sm font-medium text-[#2F3B35] cursor-pointer"
              >
                Nieuw spel
              </button>
              <button
                type="button"
                onClick={handleNextRound}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] cursor-pointer"
              >
                Volgende ronde
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <CardRulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        content={PDK_RULES_NL}
      />
    </CardTableLayout>
  );
}
