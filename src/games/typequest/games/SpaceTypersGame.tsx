import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Shield } from 'lucide-react';
import { tqAudio } from '../audio';
import { LONG_WORDS, MEDIUM_WORDS, SIMPLE_WORDS } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface SpaceTypersProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

interface EnemyShip {
  id: number;
  word: string;
  progress: number; // number of typed chars
  x: number;
  y: number;
  speed: number;
  isBoss: boolean;
}

interface LaserBolt {
  x: number;
  y: number;
  tx: number;
  ty: number;
  life: number;
}

interface Blast {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function SpaceTypersGame({ lang, onKeyAttempt, onFinish, onBack }: SpaceTypersProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [hud, setHud] = useState({ score: 0, shields: 4, destroyed: 0, wave: 1 });
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);

  const starsRef = useRef<{ x: number; y: number; r: number }[]>(
    Array.from({ length: 65 }, () => ({
      x: Math.random() * 920,
      y: Math.random() * 420,
      r: 0.8 + Math.random() * 1.4,
    })),
  );

  const sRef = useRef({
    running: false,
    ships: [] as EnemyShip[],
    lasers: [] as LaserBolt[],
    blasts: [] as Blast[],
    lockedId: null as number | null,
    nextId: 1,
    spawnTimer: 0.3,
    score: 0,
    shields: 4,
    destroyed: 0,
    target: 14,
    bossSpawned: false,
    bossCleared: false,
    hits: 0,
    errors: 0,
    combo: 0,
    maxCombo: 0,
    startTime: 0,
    lastKeyAt: 0,
  });

  const start = () => {
    const s = sRef.current;
    s.running = true;
    s.ships = [];
    s.lasers = [];
    s.blasts = [];
    s.lockedId = null;
    s.spawnTimer = 0.2;
    s.score = 0;
    s.shields = 4;
    s.destroyed = 0;
    s.bossSpawned = false;
    s.bossCleared = false;
    s.hits = 0;
    s.errors = 0;
    s.combo = 0;
    s.maxCombo = 0;
    s.startTime = performance.now();
    s.lastKeyAt = performance.now();
    setSummary(null);
    setHud({ score: 0, shields: 4, destroyed: 0, wave: 1 });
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

    const spawnShip = (w: number, boss = false) => {
      const s = sRef.current;
      const pool = boss
        ? LONG_WORDS[lang]
        : s.destroyed < 6
          ? SIMPLE_WORDS[lang]
          : MEDIUM_WORDS[lang];
      const word = pool[Math.floor(Math.random() * pool.length)];
      s.ships.push({
        id: s.nextId++,
        word,
        progress: 0,
        x: boss ? w / 2 : 95 + Math.random() * (w - 190),
        y: -28,
        speed: boss ? 21 : 28 + Math.min(24, s.destroyed * 1.4),
        isBoss: boss,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const s = sRef.current;
      if (!s.running || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        s.lockedId = null;
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();
      const ch = e.key.toLowerCase();
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - s.lastKeyAt));
      s.lastKeyAt = now;

      let targetShip = s.ships.find((sh) => sh.id === s.lockedId) ?? null;
      if (!targetShip) {
        // Lock onto closest matching ship
        const candidates = s.ships
          .filter((sh) => sh.word[sh.progress]?.toLowerCase() === ch)
          .sort((a, b) => b.y - a.y);
        targetShip = candidates[0] ?? null;
        if (targetShip) s.lockedId = targetShip.id;
      }

      if (targetShip && targetShip.word[targetShip.progress]?.toLowerCase() === ch) {
        const expected = targetShip.word[targetShip.progress];
        targetShip.progress += 1;
        s.hits += 1;
        s.combo += 1;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        onKeyAttempt(expected, ch, dt);
        tqAudio.laser();

        s.lasers.push({ x: 460, y: 386, tx: targetShip.x, ty: targetShip.y + 8, life: 0.14 });

        if (targetShip.progress >= targetShip.word.length) {
          tqAudio.explosion();
          for (let p = 0; p < (targetShip.isBoss ? 28 : 14); p++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 140;
            s.blasts.push({
              x: targetShip.x,
              y: targetShip.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.5,
              color: targetShip.isBoss ? '#F59E0B' : '#38BDF8',
            });
          }
          const idx = s.ships.indexOf(targetShip);
          s.ships.splice(idx, 1);
          s.lockedId = null;
          s.destroyed += 1;
          s.score += targetShip.word.length * (targetShip.isBoss ? 30 : 12);

          if (targetShip.isBoss) {
            s.bossCleared = true;
            finish(true);
            return;
          }
        }
      } else {
        s.errors += 1;
        s.combo = 0;
        const fallback = targetShip ?? s.ships[0];
        if (fallback) onKeyAttempt(fallback.word[fallback.progress] ?? 'a', ch, dt);
        tqAudio.keyMiss();
      }

      setHud({
        score: s.score,
        shields: s.shields,
        destroyed: s.destroyed,
        wave: s.bossSpawned ? 2 : 1,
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
      const s = sRef.current;

      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        if (s.running) {
          if (s.destroyed >= s.target && !s.bossSpawned) {
            s.bossSpawned = true;
            spawnShip(w, true);
          } else if (!s.bossSpawned) {
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0 && s.ships.length < 4) {
              spawnShip(w, false);
              s.spawnTimer = 1.9;
            }
          }

          for (let i = s.ships.length - 1; i >= 0; i--) {
            const sh = s.ships[i];
            sh.y += sh.speed * dt;
            if (sh.y >= h - 42) {
              s.ships.splice(i, 1);
              if (s.lockedId === sh.id) s.lockedId = null;
              s.shields -= sh.isBoss ? 2 : 1;
              s.combo = 0;
              tqAudio.explosion();
              setHud({
                score: s.score,
                shields: Math.max(0, s.shields),
                destroyed: s.destroyed,
                wave: s.bossSpawned ? 2 : 1,
              });
              if (s.shields <= 0) {
                finish(false);
                break;
              }
              if (sh.isBoss) {
                spawnShip(w, true);
              }
            }
          }

          for (let i = s.lasers.length - 1; i >= 0; i--) {
            s.lasers[i].life -= dt;
            if (s.lasers[i].life <= 0) s.lasers.splice(i, 1);
          }
          for (let i = s.blasts.length - 1; i >= 0; i--) {
            const b = s.blasts[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.life -= dt;
            if (b.life <= 0) s.blasts.splice(i, 1);
          }
        }

        // Deep space backdrop
        ctx.fillStyle = '#070D18';
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = '#CBD5E1';
        for (const st of starsRef.current) {
          ctx.globalAlpha = 0.35 + (st.r / 2.2) * 0.5;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Planet defense horizon
        ctx.fillStyle = '#0E243B';
        ctx.beginPath();
        ctx.ellipse(w / 2, h + 150, 560, 190, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Player defender ship
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(w / 2, h - 54);
        ctx.lineTo(w / 2 - 18, h - 24);
        ctx.lineTo(w / 2 + 18, h - 24);
        ctx.closePath();
        ctx.fill();

        // Lasers
        for (const l of s.lasers) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(l.x, l.y);
          ctx.lineTo(l.tx, l.ty);
          ctx.stroke();
        }

        // Enemy ships
        for (const sh of s.ships) {
          const isLocked = sh.id === s.lockedId;
          // Ship hull
          ctx.fillStyle = sh.isBoss ? '#7C2D12' : isLocked ? '#0C4A6E' : '#1E293B';
          ctx.strokeStyle = sh.isBoss ? '#F59E0B' : isLocked ? '#38BDF8' : '#64748B';
          ctx.lineWidth = isLocked || sh.isBoss ? 2.5 : 1.5;
          const bw = sh.isBoss ? 48 : 26;
          const bh = sh.isBoss ? 24 : 16;
          ctx.beginPath();
          ctx.moveTo(sh.x, sh.y + bh);
          ctx.lineTo(sh.x - bw, sh.y - bh / 2);
          ctx.lineTo(sh.x + bw, sh.y - bh / 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Word label plate
          ctx.font = sh.isBoss ? '700 18px "JetBrains Mono", monospace' : '700 15px "JetBrains Mono", monospace';
          const tw = ctx.measureText(sh.word).width;
          ctx.fillStyle = 'rgba(7, 13, 24, 0.9)';
          ctx.fillRect(sh.x - tw / 2 - 8, sh.y - bh - 20, tw + 16, 24);
          const donePart = sh.word.slice(0, sh.progress);
          const restPart = sh.word.slice(sh.progress);
          const doneW = ctx.measureText(donePart).width;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#34D399';
          ctx.fillText(donePart, sh.x - tw / 2, sh.y - bh - 8);
          ctx.fillStyle = sh.isBoss ? '#FCD34D' : '#F8FAFC';
          ctx.fillText(restPart, sh.x - tw / 2 + doneW, sh.y - bh - 8);
        }

        // Explosions
        for (const b of s.blasts) {
          ctx.globalAlpha = Math.max(0, b.life / 0.5);
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x - 3, b.y - 3, 6, 6);
        }
        ctx.globalAlpha = 1;
      }

      if (sRef.current.running) rafId = requestAnimationFrame(loop);
    };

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
            <div className="text-[11px] text-sky-400">
              {lang === 'nl' ? 'Wereld 3 · Ruimtemissie' : 'World 3 · Space Mission'}
            </div>
            <h2 className="text-lg font-semibold text-white">Space Typers</h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span>{hud.destroyed}/14 {hud.wave === 2 ? '· BOSS' : ''}</span>
          <span>{hud.score} pts</span>
          <span className="inline-flex items-center gap-1 text-sky-300">
            <Shield className="w-3.5 h-3.5" />
            {hud.shields}
          </span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-[#233040] bg-[#070D18]">
        <canvas ref={canvasRef} width={920} height={420} className="w-full h-[360px] sm:h-[420px] block" />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#070D18]/85 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <h3 className="text-2xl font-semibold text-white">Space Typers</h3>
            <p className="text-sm text-slate-300 max-w-md">
              {lang === 'nl'
                ? 'Schiet 14 vijandelijke woordschepen neer en versla daarna het vlaggenschip om je planeet te beschermen!'
                : 'Destroy 14 incoming word ships, then shatter the flagship boss to defend the planet!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start missie' : 'Start mission'}
            </button>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="absolute inset-0 bg-[#070D18]/92 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className={`text-xs font-semibold ${summary.completed ? 'text-emerald-400' : 'text-amber-400'}`}>
              {summary.completed
                ? lang === 'nl' ? 'Planeet gered' : 'Planet saved'
                : lang === 'nl' ? 'Schilden doorbroken' : 'Shields breached'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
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
