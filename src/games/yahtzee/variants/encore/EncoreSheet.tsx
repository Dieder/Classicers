import { Check, Dices, Star } from 'lucide-react';
import { BonusIcon } from '../../rollchain/BonusIcon';
import {
  ENCORE_BOARD,
  ENCORE_COL_LABELS,
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COLORS,
  ENCORE_ROW_BONUSES,
  ENCORE_ROW_LABELS,
  ENCORE_START_COL,
  computeEncoreScores,
  type EncoreColor,
  type EncoreSheet,
} from './engine';

const CELL_BG: Record<EncoreColor, string> = {
  green: 'bg-lime-500/90 border-lime-300/80 text-lime-950',
  yellow: 'bg-yellow-400/90 border-yellow-200/80 text-amber-950',
  blue: 'bg-sky-500/90 border-sky-200/80 text-sky-950',
  pink: 'bg-rose-500/90 border-rose-200/80 text-white',
  orange: 'bg-orange-500/90 border-orange-200/80 text-white',
};

const COLOR_DOT: Record<EncoreColor, string> = {
  green: 'bg-lime-400',
  yellow: 'bg-yellow-400',
  blue: 'bg-sky-400',
  pink: 'bg-rose-400',
  orange: 'bg-orange-400',
};

interface EncoreSheetProps {
  sheet: EncoreSheet;
  selectedCells: [number, number][];
  turnsUsed: number;
  maxTurns: number;
  onCellClick: (r: number, c: number) => void;
}

export function EncoreSheetView({
  sheet,
  selectedCells,
  turnsUsed,
  maxTurns,
  onCellClick,
}: EncoreSheetProps) {
  const completedCount = ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length;
  const scores = computeEncoreScores(sheet, Math.max(0, maxTurns - turnsUsed), completedCount >= 2);
  const selectedSet = new Set(selectedCells.map(([r, c]) => `${r},${c}`));

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl space-y-3 text-white overflow-x-auto">
      {/* Column headers */}
      <div className="min-w-[540px] space-y-1">
        <div className="grid grid-cols-[34px_repeat(15,1fr)_22px] gap-0.5 items-center text-center text-[10px] font-black">
          <span className="text-slate-400">Rij</span>
          {ENCORE_COL_LABELS.map((lbl, c) => (
            <span
              key={lbl}
              className={`rounded py-0.5 ${c === ENCORE_START_COL ? 'bg-red-600 text-white' : 'text-slate-300'}`}
            >
              {lbl}
            </span>
          ))}
          <span className="text-amber-300">5</span>
        </div>

        {/* 7x15 Grid */}
        {ENCORE_BOARD.map((row, r) => {
          const rowBonus = ENCORE_ROW_BONUSES[r];
          return (
            <div key={r} className="grid grid-cols-[34px_repeat(15,1fr)_22px] gap-0.5 items-center">
              <div className="flex items-center justify-center gap-0.5">
                <BonusIcon
                  kind={rowBonus}
                  size="xs"
                  className={sheet.claimedRowBonus[r] ? 'ring-1 ring-amber-300 opacity-50' : ''}
                />
              </div>
              {row.map((cell, c) => {
                const checked = sheet.checked[r][c];
                const isSel = selectedSet.has(`${r},${c}`);
                const isStart = c === ENCORE_START_COL;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={checked}
                    onClick={() => onCellClick(r, c)}
                    aria-label={`${ENCORE_ROW_LABELS[r]}${ENCORE_COL_LABELS[c]}`}
                    className={`aspect-square rounded-[5px] border flex items-center justify-center transition-all relative ${
                      CELL_BG[cell.color]
                    } ${isStart ? 'ring-1 ring-red-500/80' : ''} ${
                      isSel
                        ? 'ring-2 ring-white scale-105 z-10 brightness-110'
                        : checked
                          ? 'brightness-75 cursor-default'
                          : 'hover:brightness-110 cursor-pointer'
                    }`}
                  >
                    {checked ? (
                      <Check className="w-3.5 h-3.5 stroke-[3.5] text-black drop-shadow-sm" />
                    ) : isSel ? (
                      <span className="w-2 h-2 rounded-full bg-white shadow" />
                    ) : cell.hasStar ? (
                      <Star className="w-3 h-3 fill-white/90 text-black/60" />
                    ) : cell.hasGoldenDie ? (
                      <Dices className="w-3 h-3 text-amber-950 drop-shadow-xs" />
                    ) : null}
                  </button>
                );
              })}
              <span
                className={`text-[10px] font-mono font-bold text-center rounded py-0.5 ${
                  sheet.completedRows[r] ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                }`}
              >
                {ENCORE_ROW_LABELS[r]}
              </span>
            </div>
          );
        })}

        {/* Column scores + Heart bonus row */}
        <div className="grid grid-cols-[34px_repeat(15,1fr)_22px] gap-0.5 items-center text-center pt-1">
          <BonusIcon kind="heart" size="xs" valueLabel={`${sheet.hearts}`} className="mx-auto" />
          {ENCORE_COL_SCORES_FIRST.map((pts, c) => (
            <div key={c} className="flex flex-col items-center leading-none">
              <span
                className={`w-full rounded text-[9.5px] font-mono font-black py-0.5 ${
                  sheet.completedCols[c] !== null ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-200'
                }`}
              >
                {pts}
              </span>
              {sheet.colHeartBonus[c] !== null && (
                <span className="text-[8.5px] font-mono text-rose-300 font-bold mt-0.5">
                  +{sheet.colHeartBonus[c]}
                </span>
              )}
            </div>
          ))}
          <span />
        </div>
      </div>

      {/* Status bars: Hearts, Jokers (!), Special Dice, Color Bonuses */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/15">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10">
            <BonusIcon kind="jokerExcl" size="xs" />
            <span className="font-mono text-[11px] font-bold">{sheet.jokersRemaining}/8</span>
          </div>
          <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10">
            <BonusIcon kind="specialDie" size="xs" />
            <span className="font-mono text-[11px] font-bold">
              {Math.max(0, sheet.specialUnlocked - sheet.specialUsed)} klaar ({sheet.specialUnlocked}/6)
            </span>
          </div>
          <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10">
            <BonusIcon kind="heart" size="xs" />
            <span className="font-mono text-[11px] font-bold">{sheet.hearts}/5</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {ENCORE_COLORS.map((col) => {
            const done = sheet.completedColors[col] !== null;
            return (
              <span
                key={col}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                  done ? 'bg-amber-400/25 border-amber-300 text-amber-100' : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-sm ${COLOR_DOT[col]}`} />
                {done ? '+5' : '0'}
              </span>
            );
          })}
        </div>
      </div>

      {/* Live Total */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-white/10">
        <div className="flex flex-wrap gap-2 font-mono text-slate-300">
          <span>Kl:{scores.colors}</span>
          <span>A–V:{scores.cols + scores.rows}</span>
          <span className="text-rose-300">♥:{scores.hearts}</span>
          <span>!:{scores.jokers}</span>
          <span className="text-amber-300">★:{scores.starPenalty} ({scores.uncheckedStars})</span>
          <span>Sp:{scores.unusedSpecial}</span>
        </div>
        <div className="font-display text-base font-bold text-amber-300">
          Totaal: <span className="font-mono">{scores.total}</span> pt
        </div>
      </div>
    </div>
  );
}
