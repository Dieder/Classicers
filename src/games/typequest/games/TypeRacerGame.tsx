import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flag, RotateCcw } from 'lucide-react';
import { tqAudio } from '../audio';
import { RACE_PASSAGES } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface RaceProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload & { circuitIdx: number; elapsedSec: number }) => void;
  onBack: () => void;
}

export function TypeRacerGame({ save, lang, onKeyAttempt, onFinish, onBack }: RaceProps) {
  const circuits = RACE_PASSAGES[lang];
  const [circuitIdx, setCircuitIdx] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [botProgress, setBotProgress] = useState([0, 0, 0]);
  const [summary, setSummary] = useState<(WorldFinishPayload & { place: number }) | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const [penaltySlow, setPenaltySlow] = useState(0);

  const passage = circuits[circuitIdx] ?? circuits[0];
  const ghostRecord = save.ghostRaces[circuitIdx];
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);
  const botRef = useRef([0, 0, 0]);
  const ghostPctRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerPctRef = useRef(0);

  useEffect(() => {
    playerPctRef.current = passage.text.length > 0 ? cursor / passage.text.length : 0;
  }, [cursor, passage.text.length]);

  const start = (nextIdx = circuitIdx) => {
    setCircuitIdx(nextIdx);
    setCursor(0);
    setWrongFlash(false);
    setPenaltySlow(0);
    botRef.current = [0, 0, 0];
    ghostPctRef.current = 0;
    setBotProgress([0, 0, 0]);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('playing');
  };

  // Animate AI racers, personal Ghost, & track canvas
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const botBaseWpm = [22 + circuitIdx * 6, 30 + circuitIdx * 7, 38 + circuitIdx * 7];

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      if (phase === 'playing') {
        const textLen = passage.text.length;
        for (let i = 0; i < 3; i++) {
          const charsPerSec = (botBaseWpm[i] * 5) / 60;
          const jitter = 0.85 + Math.sin(now * 0.002 + i * 2.1) * 0.15;
          botRef.current[i] = Math.min(1, botRef.current[i] + (charsPerSec * jitter * dt) / textLen);
        }
        if (ghostRecord && ghostRecord.elapsedSec > 0) {
          ghostPctRef.current = Math.min(1, (now - startRef.current) / (ghostRecord.elapsedSec * 1000));
        }
        setBotProgress([...botRef.current]);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#0E151C';
        ctx.fillRect(0, 0, w, h);

        const lanes = [
          { label: lang === 'nl' ? 'JIJ' : 'YOU', pct: playerPctRef.current, color: '#F97316', ghost: false },
          ...(ghostRecord
            ? [{ label: 'GHOST', pct: ghostPctRef.current, color: 'rgba(16, 185, 129, 0.55)', ghost: true }]
            : []),
          { label: 'AI-1', pct: botRef.current[0], color: '#38BDF8', ghost: false },
          { label: 'AI-2', pct: botRef.current[1], color: '#A855F7', ghost: false },
          { label: 'AI-3', pct: botRef.current[2], color: '#94A3B8', ghost: false },
        ];

        const trackStart = 76;
        const trackEnd = w - 46;
        const trackLen = trackEnd - trackStart;
        const laneStep = ghostRecord ? 30 : 36;

        // Finish line checkerboard
        for (let row = 0; row < 12; row++) {
          ctx.fillStyle = row % 2 === 0 ? '#FFFFFF' : '#1E293B';
          ctx.fillRect(trackEnd, 14 + row * 12, 8, 12);
        }

        lanes.forEach((lane, idx) => {
          const y = 24 + idx * laneStep;
          ctx.strokeStyle = 'rgba(148,163,184,0.16)';
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.moveTo(trackStart, y + laneStep / 2);
          ctx.lineTo(trackEnd, y + laneStep / 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = lane.ghost ? '#34D399' : idx === 0 ? '#FDBA74' : '#94A3B8';
          ctx.font = '600 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(lane.label, 14, y);

          // Car body
          const carX = trackStart + lane.pct * (trackLen - 28);
          ctx.fillStyle = lane.color;
          ctx.beginPath();
          ctx.roundRect(carX, y - 8, 28, 16, 5);
          ctx.fill();
          if (lane.ghost) {
            ctx.strokeStyle = '#6EE7B7';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(carX + 16, y - 5, 7, 10);
          }
        });
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [phase, circuitIdx, passage.text.length, lang, ghostRecord]);

  useEffect(() => {
    if (phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      if (Date.now() < penaltySlow) return;

      const expected = passage.text[cursor];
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

        if (cursor + 1 >= passage.text.length) {
          const elapsedSec = Math.max(1, (now - startRef.current) / 1000);
          const total = nextHits + stats.errors;
          const acc = Math.round((nextHits / Math.max(1, total)) * 1000) / 10;
          const wpm = Math.round((nextHits / 5) / (elapsedSec / 60));
          const aheadCount = botRef.current.filter((bp) => bp >= 1).length;
          const place = aheadCount + 1;
          const payload: WorldFinishPayload = {
            score: Math.max(100, (5 - place) * 250 + wpm * 10),
            accuracy: acc,
            wpm,
            maxCombo: nextMaxCombo,
            completed: place <= 2,
          };
          if (place === 1) tqAudio.passFanfare();
          else tqAudio.keyHit(8);
          setSummary({ ...payload, place });
          setPhase('done');
          onFinish({ ...payload, circuitIdx, elapsedSec });
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        setPenaltySlow(Date.now() + 260); // brief slowdown penalty on mistake!
        setStats((prev) => ({ ...prev, errors: prev.errors + 1, combo: 0 }));
        window.setTimeout(() => setWrongFlash(false), 260);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, cursor, passage.text, stats, penaltySlow, circuitIdx, onKeyAttempt, onFinish]);

  const placeNow = 1 + botProgress.filter((b) => b > cursor / Math.max(1, passage.text.length)).length;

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
            <div className="text-[11px] text-orange-400">
              {lang === 'nl' ? 'Wereld 5 · Racewereld' : 'World 5 · Race World'}
            </div>
            <h2 className="text-lg font-semibold text-white">TypeRacer · {passage.name}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {circuits.map((c, idx) => (
            <button
              key={c.name}
              type="button"
              onClick={() => start(idx)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                circuitIdx === idx
                  ? 'bg-orange-500 text-slate-950'
                  : 'bg-[#131B24] text-slate-300 border border-[#233040]'
              }`}
            >
              {idx + 1}
            </button>
          ))}
          <span className="ml-2 inline-flex items-center gap-1 text-sm font-mono text-white tabular-nums">
            <Flag className="w-3.5 h-3.5 text-orange-400" />
            P{placeNow}
          </span>
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-[#233040] bg-[#0E151C]">
        <canvas ref={canvasRef} width={920} height={172} className="w-full h-[172px] block" />
      </div>

      <div className="rounded-xl border border-[#233040] bg-[#131B24] p-6 min-h-[190px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-md mx-auto">
            <h3 className="text-2xl font-semibold text-white">{passage.name}</h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Race tegen 3 AI-tegenstanders. Elke goede letter geeft tempo; elke fout remt je auto kort af!'
                : 'Race three AI rivals. Every clean letter accelerates; typos briefly stall your car!'}
            </p>
            <button
              type="button"
              onClick={() => start(circuitIdx)}
              className="px-6 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start race' : 'Start race'}
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <p className="font-mono text-lg sm:text-xl leading-[1.9] select-none break-words">
            {passage.text.split('').map((ch, idx) => {
              if (idx === cursor) {
                return (
                  <span
                    key={idx}
                    className={`inline-block min-w-[0.6ch] text-center rounded px-0.5 ${
                      wrongFlash ? 'bg-red-500 text-white' : 'bg-orange-400 text-slate-950 font-semibold'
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
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-3">
            <div className="text-xs font-semibold text-orange-300">
              {lang === 'nl' ? `Gefinisht op plaats ${summary.place}` : `Finished P${summary.place}`}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">
              {summary.wpm} WPM
            </h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.score} pts
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => start(circuitIdx)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Opnieuw racen' : 'Race again'}
              </button>
              {circuitIdx < circuits.length - 1 && (
                <button
                  type="button"
                  onClick={() => start(circuitIdx + 1)}
                  className="px-4 py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {lang === 'nl' ? 'Volgend circuit' : 'Next circuit'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
