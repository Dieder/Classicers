import {
  ArrowLeftRight,
  Bomb,
  Crown,
  Flame,
  HelpCircle,
  Lock,
  Palette,
  Snowflake,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import type { PowerDieFace, TreasureType } from '../types';

/** Prominent visual Joker playing-card badge with unmistakable artwork. */
export function JokerCardBadge({
  remaining,
  total,
  locked = 0,
  used = 0,
  compact = false,
  className = '',
}: {
  remaining: number;
  total: number;
  locked?: number;
  used?: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border-2 border-amber-400/80 bg-gradient-to-br from-[#23192D] via-[#1B1F2A] to-[#2B1F12] shadow-md ${
        compact ? 'px-2 py-1' : 'px-3 py-2'
      } ${className}`}
      title={`Jokers: ${remaining} beschikbaar van ${total}`}
    >
      {/* Bespoke Joker Hat Emblem SVG */}
      <div
        className={`relative shrink-0 rounded-lg border border-amber-300 bg-gradient-to-br from-amber-50 to-orange-100 flex items-center justify-center shadow-inner ${
          compact ? 'w-7 h-9' : 'w-10 h-12'
        }`}
      >
        <svg viewBox="0 0 40 48" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Card corner J */}
          <text x="4" y="10" fontSize="8" fontWeight="900" fill="#b91c1c" fontFamily="serif">
            J
          </text>
          {/* Jester hat */}
          <path
            d="M8 24 C7 14, 14 11, 17 17 C18 11, 22 9, 23 17 C26 11, 33 14, 32 24 Z"
            fill="#9333ea"
            stroke="#1e1b4b"
            strokeWidth="1.4"
          />
          <path d="M14 23 L17 17 L20 24 Z" fill="#f59e0b" />
          <path d="M20 24 L23 17 L26 23 Z" fill="#ef4444" />
          {/* Hat bells */}
          <circle cx="9.5" cy="15.5" r="2.5" fill="#fbbf24" stroke="#78350f" strokeWidth="0.9" />
          <circle cx="20" cy="10" r="2.6" fill="#22c55e" stroke="#14532d" strokeWidth="0.9" />
          <circle cx="30.5" cy="15.5" r="2.5" fill="#fbbf24" stroke="#78350f" strokeWidth="0.9" />
          {/* Smiling face */}
          <circle cx="20" cy="30" r="7.5" fill="#fde68a" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="17.2" cy="28.8" r="1.2" fill="#18181b" />
          <circle cx="22.8" cy="28.8" r="1.2" fill="#18181b" />
          <path d="M16.5 32.5 Q20 35.8 23.5 32.5" fill="none" stroke="#b91c1c" strokeWidth="1.6" strokeLinecap="round" />
          {/* Collar */}
          <path d="M11 39 L15 35.5 L20 40 L25 35.5 L29 39 L20 44 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1" />
        </svg>
      </div>

      <div className="leading-tight min-w-0">
        <div className="text-[9.5px] font-black uppercase tracking-wider text-amber-300">
          Jokers
        </div>
        <div className={`font-mono font-black text-white tabular-nums ${compact ? 'text-sm' : 'text-lg'}`}>
          {remaining}
          <span className="text-xs text-amber-200/70 font-bold">/{total}</span>
        </div>
        {!compact && (locked > 0 || used > 0) && (
          <div className="flex items-center gap-1.5 text-[9.5px] text-slate-300 mt-0.5">
            {used > 0 && <span>{used} gebr.</span>}
            {locked > 0 && (
              <span className="inline-flex items-center gap-0.5 text-amber-200/80">
                <Lock className="w-2.5 h-2.5" />
                {locked} slot
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const POWER_DIE_STYLE: Record<PowerDieFace, string> = {
  bomb: 'from-red-600 via-orange-600 to-amber-500 border-red-200 text-white',
  lightning: 'from-amber-400 via-yellow-400 to-sky-400 border-yellow-100 text-slate-950',
  rainbow: 'from-rose-500 via-amber-400 to-sky-500 border-white text-slate-950',
  freeze: 'from-cyan-400 via-sky-500 to-blue-600 border-cyan-100 text-white',
  swap: 'from-violet-600 via-fuchsia-600 to-pink-500 border-violet-200 text-white',
  wild: 'from-emerald-500 via-teal-500 to-indigo-600 border-emerald-100 text-white',
};

export function PowerDieIcon({
  face,
  size = 'md',
}: {
  face: PowerDieFace;
  size?: 'sm' | 'md' | 'lg';
}) {
  const box =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 rounded-2xl'
        : 'w-9 h-9 rounded-xl';
  const ic = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  return (
    <span
      className={`inline-flex items-center justify-center border-2 bg-gradient-to-br shadow-md shrink-0 ${POWER_DIE_STYLE[face]} ${box}`}
    >
      {face === 'bomb' && <Bomb className={ic} />}
      {face === 'lightning' && <Zap className={ic} />}
      {face === 'rainbow' && <Palette className={ic} />}
      {face === 'freeze' && <Snowflake className={ic} />}
      {face === 'swap' && <ArrowLeftRight className={ic} />}
      {face === 'wild' && <Wand2 className={ic} />}
    </span>
  );
}

export function TreasureChestIcon({
  type,
  locked = false,
  claimed = false,
  size = 'sm',
}: {
  type: TreasureType;
  locked?: boolean;
  claimed?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const cls =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'md'
        ? 'w-6 h-6'
        : 'w-4.5 h-4.5';

  const palette: Record<TreasureType, { body: string; trim: string; glow: string }> = {
    bronze: { body: '#b45309', trim: '#f59e0b', glow: '#fef3c7' },
    silver: { body: '#64748b', trim: '#e2e8f0', glow: '#f8fafc' },
    gold: { body: '#ca8a04', trim: '#fef08a', glow: '#ffffff' },
    magic: { body: '#7e22ce', trim: '#f0abfc', glow: '#67e8f9' },
  };
  const p = palette[type];

  return (
    <span className={`relative inline-flex items-center justify-center ${cls} ${locked ? 'opacity-45 grayscale' : ''}`}>
      <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-sm" aria-hidden="true">
        <path
          d="M3 10 Q3 5 12 5 Q21 5 21 10 L21 19 Q21 20 20 20 L4 20 Q3 20 3 19 Z"
          fill={p.body}
          stroke="#111827"
          strokeWidth="1.5"
        />
        <rect x="3" y="10" width="18" height="2.4" fill={p.trim} stroke="#111827" strokeWidth="0.9" />
        <rect x="10.2" y="9.2" width="3.6" height="4.5" rx="0.8" fill={p.glow} stroke="#111827" strokeWidth="0.9" />
        {type === 'magic' && !locked && (
          <circle cx="12" cy="7.5" r="1.4" fill="#67e8f9" />
        )}
        {locked && (
          <path d="M3 3 L21 21 M21 3 L3 21" stroke="#dc2626" strokeWidth="2.8" strokeLinecap="round" />
        )}
        {claimed && !locked && (
          <circle cx="18.5" cy="5.5" r="4" fill="#10b981" stroke="#fff" strokeWidth="1" />
        )}
      </svg>
    </span>
  );
}

export function MysteryTileIcon({
  locked = false,
  size = 'sm',
}: {
  locked?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const cls = size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  return (
    <span className={`relative inline-flex items-center justify-center ${locked ? 'opacity-40 grayscale' : ''}`}>
      <HelpCircle
        className={`${cls} text-fuchsia-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] fill-purple-800/90`}
      />
      {locked && (
        <span className="absolute inset-0 flex items-center justify-center text-red-500 font-black text-[11px] leading-none">
          ×
        </span>
      )}
    </span>
  );
}

export function ExplosionTileIcon({ size = 'sm' }: { size?: 'xs' | 'sm' | 'md' }) {
  const cls = size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  return <Flame className={`${cls} text-orange-100 fill-red-600 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]`} />;
}

export function ChainBanner({
  count,
  bonus,
  summary,
}: {
  count: number;
  bonus: number;
  summary: string;
}) {
  return (
    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-500 to-rose-600 px-4 py-2.5 text-white shadow-xl flex flex-wrap items-center justify-between gap-2 animate-pulse">
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
          <Sparkles className="w-5 h-5 text-yellow-100" />
        </span>
        <div>
          <div className="font-display text-lg sm:text-xl font-black tracking-wide leading-none drop-shadow">
            CHAIN REACTION ×{count}! +{bonus} BONUS
          </div>
          {summary && <div className="text-[11px] font-semibold text-amber-100 mt-0.5">{summary}</div>}
        </div>
      </div>
      <Crown className="w-6 h-6 text-yellow-200 shrink-0" />
    </div>
  );
}
