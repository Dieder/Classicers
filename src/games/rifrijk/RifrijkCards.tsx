import type { ReactNode } from 'react';
import { AlertTriangle, Ban, Clock, MapPin, ShieldCheck, Star, Waves } from 'lucide-react';
import {
  ACTION_META,
  FISH_META,
  HAZARD_META,
  TILE_META,
  getActionArtUrl,
  getFishArtUrl,
  getHazardArtUrl,
} from './constants';
import { CoralToken, TileThumb } from './TokenIcons';
import type { ActionCardType, FishCategory, FishSpecies, HazardType } from './types';

const CATEGORY_STYLE: Record<
  FishCategory,
  {
    label: string;
    frameBorder: string;
    headerBg: string;
    badgeText: string;
    glow: string;
  }
> = {
  gewoon: {
    label: 'Gewone vis',
    frameBorder: 'border-amber-300/65',
    headerBg: 'from-[#0E5A78] via-[#0B455F] to-[#083246]',
    badgeText: 'text-amber-200',
    glow: 'shadow-[0_6px_18px_rgba(14,90,120,0.45)]',
  },
  bijzonder: {
    label: 'Bijzondere vis',
    frameBorder: 'border-cyan-300/80',
    headerBg: 'from-[#0D6E8C] via-[#124B7D] to-[#0A3054]',
    badgeText: 'text-cyan-200',
    glow: 'shadow-[0_6px_20px_rgba(6,182,212,0.4)]',
  },
  zeldzaam: {
    label: 'Zeldzame vis',
    frameBorder: 'border-fuchsia-300/85',
    headerBg: 'from-[#6D28D9] via-[#4C1D95] to-[#1E1B4B]',
    badgeText: 'text-fuchsia-200',
    glow: 'shadow-[0_6px_22px_rgba(168,85,247,0.45)]',
  },
};

/**
 * Purely graphical coral & habitat requirement chips for any fish species.
 * Displays sculpted coral medallions ("+" / "of") instead of color words.
 */
export function FishRequirementIcons({
  species,
  tokenSize = 24,
  compact = false,
}: {
  species: FishSpecies;
  tokenSize?: number;
  compact?: boolean;
}) {
  const fm = FISH_META[species];
  const req = fm.coralReq;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* Graphical coral medallions */}
      <div
        className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#042334]/90 border border-cyan-300/25 shadow-inner"
        title={`Koraalvereiste: ${fm.coralText}`}
      >
        {req.colors.map((color, idx) => (
          <span key={`${color}_${idx}`} className="inline-flex items-center gap-1">
            {idx > 0 && (
              <span className="text-[10px] font-extrabold text-amber-300 leading-none select-none">
                {req.kind === 'or' ? 'of' : '+'}
              </span>
            )}
            <CoralToken color={color} size={tokenSize} />
          </span>
        ))}
      </div>

      {/* Required habitat tile thumbnail(s) */}
      {fm.habitatReq?.map((tileType) => (
        <span
          key={tileType}
          title={TILE_META[tileType].label}
          className="inline-flex items-center gap-1 pr-1.5 pl-0.5 py-0.5 rounded-lg bg-[#042334]/90 border border-cyan-300/30"
        >
          <TileThumb
            type={tileType}
            width={compact ? 22 : 28}
            height={compact ? 18 : 22}
          />
          {!compact && (
            <span className="text-[10px] font-bold text-cyan-100 leading-none">
              {TILE_META[tileType].shortLabel}
            </span>
          )}
        </span>
      ))}

      {/* Mandarijnvis: no active Mureen icon */}
      {fm.noMureen && (
        <span
          title="Geen werkzame Mureen op of naast de tegel"
          className="relative inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-rose-950/85 border border-rose-400/60"
        >
          <span className="relative inline-flex items-center justify-center w-5 h-5 rounded-full overflow-hidden border border-rose-400/80">
            <img
              src={getHazardArtUrl('mureen')}
              alt="Geen Mureen"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-80"
            />
            <Ban className="absolute inset-0 w-full h-full text-rose-400 stroke-[2.6]" />
          </span>
          {!compact && <span className="text-[9px] font-bold text-rose-200 leading-none">Mureen</span>}
        </span>
      )}

      {/* Pygmee-zeepaardje: quiet area badge */}
      {fm.quietArea && (
        <span
          title={fm.habitatText}
          className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-teal-950/85 border border-teal-300/45"
        >
          <Waves className="w-3.5 h-3.5 text-teal-300 shrink-0" />
          {!compact && <span className="text-[9px] font-bold text-teal-100 leading-none">Rustig</span>}
        </span>
      )}
    </div>
  );
}

/**
 * Glossy illustrated fish card matching viskaarten_f8dc41a2.png.
 * Displays rich creature illustration, star point medallion, graphical coral tokens,
 * and Prototype 1.1 bonus/effect text.
 */
export function FishCardView({
  species,
  points,
  countLabel,
  highlighted = false,
  compact = false,
  actions,
  onClick,
  disabled = false,
}: {
  species: FishSpecies;
  points?: number;
  countLabel?: string;
  highlighted?: boolean;
  compact?: boolean;
  actions?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const fm = FISH_META[species];
  const st = CATEGORY_STYLE[fm.category];
  const pts = points ?? fm.basePoints;
  const hasBonus =
    fm.bonusText &&
    fm.bonusText !== 'Geen eindbonus' &&
    fm.bonusText !== 'Geen extra eindbonus';
  const hasSpecialEffect =
    fm.effectText &&
    fm.effectText !== 'Gewone vis' &&
    fm.effectText !== 'Bijzondere vis' &&
    fm.effectText !== 'Zeldzame vis';

  const Wrapper = onClick ? 'button' : 'div';

  if (compact) {
    return (
      <Wrapper
        {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
        className={`w-full text-left rounded-xl overflow-hidden border-2 transition-all bg-[#072B3C] ${
          highlighted
            ? 'border-emerald-300 ring-2 ring-emerald-400/50 shadow-lg'
            : st.frameBorder
        } ${onClick ? 'hover:border-amber-300 cursor-pointer disabled:opacity-45' : ''}`}
      >
        <div className="flex items-stretch gap-2 p-1.5">
          {/* Illustrated art thumbnail with golden star badge */}
          <div className="relative w-[78px] h-[64px] rounded-lg overflow-hidden shrink-0 border border-white/25 shadow-inner bg-[#041F2E]">
            <img
              src={getFishArtUrl(species)}
              alt={fm.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <span className="absolute top-1 right-1 flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 border border-[#041F2E] shadow text-[#0F172A] font-mono font-extrabold text-[11px] leading-none">
              {pts}
            </span>
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
            <div className="flex items-baseline justify-between gap-1">
              <span className="font-display font-bold text-white text-xs truncate">
                {fm.name}
              </span>
              {countLabel && (
                <span className="text-[10px] font-mono text-cyan-200/75 shrink-0">{countLabel}</span>
              )}
            </div>
            <FishRequirementIcons species={species} tokenSize={20} compact />
            {actions && <div className="pt-1">{actions}</div>}
          </div>
        </div>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      className={`w-full text-left rounded-2xl overflow-hidden border-2 transition-all bg-[#062B3D] ${st.glow} ${
        highlighted
          ? 'border-emerald-300 ring-2 ring-emerald-400/55 scale-[1.01]'
          : st.frameBorder
      } ${onClick ? 'hover:border-amber-300 cursor-pointer disabled:opacity-45' : ''}`}
    >
      {/* Glossy ocean header band */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 bg-gradient-to-r ${st.headerBg} border-b border-white/20`}
      >
        <div className="min-w-0">
          <div className={`text-[9px] font-bold uppercase tracking-wider leading-none ${st.badgeText}`}>
            {st.label}
          </div>
          <div className="font-display font-bold text-white text-sm leading-tight truncate">
            {fm.name}
          </div>
        </div>
        {countLabel && (
          <span className="text-[10px] font-mono font-semibold text-cyan-100/80 bg-black/25 px-1.5 py-0.5 rounded shrink-0">
            {countLabel}
          </span>
        )}
      </div>

      {/* Illustrated artwork window with gleaming golden star score badge */}
      <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#041F2E] border-b-2 border-[#0E4D64]">
        <img
          src={getFishArtUrl(species)}
          alt={fm.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0) 45%, rgba(4,31,46,0.68) 100%)',
          }}
        />
        {/* Golden point star medallion */}
        <div
          className="absolute top-2 right-2 flex items-center justify-center w-10 h-10 rounded-full border-2 border-amber-100 shadow-[0_3px_10px_rgba(0,0,0,0.6)]"
          style={{
            background: 'radial-gradient(circle at 35% 28%, #FEF08A 0%, #F59E0B 62%, #B45309 100%)',
          }}
          title={`${pts} basispunten`}
        >
          <Star className="absolute w-9 h-9 text-amber-300/35 fill-amber-200/20" />
          <span className="relative font-mono font-black text-base text-[#0F172A] leading-none">
            {pts}
          </span>
        </div>

        {/* Floating graphical requirement ribbon across bottom of artwork */}
        <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-2">
          <FishRequirementIcons species={species} tokenSize={25} />
        </div>
      </div>

      {/* Clean parchment/ice-blue card footer (Prototype 1.1 text) */}
      {(hasSpecialEffect || hasBonus || actions) && (
        <div className="px-2.5 py-2 bg-gradient-to-b from-[#E6F4FA] to-[#CFE6F1] text-[#082F49] space-y-1">
          {hasSpecialEffect && (
            <div className="flex items-start gap-1 text-[10.5px] font-semibold text-[#0F4C6E] leading-snug">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-[1px]" />
              <span>{fm.effectText}</span>
            </div>
          )}
          {hasBonus && (
            <div className="text-[10.5px] font-semibold text-[#065F46] leading-snug">
              ★ {fm.bonusText}
            </div>
          )}
          {actions && <div className="pt-1 flex gap-1.5">{actions}</div>}
        </div>
      )}
    </Wrapper>
  );
}

/**
 * Glossy illustrated Action Card matching row 4 of viskaarten_f8dc41a2.png.
 */
export function ActionCardView({
  type,
  playable = true,
  selected = false,
  countLabel,
  disabled = false,
  onClick,
}: {
  type: ActionCardType;
  playable?: boolean;
  selected?: boolean;
  countLabel?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const am = ACTION_META[type];
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      style={{ borderColor: selected ? '#FDE047' : playable ? am.accent : undefined }}
      className={`w-full text-left rounded-xl overflow-hidden border-2 transition-all bg-[#072B3C] shadow-md ${
        selected
          ? 'ring-2 ring-amber-300/70 shadow-[0_4px_16px_rgba(251,191,36,0.45)]'
          : playable
            ? 'border-teal-300/65 hover:brightness-110'
            : 'border-cyan-400/15 opacity-55'
      } ${onClick ? (disabled ? 'cursor-not-allowed' : 'cursor-pointer') : ''}`}
    >
      <div className="flex items-stretch gap-2 p-1.5">
        <div className="relative w-[78px] h-[60px] rounded-lg overflow-hidden shrink-0 border border-white/25 bg-[#041F2E]">
          <img
            src={getActionArtUrl(type)}
            alt={am.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <span
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(180deg, transparent 50%, rgba(0,0,0,0.35) 100%)' }}
          />
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div className="flex items-center justify-between gap-1.5">
            <strong className="font-display text-xs font-bold text-white truncate">
              {am.name}
            </strong>
            {countLabel ? (
              <span className="text-[10px] font-mono text-cyan-200/80 shrink-0">{countLabel}</span>
            ) : (
              <span
                className={`text-[9px] font-bold uppercase tracking-wide shrink-0 px-1.5 py-0.5 rounded ${
                  playable
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'bg-slate-900/60 text-slate-300'
                }`}
              >
                {playable ? 'Speelbaar' : 'Geen doel'}
              </span>
            )}
          </div>
          <p className="text-[10px] text-cyan-100/85 leading-snug line-clamp-2">
            {am.summary}
          </p>
        </div>
      </div>
    </Wrapper>
  );
}

/**
 * Glossy illustrated Hazard Card displaying the numbered marker (#01–#20),
 * permanent/temporary duration, causing player, target tile note, and §11 rules.
 */
export function HazardCardView({
  type,
  markerNumber,
  causedByName,
  targetLabel,
  redirectNote,
  compact = false,
}: {
  type: HazardType;
  markerNumber: number;
  causedByName?: string;
  targetLabel?: string;
  redirectNote?: string;
  compact?: boolean;
}) {
  const hm = HAZARD_META[type];
  const markerStr = `#${String(markerNumber).padStart(2, '0')}`;

  if (compact) {
    return (
      <div
        className="w-full max-w-sm rounded-2xl overflow-hidden border-2 bg-[#1A0D12]/95 backdrop-blur shadow-[0_8px_28px_rgba(0,0,0,0.65)]"
        style={{ borderColor: hm.color }}
      >
        <div
          className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/15"
          style={{ background: `linear-gradient(90deg, ${hm.color} 0%, #1F1016 100%)` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-black/45 border border-amber-200/50 font-mono font-extrabold text-[11px] text-amber-200 shrink-0">
              {markerStr}
            </span>
            <span className="font-display font-bold text-white text-xs truncate">{hm.name}</span>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide shrink-0 ${
              hm.temporary
                ? 'bg-sky-500/25 text-sky-200 border border-sky-300/40'
                : 'bg-rose-500/30 text-rose-100 border border-rose-300/40'
            }`}
          >
            {hm.temporary ? <Clock className="w-2.5 h-2.5" /> : <AlertTriangle className="w-2.5 h-2.5" />}
            {hm.durationLabel}
          </span>
        </div>
        <div className="flex items-start gap-2.5 p-2.5">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-white/20 shrink-0 bg-black/40">
            <img
              src={getHazardArtUrl(type)}
              alt={hm.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            {redirectNote && (
              <div className="text-[11px] font-semibold text-amber-200 leading-snug">
                {redirectNote}
              </div>
            )}
            <p className="text-[10.5px] text-rose-50/90 leading-snug">{hm.effect}</p>
            {hm.temporary && causedByName && (
              <div className="text-[10px] font-semibold text-sky-200">
                Veroorzaker: {causedByName}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-2xl overflow-hidden border-2 bg-[#1A0D12] shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
      style={{ borderColor: hm.color }}
    >
      {/* Header band */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-white/20"
        style={{ background: `linear-gradient(90deg, ${hm.color} 0%, #261018 100%)` }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-100/90">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            Gevaarkaart · {hm.durationLabel}
          </div>
          <div className="font-display font-bold text-white text-base leading-tight truncate">
            {hm.name}
          </div>
        </div>
        <div
          className="flex flex-col items-center justify-center w-11 h-11 rounded-full border-2 border-amber-200 shadow-[0_3px_10px_rgba(0,0,0,0.65)] shrink-0"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #991B1B 0%, #450A0A 100%)',
          }}
          title={`Gevaarmarker ${markerStr}`}
        >
          <span className="font-mono font-black text-sm text-white leading-none">{markerStr}</span>
        </div>
      </div>

      {/* Illustrated hazard artwork */}
      <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#12070B] border-b border-white/15">
        <img
          src={getHazardArtUrl(type)}
          alt={hm.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 45%, rgba(26,13,18,0.82) 100%)',
          }}
        />
        <div className="absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              hm.temporary
                ? 'bg-sky-950/90 text-sky-200 border-sky-400/55'
                : 'bg-rose-950/90 text-rose-100 border-rose-400/55'
            }`}
          >
            {hm.temporary ? <Clock className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            {hm.temporary ? 'Tijdelijk effect' : 'Blijvend effect'}
          </span>
          {hm.temporary && causedByName && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#041F2E]/90 text-cyan-100 border border-cyan-300/40">
              Veroorzaker: {causedByName}
            </span>
          )}
        </div>
      </div>

      {/* Placement note + §11 rule bullets */}
      <div className="px-3.5 py-3 bg-gradient-to-b from-[#FFF1F2] to-[#FFE4E6] text-[#3F0A14] space-y-2.5">
        {(targetLabel || redirectNote) && (
          <div className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-white/80 border border-rose-300/70 text-[11px] font-semibold text-[#4C0519]">
            <MapPin className="w-3.5 h-3.5 text-rose-700 shrink-0 mt-[1px]" />
            <div className="space-y-0.5">
              {targetLabel && (
                <div>
                  Geplaatst op: <span className="font-bold">{targetLabel}</span>
                </div>
              )}
              {redirectNote && (
                <div className="text-[10.5px] font-medium text-rose-800">{redirectNote}</div>
              )}
            </div>
          </div>
        )}
        <ul className="space-y-1 text-[11.5px] leading-snug font-medium">
          {hm.rules.map((rule) => (
            <li key={rule} className="flex items-start gap-1.5">
              <span className="text-rose-700 font-black leading-none mt-[2px]">•</span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
