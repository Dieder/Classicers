import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, Star, Trophy, Zap } from 'lucide-react';
import { tqAudio } from '../audio';
import { FINGER_META, resolveTargetKey } from '../data/keyboard';
import type {
  DrillResult,
  KeyboardVisibility,
  Language,
  LessonConfig,
  RouteMode,
} from '../types';
import { VirtualKeyboard } from './VirtualKeyboard';

interface TypingSessionProps {
  mode: 'lesson' | 'adaptive' | 'dailyBoss';
  lesson?: LessonConfig;
  adaptiveData?: { text: string; targetKeys: string[] };
  routeMode?: RouteMode;
  lang: Language;
  keyboardVisibility: KeyboardVisibility;
  onChangeKeyboardVisibility: (v: KeyboardVisibility) => void;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onComplete: (result: DrillResult) => void;
  onBack: () => void;
  onNextLesson?: () => void;
  hasNextLesson?: boolean;
}

export function TypingSession({
  mode,
  lesson,
  adaptiveData,
  routeMode = 'precision',
  lang,
  keyboardVisibility,
  onChangeKeyboardVisibility,
  onKeyAttempt,
  onComplete,
  onBack,
  onNextLesson,
  hasNextLesson,
}: TypingSessionProps) {
  const exerciseList = useMemo(() => {
    if ((mode === 'adaptive' || mode === 'dailyBoss') && adaptiveData) {
      return [adaptiveData.text];
    }
    return lesson ? lesson.exercises[lang] : ['fff jjj'];
  }, [mode, adaptiveData, lesson, lang]);

  const fullText = useMemo(() => exerciseList.join(' '), [exerciseList]);
  const [cursor, setCursor] = useState(0);
  const [typedStatuses, setTypedStatuses] = useState<('correct' | 'error')[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [totalErrors, setTotalErrors] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [result, setResult] = useState<DrillResult | null>(null);

  const lastKeyTimeRef = useRef<number>(Date.now());
  const completedRef = useRef(false);
  const wrongTimeoutRef = useRef<number | null>(null);

  // Reset when lesson/text changes
  useEffect(() => {
    setCursor(0);
    setTypedStatuses([]);
    setTotalHits(0);
    setTotalErrors(0);
    setCombo(0);
    setMaxCombo(0);
    setWrongKey(null);
    setStartedAt(null);
    setResult(null);
    completedRef.current = false;
    lastKeyTimeRef.current = Date.now();
  }, [fullText]);

  // Live WPM ticker
  useEffect(() => {
    if (!startedAt || result) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt, result]);

  useEffect(() => {
    return () => {
      if (wrongTimeoutRef.current) window.clearTimeout(wrongTimeoutRef.current);
    };
  }, []);

  const targetChar = cursor < fullText.length ? fullText[cursor] : undefined;
  const elapsedSeconds = startedAt ? Math.max(0.5, (nowTick - startedAt) / 1000) : 0;
  const totalAttempts = totalHits + totalErrors;
  const accuracy = totalAttempts > 0 ? Math.round((totalHits / totalAttempts) * 1000) / 10 : 100;
  const wpm = elapsedSeconds > 0 ? Math.round((totalHits / 5) / (elapsedSeconds / 60)) : 0;
  const rawWpm = elapsedSeconds > 0 ? Math.round((totalAttempts / 5) / (elapsedSeconds / 60)) : 0;

  const baseTargetAccuracy = mode === 'dailyBoss' ? 92 : lesson?.targetAccuracy ?? 95;
  const targetAccuracy = baseTargetAccuracy;
  const rawTargetWpm = lesson?.targetWpm ?? 20;
  const targetWpm =
    mode === 'lesson'
      ? routeMode === 'precision'
        ? Math.max(12, Math.round(rawTargetWpm * 0.85))
        : Math.round(rawTargetWpm * 1.25)
      : rawTargetWpm;

  const restart = useCallback(() => {
    setCursor(0);
    setTypedStatuses([]);
    setTotalHits(0);
    setTotalErrors(0);
    setCombo(0);
    setMaxCombo(0);
    setWrongKey(null);
    setStartedAt(null);
    setResult(null);
    completedRef.current = false;
    lastKeyTimeRef.current = Date.now();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (result) {
        if (e.key === 'Enter' && result.passed && hasNextLesson && onNextLesson) {
          e.preventDefault();
          onNextLesson();
        } else if (e.key === 'Enter' && !result.passed) {
          e.preventDefault();
          restart();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab' || e.key === 'Escape') {
        return;
      }
      if (e.key === ' ' || e.key === 'Backspace') {
        e.preventDefault();
      }
      if (e.key === 'Backspace') return;
      if (e.key.length !== 1) return;

      e.preventDefault();
      const expected = fullText[cursor];
      if (!expected || completedRef.current) return;

      const now = Date.now();
      const start = startedAt ?? now;
      if (!startedAt) setStartedAt(now);
      const keyDelta = Math.min(2500, Math.max(40, now - lastKeyTimeRef.current));
      lastKeyTimeRef.current = now;

      onKeyAttempt(expected, e.key, keyDelta);

      if (e.key === expected) {
        const nextHits = totalHits + 1;
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const nextCursor = cursor + 1;

        tqAudio.keyHit(nextCombo);
        setTotalHits(nextHits);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setWrongKey(null);
        setTypedStatuses((prev) => [...prev, 'correct']);
        setCursor(nextCursor);
        setNowTick(now);

        if (nextCursor >= fullText.length) {
          completedRef.current = true;
          const finalElapsed = Math.max(1, (now - start) / 1000);
          const finalAttempts = nextHits + totalErrors;
          const finalAcc = Math.round((nextHits / Math.max(1, finalAttempts)) * 1000) / 10;
          const finalWpm = Math.round((nextHits / 5) / (finalElapsed / 60));
          const finalRawWpm = Math.round((finalAttempts / 5) / (finalElapsed / 60));
          const passed =
            mode === 'adaptive'
              ? finalAcc >= 90
              : mode === 'dailyBoss'
                ? finalAcc >= 92
                : finalAcc >= targetAccuracy;
          const starsEarned = !passed
            ? 0
            : finalAcc >= 98 && finalWpm >= targetWpm
              ? 3
              : finalAcc >= 95 && finalWpm >= Math.round(targetWpm * 0.75)
                ? 2
                : 1;
          const routeBonus =
            mode === 'lesson'
              ? routeMode === 'precision'
                ? 20
                : finalWpm >= targetWpm
                  ? 30
                  : 10
              : mode === 'dailyBoss'
                ? 60
                : 0;
          const xpEarned = passed
            ? 60 + starsEarned * 25 + Math.min(50, Math.floor(nextMaxCombo / 2)) + routeBonus
            : 15;

          if (passed) tqAudio.passFanfare();
          else tqAudio.failTone();

          const drillRes: DrillResult = {
            accuracy: finalAcc,
            wpm: finalWpm,
            rawWpm: finalRawWpm,
            correctChars: nextHits,
            errorChars: totalErrors,
            maxCombo: nextMaxCombo,
            elapsedSeconds: finalElapsed,
            passed,
            starsEarned,
            xpEarned,
            newAchievements: [],
          };
          setResult(drillRes);
          onComplete(drillRes);
        }
      } else {
        tqAudio.keyMiss();
        setTotalErrors((prev) => prev + 1);
        setCombo(0);
        setWrongKey(e.key);
        if (wrongTimeoutRef.current) window.clearTimeout(wrongTimeoutRef.current);
        wrongTimeoutRef.current = window.setTimeout(() => setWrongKey(null), 260);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    cursor,
    fullText,
    totalHits,
    totalErrors,
    combo,
    maxCombo,
    startedAt,
    result,
    mode,
    routeMode,
    targetAccuracy,
    targetWpm,
    hasNextLesson,
    onNextLesson,
    onKeyAttempt,
    onComplete,
    restart,
  ]);

  const progressPct = fullText.length > 0 ? Math.round((cursor / fullText.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131B24] border border-[#233040] text-slate-200 hover:bg-[#1B2734] text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {lang === 'nl' ? 'Terug' : 'Back'}
          </button>
          <div>
            <div className="text-[11px] text-slate-400">
              {mode === 'adaptive'
                ? lang === 'nl'
                  ? 'AI-Typecoach · Adaptieve training'
                  : 'AI Typing Coach · Adaptive drill'
                : mode === 'dailyBoss'
                  ? lang === 'nl'
                    ? 'Dagelijkse uitdaging · Zwakke toetsen'
                    : 'Daily challenge · Weak keys'
                  : `${lang === 'nl' ? 'Les' : 'Lesson'} ${lesson?.id} · ${lang === 'nl' ? lesson?.unit : lesson?.unitEn} · ${
                      routeMode === 'precision'
                        ? lang === 'nl'
                          ? 'Precisieroute'
                          : 'Precision route'
                        : lang === 'nl'
                          ? 'Temporoute'
                          : 'Tempo route'
                    }`}
            </div>
            <h2 className="text-lg sm:text-xl font-semibold text-white leading-tight">
              {mode === 'adaptive'
                ? lang === 'nl'
                  ? `Focusletters: ${(adaptiveData?.targetKeys ?? []).map((k) => k.toUpperCase()).join(', ')}`
                  : `Focus keys: ${(adaptiveData?.targetKeys ?? []).map((k) => k.toUpperCase()).join(', ')}`
                : mode === 'dailyBoss'
                  ? lang === 'nl'
                    ? `Dagelijkse boss · Focus: ${(adaptiveData?.targetKeys ?? []).map((k) => k.toUpperCase()).join(', ')}`
                    : `Daily boss · Focus: ${(adaptiveData?.targetKeys ?? []).map((k) => k.toUpperCase()).join(', ')}`
                  : lesson?.title[lang]}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={restart}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131B24] border border-[#233040] text-slate-200 hover:bg-[#1B2734] text-xs font-medium cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {lang === 'nl' ? 'Herstarten' : 'Restart'}
        </button>
      </div>

      {/* Live accuracy-first metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#131B24] border border-[#233040] rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-400">
            {lang === 'nl' ? 'Nauwkeurigheid' : 'Accuracy'}
          </div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums ${
              accuracy >= targetAccuracy ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {accuracy.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">
            {lang === 'nl' ? `Doel ≥ ${targetAccuracy}%` : `Target ≥ ${targetAccuracy}%`}
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-400">
            {lang === 'nl' ? 'Snelheid' : 'Speed'}
          </div>
          <div className="text-2xl font-mono font-semibold text-white tabular-nums">
            {wpm} <span className="text-xs font-normal text-slate-400">WPM</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {lang === 'nl' ? `Richtlijn ${targetWpm} WPM` : `Guide ${targetWpm} WPM`}
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-400">Combo</div>
          <div className="text-2xl font-mono font-semibold text-amber-300 tabular-nums">
            {combo}×
          </div>
          <div className="text-[11px] text-slate-500">
            {lang === 'nl' ? `Beste ${maxCombo}×` : `Best ${maxCombo}×`}
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-400">
            {lang === 'nl' ? 'Voortgang' : 'Progress'}
          </div>
          <div className="text-2xl font-mono font-semibold text-white tabular-nums">
            {progressPct}%
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-[#0B1117] overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>
      </div>

      {/* New key finger introduction */}
      {mode === 'lesson' && lesson && lesson.newKeys.length > 0 && cursor === 0 && !result && (
        <div className="bg-[#111923] border border-emerald-500/30 rounded-xl px-4 py-3 flex flex-wrap items-center gap-4">
          <span className="text-xs font-semibold text-emerald-300">
            {lang === 'nl' ? 'Nieuwe toetsen in deze les:' : 'New keys in this lesson:'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {lesson.newKeys.map((k) => {
              const info = resolveTargetKey(k);
              const meta = info ? FINGER_META[info.keyDef.finger] : null;
              return (
                <div key={k} className="inline-flex items-center gap-2 text-xs text-slate-200">
                  <span
                    className="w-7 h-7 rounded-md font-mono font-bold text-slate-950 flex items-center justify-center"
                    style={{ backgroundColor: meta?.colorHex ?? '#10B981' }}
                  >
                    {k}
                  </span>
                  <span className="text-slate-300">{meta?.label[lang] ?? 'Shift'}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Typing arena OR completion summary */}
      {!result ? (
        <div className="bg-[#0F1720] border border-[#233040] rounded-xl p-5 sm:p-7">
          <p className="font-mono text-xl sm:text-2xl leading-[2.0] tracking-wide select-none break-words">
            {fullText.split('').map((ch, idx) => {
              const isCurrent = idx === cursor;
              const status = typedStatuses[idx];
              const display = ch === ' ' ? '·' : ch;

              if (isCurrent) {
                return (
                  <span
                    key={idx}
                    className={`inline-block min-w-[0.65ch] text-center rounded px-0.5 transition-colors ${
                      wrongKey
                        ? 'bg-red-500 text-white'
                        : 'bg-emerald-500 text-slate-950 font-semibold'
                    }`}
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                );
              }
              if (status === 'correct') {
                return (
                  <span key={idx} className={ch === ' ' ? 'text-slate-700' : 'text-emerald-400/90'}>
                    {display}
                  </span>
                );
              }
              return (
                <span key={idx} className={ch === ' ' ? 'text-slate-700' : 'text-slate-400'}>
                  {display}
                </span>
              );
            })}
          </p>

          <p className="mt-4 text-xs text-slate-500">
            {lang === 'nl'
              ? 'Typ direct op je toetsenbord. Fouten tellen mee voor je nauwkeurigheid — precisie gaat voor snelheid.'
              : 'Type directly on your keyboard. Every mistake counts against accuracy — precision beats haste.'}
          </p>
        </div>
      ) : (
        <div
          className={`rounded-xl border p-6 space-y-5 ${
            result.passed
              ? 'bg-[#0E1D19] border-emerald-500/50'
              : 'bg-[#1D1416] border-amber-500/40'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                {result.passed ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">
                      {lang === 'nl' ? 'Behaald' : 'Passed'}
                    </span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300">
                      {lang === 'nl' ? `Nog niet behaald (≥ ${targetAccuracy}% nodig)` : `Not yet passed (≥ ${targetAccuracy}% required)`}
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-2xl font-semibold text-white">
                {result.passed
                  ? lang === 'nl'
                    ? 'Sterke sessie — volgende stap vrijgespeeld!'
                    : 'Clean session — next step unlocked!'
                  : lang === 'nl'
                    ? 'Bijna! Iets rustiger typen voor ≥ 95%'
                    : 'Close! Slow down slightly to hit ≥ 95%'}
              </h3>
            </div>

            {result.passed && (
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-7 h-7 ${
                      n <= result.starsEarned
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
            <div className="bg-[#0B1117]/70 rounded-lg p-3">
              <div className="text-xs text-slate-400">{lang === 'nl' ? 'Nauwkeurigheid' : 'Accuracy'}</div>
              <div className={`text-xl font-mono font-semibold ${result.passed ? 'text-emerald-400' : 'text-amber-400'}`}>
                {result.accuracy.toFixed(1)}%
              </div>
            </div>
            <div className="bg-[#0B1117]/70 rounded-lg p-3">
              <div className="text-xs text-slate-400">WPM</div>
              <div className="text-xl font-mono font-semibold text-white">
                {result.wpm} <span className="text-xs text-slate-500">({result.rawWpm} raw)</span>
              </div>
            </div>
            <div className="bg-[#0B1117]/70 rounded-lg p-3">
              <div className="text-xs text-slate-400">{lang === 'nl' ? 'Fouten / Combo' : 'Errors / Combo'}</div>
              <div className="text-xl font-mono font-semibold text-white">
                {result.errorChars} / {result.maxCombo}×
              </div>
            </div>
            <div className="bg-[#0B1117]/70 rounded-lg p-3">
              <div className="text-xs text-slate-400">{lang === 'nl' ? 'Beloning' : 'Reward'}</div>
              <div className="text-xl font-mono font-semibold text-amber-300">
                +{result.xpEarned} XP
              </div>
            </div>
          </div>

          {result.newAchievements.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
              {result.newAchievements.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Trophy className="w-3.5 h-3.5" />
                  {a.title[lang]} (+{a.xpBonus} XP)
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {result.passed && hasNextLesson && onNextLesson && (
              <button
                type="button"
                onClick={onNextLesson}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap"
              >
                {lang === 'nl' ? 'Volgende les' : 'Next lesson'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A2532] hover:bg-[#233142] text-white font-medium text-sm cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              {lang === 'nl' ? 'Opnieuw proberen' : 'Try again'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-lg text-slate-300 hover:text-white text-sm cursor-pointer whitespace-nowrap"
            >
              {lang === 'nl' ? 'Overzicht' : 'Overview'}
            </button>
          </div>
        </div>
      )}

      {/* Virtual color-coded keyboard */}
      {!result && (
        <VirtualKeyboard
          targetChar={targetChar}
          wrongKey={wrongKey}
          visibility={keyboardVisibility}
          onChangeVisibility={onChangeKeyboardVisibility}
          lang={lang}
        />
      )}
    </div>
  );
}
