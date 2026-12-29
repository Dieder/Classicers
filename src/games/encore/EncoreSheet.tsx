import { Check, Dices, Star } from 'lucide-react';
import { BonusIcon } from '../yahtzee/rollchain/BonusIcon';
import {
  ENCORE_BOARD,
  ENCORE_COL_LABELS,
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COL_SCORES_OTHER,
  ENCORE_COLORS,
  ENCORE_ROW_BONUSES,
  ENCORE_ROW_LABELS,
  ENCORE_START_COL,
  computeEncoreScores,
  type EncoreColor,
  type EncoreSheet,
  type EncoreVariant,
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
  variant: EncoreVariant;
  sheet: EncoreSheet;
  selectedCells: [number, number][];
  claimedColsFirst: boolean[];
  claimedColorsFirst: Record<EncoreColor, boolean>;
  claimedRowsFirst: boolean[];
  turnsUsed: number;
  maxTurns: number;
  readOnly?: boolean;
  endedByColors?: boolean;
  onCellClick: (r: number, c: number) => void;
}

export function EncoreSheetView({
  variant,
  sheet,
  selectedCells,
  claimedColsFirst,
  claimedColorsFirst,
  claimedRowsFirst,
  turnsUsed,
  maxTurns,
  readOnly = false,
  endedByColors = false,
  onCellClick,
}: EncoreSheetProps) {
  const isEncore2 = variant === 'encore2';
  const scores = computeEncoreScores(sheet, variant, Math.max(0, maxTurns - turnsUsed), endedByColors);
  const selectedSet = new Set(selectedCells.map(([r, c]) => `${r},${c}`));

  const gridColsClass = isEncore2
    ? 'grid-cols-[34px_repeat(15,1fr)_22px]'
    : 'grid-cols-[repeat(15,1fr)]';

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl space-y-3 text-white overflow-x-auto">
      {/* Column headers */}
      <div className="min-w-[520px] space-y-1">
        <div className={`grid ${gridColsClass} gap-0.5 items-center text-center text-[10px] font-black`}>
          {isEncore2 && <span className="text-slate-400">Rij</span>}
          {ENCORE_COL_LABELS.map((lbl, c) => (
            <span
              key={lbl}
              className={`rounded py-0.5 ${c === ENCORE_START_COL ? 'bg-red-600 text-white' : 'text-slate-300'}`}
            >
              {lbl}
            </span>
          ))}
          {isEncore2 && <span className="text-amber-300">5</span>}
        </div>

        {/* 7x15 Grid */}
        {ENCORE_BOARD.map((row, r) => {
          const rowBonus = ENCORE_ROW_BONUSES[r];
          const rowTakenByOther = claimedRowsFirst[r] && !sheet.claimedRowBonus[r];
          return (
            <div key={r} className={`grid ${gridColsClass} gap-0.5 items-center`}>
              {isEncore2 && (
                <div className="flex items-center justify-center gap-0.5 relative">
                  <BonusIcon
                    kind={rowBonus}
                    size="xs"
                    className={
                      sheet.claimedRowBonus[r]
                        ? 'ring-1 ring-amber-300 opacity-50'
                        : rowTakenByOther
                          ? 'opacity-25 grayscale'
                          : ''
                    }
                  />
                </div>
              )}
              {row.map((cell, c) => {
                const checked = sheet.checked[r][c];
                const isSel = selectedSet.has(`${r},${c}`);
                const isStart = c === ENCORE_START_COL;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={checked || readOnly}
                    onClick={() => onCellClick(r, c)}
                    aria-label={`${ENCORE_ROW_LABELS[r]}${ENCORE_COL_LABELS[c]}`}
                    className={`aspect-square rounded-[5px] border flex items-center justify-center transition-all relative ${
                      CELL_BG[cell.color]
                    } ${isStart ? 'ring-1 ring-red-500/80' : ''} ${
                      isSel
                        ? 'ring-2 ring-white scale-105 z-10 brightness-110'
                        : checked
                          ? 'brightness-75 cursor-default'
                          : readOnly
                            ? 'cursor-default'
                            : 'hover:brightness-110 cursor-pointer'
                    }`}
                  >
                    {checked ? (
                      <Check className="w-3.5 h-3.5 stroke-[3.5] text-black drop-shadow-sm" />
                    ) : isSel ? (
                      <span className="w-2 h-2 rounded-full bg-white shadow" />
                    ) : cell.hasStar ? (
                      <Star className="w-3 h-3 fill-white/90 text-black/60" />
                    ) : isEncore2 && cell.hasGoldenDie ? (
                      <Dices className="w-3 h-3 text-amber-950 drop-shadow-xs" />
                    ) : null}
                  </button>
                );
              })}
              {isEncore2 && (
                <span
                  className={`text-[10px] font-mono font-bold text-center rounded py-0.5 ${
                    sheet.completedRows[r] ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  {ENCORE_ROW_LABELS[r]}
                </span>
              )}
            </div>
          );
        })}

        {/* Column scores (top = 1st claimer, bottom = subsequent) + optional Heart row */}
        <div className={`grid ${gridColsClass} gap-0.5 items-start text-center pt-1`}>
          {isEncore2 && (
            <div className="pt-1 flex justify-center">
              <BonusIcon kind="heart" size="xs" valueLabel={`${sheet.hearts}`} />
            </div>
          )}
          {ENCORE_COL_SCORES_FIRST.map((ptsFirst, c) => {
            const ptsOther = ENCORE_COL_SCORES_OTHER[c];
            const myPts = sheet.completedCols[c];
            const gotFirst = myPts === ptsFirst;
            const gotOther = myPts === ptsOther && myPts !== null && !gotFirst;
            const firstGone = claimedColsFirst[c] && !gotFirst;
            return (
              <div key={c} className="flex flex-col items-center gap-0.5 leading-none">
                <span
                  className={`w-full rounded text-[9px] font-mono font-black py-0.5 ${
                    gotFirst
                      ? 'bg-emerald-400 text-slate-950'
                      : firstGone
                        ? 'bg-white/5 text-slate-500 line-through'
                        : 'bg-white/15 text-slate-100'
                  }`}
                >
                  {ptsFirst}
                </span>
                <span
                  className={`w-full rounded text-[8.5px] font-mono font-bold py-0.5 ${
                    gotOther ? 'bg-amber-300 text-slate-950' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {ptsOther}
                </span>
                {isEncore2 && sheet.colHeartBonus[c] !== null && (
                  <span className="text-[8.5px] font-mono text-rose-300 font-bold">
                    +{sheet.colHeartBonus[c]}
                  </span>
                )}
              </div>
            );
          })}
          {isEncore2 && <span />}
        </div>
      </div>

      {/* Status bars: Jokers (!), Optional Special Dice & Hearts, Color Bonuses (5 / 3) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/15">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10">
            <BonusIcon kind="jokerExcl" size="xs" />
            <span className="font-mono text-[11px] font-bold">{sheet.jokersRemaining}/8</span>
          </div>
          {isEncore2 && (
            <>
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
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {ENCORE_COLORS.map((col) => {
            const val = sheet.completedColors[col];
            const firstGone = claimedColorsFirst[col] && val !== 5;
            return (
              <span
                key={col}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-bold ${
                  val !== null ? 'bg-amber-400/25 border-amber-300 text-amber-100' : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-sm ${COLOR_DOT[col]}`} />
                <span className={val === 5 ? 'text-emerald-300' : firstGone ? 'line-through opacity-50' : ''}>5</span>
                <span className="opacity-40">/</span>
                <span className={val === 3 ? 'text-amber-300' : ''}>3</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Live Total */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-white/10">
        <div className="flex flex-wrap gap-2 font-mono text-slate-300">
          <span>Kl:{scores.colors}</span>
          <span>{isEncore2 ? 'A–V' : 'A–O'}:{scores.cols + scores.rows}</span>
          {isEncore2 && <span className="text-rose-300">♥:{scores.hearts}</span>}
          <span>!:{scores.jokers}</span>
          <span className="text-amber-300">★:{scores.starPenalty} ({scores.uncheckedStars})</span>
          {isEncore2 && <span>Sp:{scores.unusedSpecial}</span>}
        </div>
        <div className="font-display text-base font-bold text-amber-300">
          Totaal: <span className="font-mono">{scores.total}</span> pt
        </div>
      </div>
    </div>
  );
}
