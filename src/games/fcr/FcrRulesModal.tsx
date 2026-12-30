import { useState } from 'react';
import { BookOpen, ExternalLink, Flag, Flame, Gauge, RotateCcw, Wind, X } from 'lucide-react';

interface HeatRulesModalProps {
  open: boolean;
  onClose: () => void;
}

type RulesTab = 'setup' | 'round' | 'cards' | 'corners';

const PDF_URL = '/assets/aistudio/DOW-9101NL-Heat-Spelregels_29cfc789.pdf';

function MiniCard({
  kind,
  value,
  badge,
  sub,
}: {
  kind: 'speed' | 'upgrade' | 'stress' | 'heat';
  value: string;
  badge?: string;
  sub?: string;
}) {
  const styles: Record<typeof kind, string> = {
    speed: 'bg-gradient-to-b from-sky-700 to-slate-900 border-sky-300 text-white',
    upgrade: 'bg-gradient-to-b from-emerald-700 to-slate-900 border-emerald-300 text-emerald-50',
    stress: 'bg-gradient-to-b from-indigo-600 to-slate-900 border-indigo-200 text-white',
    heat: 'bg-gradient-to-b from-orange-600 to-red-900 border-amber-300 text-amber-50',
  };
  return (
    <div
      className={`relative w-14 h-20 rounded-lg border-2 flex flex-col items-center justify-between p-1 shadow-md select-none shrink-0 ${styles[kind]}`}
    >
      <div className="w-full flex items-center justify-between text-[9px] font-bold leading-none opacity-90">
        <span>{badge ?? (kind === 'heat' ? 'HEAT' : kind === 'stress' ? '+' : 'SPD')}</span>
      </div>
      <div className="font-mono text-2xl font-black leading-none tracking-tight">{value}</div>
      <div className="text-[8px] font-semibold uppercase tracking-wide opacity-80 text-center leading-tight">
        {sub ?? (kind === 'heat' ? 'Motor' : kind === 'stress' ? 'Flip' : kind === 'upgrade' ? 'Upgrade' : 'Basis')}
      </div>
    </div>
  );
}

function DeckOverviewSvg() {
  return (
    <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-4 space-y-3">
      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
        Voorbereiding van je trekstapel & motorveld
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-600 rounded-lg p-2">
          <MiniCard kind="speed" value="1" sub="×3" />
          <MiniCard kind="speed" value="2" sub="×3" />
          <MiniCard kind="speed" value="3" sub="×3" />
          <MiniCard kind="speed" value="4" sub="×3" />
        </div>
        <span className="text-amber-300 font-black text-lg">+</span>
        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-600 rounded-lg p-2">
          <MiniCard kind="upgrade" value="0" sub="Upgrade" />
          <MiniCard kind="upgrade" value="5" sub="Upgrade" />
          <MiniCard kind="heat" value="H" sub="Extra" badge="UPG" />
        </div>
        <span className="text-amber-300 font-black text-lg">+</span>
        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-600 rounded-lg p-2">
          <MiniCard kind="stress" value="+" sub="×3" />
        </div>
        <span className="text-slate-400 text-xs font-semibold">→ schudden (18 kaarten), trek 7</span>
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <div className="flex items-center gap-1.5 bg-orange-950/60 border border-orange-500/50 rounded-lg px-3 py-2">
          <Flame className="w-4 h-4 text-orange-400 shrink-0" />
          <span className="text-xs text-orange-100 font-semibold">
            Motorveld (open midden): 6 Heat-kaarten klaar om te betalen
          </span>
        </div>
        <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-500/50 rounded-lg px-3 py-2">
          <Gauge className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs text-emerald-100 font-semibold">
            Versnellingspion start altijd in 1e versnelling
          </span>
        </div>
      </div>
    </div>
  );
}

function TrackSchematicSvg() {
  return (
    <svg viewBox="0 0 560 190" className="w-full h-auto rounded-xl bg-[#c99c6d] border border-amber-900/30">
      {/* Desert mesa silhouette */}
      <ellipse cx="90" cy="40" rx="68" ry="26" fill="#a67346" opacity="0.5" />
      <ellipse cx="470" cy="150" rx="75" ry="28" fill="#a67346" opacity="0.45" />
      {/* Track loop */}
      <path
        d="M 105 140 L 385 140 Q 495 140 495 92 Q 495 44 405 44 L 305 44 Q 255 44 235 78 Q 215 104 175 72 Q 140 40 95 55 Q 48 70 55 110 Q 60 140 105 140 Z"
        fill="none"
        stroke="#27272a"
        strokeWidth="30"
        strokeLinejoin="round"
      />
      <path
        d="M 105 140 L 385 140 Q 495 140 495 92 Q 495 44 405 44 L 305 44 Q 255 44 235 78 Q 215 104 175 72 Q 140 40 95 55 Q 48 70 55 110 Q 60 140 105 140 Z"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="2"
        strokeDasharray="10 10"
        opacity="0.7"
      />
      {/* Start/Finish line */}
      <rect x="196" y="124" width="12" height="32" fill="#f8fafc" />
      <rect x="196" y="124" width="6" height="8" fill="#0f172a" />
      <rect x="202" y="132" width="6" height="8" fill="#0f172a" />
      <rect x="196" y="140" width="6" height="8" fill="#0f172a" />
      <rect x="202" y="148" width="6" height="8" fill="#0f172a" />
      <text x="202" y="176" textAnchor="middle" fill="#1c1917" fontSize="11" fontWeight="800">
        START / FINISH
      </text>
      {/* Corner 1 */}
      <line x1="418" y1="120" x2="424" y2="152" stroke="#facc15" strokeWidth="4" />
      <circle cx="436" cy="112" r="14" fill="#ffffff" stroke="#dc2626" strokeWidth="4" />
      <text x="436" y="116" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="900">5</text>
      {/* Corner 2 */}
      <line x1="340" y1="28" x2="340" y2="60" stroke="#facc15" strokeWidth="4" />
      <circle cx="340" cy="20" r="14" fill="#ffffff" stroke="#dc2626" strokeWidth="4" />
      <text x="340" y="24" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="900">4</text>
      {/* Corner 3 */}
      <line x1="100" y1="38" x2="108" y2="70" stroke="#facc15" strokeWidth="4" />
      <circle cx="96" cy="26" r="14" fill="#ffffff" stroke="#dc2626" strokeWidth="4" />
      <text x="96" y="30" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="900">6</text>
      {/* Cars */}
      <rect x="148" y="129" width="22" height="10" rx="3" fill="#dc2626" stroke="#fff" strokeWidth="1" />
      <rect x="166" y="141" width="22" height="10" rx="3" fill="#1d4ed8" stroke="#fff" strokeWidth="1" />
      <rect x="122" y="141" width="22" height="10" rx="3" fill="#15803d" stroke="#fde047" strokeWidth="1" />
      {/* Legend badge */}
      <rect x="330" y="156" width="218" height="24" rx="6" fill="#0f172a" opacity="0.88" />
      <text x="439" y="172" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="700">
        Gele lijn = bochtmarkering · Cijfer = limiet
      </text>
    </svg>
  );
}

function GearShiftDiagramSvg() {
  return (
    <svg viewBox="0 0 540 120" className="w-full h-auto rounded-xl bg-slate-900 border border-slate-700">
      <text x="270" y="22" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="800">
        SCHAKELEN AAN HET BEGIN VAN DE RONDE (vanuit versnelling 2)
      </text>
      {[
        { g: 1, x: 95, cost: '−1 stap · GRATIS', color: '#10b981', border: '#6ee7b7' },
        { g: 2, x: 210, cost: 'blijf · GRATIS', color: '#3b82f6', border: '#93c5fd' },
        { g: 3, x: 325, cost: '+1 stap · GRATIS', color: '#10b981', border: '#6ee7b7' },
        { g: 4, x: 440, cost: '+2 stappen · −1 HEAT', color: '#ea580c', border: '#fdba74' },
      ].map((item) => (
        <g key={item.g}>
          <rect
            x={item.x - 42}
            y={38}
            width="84"
            height="58"
            rx="10"
            fill={item.color}
            fillOpacity="0.22"
            stroke={item.border}
            strokeWidth="2.5"
          />
          <text x={item.x} y={66} textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900">
            V{item.g}
          </text>
          <text x={item.x} y={84} textAnchor="middle" fill={item.border} fontSize="9.5" fontWeight="700">
            {item.cost}
          </text>
        </g>
      ))}
      <text x="270" y="110" textAnchor="middle" fill="#cbd5e1" fontSize="10">
        Tip: 3 stappen schakelen (V1 ↔ V4) is nooit toegestaan.
      </text>
    </svg>
  );
}

function StressFlipExampleSvg() {
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
      <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
        Voorbeeld: +-symbool (Stresskaart of Boost) omdraaien (blz. 5)
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <MiniCard kind="speed" value="3" />
          <MiniCard kind="stress" value="+" />
          <MiniCard kind="stress" value="+" />
        </div>
        <span className="text-amber-300 font-black text-lg">→</span>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <MiniCard kind="heat" value="H" sub="afleg" badge="SKIP" />
            <MiniCard kind="heat" value="H" sub="afleg" badge="SKIP" />
            <MiniCard kind="speed" value="2" sub="1e +" badge="STOP" />
            <MiniCard kind="upgrade" value="5" sub="afleg" badge="SKIP" />
            <MiniCard kind="speed" value="3" sub="2e +" badge="STOP" />
          </div>
          <p className="text-[11px] text-slate-300 leading-snug">
            Heat-kaarten, Stresskaarten en de startupgrades <strong className="text-emerald-300">0</strong> en{' '}
            <strong className="text-emerald-300">5</strong> gaan direct naar de aflegstapel wanneer ze bij een{' '}
            <strong className="text-indigo-300">+</strong> worden omgedraaid! Je stopt pas bij een echte basiskaart (1–4).
          </p>
        </div>
      </div>
      <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-lg px-3 py-2 text-xs text-emerald-100">
        Totaal in dit voorbeeld: <strong>3 + 2 + 3 = 8 snelheid</strong>. Je rijdt direct 8 vakken vooruit!
      </div>
    </div>
  );
}

function CornerCheckSvg() {
  return (
    <svg viewBox="0 0 560 155" className="w-full h-auto rounded-xl bg-slate-900 border border-slate-700">
      <text x="280" y="21" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="800">
        BOCHTCONTROLE: SNELHEID vs. BOCHTLIMIET (5)
      </text>
      {/* Safe */}
      <rect x="16" y="34" width="166" height="106" rx="10" fill="#064e3b" fillOpacity="0.45" stroke="#34d399" strokeWidth="2" />
      <text x="99" y="54" textAnchor="middle" fill="#6ee7b7" fontSize="11" fontWeight="800">VEILIG</text>
      <circle cx="99" cy="82" r="20" fill="#fff" stroke="#10b981" strokeWidth="4" />
      <text x="99" y="88" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900">5≤5</text>
      <text x="99" y="118" textAnchor="middle" fill="#d1fae5" fontSize="10">Snelheid 5 ≤ limiet 5</text>
      <text x="99" y="131" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontWeight="700">0 Heat · Geen straf</text>
      {/* Overheat */}
      <rect x="197" y="34" width="166" height="106" rx="10" fill="#7c2d12" fillOpacity="0.45" stroke="#fb923c" strokeWidth="2" />
      <text x="280" y="54" textAnchor="middle" fill="#fdba74" fontSize="11" fontWeight="800">OVERVERHIT</text>
      <circle cx="280" cy="82" r="20" fill="#fff" stroke="#ea580c" strokeWidth="4" />
      <text x="280" y="88" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900">7&gt;5</text>
      <text x="280" y="118" textAnchor="middle" fill="#ffedd5" fontSize="10">Snelheid 7 &gt; limiet 5</text>
      <text x="280" y="131" textAnchor="middle" fill="#fdba74" fontSize="10" fontWeight="700">Betaal 2 Heat uit motor</text>
      {/* Spin out */}
      <rect x="378" y="34" width="166" height="106" rx="10" fill="#7f1d1d" fillOpacity="0.55" stroke="#f87171" strokeWidth="2" />
      <text x="461" y="54" textAnchor="middle" fill="#fca5a5" fontSize="11" fontWeight="800">UIT DE BOCHT!</text>
      <circle cx="461" cy="82" r="20" fill="#fff" stroke="#dc2626" strokeWidth="4" />
      <text x="461" y="87" textAnchor="middle" fill="#b91c1c" fontSize="12" fontWeight="900">SPIN</text>
      <text x="461" y="115" textAnchor="middle" fill="#fee2e2" fontSize="9.5">Te weinig Heat in motor!</text>
      <text x="461" y="128" textAnchor="middle" fill="#fca5a5" fontSize="9.5" fontWeight="700">Vóór bocht · V1 · +1/+2 Stress</text>
    </svg>
  );
}

function SlipstreamDiagramSvg() {
  return (
    <svg viewBox="0 0 560 120" className="w-full h-auto rounded-xl bg-slate-900 border border-slate-700">
      <text x="280" y="21" textAnchor="middle" fill="#7dd3fc" fontSize="12" fontWeight="800">
        SLIPSTREAM (+2 VAKKEN EXTRA, TELT NIET MEE VOOR BOCHTLIMIET!)
      </text>
      {/* Road */}
      <rect x="24" y="38" width="512" height="58" rx="6" fill="#334155" />
      <line x1="24" y1="67" x2="536" y2="67" stroke="#f8fafc" strokeWidth="2" strokeDasharray="10 8" opacity="0.5" />
      {/* Space dividers */}
      {[100, 180, 260, 340, 420].map((x) => (
        <line key={x} x1={x} y1="38" x2={x} y2="96" stroke="#cbd5e1" strokeWidth="1" opacity="0.4" />
      ))}
      {/* Car behind (you) */}
      <rect x="116" y="45" width="48" height="16" rx="4" fill="#15803d" stroke="#facc15" strokeWidth="2" />
      <text x="140" y="57" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="800">JIJ</text>
      {/* Rival car 1 space ahead */}
      <rect x="196" y="72" width="48" height="16" rx="4" fill="#dc2626" stroke="#fff" strokeWidth="1.5" />
      <text x="220" y="84" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="800">RIVAAL</text>
      {/* Arrow +2 spaces */}
      <path d="M 168 48 Q 230 22 302 48" fill="none" stroke="#38bdf8" strokeWidth="3.5" markerEnd="url(#ssArrow)" />
      <defs>
        <marker id="ssArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#38bdf8" />
        </marker>
      </defs>
      {/* Destination ghost */}
      <rect x="276" y="45" width="48" height="16" rx="4" fill="#15803d" fillOpacity="0.45" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 2" />
      <text x="300" y="57" textAnchor="middle" fill="#e0f2fe" fontSize="9" fontWeight="800">+2</text>
      <text x="280" y="112" textAnchor="middle" fill="#cbd5e1" fontSize="10">
        Geldig naast of 1 vak achter een andere auto. Je mag met Slipstream nooit de finishlijn passeren.
      </text>
    </svg>
  );
}

export function HeatRulesModal({ open, onClose }: HeatRulesModalProps) {
  const [tab, setTab] = useState<RulesTab>('setup');
  if (!open) return null;

  const tabs: Array<{ id: RulesTab; label: string; icon: typeof BookOpen }> = [
    { id: 'setup', label: 'Doel & Opstelling', icon: Flag },
    { id: 'round', label: 'Spelronde (9 stappen)', icon: Gauge },
    { id: 'cards', label: 'Kaarten & Acties', icon: Flame },
    { id: 'corners', label: 'Bochten & Voorbeelden', icon: RotateCcw },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="FCR (Formula Circuit Racing) Spelregels & Game Guide"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-[#111827] text-slate-100 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#7c2d12] via-[#9a3412] to-[#1e293b] border-b border-orange-500/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight truncate">
                FCR (Formula Circuit Racing) — Spelregels
              </h2>
              <p className="text-xs text-amber-100/90 truncate">
                Volledig overzicht van de spelregels, kaarten en bochtvoorbeelden
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={PDF_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/70 hover:bg-slate-900 border border-amber-300/40 text-xs font-semibold text-amber-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Spelregels PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sluit spelregels"
              className="p-2 rounded-lg bg-black/30 hover:bg-black/50 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 px-4 py-2.5 bg-slate-900 border-b border-slate-700/80">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-orange-600 text-white shadow'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm leading-relaxed text-slate-200">
          {tab === 'setup' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-amber-300">Doel van het spel</h3>
                  <p>
                    Race met jouw klassieke Formule-auto als eerste over de finishlijn na het ingestelde aantal rondes
                    (<strong>USA, Frankrijk, Groot-Brittannië of Italië</strong>).
                  </p>
                  <p className="text-xs text-slate-300">
                    Komen meerdere auto’s in dezelfde ronde over de finish? Dan wint degene die het verst voorbij de lijn
                    eindigt (bij gelijke stand wint de auto op de racelijn/binnenbaan).
                  </p>
                </div>
                <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-amber-300">Start van het spel</h3>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-200">
                    <li>Aanrader voor je eerste race: <strong>USA</strong> met <strong>1 ronde</strong> (normaal 2 rondes).</li>
                    <li>Elke coureur start met <strong>6 Heat-kaarten</strong> open op het motorveld en <strong>1e versnelling</strong>.</li>
                    <li>Je schudt 12 basiskaarten (3× 1–4), 3 startupgrades (0, 5, extra Heat) en 3 Stresskaarten samen.</li>
                    <li>De startposities worden willekeurig toegewezen en iedereen trekt <strong>7 kaarten</strong> op hand.</li>
                  </ul>
                </div>
              </div>
              <DeckOverviewSvg />
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Overzicht circuit & bochtmarkeringen</h4>
                <TrackSchematicSvg />
              </div>
            </>
          )}

          {tab === 'round' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { n: 1, t: 'Schakelen (!)', d: '±1 versnelling gratis. ±2 kost 1 Heat uit je motor.' },
                  { n: 2, t: 'Kaarten spelen (!)', d: 'Speel precies evenveel kaarten als je versnelling (geen Heat).' },
                  { n: 3, t: 'Openen & verplaatsen (!)', d: 'Tel waarden op. Los elke +-stresskaart op met een flip.' },
                  { n: 4, t: 'Adrenaline', d: 'Laatste auto (of laatste 2 bij 5–6 spelers): +1 snelheid en/of +1 Afkoeling.' },
                  { n: 5, t: 'Reactie', d: 'Koel Heat af uit je hand (V1=3, V2=1) en/of gebruik 1× Boost (−1 Heat → +).' },
                  { n: 6, t: 'Slipstream', d: 'Naast of 1 vak achter een auto? Schuif +2 vakken op (geen finish, geen bochtstraf).' },
                  { n: 7, t: 'Bochtcontrole', d: 'Sneller dan limiet? Betaal het verschil in Heat — anders vlieg je uit de bocht!' },
                  { n: 8, t: 'Kaarten afleggen', d: 'Leg optioneel snelheids- of upgradekaarten af (nooit Heat of Stress).' },
                  { n: 9, t: 'Aanvullen tot 7 (!)', d: 'Leg gespeelde kaarten op de aflegstapel en vul je hand aan tot 7 kaarten.' },
                ].map((step) => (
                  <div key={step.n} className="bg-slate-800/80 border border-slate-700 rounded-xl p-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                        {step.n}
                      </span>
                      <span className="font-semibold text-xs text-white">{step.t}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">{step.d}</p>
                  </div>
                ))}
              </div>
              <GearShiftDiagramSvg />
              <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-3.5 text-xs text-amber-100">
                <strong>Onmogelijke hand:</strong> Heb je zoveel Heat-kaarten in je hand dat je te weinig speelbare kaarten
                hebt voor je gekozen versnelling? Dan blijf je staan, gaat je versnelling direct terug naar <strong>1</strong> en
                vul je daarna in stap 9 weer aan tot 7 kaarten.
              </div>
            </>
          )}

          {tab === 'cards' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex items-start gap-3 bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                  <MiniCard kind="speed" value="3" />
                  <div className="space-y-1 text-xs">
                    <h4 className="font-bold text-sky-300 text-sm">Basiskaarten (1 t/m 4)</h4>
                    <p className="text-slate-300">
                      Bepalen je basissnelheid. Alleen basiskaarten stoppen een <strong className="text-indigo-300">+</strong>-flip!
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                  <MiniCard kind="upgrade" value="5" />
                  <div className="space-y-1 text-xs">
                    <h4 className="font-bold text-emerald-300 text-sm">Startupgrades (0, 5 & extra Heat)</h4>
                    <p className="text-slate-300">
                      Speel <strong>0</strong> om veilig te remmen voor een bocht, of <strong>5</strong> op het rechte stuk.
                      Worden ze omgedraaid via <strong>+</strong>? Dan gaan ze naar de aflegstapel.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                  <MiniCard kind="stress" value="+" />
                  <div className="space-y-1 text-xs">
                    <h4 className="font-bold text-indigo-300 text-sm">Stresskaart (+)</h4>
                    <p className="text-slate-300">
                      Mag nooit worden afgelegd in stap 8 — je moet ze spelen om ze kwijt te raken! Bij het openen flip je
                      van je trekstapel tot je een basiskaart (1–4) vindt.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
                  <MiniCard kind="heat" value="H" />
                  <div className="space-y-1 text-xs">
                    <h4 className="font-bold text-orange-300 text-sm">Heat-kaart (Motor)</h4>
                    <p className="text-slate-300">
                      Nutteloze kaart in je hand die je handruimte blokkeert. Alleen met <strong>Afkoeling</strong> (V1 = 3,
                      V2 = 1) leg je ze terug in het motorveld!
                    </p>
                  </div>
                </div>
              </div>
              <StressFlipExampleSvg />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-sky-950/50 border border-sky-500/40 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5" />
                    Afkoeling
                  </div>
                  <p className="text-slate-200">
                    Leg Heat-kaarten uit je hand terug op je motor. Versnelling 1 = 3, Versnelling 2 = 1, V3/V4 = 0.
                  </p>
                </div>
                <div className="bg-orange-950/50 border border-orange-500/40 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-orange-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    Boost (1× per beurt)
                  </div>
                  <p className="text-slate-200">
                    Betaal 1 Heat uit je motor voor een extra <strong>+</strong>-flip! Let op: Boost telt WEL mee voor de bochtlimiet.
                  </p>
                </div>
                <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5" />
                    Adrenaline
                  </div>
                  <p className="text-slate-200">
                    De laatste auto (of laatste 2 bij 5–6 auto’s) krijgt elke ronde +1 snelheid en/of +1 extra Afkoeling.
                  </p>
                </div>
              </div>
            </>
          )}

          {tab === 'corners' && (
            <>
              <CornerCheckSvg />
              <SlipstreamDiagramSvg />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="bg-red-950/45 border border-red-500/40 rounded-xl p-4 space-y-1.5">
                  <h4 className="font-bold text-red-300 text-sm">Uit de bocht vliegen (Spin-out)</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-200">
                    <li>Je betaalt eerst alle Heat-kaarten die je nog in je motor hebt.</li>
                    <li>Je auto wordt teruggezet op het eerste vrije vak <strong>vóór</strong> de bochtmarkering.</li>
                    <li>Je ontvangt <strong>+1 Stresskaart</strong> in versnelling 1–2, of <strong>+2 Stresskaarten</strong> in versnelling 3–4.</li>
                    <li>Je versnellingspion gaat direct terug naar <strong>versnelling 1</strong>.</li>
                  </ul>
                </div>
                <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 space-y-1.5">
                  <h4 className="font-bold text-amber-300 text-sm">Finish & Inhaalregels</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-200">
                    <li>Je mag altijd andere auto’s inhalen. Zijn beide banen op je eindvak bezet, dan stop je op het eerste vrije vak erachter.</li>
                    <li>Na het passeren van de finishlijn in je laatste ronde negeer je alle bochtsnelheidslimieten.</li>
                    <li>Slipstream mag je nooit gebruiken om over of voorbij de finishlijn te rijden.</li>
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-900 border-t border-slate-700/80">
          <a
            href={PDF_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex sm:hidden items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            PDF-gids
          </a>
          <span className="hidden sm:inline text-xs text-slate-400">
            Sleep in het 3D-beeld om vrij rond te kijken · Druk op H om het paneel te verbergen
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}
