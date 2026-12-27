import { Check, Sparkles } from 'lucide-react';
import { BonusIcon, type BonusIconKind } from './BonusIcon';
import { computeAreaScores } from './engine';
import {
  BLUE_SCORE_TABLE,
  GREEN_MULTIPLIERS,
  PINK_MIN_VALUES,
  SILVER_ROW_ORDER,
  SILVER_ROW_SCORE,
  type CleverArea,
  type CleverSheet,
  type CleverTarget,
  type SilverRowColor,
} from './types';

interface ScoreSheetProps {
  sheet: CleverSheet;
  validTargets: CleverTarget[];
  hintedAreas: CleverArea[];
  helperBanner?: string | null;
  isBonusBanner?: boolean;
  onPickTarget: (target: CleverTarget) => void;
}

const SILVER_ROW_STYLE: Record<SilverRowColor, { bg: string; active: string; text: string; badge: string; label: string }> = {
  yellow: {
    bg: 'bg-amber-50 border-amber-300 text-amber-900',
    active: 'bg-amber-200 border-amber-600 text-amber-950 ring-2 ring-amber-500/70',
    text: 'text-amber-900',
    badge: 'bg-amber-400',
    label: 'Geel',
  },
  blue: {
    bg: 'bg-blue-50 border-blue-300 text-blue-900',
    active: 'bg-blue-200 border-blue-600 text-blue-950 ring-2 ring-blue-500/70',
    text: 'text-blue-900',
    badge: 'bg-blue-600',
    label: 'Blauw',
  },
  green: {
    bg: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    active: 'bg-emerald-200 border-emerald-600 text-emerald-950 ring-2 ring-emerald-500/70',
    text: 'text-emerald-900',
    badge: 'bg-emerald-600',
    label: 'Groen',
  },
  pink: {
    bg: 'bg-pink-50 border-pink-300 text-pink-900',
    active: 'bg-pink-200 border-pink-600 text-pink-950 ring-2 ring-pink-500/70',
    text: 'text-pink-900',
    badge: 'bg-pink-500',
    label: 'Roze',
  },
};

const SILVER_COL_ICONS: BonusIconKind[] = ['reroll', 'freeYellow', 'fox', 'freeBlue', 'freeGreen', 'freePink'];
const YELLOW_ROW_ICONS: BonusIconKind[] = ['freeBlue', 'freeYellow', 'freeGreen', 'freePink'];
const YELLOW_COL_ICONS: BonusIconKind[] = ['reroll', 'extraDie', 'fox', 'freePink'];

const BLUE_BONUS_ICONS: Record<number, BonusIconKind> = {
  3: 'freeYellow',
  4: 'returnDie',
  5: 'reroll',
  6: 'freePink',
  7: 'fox',
  8: 'extraDie',
  10: 'freeGreen',
};

const GREEN_BONUS_ICONS: Record<number, BonusIconKind> = {
  3: 'freeBlue',
  5: 'returnDie',
  7: 'fox',
  8: 'extraDie',
  10: 'freePink',
  11: 'freeYellow',
};

const PINK_BONUS_ICONS: Record<number, BonusIconKind> = {
  2: 'returnDie',
  3: 'reroll',
  4: 'freeGreen',
  5: 'freeYellow',
  6: 'fox',
  7: 'freeBlue',
  8: 'freeSilver',
  9: 'extraDie',
  10: 'freeBlue',
  11: 'fox',
};

export function ScoreSheet({
  sheet,
  validTargets,
  hintedAreas,
  helperBanner,
  isBonusBanner,
  onPickTarget,
}: ScoreSheetProps) {
  const scores = computeAreaScores(sheet);

  const findSilverTarget = (silverRow: SilverRowColor, col: number) =>
    validTargets.find((t) => t.area === 'silver' && t.silverRow === silverRow && t.col === col) ?? null;

  const findYellowTarget = (row: number, col: number) =>
    validTargets.find((t) => t.area === 'yellow' && t.row === row && t.col === col) ?? null;

  const findSlotTarget = (area: 'blue' | 'green' | 'pink', slotIndex: number) =>
    validTargets.find((t) => t.area === area && t.slotIndex === slotIndex) ?? null;

  const isHinted = (area: CleverArea) => hintedAreas.includes(area);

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

      {/* TOP ROW: OFFICIAL SILVER (4 colored rows x 6) & YELLOW (4x4 with blank corners) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* SILVER AREA */}
        <section
          className={`xl:col-span-7 rounded-xl border p-2.5 transition-colors ${
            isHinted('silver')
              ? 'border-slate-200 bg-gradient-to-br from-slate-700/80 to-slate-800/90 ring-2 ring-slate-300/70'
              : 'border-slate-500/70 bg-gradient-to-br from-slate-700/60 to-slate-900/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 className="font-display text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
              Zilver <span className="font-normal text-[10px] text-slate-300">(4 kleurrijen · 0/2/4/7/11/16/22)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900/80 text-slate-100 border border-slate-400/50">
              {scores.silver} pt
            </span>
          </div>

          {/* Column completion bonuses header */}
          <div className="grid grid-cols-[18px_repeat(6,1fr)_32px] gap-1 items-center mb-1.5">
            <span />
            {SILVER_COL_ICONS.map((icon, c) => (
              <div key={c} className="flex justify-center">
                <BonusIcon kind={icon} size="xs" />
              </div>
            ))}
            <span className="text-[8px] text-slate-300 text-right">pt</span>
          </div>

          <div className="space-y-1">
            {SILVER_ROW_ORDER.map((rc) => {
              const st = SILVER_ROW_STYLE[rc];
              return (
                <div key={rc} className="grid grid-cols-[18px_repeat(6,1fr)_32px] gap-1 items-center">
                  <span className={`w-3.5 h-3.5 rounded-sm mx-auto ${st.badge}`} title={st.label} />
                  {sheet.silver[rc].map((marked, c) => {
                    const target = findSilverTarget(rc, c);
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={!target}
                        onClick={() => target && onPickTarget(target)}
                        aria-label={`Zilver ${st.label} ${c + 1}`}
                        className={`h-7 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                          marked
                            ? 'bg-slate-900 border-slate-200 text-white'
                            : target
                              ? `${st.active} cursor-pointer scale-[1.03] shadow-sm`
                              : `${st.bg} opacity-90 cursor-default`
                        }`}
                      >
                        {marked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : c + 1}
                      </button>
                    );
                  })}
                  <span className="font-mono text-[10px] font-bold text-slate-200 text-right">
                    {scores.silverByRow[rc]}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Official grey star scale */}
          <div className="mt-1.5 flex items-center justify-between text-[9px] font-mono text-slate-300 px-1">
            {SILVER_ROW_SCORE.slice(1).map((pts, i) => (
              <span key={i}>
                {i + 1}×={pts}
              </span>
            ))}
          </div>
        </section>

        {/* YELLOW AREA (Official 4x4 with blank cells & circle -> cross) */}
        <section
          className={`xl:col-span-5 rounded-xl border p-2.5 transition-colors ${
            isHinted('yellow')
              ? 'border-amber-300 bg-gradient-to-br from-amber-600/80 to-amber-800/90 ring-2 ring-amber-300/80'
              : 'border-amber-500/70 bg-gradient-to-br from-amber-600/55 to-amber-900/75'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 className="font-display text-xs sm:text-sm font-bold text-amber-50 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-300" />
              Geel <span className="font-normal text-[10px] text-amber-100">(○→⊗)</span>
            </h3>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-950/80 text-amber-100 border border-amber-400/50">
              {scores.yellow} pt
            </span>
          </div>

          <div className="grid grid-cols-[repeat(4,1fr)_28px] gap-1 items-center">
            {sheet.yellow.map((row, r) => (
              <div key={r} className="contents">
                {row.map((cell, c) => {
                  if (cell.value === null) {
                    return <div key={`${r}-${c}`} className="h-8 rounded-md bg-amber-950/40 border border-amber-500/20" />;
                  }
                  const target = findYellowTarget(r, c);
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!target}
                      onClick={() => target && onPickTarget(target)}
                      aria-label={`Geel ${cell.value}`}
                      className={`h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                        cell.crossed
                          ? 'bg-amber-950 border-amber-200 text-amber-200'
                          : cell.circled
                            ? target
                              ? 'bg-amber-200 border-amber-700 text-amber-950 ring-2 ring-white cursor-pointer'
                              : 'bg-amber-100 border-amber-500 text-amber-950 cursor-default'
                            : target
                              ? 'bg-white border-amber-400 text-amber-950 ring-2 ring-white/80 cursor-pointer hover:bg-amber-100'
                              : 'bg-amber-50/90 border-amber-300/70 text-amber-900 cursor-default'
                      }`}
                    >
                      {cell.crossed ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : cell.circled ? (
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-amber-700 text-[11px] font-black">
                          {cell.value}
                        </span>
                      ) : (
                        cell.value
                      )}
                    </button>
                  );
                })}
                <div className="flex justify-center">
                  <BonusIcon kind={YELLOW_ROW_ICONS[r]} size="xs" />
                </div>
              </div>
            ))}
            {YELLOW_COL_ICONS.map((icon, c) => (
              <div key={c} className="flex justify-center pt-0.5">
                <BonusIcon kind={icon} size="xs" />
              </div>
            ))}
            <span />
          </div>
          <div className="mt-1 text-[9.5px] text-amber-100/85">
            Bonussen: rij/kol vol met ○ of ⊗ · Punten: alleen ⊗ ({scores.yellowCrossed}×)
          </div>
        </section>
      </div>

      {/* BLUE AREA — 12 slots, Blue + White sum descending */}
      <section
        className={`rounded-xl border p-2.5 transition-colors ${
          isHinted('blue')
            ? 'border-sky-300 bg-gradient-to-r from-blue-800/85 to-blue-900/90 ring-2 ring-sky-300/80'
            : 'border-blue-500/70 bg-gradient-to-r from-blue-900/70 to-slate-900/80'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-sky-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
            Blauw <span className="font-normal text-[10px] text-sky-200">(altijd B + W, steeds ≤ vorige)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-950/90 text-sky-100 border border-sky-400/50">
            {scores.blue} pt
          </span>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
          {sheet.blue.map((val, idx) => {
            const target = findSlotTarget('blue', idx);
            const bonus = BLUE_BONUS_ICONS[idx];
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5">
                <span className="text-[8.5px] font-mono text-sky-200/90 leading-none">
                  {BLUE_SCORE_TABLE[idx + 1]}
                </span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  aria-label={`Blauw vak ${idx + 1}`}
                  className={`w-full h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    val !== null
                      ? 'bg-sky-400 border-sky-200 text-slate-950'
                      : target
                        ? 'bg-white border-sky-300 text-blue-950 ring-2 ring-white/90 hover:bg-sky-100 cursor-pointer'
                        : 'bg-blue-950/60 border-blue-500/40 text-blue-300/60 cursor-default'
                  }`}
                >
                  {val !== null ? val : target ? target.value : '–'}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {bonus && <BonusIcon kind={bonus} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* GREEN AREA — 6 multiplier pairs (first*m1 - second*m2, NEGATIVE allowed!) */}
      <section
        className={`rounded-xl border p-2.5 transition-colors ${
          isHinted('green')
            ? 'border-emerald-300 bg-gradient-to-r from-emerald-800/85 to-emerald-950/90 ring-2 ring-emerald-300/80'
            : 'border-emerald-500/70 bg-gradient-to-r from-emerald-900/65 to-slate-900/80'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="font-display text-xs sm:text-sm font-bold text-emerald-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
            Groen <span className="font-normal text-[10px] text-emerald-200">(1e − 2e na multiplier; minpunten mogelijk!)</span>
          </h3>
          <span
            className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
              scores.green < 0
                ? 'bg-red-950 border-red-400 text-red-200'
                : 'bg-emerald-950/90 border-emerald-400/50 text-emerald-100'
            }`}
          >
            {scores.green} pt
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-1.5">
          {Array.from({ length: 6 }).map((_, pIdx) => {
            const iA = pIdx * 2;
            const iB = pIdx * 2 + 1;
            const vA = sheet.green[iA];
            const vB = sheet.green[iB];
            const mA = GREEN_MULTIPLIERS[iA];
            const mB = GREEN_MULTIPLIERS[iB];
            const tA = findSlotTarget('green', iA);
            const tB = findSlotTarget('green', iB);
            const diff = scores.greenPairs[pIdx];
            return (
              <div
                key={pIdx}
                className="rounded-lg bg-emerald-950/70 border border-emerald-500/40 p-1.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[9px] font-bold">
                  <span className="text-emerald-300">Paar {pIdx + 1}</span>
                  <span
                    className={`font-mono px-1 rounded ${
                      diff === null
                        ? 'text-emerald-300/60'
                        : diff < 0
                          ? 'bg-red-500/30 text-red-200'
                          : 'bg-emerald-500/30 text-emerald-100'
                    }`}
                  >
                    {diff === null ? '—' : diff > 0 ? `+${diff}` : `${diff}`}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="flex-1 flex flex-col items-center gap-0.5">
                    <button
                      type="button"
                      disabled={!tA}
                      onClick={() => tA && onPickTarget(tA)}
                      className={`w-full h-7 rounded border font-mono text-[11px] font-extrabold flex items-center justify-center transition-all ${
                        vA !== null
                          ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                          : tA
                            ? 'bg-white border-emerald-300 text-emerald-950 ring-2 ring-white/80 cursor-pointer'
                            : 'bg-emerald-900/50 border-emerald-500/30 text-emerald-300/70 cursor-default'
                      }`}
                    >
                      {vA !== null ? vA : tA ? tA.value : mA > 1 ? `×${mA}` : '×1'}
                    </button>
                    <div className="h-5 flex items-center justify-center">
                      {GREEN_BONUS_ICONS[iA] && <BonusIcon kind={GREEN_BONUS_ICONS[iA]} size="xs" />}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-200 -mt-4">−</span>
                  <div className="flex-1 flex flex-col items-center gap-0.5">
                    <button
                      type="button"
                      disabled={!tB}
                      onClick={() => tB && onPickTarget(tB)}
                      className={`w-full h-7 rounded border font-mono text-[11px] font-extrabold flex items-center justify-center transition-all ${
                        vB !== null
                          ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                          : tB
                            ? 'bg-white border-emerald-300 text-emerald-950 ring-2 ring-white/80 cursor-pointer'
                            : 'bg-emerald-900/50 border-emerald-500/30 text-emerald-300/70 cursor-default'
                      }`}
                    >
                      {vB !== null ? vB : tB ? tB.value : mB > 1 ? `×${mB}` : '×1'}
                    </button>
                    <div className="h-5 flex items-center justify-center">
                      {GREEN_BONUS_ICONS[iB] && <BonusIcon kind={GREEN_BONUS_ICONS[iB]} size="xs" />}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PINK AREA — 12 sequential slots with min value thresholds */}
      <section
        className={`rounded-xl border p-2.5 transition-colors ${
          isHinted('pink')
            ? 'border-pink-300 bg-gradient-to-r from-pink-800/85 to-rose-950/90 ring-2 ring-pink-300/80'
            : 'border-pink-500/70 bg-gradient-to-r from-pink-900/65 to-slate-900/80'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="font-display text-xs sm:text-sm font-bold text-pink-50 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-pink-400" />
            Roze <span className="font-normal text-[10px] text-pink-200">(som; bonus alleen bij ≥ drempel)</span>
          </h3>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-pink-950/90 text-pink-100 border border-pink-400/50">
            {scores.pink} pt
          </span>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
          {sheet.pink.map((val, idx) => {
            const target = findSlotTarget('pink', idx);
            const minReq = PINK_MIN_VALUES[idx];
            const bonus = PINK_BONUS_ICONS[idx];
            const met = val !== null && minReq !== null && val >= minReq;
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5">
                <span className="text-[8.5px] font-bold text-pink-200 h-3 leading-none">
                  {minReq ? `≥${minReq}` : ''}
                </span>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => target && onPickTarget(target)}
                  aria-label={`Roze vak ${idx + 1}`}
                  className={`w-full h-8 rounded-md border font-mono text-xs font-extrabold flex items-center justify-center transition-all ${
                    val !== null
                      ? met
                        ? 'bg-pink-400 border-pink-100 text-slate-950'
                        : 'bg-pink-700/80 border-pink-400/60 text-pink-100'
                      : target
                        ? 'bg-white border-pink-300 text-pink-950 ring-2 ring-white/90 hover:bg-pink-100 cursor-pointer'
                        : 'bg-pink-950/60 border-pink-500/40 text-pink-300/60 cursor-default'
                  }`}
                >
                  {val !== null ? val : target ? target.value : '–'}
                </button>
                <div className="h-5 flex items-center justify-center">
                  {bonus && <BonusIcon kind={bonus} size="xs" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* TOTALS & FOX BONUS */}
      <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-300">
          <span>Zi:{scores.silver}</span>
          <span>Ge:{scores.yellow}</span>
          <span>Bl:{scores.blue}</span>
          <span>Gr:{scores.green}</span>
          <span>Rz:{scores.pink}</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/70 border border-red-400/50 text-red-100 font-semibold">
            <BonusIcon kind="fox" size="xs" />
            {sheet.foxes} × {scores.lowestPositiveArea} = +{scores.foxBonus}
          </span>
        </div>
        <div className="font-display text-base font-bold text-amber-300">
          Totaal: <span className="font-mono">{scores.total}</span> pt
        </div>
      </div>
    </div>
  );
}
