import { Eye, EyeOff, Palette } from 'lucide-react';
import {
  FINGER_LEGEND_ORDER,
  FINGER_META,
  KEYBOARD_ROWS,
  resolveTargetKey,
} from '../data/keyboard';
import type { FingerId, KeyboardVisibility, Language } from '../types';

interface VirtualKeyboardProps {
  targetChar: string | undefined;
  wrongKey: string | null;
  visibility: KeyboardVisibility;
  onChangeVisibility: (next: KeyboardVisibility) => void;
  lang: Language;
  showLegend?: boolean;
}

function HandVisualizer({
  activeFinger,
  shiftFinger,
  lang,
}: {
  activeFinger: FingerId | null;
  shiftFinger: FingerId | null;
  lang: Language;
}) {
  const isActive = (f: FingerId) => f === activeFinger || f === shiftFinger;
  const fillFor = (f: FingerId) => {
    if (isActive(f)) return FINGER_META[f].colorHex;
    return '#1E293B';
  };
  const strokeFor = (f: FingerId) => {
    if (isActive(f)) return '#FFFFFF';
    return '#334155';
  };

  return (
    <div className="flex items-center justify-center gap-8 sm:gap-12 select-none" aria-hidden="true">
      {/* Left hand */}
      <svg viewBox="0 0 110 72" className="w-24 sm:w-28 h-14 sm:h-16">
        <text x="55" y="69" textAnchor="middle" fontSize="8" fill="#64748B" fontWeight="600">
          {lang === 'nl' ? 'LINKS' : 'LEFT'}
        </text>
        {/* Pinky */}
        <rect x="8" y="24" width="14" height="32" rx="7" fill={fillFor('leftPinky')} stroke={strokeFor('leftPinky')} strokeWidth={isActive('leftPinky') ? 2 : 1} />
        {/* Ring */}
        <rect x="26" y="12" width="14" height="44" rx="7" fill={fillFor('leftRing')} stroke={strokeFor('leftRing')} strokeWidth={isActive('leftRing') ? 2 : 1} />
        {/* Middle */}
        <rect x="44" y="6" width="14" height="50" rx="7" fill={fillFor('leftMiddle')} stroke={strokeFor('leftMiddle')} strokeWidth={isActive('leftMiddle') ? 2 : 1} />
        {/* Index */}
        <rect x="62" y="14" width="14" height="42" rx="7" fill={fillFor('leftIndex')} stroke={strokeFor('leftIndex')} strokeWidth={isActive('leftIndex') ? 2 : 1} />
        {/* Thumb */}
        <rect x="80" y="34" width="22" height="14" rx="7" transform="rotate(-18 91 41)" fill={fillFor('thumb')} stroke={strokeFor('thumb')} strokeWidth={isActive('thumb') ? 2 : 1} />
      </svg>

      {/* Right hand */}
      <svg viewBox="0 0 110 72" className="w-24 sm:w-28 h-14 sm:h-16">
        <text x="55" y="69" textAnchor="middle" fontSize="8" fill="#64748B" fontWeight="600">
          {lang === 'nl' ? 'RECHTS' : 'RIGHT'}
        </text>
        {/* Thumb */}
        <rect x="8" y="34" width="22" height="14" rx="7" transform="rotate(18 19 41)" fill={fillFor('thumb')} stroke={strokeFor('thumb')} strokeWidth={isActive('thumb') ? 2 : 1} />
        {/* Index */}
        <rect x="34" y="14" width="14" height="42" rx="7" fill={fillFor('rightIndex')} stroke={strokeFor('rightIndex')} strokeWidth={isActive('rightIndex') ? 2 : 1} />
        {/* Middle */}
        <rect x="52" y="6" width="14" height="50" rx="7" fill={fillFor('rightMiddle')} stroke={strokeFor('rightMiddle')} strokeWidth={isActive('rightMiddle') ? 2 : 1} />
        {/* Ring */}
        <rect x="70" y="12" width="14" height="44" rx="7" fill={fillFor('rightRing')} stroke={strokeFor('rightRing')} strokeWidth={isActive('rightRing') ? 2 : 1} />
        {/* Pinky */}
        <rect x="88" y="24" width="14" height="32" rx="7" fill={fillFor('rightPinky')} stroke={strokeFor('rightPinky')} strokeWidth={isActive('rightPinky') ? 2 : 1} />
      </svg>
    </div>
  );
}

export function VirtualKeyboard({
  targetChar,
  wrongKey,
  visibility,
  onChangeVisibility,
  lang,
  showLegend = true,
}: VirtualKeyboardProps) {
  const targetInfo = resolveTargetKey(targetChar);
  const activeFinger = targetInfo ? targetInfo.keyDef.finger : null;
  const shiftFinger: FingerId | null =
    targetInfo?.shiftSide === 'ShiftLeft'
      ? 'leftPinky'
      : targetInfo?.shiftSide === 'ShiftRight'
        ? 'rightPinky'
        : null;

  const normalizedWrong = wrongKey ? (wrongKey === ' ' ? ' ' : wrongKey.toLowerCase()) : null;

  return (
    <div className="bg-[#111923] border border-[#233040] rounded-xl p-3 sm:p-4 space-y-3">
      {/* Toolbar: active finger cue + visibility toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-2">
          {targetInfo ? (
            <>
              <span
                className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: FINGER_META[targetInfo.keyDef.finger].colorHex }}
              />
              <span className="font-semibold text-white">
                {FINGER_META[targetInfo.keyDef.finger].label[lang]}
              </span>
              <span className="text-slate-500">·</span>
              <span className="font-mono text-slate-200">
                {targetInfo.needsShift
                  ? `${lang === 'nl' ? 'Shift' : 'Shift'} + ${targetChar}`
                  : targetChar === ' '
                    ? lang === 'nl'
                      ? 'Spatiebalk'
                      : 'Spacebar'
                    : targetChar?.toUpperCase()}
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              {lang === 'nl' ? 'Klaar om te starten' : 'Ready to type'}
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 bg-[#0B1117] border border-[#233040] rounded-lg">
          <button
            type="button"
            onClick={() => onChangeVisibility('full')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              visibility === 'full'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            {lang === 'nl' ? 'Kleuren' : 'Colors'}
          </button>
          <button
            type="button"
            onClick={() => onChangeVisibility('no-color')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              visibility === 'no-color'
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {lang === 'nl' ? 'Neutraal' : 'Neutral'}
          </button>
          <button
            type="button"
            onClick={() => onChangeVisibility('hidden')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              visibility === 'hidden'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            {lang === 'nl' ? 'Blind' : 'Hidden'}
          </button>
        </div>
      </div>

      {visibility !== 'hidden' ? (
        <>
          <HandVisualizer
            activeFinger={visibility === 'full' ? activeFinger : null}
            shiftFinger={visibility === 'full' ? shiftFinger : null}
            lang={lang}
          />

          <div className="space-y-1.5 max-w-3xl mx-auto">
            {KEYBOARD_ROWS.map((row, rowIdx) => (
              <div key={rowIdx} className="flex gap-1 sm:gap-1.5 justify-center">
                {row.map((key) => {
                  const isTarget =
                    targetInfo?.keyDef.id === key.id ||
                    (targetInfo?.needsShift && targetInfo.shiftSide === key.id);
                  const isWrong = normalizedWrong === key.id;
                  const meta = FINGER_META[key.finger];
                  const showColor = visibility === 'full';

                  let style: React.CSSProperties | undefined;
                  let stateClasses = 'bg-[#17212E] border-[#283647] text-slate-300';

                  if (isWrong) {
                    stateClasses = 'bg-red-600/80 border-red-300 text-white scale-95';
                  } else if (isTarget) {
                    stateClasses = 'text-slate-950 font-bold scale-[1.04] ring-2 ring-white/80 z-10';
                    style = {
                      backgroundColor: showColor ? meta.colorHex : '#10B981',
                      borderColor: '#FFFFFF',
                    };
                  } else if (showColor) {
                    stateClasses = 'text-slate-100';
                    style = {
                      backgroundColor: `${meta.colorHex}1F`,
                      borderColor: `${meta.colorHex}55`,
                    };
                  }

                  return (
                    <div
                      key={key.id}
                      style={{ flexGrow: key.width ?? 1, flexBasis: 0, ...style }}
                      className={`relative h-9 sm:h-10 rounded-md border flex flex-col items-center justify-center font-mono text-[11px] sm:text-xs select-none transition-transform duration-100 ${stateClasses}`}
                    >
                      {key.shiftLabel && (
                        <span className="text-[9px] leading-none opacity-65">
                          {key.shiftLabel}
                        </span>
                      )}
                      <span className="leading-none">{key.label}</span>
                      {key.homeRowBump && (
                        <span className="w-3 h-[2px] rounded-full bg-current opacity-70 mt-1" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {showLegend && visibility === 'full' && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 border-t border-[#1E2A38] text-[11px] text-slate-400">
              {FINGER_LEGEND_ORDER.map((fid) => (
                <span key={fid} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: FINGER_META[fid].colorHex }}
                  />
                  {FINGER_META[fid].label[lang]}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="py-5 text-center text-xs text-slate-400">
          {lang === 'nl'
            ? 'Blindtyp-modus actief: vertrouw op de ribbeltjes op F en J.'
            : 'Touch-typing mode active: trust the bumps on F and J.'}
        </div>
      )}
    </div>
  );
}
