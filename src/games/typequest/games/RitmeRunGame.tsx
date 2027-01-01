import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Music, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { MEDIUM_WORDS, SIMPLE_WORDS } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface RitmeRunProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

interface Barrier {
  x: number;
  kind: 'jump' | 'slide';
  word: string;
  cleared: boolean;
}

export function RitmeRunGame({ lang, onKeyAttempt, onFinish, onBack }: RitmeRunProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [practiceMode, setPracticeMode] = useState(false);
  const [hud, setHud] = useState({ cleared: 0, target: 12, energy: 0, combo: 0 });
  const [typed, setTyped] = useState('');
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);

  const sRef = useRef({
    running: false,
    barriers: [] as Barrier[],
    typed: '',
    runnerY: 0, // 0 ground, negative = jumped
    runnerVy: 0,
    slideTimer: 0,
    energy: 0,
    combo: 0,
    maxCombo: 0,
    cleared: 0,
    target: 12,
    hits: 0,
    errors: 0,
    score: 0,
    startTime: 0,
    lastKeyAt: 0,
    beatAccum: 0,
    beatPulse: 0,
    practice: false,
  });

  const makeBarrier = (x: number): Barrier => {
    const pool = Math.random() < 0.65 ? SIMPLE_WORDS[lang] : MEDIUM_WORDS[lang];
    return {
      x,
      kind: Math.random() < 0.55 ? 'jump' : 'slide',
      word: pool[Math.floor(Math.random() * pool.length)],
      cleared: false,
    };
  };

  const start = (relaxed = practiceMode) => {
    const s = sRef.current;
    s.running = true;
    s.practice = relaxed;
    s.barriers = [makeBarrier(520), makeBarrier(880), makeBarrier(1240)];
    s.typed = '';
    s.runnerY = 0;
    s.runnerVy = 0;
    s.slideTimer = 0;
    s.energy = 0;
    s.combo = 0;
    s.maxCombo = 0;
    s.cleared = 0;
    s.hits = 0;
    s.errors = 0;
    s.score = 0;
    s.beatAccum = 0;
    s.beatPulse = 0;
    s.startTime = performance.now();
    s.lastKeyAt = performance.now();
    setPracticeMode(relaxed);
    setTyped('');
    setSummary(null);
    setHud({ cleared: 0, target: 12, energy: 0, combo: 0 });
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

    const onKeyDown = (e: KeyboardEvent) => {
      const s = sRef.current;
      if (!s.running || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        s.typed = s.typed.slice(0, -1);
        setTyped(s.typed);
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();

      const active = s.barriers.find((b) => !b.cleared);
      if (!active) return;

      const ch = e.key.toLowerCase();
      const expected = active.word[s.typed.length]?.toLowerCase();
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - s.lastKeyAt));
      s.lastKeyAt = now;
      if (expected) onKeyAttempt(expected, ch, dt);

      if (ch === expected) {
        s.hits += 1;
        s.combo += 1;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.energy = Math.min(100, s.energy + 8);
        tqAudio.keyHit(s.combo);

        const nextTyped = s.typed + ch;
        if (nextTyped === active.word.toLowerCase()) {
          active.cleared = true;
          s.cleared += 1;
          s.score += active.word.length * 14 + (s.energy >= 80 ? 30 : 0);
          s.typed = '';
          setTyped('');

          // Trigger neon move!
          if (active.kind === 'jump') {
            s.runnerVy = -370;
          } else {
            s.slideTimer = 0.52;
          }

          if (s.cleared >= s.target) {
            finish(true);
            return;
          }
          // Append next barrier ahead
          const rightmost = Math.max(...s.barriers.map((b) => b.x));
          s.barriers.push(makeBarrier(rightmost + 350));
        } else {
          s.typed = nextTyped;
          setTyped(nextTyped);
        }
      } else {
        s.errors += 1;
        s.combo = 0;
        s.energy = Math.max(0, s.energy - 14);
        tqAudio.keyMiss();
      }

      setHud({ cleared: s.cleared, target: s.target, energy: Math.round(s.energy), combo: s.combo });
    };

    window.addEventListener('keydown', onKeyDown);

    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = sRef.current;

      // Ambient beat pulse (~105 BPM)
      s.beatAccum += dt;
      if (s.beatAccum >= 0.57) {
        s.beatAccum -= 0.57;
        s.beatPulse = 1;
      }
      s.beatPulse = Math.max(0, s.beatPulse - dt * 3.2);

      // Runner physics
      if (s.runnerY < 0 || s.runnerVy < 0) {
        s.runnerY += s.runnerVy * dt;
        s.runnerVy += 1180 * dt;
        if (s.runnerY >= 0) {
          s.runnerY = 0;
          s.runnerVy = 0;
        }
      }
      if (s.slideTimer > 0) s.slideTimer = Math.max(0, s.slideTimer - dt);

      // Move barriers toward runner
      const moveSpeed = s.practice ? 0 : 72;
      for (const b of s.barriers) {
        if (s.practice && !b.cleared) {
          // Keep active barrier politely in view with zero time pressure
          if (b.x > 460) b.x = Math.max(460, b.x - 160 * dt);
        } else if (s.practice && b.cleared) {
          b.x -= 220 * dt;
        } else {
          const activeFirst = s.barriers.find((x) => !x.cleared);
          const slowNear = activeFirst === b && b.x < 245 ? 0.25 : 1;
          b.x -= moveSpeed * slowNear * dt;
        }
      }
      s.barriers = s.barriers.filter((b) => b.x > -140);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const floorY = h - 56;

        ctx.fillStyle = '#081119';
        ctx.fillRect(0, 0, w, h);

        // Pulsing neon beat horizon
        ctx.strokeStyle = `rgba(6, 182, 212, ${0.14 + s.beatPulse * 0.35})`;
        ctx.lineWidth = 2 + s.beatPulse * 2;
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(w, floorY);
        ctx.stroke();

        // Neon equalizer bars in background
        for (let i = 0; i < 24; i++) {
          const bh = 16 + Math.abs(Math.sin(now * 0.004 + i * 0.6)) * (26 + s.beatPulse * 24);
          ctx.fillStyle = 'rgba(6, 182, 212, 0.12)';
          ctx.fillRect(i * 40 + 6, floorY - bh, 24, bh);
        }

        // Barriers
        const active = s.barriers.find((b) => !b.cleared);
        for (const b of s.barriers) {
          if (b.cleared) continue;
          const isActive = b === active;
          ctx.fillStyle = b.kind === 'jump' ? '#0E7490' : '#4C1D95';
          ctx.strokeStyle = isActive ? '#67E8F9' : '#334155';
          ctx.lineWidth = isActive ? 3 : 1.5;

          if (b.kind === 'jump') {
            ctx.fillRect(b.x - 16, floorY - 38, 32, 38);
            ctx.strokeRect(b.x - 16, floorY - 38, 32, 38);
          } else {
            ctx.fillRect(b.x - 24, floorY - 76, 48, 32);
            ctx.strokeRect(b.x - 24, floorY - 76, 48, 32);
          }

          // Word badge above obstacle
          ctx.font = '700 16px "JetBrains Mono", monospace';
          const tw = ctx.measureText(b.word).width;
          ctx.fillStyle = 'rgba(8, 17, 25, 0.92)';
          ctx.fillRect(b.x - tw / 2 - 10, floorY - 122, tw + 20, 28);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          if (isActive && s.typed.length > 0) {
            const done = b.word.slice(0, s.typed.length);
            const rest = b.word.slice(s.typed.length);
            const doneW = ctx.measureText(done).width;
            ctx.fillStyle = '#34D399';
            ctx.fillText(done, b.x - tw / 2, floorY - 108);
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(rest, b.x - tw / 2 + doneW, floorY - 108);
          } else {
            ctx.textAlign = 'center';
            ctx.fillStyle = isActive ? '#67E8F9' : '#94A3B8';
            ctx.fillText(b.word, b.x, floorY - 108);
          }
        }

        // Runner character
        const rx = 148;
        const rh = s.slideTimer > 0 ? 22 : 44;
        const ry = floorY - rh + s.runnerY;
        ctx.fillStyle = s.energy >= 80 ? '#F59E0B' : '#06B6D4';
        ctx.beginPath();
        ctx.roundRect(rx - 14, ry, 28, rh, 7);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(rx + 2, ry + 7, 7, 5);
      }

      if (sRef.current.running) raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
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
            {lang === 'nl' ? 'Terug' : 'Back'}
          </button>
          <div>
            <div className="text-[11px] text-cyan-400">
              {lang === 'nl' ? 'Optioneel · RitmeRun' : 'Optional · RhythmRun'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Typen op de beat' : 'Neon flow runner'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span>{hud.cleared}/{hud.target}</span>
          <span className="inline-flex items-center gap-1 text-cyan-300">
            <Music className="w-3.5 h-3.5" />
            {hud.energy}%
          </span>
          <span className="text-amber-300">{hud.combo}×</span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-cyan-500/30 bg-[#081119]">
        <canvas ref={canvasRef} width={920} height={310} className="w-full h-[290px] sm:h-[310px] block" />

        {phase === 'playing' && (
          <div className="px-4 py-2.5 bg-[#060E15] border-t border-cyan-500/20 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {practiceMode
                ? lang === 'nl' ? 'Oefenmodus · geen tijdsdruk' : 'Practice mode · no time pressure'
                : lang === 'nl' ? 'Houd een rustig, gelijkmatig tempo' : 'Keep a calm, steady rhythm'}
            </span>
            <span className="font-mono text-base font-semibold text-cyan-300 min-h-[1.25rem]">
              {typed || '…'}
            </span>
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#081119]/88 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <h3 className="text-2xl font-semibold text-white">RitmeRun</h3>
            <p className="text-sm text-slate-300 max-w-md">
              {lang === 'nl'
                ? 'Typ woorden om over obstakels te springen of eronderdoor te glijden. De beat geeft sfeer — je hoeft niet exact op de tel te typen!'
                : 'Type words to jump or slide through neon obstacles. The beat sets the groove — you do not need to match exact timing!'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => start(false)}
                className="px-6 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                {lang === 'nl' ? 'Start run' : 'Start run'}
              </button>
              <button
                type="button"
                onClick={() => start(true)}
                className="px-5 py-2.5 rounded-lg bg-[#1A2532] hover:bg-[#233142] text-white font-medium text-sm cursor-pointer"
              >
                {lang === 'nl' ? 'Oefenmodus (rustig)' : 'Practice mode (relaxed)'}
              </button>
            </div>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="absolute inset-0 bg-[#081119]/92 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className="text-xs font-semibold text-cyan-300">
              {lang === 'nl' ? 'Parcours voltooid!' : 'Course cleared!'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => start(practiceMode)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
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
