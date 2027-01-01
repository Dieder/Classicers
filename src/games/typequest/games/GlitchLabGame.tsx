import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { tqAudio } from '../audio';
import { generateLearnedCode } from '../learning/adaptiveEngine';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface GlitchLabProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

type StageKind = 'link' | 'memory' | 'glitch' | 'vault';

interface ChallengeStep {
  kind: StageKind;
  target: string;
  glitchedDisplay?: string;
  label: string;
}

function makeSwapGlitch(code: string): string {
  if (code.length < 2) return code;
  const arr = code.split('');
  const i = Math.min(arr.length - 2, Math.max(0, Math.floor(arr.length / 2) - 1));
  const tmp = arr[i];
  arr[i] = arr[i + 1];
  arr[i + 1] = tmp;
  return arr.join('');
}

export function GlitchLabGame({ save, lang, onKeyAttempt, onFinish, onBack }: GlitchLabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [steps, setSteps] = useState<ChallengeStep[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [vaultStreak, setVaultStreak] = useState(0);
  const [memoryVisible, setMemoryVisible] = useState(true);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [glitchBurst, setGlitchBurst] = useState(0);
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);
  const memTimerRef = useRef<number | null>(null);

  const buildSteps = (): ChallengeStep[] => {
    const c1 = generateLearnedCode(save, 5);
    const c2 = generateLearnedCode(save, 5);
    const c3 = generateLearnedCode(save, 6);
    const c4 = generateLearnedCode(save, 6);
    const v1 = generateLearnedCode(save, 5);
    const v2 = generateLearnedCode(save, 5);
    const v3 = generateLearnedCode(save, 6);
    return [
      {
        kind: 'link',
        target: c1,
        label: lang === 'nl' ? 'Verbinding 1 herstellen' : 'Repair Link 1',
      },
      {
        kind: 'memory',
        target: c2,
        label: lang === 'nl' ? 'Geheugencode onthouden' : 'Memory Sequence',
      },
      {
        kind: 'glitch',
        target: c3,
        glitchedDisplay: makeSwapGlitch(c3),
        label: lang === 'nl' ? 'Glitch corrigeren (omgedraaide tekens)' : 'Fix Glitch (swapped characters)',
      },
      {
        kind: 'glitch',
        target: c4,
        glitchedDisplay: makeSwapGlitch(c4),
        label: lang === 'nl' ? 'Glitch 2 herstellen' : 'Fix Glitch 2',
      },
      {
        kind: 'vault',
        target: v1,
        label: lang === 'nl' ? 'Eindkluis 1/3 (foutloos)' : 'Final Vault 1/3 (clean)',
      },
      {
        kind: 'vault',
        target: v2,
        label: lang === 'nl' ? 'Eindkluis 2/3 (foutloos)' : 'Final Vault 2/3 (clean)',
      },
      {
        kind: 'vault',
        target: v3,
        label: lang === 'nl' ? 'Eindkluis 3/3 (foutloos)' : 'Final Vault 3/3 (clean)',
      },
    ];
  };

  const current = steps[stepIdx];

  const scheduleMemoryHide = (step: ChallengeStep | undefined) => {
    if (memTimerRef.current) window.clearTimeout(memTimerRef.current);
    if (!step || step.kind !== 'memory') {
      setMemoryVisible(true);
      return;
    }
    setMemoryVisible(true);
    memTimerRef.current = window.setTimeout(() => setMemoryVisible(false), 2400);
  };

  const start = () => {
    const built = buildSteps();
    setSteps(built);
    setStepIdx(0);
    setCursor(0);
    setVaultStreak(0);
    setWrongFlash(false);
    setGlitchBurst(0);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    scheduleMemoryHide(built[0]);
    setPhase('playing');
  };

  useEffect(() => {
    return () => {
      if (memTimerRef.current) window.clearTimeout(memTimerRef.current);
    };
  }, []);

  // Animated futuristic circuit canvas
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const progress = steps.length > 0 ? stepIdx / steps.length : 0;
        const t = now * 0.001;

        ctx.fillStyle = glitchBurst > 0 ? '#1F0F16' : '#06110E';
        ctx.fillRect(0, 0, w, h);

        // Moving circuit scanlines
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.09)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < w; gx += 46) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        const scanY = ((t * 65) % h);
        const grad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
        grad.addColorStop(0, 'rgba(16,185,129,0)');
        grad.addColorStop(0.5, glitchBurst > 0 ? 'rgba(239,68,68,0.28)' : 'rgba(16,185,129,0.22)');
        grad.addColorStop(1, 'rgba(16,185,129,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, scanY - 18, w, 36);

        // Connection nodes
        const nodes = 7;
        for (let i = 0; i < nodes; i++) {
          const nx = 85 + (i * (w - 170)) / (nodes - 1);
          const ny = h / 2 + Math.sin(t * 1.4 + i * 0.9) * 14;
          const active = i < stepIdx;
          const isCur = i === stepIdx && phase === 'playing';
          if (i < nodes - 1) {
            const nx2 = 85 + ((i + 1) * (w - 170)) / (nodes - 1);
            const ny2 = h / 2 + Math.sin(t * 1.4 + (i + 1) * 0.9) * 14;
            ctx.strokeStyle = active ? '#10B981' : '#1E3A32';
            ctx.lineWidth = active ? 3 : 1.5;
            ctx.beginPath();
            ctx.moveTo(nx, ny);
            ctx.lineTo(nx2, ny2);
            ctx.stroke();
          }

          const jitterX = glitchBurst > 0 && isCur ? (Math.random() - 0.5) * 10 : 0;
          ctx.beginPath();
          ctx.arc(nx + jitterX, ny, isCur ? 13 : 9, 0, Math.PI * 2);
          ctx.fillStyle = active ? '#10B981' : isCur ? '#064E3B' : '#0F221C';
          ctx.fill();
          ctx.lineWidth = isCur ? 3 : 2;
          ctx.strokeStyle = active ? '#6EE7B7' : isCur ? '#34D399' : '#26473C';
          ctx.stroke();
        }

        // Bottom integrity bar
        ctx.fillStyle = '#0F221C';
        ctx.fillRect(24, h - 18, w - 48, 6);
        ctx.fillStyle = '#10B981';
        ctx.fillRect(24, h - 18, (w - 48) * progress, 6);
      }
      if (glitchBurst > 0) setGlitchBurst((g) => Math.max(0, g - 1));
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [stepIdx, steps.length, phase, glitchBurst]);

  useEffect(() => {
    if (phase !== 'playing' || !current) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = current.target[cursor];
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

        if (cursor + 1 >= current.target.length) {
          tqAudio.laser();
          const nextVault = current.kind === 'vault' ? vaultStreak + 1 : vaultStreak;
          setVaultStreak(nextVault);

          if (stepIdx + 1 >= steps.length) {
            const elapsedSec = Math.max(1, (now - startRef.current) / 1000);
            const total = nextHits + stats.errors;
            const acc = Math.round((nextHits / Math.max(1, total)) * 1000) / 10;
            const payload: WorldFinishPayload = {
              score: Math.round(acc * 14 + nextHits * 12),
              accuracy: acc,
              wpm: Math.round((nextHits / 5) / (elapsedSec / 60)),
              maxCombo: nextMaxCombo,
              completed: true,
            };
            tqAudio.passFanfare();
            setSummary(payload);
            setPhase('done');
            onFinish(payload);
          } else {
            const nextStep = steps[stepIdx + 1];
            setStepIdx(stepIdx + 1);
            setCursor(0);
            scheduleMemoryHide(nextStep);
          }
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        setGlitchBurst(8);
        setStats((prev) => ({ ...prev, errors: prev.errors + 1, combo: 0 }));
        // In final vault, a mistake resets the current vault code so clean streak matters!
        if (current.kind === 'vault') {
          setCursor(0);
          setVaultStreak(0);
          setStepIdx(steps.findIndex((st) => st.kind === 'vault'));
        }
        window.setTimeout(() => setWrongFlash(false), 220);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, current, cursor, stepIdx, steps, stats, vaultStreak, onKeyAttempt, onFinish]);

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
            <div className="text-[11px] text-emerald-400">
              {lang === 'nl' ? 'Optioneel · Glitch Lab' : 'Optional · Glitch Lab'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Hack de code' : 'Repair the system'}
            </h2>
          </div>
        </div>
        <div className="font-mono text-xs sm:text-sm text-slate-300 tabular-nums">
          {stepIdx}/{steps.length || 7} · {stats.combo}×
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-emerald-500/30 bg-[#06110E]">
        <canvas ref={canvasRef} width={920} height={150} className="w-full h-[150px] block" />
      </div>

      <div className="rounded-xl border border-[#233040] bg-[#0D161A] p-6 sm:p-8 min-h-[220px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-lg mx-auto">
            <h3 className="text-2xl font-semibold text-white">Glitch Lab</h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Alle codes gebruiken uitsluitend toetsen die je al hebt geleerd, met extra focus op zwakke letters. Herstel de verbinding, onthoud een code, fix twee letter-glitches en open de eindkluis met 3 foutloze codes!'
                : 'Every code uses only keys you have already learned, weighted toward weak keys. Repair a link, memorize a code, fix two letter glitches, and crack the final vault with 3 clean codes!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Start systeemherstel' : 'Start system repair'}
            </button>
          </div>
        )}

        {phase === 'playing' && current && (
          <div className="text-center space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
              {current.kind === 'vault' ? <Lock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              {current.label}
            </div>

            {current.kind === 'glitch' && current.glitchedDisplay && (
              <div className="text-xs text-rose-300 font-mono">
                {lang === 'nl' ? 'Defect signaal:' : 'Glitched signal:'}{' '}
                <span className="line-through opacity-80">{current.glitchedDisplay}</span>
                {'  →  '}
                <span className="text-emerald-300">{lang === 'nl' ? 'Corrigeer naar de juiste code' : 'Type the repaired code'}</span>
              </div>
            )}

            <div className="font-mono text-3xl sm:text-4xl tracking-[0.22em] select-none min-h-[3.2rem] flex items-center justify-center">
              {current.kind === 'memory' && !memoryVisible ? (
                <div className="flex items-center gap-3">
                  {current.target.split('').map((_, idx) => (
                    <span
                      key={idx}
                      className={`inline-block w-8 border-b-2 text-center ${
                        idx < cursor
                          ? 'border-emerald-400 text-emerald-300'
                          : idx === cursor
                            ? wrongFlash
                              ? 'border-red-500 text-red-400'
                              : 'border-emerald-300 text-white'
                            : 'border-slate-600 text-slate-600'
                      }`}
                    >
                      {idx < cursor ? current.target[idx] : '•'}
                    </span>
                  ))}
                </div>
              ) : (
                <div>
                  {current.target.split('').map((ch, idx) => (
                    <span
                      key={idx}
                      className={`inline-block px-1 rounded ${
                        idx === cursor
                          ? wrongFlash
                            ? 'bg-red-500 text-white'
                            : 'bg-emerald-500 text-slate-950 font-semibold'
                          : idx < cursor
                            ? 'text-emerald-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {current.kind === 'memory' && !memoryVisible && (
              <button
                type="button"
                onClick={() => scheduleMemoryHide(current)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-300 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                {lang === 'nl' ? 'Code kort opnieuw tonen' : 'Peek code briefly'}
              </button>
            )}
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className="text-xs font-semibold text-emerald-400">
              {lang === 'nl' ? 'Eindkluis geopend · Systeem hersteld!' : 'Final vault unlocked · System restored!'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Nieuwe hack' : 'Hack again'}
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
