import { ArrowLeft, Award, Camera, HelpCircle, Play, Settings, Shirt, Sliders } from 'lucide-react';
import { DIFFICULTY_LIST } from '../data/difficulty';
import type { DifficultyId, EngineSnapshot, GestureSnapshot } from '../types';

interface MainMenuProps {
  snap: EngineSnapshot;
  gesture: GestureSnapshot;
  onPlay: () => void;
  onOpenHowTo: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
  onOpenWardrobe: () => void;
  onOpenCalibration: () => void;
  onToggleCamera: () => void;
  onSelectDifficulty: (d: DifficultyId) => void;
  onBack: () => void;
}

export function MainMenu({
  snap,
  gesture,
  onPlay,
  onOpenHowTo,
  onOpenSettings,
  onOpenAchievements,
  onOpenWardrobe,
  onOpenCalibration,
  onToggleCamera,
  onSelectDifficulty,
  onBack,
}: MainMenuProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 pointer-events-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-sm font-semibold hover:bg-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Classicers
        </button>

        <div className="bg-slate-950/75 border border-white/15 rounded-xl px-4 py-2 text-right text-white">
          <div className="text-[11px] uppercase tracking-wider text-amber-300 font-bold">High Score</div>
          <div className="text-lg font-black tabular-nums leading-tight">{snap.highScore.toLocaleString()}</div>
        </div>
      </div>

      {/* Center-Left Title & Primary CTA leaving the animated 3D chicken visible on the right */}
      <div className="max-w-lg pointer-events-auto my-auto space-y-5">
        <div>
          <h1 className="text-5xl sm:text-6xl font-black tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)] leading-[0.98]">
            Chicken <span className="text-amber-300">Panic!</span>
          </h1>
          <p className="mt-2.5 text-sm sm:text-base font-medium text-white bg-slate-950/55 border border-white/10 rounded-xl px-3.5 py-2 inline-block">
            Flap your hands in front of your webcam—or use keyboard controls—to keep one terrified chicken airborne.
          </p>
        </div>

        {/* Difficulty segmented control */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/75 border border-white/15">
          {DIFFICULTY_LIST.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onSelectDifficulty(d.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                snap.difficulty === d.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Primary Play & Webcam Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base shadow-lg border-2 border-amber-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            Play Now
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            className={`inline-flex items-center gap-2 px-4 py-3.5 rounded-xl font-bold text-sm border transition-colors cursor-pointer whitespace-nowrap ${
              gesture.enabled
                ? 'bg-emerald-600 border-emerald-300 text-white hover:bg-emerald-500'
                : 'bg-slate-950/80 border-white/20 text-white hover:bg-slate-800'
            }`}
          >
            <Camera className="w-4 h-4" />
            {gesture.enabled ? 'Camera On' : 'Enable Webcam'}
          </button>
        </div>

        {gesture.message && (
          <p className="text-xs text-slate-100 bg-slate-950/65 px-3 py-1.5 rounded-lg inline-block">
            {gesture.message}
          </p>
        )}
      </div>

      {/* Bottom Dock of Secondary Screens */}
      <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenWardrobe}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Shirt className="w-4 h-4 text-pink-300" />
          Wardrobe
        </button>
        <button
          type="button"
          onClick={onOpenAchievements}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Award className="w-4 h-4 text-emerald-300" />
          Achievements
        </button>
        <button
          type="button"
          onClick={onOpenCalibration}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Sliders className="w-4 h-4 text-sky-300" />
          Calibrate
        </button>
        <button
          type="button"
          onClick={onOpenHowTo}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-amber-200" />
          How to Play
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950/75 border border-white/15 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4 text-slate-300" />
          Settings
        </button>
      </div>
    </div>
  );
}
