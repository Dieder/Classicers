import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Dices, RotateCcw, SkipForward, Trophy } from 'lucide-react';
import { recordMatchResult } from '../../../../lib/firestoreService';
import { BonusIcon, BonusToast } from '../../rollchain/BonusIcon';
import { rcAudio } from '../../rollchain/audio';
import { EncoreSheetView } from './EncoreSheet';
import {
  ENCORE_COLOR_LABELS,
  ENCORE_COLORS,
  ENCORE_SPECIAL_LABELS,
  applyEncoreMove,
  computeEncoreScores,
  createEncoreGame,
  getContiguousColorBlock,
  getEncoreSoloRank,
  passEncoreTurn,
  validateEncoreSelection,
  type EncoreColor,
  type EncoreColorDieFace,
  type EncoreState,
} from './engine';

const COLOR_DIE_STYLE: Record<EncoreColorDieFace, string> = {
  green: 'bg-lime-500 border-lime-200 text-lime-950',
  yellow: 'bg-yellow-400 border-yellow-100 text-amber-950',
  blue: 'bg-sky-500 border-sky-200 text-white',
  pink: 'bg-rose-500 border-rose-200 text-white',
  orange: 'bg-orange-500 border-orange-200 text-white',
  joker: 'bg-zinc-900 border-amber-300 text-amber-300',
};

interface EncoreGameViewProps {
  user: User;
  resetSignal: number;
  onBack: () => void;
  onStatusChange: (text: string) => void;
}

export function EncoreGameView({ user, resetSignal, onBack, onStatusChange }: EncoreGameViewProps) {
  const [state, setState] = useState<EncoreState>(() => createEncoreGame());
  const [selColorDieIdx, setSelColorDieIdx] = useState<number | null>(null);
  const [selNumDieIdx, setSelNumDieIdx] = useState<number | null>(null);
  const [jokerColorPick, setJokerColorPick] = useState<EncoreColor>('green');
  const [jokerNumPick, setJokerNumPick] = useState<number>(3);
  const [usingSpecial, setUsingSpecial] = useState(false);
  const [selectedCells, setSelectedCells] = useState<[number, number][]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const recordedRef = useRef<number | null>(null);

  useEffect(() => {
    recordedRef.current = null;
    setSelColorDieIdx(null);
    setSelNumDieIdx(null);
    setUsingSpecial(false);
    setSelectedCells([]);
    setValidationError(null);
    setState(createEncoreGame());
  }, [resetSignal]);

  useEffect(() => {
    onStatusChange(`Beurt ${state.turn}/${state.maxTurns} · ${ENCORE_COLORS.filter((c) => state.sheet.completedColors[c] !== null).length}/2 kleuren`);
  }, [state.turn, state.maxTurns, state.sheet.completedColors, onStatusChange]);

  useEffect(() => {
    if (!state.latestEvent) return;
    rcAudio.bonusUnlock();
    setShowToast(true);
    const t = window.setTimeout(() => setShowToast(false), 2600);
    return () => window.clearTimeout(t);
  }, [state.latestEvent?.id]);

  const completedColorCount = ENCORE_COLORS.filter((c) => state.sheet.completedColors[c] !== null).length;
  const scores = computeEncoreScores(state.sheet, Math.max(0, state.maxTurns - state.turn), completedColorCount >= 2);
  const soloRank = getEncoreSoloRank(scores.total);

  useEffect(() => {
    if (!state.gameOver || recordedRef.current === state.seed) return;
    recordedRef.current = state.seed;
    rcAudio.victory();
    void recordMatchResult({
      user,
      gameType: 'yahtzee',
      mode: 'solo',
      difficulty: 'encore-solo',
      opponentName: 'One More Encore! Solo',
      result: 'win',
      scoreLabel: `Encore! · ${scores.total} pts`,
      yahtzeeScore: Math.min(1575, Math.max(0, scores.total)),
    }).catch(() => {});
  }, [state.gameOver, state.seed, scores.total, user]);

  const colorDie = selColorDieIdx !== null ? state.colorDice[selColorDieIdx] : null;
  const numDie = selNumDieIdx !== null ? state.numberDice[selNumDieIdx] : null;
  const specialAvail = Math.max(0, state.sheet.specialUnlocked - state.sheet.specialUsed);

  const activeColor: EncoreColor | null = colorDie ? (colorDie.face === 'joker' ? jokerColorPick : colorDie.face) : null;
  const activeCount: number | null = numDie ? (numDie.value === 0 ? jokerNumPick : numDie.value) : null;
  const jokersNeeded = (colorDie?.face === 'joker' ? 1 : 0) + (numDie?.value === 0 ? 1 : 0);

  const activeMode = state.pendingBombBonus
    ? ({ kind: 'bomb' } as const)
    : usingSpecial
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
    if (!activeMode) return;
    if (!state.pendingBombBonus && !usingSpecial && jokersNeeded > state.sheet.jokersRemaining) {
      setValidationError('Niet genoeg jokers (!) over.');
      rcAudio.error();
      return;
    }
    const res = validateEncoreSelection(state.sheet, cells, activeMode);
    if (!res.valid) {
      setValidationError(res.reason ?? 'Ongeldige zet.');
      rcAudio.error();
      return;
    }
    rcAudio.dieSelect();
    setState((prev) =>
      applyEncoreMove(prev, cells, {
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
    if (state.gameOver) return;
    if (!activeMode) {
      setValidationError('Kies eerst 1 kleur + 1 getal (of de speciale steen!).');
      return;
    }
    setValidationError(null);

    if (activeMode.kind === 'colorBlock') {
      const block = getContiguousColorBlock(state.sheet, r, c);
      setSelectedCells(block);
      commitMove(block);
      return;
    }

    const exists = selectedCells.some(([sr, sc]) => sr === r && sc === c);
    const next = exists ? selectedCells.filter(([sr, sc]) => !(sr === r && sc === c)) : [...selectedCells, [r, c] as [number, number]];
    setSelectedCells(next);

    // Smart auto-commit for exact normal moves!
    if (activeMode.kind === 'normal' && next.length === activeMode.count) {
      const check = validateEncoreSelection(state.sheet, next, activeMode);
      if (check.valid) commitMove(next);
      else setValidationError(check.reason ?? 'Ongeldige selectie.');
    }
  };

  const handleUseHeartSpecial = () => {
    if (specialAvail <= 0 || state.specialDie !== 'heart') return;
    rcAudio.bonusUnlock();
    setState((prev) => applyEncoreMove(prev, [], { useSpecialDie: true, isHeartSpecial: true }));
    setSelectedCells([]);
    setUsingSpecial(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* LEFT: 7 Dice Panel */}
      <div className="lg:col-span-4 space-y-2.5">
        <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-3.5 space-y-3 text-[#1E2420]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold leading-none">7 Dobbelstenen</h3>
              <p className="text-[11px] text-[#5E5849] mt-0.5">
                {state.pendingBombBonus ? 'GRATIS BOM actief!' : `Beurt ${state.turn + 1}/${state.maxTurns}`}
              </p>
            </div>
            <button
              type="button"
              disabled={state.gameOver}
              onClick={() => {
                setSelectedCells([]);
                setSelColorDieIdx(null);
                setSelNumDieIdx(null);
                setUsingSpecial(false);
                setState((p) => passEncoreTurn(p));
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E4DDD0] hover:bg-[#D7CEC0] text-[11px] font-semibold cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Passen
            </button>
          </div>

          <p className="text-xs font-medium bg-white/80 rounded-xl px-2.5 py-2 border border-[#E2D8C5]">
            {validationError ? <span className="text-red-700 font-bold">{validationError}</span> : state.lastMessage}
          </p>

          {/* 3 Color Dice */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">Kleur (kies 1)</div>
            <div className="flex gap-2">
              {state.colorDice.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={state.pendingBombBonus}
                  onClick={() => {
                    rcAudio.dieSelect();
                    setUsingSpecial(false);
                    setSelectedCells([]);
                    setSelColorDieIdx((p) => (p === i ? null : i));
                  }}
                  className={`flex-1 h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center shadow-sm transition-all cursor-pointer ${
                    COLOR_DIE_STYLE[d.face]
                  } ${selColorDieIdx === i && !usingSpecial ? 'ring-3 ring-amber-400 scale-105' : 'opacity-90 hover:opacity-100'}`}
                >
                  {d.face === 'joker' ? 'X (!)' : ENCORE_COLOR_LABELS[d.face]}
                </button>
              ))}
            </div>
            {colorDie?.face === 'joker' && !usingSpecial && (
              <div className="flex flex-wrap gap-1 pt-1">
                {ENCORE_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => {
                      setJokerColorPick(col);
                      setSelectedCells([]);
                    }}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${COLOR_DIE_STYLE[col]} ${
                      jokerColorPick === col ? 'ring-2 ring-black' : 'opacity-70'
                    }`}
                  >
                    {ENCORE_COLOR_LABELS[col]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3 Number Dice */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354]">Aantal (kies 1)</div>
            <div className="flex gap-2">
              {state.numberDice.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={state.pendingBombBonus}
                  onClick={() => {
                    rcAudio.dieSelect();
                    setUsingSpecial(false);
                    setSelectedCells([]);
                    setSelNumDieIdx((p) => (p === i ? null : i));
                  }}
                  className={`flex-1 h-12 rounded-xl border-2 font-mono text-lg font-black flex items-center justify-center shadow-sm transition-all cursor-pointer ${
                    selNumDieIdx === i && !usingSpecial
                      ? 'bg-[#0F4C35] border-amber-400 text-white ring-3 ring-amber-400 scale-105'
                      : 'bg-zinc-900 border-zinc-600 text-white hover:bg-zinc-800'
                  }`}
                >
                  {d.value === 0 ? '?' : d.value}
                </button>
              ))}
            </div>
            {numDie?.value === 0 && !usingSpecial && (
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
                      jokerNumPick === n ? 'bg-amber-400 border-amber-700 text-slate-950' : 'bg-white border-zinc-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Special Die */}
          <div className="pt-2 border-t border-[#DED4C1]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6354] mb-1.5 flex justify-between">
              <span>Speciale dobbelsteen</span>
              <span className="text-amber-700">{specialAvail} klaar</span>
            </div>
            <button
              type="button"
              disabled={specialAvail <= 0 || state.pendingBombBonus}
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
                  : specialAvail > 0
                    ? 'bg-gradient-to-r from-amber-100 to-orange-100 border-amber-500 text-amber-950 cursor-pointer hover:brightness-95'
                    : 'bg-zinc-200 border-zinc-300 text-zinc-500 cursor-default'
              }`}
            >
              <div className="flex items-center gap-2">
                <BonusIcon kind={state.specialDie === 'stars' ? 'star' : state.specialDie} size="md" />
                <div>
                  <div className="text-xs font-black">{ENCORE_SPECIAL_LABELS[state.specialDie]}</div>
                  <div className="text-[10px] opacity-80">
                    {state.specialDie === 'heart'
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

          {/* Selection confirm button */}
          {selectedCells.length > 0 && activeMode && activeMode.kind !== 'colorBlock' && (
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

      {/* RIGHT: 7x15 Grid Score Sheet */}
      <div className="lg:col-span-8">
        <EncoreSheetView
          sheet={state.sheet}
          selectedCells={selectedCells}
          turnsUsed={state.turn}
          maxTurns={state.maxTurns}
          onCellClick={handleCellClick}
        />
      </div>

      {showToast && state.latestEvent && (
        <BonusToast icon={state.latestEvent.icon} label={state.latestEvent.label} detail={state.latestEvent.detail} />
      )}

      {state.gameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 shadow-2xl text-[#1E2420] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">One More Encore! voltooid!</h2>
                <p className="text-xs text-[#5E5849]">
                  {scores.total} pt · {soloRank.label} ({'★'.repeat(soloRank.stars)})
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-white rounded-xl p-3 border border-[#E4DAC7]">
              <span>Kleuren: {scores.colors}</span>
              <span>Kolommen+Rijen: {scores.cols + scores.rows}</span>
              <span>Harten: +{scores.hearts}</span>
              <span>Jokers (!): +{scores.jokers}</span>
              <span>Speciale stenen: +{scores.unusedSpecial}</span>
              <span className="text-red-700">Sterren: {scores.starPenalty}</span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onBack} className="px-4 py-2 rounded-lg border border-[#C9BEA8] text-sm cursor-pointer">
                Terug
              </button>
              <button
                type="button"
                onClick={() => {
                  recordedRef.current = null;
                  setState(createEncoreGame());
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
