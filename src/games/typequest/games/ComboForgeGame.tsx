import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, Hammer, RotateCcw, Sparkles } from 'lucide-react';
import { tqAudio } from '../audio';
import { getWeakKeys } from '../learning/adaptiveEngine';
import type { ForgedGear, GearQuality, Language, TypeQuestSave } from '../types';
import type { WorldFinishPayload } from './LetterRainGame';

interface ComboForgeProps {
  save: TypeQuestSave;
  lang: Language;
  onKeyAttempt: (targetChar: string, typedChar: string, elapsedMs: number) => void;
  onFinish: (payload: WorldFinishPayload & { gear: ForgedGear }) => void;
  onBack: () => void;
}

const WEAPON_TEMPLATES: { name: { nl: string; en: string }; effectHex: string }[] = [
  { name: { nl: 'Smaragd Kling', en: 'Emerald Blade' }, effectHex: '#10B981' },
  { name: { nl: 'Gouden Vonk', en: 'Golden Spark' }, effectHex: '#F59E0B' },
  { name: { nl: 'Drakenvlam', en: 'Dragon Flare' }, effectHex: '#F97316' },
  { name: { nl: 'Obsidiaan Glans', en: 'Obsidian Gleam' }, effectHex: '#8B5CF6' },
];

function qualityFromAccuracy(acc: number): GearQuality {
  if (acc >= 98) return 'legendarisch';
  if (acc >= 94) return 'meesterwerk';
  if (acc >= 86) return 'versterkt';
  return 'ruig';
}

const QUALITY_LABELS: Record<GearQuality, { nl: string; en: string; color: string }> = {
  ruig: { nl: 'Ruig', en: 'Rough', color: '#94A3B8' },
  versterkt: { nl: 'Versterkt', en: 'Tempered', color: '#38BDF8' },
  meesterwerk: { nl: 'Meesterwerk', en: 'Masterwork', color: '#F59E0B' },
  legendarisch: { nl: 'Legendarisch', en: 'Legendary', color: '#10B981' },
};

export function ComboForgeGame({ save, lang, onKeyAttempt, onFinish, onBack }: ComboForgeProps) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [cursor, setCursor] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [hammerHit, setHammerHit] = useState(false);
  const [prompts, setPrompts] = useState<string[]>([]);
  const [summary, setSummary] = useState<(WorldFinishPayload & { gear: ForgedGear }) | null>(null);
  const [stats, setStats] = useState({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
  const startRef = useRef(0);
  const lastKeyRef = useRef(0);

  const stageNames = [
    lang === 'nl' ? '1. Metaal vormen (lettercombinaties)' : '1. Heat metal (key combos)',
    lang === 'nl' ? '2. Wapen smeden (woorden)' : '2. Forge blade (words)',
    lang === 'nl' ? '3. Betovering aanbrengen (zin)' : '3. Enchant weapon (sentence)',
  ];

  const start = () => {
    const weak = getWeakKeys(save.keyStats, 3).map((w) => w.key.toLowerCase());
    const a = weak[0] ?? 'r';
    const b = weak[1] ?? 't';
    const c = weak[2] ?? 'e';
    const built = [
      `${a}${b} ${b}${a} ${a}${c} ${c}${a} ${b}${c} ${c}${b}`,
      lang === 'nl' ? 'staal vuur aambeeld smid vonk' : 'steel fire anvil spark blade',
      lang === 'nl'
        ? 'Precisie smeedt elk stuk tot een stralend wapen.'
        : 'Precision tempers every edge into a glowing blade.',
    ];
    setPrompts(built);
    setStage(0);
    setCursor(0);
    setWrongFlash(false);
    setSummary(null);
    setStats({ hits: 0, errors: 0, combo: 0, maxCombo: 0 });
    startRef.current = performance.now();
    lastKeyRef.current = performance.now();
    setPhase('playing');
  };

  const currentPrompt = prompts[stage] ?? '';

  useEffect(() => {
    if (phase !== 'playing' || !currentPrompt) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length !== 1) return;
      e.preventDefault();

      const expected = currentPrompt[cursor];
      if (!expected) return;
      const now = performance.now();
      const dt = Math.min(2500, Math.max(40, now - lastKeyRef.current));
      lastKeyRef.current = now;
      onKeyAttempt(expected, e.key, dt);

      if (e.key === expected) {
        tqAudio.keyHit(stats.combo + 1);
        setHammerHit(true);
        window.setTimeout(() => setHammerHit(false), 110);
        setWrongFlash(false);
        const nextHits = stats.hits + 1;
        const nextCombo = stats.combo + 1;
        const nextMaxCombo = Math.max(stats.maxCombo, nextCombo);
        setStats({ hits: nextHits, errors: stats.errors, combo: nextCombo, maxCombo: nextMaxCombo });

        if (cursor + 1 >= currentPrompt.length) {
          tqAudio.explosion();
          if (stage < 2) {
            setStage((stage + 1) as 0 | 1 | 2);
            setCursor(0);
          } else {
            const elapsedSec = Math.max(1, (now - startRef.current) / 1000);
            const total = nextHits + stats.errors;
            const acc = Math.round((nextHits / Math.max(1, total)) * 1000) / 10;
            const quality = qualityFromAccuracy(acc);
            const tpl = WEAPON_TEMPLATES[save.forgedGear.length % WEAPON_TEMPLATES.length];
            const gear: ForgedGear = {
              id: `gear_${Date.now()}`,
              name: tpl.name,
              quality,
              accuracy: acc,
              effectHex: tpl.effectHex,
              createdAt: Date.now(),
            };
            const payload = {
              score: Math.round(acc * 18),
              accuracy: acc,
              wpm: Math.round((nextHits / 5) / (elapsedSec / 60)),
              maxCombo: nextMaxCombo,
              completed: true,
              gear,
            };
            tqAudio.passFanfare();
            setSummary(payload);
            setPhase('done');
            onFinish(payload);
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
  }, [phase, currentPrompt, cursor, stage, stats, save.forgedGear.length, onKeyAttempt, onFinish]);

  const total = stats.hits + stats.errors;
  const accuracy = total > 0 ? Math.round((stats.hits / total) * 1000) / 10 : 100;
  const liveQuality = qualityFromAccuracy(accuracy);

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
            <div className="text-[11px] text-orange-400">
              {lang === 'nl' ? 'Drakenkasteel · Werkplaats' : 'Dragon Castle · Workshop'}
            </div>
            <h2 className="text-lg font-semibold text-white">Combo Forge</h2>
          </div>
        </div>
        <div className="font-mono text-xs sm:text-sm tabular-nums text-slate-200">
          {accuracy.toFixed(1)}% · <span style={{ color: QUALITY_LABELS[liveQuality].color }}>{QUALITY_LABELS[liveQuality][lang]}</span>
        </div>
      </div>

      {/* Forge stage bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {stageNames.map((label, idx) => (
          <div
            key={label}
            className={`rounded-lg border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
              idx < stage || phase === 'done'
                ? 'bg-[#17211A] border-emerald-500/40 text-emerald-300'
                : idx === stage && phase === 'playing'
                  ? 'bg-[#261A10] border-orange-400 text-orange-200'
                  : 'bg-[#10161E] border-[#1F2B38] text-slate-500'
            }`}
          >
            {idx === 0 ? <Flame className="w-4 h-4 shrink-0" /> : idx === 1 ? <Hammer className="w-4 h-4 shrink-0" /> : <Sparkles className="w-4 h-4 shrink-0" />}
            <span>{label}</span>
          </div>
        ))}
      </div>

      <div className={`rounded-xl border border-orange-500/30 bg-[#17120E] p-6 sm:p-8 min-h-[230px] flex flex-col justify-center transition-transform duration-100 ${hammerHit ? 'scale-[0.99]' : ''}`}>
        {phase === 'ready' && (
          <div className="text-center space-y-4 max-w-lg mx-auto">
            <h3 className="text-2xl font-semibold text-white">
              {lang === 'nl' ? 'Smeed cosmetische uitrusting' : 'Forge cosmetic gear'}
            </h3>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Lettercombinaties vormen het metaal, woorden smeden het wapen en een korte zin betovert het. Je nauwkeurigheid — niet snelheid — bepaalt de kwaliteit (Ruig t/m Legendarisch)!'
                : 'Letter combos heat the metal, words forge the blade, and one sentence enchants it. Accuracy — never speed — decides quality (Rough to Legendary)!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-6 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              {lang === 'nl' ? 'Open smederij' : 'Start forging'}
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <div className="space-y-4 text-center">
            <div className="text-xs text-orange-300">{stageNames[stage]}</div>
            <p className="font-mono text-2xl sm:text-3xl leading-[1.8] tracking-wide select-none break-words">
              {currentPrompt.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className={
                    idx === cursor
                      ? wrongFlash
                        ? 'bg-red-500 text-white rounded px-0.5'
                        : 'bg-orange-400 text-slate-950 font-semibold rounded px-0.5'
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

        {phase === 'done' && summary && (
          <div className="text-center space-y-4">
            <div className="text-xs font-semibold" style={{ color: QUALITY_LABELS[summary.gear.quality].color }}>
              {QUALITY_LABELS[summary.gear.quality][lang]} · {summary.accuracy}% {lang === 'nl' ? 'nauwkeurig' : 'accuracy'}
            </div>
            <h3 className="text-3xl font-semibold text-white">{summary.gear.name[lang]}</h3>
            <p className="text-xs text-slate-400">
              {lang === 'nl'
                ? 'Toegevoegd aan je cosmetische uitrusting in het Coach-overzicht!'
                : 'Added to your cosmetic gear inside the Coach dashboard!'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {lang === 'nl' ? 'Opnieuw smeden' : 'Forge again'}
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
