import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { FINGER_META, getFingerForChar } from '../data/keyboard';
import { buildUnlockedCharPool, pickAdaptiveChar } from '../learning/adaptiveEngine';
import type { Language, TypeQuestSave } from '../types';

export interface WorldFinishPayload {
  score: number;
  accuracy: number;
  wpm: number;
  maxCombo: number;
  completed: boolean;
}

interface WorldGameProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

interface FallingLetter {
  id: number;
  char: string;
  x: number;
  y: number;
  speed: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function LetterRainGame({ save, lang, onKeyAttempt, onFinish, onBack }: WorldGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [hud, setHud] = useState({ score: 0, lives: 5, combo: 0, cleared: 0, target: 30, accuracy: 100 });
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);

  const stateRef = useRef({
    running: false,
    items: [] as FallingLetter[],
    particles: [] as Particle[],
    nextId: 1,
    spawnTimer: 0.4,
    score: 0,
    lives: 5,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    errors: 0,
    cleared: 0,
    target: 30,
    startTime: 0,
    lastHitTime: 0,
    flashMiss: 0,
  });

  const poolRef = useRef<string[]>([]);
  useEffect(() => {
    poolRef.current = buildUnlockedCharPool(save);
  }, [save]);

  const start = () => {
    const s = stateRef.current;
    s.running = true;
    s.items = [];
    s.particles = [];
    s.spawnTimer = 0.25;
    s.score = 0;
    s.lives = 5;
    s.combo = 0;
    s.maxCombo = 0;
    s.hits = 0;
    s.errors = 0;
    s.cleared = 0;
    s.startTime = performance.now();
    s.lastHitTime = performance.now();
    s.flashMiss = 0;
    setSummary(null);
    setHud({ score: 0, lives: 5, combo: 0, cleared: 0, target: 30, accuracy: 100 });
    setPhase('playing');
  };

  useEffect(() => {
    if (phase !== 'playing') return;

    const finishGame = (completed: boolean) => {
      const s = stateRef.current;
      if (!s.running) return;
      s.running = false;
      const elapsedSec = Math.max(1, (performance.now() - s.startTime) / 1000);
      const total = s.hits + s.errors;
      const accuracy = total > 0 ? Math.round((s.hits / total) * 1000) / 10 : 100;
      const wpm = Math.round((s.hits / 5) / (elapsedSec / 60));
      const payload: WorldFinishPayload = {
        score: s.score,
        accuracy,
        wpm,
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
      const s = stateRef.current;
      if (!s.running || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length !== 1) return;
      e.preventDefault();
      const ch = e.key.toLowerCase();

      // Match lowest falling letter with this char
      let matchIdx = -1;
      let maxY = -1;
      for (let i = 0; i < s.items.length; i++) {
        if (s.items[i].char === ch && s.items[i].y > maxY) {
          maxY = s.items[i].y;
          matchIdx = i;
        }
      }

      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - s.lastHitTime));

      if (matchIdx >= 0) {
        const hit = s.items[matchIdx];
        s.items.splice(matchIdx, 1);
        s.hits += 1;
        s.cleared += 1;
        s.combo += 1;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.score += 10 + Math.min(30, s.combo * 2);
        s.lastHitTime = now;
        onKeyAttempt(hit.char, ch, dt);
        tqAudio.keyHit(s.combo);

        for (let p = 0; p < 10; p++) {
          const ang = (Math.PI * 2 * p) / 10 + Math.random() * 0.4;
          const spd = 70 + Math.random() * 110;
          s.particles.push({
            x: hit.x,
            y: hit.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.42,
            color: hit.color,
          });
        }

        if (s.cleared >= s.target) {
          finishGame(true);
          return;
        }
      } else {
        s.errors += 1;
        s.combo = 0;
        s.flashMiss = 0.22;
        const lowest = s.items.reduce<FallingLetter | null>(
          (best, cur) => (!best || cur.y > best.y ? cur : best),
          null,
        );
        if (lowest) onKeyAttempt(lowest.char, ch, dt);
        tqAudio.keyMiss();
      }

      const total = s.hits + s.errors;
      setHud({
        score: s.score,
        lives: s.lives,
        combo: s.combo,
        cleared: s.cleared,
        target: s.target,
        accuracy: total > 0 ? Math.round((s.hits / total) * 1000) / 10 : 100,
      });
    };

    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const s = stateRef.current;

      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;

        if (s.running) {
          const ramp = 1 + (s.cleared / s.target) * 0.95;
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0 && s.items.length < 7) {
            const ch = pickAdaptiveChar(poolRef.current, save.keyStats);
            const finger = getFingerForChar(ch);
            s.items.push({
              id: s.nextId++,
              char: ch,
              x: 56 + Math.random() * (w - 112),
              y: -26,
              speed: (68 + Math.random() * 28) * ramp,
              color: FINGER_META[finger].colorHex,
            });
            s.spawnTimer = Math.max(0.55, 1.35 / ramp);
          }

          for (let i = s.items.length - 1; i >= 0; i--) {
            s.items[i].y += s.items[i].speed * dt;
            if (s.items[i].y >= h - 34) {
              s.items.splice(i, 1);
              s.lives -= 1;
              s.errors += 1;
              s.combo = 0;
              s.flashMiss = 0.28;
              tqAudio.keyMiss();
              const total = s.hits + s.errors;
              setHud({
                score: s.score,
                lives: Math.max(0, s.lives),
                combo: 0,
                cleared: s.cleared,
                target: s.target,
                accuracy: total > 0 ? Math.round((s.hits / total) * 1000) / 10 : 100,
              });
              if (s.lives <= 0) {
                finishGame(false);
                break;
              }
            }
          }

          for (let i = s.particles.length - 1; i >= 0; i--) {
            const p = s.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) s.particles.splice(i, 1);
          }
          if (s.flashMiss > 0) s.flashMiss = Math.max(0, s.flashMiss - dt);
        }

        // Draw dark slate arena
        ctx.fillStyle = s.flashMiss > 0 ? '#271217' : '#0B121B';
        ctx.fillRect(0, 0, w, h);

        // Subtle vertical guide grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let gx = 80; gx < w; gx += 80) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }

        // Ground line
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(0, h - 28, w, 28);
        ctx.fillStyle = '#10B981';
        ctx.fillRect(0, h - 29, w, 2);

        // Falling letters
        for (const item of s.items) {
          ctx.beginPath();
          ctx.arc(item.x, item.y, 24, 0, Math.PI * 2);
          ctx.fillStyle = '#131D29';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = item.color;
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 22px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.char.toUpperCase(), item.x, item.y + 1);
        }

        // Particles
        for (const p of s.particles) {
          ctx.globalAlpha = Math.max(0, p.life / 0.42);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (stateRef.current.running) {
        rafId = requestAnimationFrame(loop);
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, onFinish, onKeyAttempt, save.keyStats]);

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
              {lang === 'nl' ? 'Wereld 1 · Letterland' : 'World 1 · Letterland'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Letterregen' : 'Letter Rain'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span>{hud.cleared}/{hud.target}</span>
          <span className="text-amber-300">{hud.combo}×</span>
          <span className="text-emerald-400">{hud.accuracy}%</span>
          <span>{hud.score} pts</span>
          <span className="inline-flex items-center gap-1 text-rose-400">
            <Heart className="w-3.5 h-3.5 fill-rose-400" />
            {hud.lives}
          </span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-[#233040] bg-[#0B121B]">
        <canvas ref={canvasRef} width={920} height={420} className="w-full h-[360px] sm:h-[420px] block" />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#0B121B]/85 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Letterregen' : 'Letter Rain'}
            </h3>
            <p className="text-sm text-slate-300 max-w-md">
              {lang === 'nl'
                ? 'Raak 30 vallende letters voordat ze de grond raken. De cirkelkleur toont de juiste vinger. Lastige letters vallen automatisch vaker!'
                : 'Clear 30 falling letters before they hit the floor. Ring colors match each finger. Your weakest keys appear more often!'}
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
          <div className="absolute inset-0 bg-[#0B121B]/90 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className={`text-xs font-semibold ${summary.completed ? 'text-emerald-400' : 'text-amber-400'}`}>
              {summary.completed
                ? lang === 'nl' ? 'Wereld voltooid' : 'World cleared'
                : lang === 'nl' ? 'Probeer het nog een keer' : 'Try again'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">
              {summary.score} pts
            </h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM · {summary.maxCombo}× max combo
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
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 rounded-lg bg-[#1A2532] text-white text-sm cursor-pointer"
              >
                {lang === 'nl' ? 'Terug' : 'Back'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
