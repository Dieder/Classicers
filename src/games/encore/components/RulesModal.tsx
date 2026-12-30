import { Bomb, Diamond, Dices, Heart, Lock, Sparkles, Star, X } from 'lucide-react';
import type { EncoreRuleset } from '../types';

interface EncoreRulesModalProps {
  activeRuleset: EncoreRuleset;
  onClose: () => void;
}

export function EncoreRulesModal({ activeRuleset, onClose }: EncoreRulesModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl shadow-2xl text-[#1E2420]">
        <div className="sticky top-0 flex items-center justify-between px-5 py-4 bg-[#1A1C1E] text-[#FAF6EC] border-b border-[#3C4146]">
          <div>
            <h2 className="font-display text-xl font-bold leading-none">
              CrossQuest — Spelregels
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              7 levels · 3 opeenvolgende spelregelsystemen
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
                6 dobbelstenen
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#343B37] list-disc pl-4">
              <li>
                <strong>Start:</strong> Je eerste zet moet minstens één vakje in de rode middenkolom <strong>H</strong> bevatten.
              </li>
              <li>
                <strong>Aansluiting:</strong> Elke volgende zet vormt één orthogonaal verbonden blok van dezelfde kleur en grenst aan een bestaand kruisje (diagonaal telt niet).
              </li>
              <li>
                <strong>Eerste 3 ronden (multiplayer):</strong> Iedere speler mag kiezen uit alle 6 dobbelstenen. Daarna neemt de actieve speler eerst 1 kleur + 1 getal weg.
              </li>
              <li>
                <strong>Jokers (!):</strong> Je hebt 8 jokers. Een joker-dobbelsteen (<code>X</code> of <code>?</code>) kost 1 joker. Ongebruikte jokers leveren elk <strong>+1 pt</strong> op.
              </li>
              <li>
                <strong>Puntentelling:</strong> Volle kolommen (1e speler hogere score, anderen lagere), volle kleuren (5 / 3 pt), ongebruikte jokers (+1 pt), niet-afgestreepte sterren (<strong>−2 pt</strong> per ster). Einde zodra iemand 2 kleuren voltooit.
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
                7 dobbelstenen
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#343B37] mb-2">
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Bomb className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span><strong>Bom (2×2):</strong> Streep tot 4 vakjes in een 2×2 blok af, kleur en aansluiting tellen niet.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Heart className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span><strong>Hart:</strong> Verhoogt je hartenspoor (max 5). Elke nieuwe volle kolom krijgt extra hartpunten.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Star className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span><strong>2 Sterren:</strong> Kruis tot 2 aangrenzende stervakjes af.</span>
              </div>
              <div className="flex items-start gap-2 bg-white/80 rounded-lg p-2 border border-amber-200">
                <Dices className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span><strong>3 op een rij / Kleurblok:</strong> 3 vakjes in 1 rij (verschillende kleuren) of een heel aangrenzend kleurblok.</span>
              </div>
            </div>
            <p className="text-xs text-[#343B37]">
              <strong>Rijbonussen (P–V):</strong> Een volle rij levert direct +5 pt op. De eerste speler krijgt bovendien de rijbonus links naast de rij (Bom, Hart of extra Speciale Steen). Gouden dobbelstenen in het raster ontgrendelen extra speciale stenen.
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
                6 dobbelstenen · Doel: 0 X
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#343B37] list-disc pl-4">
              <li>
                <strong>Nieuw doel:</strong> Geen speciale steen of hartenspoor meer! Je wint door als eerste al je <strong>10 gedekte X-fiches</strong> weg te spelen. Elk verwijderd fiche onthult een bonus (joker, diamant, vrij kruisje, passpoor-stap of druk op de tegenstander).
              </li>
              <li>
                <strong>Passpoor:</strong> Voor de start worden 1 kleur- en 1 getalsdobbelsteen gegooid. Telkens als je past, tel je hoeveel dobbelstenen overeenkomen met dat duo en ga je zoveel stappen vooruit op het passpoor (met mijlpaalbonussen).
              </li>
              <li className="flex items-start gap-1.5">
                <Diamond className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                <span><strong>Diamanten:</strong> Kruis diamantvakjes af om het diamantenspoor te vullen en jokers, vrije kruisjes of X-verwijderingen te verdienen.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span><strong>Kruispunten I / II / III (L6–7):</strong> Kruis alle 4 omringende vakjes rond een gemarkeerd kruispunt af om de categoriebonus te verdienen.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                <span><strong>Joker-progressie:</strong> Je begint met slechts <strong>2 beschikbare</strong> en 6 vergrendelde jokers. Speel ze vrij via bonussen!</span>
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
