import { useMemo, useState } from 'react';
import { Award, Check, Lock, Play, RotateCcw, Star, X } from 'lucide-react';
import { ACHIEVEMENTS } from '../data/achievements';
import { CHICKEN_SKINS, isSkinUnlocked } from '../data/chickens';
import { computeCalibration, createCalibrationSamples } from '../input/CalibrationManager';
import { getChickenSkinPreviews } from '../three/renderChickenPreviews';
import type {
  CalibrationData,
  ChickenSkinId,
  EngineSnapshot,
  GameSettings,
  GameStats,
  GestureSnapshot,
} from '../types';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-slate-900 border border-white/15 rounded-2xl text-white shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-xl font-black tracking-tight text-amber-300">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function PauseMenu({
  onResume,
  onRestart,
  onSettings,
  onMenu,
}: {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="w-full max-w-xs bg-slate-900 border border-white/15 rounded-2xl p-6 text-center text-white space-y-3 shadow-2xl">
        <h2 className="text-2xl font-black text-amber-300">Paused</h2>
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
        >
          Resume Flight
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
        >
          Restart Run
        </button>
        <button
          type="button"
          onClick={onSettings}
          className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={onMenu}
          className="w-full py-2.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 font-bold cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  );
}

export function GameOverModal({
  snap,
  onRetry,
  onMenu,
}: {
  snap: EngineSnapshot;
  onRetry: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-2xl p-6 text-center text-white space-y-4 shadow-2xl">
        <div className="text-xs font-bold uppercase tracking-widest text-rose-400">
          Game Over · Level {snap.levelId}
        </div>
        <h2 className="text-3xl font-black text-amber-300">{snap.gameOverCaption}</h2>
        <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/60 border border-white/10 rounded-xl p-3">
          <div>
            <div className="text-[11px] text-slate-400">Score</div>
            <div className="text-lg font-black tabular-nums">{snap.score.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Distance</div>
            <div className="text-lg font-black tabular-nums">{snap.distance}m</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Corn</div>
            <div className="text-lg font-black tabular-nums">{snap.cornCollected}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Try Again
        </button>
        <button
          type="button"
          onClick={onMenu}
          className="w-full py-2 text-sm text-slate-300 hover:text-white cursor-pointer"
        >
          Back to Menu
        </button>
      </div>
    </div>
  );
}

export function LevelCompleteModal({
  snap,
  isVictory,
  onNext,
  onReplay,
  onMenu,
}: {
  snap: EngineSnapshot;
  isVictory: boolean;
  onNext: () => void;
  onReplay: () => void;
  onMenu: () => void;
}) {
  const b = snap.levelBreakdown;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-amber-300/40 rounded-2xl p-6 text-center text-white space-y-4 shadow-2xl">
        <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
          {isVictory ? 'All 10 Levels Conquered!' : `Level ${snap.levelId} Complete!`}
        </div>
        <h2 className="text-3xl font-black text-amber-300">{isVictory ? 'Chicken Legend!' : snap.levelName}</h2>

        <div className="flex items-center justify-center gap-2">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={`w-8 h-8 ${n <= snap.levelStarsEarned ? 'text-amber-400 fill-amber-400' : 'text-slate-700'}`}
            />
          ))}
        </div>

        <div className="bg-slate-950/60 border border-white/10 rounded-xl p-4 text-sm space-y-1.5 tabular-nums text-left">
          <div className="flex justify-between"><span className="text-slate-300">Distance</span><span>+{b.distancePoints}</span></div>
          <div className="flex justify-between"><span className="text-slate-300">Golden Corn</span><span>+{b.cornPoints}</span></div>
          <div className="flex justify-between"><span className="text-slate-300">Egg Hits</span><span>+{b.enemyPoints}</span></div>
          <div className="flex justify-between"><span className="text-slate-300">Near Misses</span><span>+{b.nearMissPoints}</span></div>
          {b.bossPoints > 0 && <div className="flex justify-between text-amber-300 font-bold"><span>Boss Bonus</span><span>+{b.bossPoints}</span></div>}
          {b.noHitBonus > 0 && <div className="flex justify-between text-emerald-300 font-bold"><span>No-Hit Bonus</span><span>+{b.noHitBonus}</span></div>}
          <div className="flex justify-between border-t border-white/15 pt-2 text-base font-black text-amber-300">
            <span>Total</span><span>{b.total.toLocaleString()}</span>
          </div>
        </div>

        <div className="flex gap-2">
          {!isVictory ? (
            <button
              type="button"
              onClick={onNext}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              Next Level
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplay}
              className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
            >
              Play Again
            </button>
          )}
          <button
            type="button"
            onClick={onMenu}
            className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
          >
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onToggleCamera,
  onOpenCalibration,
  onClose,
}: {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onToggleCamera: () => void;
  onOpenCalibration: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell title="Settings" onClose={onClose}>
      <div className="space-y-5 text-sm">
        <div>
          <label className="flex justify-between font-semibold mb-1">
            <span>Sound Effects Volume</span>
            <span className="tabular-nums text-amber-300">{Math.round(settings.sfxVolume * 100)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => onChange({ sfxVolume: Number(e.target.value) })}
            className="w-full accent-amber-400"
          />
        </div>

        <div>
          <label className="flex justify-between font-semibold mb-1">
            <span>Music Volume</span>
            <span className="tabular-nums text-amber-300">{Math.round(settings.musicVolume * 100)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.musicVolume}
            onChange={(e) => onChange({ musicVolume: Number(e.target.value) })}
            className="w-full accent-amber-400"
          />
        </div>

        <div>
          <label className="flex justify-between font-semibold mb-1">
            <span>Flap Sensitivity</span>
            <span className="tabular-nums text-amber-300">{settings.flapSensitivity.toFixed(1)}×</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={settings.flapSensitivity}
            onChange={(e) => onChange({ flapSensitivity: Number(e.target.value) })}
            className="w-full accent-amber-400"
          />
        </div>

        <div>
          <label className="flex justify-between font-semibold mb-1">
            <span>Steering Sensitivity</span>
            <span className="tabular-nums text-amber-300">{settings.steeringSensitivity.toFixed(1)}×</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={settings.steeringSensitivity}
            onChange={(e) => onChange({ steeringSensitivity: Number(e.target.value) })}
            className="w-full accent-amber-400"
          />
        </div>

        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show Webcam Preview</span>
            <input
              type="checkbox"
              checked={settings.showWebcamPreview}
              onChange={(e) => onChange({ showWebcamPreview: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Developer Debug Overlay</span>
            <input
              type="checkbox"
              checked={settings.showDebugOverlay}
              onChange={(e) => onChange({ showDebugOverlay: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={onToggleCamera}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs cursor-pointer"
          >
            {settings.handTrackingEnabled ? 'Disable Webcam' : 'Enable Webcam'}
          </button>
          <button
            type="button"
            onClick={onOpenCalibration}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs cursor-pointer"
          >
            Calibrate Gestures
          </button>
        </div>

        <div className="rounded-xl border border-sky-400/30 bg-slate-950/70 p-3.5 space-y-2 text-xs text-slate-200">
          <h3 className="font-bold text-sky-300">Browser Webcam Setup Guide</h3>
          <ul className="space-y-1.5 list-disc pl-4 text-[11px] leading-relaxed text-slate-300">
            <li>
              <strong className="text-white">Allow camera access:</strong> Click the lock/settings icon in your browser address bar, set <strong>Camera</strong> to <strong>Allow</strong>, then refresh the page.
            </li>
            <li>
              <strong className="text-white">Chrome / Edge:</strong> Open <strong>Settings → Privacy &amp; security → Site settings → Camera</strong> and choose your built-in laptop webcam as the default.
            </li>
            <li>
              <strong className="text-white">Safari (Mac):</strong> Open <strong>Safari → Settings → Websites → Camera</strong> and set this site to <strong>Allow</strong>.
            </li>
            <li>
              <strong className="text-white">Switch off phone camera:</strong> On Windows, turn off your phone under <strong>Settings → Bluetooth &amp; devices → Mobile devices</strong>. On Mac, turn off <strong>Continuity Camera</strong> on your iPhone under <strong>Settings → General → AirPlay &amp; Continuity</strong>.
            </li>
          </ul>
        </div>
      </div>
    </ModalShell>
  );
}

export function CalibrationModal({
  gesture,
  calibration,
  onSave,
  onClose,
}: {
  gesture: GestureSnapshot;
  calibration: CalibrationData;
  onSave: (data: CalibrationData) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [neutralY, setNeutralY] = useState(calibration.neutralY);
  const [amplitude, setAmplitude] = useState(calibration.flapAmplitude);
  const [turboY, setTurboY] = useState(calibration.turboHeightY);

  const captureCurrent = () => {
    const samples = createCalibrationSamples();
    if (gesture.lastWristY !== null) {
      if (step === 0) setNeutralY(gesture.lastWristY);
      if (step === 1) setAmplitude(Math.max(0.05, Math.min(0.22, Math.abs(gesture.lastWristY - neutralY) + 0.04)));
      if (step === 2) setTurboY(Math.max(0.16, Math.min(0.5, gesture.lastWristY + 0.06)));
      samples.neutralYs.push(neutralY);
      samples.flapMinY = neutralY - amplitude;
      samples.flapMaxY = neutralY + amplitude;
      samples.turboYs.push(turboY);
    }
    if (step < 2) {
      setStep(step + 1);
    } else {
      const computed = computeCalibration(samples);
      onSave({ ...computed, neutralY, flapAmplitude: amplitude, turboHeightY: turboY, calibrated: true });
      onClose();
    }
  };

  const prompts = [
    'Step 1/3: Hold one hand comfortably in front of the camera at chest height.',
    'Step 2/3: Flap gently up and down to measure your comfortable flap range.',
    'Step 3/3: Raise both hands toward the upper frame to set your Turbo zone.',
  ];

  return (
    <ModalShell title="Gesture Calibration" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="text-slate-200">{prompts[step]}</p>
        <div className="bg-slate-950/60 border border-white/10 rounded-xl p-3 space-y-1 text-xs font-mono text-sky-200">
          <div>Camera: {gesture.status} · Hands detected: {gesture.handsDetected}</div>
          <div>Current wrist Y: {gesture.lastWristY !== null ? gesture.lastWristY.toFixed(2) : '—'}</div>
          <div>Neutral: {neutralY.toFixed(2)} · Flap Range: {amplitude.toFixed(2)} · Turbo Y: {turboY.toFixed(2)}</div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={captureCurrent}
            className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
          >
            {step < 2 ? 'Next Step' : 'Save Calibration'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({ neutralY: 0.55, flapAmplitude: 0.09, fistThreshold: 0.16, turboHeightY: 0.3, calibrated: true });
              onClose();
            }}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
          >
            Reset Default
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function AchievementsModal({
  stats,
  onClose,
}: {
  stats: GameStats;
  onClose: () => void;
}) {
  return (
    <ModalShell title={`Achievements (${stats.unlockedAchievements.length}/${ACHIEVEMENTS.length})`} onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const done = stats.unlockedAchievements.includes(a.id);
          return (
            <div
              key={a.id}
              className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                done ? 'bg-slate-800/90 border-amber-300/50' : 'bg-slate-950/50 border-white/10 opacity-70'
              }`}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: done ? a.badgeColor : '#334155' }}
              >
                {done ? <Award className="w-5 h-5 text-slate-950" /> : <Lock className="w-4 h-4 text-slate-400" />}
              </div>
              <div>
                <div className="font-bold text-sm text-white">{a.title}</div>
                <div className="text-[11px] text-slate-300 mt-0.5">{a.description}</div>
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}

function hexColor(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

function ChickenFallbackSvg({ bodyColor, wingColor, combColor, beakColor }: { bodyColor: number; wingColor: number; combColor: number; beakColor: number }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
      <ellipse cx="46" cy="58" rx="26" ry="22" fill={hexColor(bodyColor)} />
      <circle cx="62" cy="36" r="16" fill={hexColor(bodyColor)} />
      <path d="M55 21 C54 11 63 11 64 20 C67 12 75 15 71 23 Z" fill={hexColor(combColor)} />
      <polygon points="75,34 91,39 75,44" fill={hexColor(beakColor)} />
      <circle cx="68" cy="33" r="6" fill="#ffffff" />
      <circle cx="70" cy="33" r="2.8" fill="#0f172a" />
      <ellipse cx="38" cy="60" rx="14" ry="8" fill={hexColor(wingColor)} transform="rotate(-12 38 60)" />
      <path d="M40 78 L40 90 M36 90 L47 90 M54 78 L54 90 M50 90 L61 90" stroke={hexColor(beakColor)} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function WardrobeModal({
  selectedSkin,
  stats,
  onSelect,
  onClose,
}: {
  selectedSkin: ChickenSkinId;
  stats: GameStats;
  onSelect: (id: ChickenSkinId) => void;
  onClose: () => void;
}) {
  const previews = useMemo(() => getChickenSkinPreviews(), []);
  const activeSkin = CHICKEN_SKINS.find((s) => s.id === selectedSkin) ?? CHICKEN_SKINS[0];
  const activeImg = previews.get(activeSkin.id);

  return (
    <ModalShell title="Chicken Wardrobe" onClose={onClose}>
      {/* Featured Example Image of Selected Chicken */}
      <div className="mb-4 rounded-2xl border border-amber-300/35 bg-gradient-to-br from-sky-500/25 via-slate-800/90 to-slate-900 p-4 flex flex-col sm:flex-row items-center gap-4">
        <div className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 rounded-2xl bg-gradient-to-b from-sky-300/35 to-emerald-400/20 border border-white/20 flex items-center justify-center overflow-hidden p-1">
          {activeImg ? (
            <img
              src={activeImg}
              alt={`${activeSkin.name} example`}
              className="w-full h-full object-contain drop-shadow-md"
              referrerPolicy="no-referrer"
            />
          ) : (
            <ChickenFallbackSvg
              bodyColor={activeSkin.bodyColor}
              wingColor={activeSkin.wingColor}
              combColor={activeSkin.combColor}
              beakColor={activeSkin.beakColor}
            />
          )}
        </div>
        <div className="text-center sm:text-left min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Selected Chicken</div>
          <h3 className="text-xl font-black text-white mt-0.5">{activeSkin.name}</h3>
          <div className="text-xs font-bold text-emerald-300 mt-1">{activeSkin.abilityLabel}</div>
          <p className="text-xs text-slate-300 mt-1">{activeSkin.tagline}</p>
        </div>
      </div>

      {/* Skin Grid with Example Images */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CHICKEN_SKINS.map((skin) => {
          const unlocked = isSkinUnlocked(skin, stats);
          const active = selectedSkin === skin.id;
          const imgSrc = previews.get(skin.id);
          return (
            <button
              key={skin.id}
              type="button"
              disabled={!unlocked}
              onClick={() => onSelect(skin.id)}
              className={`text-left p-3 rounded-xl border transition-colors flex items-center gap-3 ${
                active
                  ? 'bg-amber-950/50 border-amber-300 cursor-pointer'
                  : unlocked
                    ? 'bg-slate-800/80 border-white/15 hover:border-amber-200 cursor-pointer'
                    : 'bg-slate-950/50 border-white/10 opacity-70 cursor-not-allowed'
              }`}
            >
              <div
                className={`w-16 h-16 shrink-0 rounded-xl border border-white/15 bg-gradient-to-b from-sky-300/25 to-slate-900/60 flex items-center justify-center overflow-hidden p-0.5 ${
                  unlocked ? '' : 'grayscale opacity-75'
                }`}
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={`${skin.name} preview`}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <ChickenFallbackSvg
                    bodyColor={skin.bodyColor}
                    wingColor={skin.wingColor}
                    combColor={skin.combColor}
                    beakColor={skin.beakColor}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-white truncate">{skin.name}</span>
                  {active ? (
                    <Check className="w-4 h-4 text-amber-300 shrink-0" />
                  ) : !unlocked ? (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ) : null}
                </div>
                <div className="text-[11px] text-amber-200 mt-0.5 leading-snug">{skin.abilityLabel}</div>
                <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">{skin.tagline}</div>
                {!unlocked && (
                  <div className="text-[10px] text-slate-400 mt-1">Unlock: {skin.unlockRequirement}</div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="How to Play" onClose={onClose}>
      <div className="space-y-4 text-sm text-slate-200">
        <div>
          <h3 className="font-bold text-amber-300 mb-1">Webcam Hand Gestures (Optional)</h3>
          <ul className="space-y-1 text-xs list-disc pl-4">
            <li><strong>Flap:</strong> Move your hand(s) up and down—faster flapping means stronger lift!</li>
            <li><strong>Steer:</strong> Slide your hands left or right across the camera frame.</li>
            <li><strong>Lay Egg:</strong> Close your hand into a fist to drop an egg weapon.</li>
            <li><strong>Turbo Boost:</strong> Raise both hands to the top of the frame for 0.8s.</li>
            <li><strong>Pause:</strong> Hold one open palm steady for 2 seconds.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-bold text-amber-300 mb-1">Keyboard & Tap Fallback</h3>
          <ul className="space-y-1 text-xs list-disc pl-4">
            <li><strong>SPACE / Up / W / Tap:</strong> Flap wings</li>
            <li><strong>A / D or Left / Right:</strong> Steer horizontally</li>
            <li><strong>S / E:</strong> Lay egg (smashes wooden obstacles & hits boss weak points!)</li>
            <li><strong>SHIFT:</strong> Turbo burst</li>
            <li><strong>ESC / P:</strong> Pause game</li>
          </ul>
        </div>
        <p className="text-xs text-slate-300">
          Near misses fill the <strong>Panic Meter</strong>. At 100%, unleash 5 seconds of <strong>Super Panic Mode</strong> with double points and invincibility! Defeat the <strong>Angry Rooster</strong> (Level 5) and <strong>Mega Rooster</strong> (Level 10) to become the Chicken Legend.
        </p>
      </div>
    </ModalShell>
  );
}
