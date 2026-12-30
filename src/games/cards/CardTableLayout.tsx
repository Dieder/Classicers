import type { ReactNode } from 'react';
import { ArrowLeft, BookOpen, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface CardTableLayoutProps {
  title: string;
  subtitle?: string;
  muted: boolean;
  onToggleMute: () => void;
  onOpenRules: () => void;
  onNewGame: () => void;
  onBack: () => void;
  headerExtra?: ReactNode;
  children: ReactNode;
}

export function CardTableLayout({
  title,
  subtitle,
  muted,
  onToggleMute,
  onOpenRules,
  onNewGame,
  onBack,
  headerExtra,
  children,
}: CardTableLayoutProps) {
  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0E1713] text-stone-100 select-none">
      {/* Slim dark walnut header */}
      <header className="shrink-0 h-12 sm:h-13 px-2.5 sm:px-4 bg-[#261813] border-b border-[#4A3229] flex items-center justify-between gap-2 shadow-md z-30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-stone-100 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Terug</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-semibold leading-none text-amber-50 truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[10px] sm:text-[11px] text-amber-200/75 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {headerExtra}
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-semibold text-amber-100 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Spelregels</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Geluid aan' : 'Geluid uit'}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-100 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onNewGame}
            title="Nieuw spel"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Nieuw</span>
          </button>
        </div>
      </header>

      {/* Main emerald felt arena */}
      <div className="flex-1 min-h-0 relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#176B4B_0%,#0F4C35_55%,#092D1F_100%)] p-2 sm:p-3 flex flex-col">
        <div className="pointer-events-none absolute inset-2 sm:inset-3 rounded-2xl border border-amber-200/15" />
        <div className="relative flex-1 min-h-0 flex flex-col">{children}</div>
      </div>
    </div>
  );
}
