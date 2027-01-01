import { Lock } from 'lucide-react';
import { BonusIcon, type BonusIconKind } from '../../rollchain/BonusIcon';
import {
  PC_BLUE_COL_BONUS,
  PC_BLUE_GRID,
  PC_BLUE_ROW_BONUS,
  PC_BLUE_SCORES,
  PC_GREEN_BONUS,
  PC_GREEN_MINS,
  PC_GREEN_SCORES,
  PC_ORANGE_BONUS,
  PC_ORANGE_MULT,
  PC_PURPLE_BONUS,
  PC_YELLOW_COL_POINTS,
  PC_YELLOW_GRID,
  PC_YELLOW_ROW_BONUS,
  computePCScores,
  type PCBonusKind,
  type PCSheet,
  type PCTarget,
} from './engine';

interface PrettySheetProps {
  sheet: PCSheet;
  validTargets: PCTarget[];
  helperBanner: string | null;
  onPickTarget: (target: PCTarget) => void;
}

function bonusIconKind(b: PCBonusKind): { kind: BonusIconKind; label?: string } {
  switch (b) {
    case 'reroll':
      return { kind: 'reroll' };
    case 'extraDie':
      return { kind: 'extraDie' };
    case 'fox':
      return { kind: 'fox' };
    case 'freeYellow':
      return { kind: 'freeYellow' };
    case 'freeBlue':
      return { kind: 'freeBlue' };
    case 'freeGreen':
      return { kind: 'freeGreen' };
    case 'freeOrange4':
      return { kind: 'freeOrange', label: '4' };
    case 'freeOrange5':
      return { kind: 'freeOrange', label: '5' };
    case 'freeOrange6':
      return { kind: 'freeOrange', label: '6' };
    case 'freePurple6':
      return { kind: 'freePurple', label: '6' };
    default:
      return { kind: 'chooseColor' };
  }
}

export function PrettySheet({ sheet, validTargets, helperBanner, onPickTarget }: PrettySheetProps) {
  const scores = computePCScores(sheet);

  const findYellow = (r: number, c: number) =>
    validTargets.find((t) => t.area === 'yellow' && t.row === r && t.col === c);
  const findBlue = (r: number, c: number) =>
    validTargets.find((t) => t.area === 'blue' && t.row === r && t.col === c);
  const findGreen = (idx: number) => validTargets.find((t) => t.area === 'green' && t.slotIndex === idx);
  const findOrange = (idx: number) => validTargets.find((t) => t.area === 'orange' && t.slotIndex === idx);
  const findPurple = (idx: number) => validTargets.find((t) => t.area === 'purple' && t.slotIndex === idx);

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl text-white space-y-3">
      {helperBanner && (
        <div className="px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-100 text-xs font-medium">
          {helperBanner}
        </div>
      )}

      {/* Top Row: Yellow (4×4) + Blue (3×4) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* YELLOW AREA */}
        <div className="rounded-xl bg-amber-950/35 border border-amber-400/45 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-amber-300 uppercase tracking-wider">Geel</span>
            <span className="font-mono text-amber-200">{scores.yellow} pt</span>
          </div>
          <div className="space-y-1">
            {PC_YELLOW_GRID.map((row, r) => {
              const rowBonus = bonusIconKind(PC_YELLOW_ROW_BONUS[r]);
              return (
                <div key={r} className="flex items-center gap-1">
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {row.map((val, c) => {
                      const filled = sheet.yellow[r][c];
                      const target = findYellow(r, c);
                      const isDiag = r === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={!target}
                          onClick={() => target && onPickTarget(target)}
                          className={`relative h-9 rounded-lg border font-mono text-sm font-extrabold flex items-center justify-center transition-all ${
                            filled
                              ? 'bg-amber-400 border-amber-200 text-amber-950'
                              : target
                                ? 'bg-amber-200/25 border-amber-300 text-amber-100 ring-2 ring-amber-300 hover:bg-amber-300/40 cursor-pointer scale-[1.03]'
                                : 'bg-amber-950/60 border-amber-400/30 text-amber-200/85 cursor-default'
                          } ${isDiag && !filled ? 'outline-1 outline-dashed outline-amber-300/60 -outline-offset-2' : ''}`}
                        >
                          {filled ? 'X' : val}
                        </button>
                      );
                    })}
                  </div>
                  <div className={`w-7 flex justify-center shrink-0 ${sheet.yellowRowClaimed[r] ? 'opacity-35' : ''}`}>
                    <BonusIcon kind={rowBonus.kind} valueLabel={rowBonus.label} size="xs" />
                  </div>
                </div>
              );
            })}
            {/* Column scores + diagonal +1 */}
            <div className="flex items-center gap-1 pt-0.5">
              <div className="grid grid-cols-4 gap-1 flex-1">
                {PC_YELLOW_COL_POINTS.map((pts, c) => (
                  <div
                    key={c}
                    className={`text-center text-[10px] font-mono font-bold rounded py-0.5 ${
                      sheet.yellowColClaimed[c]
                        ? 'bg-amber-400 text-amber-950'
                        : 'bg-amber-900/50 text-amber-200/80'
                    }`}
                  >
                    {pts}
                  </div>
                ))}
              </div>
              <div className={`w-7 flex justify-center shrink-0 ${sheet.yellowDiagClaimed ? 'opacity-35' : ''}`} title="Diagonaal: +1 Extra steen">
                <BonusIcon kind="extraDie" size="xs" />
              </div>
            </div>
          </div>
        </div>

        {/* BLUE AREA */}
        <div className="rounded-xl bg-blue-950/35 border border-blue-400/45 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-sky-300 uppercase tracking-wider">Blauw ({scores.blueCount}/11)</span>
            <span className="font-mono text-sky-200">{scores.blue} pt</span>
          </div>
          <div className="flex gap-0.5 overflow-x-auto pb-0.5">
            {PC_BLUE_SCORES.slice(1).map((pts, i) => (
              <div
                key={i}
                className={`flex-1 min-w-[18px] text-center text-[9px] font-mono rounded px-0.5 py-0.5 ${
                  scores.blueCount === i + 1
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : scores.blueCount > i + 1
                      ? 'bg-sky-700/60 text-sky-100'
                      : 'bg-blue-950/60 text-sky-300/65'
                }`}
              >
                {pts}
              </div>
            ))}
          </div>
          <div className="space-y-1">
            {PC_BLUE_GRID.map((row, r) => {
              const rowBonus = bonusIconKind(PC_BLUE_ROW_BONUS[r]);
              return (
                <div key={r} className="flex items-center gap-1">
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {row.map((val, c) => {
                      if (val === null) {
                        return (
                          <div
                            key={c}
                            className="h-9 rounded-lg border border-blue-400/20 bg-blue-950/40 flex items-center justify-center text-blue-300/40"
                            title="Som Blauw + Wit"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </div>
                        );
                      }
                      const filled = sheet.blue[r][c];
                      const target = findBlue(r, c);
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={!target}
                          onClick={() => target && onPickTarget(target)}
                          className={`h-9 rounded-lg border font-mono text-sm font-extrabold flex items-center justify-center transition-all ${
                            filled
                              ? 'bg-sky-500 border-sky-200 text-white'
                              : target
                                ? 'bg-sky-300/25 border-sky-300 text-white ring-2 ring-sky-300 hover:bg-sky-400/40 cursor-pointer scale-[1.03]'
                                : 'bg-blue-950/60 border-blue-400/30 text-sky-200/85 cursor-default'
                          }`}
                        >
                          {filled ? 'X' : val}
                        </button>
                      );
                    })}
                  </div>
                  <div className={`w-7 flex justify-center shrink-0 ${sheet.blueRowClaimed[r] ? 'opacity-35' : ''}`}>
                    <BonusIcon kind={rowBonus.kind} valueLabel={rowBonus.label} size="xs" />
                  </div>
                </div>
              );
            })}
            {/* Blue column bonuses */}
            <div className="flex items-center gap-1 pt-0.5">
              <div className="grid grid-cols-4 gap-1 flex-1">
                {PC_BLUE_COL_BONUS.map((bk, c) => {
                  const bi = bonusIconKind(bk);
                  return (
                    <div key={c} className={`flex justify-center ${sheet.blueColClaimed[c] ? 'opacity-35' : ''}`}>
                      <BonusIcon kind={bi.kind} valueLabel={bi.label} size="xs" />
                    </div>
                  );
                })}
              </div>
              <div className="w-7 shrink-0" />
            </div>
          </div>
        </div>
      </div>

      {/* GREEN TRACK */}
      <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/45 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-emerald-300 uppercase tracking-wider">Groen (≥ min)</span>
          <span className="font-mono text-emerald-200">{scores.green} pt</span>
        </div>
        <div className="grid grid-cols-11 gap-1">
          {PC_GREEN_MINS.map((min, idx) => {
            const filled = idx < sheet.greenCount;
            const target = findGreen(idx);
            const bk = PC_GREEN_BONUS[idx];
            const bi = bk ? bonusIconKind(bk) : null;
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-mono text-emerald-200/75">{PC_GREEN_SCORES[idx + 1]}</span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`w-full h-9 rounded-lg border font-mono text-[11px] font-extrabold flex items-center justify-center transition-all ${
                    filled
                      ? 'bg-emerald-500 border-emerald-200 text-emerald-950'
                      : target
                        ? 'bg-emerald-300/25 border-emerald-300 text-white ring-2 ring-emerald-300 hover:bg-emerald-400/40 cursor-pointer'
                        : 'bg-emerald-950/60 border-emerald-400/30 text-emerald-200/80 cursor-default'
                  }`}
                >
                  {filled ? 'X' : `≥${min}`}
                </button>
                <div className={`h-5 flex items-center justify-center ${filled ? 'opacity-30' : ''}`}>
                  {bi && <BonusIcon kind={bi.kind} valueLabel={bi.label} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ORANGE TRACK */}
      <div className="rounded-xl bg-orange-950/35 border border-orange-400/45 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-orange-300 uppercase tracking-wider">Oranje</span>
          <span className="font-mono text-orange-200">{scores.orange} pt</span>
        </div>
        <div className="grid grid-cols-11 gap-1">
          {PC_ORANGE_MULT.map((mult, idx) => {
            const filled = idx < sheet.orange.length;
            const target = findOrange(idx);
            const bk = PC_ORANGE_BONUS[idx];
            const bi = bk ? bonusIconKind(bk) : null;
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`w-full h-9 rounded-lg border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    filled
                      ? 'bg-orange-500 border-orange-200 text-white'
                      : target
                        ? 'bg-orange-300/25 border-orange-300 text-white ring-2 ring-orange-300 hover:bg-orange-400/40 cursor-pointer'
                        : 'bg-orange-950/60 border-orange-400/30 text-orange-200/80 cursor-default'
                  }`}
                >
                  {filled ? sheet.orange[idx] : mult > 1 ? `×${mult}` : '·'}
                </button>
                <div className={`h-5 flex items-center justify-center ${filled ? 'opacity-30' : ''}`}>
                  {bi && <BonusIcon kind={bi.kind} valueLabel={bi.label} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PURPLE TRACK */}
      <div className="rounded-xl bg-purple-950/35 border border-purple-400/45 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-purple-300 uppercase tracking-wider">Paars (oplopend, na 6 reset)</span>
          <span className="font-mono text-purple-200">{scores.purple} pt</span>
        </div>
        <div className="grid grid-cols-11 gap-1">
          {PC_PURPLE_BONUS.map((bk, idx) => {
            const filled = idx < sheet.purple.length;
            const target = findPurple(idx);
            const bi = bk ? bonusIconKind(bk) : null;
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`w-full h-9 rounded-lg border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    filled
                      ? 'bg-purple-500 border-purple-200 text-white'
                      : target
                        ? 'bg-purple-300/25 border-purple-300 text-white ring-2 ring-purple-300 hover:bg-purple-400/40 cursor-pointer'
                        : 'bg-purple-950/60 border-purple-400/30 text-purple-200/80 cursor-default'
                  }`}
                >
                  {filled ? sheet.purple[idx] : idx === 0 ? '→' : '<'}
                </button>
                <div className={`h-5 flex items-center justify-center ${filled ? 'opacity-30' : ''}`}>
                  {bi && <BonusIcon kind={bi.kind} valueLabel={bi.label} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
        <div className="flex items-center gap-2">
          <BonusIcon kind="fox" size="xs" />
          <span className="text-slate-300">
            Uilen: <strong>{sheet.foxes}</strong> × {scores.lowest} = <strong className="text-amber-300">{scores.foxTotal}</strong>
          </span>
        </div>
        <div className="font-mono text-base font-extrabold text-amber-300">
          Totaal: {scores.total} pt
        </div>
      </div>
    </div>
  );
}
