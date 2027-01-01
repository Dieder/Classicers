import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { generateAdaptiveExercise } from '../learning/adaptiveEngine';
import type { Language, TypeQuestSave } from '../types';

interface PrecisionGateProps {
  save: TypeQuestSave;
  lang: Language;
  gateId: string;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onComplete: (passed: boolean, accuracy: number) => void;
  onBack: () => void;
}

export function PrecisionGateGame({
  save,
  lang,
  onKeyAttempt,
  onComplete,
  onBack,
}: PrecisionGateProps) {
  const [text, setText] = useState(() => generateAdaptiveExercise(save.keyStats, lang).text.slice(0, 32).trim());
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [status, setStatus] = useState<'playing' | 'passed' | 'reset'>('playing');
  const [streak, setStreak] = useState(0);
  const lastKeyRef = useRef(Date.now());

  const restart = () => {
    setText(generateAdaptiveExercise(save.keyStats, lang).text.slice(0, 32).trim());
    setCursor(0);
    setStreak(0);
    setWrongFlash(false);
    setStatus('playing');
    lastKeyRef.current = Date.now();
  };

  useEffect(() => {
    if (status !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = text[cursor];
      if (!expected) return;
      const now = Date.now();
      onKeyAttempt(expected, e.key, Math.min(2500, Math.max(40, now - lastKeyRef.current)));
      lastKeyRef.current = now;

      if (e.key === expected) {
        tqAudio.keyHit(streak + 1);
        setWrongFlash(false);
        setStreak(streak + 1);
        if (cursor + 1 >= text.length) {
          tqAudio.passFanfare();
          setStatus('passed');
          onComplete(true, 100);
        } else {
          setCursor(cursor + 1);
        }
      } else {
        // Untimed flawless streak gate: one typo gently restarts the streak with zero stress
        tqAudio.keyMiss();
        setWrongFlash(true);
        setStatus('reset');
        window.setTimeout(() => {
          setWrongFlash(false);
          setCursor(0);
          setStreak(0);
          setStatus('playing');
        }, 550);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, text, cursor, streak, onKeyAttempt, onComplete]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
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
            <div className="text-[11px] text-amber-400">
              {lang === 'nl' ? 'Precisiepoort · Zonder tijdslimiet' : 'Precision Gate · Untimed'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Open de geheime route' : 'Unlock the secret route'}
            </h2>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-300">
          <KeyRound className="w-3.5 h-3.5" />
          {cursor}/{text.length}
        </span>
      </div>

      <div className="rounded-xl border border-amber-500/35 bg-[#151510] p-6 sm:p-8 text-center space-y-5 min-h-[210px] flex flex-col justify-center">
        {status !== 'passed' ? (
          <>
            <p className="text-xs text-slate-400">
              {status === 'reset'
                ? lang === 'nl'
                  ? 'Eén foutje — rustig ademhalen en direct opnieuw vanaf het begin!'
                  : 'One slip — take a calm breath and restart the clean streak!'
                : lang === 'nl'
                  ? 'Geen timer: typ de hele reeks foutloos om de geheime kamer te ontgrendelen.'
                  : 'No timer: type the entire sequence flawlessly to unlock the secret chamber.'}
            </p>
            <p className="font-mono text-2xl sm:text-3xl leading-[1.8] tracking-wide select-none break-words">
              {text.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className={
                    idx === cursor
                      ? wrongFlash
                        ? 'bg-red-500 text-white rounded px-0.5'
                        : 'bg-amber-400 text-slate-950 font-semibold rounded px-0.5'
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
          </>
        ) : (
          <div className="space-y-4">
            <div className="text-xs font-semibold text-emerald-400">
              {lang === 'nl' ? '100% Foutloos · Geheime kamer geopend!' : '100% Flawless · Secret chamber unlocked!'}
            </div>
            <h3 className="text-2xl font-semibold text-white">+180 XP</h3>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={restart}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1A2532] text-white text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Nog een reeks' : 'Run again'}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="px-5 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                {lang === 'nl' ? 'Naar overzicht' : 'Return'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
