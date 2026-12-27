import { Check, Sparkles } from 'lucide-react';
import { BonusIcon, type BonusIconKind } from '../../rollchain/BonusIcon';
import {
  C3_BLUE_BONUSES,
  C3_BLUE_SIDE_SCORES,
  C3_BROWN_GAP_BONUSES,
  C3_BROWN_SCORES,
  C3_BROWN_VALUES,
  C3_PINK_BONUSES,
  C3_PINK_MULTIPLIERS,
  C3_TURQ_COL_BONUSES,
  C3_TURQ_ROW_BONUSES,
  C3_TURQ_ROW_SCORES,
  C3_YELLOW_GAP_BONUSES,
  C3_YELLOW_GREY,
  C3_YELLOW_ROW_SCORES,
  computeC3Scores,
  type C3Sheet,
  type C3Target,
} from './engine';

interface Clever3SheetProps {
  sheet: C3Sheet;
  validTargets: C3Target[];
  helperBanner?: string | null;
  isBonusBanner?: boolean;
  onPickTarget: (target: C3Target) => void;
}

const iconOf = (b: { icon: BonusIconKind } | null | undefined): BonusIconKind | null => b?.icon ?? null;

export function Clever3Sheet({
  sheet,
  validTargets,
  helperBanner,
  isBonusBanner,
  onPickTarget,
}: Clever3SheetProps) {
  const scores = computeC3Scores(sheet);

  const findY = (r: number, c: number) => validTargets.find((t) => t.area === 'yellow' && t.row === r && t.col === c);
  const findT = (c: number) => validTargets.find((t) => t.area === 'turquoise' && t.col === c);
  const findB = (i: number) => validTargets.find((t) => t.area === 'blue' && t.slotIndex === i);
  const findBr = (i: number) => validTargets.find((t) => t.area === 'brown' && t.slotIndex === i);
  const findP = (i: number, mode: 'bonus' | 'points') =>
    validTargets.find((t) => t.area === 'pink' && t.slotIndex === i && t.pinkMode === mode);

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl space-y-2.5 text-white">
      {helperBanner && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            isBonusBanner
              ? 'bg-amber-400/20 border-amber-400 text-amber-100'
              : 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{helperBanner}</span>
        </div>
      )}

      {/* TOP ROW: YELLOW (I/II/III) & TURQUOISE (5x6) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* YELLOW */}
        <section className="xl:col-span-6 rounded-xl border border-amber-500/70 bg-gradient-to-br from-amber-600/55 to-amber-950/80 p-2.5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display text-xs sm:text-sm font-bold text-amber-50 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-300" />
              Geel <span className="font-normal text-[10px] text-amber-100">(Worp I / II / III · Grijs = passief)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-950/85 text-amber-100 border border-amber-400/50">
              {scores.yellow} pt
            </span>
          </div>

          <div className="flex items-center justify-between text-[9px] font-mono text-amber-200 px-6 mb-1">
            {C3_YELLOW_ROW_SCORES.slice(1).map((pts, i) => (
              <span key={i}>{i + 1}×={pts}</span>
            ))}
          </div>

          <div className="space-y-1">
            {[0, 1, 2].map((r) => (
              <div key={r} className="space-y-1">
                <div className="grid grid-cols-[20px_repeat(6,1fr)_28px] gap-1 items-center">
                  <span className="text-[11px] font-black text-amber-200 text-center">{['I', 'II', 'III'][r]}</span>
                  {[0, 1, 2, 3, 4, 5].map((c) => {
                    const marked = sheet.yellow[r][c];
                    const isGrey = C3_YELLOW_GREY[r][c];
                    const target = findY(r, c);
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={!target}
                        onClick={() => target && onPickTarget(target)}
                        className={`h-7 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                          marked
                            ? 'bg-amber-950 border-amber-200 text-amber-200'
                            : target
                              ? 'bg-white border-amber-300 text-amber-950 ring-2 ring-white cursor-pointer scale-[1.04]'
                              : isGrey
                                ? 'bg-slate-400/80 border-slate-200 text-slate-900 cursor-default'
                                : 'bg-amber-50/90 border-amber-300/70 text-amber-900 cursor-default'
                        }`}
                      >
                        {marked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : c + 1}
                      </button>
                    );
                  })}
                  <span className="font-mono text-[10px] font-bold text-amber-100 text-right">{scores.yellowByRow[r]}</span>
                </div>
                {r < 2 && (
                  <div className="grid grid-cols-[20px_repeat(6,1fr)_28px] gap-1 items-center">
                    <span />
                    {C3_YELLOW_GAP_BONUSES[r].map((b, c) => (
                      <div key={c} className="flex justify-center">
                        {iconOf(b) ? <BonusIcon kind={iconOf(b)!} size="xs" /> : <span className="h-5" />}
                      </div>
                    ))}
                    <span />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* TURQUOISE */}
        <section className="xl:col-span-6 rounded-xl border border-cyan-500/70 bg-gradient-to-br from-cyan-700/55 to-slate-900/85 p-2.5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display text-xs sm:text-sm font-bold text-cyan-50 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-300" />
              Turquoise <span className="font-normal text-[10px] text-cyan-100">(gelijke stenen = extra kruisjes!)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-950/85 text-cyan-100 border border-cyan-400/50">
              {scores.turquoise} pt
            </span>
          </div>

          <div className="flex items-center justify-between text-[9px] font-mono text-cyan-200 px-2 mb-1">
            {C3_TURQ_ROW_SCORES.slice(1).map((pts, i) => (
              <span key={i}>{i + 1}×={pts}</span>
            ))}
          </div>

          <div className="space-y-1">
            {[0, 1, 2, 3, 4].map((r) => (
              <div key={r} className="grid grid-cols-[repeat(6,1fr)_26px_26px] gap-1 items-center">
                {[0, 1, 2, 3, 4, 5].map((c) => {
                  const marked = sheet.turquoise[r][c];
                  const t = findT(c);
                  const nextFreeRow = sheet.turquoise.findIndex((row) => !row[c]);
                  const canClick = t && !marked && r === nextFreeRow;
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={!canClick}
                      onClick={() => canClick && t && onPickTarget(t)}
                      className={`h-6.5 rounded-md border font-mono text-[11px] font-extrabold flex items-center justify-center transition-all ${
                        marked
                          ? 'bg-cyan-950 border-cyan-200 text-cyan-200'
                          : canClick
                            ? 'bg-white border-cyan-300 text-cyan-950 ring-2 ring-white cursor-pointer'
                            : 'bg-cyan-100/85 border-cyan-400/60 text-cyan-950 cursor-default'
                      }`}
                    >
                      {marked ? <Check className="w-3 h-3 stroke-[3]" /> : c + 1}
                    </button>
                  );
                })}
                <div className="flex justify-center">
                  {iconOf(C3_TURQ_ROW_BONUSES[r]) && <BonusIcon kind={iconOf(C3_TURQ_ROW_BONUSES[r])!} size="xs" />}
                </div>
                <span className="font-mono text-[10px] font-bold text-cyan-100 text-right">{scores.turqByRow[r]}</span>
              </div>
            ))}
            <div className="grid grid-cols-[repeat(6,1fr)_26px_26px] gap-1 items-center pt-0.5">
              {C3_TURQ_COL_BONUSES.map((b, c) => (
                <div key={c} className="flex justify-center">
                  {iconOf(b) && <BonusIcon kind={iconOf(b)!} size="xs" />}
                </div>
              ))}
              <span />
              <span />
            </div>
          </div>
        </section>
      </div>

      {/* BLUE (Centered on 7) */}
      <section className="rounded-xl border border-indigo-400/70 bg-gradient-to-r from-indigo-900/75 to-blue-950/85 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-indigo-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400" />
            Blauw <span className="font-normal text-[10px] text-indigo-200">(B+W · links −1, rechts +1, of reset met 7 · ≤4/≥10 = +4pt)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-950 text-indigo-100 border border-indigo-400/50">
            {scores.blue} pt
          </span>
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-13 gap-1 items-start">
          {sheet.blue.map((val, i) => {
            const dist = Math.abs(i - 6);
            const pts = i === 6 ? null : C3_BLUE_SIDE_SCORES[dist];
            const target = findB(i);
            const bonus = C3_BLUE_BONUSES[i];
            return (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <span className="text-[8.5px] font-mono text-indigo-200 h-3 leading-none">
                  {pts ?? '★'}
                </span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`w-full h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    i === 6
                      ? 'bg-indigo-300 border-white text-indigo-950 font-black'
                      : val !== null
                        ? val <= 4 || val >= 10
                          ? 'bg-emerald-400 border-white text-slate-950'
                          : 'bg-indigo-400 border-indigo-100 text-slate-950'
                        : target
                          ? 'bg-white border-indigo-200 text-indigo-950 ring-2 ring-white cursor-pointer'
                          : 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300/60 cursor-default'
                  }`}
                >
                  {val !== null ? val : target ? target.value : i < 6 ? '−1' : '+1'}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {iconOf(bonus) && <BonusIcon kind={iconOf(bonus)!} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* BROWN (12 slots skip-forward with gap bonuses) */}
      <section className="rounded-xl border border-amber-700/70 bg-gradient-to-r from-amber-950/85 to-stone-900/90 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-amber-100 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-600" />
            Bruin <span className="font-normal text-[10px] text-amber-200/85">(van links naar rechts · bonus als beide buren ⊗)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-stone-950 text-amber-200 border border-amber-600/50">
            {scores.brown} pt
          </span>
        </div>

        <div className="flex items-center justify-between text-[8.5px] font-mono text-amber-300/90 px-1 mb-1">
          {C3_BROWN_SCORES.slice(1).map((p, i) => (
            <span key={i}>{i + 1}×={p}</span>
          ))}
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
          {sheet.brown.map((marked, i) => {
            const target = findBr(i);
            const gapBonus = i < 11 ? C3_BROWN_GAP_BONUSES[i] : null;
            return (
              <div key={i} className="relative flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`w-full h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    marked
                      ? 'bg-amber-600 border-amber-200 text-white'
                      : target
                        ? 'bg-white border-amber-300 text-amber-950 ring-2 ring-white cursor-pointer'
                        : 'bg-stone-800/80 border-amber-800/50 text-amber-200/75 cursor-default'
                  }`}
                >
                  {marked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : C3_BROWN_VALUES[i]}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {iconOf(gapBonus) && <BonusIcon kind={iconOf(gapBonus)!} size="xs" title="Bonus als dit vak & rechts ervan vol zijn" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PINK (Half+Bonus OR Multiply Points) */}
      <section className="rounded-xl border border-pink-500/70 bg-gradient-to-r from-pink-900/65 to-slate-900/85 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-pink-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-pink-400" />
            Roze <span className="font-normal text-[10px] text-pink-200">(kies: ÷2 + bonus, OF ×multiplier punten!)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-pink-950 text-pink-100 border border-pink-400/50">
            {scores.pink} pt
          </span>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
          {sheet.pink.map((slot, i) => {
            const tBonus = findP(i, 'bonus');
            const tPts = findP(i, 'points');
            const b = C3_PINK_BONUSES[i];
            return (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-black text-pink-200">×{C3_PINK_MULTIPLIERS[i]}</span>
                {slot ? (
                  <div
                    className={`w-full h-9 rounded-md border flex flex-col items-center justify-center font-mono text-xs font-black ${
                      slot.tookBonus
                        ? 'bg-pink-400 border-white text-slate-950'
                        : 'bg-pink-800 border-pink-300 text-white'
                    }`}
                  >
                    {slot.value}
                  </div>
                ) : tBonus || tPts ? (
                  <div className="w-full space-y-0.5">
                    {tPts && (
                      <button
                        type="button"
                        onClick={() => onPickTarget(tPts)}
                        className="w-full py-0.5 rounded bg-white text-pink-950 border border-pink-300 font-mono text-[9.5px] font-black hover:bg-pink-100 cursor-pointer leading-tight"
                      >
                        {tPts.value}pt
                      </button>
                    )}
                    {tBonus && (
                      <button
                        type="button"
                        onClick={() => onPickTarget(tBonus)}
                        className="w-full py-0.5 rounded bg-amber-300 text-slate-950 border border-white font-mono text-[9.5px] font-black hover:bg-amber-200 cursor-pointer leading-tight"
                      >
                        {tBonus.value}+B
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-9 rounded-md bg-pink-950/60 border border-pink-500/40 flex items-center justify-center text-pink-300/60 text-xs">
                    –
                  </div>
                )}
                <div className="h-5 flex items-center justify-center relative">
                  {iconOf(b) && (
                    <BonusIcon
                      kind={iconOf(b)!}
                      size="xs"
                      className={slot?.bonusCrossed ? 'opacity-25 grayscale' : ''}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* TOTALS */}
      <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-300">
          <span>Ge:{scores.yellow}</span>
          <span>Tu:{scores.turquoise}</span>
          <span>Bl:{scores.blue}</span>
          <span>Br:{scores.brown}</span>
          <span>Rz:{scores.pink}</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/70 border border-red-400/50 text-red-100 font-semibold">
            <BonusIcon kind="fox" size="xs" />
            {sheet.foxes} × {scores.lowestPositive} = +{scores.foxBonus}
          </span>
        </div>
        <div className="font-display text-base font-bold text-amber-300">
          Totaal: <span className="font-mono">{scores.total}</span> pt
        </div>
      </div>
    </div>
  );
}
