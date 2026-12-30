import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Sparkles, Trophy } from 'lucide-react';
import { CardTableLayout } from '../cards/CardTableLayout';
import { CardRulesModal } from '../cards/CardRulesModal';
import { PlayingCardSvg } from '../cards/PlayingCardSvg';
import {
  isCardSoundMuted,
  playCardPair,
  playCardSlide,
  playPenaltySound,
  playVictoryChime,
  setCardSoundMuted,
} from '../cards/audio';
import { recordMatchResult } from '../../lib/firestoreService';
import { RANK_LABEL } from '../cards/types';
import {
  createOldMaidGame,
  drawOldMaidCard,
  isOldMaidCard,
  type OldMaidState,
} from './engine';
import { OLDMAID_RULES_NL } from './rulesContent';

interface OldMaidGameProps {
  user: User;
  onBack: () => void;
}

export function OldMaidGame({ user, onBack }: OldMaidGameProps) {
  const playerName = user.displayName?.split(' ')[0] || 'Jij';
  const [state, setState] = useState<OldMaidState>(() => createOldMaidGame(playerName));
  const [rulesOpen, setRulesOpen] = useState(false);
  const [muted, setMuted] = useState(isCardSoundMuted());
  const recordedRef = useRef(false);

  const isHumanTurn = state.phase === 'playing' && state.currentPlayer === 0;

  // Drive AI turns
  useEffect(() => {
    if (state.phase !== 'playing' || state.currentPlayer === 0) return;

    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.phase !== 'playing' || prev.currentPlayer === 0) return prev;
        const donorLen = prev.players[prev.drawFromPlayer].hand.length;
        const pick = Math.floor(Math.random() * Math.max(1, donorLen));
        const next = drawOldMaidCard(prev, pick);
        if (next.lastPairedRank !== null) playCardPair();
        else playCardSlide();
        return next;
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [state.phase, state.currentPlayer, state.turnCount]);

  // Record finished match
  useEffect(() => {
    if (state.phase !== 'gameOver' || recordedRef.current) return;
    recordedRef.current = true;
    const isLoser = state.loserIndex === 0;
    if (isLoser) playPenaltySound();
    else playVictoryChime();

    const finish = state.players[0].finishedOrder ?? 4;
    void recordMatchResult({
      user,
      gameType: 'oldmaid',
      mode: 'ai',
      difficulty: 'medium',
      opponentName: 'Bas, Evi & Milan',
      result: isLoser ? 'loss' : finish === 1 ? 'win' : 'draw',
      scoreLabel: isLoser ? 'Bleef over met ♠Q' : `${finish}e plaats (veilig)`,
    }).catch(() => {});
  }, [state, user]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setCardSoundMuted(next);
  }

  function handleNewGame() {
    recordedRef.current = false;
    setState(createOldMaidGame(playerName));
  }

  function handlePickCard(donorIdx: number, cardIdx: number) {
    if (!isHumanTurn || donorIdx !== state.drawFromPlayer) return;
    const next = drawOldMaidCard(state, cardIdx);
    if (next.lastPairedRank !== null) playCardPair();
    else playCardSlide();
    setState(next);
  }

  const renderSeat = (idx: number, layout: 'top' | 'side') => {
    const p = state.players[idx];
    const isDonor = isHumanTurn && state.drawFromPlayer === idx;
    const isActive = state.phase === 'playing' && state.currentPlayer === idx;
    const isSafe = p.hand.length === 0;

    return (
      <div
        className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl border transition-all ${
          isDonor
            ? 'bg-amber-400/20 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.3)]'
            : isActive
              ? 'bg-emerald-500/20 border-emerald-300'
              : 'bg-black/25 border-white/10'
        } ${layout === 'side' ? 'min-w-[130px] max-w-[210px]' : ''}`}
      >
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-amber-50">{p.name}</span>
          {isSafe ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/30 border border-emerald-300/60 text-emerald-100 text-[10px] font-bold">
              Veilig #{p.finishedOrder}
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[10px] text-amber-100">
              {p.hand.length} krt
            </span>
          )}
        </div>

        {isDonor && (
          <span className="text-[11px] font-bold text-amber-200 animate-pulse">
            Klik een kaart om te trekken
          </span>
        )}

        <div className="flex flex-wrap items-center justify-center -space-x-5 sm:-space-x-4 max-w-full px-3 py-1">
          {p.hand.map((c, ci) => (
            <PlayingCardSvg
              key={c.id}
              faceDown
              size={isDonor ? 'sm' : 'xs'}
              playable={isDonor}
              onClick={isDonor ? () => handlePickCard(idx, ci) : undefined}
              title={isDonor ? `Trek kaart ${ci + 1} van ${p.name}` : undefined}
            />
          ))}
        </div>

        <span className="text-[10px] text-emerald-100/75">{p.pairsDiscarded} paren afgelegd</span>
      </div>
    );
  };

  const human = state.players[0];

  return (
    <CardTableLayout
      title="Old Maid"
      subtitle={`Zwarte Piet · ♣Q uit de stok · Beurt ${state.turnCount}`}
      muted={muted}
      onToggleMute={handleToggleMute}
      onOpenRules={() => setRulesOpen(true)}
      onNewGame={handleNewGame}
      onBack={onBack}
    >
      {/* Top seat (Evi) */}
      <div className="shrink-0 flex justify-center pt-1">{renderSeat(2, 'top')}</div>

      {/* Middle row: West (Bas) · Center feed · East (Milan) */}
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 my-2">
        <div className="hidden sm:flex justify-start">{renderSeat(1, 'side')}</div>

        {/* Center status & last draw preview */}
        <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-3">
          <div className="flex sm:hidden items-stretch justify-center gap-2 w-full">
            {renderSeat(1, 'top')}
            {renderSeat(3, 'top')}
          </div>

          <div className="rounded-2xl bg-black/25 border border-amber-200/20 px-5 py-3.5 flex flex-col items-center gap-2.5 max-w-sm w-full text-center shadow-inner">
            <div className="flex items-center gap-3">
              {state.lastDrawnCard && state.lastActor === 0 ? (
                <PlayingCardSvg
                  card={state.lastDrawnCard}
                  size="sm"
                  oldMaidHighlight={isOldMaidCard(state.lastDrawnCard)}
                  badge={isOldMaidCard(state.lastDrawnCard) ? 'OEF!' : state.lastPairedRank ? 'PAAR' : undefined}
                />
              ) : (
                <PlayingCardSvg faceDown size="sm" />
              )}
              <div className="text-left text-xs space-y-1">
                <p className="font-semibold text-amber-200 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {state.lastPairedRank
                    ? `Paar ${RANK_LABEL[state.lastPairedRank]} afgelegd!`
                    : 'Laatste actie'}
                </p>
                <p className="text-emerald-50/90 leading-snug">{state.message}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden sm:flex justify-end">{renderSeat(3, 'side')}</div>
      </div>

      {/* South (Human) Hand */}
      <div className="shrink-0 flex flex-col items-center gap-1.5 pb-1">
        <div
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs ${
            isHumanTurn
              ? 'bg-amber-400 text-stone-950 border-amber-200 font-bold shadow'
              : 'bg-black/35 text-stone-100 border-white/15'
          }`}
        >
          <span>{human.name}</span>
          {human.hand.length === 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
              Veilig #{human.finishedOrder}
            </span>
          ) : (
            <span className="font-mono text-[11px]">{human.hand.length} kaarten</span>
          )}
          <span className="opacity-75 text-[10px]">· {human.pairsDiscarded} paren weg</span>
        </div>

        <div className="w-full overflow-x-auto pt-2 pb-1 flex justify-center">
          <div className="flex items-end -space-x-2 sm:-space-x-1 px-4 min-w-max">
            {human.hand.map((card) => (
              <PlayingCardSvg
                key={card.id}
                card={card}
                size="md"
                oldMaidHighlight={isOldMaidCard(card)}
                badge={isOldMaidCard(card) ? 'MAID' : undefined}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Game Over Modal */}
      {state.phase === 'gameOver' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#FAF8F3] text-[#17201C] border-2 border-[#C8BFA9] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#0F4C35]">
              <Trophy className="w-5 h-5" />
              <h2 className="font-display text-2xl font-semibold">Ronde afgelopen!</h2>
            </div>

            <div className="divide-y divide-[#E5DFD2] rounded-xl border border-[#DED8C8] bg-white overflow-hidden">
              {[...state.players]
                .sort((a, b) => (a.finishedOrder ?? 99) - (b.finishedOrder ?? 99))
                .map((p) => {
                  const lost = p.index === state.loserIndex;
                  return (
                    <div
                      key={p.index}
                      className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                        lost ? 'bg-purple-50 text-purple-900 font-semibold' : p.finishedOrder === 1 ? 'bg-emerald-50 font-bold' : ''
                      }`}
                    >
                      <span>{p.name}</span>
                      <span className="text-xs font-mono">
                        {lost ? 'Old Maid (♠Q)' : `Veilig #${p.finishedOrder}`} · {p.pairsDiscarded} paren
                      </span>
                    </div>
                  );
                })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleNewGame}
                className="px-5 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] cursor-pointer"
              >
                Opnieuw spelen
              </button>
            </div>
          </div>
        </div>
      )}

      <CardRulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        content={OLDMAID_RULES_NL}
      />
    </CardTableLayout>
  );
}
