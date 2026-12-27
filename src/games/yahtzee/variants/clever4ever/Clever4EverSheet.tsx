import { Check, Sparkles } from 'lucide-react';
import { BonusIcon, type BonusIconKind } from '../../rollchain/BonusIcon';
import {
  C4_BLUE_COL_SCORES,
  C4_BLUE_ROW_BONUSES,
  C4_GREEN_BONUSES,
  C4_GREY_COL_SCORES,
  C4_GREY_ZONES,
  C4_PINK_BONUSES,
  C4_PINK_PROGRESS_SCORES,
  C4_YELLOW_BONUSES,
  C4_YELLOW_COL_BONUSES,
  computeC4Scores,
  getC4GreyZoneAt,
  type C4GreyShade,
  type C4Sheet,
  type C4Target,
} from './engine';

interface Clever4EverSheetProps {
  sheet: C4Sheet;
  validTargets: C4Target[];
  helperBanner?: string | null;
  isBonusBanner?: boolean;
  onPickTarget: (target: C4Target) => void;
}

const iconOf = (b: { icon: BonusIconKind } | null | undefined): BonusIconKind | null => b?.icon ?? null;

const SHADE_STYLE: Record<C4GreyShade, string> = {
  white: 'bg-zinc-100 text-zinc-900 border-zinc-400',
  light: 'bg-zinc-400 text-zinc-950 border-zinc-200',
  dark: 'bg-zinc-700 text-white border-zinc-500',
};

export function Clever4EverSheet({
  sheet,
  validTargets,
  helperBanner,
  isBonusBanner,
  onPickTarget,
}: Clever4EverSheetProps) {
  const scores = computeC4Scores(sheet);

  const findY = (r: number, c: number) => validTargets.find((t) => t.area === 'yellow' && t.row === r && t.col === c);
  const findB = (r: number, c: number) => validTargets.find((t) => t.area === 'blue' && t.row === r && t.col === c);
  const findG = (zoneId: number) => validTargets.find((t) => t.area === 'grey' && t.greyZoneId === zoneId);
  const findGrn = (i: number, half: 'top' | 'bottom') =>
    validTargets.find((t) => t.area === 'green' && t.slotIndex === i && t.greenHalf === half);
  const findP = (i: number) => validTargets.find((t) => t.area === 'pink' && t.slotIndex === i);

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl space-y-2.5 text-white">
      {helperBanner && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            isBonusBanner
              ? 'bg-amber-400/20 border-amber-400 text-amber-100'
              : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{helperBanner}</span>
        </div>
      )}

      {/* TOP ROW: YELLOW (3x5 +/-) & BLUE (6x6 Intersection) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* YELLOW */}
        <section className="xl:col-span-6 rounded-xl border border-amber-500/70 bg-gradient-to-br from-amber-600/55 to-amber-950/80 p-2.5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display text-xs sm:text-sm font-bold text-amber-50 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-300" />
              Geel <span className="font-normal text-[10px] text-amber-100">(↑ / − / + · kolom vol = pts)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-950 text-amber-100 border border-amber-400/50">
              {scores.yellow} pt
            </span>
          </div>

          <div className="space-y-1.5">
            {[0, 1, 2].map((r) => (
              <div key={r} className="grid grid-cols-[20px_repeat(5,1fr)_32px] gap-1 items-center">
                <span className="text-[11px] font-black text-center text-amber-200">{r === 0 ? '↑' : r === 1 ? '−' : '+'}</span>
                {[0, 1, 2, 3, 4].map((c) => {
                  const val = sheet.yellow[r][c];
                  const t = findY(r, c);
                  const b = C4_YELLOW_BONUSES[r][c];
                  return (
                    <div key={c} className="flex flex-col items-center gap-0.5">
                      <button
                        type="button"
                        disabled={!t}
                        onClick={() => t && onPickTarget(t)}
                        className={`w-full h-7 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                          val !== null
                            ? r === 1
                              ? 'bg-red-950 border-red-300 text-red-100'
                              : 'bg-amber-300 border-white text-amber-950'
                            : t
                              ? 'bg-white border-amber-200 text-amber-950 ring-2 ring-white cursor-pointer'
                              : 'bg-amber-950/55 border-amber-500/40 text-amber-200/60 cursor-default'
                        }`}
                      >
                        {val !== null ? val : t ? t.value : '–'}
                      </button>
                      <div className="h-4.5 flex items-center justify-center">
                        {iconOf(b) && <BonusIcon kind={iconOf(b)!} size="xs" />}
                      </div>
                    </div>
                  );
                })}
                <span className="font-mono text-[10px] font-bold text-right text-amber-100">
                  {r === 0 ? '0' : r === 1 ? `−${scores.yellowNeg}` : `+${scores.yellowPos}`}
                </span>
              </div>
            ))}
            <div className="grid grid-cols-[20px_repeat(5,1fr)_32px] gap-1 items-center pt-0.5">
              <span />
              {C4_YELLOW_COL_BONUSES.map((pts, c) => (
                <span key={c} className="text-[9.5px] font-mono font-bold text-center text-amber-200 bg-amber-950/60 rounded py-0.5 border border-amber-500/40">
                  +{pts}
                </span>
              ))}
              <span className="text-[9.5px] font-mono font-bold text-right text-emerald-300">+{scores.yellowCols}</span>
            </div>
          </div>
        </section>

        {/* BLUE (6x6 Intersection) */}
        <section className="xl:col-span-6 rounded-xl border border-sky-400/70 bg-gradient-to-br from-blue-800/70 to-slate-950/85 p-2.5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display text-xs sm:text-sm font-bold text-sky-50 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
              Blauw <span className="font-normal text-[10px] text-sky-200">(kruispunt Blauw × Wit · 2+ = bonus/pts)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-950 text-sky-100 border border-sky-400/50">
              {scores.blue} pt
            </span>
          </div>

          <div className="space-y-0.5">
            {sheet.blue.map((row, r) => (
              <div key={r} className="grid grid-cols-[16px_repeat(6,1fr)_24px] gap-0.5 items-center">
                <span className="text-[9px] font-mono font-bold text-sky-200 text-center">{r + 1}</span>
                {row.map((checked, c) => {
                  const t = findB(r, c);
                  const isMainDiag = r === c;
                  const isAntiDiag = r + c === 5;
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={!t}
                      onClick={() => t && onPickTarget(t)}
                      className={`h-6 rounded border font-mono text-[10px] font-extrabold flex items-center justify-center transition-all ${
                        checked
                          ? 'bg-sky-400 border-white text-slate-950'
                          : t
                            ? 'bg-white border-sky-200 text-blue-950 ring-2 ring-white cursor-pointer'
                            : isMainDiag
                              ? 'bg-sky-900/75 border-sky-400/70 text-sky-200/80'
                              : isAntiDiag
                                ? 'bg-indigo-900/65 border-indigo-400/60 text-indigo-200/75'
                                : 'bg-blue-950/60 border-blue-500/35 text-blue-300/60'
                      }`}
                    >
                      {checked ? <Check className="w-3 h-3 stroke-[3]" /> : c + 1}
                    </button>
                  );
                })}
                <div className="flex justify-center">
                  <BonusIcon kind={C4_BLUE_ROW_BONUSES[r].icon} size="xs" title={`Rij ${r + 1}: 2 kruisjes`} />
                </div>
              </div>
            ))}
            <div className="grid grid-cols-[16px_repeat(6,1fr)_24px] gap-0.5 items-center pt-0.5">
              <span />
              {C4_BLUE_COL_SCORES.map((pts, c) => (
                <span key={c} className="text-[8.5px] font-mono font-bold text-center text-sky-200">{pts}</span>
              ))}
              <BonusIcon kind="polishSilver" size="xs" title="Hoofddiagonaal 2×" />
            </div>
          </div>
        </section>
      </div>

      {/* GREY (3x10 Connected polyomino sub-areas) */}
      <section className="rounded-xl border border-zinc-400/70 bg-gradient-to-r from-zinc-800/80 to-zinc-950/90 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-zinc-100 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-zinc-400" />
            Grijs <span className="font-normal text-[10px] text-zinc-300">(heel verbonden blok ≤ worp · 3 tinten = 3× vos!)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-zinc-950 text-zinc-100 border border-zinc-400/50">
            {scores.grey} pt
          </span>
        </div>

        <div className="grid grid-cols-10 gap-1 mb-0.5">
          {C4_GREY_COL_SCORES.map((pts, c) => (
            <span key={c} className="text-[9px] font-mono font-bold text-center text-zinc-300">{pts}</span>
          ))}
        </div>
        <div className="grid grid-cols-10 gap-1">
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => {
              const zone = getC4GreyZoneAt(r, c)!;
              const marked = sheet.grey[r][c];
              const target = findG(zone.id);
              const bonusHere = zone.bonus && zone.bonus.row === r && zone.bonus.col === c ? zone.bonus.def : null;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  className={`h-7 rounded-md border flex items-center justify-center transition-all ${
                    marked
                      ? 'bg-emerald-500 border-white text-slate-950'
                      : target
                        ? `${SHADE_STYLE[zone.shade]} ring-2 ring-amber-300 scale-[1.03] cursor-pointer`
                        : `${SHADE_STYLE[zone.shade]} ${zone.starter ? 'border-red-400/80' : ''} cursor-default`
                  }`}
                >
                  {marked ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : bonusHere ? (
                    <BonusIcon kind={bonusHere.icon} size="xs" />
                  ) : (
                    <span className="text-[8.5px] opacity-60 font-mono">{zone.cells.length}</span>
                  )}
                </button>
              );
            }),
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-[9.5px] text-zinc-300">
          {(['white', 'light', 'dark'] as C4GreyShade[]).map((sh) => {
            const done = C4_GREY_ZONES.filter((z) => z.shade === sh).every((z) => z.cells.every(([r, c]) => sheet.grey[r][c]));
            return (
              <span key={sh} className="inline-flex items-center gap-1">
                <span className={`w-3 h-3 rounded-sm border ${SHADE_STYLE[sh]}`} />
                {sh === 'white' ? 'Wit' : sh === 'light' ? 'Licht' : 'Donker'}
                <BonusIcon kind="fox" size="xs" className={done ? 'ring-1 ring-amber-300' : 'opacity-40'} />
              </span>
            );
          })}
        </div>
      </section>

      {/* GREEN (Split-triangles, x2 from slot 4 onward!) */}
      <section className="rounded-xl border border-emerald-500/70 bg-gradient-to-r from-emerald-900/70 to-slate-950/85 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-emerald-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
            Groen <span className="font-normal text-[10px] text-emerald-200">(boven & onder onafhankelijk · vanaf #4 ×2!)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-100 border border-emerald-400/50">
            {scores.green} pt
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
          {Array.from({ length: 8 }).map((_, i) => {
            const tVal = sheet.greenTop[i];
            const bVal = sheet.greenBottom[i];
            const tTarget = findGrn(i, 'top');
            const bTarget = findGrn(i, 'bottom');
            const pairPts = scores.greenPairs[i];
            const bDef = C4_GREEN_BONUSES[i];
            return (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-mono font-bold text-emerald-200 h-3 leading-none">
                  {pairPts !== null ? `+${pairPts}` : i >= 3 ? '×2' : '×1'}
                </span>
                <button
                  type="button"
                  disabled={!tTarget}
                  onClick={() => tTarget && onPickTarget(tTarget)}
                  className={`w-full h-6 rounded-t-md border font-mono text-[11px] font-extrabold flex items-center justify-center ${
                    tVal !== null
                      ? 'bg-emerald-300 border-white text-slate-950'
                      : tTarget
                        ? 'bg-white border-emerald-300 text-emerald-950 ring-2 ring-white cursor-pointer'
                        : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300/60'
                  }`}
                >
                  {tVal !== null ? tVal : tTarget ? tTarget.value : '▲'}
                </button>
                <button
                  type="button"
                  disabled={!bTarget}
                  onClick={() => bTarget && onPickTarget(bTarget)}
                  className={`w-full h-6 rounded-b-md border font-mono text-[11px] font-extrabold flex items-center justify-center ${
                    bVal !== null
                      ? 'bg-emerald-500 border-white text-slate-950'
                      : bTarget
                        ? 'bg-white border-emerald-300 text-emerald-950 ring-2 ring-white cursor-pointer'
                        : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300/60'
                  }`}
                >
                  {bVal !== null ? bVal : bTarget ? bTarget.value : '▼'}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {iconOf(bDef) && <BonusIcon kind={iconOf(bDef)!} size="xs" title="Bonus bij onderste vak" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PINK (Special 2/3/4/5/6 rules) */}
      <section className="rounded-xl border border-pink-500/70 bg-gradient-to-r from-pink-900/65 to-slate-950/85 p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-pink-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-pink-400" />
            Roze <span className="font-normal text-[10px] text-pink-200">(2:+2 · 3:extra 3 · 4:+4 · 5:bonus · 6:bonus+3)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-pink-950 text-pink-100 border border-pink-400/50">
            {scores.pink} pt
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
          {sheet.pink.map((slot, i) => {
            const t = findP(i);
            const b = C4_PINK_BONUSES[i];
            return (
              <div key={i} className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-mono text-pink-200">{C4_PINK_PROGRESS_SCORES[i + 1]}</span>
                <button
                  type="button"
                  disabled={!t}
                  onClick={() => t && onPickTarget(t)}
                  className={`w-full h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center ${
                    slot
                      ? slot.circledBonusPts > 0
                        ? 'bg-pink-400 border-white text-slate-950 ring-2 ring-amber-300'
                        : 'bg-pink-700 border-pink-300 text-white'
                      : t
                        ? 'bg-white border-pink-200 text-pink-950 ring-2 ring-white cursor-pointer'
                        : 'bg-pink-950/60 border-pink-500/40 text-pink-300/60'
                  }`}
                >
                  {slot ? slot.value : t ? t.value : '–'}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {iconOf(b) && <BonusIcon kind={iconOf(b)!} size="xs" title="Alleen bij 5 of 6" />}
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
          <span>Bl:{scores.blue}</span>
          <span>Gr:{scores.grey}</span>
          <span>Gn:{scores.green}</span>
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
