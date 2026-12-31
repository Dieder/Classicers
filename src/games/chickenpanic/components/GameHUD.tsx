import { Heart, Pause, Shield, Target, Zap } from 'lucide-react';
import type { EggKind, EngineSnapshot, GestureSnapshot } from '../types';

interface GameHUDProps {
  snap: EngineSnapshot;
  gesture: GestureSnapshot;
  onPause: () => void;
  onLayEgg: () => void;
}

const EGG_LABEL: Record<EggKind, string> = {
  normal: 'Egg',
  double: 'Double Egg',
  golden: 'Golden Egg',
  bouncy: 'Bouncy Egg',
  explosive: 'Explosive Egg',
  drill: 'Drill Egg',
};

export function GameHUD({ snap, gesture, onPause, onLayEgg }: GameHUDProps) {
  const progressPct = Math.min(100, Math.round((snap.distance / Math.max(1, snap.targetDistance)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Score, Combo Timer & Level Progress */}
        <div className="space-y-2">
          <div className="bg-slate-950/80 border border-white/15 rounded-xl px-4 py-2.5 text-white min-w-[178px]">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">Score</span>
              {snap.comboMultiplier > 1 && (
                <span className="text-xs font-black text-pink-300 tabular-nums">{snap.comboMultiplier}×</span>
              )}
            </div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums leading-none mt-0.5">
              {snap.score.toLocaleString()}
            </div>
            {snap.combo > 0 && (
              <div className="mt-1.5">
                <div className="flex justify-between text-[10px] font-bold text-pink-200 tabular-nums">
                  <span>Combo {snap.combo}</span>
                  <span>{Math.round(snap.comboTimerRatio * 100)}%</span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden mt-0.5">
                  <div
                    className="h-full bg-gradient-to-r from-pink-400 to-amber-300 origin-left"
                    style={{ transform: `scaleX(${snap.comboTimerRatio})` }}
                  />
                </div>
              </div>
            )}
            <div className="text-[11px] text-slate-300 mt-1.5 tabular-nums">
              Level {snap.levelId} · {snap.levelName}
            </div>
            {!snap.boss && (
              <div className="mt-1 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-transform origin-left"
                  style={{ transform: `scaleX(${progressPct / 100})` }}
                />
              </div>
            )}
          </div>

          {/* Active Mini-Mission Card */}
          {snap.mission && !snap.mission.completed && (
            <div className="bg-slate-950/80 border border-emerald-400/45 rounded-xl px-3.5 py-2 text-white max-w-[215px]">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                <span className="inline-flex items-center gap-1">
                  <Target className="w-3 h-3" /> Mission
                </span>
                <span className="tabular-nums">{Math.ceil(snap.mission.timeRemaining)}s</span>
              </div>
              <div className="text-xs font-bold mt-0.5">{snap.mission.title}</div>
              <div className="flex items-center justify-between text-[10px] text-slate-300 mt-1 tabular-nums">
                <span>{Math.floor(snap.mission.progress)}/{snap.mission.target}</span>
                <span className="text-amber-300">{snap.mission.rewardLabel}</span>
              </div>
              <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden mt-1">
                <div
                  className="h-full bg-emerald-400 origin-left"
                  style={{ transform: `scaleX(${Math.min(1, snap.mission.progress / Math.max(1, snap.mission.target))})` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Center: Boss Health Bar */}
        {snap.boss && (
          <div className="hidden sm:block bg-rose-950/85 border border-rose-400/50 rounded-xl px-5 py-2.5 text-white w-full max-w-sm">
            <div className="flex items-center justify-between text-xs font-bold mb-1">
              <span className="uppercase tracking-wider text-amber-200">{snap.boss.name}</span>
              <span className="tabular-nums text-rose-200">
                Phase {snap.boss.phase} · {snap.boss.hp}/{snap.boss.maxHp}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-black/50 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-transform origin-left"
                style={{ transform: `scaleX(${snap.boss.hp / Math.max(1, snap.boss.maxHp)})` }}
              />
            </div>
          </div>
        )}

        {/* Right: Lives & Pause */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="bg-slate-950/80 border border-white/15 rounded-xl px-3.5 py-2 flex items-center gap-1.5">
            {Array.from({ length: snap.maxLives }).map((_, i) => (
              <Heart
                key={i}
                className={`w-5 h-5 ${i < snap.lives ? 'text-rose-500 fill-rose-500' : 'text-slate-600'}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause"
            className="w-10 h-10 rounded-xl bg-slate-950/85 border border-white/15 text-white flex items-center justify-center hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center Callouts, Combo Milestones & Super Panic Banner */}
      <div className="flex flex-col items-center gap-2 my-auto pointer-events-none">
        {snap.panicModeActive && (
          <div className="bg-rose-600/95 border-2 border-amber-300 text-white px-5 py-1.5 rounded-xl font-black tracking-wider text-sm sm:text-base shadow-lg">
            SUPER PANIC MODE · 2× POINTS · {snap.panicModeRemaining.toFixed(1)}s
          </div>
        )}
        {snap.comboMilestoneText && !snap.panicModeActive && (
          <div className="bg-pink-600/95 border-2 border-amber-200 text-white px-5 py-1.5 rounded-xl font-black tracking-wide text-lg sm:text-xl shadow-xl">
            {snap.comboMilestoneText}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {snap.callouts.map((c) => (
            <div
              key={c.id}
              className="bg-slate-950/85 border border-white/20 px-3.5 py-1.5 rounded-xl text-center shadow-lg"
            >
              <span className="text-sm font-black tracking-wide" style={{ color: c.color }}>
                {c.text}
              </span>
              {c.subtext && <span className="ml-2 text-xs font-bold text-white">{c.subtext}</span>}
            </div>
          ))}
        </div>
        {snap.toastQueue.map((toast) => (
          <div
            key={toast.id}
            className={`px-4 py-2 rounded-xl border text-center shadow-lg ${
              toast.tone === 'achievement'
                ? 'bg-amber-950/90 border-amber-400 text-amber-100'
                : toast.tone === 'panic'
                  ? 'bg-rose-950/90 border-rose-400 text-rose-100'
                  : toast.tone === 'boss'
                    ? 'bg-red-950/90 border-red-400 text-red-100'
                    : 'bg-slate-950/85 border-sky-400/50 text-white'
            }`}
          >
            <p className="text-xs font-extrabold tracking-wide">{toast.title}</p>
            <p className="text-[11px] opacity-90">{toast.subtitle}</p>
          </div>
        ))}
      </div>

      {/* Bottom Row: Panic & Turbo Meters + Egg Upgrade & Hand Gesture Status */}
      <div className="flex items-end justify-between gap-3">
        <div className="bg-slate-950/80 border border-white/15 rounded-xl px-4 py-2.5 text-white space-y-2 min-w-[215px]">
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-rose-300">
                Panic Meter{snap.isLowSkimming ? ' · Low Skim!' : ''}
              </span>
              <span className="tabular-nums text-white">{snap.panicMeter}%</span>
            </div>
            <div className="mt-1 h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-transform origin-left"
                style={{ transform: `scaleX(${snap.panicMeter / 100})` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-sky-300 inline-flex items-center gap-1">
                <Zap className="w-3 h-3" /> Turbo
              </span>
              <span className="tabular-nums text-white">{snap.turboEnergy}%</span>
            </div>
            <div className="mt-1 h-2 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-transform origin-left"
                style={{ transform: `scaleX(${snap.turboEnergy / 100})` }}
              />
            </div>
          </div>

          {snap.goldenFeatherRemaining > 0 && (
            <div className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> Shield {snap.goldenFeatherRemaining.toFixed(1)}s
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          {gesture.enabled && (
            <div className="bg-slate-950/85 border border-emerald-400/40 text-emerald-200 px-3 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-2">
              <span className="capitalize">
                {gesture.activeGesture === 'none' ? 'Hand Ready' : gesture.activeGesture}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-amber-200">Fist = Egg · Both Up = Turbo</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLayEgg}
              disabled={snap.eggAmmo <= 0}
              className={`font-black text-xs px-4 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                snap.activeEggUpgrade !== 'normal'
                  ? 'bg-orange-500 hover:bg-orange-400 border-amber-200 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950'
              } disabled:bg-slate-700 disabled:border-slate-600 disabled:text-slate-400`}
            >
              {EGG_LABEL[snap.activeEggUpgrade]} (S / E) · {snap.eggAmmo}
              {snap.eggUpgradeRemaining > 0 ? ` · ${Math.ceil(snap.eggUpgradeRemaining)}s` : ''}
            </button>
          </div>
          <p className="text-[11px] text-white/80 bg-slate-950/60 px-2.5 py-1 rounded-lg">
            SPACE Flap · A/D Steer · S/E Egg · SHIFT Turbo · ESC Pause
          </p>
        </div>
      </div>
    </div>
  );
}
