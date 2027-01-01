import { Bomb, Heart, Plus, RotateCw, Star, Undo2, Sparkles, Grid2x2, ArrowRight, Dices } from 'lucide-react';
import type { ActionTrackState } from './types';

export type BonusIconKind =
  | 'freeSilver'
  | 'freeYellow'
  | 'freeBlue'
  | 'freeGreen'
  | 'freePink'
  | 'freeTurquoise'
  | 'freeBrown'
  | 'freeGrey'
  | 'freeOrange'
  | 'freePurple'
  | 'chooseColor'
  | 'reroll'
  | 'returnDie'
  | 'extraDie'
  | 'anyNumber'
  | 'polishSilver'
  | 'fox'
  | 'bomb'
  | 'heart'
  | 'star'
  | 'threeInRow'
  | 'colorBlock'
  | 'specialDie'
  | 'jokerExcl'
  | 'points';

export function FoxSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      {/* Owl (Uil) silhouette */}
      <path
        d="M9 6 L12 9 L20 9 L23 6 L24 14 C25 22 21 28 16 28 C11 28 7 22 8 14 Z"
        fill="#B45309"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 19 C10 24 13 26.5 16 26.5 C19 26.5 22 24 22 19 C20 20.5 18 21 16 21 C14 21 12 20.5 10 19 Z" fill="#FDE68A" />
      <circle cx="12.5" cy="14" r="3.4" fill="#FEF3C7" stroke="#78350F" strokeWidth="1" />
      <circle cx="19.5" cy="14" r="3.4" fill="#FEF3C7" stroke="#78350F" strokeWidth="1" />
      <circle cx="12.5" cy="14" r="1.5" fill="#18181B" />
      <circle cx="19.5" cy="14" r="1.5" fill="#18181B" />
      <path d="M14.5 16.5 L17.5 16.5 L16 19.5 Z" fill="#F59E0B" />
    </svg>
  );
}

const QUESTION_BADGE_STYLE: Record<string, string> = {
  freeSilver: 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-950 border-white',
  freeYellow: 'bg-gradient-to-br from-yellow-300 to-amber-500 text-amber-950 border-amber-100',
  freeBlue: 'bg-gradient-to-br from-sky-400 to-blue-700 text-white border-sky-200',
  freeGreen: 'bg-gradient-to-br from-lime-400 to-emerald-600 text-emerald-950 border-lime-200',
  freePink: 'bg-gradient-to-br from-pink-300 to-pink-600 text-white border-pink-100',
  freeTurquoise: 'bg-gradient-to-br from-teal-300 to-cyan-700 text-white border-teal-100',
  freeBrown: 'bg-gradient-to-br from-amber-600 to-amber-900 text-amber-50 border-amber-300',
  freeGrey: 'bg-gradient-to-br from-neutral-300 to-neutral-600 text-white border-neutral-100',
  freeOrange: 'bg-gradient-to-br from-orange-400 to-orange-600 text-white border-orange-200',
  freePurple: 'bg-gradient-to-br from-purple-400 to-purple-700 text-white border-purple-200',
  chooseColor: 'bg-gradient-to-br from-zinc-700 to-black text-white border-white',
};

const BONUS_TITLES: Record<BonusIconKind, string> = {
  freeSilver: 'Gratis Zilver (?)',
  freeYellow: 'Gratis Geel (?)',
  freeBlue: 'Gratis Blauw (?)',
  freeGreen: 'Gratis Groen (?)',
  freePink: 'Gratis Roze (?)',
  freeTurquoise: 'Gratis Turquoise (?)',
  freeBrown: 'Gratis Bruin (?)',
  freeGrey: 'Gratis Grijs (?)',
  freeOrange: 'Gratis Oranje',
  freePurple: 'Gratis Paars',
  chooseColor: 'Vrije kleur (?)',
  reroll: 'Opnieuw gooien',
  returnDie: 'Steen terughalen',
  extraDie: 'Extra dobbelsteen (+1)',
  anyNumber: 'Vrije waarde (Set)',
  polishSilver: 'Zilver polijsten (±1)',
  fox: 'Uil (eindbonus)',
  bomb: 'Bom (2×2)',
  heart: 'Hart (kolombonus)',
  star: 'Ster (2 sterren)',
  threeInRow: '3 op een rij',
  colorBlock: 'Heel kleurblok',
  specialDie: 'Speciale dobbelsteen',
  jokerExcl: 'Joker (!)',
  points: 'Bonuspunten',
};

export function getBonusTitle(kind: BonusIconKind): string {
  return BONUS_TITLES[kind];
}

interface BonusIconProps {
  kind: BonusIconKind;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  valueLabel?: string;
  className?: string;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<BonusIconProps['size']>, { box: string; icon: string; text: string }> = {
  xs: { box: 'w-5 h-5 rounded-[5px] border', icon: 'w-3 h-3', text: 'text-[10px]' },
  sm: { box: 'w-6 h-6 rounded-md border-[1.5px]', icon: 'w-3.5 h-3.5', text: 'text-xs' },
  md: { box: 'w-8 h-8 rounded-lg border-2', icon: 'w-4 h-4', text: 'text-sm' },
  lg: { box: 'w-11 h-11 rounded-xl border-2', icon: 'w-6 h-6', text: 'text-lg' },
};

export function BonusIcon({ kind, size = 'sm', valueLabel, className = '', title }: BonusIconProps) {
  const s = SIZE_CLASSES[size];
  const label = title ?? BONUS_TITLES[kind];

  if (kind in QUESTION_BADGE_STYLE) {
    return (
      <span
        title={label}
        aria-label={label}
        className={`inline-flex items-center justify-center shrink-0 font-black leading-none shadow-sm ${s.box} ${s.text} ${QUESTION_BADGE_STYLE[kind]} ${className}`}
      >
        {valueLabel ?? '?'}
      </span>
    );
  }

  switch (kind) {
    case 'fox':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-amber-950/90 border-amber-400 shadow-sm ${s.box} ${className}`}
        >
          <FoxSvg className={size === 'lg' ? 'w-8 h-8' : size === 'md' ? 'w-6 h-6' : size === 'sm' ? 'w-4.5 h-4.5' : 'w-4 h-4'} />
        </span>
      );
    case 'reroll':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-sky-500 to-blue-800 border-sky-200 text-white shadow-sm ${s.box} ${className}`}
        >
          <RotateCw className={`${s.icon} stroke-[2.6]`} />
        </span>
      );
    case 'returnDie':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-slate-200 to-slate-500 border-white text-slate-950 shadow-sm ${s.box} ${className}`}
        >
          <Undo2 className={`${s.icon} stroke-[2.6]`} />
        </span>
      );
    case 'extraDie':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-zinc-900 to-black border-white text-white font-mono font-black tracking-tighter shadow-sm ${s.box} ${
            size === 'xs' ? 'text-[8.5px]' : size === 'sm' ? 'text-[10px]' : size === 'md' ? 'text-xs' : 'text-sm'
          } ${className}`}
        >
          +1
        </span>
      );
    case 'anyNumber':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-100 to-amber-300 border-amber-700 text-amber-950 font-black shadow-sm ${s.box} ${className}`}
        >
          {valueLabel ? (
            <span className={size === 'xs' ? 'text-[9px]' : 'text-[11px]'}>{valueLabel}</span>
          ) : (
            <Dices className={`${s.icon} stroke-[2.4]`} />
          )}
        </span>
      );
    case 'polishSilver':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-zinc-100 via-slate-300 to-slate-500 border-white text-slate-950 font-mono font-black shadow-sm ${s.box} ${
            size === 'xs' ? 'text-[8.5px]' : size === 'sm' ? 'text-[10px]' : 'text-xs'
          } ${className}`}
        >
          ±1
        </span>
      );
    case 'bomb':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-orange-400 to-red-700 border-amber-200 text-white shadow-sm ${s.box} ${className}`}
        >
          <Bomb className={`${s.icon} stroke-[2.4]`} />
        </span>
      );
    case 'heart':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-rose-400 to-red-700 border-rose-200 text-white shadow-sm ${s.box} ${className}`}
        >
          <Heart className={`${s.icon} fill-white stroke-white`} />
        </span>
      );
    case 'star':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-yellow-300 to-amber-500 border-white text-amber-950 shadow-sm ${s.box} ${className}`}
        >
          <Star className={`${s.icon} fill-amber-950`} />
        </span>
      );
    case 'threeInRow':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-indigo-400 to-indigo-700 border-indigo-100 text-white shadow-sm ${s.box} ${className}`}
        >
          <ArrowRight className={`${s.icon} stroke-[2.8]`} />
        </span>
      );
    case 'colorBlock':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-emerald-400 to-teal-700 border-emerald-100 text-white shadow-sm ${s.box} ${className}`}
        >
          <Grid2x2 className={`${s.icon} stroke-[2.4]`} />
        </span>
      );
    case 'specialDie':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-300 via-yellow-500 to-amber-700 border-amber-100 text-amber-950 shadow-sm ${s.box} ${className}`}
        >
          <Dices className={`${s.icon} stroke-[2.4]`} />
        </span>
      );
    case 'jokerExcl':
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-slate-800 to-black border-amber-300 text-amber-300 font-black shadow-sm ${s.box} ${s.text} ${className}`}
        >
          !
        </span>
      );
    case 'points':
    default:
      return (
        <span
          title={label}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-300 to-orange-500 border-amber-100 text-amber-950 font-black shadow-sm ${s.box} ${s.text} ${className}`}
        >
          {valueLabel ?? <Plus className={s.icon} />}
        </span>
      );
  }
}

interface ActionBarGraphicProps {
  icon: BonusIconKind;
  label: string;
  track: ActionTrackState;
  endBonus?: BonusIconKind;
  totalSlots?: number;
  slotLabels?: (string | null)[];
  usedMask?: boolean[]; // optional per-slot used mask (e.g. Clever³ Any Number)
  canActivate: boolean;
  onActivate: () => void;
  accentClass?: string;
}

export function ActionBarGraphic({
  icon,
  label,
  track,
  endBonus,
  totalSlots = 7,
  slotLabels,
  usedMask,
  canActivate,
  onActivate,
  accentClass = 'border-white/30 hover:border-amber-300',
}: ActionBarGraphicProps) {
  const available = usedMask
    ? usedMask.filter((u, i) => i < track.unlocked && !u).length
    : Math.max(0, track.unlocked - track.used);

  return (
    <button
      type="button"
      disabled={!canActivate}
      onClick={onActivate}
      className={`group w-full flex items-center gap-2 rounded-xl px-2 py-1.5 border bg-black/45 transition-all text-left ${
        canActivate
          ? `${accentClass} ring-1 ring-amber-400/50 hover:bg-white/10 cursor-pointer`
          : 'border-white/15 opacity-90 cursor-default'
      }`}
    >
      <BonusIcon kind={icon} size="md" className={canActivate ? 'ring-2 ring-amber-300/80' : ''} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="text-[10.5px] font-bold text-slate-100 truncate">{label}</span>
          <span
            className={`font-mono text-[10px] font-extrabold px-1.5 py-0.2 rounded ${
              available > 0 ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-400'
            }`}
          >
            {available}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {Array.from({ length: totalSlots }).map((_, i) => {
            const isUnlocked = i < track.unlocked;
            const isUsed = usedMask ? Boolean(usedMask[i]) : i < track.used;
            const isEnd = Boolean(endBonus) && i === totalSlots - 1;
            const lbl = slotLabels?.[i] ?? null;
            return (
              <span
                key={i}
                className={`relative w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-full border-2 flex items-center justify-center text-[8.5px] font-black leading-none transition-all ${
                  isUsed
                    ? 'bg-slate-700/80 border-slate-500 text-slate-300'
                    : isUnlocked
                      ? 'bg-amber-300 border-white text-slate-950 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                      : isEnd
                        ? 'bg-black/60 border-amber-400/60 text-amber-200/70'
                        : 'bg-black/50 border-slate-500/70 text-slate-500'
                }`}
              >
                {isUsed ? '×' : lbl ? lbl : ''}
              </span>
            );
          })}
          {endBonus && (
            <BonusIcon kind={endBonus} size="xs" className={track.unlocked >= totalSlots ? 'ring-2 ring-amber-300' : 'opacity-80'} />
          )}
        </div>
      </div>
    </button>
  );
}

interface BonusToastProps {
  icon: BonusIconKind;
  label: string;
  detail: string;
}

export function BonusToast({ icon, label, detail }: BonusToastProps) {
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-40 px-4 py-3 rounded-2xl bg-gradient-to-br from-[#23262A] via-[#1A1C1E] to-[#111315] text-white shadow-2xl border-2 border-amber-400 flex items-center gap-3 animate-bounce">
      <div className="relative">
        <BonusIcon kind={icon} size="lg" />
        <Sparkles className="w-3.5 h-3.5 text-amber-300 absolute -top-1.5 -right-1.5" />
      </div>
      <div>
        <div className="font-display text-base sm:text-lg font-black leading-none text-amber-300">{label}</div>
        <div className="text-[11px] font-semibold text-slate-200 mt-0.5">{detail}</div>
      </div>
    </div>
  );
}
