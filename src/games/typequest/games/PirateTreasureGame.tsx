import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, RotateCcw, Unlock } from 'lucide-react';
import { tqAudio } from '../audio';
import { PIRATE_SENTENCES } from '../data/wordBanks';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface PirateProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

export function PirateTreasureGame({ lang, onKeyAttempt, onFinish, onBack }: PirateProps) {
  const vaults = PIRATE_SENTENCES[lang];
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [vaultIdx, setVaultIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);

  const currentVault = vaults[vaultIdx] ?? vaults[0];

  const start = () => {
    setVaultIdx(0);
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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = currentVault.text[cursor];
      if (!expected) return;

      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key === expected) {
        tqAudio.keyHit(stats.combo + 1);
        setWrongFlash(false);
        const nextHits = stats.hits + 1;
        const nextCombo = stats.combo + 1;
        const nextMaxCombo = Math.max(stats.maxCombo, nextCombo);
        setStats({ hits: nextHits, errors: stats.errors, combo: nextCombo, maxCombo: nextMaxCombo });

        if (cursor + 1 >= currentVault.text.length) {
          tqAudio.passFanfare();
          if (vaultIdx + 1 >= vaults.length) {
            const elapsedSec = Math.max(1, (now - startRef.current) / 1000);
            const total = nextHits + stats.errors;
            const acc = Math.round((nextHits / Math.max(1, total)) * 1000) / 10;
            const payload: WorldFinishPayload = {
              score: Math.round(acc * 12 + nextHits * 4),
              accuracy: acc,
              wpm: Math.round((nextHits / 5) / (elapsedSec / 60)),
              maxCombo: nextMaxCombo,
              completed: acc >= 92,
            };
            setSummary(payload);
            setPhase('done');
            onFinish(payload);
          } else {
            setVaultIdx(vaultIdx + 1);
            setCursor(0);
          }
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        setStats((prev) => ({ ...prev, errors: prev.errors + 1, combo: 0 }));
        window.setTimeout(() => setWrongFlash(false), 200);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, cursor, vaultIdx, currentVault, vaults.length, stats, onKeyAttempt, onFinish]);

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
            <div className="text-[11px] text-amber-400">
              {lang === 'nl' ? 'Wereld 4 · Pirateneiland' : 'World 4 · Pirate Island'}
            </div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'nl' ? 'Piratenschat' : 'Pirate Treasure'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-200">
          <span className="inline-flex items-center gap-1 text-amber-300">
            <KeyRound className="w-3.5 h-3.5" />
            {vaultIdx}/{vaults.length}
          </span>
          <span className={accuracy >= 92 ? 'text-emerald-400' : 'text-amber-300'}>{accuracy}%</span>
        </div>
      </div>

      {/* Treasure trail */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {vaults.map((v, idx) => {
          const unlocked = idx < vaultIdx || phase === 'done';
          const active = idx === vaultIdx && phase === 'playing';
          return (
            <div
              key={v.title}
              className={`rounded-lg border p-3 text-xs flex items-center gap-2.5 ${
                unlocked
                  ? 'bg-[#1B1A10] border-amber-400/60 text-amber-200'
                  : active
                    ? 'bg-[#15202D] border-amber-400 text-white'
                    : 'bg-[#101720] border-[#1F2C3B] text-slate-500'
              }`}
            >
              {unlocked ? <Unlock className="w-4 h-4 text-amber-400 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
              <span className="truncate font-medium">{v.title}</span>
            </div>
          );
        })}
      </div>

      <div className="relative rounded-xl border border-[#233040] bg-[#13181E] p-6 sm:p-8 min-h-[260px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-md mx-auto">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Ontcijfer de 4 schatkamers' : 'Decode the 4 island vaults'}
            </h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Typ alle vier complete zinnen inclusief hoofdletters en leestekens. Haal minimaal 92% nauwkeurigheid om de schat vrij te spelen.'
                : 'Type all four complete sentences including capitals and punctuation. Hold at least 92% accuracy to unlock the treasure.'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Open eerste slot' : 'Unlock first vault'}
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <div className="space-y-4">
            <div className="text-xs font-medium text-amber-300">
              {lang === 'nl' ? `Slot ${vaultIdx + 1}:` : `Vault ${vaultIdx + 1}:`} {currentVault.title}
            </div>
            <p className="font-mono text-xl sm:text-2xl leading-[1.9] tracking-wide select-none break-words">
              {currentVault.text.split('').map((ch, idx) => {
                if (idx === cursor) {
                  return (
                    <span
                      key={idx}
                      className={`inline-block min-w-[0.6ch] text-center rounded px-0.5 ${
                        wrongFlash ? 'bg-red-500 text-white' : 'bg-amber-400 text-slate-950 font-semibold'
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
            <div className={`text-xs font-semibold ${summary.completed ? 'text-amber-300' : 'text-rose-400'}`}>
              {summary.completed
                ? lang === 'nl' ? 'Alle schatkisten geopend!' : 'All treasure vaults unlocked!'
                : lang === 'nl' ? 'Te veel fouten — probeer nog eens' : 'Too many slips — try again'}
            </div>
            <h3 className="text-3xl font-mono font-semibold text-white tabular-nums">{summary.score} pts</h3>
            <p className="text-sm text-slate-300 tabular-nums">
              {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'} · {summary.wpm} WPM
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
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
