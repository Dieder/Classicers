import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { MEDIUM_WORDS, SIMPLE_WORDS } from '../data/wordBanks';
import { pickGoldenWord } from '../learning/adaptiveEngine';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface WordForestProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

interface WordLeaf {
  id: number;
  word: string;
  x: number;
  y: number;
  vx: number;
  isGolden: boolean;
  timeLeft: number; // seconds, urgent if golden
  maxTime: number;
}

export function WordForestGame({ save, lang, onKeyAttempt, onFinish, onBack }: WordForestProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [hud, setHud] = useState({ score: 0, lives: 4, cleared: 0, target: 16, combo: 0 });
  const [typed, setTyped] = useState('');
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);

  const sRef = useRef({
    running: false,
    leaves: [] as WordLeaf[],
    nextId: 1,
    spawnTimer: 0.4,
    score: 0,
    lives: 4,
    cleared: 0,
    target: 16,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    errors: 0,
    typed: '',
    startTime: 0,
    lastKeyAt: 0,
  });

  const start = () => {
    const s = sRef.current;
    s.running = true;
    s.leaves = [];
    s.spawnTimer = 0.25;
    s.score = 0;
    s.lives = 4;
    s.cleared = 0;
    s.combo = 0;
    s.maxCombo = 0;
    s.hits = 0;
    s.errors = 0;
    s.typed = '';
    s.startTime = performance.now();
    s.lastKeyAt = performance.now();
    setTyped('');
    setSummary(null);
    setHud({ score: 0, lives: 4, cleared: 0, target: 16, combo: 0 });
    setPhase('playing');
  };

  useEffect(() => {
    if (phase !== 'playing') return;

    const finish = (completed: boolean) => {
      const s = sRef.current;
      if (!s.running) return;
      s.running = false;
      const elapsedSec = Math.max(1, (performance.now() - s.startTime) / 1000);
      const total = s.hits + s.errors;
      const payload: WorldFinishPayload = {
        score: s.score,
        accuracy: total > 0 ? Math.round((s.hits / total) * 1000) / 10 : 100,
        wpm: Math.round((s.hits / 5) / (elapsedSec / 60)),
        maxCombo: s.maxCombo,
        completed,
      };
      if (completed) tqAudio.passFanfare();
      else tqAudio.failTone();
      setSummary(payload);
      setPhase('done');
      onFinish(payload);
    };

    const spawnLeaf = (w: number, h: number) => {
      const s = sRef.current;
      const isGolden = Math.random() < 0.28;
      const pool = Math.random() < 0.55 ? SIMPLE_WORDS[lang] : MEDIUM_WORDS[lang];
      const word = isGolden
        ? pickGoldenWord(save, lang)
        : pool[Math.floor(Math.random() * pool.length)];
      const maxTime = isGolden ? 7.5 : 13;
      s.leaves.push({
        id: s.nextId++,
        word,
        x: 90 + Math.random() * (w - 180),
        y: 68 + Math.random() * (h - 150),
        vx: (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 14),
        isGolden,
        timeLeft: maxTime,
        maxTime,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const s = sRef.current;
      if (!s.running || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        s.typed = s.typed.slice(0, -1);
        setTyped(s.typed);
        return;
      }
      if (e.key === 'Escape') {
        s.typed = '';
        setTyped('');
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();
      const ch = e.key.toLowerCase();
      const candidate = s.typed + ch;
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - s.lastKeyAt));
      s.lastKeyAt = now;

      const matching = s.leaves.find((l) => l.word.toLowerCase().startsWith(candidate));
      if (matching) {
        s.hits += 1;
        s.combo += 1;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        onKeyAttempt(ch, ch, dt);
        tqAudio.keyHit(s.combo);

        if (matching.word.toLowerCase() === candidate) {
          const idx = s.leaves.indexOf(matching);
          s.leaves.splice(idx, 1);
          s.cleared += 1;
          const pts = matching.word.length * 10 * (matching.isGolden ? 2 : 1);
          s.score += pts;
          s.typed = '';
          setTyped('');
          if (s.cleared >= s.target) {
            finish(true);
            return;
          }
        } else {
          s.typed = candidate;
          setTyped(candidate);
        }
      } else {
        s.errors += 1;
        s.combo = 0;
        if (s.leaves[0]) onKeyAttempt(s.leaves[0].word[0], ch, dt);
        tqAudio.keyMiss();
      }

      setHud({ score: s.score, lives: s.lives, cleared: s.cleared, target: s.target, combo: s.combo });
    };

    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const s = sRef.current;

      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        if (s.running) {
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0 && s.leaves.length < 5) {
            spawnLeaf(w, h);
            s.spawnTimer = 2.0;
          }
          for (let i = s.leaves.length - 1; i >= 0; i--) {
            const lf = s.leaves[i];
            lf.x += lf.vx * dt;
            if (lf.x < 90 || lf.x > w - 90) lf.vx *= -1;
            lf.timeLeft -= dt;
            if (lf.timeLeft <= 0) {
              s.leaves.splice(i, 1);
              if (s.typed && lf.word.toLowerCase().startsWith(s.typed)) {
                s.typed = '';
                setTyped('');
              }
              s.lives -= 1;
              s.combo = 0;
              tqAudio.keyMiss();
              setHud({ score: s.score, lives: Math.max(0, s.lives), cleared: s.cleared, target: s.target, combo: 0 });
              if (s.lives <= 0) {
                finish(false);
                break;
              }
            }
          }
        }

        // Forest dusk background
        ctx.fillStyle = '#0A1713';
        ctx.fillRect(0, 0, w, h);

        // Soft canopy silhouettes
        ctx.fillStyle = '#0E241C';
        ctx.beginPath();
        ctx.arc(120, h, 220, 0, Math.PI * 2);
        ctx.arc(w - 140, h, 250, 0, Math.PI * 2);
        ctx.fill();

        for (const lf of s.leaves) {
          const isMatched = s.typed.length > 0 && lf.word.toLowerCase().startsWith(s.typed);
          const pct = Math.max(0, lf.timeLeft / lf.maxTime);
          const boxW = Math.max(118, lf.word.length * 14 + 34);
          const boxH = 50;

          ctx.fillStyle = lf.isGolden ? '#2A220C' : '#122921';
          ctx.strokeStyle = isMatched
            ? '#FFFFFF'
            : lf.isGolden
              ? '#F59E0B'
              : '#10B981';
          ctx.lineWidth = isMatched ? 3 : 2;
          ctx.beginPath();
          ctx.roundRect(lf.x - boxW / 2, lf.y - boxH / 2, boxW, boxH, 12);
          ctx.fill();
          ctx.stroke();

          // Timer bar
          ctx.fillStyle = lf.isGolden ? '#F59E0B' : '#10B981';
          ctx.fillRect(lf.x - boxW / 2 + 10, lf.y + boxH / 2 - 7, (boxW - 20) * pct, 3);

          // Word text
          ctx.font = '700 18px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          const textX = lf.x;
          if (isMatched) {
            const donePart = lf.word.slice(0, s.typed.length);
            const restPart = lf.word.slice(s.typed.length);
            const totalW = ctx.measureText(lf.word).width;
            const doneW = ctx.measureText(donePart).width;
            ctx.textAlign = 'left';
            ctx.fillStyle = '#34D399';
            ctx.fillText(donePart, textX - totalW / 2, lf.y - 2);
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(restPart, textX - totalW / 2 + doneW, lf.y - 2);
          } else {
            ctx.fillStyle = lf.isGolden ? '#FCD34D' : '#F8FAFC';
            ctx.fillText(lf.word, textX, lf.y - 2);
          }
        }
      }

      if (stateRefRefActive(sRef.current)) rafId = requestAnimationFrame(loop);
    };

    const stateRefRefActive = (s: { running: boolean }) => s.running;
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, lang, onFinish, onKeyAttempt]);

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
            <div className="text-[11px] text-emerald-400">
              {lang === 'nl' ? 'Wereld 2 · Woordenbos' : 'World 2 · Word Forest'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Woorden verzamelen' : 'Word Harvester'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span>{hud.cleared}/{hud.target}</span>
          <span className="text-amber-300">{hud.combo}×</span>
          <span>{hud.score} pts</span>
          <span className="inline-flex items-center gap-1 text-rose-400">
            <Heart className="w-3.5 h-3.5 fill-rose-400" />
            {hud.lives}
          </span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-[#233040] bg-[#0A1713]">
        <canvas ref={canvasRef} width={920} height={400} className="w-full h-[350px] sm:h-[400px] block" />

        {phase === 'playing' && (
          <div className="px-4 py-2.5 bg-[#08120F] border-t border-[#1A332A] flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {lang === 'nl' ? 'Invoer (Esc = wissen):' : 'Input (Esc = clear):'}
            </span>
            <span className="font-mono text-base font-semibold text-emerald-300 min-h-[1.25rem]">
              {typed || '…'}
            </span>
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0A1713]/85 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Woordenbos' : 'Word Forest'}
            </h3>
            <p className="text-sm text-slate-300 max-w-md">
              {lang === 'nl'
                ? 'Verzamel 16 woorden voordat hun balk leegloopt. Gouden woorden leveren dubbele punten op, maar verdwijnen sneller!'
                : 'Collect 16 words before their timer expires. Golden words grant double points but fade faster!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start uitdaging' : 'Start challenge'}
            </button>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="absolute inset-0 bg-[#0A1713]/92 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className={`text-xs font-semibold ${summary.completed ? 'text-emerald-400' : 'text-amber-400'}`}>
              {summary.completed
                ? lang === 'nl' ? 'Wereld voltooid' : 'World cleared'
                : lang === 'nl' ? 'Probeer het nog een keer' : 'Try again'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Opnieuw spelen' : 'Play again'}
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
