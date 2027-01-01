import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Shield, Users } from 'lucide-react';
import { tqAudio } from '../audio';
import { MEDIUM_WORDS, SIMPLE_WORDS } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface DuoDefenseProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

type DuoRole = 'striker' | 'shield';

export function DuoDefenseGame({ lang, onKeyAttempt, onFinish, onBack }: DuoDefenseProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [role, setRole] = useState<DuoRole>('striker');
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [sharedEnergy, setSharedEnergy] = useState(0);
  const [baseHp, setBaseHp] = useState(100);
  const [waveWord, setWaveWord] = useState('');
  const [cursor, setCursor] = useState(0);
  const [partnerWord, setPartnerWord] = useState('');
  const [partnerPct, setPartnerPct] = useState(0);
  const [bossTurn, setBossTurn] = useState<'none' | 'player' | 'partner'>('none');
  const [roundsCleared, setRoundsCleared] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);

  const pickWord = (hard = false) => {
    const pool = hard ? MEDIUM_WORDS[lang] : SIMPLE_WORDS[lang];
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const start = (chosenRole = role) => {
    setRole(chosenRole);
    setSharedEnergy(20);
    setBaseHp(100);
    setRoundsCleared(0);
    setBossTurn('none');
    setWaveWord(pickWord(false));
    setPartnerWord(pickWord(false));
    setPartnerPct(0);
    setCursor(0);
    setWrongFlash(false);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('playing');
  };

  // AI Partner co-op loop (friendly pacing — not a race!)
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (bossTurn === 'player') return;

      setPartnerPct((prev) => {
        const next = prev + (bossTurn === 'partner' ? 0.2 : 0.14);
        if (next >= 1) {
          if (bossTurn === 'partner') {
            tqAudio.laser();
            setSharedEnergy((e) => Math.min(100, e + 20));
            setRoundsCleared((r) => {
              const nr = r + 1;
              if (nr >= 8) {
                const elapsedSec = Math.max(1, (performance.now() - startRef.current) / 1000);
                const total = stats.hits + stats.errors;
                const payload: WorldFinishPayload = {
                  score: Math.round(stats.hits * 18 + 260),
                  accuracy: total > 0 ? Math.round((stats.hits / total) * 1000) / 10 : 100,
                  wpm: Math.round((stats.hits / 5) / (elapsedSec / 60)),
                  maxCombo: stats.maxCombo,
                  completed: true,
                };
                tqAudio.passFanfare();
                setSummary(payload);
                setPhase('done');
                onFinish(payload);
              } else {
                setBossTurn('player');
                setWaveWord(pickWord(true));
                setCursor(0);
              }
              return nr;
            });
          } else {
            // Partner contributes shield repair or enemy clear calmly
            if (role === 'striker') setBaseHp((h) => Math.min(100, h + 6));
            setSharedEnergy((e) => Math.min(100, e + 10));
            setPartnerWord(pickWord(false));
          }
          return 0;
        }
        return next;
      });
    }, 480);
    return () => window.clearInterval(id);
  }, [phase, bossTurn, role, stats, onFinish]);

  // Co-op canvas visual
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#070E1A';
        ctx.fillRect(0, 0, w, h);

        // Shared base dome
        const domeGlow = Math.max(0.2, sharedEnergy / 100);
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.35 + domeGlow * 0.5})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w / 2, h + 40, 120, Math.PI, Math.PI * 2);
        ctx.stroke();

        // Player & AI Partner ships
        const bob = Math.sin(now * 0.004) * 5;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.roundRect(w / 2 - 125, h - 58 + bob, 44, 22, 6);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(w / 2 + 81, h - 58 - bob, 44, 22, 6);
        ctx.fill();

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(lang === 'nl' ? 'JIJ' : 'YOU', w / 2 - 103, h - 22);
        ctx.fillText('AI-DUO', w / 2 + 103, h - 22);

        // Boss orb when active
        if (bossTurn !== 'none') {
          ctx.fillStyle = '#7C2D12';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(w / 2, 46, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [sharedEnergy, bossTurn, lang]);

  useEffect(() => {
    if (phase !== 'playing' || bossTurn === 'partner') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = waveWord[cursor];
      if (!expected) return;
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key.toLowerCase() === expected.toLowerCase()) {
        tqAudio.keyHit(stats.combo + 1);
        setWrongFlash(false);
        const nextHits = stats.hits + 1;
        const nextCombo = stats.combo + 1;
        const nextMaxCombo = Math.max(stats.maxCombo, nextCombo);
        setStats({ hits: nextHits, errors: stats.errors, combo: nextCombo, maxCombo: nextMaxCombo });

        if (cursor + 1 >= waveWord.length) {
          tqAudio.explosion();
          const nextRounds = roundsCleared + 1;
          setRoundsCleared(nextRounds);
          setSharedEnergy((e) => Math.min(100, e + 18));
          if (role === 'shield') setBaseHp((h) => Math.min(100, h + 10));

          if (nextRounds >= 8) {
            const elapsedSec = Math.max(1, (now - startRef.current) / 1000);
            const total = nextHits + stats.errors;
            const payload: WorldFinishPayload = {
              score: Math.round(nextHits * 18 + 260),
              accuracy: total > 0 ? Math.round((nextHits / total) * 1000) / 10 : 100,
              wpm: Math.round((nextHits / 5) / (elapsedSec / 60)),
              maxCombo: nextMaxCombo,
              completed: true,
            };
            tqAudio.passFanfare();
            setSummary(payload);
            setPhase('done');
            onFinish(payload);
          } else if (nextRounds >= 4) {
            setBossTurn('partner');
            setPartnerWord(pickWord(true));
            setPartnerPct(0);
            setCursor(0);
          } else {
            setWaveWord(pickWord(false));
            setCursor(0);
          }
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        setBaseHp((h) => Math.max(10, h - 5));
        setStats((prev) => ({ ...prev, errors: prev.errors + 1, combo: 0 }));
        window.setTimeout(() => setWrongFlash(false), 200);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, bossTurn, waveWord, cursor, roundsCleared, role, stats, onKeyAttempt, onFinish]);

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
            <div className="text-[11px] text-sky-400">
              {lang === 'nl' ? 'Ruimtemissie · Co-op variant' : 'Space Mission · Co-op'}
            </div>
            <h2 className="text-lg font-semibold text-white">Duo Defense</h2>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span>{roundsCleared}/8</span>
          <span className="inline-flex items-center gap-1 text-sky-300">
            <Shield className="w-3.5 h-3.5" />
            {baseHp}%
          </span>
          <span className="text-emerald-400">{sharedEnergy}% E</span>
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-sky-500/30 bg-[#070E1A]">
        <canvas ref={canvasRef} width={920} height={150} className="w-full h-[150px] block" />
      </div>

      <div className="rounded-xl border border-[#233040] bg-[#101824] p-6 min-h-[220px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-lg mx-auto">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Verdedig samen de basis' : 'Defend the base together'}
            </h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Samenwerken staat voorop: jij en je AI-partner vullen samen de energiemeter. Bij de boss typen jullie om de beurt een deel van de code!'
                : 'Cooperation over speed: you and your AI partner fill a shared energy bar, then trade alternating turns to break the boss!'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => start('striker')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <Users className="w-4 h-4" />
                {lang === 'nl' ? 'Speel als Schutter' : 'Play as Striker'}
              </button>
              <button
                type="button"
                onClick={() => start('shield')}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                {lang === 'nl' ? 'Speel als Schildbouwer' : 'Play as Shield Builder'}
              </button>
            </div>
          </div>
        )}

        {phase === 'playing' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="space-y-2 text-center">
              <div className="text-xs text-emerald-300 font-medium">
                {bossTurn === 'partner'
                  ? lang === 'nl' ? 'Wacht op beurt van AI-partner…' : 'AI partner taking boss turn…'
                  : role === 'striker'
                    ? lang === 'nl' ? 'Jouw doel (vijand uitschakelen)' : 'Your target (clear enemy)'
                    : lang === 'nl' ? 'Jouw doel (schild herstellen)' : 'Your target (rebuild shield)'}
              </div>
              {bossTurn !== 'partner' && (
                <div className="font-mono text-3xl font-semibold select-none">
                  {waveWord.split('').map((ch, idx) => (
                    <span
                      key={idx}
                      className={
                        idx === cursor
                          ? wrongFlash
                            ? 'bg-red-500 text-white rounded px-0.5'
                            : 'bg-emerald-500 text-slate-950 rounded px-0.5'
                          : idx < cursor
                            ? 'text-emerald-400'
                            : 'text-slate-300'
                      }
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-sky-500/25 bg-[#0A1320] p-4 space-y-2 text-center">
              <div className="text-xs text-sky-300">
                {lang === 'nl' ? 'AI-Partner actief' : 'AI Partner active'}
              </div>
              <div className="font-mono text-lg text-slate-200">{partnerWord}</div>
              <div className="h-2 rounded-full bg-[#070E1A] overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${Math.min(1, partnerPct)})` }}
                />
              </div>
            </div>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className="text-xs font-semibold text-sky-300">
              {lang === 'nl' ? 'Basis verdedigd door teamwerk!' : 'Base saved through teamwork!'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => start(role)}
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
