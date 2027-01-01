import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, RotateCcw, Search } from 'lucide-react';
import { tqAudio } from '../audio';
import type { Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface DetectiveProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload) => void;
  onBack: () => void;
}

interface CaseLocation {
  id: string;
  name: string;
  password: string;
  statement: string;
  clue: string;
}

interface MysteryCase {
  title: string;
  intro: string;
  locations: CaseLocation[];
  suspects: { name: string; guilty: boolean; hint: string }[];
}

// Separate natural stories written directly in Dutch and English
const CASES: Record<Language, MysteryCase> = {
  nl: {
    title: 'Het Verdwenen Kompas',
    intro: 'Midden in de storm is het gouden kompas uit de haven verdwenen. Onderzoek drie locaties door wachtwoorden en verklaringen foutloos over te typen.',
    locations: [
      {
        id: 'pier',
        name: 'Oude Pier',
        password: 'Storm7',
        statement: 'Om kwart over tien zag ik een blauwe jas richting de vuurtoren rennen.',
        clue: 'Blauwe jas gezien om 22:15.',
      },
      {
        id: 'toren',
        name: 'Vuurtoren',
        password: 'Licht!',
        statement: 'Op de trap lag een stukje rode verf en een gebroken koperen sleutel.',
        clue: 'Rode verf & kapotte sleutel.',
      },
      {
        id: 'kade',
        name: 'Kadekelder',
        password: 'Kluis?',
        statement: 'De boot met rode streep vertrekt pas wanneer iemand de juiste code intoetst.',
        clue: 'Verdachte heeft een rode boot.',
      },
    ],
    suspects: [
      { name: 'Sander (havenmeester)', guilty: false, hint: 'Droeg vanavond een zwarte regenjas.' },
      { name: 'Mila (schilder)', guilty: true, hint: 'Blauwe jas, werkt met rode verf, eigenaar van de boot.' },
      { name: 'Bram (kok)', guilty: false, hint: 'Was de hele avond in de kombuis.' },
    ],
  },
  en: {
    title: 'The Missing Brass Compass',
    intro: 'During last night’s harbor storm, the captain’s brass compass vanished. Unlock three scenes with passwords and type witness notes to reveal the culprit.',
    locations: [
      {
        id: 'dock',
        name: 'North Pier',
        password: 'Tide7!',
        statement: 'Just past ten o’clock, someone in a navy coat sprinted past the lantern.',
        clue: 'Navy coat spotted after 10 PM.',
      },
      {
        id: 'light',
        name: 'Beacon Tower',
        password: 'Amber?',
        statement: 'I swept up fresh crimson paint flakes beside a snapped copper latch.',
        clue: 'Crimson paint & snapped latch.',
      },
      {
        id: 'cellar',
        name: 'Harbor Vault',
        password: 'Open9.',
        statement: 'Only the skiff with a crimson stripe sits unlocked behind the sea wall.',
        clue: 'Getaway skiff has crimson stripe.',
      },
    ],
    suspects: [
      { name: 'Owen (harbor clerk)', guilty: false, hint: 'Wore a gray wool jacket all evening.' },
      { name: 'Claire (boat painter)', guilty: true, hint: 'Navy coat, crimson paint, owns the striped skiff.' },
      { name: 'Sam (baker)', guilty: false, hint: 'Locked inside the bakery until sunrise.' },
    ],
  },
};

export function TypeDetectiveGame({ lang, onKeyAttempt, onFinish, onBack }: DetectiveProps) {
  const mystery = CASES[lang];
  const [phase, setPhase] = useState<'ready' | 'hub' | 'password' | 'statement' | 'solve' | 'done'>('ready');
  const [activeLocId, setActiveLocId] = useState<string | null>(null);
  const [solvedLocs, setSolvedLocs] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [suspectMsg, setSuspectMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<WorldFinishPayload | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);

  const activeLoc = mystery.locations.find((l) => l.id === activeLocId) ?? null;
  const activeText =
    phase === 'password'
      ? activeLoc?.password ?? ''
      : phase === 'statement'
        ? activeLoc?.statement ?? ''
        : '';

  const start = () => {
    setSolvedLocs([]);
    setActiveLocId(null);
    setCursor(0);
    setWrongFlash(false);
    setSuspectMsg(null);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('hub');
  };

  useEffect(() => {
    if (phase !== 'password' && phase !== 'statement') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = activeText[cursor];
      if (!expected) return;
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key === expected) {
        tqAudio.keyHit(stats.combo + 1);
        setWrongFlash(false);
        setStats((p) => ({
          hits: p.hits + 1,
          errors: p.errors,
          combo: p.combo + 1,
          maxCombo: Math.max(p.maxCombo, p.combo + 1),
        }));

        if (cursor + 1 >= activeText.length) {
          tqAudio.laser();
          if (phase === 'password') {
            setCursor(0);
            setPhase('statement');
          } else if (activeLoc) {
            const nextSolved = solvedLocs.includes(activeLoc.id)
              ? solvedLocs
              : [...solvedLocs, activeLoc.id];
            setSolvedLocs(nextSolved);
            setCursor(0);
            setPhase(nextSolved.length >= mystery.locations.length ? 'solve' : 'hub');
          }
        } else {
          setCursor(cursor + 1);
        }
      } else {
        tqAudio.keyMiss();
        setWrongFlash(true);
        setStats((p) => ({ ...p, errors: p.errors + 1, combo: 0 }));
        window.setTimeout(() => setWrongFlash(false), 200);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, activeText, cursor, activeLoc, solvedLocs, mystery.locations.length, stats.combo, onKeyAttempt]);

  const accuse = (guilty: boolean, name: string) => {
    if (guilty) {
      const elapsedSec = Math.max(1, (performance.now() - startRef.current) / 1000);
      const total = stats.hits + stats.errors;
      const acc = total > 0 ? Math.round((stats.hits / total) * 1000) / 10 : 100;
      const payload: WorldFinishPayload = {
        score: Math.round(acc * 16 + stats.hits * 4),
        accuracy: acc,
        wpm: Math.round((stats.hits / 5) / (elapsedSec / 60)),
        maxCombo: stats.maxCombo,
        completed: true,
      };
      tqAudio.passFanfare();
      setSummary(payload);
      setPhase('done');
      onFinish(payload);
    } else {
      tqAudio.keyMiss();
      setSuspectMsg(
        lang === 'nl'
          ? `${name} klopt niet met de aanwijzingen. Kijk nog eens goed naar de verzamelde clues!`
          : `${name} does not match the clues. Double-check the evidence!`,
      );
    }
  };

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
            <div className="text-[11px] text-amber-400">
              {lang === 'nl' ? 'Pirateneiland · Typedetective' : 'Pirate Island · Type Detective'}
            </div>
            <h2 className="text-lg font-semibold text-white">{mystery.title}</h2>
          </div>
        </div>
        <div className="font-mono text-xs sm:text-sm text-amber-300 tabular-nums">
          {solvedLocs.length}/{mystery.locations.length} {lang === 'nl' ? 'aanwijzingen' : 'clues'}
        </div>
      </div>

      <div className="rounded-xl border border-amber-500/30 bg-[#151410] p-6 min-h-[270px] flex flex-col justify-center">
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-lg mx-auto">
            <h3 className="text-2xl font-semibold text-white">{mystery.title}</h3>
            <p className="text-sm text-slate-300">{mystery.intro}</p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {lang === 'nl' ? 'Open dossier' : 'Open case file'}
            </button>
          </div>
        )}

        {phase === 'hub' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">
              {lang === 'nl' ? 'Kies een locatie om het wachtwoord en de getuigenverklaring te typen:' : 'Pick a location to unlock with its password and transcribe the witness clue:'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {mystery.locations.map((loc) => {
                const done = solvedLocs.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    disabled={done}
                    onClick={() => {
                      setActiveLocId(loc.id);
                      setCursor(0);
                      setPhase('password');
                    }}
                    className={`text-left rounded-lg border p-4 space-y-2 transition-colors ${
                      done
                        ? 'bg-[#131C16] border-emerald-500/40 text-emerald-300 cursor-default'
                        : 'bg-[#1E1C16] border-amber-500/35 hover:border-amber-400 text-white cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{loc.name}</span>
                      {done ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-400" />}
                    </div>
                    <p className="text-xs text-slate-300">
                      {done ? loc.clue : lang === 'nl' ? `Wachtwoord: ${loc.password}` : `Password: ${loc.password}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(phase === 'password' || phase === 'statement') && activeLoc && (
          <div className="space-y-4 text-center">
            <div className="text-xs text-amber-300 font-medium">
              {activeLoc.name} ·{' '}
              {phase === 'password'
                ? lang === 'nl' ? 'Voer toegangswachtwoord in' : 'Enter access password'
                : lang === 'nl' ? 'Typ de getuigenverklaring' : 'Type the witness statement'}
            </div>
            <p className="font-mono text-2xl leading-[1.85] select-none break-words">
              {activeText.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className={
                    idx === cursor
                      ? wrongFlash
                        ? 'bg-red-500 text-white rounded px-0.5'
                        : 'bg-amber-400 text-slate-950 font-semibold rounded px-0.5'
                      : idx < cursor
                        ? ch === ' '
                          ? 'text-slate-700'
                          : 'text-emerald-400'
                        : ch === ' '
                          ? 'text-slate-700'
                          : 'text-slate-300'
                  }
                >
                  {ch === ' ' ? (idx === cursor ? '\u00A0' : '·') : ch}
                </span>
              ))}
            </p>
          </div>
        )}

        {phase === 'solve' && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className="text-xl font-semibold text-white">
                {lang === 'nl' ? 'Wie is de dader?' : 'Who stole the compass?'}
              </h3>
              <ul className="text-xs text-amber-200/90 space-y-1">
                {mystery.locations.map((l) => (
                  <li key={l.id}>· {l.clue}</li>
                ))}
              </ul>
            </div>
            {suspectMsg && <p className="text-xs text-rose-300">{suspectMsg}</p>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {mystery.suspects.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => accuse(s.guilty, s.name)}
                  className="text-left rounded-lg border border-[#2C2A22] bg-[#1D1B16] hover:border-amber-400 p-4 space-y-1 cursor-pointer"
                >
                  <div className="text-sm font-semibold text-white">{s.name}</div>
                  <div className="text-xs text-slate-400">{s.hint}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className="text-xs font-semibold text-emerald-400">
              {lang === 'nl' ? 'Zaak opgelost!' : 'Case closed!'}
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
