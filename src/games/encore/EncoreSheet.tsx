import { Check, Diamond, Dices, Flame, Lock, Sparkles, Star, Trophy } from 'lucide-react';
import { BonusIcon } from '../thinkdouble/rollchain/BonusIcon';
import {
  DIAMOND_TRACK_MILESTONES,
  ENCORE_COL_LABELS,
  ENCORE_COL_SCORES_FIRST,
  ENCORE_COL_SCORES_OTHER,
  ENCORE_COLORS,
  ENCORE_ROW_BONUSES,
  ENCORE_ROW_LABELS,
  ENCORE_ROW_SCORES_FIRST,
  ENCORE_ROW_SCORES_OTHER,
  ENCORE_START_COL,
  PASS_TRACK_MILESTONES,
  TREASURE_META,
  getComboMultiplier,
  getLevelConfig,
} from './config/levels';
import { computeEncoreScores, getJokerProgressionStats, getSpecialDieAvailability } from './engine';
import {
  ExplosionTileIcon,
  JokerCardBadge,
  MysteryTileIcon,
  TreasureChestIcon,
} from './components/EncoreIcons';
import type {
  EncoreAnimationState,
  EncoreBoardData,
  EncoreColor,
  EncoreLevelId,
  EncorePassCombo,
  EncoreSheet,
  IntersectionCategory,
  TreasureType,
} from './types';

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

const COLOR_BADGE: Record<EncoreColor, string> = {
  green: 'bg-lime-500 text-lime-950 border-lime-200',
  yellow: 'bg-yellow-400 text-amber-950 border-yellow-100',
  blue: 'bg-sky-500 text-white border-sky-200',
  pink: 'bg-rose-500 text-white border-rose-200',
  orange: 'bg-orange-500 text-white border-orange-200',
};

interface EncoreSheetProps {
  levelId: EncoreLevelId;
  board: EncoreBoardData;
  sheet: EncoreSheet;
  selectedCells: [number, number][];
  hintCells?: [number, number][];
  claimedColsFirst: boolean[];
  claimedColorsFirst: Record<EncoreColor, boolean>;
  claimedRowsFirst: boolean[];
  highlightCols?: number[];
  passCombo?: EncorePassCombo | null;
  lastAnimation?: EncoreAnimationState | null;
  reducedMotion?: boolean;
  turnsUsed: number;
  maxTurns: number;
  readOnly?: boolean;
  endedByColors?: boolean;
  onCellClick: (r: number, c: number) => void;
}

export function EncoreSheetView({
  levelId,
  board,
  sheet,
  selectedCells,
  hintCells = [],
  claimedColsFirst,
  claimedColorsFirst,
  claimedRowsFirst,
  highlightCols = [],
  passCombo = null,
  lastAnimation = null,
  reducedMotion = false,
  turnsUsed,
  maxTurns,
  readOnly = false,
  endedByColors = false,
  onCellClick,
}: EncoreSheetProps) {
  const level = getLevelConfig(levelId);
  const isV2 = level.ruleset === 'keeropkeer2';
  const isV3 = level.ruleset === 'keeropkeer3';
  const isTreasure = level.ruleset === 'treasure';
  const showRowScoreCol = isTreasure || isV2;

  const scores = computeEncoreScores(
    sheet,
    level.ruleset,
    Math.max(0, maxTurns - turnsUsed),
    endedByColors,
    board.cells,
  );
  const selectedSet = new Set(selectedCells.map(([r, c]) => `${r},${c}`));
  const hintSet = new Set(hintCells.map(([r, c]) => `${r},${c}`));
  const bombCells =
    lastAnimation?.kind === 'bomb' && lastAnimation.cells
      ? new Set(lastAnimation.cells.map(([r, c]) => `${r},${c}`))
      : null;

  const gridColsClass = isV2
    ? 'grid-cols-[34px_repeat(15,1fr)_26px]'
    : isTreasure
      ? 'grid-cols-[repeat(15,1fr)_42px]'
      : 'grid-cols-[repeat(15,1fr)]';

  const spStats = getSpecialDieAvailability(sheet);
  const jokerStats = getJokerProgressionStats(sheet, level.totalJokers);
  const comboMult = getComboMultiplier(sheet.comboStreak ?? 0);
  const distinctTreasures = sheet.collectedTreasures ?? [];

  return (
    <div className="bg-[#1A1C1E] border border-[#3C4146] rounded-2xl p-3 sm:p-4 shadow-xl space-y-3 text-white overflow-x-auto">
      {/* Level 8 & 9 Treasure Hunt + Combo HUD */}
      {isTreasure && (
        <div className="rounded-xl bg-gradient-to-r from-[#261E14] via-[#1C1B22] to-[#1D232A] border border-amber-400/40 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-amber-300">
              <Trophy className="w-3.5 h-3.5" />
              Schatten:
            </span>
            {(['bronze', 'silver', 'gold', 'magic'] as TreasureType[]).map((tt) => {
              const collected = distinctTreasures.includes(tt);
              return (
                <span
                  key={tt}
                  title={`${TREASURE_META[tt].name}: ${TREASURE_META[tt].rewardLabel}`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-bold ${
                    collected
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-white/5 border-white/15 text-slate-400'
                  }`}
                >
                  <TreasureChestIcon type={tt} size="xs" claimed={collected} />
                  <span>{tt === 'magic' ? '+2J' : `+${TREASURE_META[tt].points}`}</span>
                </span>
              );
            })}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                sheet.treasureSetBonus > 0
                  ? 'bg-amber-400 text-slate-950 border-white'
                  : 'bg-white/5 text-amber-200/80 border-amber-400/30'
              }`}
            >
              3 diff: {distinctTreasures.length}/3 (+100)
            </span>
          </div>

          {level.hasComboMultiplier && (
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-black ${
                comboMult >= 2
                  ? 'bg-gradient-to-r from-orange-500 to-rose-500 border-amber-200 text-white shadow'
                  : comboMult > 1
                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                    : 'bg-white/5 border-white/15 text-slate-400'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Combo: {sheet.comboStreak ?? 0}</span>
              <span className="font-mono text-amber-200">×{comboMult}</span>
            </div>
          )}
        </div>
      )}

      {/* V3 Top Objective Strip: 10 X-Tokens */}
      {isV3 && (
        <div className="rounded-xl bg-black/40 border border-sky-400/30 p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold text-sky-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              X-Fiches ({sheet.xTokens.filter((t) => !t.removed).length} over van 10)
            </span>
            {sheet.freeCrossesPending > 0 && (
              <span className="text-[11px] font-bold text-amber-300 bg-amber-400/15 border border-amber-400/40 rounded px-2 py-0.5">
                +{sheet.freeCrossesPending} vrij kruisje klaar!
              </span>
            )}
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {sheet.xTokens.map((tok) => (
              <div
                key={tok.id}
                title={tok.revealed ? `Verwijderd: ${tok.label}` : 'Gedekt X-fiche'}
                className={`h-11 rounded-lg border flex flex-col items-center justify-center text-center leading-tight transition-all duration-300 ${
                  tok.removed
                    ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200 scale-95'
                    : 'bg-gradient-to-br from-rose-900/90 to-red-950 border-rose-400/70 text-rose-100 shadow-sm'
                } ${!reducedMotion && tok.removed && lastAnimation?.kind === 'xtoken' ? 'animate-pulse' : ''}`}
              >
                {tok.removed ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    <span className="text-[8px] font-bold truncate max-w-full px-0.5">
                      {tok.label}
                    </span>
                  </>
                ) : (
                  <span className="font-display text-lg font-black">X</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Column headers + 7×15 Grid with overlay Intersection markers */}
      <div className="min-w-[540px] space-y-1">
        <div className={`grid ${gridColsClass} gap-0.5 items-center text-center text-[10px] font-black`}>
          {isV2 && <span className="text-slate-400">Rij</span>}
          {ENCORE_COL_LABELS.map((lbl, c) => {
            const isHighlighted = highlightCols.includes(c);
            return (
              <span
                key={lbl}
                className={`rounded py-0.5 ${
                  isHighlighted
                    ? 'bg-orange-500 text-white ring-1 ring-amber-300 animate-pulse'
                    : c === ENCORE_START_COL
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300'
                }`}
              >
                {lbl}
              </span>
            );
          })}
          {showRowScoreCol && <span className="text-amber-300 text-[9px]">{isTreasure ? 'Rij pt' : '5'}</span>}
        </div>

        {/* Relative wrapper for grid rows + intersection corner overlays */}
        <div className="relative space-y-0.5">
          {board.cells.map((row, r) => {
            const rowBonus = ENCORE_ROW_BONUSES[r];
            const rowTakenByOther = claimedRowsFirst[r] && !sheet.claimedRowBonus[r];
            const rowPtsEarned = sheet.rowPoints?.[r] ?? null;
            const rowFull = sheet.completedRows[r];
            const rowFirstGone = claimedRowsFirst[r] && rowPtsEarned !== ENCORE_ROW_SCORES_FIRST[r];
            return (
              <div key={r} className={`grid ${gridColsClass} gap-0.5 items-center`}>
                {isV2 && (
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
                  const key = `${r},${c}`;
                  const checked = sheet.checked[r][c];
                  const isSel = selectedSet.has(key);
                  const isHint = hintSet.has(key);
                  const isStart = c === ENCORE_START_COL;
                  const isBombed = Boolean(bombCells?.has(key));
                  const isColHighlighted = highlightCols.includes(c) && !checked;
                  const treasureLocked = Boolean(cell.treasure && claimedColsFirst[c] && !sheet.claimedTreasureCells?.includes(key));
                  const mysteryLocked = Boolean(cell.hasMystery && claimedColsFirst[c] && !sheet.triggeredMystery?.includes(key));

                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={checked || readOnly}
                      onClick={() => onCellClick(r, c)}
                      aria-label={`${ENCORE_ROW_LABELS[r]}${ENCORE_COL_LABELS[c]}`}
                      title={
                        cell.treasure
                          ? `${TREASURE_META[cell.treasure].name} (${TREASURE_META[cell.treasure].rewardLabel})${treasureLocked ? ' — Kolom al voltooid!' : ''}`
                          : cell.hasExplosion
                            ? 'Explosie: voltooi deze kolom om tot 3 vakjes in buurkolommen aan te kruisen!'
                            : cell.hasBonusJoker
                              ? 'Bonus Joker: direct nog 1 willekeurig vakje aankruisen!'
                              : cell.hasMystery
                                ? `Mysterie (?)${mysteryLocked ? ' — Kolom al voltooid!' : ' — verrassingsbeloning!'}`
                                : undefined
                      }
                      className={`aspect-square rounded-[5px] border flex items-center justify-center transition-all relative ${
                        CELL_BG[cell.color]
                      } ${isStart ? 'ring-1 ring-red-500/85' : ''} ${
                        isColHighlighted
                          ? 'ring-2 ring-orange-300 brightness-110 z-10'
                          : isSel
                            ? 'ring-2 ring-white scale-105 z-10 brightness-110'
                            : isHint
                              ? `ring-2 ring-cyan-300 z-10 ${reducedMotion ? '' : 'animate-pulse'}`
                              : checked
                                ? 'brightness-75 cursor-default'
                                : readOnly
                                  ? 'cursor-default'
                                  : 'hover:brightness-110 cursor-pointer'
                      } ${isBombed && !reducedMotion ? 'ring-2 ring-orange-300 animate-ping' : ''}`}
                    >
                      {checked ? (
                        <Check className="w-3.5 h-3.5 stroke-[3.5] text-black drop-shadow-sm" />
                      ) : isSel ? (
                        <span className="w-2.5 h-2.5 rounded-full bg-white shadow" />
                      ) : cell.treasure ? (
                        <TreasureChestIcon type={cell.treasure} locked={treasureLocked} size="sm" />
                      ) : cell.hasExplosion ? (
                        <ExplosionTileIcon size="sm" />
                      ) : cell.hasBonusJoker ? (
                        <span className="w-4.5 h-4.5 rounded bg-zinc-900 border border-amber-300 text-amber-300 font-black text-[9.5px] flex items-center justify-center shadow">
                          J+
                        </span>
                      ) : cell.hasMystery ? (
                        <MysteryTileIcon locked={mysteryLocked} size="sm" />
                      ) : cell.hasStar ? (
                        <Star className="w-3 h-3 fill-white/95 text-black/60" />
                      ) : isV2 && cell.hasGoldenDie ? (
                        <Dices className="w-3 h-3 text-amber-950 drop-shadow-xs" />
                      ) : isV3 && cell.hasDiamond ? (
                        <Diamond className="w-3 h-3 fill-sky-100 text-sky-950 drop-shadow-xs" />
                      ) : null}
                    </button>
                  );
                })}
                {isV2 && (
                  <span
                    className={`text-[10px] font-mono font-bold text-center rounded py-0.5 ${
                      rowFull ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    {ENCORE_ROW_LABELS[r]}
                  </span>
                )}
                {isTreasure && (
                  <div
                    className={`text-[9px] font-mono font-black text-center rounded py-0.5 border leading-tight ${
                      rowFull
                        ? 'bg-amber-400 border-white text-slate-950'
                        : 'bg-white/10 border-white/15 text-slate-200'
                    }`}
                    title={`Rij ${ENCORE_ROW_LABELS[r]}: ${ENCORE_ROW_SCORES_FIRST[r]} pt (1e) / ${ENCORE_ROW_SCORES_OTHER[r]} pt`}
                  >
                    {rowFull && rowPtsEarned !== null ? (
                      <span>+{rowPtsEarned}</span>
                    ) : (
                      <span>
                        <span className={rowFirstGone ? 'line-through opacity-50' : ''}>
                          {ENCORE_ROW_SCORES_FIRST[r]}
                        </span>
                        <span className="opacity-40">/</span>
                        <span>{ENCORE_ROW_SCORES_OTHER[r]}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* V3 Intersection Markers (I, II, III) positioned exactly on 2×2 corners */}
          {level.hasIntersections &&
            board.intersections.map((inter) => {
              const done = sheet.completedIntersections.includes(inter.id);
              const topPct = ((inter.row + 1) / 7) * 100;
              const leftPct = ((inter.col + 1) / 15) * 100;
              return (
                <div
                  key={inter.id}
                  style={{ top: `${topPct}%`, left: `${leftPct}%` }}
                  title={`Kruispunt ${inter.category} — omring met 4 kruisjes`}
                  className={`pointer-events-none -translate-x-1/2 -translate-y-1/2 absolute z-20 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[8.5px] font-black shadow-md transition-all ${
                    done
                      ? 'bg-emerald-400 border-white text-slate-950 scale-110'
                      : 'bg-slate-950/95 border-amber-300 text-amber-200'
                  } ${!reducedMotion && done && lastAnimation?.kind === 'intersection' ? 'animate-bounce' : ''}`}
                >
                  {inter.category}
                </div>
              );
            })}
        </div>

        {/* Column scores (1st/other) + optional Heart row for L3–4 */}
        <div className={`grid ${gridColsClass} gap-0.5 items-start text-center pt-1`}>
          {isV2 && (
            <div className={`pt-1 flex justify-center ${!reducedMotion && lastAnimation?.kind === 'heart' ? 'animate-pulse' : ''}`}>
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
                {isV3 ? (
                  <span
                    className={`w-full rounded text-[9px] font-mono font-black py-0.5 ${
                      myPts !== null
                        ? 'bg-emerald-400 text-slate-950'
                        : firstGone
                          ? 'bg-white/5 text-slate-500'
                          : 'bg-white/15 text-slate-100'
                    }`}
                  >
                    {myPts !== null ? '✓' : 'X'}
                  </span>
                ) : (
                  <>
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
                  </>
                )}
                {isV2 && sheet.colHeartBonus[c] !== null && (
                  <span className="text-[8.5px] font-mono text-rose-300 font-bold">
                    +{sheet.colHeartBonus[c]}
                  </span>
                )}
              </div>
            );
          })}
          {showRowScoreCol && <span />}
        </div>
      </div>

      {/* V3 Tracks: Pass Track + Diamond Track + Intersection Progress */}
      {isV3 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-white/15">
          {/* Pass Track */}
          <div className="bg-black/40 border border-white/10 rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-200">Passpoor</span>
              {passCombo && (
                <span className="inline-flex items-center gap-1 text-[10px]">
                  <span className={`px-1.5 py-0.5 rounded border font-bold ${COLOR_BADGE[passCombo.color]}`}>
                    {passCombo.color.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="px-1.5 py-0.5 rounded border border-white/30 bg-zinc-800 font-mono font-bold">
                    {passCombo.number}
                  </span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: level.passTrackLength }).map((_, i) => {
                const step = i + 1;
                const filled = sheet.passTrack >= step;
                const milestone = PASS_TRACK_MILESTONES[step];
                return (
                  <div
                    key={step}
                    title={milestone ? `Stap ${step}: ${milestone.label}` : `Stap ${step}`}
                    className={`h-6 rounded border text-[9px] font-mono font-black flex items-center justify-center ${
                      filled
                        ? 'bg-sky-400 border-white text-slate-950'
                        : milestone
                          ? 'bg-amber-950/60 border-amber-400/60 text-amber-200'
                          : 'bg-white/5 border-white/15 text-slate-500'
                    }`}
                  >
                    {milestone ? (milestone.type === 'removeX' ? 'X' : milestone.type === 'diamond' ? '◆' : '!') : step}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Diamond Track + Intersections */}
          <div className="bg-black/40 border border-white/10 rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-sky-200 flex items-center gap-1">
                <Diamond className="w-3.5 h-3.5" />
                Diamanten ({sheet.diamonds}/{level.diamondTrackLength})
              </span>
              {level.hasIntersections && (
                <div className="flex items-center gap-1">
                  {(['I', 'II', 'III'] as IntersectionCategory[]).map((cat) => (
                    <span
                      key={cat}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                        sheet.completedIntersectionCategories[cat]
                          ? 'bg-emerald-400 border-white text-slate-950'
                          : 'bg-white/5 border-amber-300/40 text-amber-200'
                      }`}
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-8 gap-1">
              {Array.from({ length: level.diamondTrackLength }).map((_, i) => {
                const step = i + 1;
                const filled = sheet.diamonds >= step;
                const milestone = DIAMOND_TRACK_MILESTONES[step];
                return (
                  <div
                    key={step}
                    title={milestone ? `Diamant ${step}: ${milestone.label}` : `Diamant ${step}`}
                    className={`h-6 rounded border text-[9px] font-mono font-black flex items-center justify-center ${
                      filled
                        ? 'bg-cyan-300 border-white text-slate-950'
                        : milestone
                          ? 'bg-cyan-950/60 border-cyan-400/50 text-cyan-200'
                          : 'bg-white/5 border-white/15 text-slate-500'
                    }`}
                  >
                    {milestone ? (milestone.type === 'removeX' ? 'X' : milestone.type === 'bonusCross' ? '+' : '!') : step}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Status bars: Prominent Joker Card Badge + Special Dice & Hearts (v2) + Color Bonuses */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/15 items-center">
        <div className="flex flex-wrap items-center gap-2">
          <JokerCardBadge
            remaining={isV3 ? jokerStats.available : sheet.jokersRemaining}
            total={isV3 ? level.totalJokers : sheet.jokersUnlocked}
            used={sheet.jokersUsed}
            locked={isV3 ? jokerStats.locked : 0}
            compact
          />

          {isV2 && (
            <>
              <div className="flex items-center gap-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10 text-[10.5px]">
                <BonusIcon kind="specialDie" size="xs" />
                <span className="font-mono font-bold text-amber-300">{spStats.available} klaar</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-slate-400">{spStats.used} gebr</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-slate-300">{spStats.earned}/{level.maxSpecialDice}</span>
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
            const firstPts = isTreasure ? 10 : 5;
            const otherPts = isTreasure ? 6 : 3;
            const firstGone = claimedColorsFirst[col] && val !== firstPts;
            return (
              <span
                key={col}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-bold ${
                  val !== null ? 'bg-amber-400/25 border-amber-300 text-amber-100' : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-sm ${COLOR_DOT[col]}`} />
                {isV3 ? (
                  <span>{val !== null ? '✓' : 'X'}</span>
                ) : (
                  <>
                    <span className={val === firstPts ? 'text-emerald-300' : firstGone ? 'line-through opacity-50' : ''}>
                      {firstPts}
                    </span>
                    <span className="opacity-40">/</span>
                    <span className={val === otherPts ? 'text-amber-300' : ''}>{otherPts}</span>
                  </>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* Live Total / Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-white/10">
        {isV3 ? (
          <>
            <div className="flex flex-wrap gap-2.5 font-mono text-slate-300">
              <span>Kol: {sheet.completedCols.filter((x) => x !== null).length}/15</span>
              <span>Kl: {ENCORE_COLORS.filter((c) => sheet.completedColors[c] !== null).length}/5</span>
              <span>◆: {sheet.diamonds}/{level.diamondTrackLength}</span>
              {level.hasIntersections && (
                <span>I–III: {sheet.completedIntersections.length}/{board.intersections.length}</span>
              )}
            </div>
            <div className="font-display text-base font-bold text-sky-300">
              X weg: <span className="font-mono">{scores.xTokensRemoved}/{scores.xTokensTotal}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 font-mono text-slate-300">
              <span>Kl:{scores.colors}</span>
              <span>{showRowScoreCol ? 'A–V' : 'A–O'}:{scores.cols + scores.rows}</span>
              {isV2 && <span className="text-rose-300">♥:{scores.hearts}</span>}
              {isTreasure && (scores.treasurePoints + scores.treasureSetBonus) > 0 && (
                <span className="text-amber-300">Schat:+{scores.treasurePoints + scores.treasureSetBonus}</span>
              )}
              {isTreasure && scores.chainBonusPoints > 0 && (
                <span className="text-orange-300">Chain:+{scores.chainBonusPoints}</span>
              )}
              {isTreasure && scores.comboBonusPoints > 0 && (
                <span className="text-rose-300">Combo:+{scores.comboBonusPoints}</span>
              )}
              {isTreasure && scores.mysteryBonusPoints > 0 && (
                <span className="text-fuchsia-300">?:+{scores.mysteryBonusPoints}</span>
              )}
              <span>J:{scores.jokers}</span>
              <span className="text-amber-300">★:{scores.starPenalty} ({scores.uncheckedStars})</span>
              {isV2 && <span>Sp:{scores.unusedSpecial}</span>}
            </div>
            <div className="font-display text-base font-bold text-amber-300">
              Totaal: <span className="font-mono">{scores.total}</span> pt
            </div>
          </>
        )}
      </div>
    </div>
  );
}
