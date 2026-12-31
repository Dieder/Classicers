import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, Heart, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { DRAGON_BOSS_SENTENCES, MEDIUM_WORDS } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface DragonProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

function buildPhasePrompt(bossPhase: 1 | 2 | 3, lang: Language, step: number): string {
  if (bossPhase === 1) {
    const sets = ['fj dk sl a;', 'rt yu er ty', 'cv bn mz xq', 'gh jk df ls'];
    return sets[step % sets.length];
  }
  if (bossPhase === 2) {
    const pool = MEDIUM_WORDS[lang];
    const start = (step * 3) % Math.max(1, pool.length - 3);
    return pool.slice(start, start + 3).join(' ');
  }
  const sents = DRAGON_BOSS_SENTENCES[lang];
  return sents[step % sents.length];
}

export function DragonCastleGame({ lang, onKeyAttempt, onFinish, onBack }: DragonProps) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [bossPhase, setBossPhase] = useState<1 | 2 | 3>(1);
  const [bossHp, setBossHp] = useState(100);
  const [playerHp, setPlayerHp] = useState(5);
  const [step, setStep] = useState(0);
  const [promptText, setPromptText] = useState(() => buildPhasePrompt(1, lang, 0));
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [dragonShake, setDragonShake] = useState(false);
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);

  const start = () => {
    setBossPhase(1);
    setBossHp(100);
    setPlayerHp(5);
    setStep(0);
    setPromptText(buildPhasePrompt(1, lang, 0));
    setCursor(0);
    setWrongFlash(false);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('playing');
  };

  useEffect(() => {
    if (phase !== 'playing') return;

    const finishGame = (completed: boolean, hits: number, errors: number, maxCombo: number) => {
      const elapsedSec = Math.max(1, (performance.now() - startRef.current) / 1000);
      const total = hits + errors;
      const acc = Math.round((hits / Math.max(1, total)) * 1000) / 10;
      const wpm = Math.round((hits / 5) / (elapsedSec / 60));
      const payload: WorldFinishPayload = {
        score: completed ? Math.round(acc * 20 + wpm * 15) : Math.round(hits * 4),
        accuracy: acc,
        wpm,
        maxCombo,
        completed,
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

      const expected = promptText[cursor];
      if (!expected) return;

      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key === expected) {
        tqAudio.keyHit(stats.combo + 1);
        const nextHits = stats.hits + 1;
        const nextCombo = stats.combo + 1;
        const nextMaxCombo = Math.max(stats.maxCombo, nextCombo);
        setStats({ hits: nextHits, errors: stats.errors, combo: nextCombo, maxCombo: nextMaxCombo });
        setWrongFlash(false);

        if (cursor + 1 >= promptText.length) {
          tqAudio.explosion();
          setDragonShake(true);
          window.setTimeout(() => setDragonShake(false), 320);

          const dmg = nextCombo >= 10 ? 22 : 17;
          const nextHp = Math.max(0, bossHp - dmg);
          setBossHp(nextHp);

          if (nextHp <= 0) {
            finishGame(true, nextHits, stats.errors, nextMaxCombo);
            return;
          }

          const nextPhase: 1 | 2 | 3 = nextHp <= 38 ? 3 : nextHp <= 70 ? 2 : 1;
          const nextStep = step + 1;
          setBossPhase(nextPhase);
          setStep(nextStep);
          setPromptText(buildPhasePrompt(nextPhase, lang, nextStep));
          setCursor(0);
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        const nextErrors = stats.errors + 1;
        setStats((prev) => ({ ...prev, errors: nextErrors, combo: 0 }));
        window.setTimeout(() => setWrongFlash(false), 200);

        // Every 3 errors triggers dragon fire!
        if (nextErrors % 3 === 0) {
          const nextPlayerHp = playerHp - 1;
          setPlayerHp(Math.max(0, nextPlayerHp));
          if (nextPlayerHp <= 0) {
            finishGame(false, stats.hits, nextErrors, stats.maxCombo);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, promptText, cursor, bossHp, playerHp, step, stats, lang, onKeyAttempt, onFinish]);

  const total = stats.hits + stats.errors;
  const accuracy = total > 0 ? Math.round((stats.hits / total) * 1000) / 10 : 100;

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
            {lang === 'nl' ? 'Werelden' : 'Worlds'}
          </button>
          <div>
            <div className="text-[11px] text-rose-400">
              {lang === 'nl' ? 'Wereld 6 · Drakenkasteel' : 'World 6 · Dragon Castle'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? `Eindbaas · Fase ${bossPhase}/3` : `Final Boss · Phase ${bossPhase}/3`}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span className={accuracy >= 95 ? 'text-emerald-400' : 'text-amber-300'}>{accuracy}%</span>
          <span className="inline-flex items-center gap-1 text-rose-400">
            <Heart className="w-3.5 h-3.5 fill-rose-400" />
            {playerHp}/5
          </span>
        </div>
      </div>

      {/* Boss Arena Header */}
      <div className="rounded-xl border border-rose-500/35 bg-[#170F13] p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className={`flex items-center gap-4 transition-transform duration-150 ${dragonShake ? 'translate-x-2 scale-95' : ''}`}>
          <div className="w-16 h-16 rounded-xl bg-rose-950/80 border border-rose-400/50 flex items-center justify-center shrink-0">
            <Flame className="w-9 h-9 text-rose-400" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">
              {lang === 'nl' ? 'De Vuurwachter' : 'The Ember Warden'}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {bossPhase === 1
                ? lang === 'nl' ? 'Fase 1: Losse lettercombinaties' : 'Phase 1: Single key combos'
                : bossPhase === 2
                  ? lang === 'nl' ? 'Fase 2: Snelle woordreeksen' : 'Phase 2: Rapid word volleys'
                  : lang === 'nl' ? 'Fase 3: Complete zinnen met precisie' : 'Phase 3: Full sentence precision'}
            </div>
          </div>
        </div>

        <div className="w-full sm:w-64 space-y-1.5">
          <div className="flex justify-between text-xs font-mono tabular-nums">
            <span className="text-rose-300">HP</span>
            <span className="text-white">{bossHp}/100</span>
          </div>
          <div className="h-3 rounded-full bg-[#0A0E14] border border-rose-500/30 overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-transform duration-200 origin-left"
              style={{ transform: `scaleX(${bossHp / 100})` }}
            />
          </div>
        </div>
      </div>

      {/* Battle typing zone */}
      <div className="rounded-xl border border-[#233040] bg-[#131B24] p-6 sm:p-8 min-h-[220px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-md mx-auto">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Versla de Vuurwachter' : 'Defeat the Ember Warden'}
            </h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Combineer letters, woorden en complete zinnen in 3 fases. Elke 3 fouten ontketenen drakenvuur (-1 HP) — nauwkeurigheid is je sterkste wapen!'
                : 'Combine keys, words, and full sentences across 3 phases. Every 3 typos trigger dragon fire (-1 HP) — accuracy is your strongest weapon!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start eindgevecht' : 'Start boss fight'}
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              {lang === 'nl' ? `Combo: ${stats.combo}× (10+ combo = kritieke schade)` : `Combo: ${stats.combo}× (10+ combo = critical hit)`}
            </div>
            <p className="font-mono text-2xl sm:text-3xl leading-[1.85] tracking-wide select-none break-words">
              {promptText.split('').map((ch, idx) => {
                if (idx === cursor) {
                  return (
                    <span
                      key={idx}
                      className={`inline-block min-w-[0.6ch] text-center rounded px-0.5 ${
                        wrongFlash ? 'bg-red-500 text-white' : 'bg-rose-400 text-slate-950 font-semibold'
                      }`}
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </span>
                  );
                }
                if (idx < cursor) {
                  return (
                    <span key={idx} className={ch === ' ' ? 'text-slate-700' : 'text-emerald-400/90'}>
                      {ch === ' ' ? '·' : ch}
                    </span>
                  );
                }
                return (
                  <span key={idx} className={ch === ' ' ? 'text-slate-700' : 'text-slate-400'}>
                    {ch === ' ' ? '·' : ch}
                  </span>
                );
              })}
            </p>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className={`text-xs font-semibold ${summary.completed ? 'text-emerald-400' : 'text-rose-400'}`}>
              {summary.completed
                ? lang === 'nl' ? 'Drakenkasteel veroverd!' : 'Dragon Castle conquered!'
                : lang === 'nl' ? 'Verslagen door drakenvuur' : 'Defeated by dragon fire'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Opnieuw vechten' : 'Fight again'}
              </button>
              <button type="button" onClick={onBack} className="px-4 py-2.5 rounded-lg bg-[#1A2532] text-white text-sm cursor-pointer">
                {lang === 'nl' ? 'Terug' : 'Back'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
