import React from 'react';
import { Award, Crown, Shield, Sparkles, Swords } from 'lucide-react';
import {
  canBuyCityImprovement,
  countAllCitiesAndMetropolises,
  getActiveKnightStrength,
  getCityImprovementCost,
} from './citiesKnights';
import {
  PROGRESS_CARD_META,
  TRACK_LIST,
  TRACK_META,
  type CatanEventDie,
  type CatanGameState,
  type CatanProgressCard,
  type CatanTrack,
} from './types';
import { ResourceIcon } from './ResourceIcon';

export const EventDieFace: React.FC<{ value: CatanEventDie | null }> = ({ value }) => {
  if (!value) {
    return (
      <div className="w-11 h-11 rounded-lg border-2 border-slate-400 bg-slate-100 flex items-center justify-center text-slate-500 text-xs font-bold shadow-md">
        ?
      </div>
    );
  }
  if (value === 'barbarian') {
    return (
      <div
        title="Barbarian Ship advances"
        className="w-11 h-11 rounded-lg border-2 border-slate-800 bg-slate-900 flex flex-col items-center justify-center text-amber-300 shadow-md"
      >
        <Swords className="w-5 h-5" />
        <span className="text-[7px] font-bold uppercase tracking-tight">Ship</span>
      </div>
    );
  }
  const meta = TRACK_META[value];
  return (
    <div
      title={`${meta.label} City Gate`}
      className="w-11 h-11 rounded-lg border-2 flex flex-col items-center justify-center text-white shadow-md"
      style={{ backgroundColor: meta.color, borderColor: meta.border }}
    >
      <Crown className="w-5 h-5" />
      <span className="text-[7px] font-bold uppercase tracking-tight">{meta.label.slice(0, 5)}</span>
    </div>
  );
};

export const BarbarianTrackCard: React.FC<{ state: CatanGameState }> = ({ state }) => {
  const barbStr = countAllCitiesAndMetropolises(state);
  const knightStr = getActiveKnightStrength(state);
  const winning = knightStr >= barbStr;

  return (
    <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
      <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
        <span className="inline-flex items-center gap-1">
          <Swords className="w-3.5 h-3.5 text-rose-300" />
          Barbarians
        </span>
        <span className="font-mono text-[#F5D042]">{state.barbarianPos}/7</span>
      </div>
      <div className="p-2 space-y-1.5">
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }).map((_, i) => {
            const step = i + 1;
            const reached = state.barbarianPos >= step;
            const isAttack = step === 7;
            return (
              <div
                key={step}
                className={`h-5 rounded flex items-center justify-center text-[10px] font-bold border ${
                  reached
                    ? isAttack
                      ? 'bg-rose-600 border-rose-300 text-white'
                      : 'bg-amber-500 border-amber-200 text-[#2B1D0B]'
                    : isAttack
                      ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                      : 'bg-[#102545] border-[#355A92] text-[#8DA9D1]'
                }`}
              >
                {isAttack ? '!' : step}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-rose-200 inline-flex items-center gap-1">
            <Swords className="w-3 h-3" /> {barbStr} Cities
          </span>
          <span className={winning ? 'text-emerald-300' : 'text-amber-300'}>
            <span className="inline-flex items-center gap-1">
              <Shield className="w-3 h-3" /> {knightStr} Knights
            </span>
          </span>
        </div>
        {!state.barbariansHaveAttacked && (
          <div className="text-[10px] text-[#C8D8F0] leading-tight">
            Robber sleeps until 1st attack.
          </div>
        )}
      </div>
    </div>
  );
};

export const CityImprovementsCard: React.FC<{
  state: CatanGameState;
  isHumanTurn: boolean;
  onUpgrade: (track: CatanTrack) => void;
}> = ({ state, isHumanTurn, onUpgrade }) => {
  const human = state.players[0];

  return (
    <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
      <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
        <span>City Upgrades</span>
        {human.craneDiscountActive && (
          <span className="text-[10px] font-bold text-emerald-300 normal-case">Crane −1</span>
        )}
      </div>
      <div className="divide-y divide-[#2E548C]">
        {TRACK_LIST.map((track) => {
          const meta = TRACK_META[track];
          const lvl = human.cityImprovements[track];
          const info = getCityImprovementCost(state, 0, track);
          const check = canBuyCityImprovement(state, 0, track);
          const metro = state.metropolisOwner[track];
          const hasMyMetro = metro?.playerIndex === 0;
          return (
            <div key={track} className="p-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.label}</span>
                    <span className="text-[10px] font-mono text-[#BFD4F2]">Lv {lvl}/5</span>
                    {hasMyMetro && (
                      <span title="Metropolis (+2 VP)" className="text-[#FDE047]">
                        <Crown className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#C8D8F0] truncate">
                    {lvl > 0 ? meta.levels[lvl] : meta.perk}
                  </div>
                </div>
                {info ? (
                  <button
                    type="button"
                    disabled={!isHumanTurn || !check.ok}
                    onClick={() => onUpgrade(track)}
                    title={check.reason ?? `Upgrade to ${meta.levels[info.nextLevel]}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[#0F2A56] hover:bg-[#1C4585] border border-[#5D88C7] text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    <span>{info.amount}</span>
                    <ResourceIcon resource={info.commodity} size={14} />
                  </button>
                ) : (
                  <span className="text-[10px] font-bold text-[#FDE047]">MAX</span>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-1.5 rounded-full"
                    style={{
                      backgroundColor: lvl >= n ? meta.color : '#102545',
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ProgressCardsPanel: React.FC<{
  cards: CatanProgressCard[];
  isHumanTurn: boolean;
  phase: CatanGameState['phase'];
  onPlay: (card: CatanProgressCard) => void;
  onShowAll?: () => void;
}> = ({ cards, isHumanTurn, phase, onPlay, onShowAll }) => {
  const previewCards = cards.length > 2 ? cards.slice(0, 2) : cards;
  const hiddenCount = Math.max(0, cards.length - previewCards.length);
  return (
    <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
      <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
        <span>Progress Cards ({cards.filter((c) => !c.revealed).length}/4):</span>
        {cards.length > 0 && onShowAll && (
          <button
            type="button"
            onClick={onShowAll}
            className="px-2 py-0.5 rounded bg-[#2F5DA8] hover:bg-[#3B71C7] text-[10px] font-bold normal-case text-white cursor-pointer"
          >
            Show
          </button>
        )}
      </div>
      <div className="p-2 space-y-1.5">
        {cards.length === 0 ? (
          <p className="text-[11px] text-[#B8CBE6] text-center py-2">No progress cards yet</p>
        ) : (
          <>
            {previewCards.map((c) => {
              const meta = PROGRESS_CARD_META[c.kind];
              const tMeta = TRACK_META[c.track];
              const canPlay =
                !c.revealed &&
                isHumanTurn &&
                (c.kind === 'alchemist' ? phase === 'roll' : phase === 'main');
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={!canPlay}
                  onClick={() => onPlay(c)}
                  title={meta.desc}
                  className="w-full px-2.5 py-1.5 rounded-md text-left border flex items-center justify-between gap-2 cursor-pointer disabled:opacity-70"
                  style={{
                    backgroundColor: tMeta.bg,
                    borderColor: tMeta.border,
                    color: tMeta.text,
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1 truncate">
                      {c.revealed ? <Award className="w-3.5 h-3.5 shrink-0" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{meta.label}</span>
                    </div>
                    <div className="text-[10px] opacity-80 line-clamp-1">{meta.desc}</div>
                  </div>
                  <span className="text-[10px] font-bold shrink-0">
                    {c.revealed ? '+1 VP' : canPlay ? 'Play' : ''}
                  </span>
                </button>
              );
            })}
            {hiddenCount > 0 && onShowAll && (
              <button
                type="button"
                onClick={onShowAll}
                className="w-full py-1.5 rounded-md bg-[#142D54] hover:bg-[#1E437A] border border-[#3E67A6] text-[11px] font-bold text-[#F5D042] cursor-pointer"
              >
                Show all ({cards.length} cards)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

