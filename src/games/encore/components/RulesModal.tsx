import { Bomb, Diamond, Dices, Flame, Heart, HelpCircle, Lock, Sparkles, Star, Trophy, X } from 'lucide-react';
import { POWER_DIE_FACES, POWER_DIE_META } from '../config/levels';
import type { EncoreRuleset } from '../types';
import { PowerDieIcon } from './EncoreIcons';

interface EncoreRulesModalProps {
  activeRuleset: EncoreRuleset;
  onClose: () => void;
}

export function EncoreRulesModal({ activeRuleset, onClose }: EncoreRulesModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl shadow-2xl text-[#1E2420]">
        <div className="sticky top-0 flex items-center justify-between px-5 py-4 bg-[#1A1C1E] text-[#FAF6EC] border-b border-[#3C4146] z-10">
          <div>
            <h2 className="font-display text-xl font-bold leading-none">
              CrossQuest — Spelregels
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              9 levels · Power Die vanaf Level 1 · Treasure Hunt & Combo Multiplier
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-sm leading-relaxed">
          {/* Power Die (ALL LEVELS) */}
          <section className="rounded-xl p-4 border bg-violet-50 border-violet-300">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-violet-950">
                Power Die (vanaf Level 1!)
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-violet-200 text-violet-950">
                2 kleur · 2 aantal · 1 Power Die
              </span>
            </div>
            <p className="text-xs text-[#343B37] mb-2.5">
              De Power Die is de <strong>3e keuze-optie</strong>. De actieve speler kiest als eerste; overige spelers kiezen uit de overgebleven opties. Met de Power Die mag je elke kleur vakje kiezen!
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {POWER_DIE_FACES.map((face) => (
                <div key={face} className="flex items-center gap-2.5 bg-white/90 rounded-lg p-2 border border-violet-200">
                  <PowerDieIcon face={face} size="sm" />
                  <div className="leading-snug">
                    <div className="font-bold text-slate-900">{POWER_DIE_META[face].name}</div>
                    <div className="text-[11px] text-slate-600">{POWER_DIE_META[face].detailRule}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* L1-2 Classic */}
          <section
            className={`rounded-xl p-4 border ${
              activeRuleset === 'classic'
                ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
                : 'bg-white border-[#DFD5C2]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-[#0F4C35]">
                Levels 1–2 · CrossQuest 1 (Klassiek)
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                Power Die + 8 Jokers
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#343B37] list-disc pl-4">
              <li>
                <strong>Start:</strong> Je eerste zet moet minstens één vakje in de rode middenkolom <strong>H</strong> bevatten.
              </li>
              <li>
                <strong>Aansluiting:</strong> Elke volgende normale zet vormt één orthogonaal verbonden blok van dezelfde kleur en grenst aan een bestaand kruisje.
              </li>
              <li>
                <strong>Jokers:</strong> Je hebt 8 jokers. Een joker-dobbelsteen (<code>X</code> of <code>?</code>) kost 1 joker. Ongebruikte jokers leveren elk <strong>+1 pt</strong> op.
              </li>
              <li>
                <strong>Puntentelling:</strong> Volle kolommen (1e speler hoger), volle kleuren (5 / 3 pt), jokers (+1 pt), lege sterren (<strong>−2 pt</strong>). Einde zodra iemand 2 kleuren voltooit.
              </li>
            </ul>
          </section>

          {/* L3-4 CrossQuest 2 */}
          <section
            className={`rounded-xl p-4 border ${
              activeRuleset === 'keeropkeer2'
                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                : 'bg-white border-[#DFD5C2]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-amber-900">
                Levels 3–4 · CrossQuest 2 (Speciale Steen)
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-950">
                Extra speciale steen
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#343B37] mb-2">
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Bomb className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span><strong>Bom (2×2):</strong> Streep tot 4 vakjes in een 2×2 blok af.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Heart className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span><strong>Hart:</strong> Verhoogt je hartenspoor (max 5) voor extra kolompunten.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Star className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span><strong>2 Sterren:</strong> Kruis tot 2 aangrenzende stervakjes af.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Dices className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span><strong>3 op een rij / Kleurblok:</strong> 3 vakjes in 1 rij of een heel kleurblok.</span>
              </div>
            </div>
            <p className="text-xs text-[#343B37]">
              <strong>Rijbonussen (P–V):</strong> Een volle rij levert direct +5 pt op + eerste-spelerbonus.
            </p>
          </section>

          {/* L5-7 CrossQuest 3 */}
          <section
            className={`rounded-xl p-4 border ${
              activeRuleset === 'keeropkeer3'
                ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                : 'bg-white border-[#DFD5C2]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-sky-950">
                Levels 5–7 · CrossQuest 3 (X-Fiches)
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-950">
                Doel: 0 X
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#343B37] list-disc pl-4">
              <li>Speel als eerste al je <strong>10 gedekte X-fiches</strong> weg via kolommen, kleuren, diamanten en passpoor.</li>
              <li className="flex items-start gap-1.5">
                <Diamond className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                <span><strong>Diamanten &amp; Kruispunten I/II/III:</strong> extra bonussen en X-verwijderingen.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                <span><strong>Joker-progressie:</strong> start met 2 beschikbare en 6 vergrendelde jokers.</span>
              </li>
            </ul>
          </section>

          {/* L8-9 Treasure Hunt & Combo */}
          <section
            className={`rounded-xl p-4 border ${
              activeRuleset === 'treasure'
                ? 'bg-orange-50 border-amber-500 ring-1 ring-amber-400'
                : 'bg-white border-[#DFD5C2]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-amber-950 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-600" />
                Levels 8–9 · Treasure Hunt &amp; Combo/Mystery
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                Chain Reactions!
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#343B37] list-disc pl-4">
              <li>
                <strong>Schatkisten:</strong> 3× Brons (+10 pt, kolommen G–I), 2× Zilver (+25 pt, B/N), 1× Goud (+50 pt, buitenste kolom), 1× Magisch (+2 gratis jokers, andere buitenste kolom). <strong>3 verschillende schatten = +100 bonuspunten!</strong>
              </li>
              <li>
                <strong>Vergrendelregel:</strong> Een schat of mysterie-vakje kan alleen worden geclaimd als niemand die kolom in een eerdere beurt heeft volgemaakt.
              </li>
              <li>
                <strong>Explosies (2×) &amp; Bonus Jokers (2×):</strong> Voltooi een kolom met een explosie om tot <strong>3 vakjes</strong> in aangrenzende kolommen aan te kruisen. Een bonusjoker (<code>J+</code>) geeft direct 1 vrij kruisje overal!
              </li>
              <li>
                <strong>Chain Reactions:</strong> Ketenreacties (kolom → explosie → rij → joker → kleur) leveren <strong>+10, +25, +50</strong> extra bonuspunten op!
              </li>
              <li>
                <strong>Rijen &amp; Kleuren:</strong> Elke volle rij geeft punten (<strong>5 / 3 pt</strong>) en elke volle kleur geeft <strong>10 / 6 pt</strong>!
              </li>
              <li className="flex items-start gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                <span><strong>Level 9 Combo Multiplier:</strong> opeenvolgende beurten met ≥1 voltooide rij/kolom/kleur/schat geven <strong>×1.2 (2), ×1.5 (3), ×2 (4), ×3 (5+)</strong> over de bonuspunten van die beurt!</span>
              </li>
              <li className="flex items-start gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                <span><strong>Level 9 Mysterie-vakjes (4×):</strong> onthult gratis joker, +5 pt, +10 pt of extra vrij kruisje (mits kolom nog open is).</span>
              </li>
            </ul>
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-sm font-semibold cursor-pointer"
            >
              Begrepen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
