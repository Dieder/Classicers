import { useState } from 'react';
import { X } from 'lucide-react';
import { ACTION_META, CORAL_META, FISH_META, HAZARD_META, TILE_META } from './constants';
import { ActionCardView, FishCardView } from './RifrijkCards';
import { CoralToken, DamageToken, HazardBadge, ShieldIcon, TileThumb } from './TokenIcons';
import type { ActionCardType, CoralColor, FishSpecies, HazardType, TileType } from './types';

interface RifrijkRulesModalProps {
  open: boolean;
  onClose: () => void;
}

type Tab = 'overview' | 'tiles' | 'fish' | 'hazards' | 'actions' | 'scoring';

export function RifrijkRulesModal({ open, onClose }: RifrijkRulesModalProps) {
  const [tab, setTab] = useState<Tab>('overview');
  if (!open) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overzicht' },
    { id: 'tiles', label: 'Tegels (40)' },
    { id: 'fish', label: 'Vissen (36)' },
    { id: 'hazards', label: 'Gevaren (01–20)' },
    { id: 'actions', label: 'Actiekaarten (30)' },
    { id: 'scoring', label: 'Eindtelling' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#062B3D] border border-cyan-300/30 text-cyan-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#041F2E] border-b border-cyan-400/20">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Rifrijk — Spelregelboek (Prototype 1.1)
            </h2>
            <p className="text-xs text-cyan-200/75 mt-0.5">
              2–4 spelers · 45 tegels · 60 koraal · 60 schademarkers · 0–60 scorespoor
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-2 rounded-lg text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 px-6 py-2.5 bg-[#052536] border-b border-cyan-400/15">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-cyan-100/80 hover:bg-cyan-500/15'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm leading-relaxed text-cyan-50/90">
          {tab === 'overview' && (
            <>
              <section className="space-y-2">
                <h3 className="font-semibold text-amber-300 text-base">Doel & Beurtverloop</h3>
                <p>
                  Beheer je eigen zeereservaat op een gezamenlijk zeshoekig oceaanbord. Voer elke beurt{' '}
                  <strong>2 acties</strong> uit (je mag dezelfde actie twee keer kiezen).
                </p>
                <ol className="list-decimal pl-5 space-y-1 text-cyan-100/85">
                  <li>
                    <strong>Begin van je beurt:</strong> tijdelijke effecten door jou veroorzaakt verlopen (Sidderaal, Inktwolk, Beschermde Zone).
                  </li>
                  <li>
                    <strong>2 acties:</strong> Verkennen, Koraal verzamelen (max 2), Bouwen (max 2), Vis aantrekken, Vis reserveren, Actiekaart trekken/spelen, Gevaar bestrijden, Koraal herstellen, Ruilen (2 gelijk → 1 anders) of Passen.
                  </li>
                  <li>
                    <strong>Handlimieten:</strong> max. 3 gereserveerde vissen en max. 5 actiekaarten.
                  </li>
                </ol>
              </section>

              <section className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/20 p-4 space-y-2">
                  <h4 className="font-semibold text-cyan-200">Belangrijke wijzigingen v1.1</h4>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-cyan-100/85">
                    <li>Open ontdekaanbod: 2× Open water + 2× Diep rif open naast 36 gedekte tegels (nooit aangevuld).</li>
                    <li>Visnet landt bij voorkeur op een eigen tegel met ≥1 echt gezond koraal (niet Papegaaivis) zonder Visnet.</li>
                    <li>Speleinde: 7e aangetrokken vis óf lege gedekte oceaantegelstapel (ronde uitspelen, geen extra ronde).</li>
                    <li>Automatisch afleggen na elke ronde: 3 tegels (2–3p) of 4 tegels (4p).</li>
                    <li>60 schademarkers en correct genummerd 0–60 scorespoor.</li>
                  </ul>
                </div>

                <div className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/20 p-4 space-y-2">
                  <h4 className="font-semibold text-cyan-200">4 Koraalsoorten (15 elk)</h4>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {(['red', 'blue', 'yellow', 'purple'] as CoralColor[]).map((c) => (
                      <div key={c} className="flex items-center gap-2 text-xs">
                        <CoralToken color={c} size={30} />
                        <span>
                          <strong className="text-white">{CORAL_META[c].shortName}</strong> ({CORAL_META[c].shapeLabel})
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-4 pt-2 border-t border-cyan-400/15 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-cyan-100/90">
                      <DamageToken size={22} /> Schade (60×)
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-cyan-100/90">
                      <ShieldIcon size={22} /> Beschermde Zone
                    </span>
                  </div>
                  <p className="text-xs text-cyan-200/75 pt-1">
                    Max. 4 koralen en 1 vis per tegel. Max. 10 ontdekte tegels per speler naast je startrif.
                  </p>
                </div>
              </section>
            </>
          )}

          {tab === 'tiles' && (
            <div className="grid sm:grid-cols-2 gap-3">
              {(['ondiep_rif', 'diep_rif', 'zeewierbos', 'open_water', 'grot', 'scheepswrak', 'stromingsroute', 'start_reef'] as TileType[]).map((tt) => {
                const m = TILE_META[tt];
                const counts: Record<string, string> = {
                  ondiep_rif: '01–10 (10×)',
                  diep_rif: '11–16 (6×)',
                  zeewierbos: '17–22 (6×)',
                  open_water: '23–28 (6×)',
                  grot: '29–32 (4×)',
                  scheepswrak: '33–36 (4×)',
                  stromingsroute: '37–40 (4×)',
                  start_reef: 'Starttegel',
                };
                return (
                  <div key={tt} className="flex gap-3 p-3 rounded-xl bg-[#041F2E]/80 border border-cyan-400/20">
                    <TileThumb type={tt} width={64} height={48} />
                    <div className="min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <strong className="text-white">{m.label}</strong>
                        <span className="text-[11px] font-mono text-cyan-200/70">{counts[tt]}</span>
                      </div>
                      <p className="text-xs text-cyan-100/80 mt-0.5">{m.bonusText}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'fish' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Object.keys(FISH_META) as FishSpecies[]).map((sp) => (
                <FishCardView key={sp} species={sp} countLabel={`${FISH_META[sp].count}×`} />
              ))}
            </div>
          )}

          {tab === 'hazards' && (
            <div className="space-y-3">
              {(Object.keys(HAZARD_META) as HazardType[]).map((ht, i) => {
                const h = HAZARD_META[ht];
                return (
                  <div key={ht} className="flex items-start gap-3 p-3.5 rounded-xl bg-[#041F2E]/80 border border-cyan-400/20">
                    <HazardBadge type={ht} markerNumber={i * 4 + 1} size={36} />
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm text-white">{h.name}</strong>
                        <span className="font-mono text-cyan-200/75">Nummers {h.range}</span>
                        <span className="text-[11px] text-amber-300">
                          {h.temporary ? 'Tijdelijk' : 'Blijvend'}
                        </span>
                      </div>
                      <p className="text-cyan-100/85">{h.effect}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'actions' && (
            <div className="grid sm:grid-cols-2 gap-3">
              {(Object.keys(ACTION_META) as ActionCardType[]).map((at) => (
                <ActionCardView key={at} type={at} countLabel={`${ACTION_META[at].count}×`} />
              ))}
            </div>
          )}

          {tab === 'scoring' && (
            <div className="space-y-3 text-sm">
              <p className="text-cyan-100/90">
                Vóór de eindtelling worden alle tijdelijke effecten verwijderd (Sidderalen, Inktwolken, Beschermde Zones). Murenen, Rifhaaien en Visnetten blijven liggen.
              </p>
              <ol className="list-decimal pl-5 space-y-1.5 text-cyan-100/85">
                <li><strong>Basisvispunten:</strong> 2–11 per vis (minus Mureen −2 / Rifhaai −1 voor gewone vissen, min. 0).</li>
                <li><strong>Visbonussen:</strong> Clownvis +1, Kardinaalbaars +1, Mandarijnvis +1, Koraalduivel +1, Adelaarsrog +2.</li>
                <li><strong>Koraaldiversiteit:</strong> 3 gezonde kleuren = +3 · 4 gezonde kleuren = +5 (Papegaaivis telt mee).</li>
                <li><strong>Grootste gezonde rif:</strong> +4 punten (gelijkstand: +2 elk).</li>
                <li><strong>Meeste zeldzame vissen:</strong> +4 punten (gelijkstand: +2 elk; 0 zeldzaam = niemand).</li>
                <li><strong>Net Verwijderen-bonus:</strong> +1 per bewaarde kaart gebruikt op een tegel met een vis.</li>
                <li><strong>Minpunten:</strong> −1 per beschadigd koraal (tenzij door Papegaaivis gedekt) · −2 per actief Visnet in je reservaat.</li>
              </ol>
              <div className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/20 p-3 text-xs text-cyan-100/85">
                <strong>Gelijkstand (in volgorde):</strong> (1) meeste zeldzame vissen, (2) meeste aangetrokken vissen in totaal, (3) minste schademarkers in het reservaat.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
