import React, { useEffect, useMemo, useState } from 'react';
import { Award, Shield, Sparkles, Swords } from 'lucide-react';
import { getStealableCards } from './engine';
import { ResourceIcon } from './ResourceIcon';
import {
  PLAYER_COLORS,
  RESOURCE_META,
  TRACK_META,
  type CatanGameState,
  type CatanStealEvent,
  type CatanStealableCard,
} from './types';

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = (seed || 1) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function renderCardFace(card: CatanStealableCard) {
  if (card.kind === 'resource') {
    const meta = RESOURCE_META[card.resource];
    return (
      <div
        className="w-full h-full rounded-xl border-4 flex flex-col items-center justify-center gap-2 p-2 shadow-inner"
        style={{ backgroundColor: meta.bg, borderColor: meta.color, color: meta.text }}
      >
        <ResourceIcon resource={card.resource} size={44} />
        <span className="font-serif font-extrabold text-sm text-center leading-tight">
          {meta.label}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
          {meta.isCommodity ? 'Commodity' : 'Resource'}
        </span>
      </div>
    );
  }
  if (card.kind === 'dev') {
    const isKnight = card.devKind === 'knight';
    const isVp = card.devKind === 'victoryPoint';
    return (
      <div className="w-full h-full rounded-xl border-4 border-[#6D28D9] bg-[#EDE9FE] text-[#4C1D95] flex flex-col items-center justify-center gap-2 p-2 shadow-inner">
        {isKnight ? (
          <Shield className="w-10 h-10" />
        ) : isVp ? (
          <Award className="w-10 h-10 text-[#B45309]" />
        ) : (
          <Sparkles className="w-10 h-10" />
        )}
        <span className="font-serif font-extrabold text-sm text-center leading-tight">
          {card.label}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
          Development
        </span>
      </div>
    );
  }
  const tm = TRACK_META[card.track];
  return (
    <div
      className="w-full h-full rounded-xl border-4 flex flex-col items-center justify-center gap-2 p-2 shadow-inner"
      style={{ backgroundColor: tm.bg, borderColor: tm.border, color: tm.text }}
    >
      <Swords className="w-10 h-10" />
      <span className="font-serif font-extrabold text-sm text-center leading-tight">
        {card.label}
      </span>
      <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
        {tm.label} Progress
      </span>
    </div>
  );
}

interface StealPickerModalProps {
  state: CatanGameState;
  onPickCard: (victimIndex: number, card: CatanStealableCard) => void;
}

/** Interactive modal letting the active human player pick a face-down card:
 * - 'robber' (robber/pirate/7/bishop): resources & commodities ONLY
 * - 'spy': development & progress cards ONLY
 */
export const StealPickerModal: React.FC<StealPickerModalProps> = ({ state, onPickCard }) => {
  const candidates = state.stealCandidates;
  const stealMode: 'robber' | 'spy' = state.stealMode ?? 'robber';
  const isSpy = stealMode === 'spy';
  const stealAll = Boolean(state.stealAllAffected) && !isSpy;
  const [selectedVictim, setSelectedVictim] = useState<number>(candidates[0] ?? 1);

  useEffect(() => {
    if (!candidates.includes(selectedVictim) && candidates.length > 0) {
      setSelectedVictim(candidates[0]);
    }
  }, [candidates, selectedVictim]);

  const victim = state.players[selectedVictim];
  const cards = useMemo(() => {
    if (!victim) return [];
    const list = getStealableCards(victim, stealMode);
    return deterministicShuffle(list, state.turnNumber * 97 + selectedVictim * 31 + list.length * 13);
  }, [victim, stealMode, state.turnNumber, selectedVictim]);

  if (!victim) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-lg w-full space-y-4 shadow-2xl">
        <div className="text-center">
          <h3 className={`font-serif font-extrabold text-xl ${isSpy ? 'text-[#4C1D95]' : 'text-[#8C1D18]'}`}>
            {isSpy
              ? 'Spy — Take 1 Development / Progress Card'
              : stealAll
                ? 'Robber — Take 1 Resource From Each Player'
                : 'Robber / Pirate — Take 1 Resource Card'}
          </h3>
          <p className="text-xs text-[#5C4326] mt-0.5">
            {isSpy
              ? 'Choose an opponent and pick one face-down development or progress card.'
              : stealAll
                ? `${candidates.length} affected ${candidates.length === 1 ? 'player' : 'players'} remaining. Pick 1 resource or commodity card from each (development cards cannot be stolen).`
                : 'Choose a player and pick one face-down resource or commodity card (development cards cannot be stolen).'}
          </p>
        </div>

        {candidates.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2">
            {candidates.map((idx) => {
              const p = state.players[idx];
              const col = PLAYER_COLORS[p.colorIndex];
              const count = getStealableCards(p, stealMode).length;
              const active = idx === selectedVictim;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedVictim(idx)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer transition-all ${
                    active
                      ? isSpy
                        ? 'bg-[#4C1D95] text-[#F5F3FF] border-[#C4B5FD] shadow'
                        : 'bg-[#8C1D18] text-[#FBF2D5] border-[#C89D3C] shadow'
                      : 'bg-[#FFFDF5] text-[#3B2A18] border-[#CDB27A] hover:border-[#8C1D18]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border shrink-0"
                    style={{ backgroundColor: col.hex, borderColor: col.dark }}
                  />
                  <span>{p.name}</span>
                  <span className="opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="bg-[#FFFDF5] border-2 border-[#D2B679] rounded-xl p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A5337] mb-2.5 text-center">
            {victim.name}&apos;s {isSpy ? 'Development / Progress' : 'Resource'} Hand ({cards.length}{' '}
            {cards.length === 1 ? 'card' : 'cards'})
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 max-h-60 overflow-y-auto py-1">
            {cards.map((card, i) => {
              const isSpecial = card.kind === 'dev' || card.kind === 'progress';
              return (
                <button
                  key={`${card.key}-${i}`}
                  type="button"
                  onClick={() => onPickCard(selectedVictim, card)}
                  className={`group relative w-16 h-24 rounded-xl border-2 shadow-md transition-all hover:-translate-y-1.5 hover:scale-105 cursor-pointer flex flex-col items-center justify-center gap-1 ${
                    isSpecial
                      ? 'bg-gradient-to-br from-[#5B21B6] to-[#3B0764] border-[#C4B5FD] text-[#F5F3FF]'
                      : 'bg-gradient-to-br from-[#9E1C1C] to-[#5E110E] border-[#E4B33C] text-[#FDE68A]'
                  }`}
                  title={isSpecial ? 'Mystery Development / Progress card' : 'Mystery Resource / Commodity card'}
                >
                  {isSpecial ? (
                    <Sparkles className="w-5 h-5 opacity-90 group-hover:scale-110 transition-transform" />
                  ) : (
                    <span className="font-serif font-extrabold text-xl opacity-90">?</span>
                  )}
                  <span className="text-[9px] font-bold uppercase tracking-wide opacity-80">
                    {isSpecial ? 'Dev' : 'Res'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface StealRevealModalProps {
  event: CatanStealEvent;
  state: CatanGameState;
  onClose: () => void;
}

/** Animated 3D card-flip reveal modal shown whenever a card is stolen (by you or from you). */
export const StealRevealModal: React.FC<StealRevealModalProps> = ({ event, state, onClose }) => {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setFlipped(false);
    const id = window.setTimeout(() => setFlipped(true), 140);
    return () => window.clearTimeout(id);
  }, [event.id]);

  const thief = state.players[event.thiefIndex];
  const victim = state.players[event.victimIndex];
  const humanStole = event.thiefIndex === 0;
  const humanLost = event.victimIndex === 0;
  const isSpecial = event.card.kind === 'dev' || event.card.kind === 'progress';

  return (
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4">
      <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#C89D3C] rounded-2xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl">
        <div>
          <h3 className={`font-serif font-extrabold text-xl ${isSpecial ? 'text-[#4C1D95]' : 'text-[#8C1D18]'}`}>
            {isSpecial
              ? humanStole
                ? 'Spy Stole a Card!'
                : 'Card Taken by Spy!'
              : humanStole
                ? 'Card Stolen!'
                : humanLost
                  ? 'Card Taken!'
                  : 'Robber Steal'}
          </h3>
          <p className="text-xs text-[#5C4326] mt-1">
            {humanStole
              ? `You took a card from ${victim?.name ?? 'opponent'}:`
              : humanLost
                ? `${thief?.name ?? 'An opponent'} took this card from you:`
                : `${thief?.name ?? 'Player'} stole from ${victim?.name ?? 'opponent'}:`}
          </p>
        </div>

        {/* 3D Flip Card */}
        <div className="flex justify-center py-1 [perspective:900px]">
          <div
            className={`relative w-32 h-44 transition-transform duration-700 [transform-style:preserve-3d] ${
              flipped ? '[transform:rotateY(180deg)]' : ''
            }`}
          >
            {/* Card Back */}
            <div
              className={`absolute inset-0 rounded-xl border-4 shadow-xl flex flex-col items-center justify-center gap-2 [backface-visibility:hidden] ${
                isSpecial
                  ? 'bg-gradient-to-br from-[#5B21B6] to-[#3B0764] border-[#C4B5FD] text-[#F5F3FF]'
                  : 'bg-gradient-to-br from-[#9E1C1C] to-[#5E110E] border-[#E4B33C] text-[#FDE68A]'
              }`}
            >
              {isSpecial ? (
                <Sparkles className="w-9 h-9 opacity-90" />
              ) : (
                <span className="font-serif font-extrabold text-4xl">?</span>
              )}
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                {isSpecial ? 'Development' : 'Resource'}
              </span>
            </div>

            {/* Card Front (revealed after flip) */}
            <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-xl shadow-xl">
              {renderCardFace(event.card)}
            </div>
          </div>
        </div>

        <p className="text-xs font-semibold text-[#5C4326] min-h-[18px]">
          {flipped
            ? humanLost
              ? `${event.card.label} was removed from your hand.`
              : `${event.card.label} added to ${humanStole ? 'your' : `${thief?.name ?? ''}'s`} hand.`
            : 'Turning card...'}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#8C1D18] hover:bg-[#6E1612] text-[#F5D042] font-bold text-xs shadow cursor-pointer"
        >
          Continue
        </button>
      </div>
    </div>
  );
};
