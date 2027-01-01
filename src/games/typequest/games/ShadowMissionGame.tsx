import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, RotateCcw, ShieldAlert } from 'lucide-react';
import { tqAudio } from '../audio';
import { VirtualKeyboard } from '../components/VirtualKeyboard';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface ShadowMissionProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload & { ghostTypist: boolean }) => void;
  onBack: () => void;
}

const SEGMENTS: Record<Language, string[]> = {
  nl: [
    'de eerste laser staat op uit',
    'sluip langs de stille gang naar links',
    'de kluisdeur wacht in de schaduw',
    'laatste code zonder enig licht!',
  ],
  en: [
    'the first laser grid goes dark',
    'slip down the quiet hall ahead',
    'the vault door waits in shadow',
    'final override with zero light!',
  ],
};

export function ShadowMissionGame({ lang, onKeyAttempt, onFinish, onBack }: ShadowMissionProps) {
  const segments = SEGMENTS[lang];
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [segIdx, setSegIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [alarm, setAlarm] = useState(0); // 0..100
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintActive, setHintActive] = useState(false);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [summary, setSummary] = useState<(WorldFinishPayload & { ghostTypist: boolean }) | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);
  const hintTimerRef = useRef<number | null>(null);

  const text = segments[segIdx] ?? segments[0];

  // Progressively fade out virtual keyboard: 1 -> 0.45 -> 0.14 -> 0
  const kbOpacity = hintActive
    ? 1
    : segIdx === 0
      ? 1
      : segIdx === 1
        ? 0.45
        : segIdx === 2
          ? 0.15
          : 0;

  const start = () => {
    setSegIdx(0);
    setCursor(0);
    setAlarm(0);
    setHintsUsed(0);
    setHintActive(false);
    setWrongKey(null);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('playing');
  };

  const triggerHint = () => {
    setHintsUsed((h) => h + 1);
    setHintActive(true);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHintActive(false), 3000);
  };

  useEffect(() => {
    return () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;

    const finish = (completed: boolean, hits: number, errors: number, maxCombo: number) => {
      const elapsedSec = Math.max(1, (performance.now() - startRef.current) / 1000);
      const total = hits + errors;
      const acc = Math.round((hits / Math.max(1, total)) * 1000) / 10;
      const ghostTypist = completed && hintsUsed === 0;
      const payload = {
        score: Math.round(acc * 15 + (ghostTypist ? 400 : 0)),
        accuracy: acc,
        wpm: Math.round((hits / 5) / (elapsedSec / 60)),
        maxCombo,
        completed,
        ghostTypist,
      };
      if (completed) tqAudio.passFanfare();
      else tqAudio.failTone();
      setSummary(payload);
      setPhase('done');
      onFinish(payload);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = text[cursor];
      if (!expected) return;
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key === expected) {
        tqAudio.keyHit(stats.combo + 1);
        setWrongKey(null);
        setAlarm((a) => Math.max(0, a - 4));
        const nextHits = stats.hits + 1;
        const nextCombo = stats.combo + 1;
        const nextMaxCombo = Math.max(stats.maxCombo, nextCombo);
        setStats({ hits: nextHits, errors: stats.errors, combo: nextCombo, maxCombo: nextMaxCombo });

        if (cursor + 1 >= text.length) {
          if (segIdx + 1 >= segments.length) {
            finish(true, nextHits, stats.errors, nextMaxCombo);
          } else {
            tqAudio.laser();
            setSegIdx(segIdx + 1);
            setCursor(0);
          }
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongKey(e.key);
        window.setTimeout(() => setWrongKey(null), 220);
        const nextErrors = stats.errors + 1;
        setStats((prev) => ({ ...prev, errors: nextErrors, combo: 0 }));
        const nextAlarm = Math.min(100, alarm + 18);
        setAlarm(nextAlarm);
        if (nextAlarm >= 100) {
          finish(false, stats.hits, nextErrors, stats.maxCombo);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, text, cursor, segIdx, segments.length, alarm, hintsUsed, stats, onKeyAttempt, onFinish]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131B24] border border-[#233040] text-slate-200 hover:bg-[#1B2734] text-xs font-medium cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {lang === 'nl' ? 'Terug' : 'Back'}
          </button>
          <div>
            <div className="text-[11px] text-violet-400">
              {lang === 'nl' ? 'Optioneel · Schaduwmissie' : 'Optional · Shadow Mission'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? `Beveiligingslaag ${segIdx + 1}/4` : `Security Layer ${segIdx + 1}/4`}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-rose-400">
            <ShieldAlert className="w-4 h-4" />
            {lang === 'nl' ? 'Alarm' : 'Alarm'} {alarm}%
          </span>
          {phase === 'playing' && (
            <button
              type="button"
              onClick={triggerHint}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1D1829] border border-violet-500/40 text-violet-200 hover:bg-violet-500/20 text-xs font-sans font-medium cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {lang === 'nl' ? 'Hint (3s)' : 'Hint (3s)'}
            </button>
          )}
        </div>
      </div>

      {/* Alarm bar + laser layers */}
      <div className="rounded-xl border border-violet-500/30 bg-[#100E18] p-4 space-y-3">
        <div className="grid grid-cols-4 gap-2">
          {segments.map((_, idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-colors ${
                idx < segIdx
                  ? 'bg-emerald-500'
                  : idx === segIdx
                    ? 'bg-violet-400'
                    : 'bg-rose-500/35'
              }`}
            />
          ))}
        </div>
        <div className="h-2 rounded-full bg-[#09080E] overflow-hidden">
          <div
            className="h-full bg-rose-500 transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${alarm / 100})` }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#233040] bg-[#13131E] p-6 sm:p-7 min-h-[160px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-lg mx-auto">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Schaduwmissie' : 'Shadow Mission'}
            </h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Het toetsenbord vervaagt stap voor stap naar blindtyp-stand. Fouten verhogen het alarm; precies typen verlaagt het weer. Haal alle 4 lagen zonder hints voor de badge Ghost Typist!'
                : 'The keyboard fades layer by layer into full blind mode. Typos raise the alarm; accurate typing lowers it. Clear all 4 layers hint-free to unlock the Ghost Typist badge!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start infiltratie' : 'Start infiltration'}
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <p className="font-mono text-2xl leading-[1.9] tracking-wide select-none text-center break-words">
            {text.split('').map((ch, idx) => (
              <span
                key={idx}
                className={
                  idx === cursor
                    ? wrongKey
                      ? 'bg-red-500 text-white rounded px-0.5'
                      : 'bg-violet-400 text-slate-950 font-semibold rounded px-0.5'
                    : idx < cursor
                      ? ch === ' '
                        ? 'text-slate-700'
                        : 'text-emerald-400'
                      : ch === ' '
                        ? 'text-slate-700'
                        : 'text-slate-300'
                }
              >
                {ch === ' ' ? (idx === cursor ? '\u00A0' : '·') : ch}
              </span>
            ))}
          </p>
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className={`text-xs font-semibold ${summary.completed ? 'text-emerald-400' : 'text-rose-400'}`}>
              {summary.ghostTypist
                ? lang === 'nl' ? 'Ghost Typist badge verdiend!' : 'Ghost Typist badge earned!'
                : summary.completed
                  ? lang === 'nl' ? 'Missie voltooid' : 'Mission complete'
                  : lang === 'nl' ? 'Alarm afgegaan — probeer opnieuw' : 'Alarm triggered — try again'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM · {hintsUsed} {lang === 'nl' ? 'hints' : 'hints'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Opnieuw' : 'Play again'}
              </button>
              <button type="button" onClick={onBack} className="px-4 py-2.5 rounded-lg bg-[#1A2532] text-white text-sm cursor-pointer">
                {lang === 'nl' ? 'Terug' : 'Back'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Progressively fading keyboard */}
      {phase === 'playing' && (
        <div
          className="transition-opacity duration-500"
          style={{ opacity: kbOpacity }}
        >
          <VirtualKeyboard
            targetChar={text[cursor]}
            wrongKey={wrongKey}
            visibility={kbOpacity === 0 ? 'hidden' : 'full'}
            onChangeVisibility={() => {}}
            lang={lang}
            showLegend={segIdx === 0 || hintActive}
          />
        </div>
      )}
    </div>
  );
}
