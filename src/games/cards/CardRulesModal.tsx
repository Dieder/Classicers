import { X, Target, Play, RefreshCw, Trophy, Layers } from 'lucide-react';
import { PlayingCardSvg } from './PlayingCardSvg';
import type { PlayingCard } from './types';

export interface RuleCardVisualGroup {
  label?: string;
  cards: Array<{
    card?: PlayingCard;
    faceDown?: boolean;
    wildcard?: boolean;
    oldMaidHighlight?: boolean;
    levelCard?: boolean;
    penalty?: boolean;
    badge?: string;
  }>;
  separatorAfter?: string;
}

export interface RuleExample {
  title: string;
  description: string;
  outcome?: string;
  groups: RuleCardVisualGroup[];
}

export interface CardRulebookContent {
  title: string;
  subtitle: string;
  objective: string[];
  setup: string[];
  turnFlow: string[];
  scoring: string[];
  examples: RuleExample[];
}

interface CardRulesModalProps {
  open: boolean;
  onClose: () => void;
  content: CardRulebookContent;
}

export function CardRulesModal({ open, onClose, content }: CardRulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] bg-[#FAF8F3] text-[#17201C] border-2 border-[#C8BFA9] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-4 bg-[#0F4C35] text-white border-b border-[#0B3A28] shrink-0">
          <div>
            <h2 className="font-display text-2xl font-semibold leading-tight">
              Speluitleg · {content.title}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-0.5">{content.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6">
          {/* 4 core sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-white border border-[#DED8C8] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#0F4C35]">
                <Target className="w-4 h-4 shrink-0" />
                <h3 className="font-display text-lg font-semibold">Doel van spel</h3>
              </div>
              <ul className="space-y-1.5 text-sm text-[#324039] list-disc pl-5 leading-relaxed">
                {content.objective.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#DED8C8] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#0F4C35]">
                <Play className="w-4 h-4 shrink-0" />
                <h3 className="font-display text-lg font-semibold">Start spel</h3>
              </div>
              <ul className="space-y-1.5 text-sm text-[#324039] list-disc pl-5 leading-relaxed">
                {content.setup.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#DED8C8] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#0F4C35]">
                <RefreshCw className="w-4 h-4 shrink-0" />
                <h3 className="font-display text-lg font-semibold">Spelronde</h3>
              </div>
              <ul className="space-y-1.5 text-sm text-[#324039] list-disc pl-5 leading-relaxed">
                {content.turnFlow.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-[#DED8C8] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#0F4C35]">
                <Trophy className="w-4 h-4 shrink-0" />
                <h3 className="font-display text-lg font-semibold">Puntentelling</h3>
              </div>
              <ul className="space-y-1.5 text-sm text-[#324039] list-disc pl-5 leading-relaxed">
                {content.scoring.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>
          </div>

          {/* Visual examples with real SVG cards */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-[#0F4C35] border-b border-[#DED8C8] pb-2">
              <Layers className="w-4 h-4 shrink-0" />
              <h3 className="font-display text-xl font-semibold">Voorbeelden met kaarten</h3>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {content.examples.map((ex, i) => (
                <div
                  key={i}
                  className="bg-[#0F4C35]/[0.05] border border-[#C8D8CE] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm sm:text-base text-[#17201C]">{ex.title}</h4>
                    {ex.outcome && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0F4C35] text-white">
                        {ex.outcome}
                      </span>
                    )}
                  </div>

                  {/* Card diagram on mini green felt strip */}
                  <div className="rounded-xl bg-[#0D442F] border border-[#5D4037] p-3.5 flex flex-wrap items-center gap-3 shadow-inner">
                    {ex.groups.map((grp, gi) => (
                      <div key={gi} className="flex items-center gap-3">
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="flex items-center gap-1.5">
                            {grp.cards.map((c, ci) => (
                              <PlayingCardSvg
                                key={ci}
                                card={c.card}
                                faceDown={c.faceDown}
                                size="sm"
                                wildcard={c.wildcard}
                                oldMaidHighlight={c.oldMaidHighlight}
                                levelCard={c.levelCard}
                                penalty={c.penalty}
                                badge={c.badge}
                              />
                            ))}
                          </div>
                          {grp.label && (
                            <span className="text-[11px] font-medium text-emerald-100/95 tracking-wide">
                              {grp.label}
                            </span>
                          )}
                        </div>
                        {grp.separatorAfter && (
                          <span className="text-amber-300 font-black text-base px-1">
                            {grp.separatorAfter}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <p className="text-xs sm:text-sm text-[#324039] leading-relaxed">{ex.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-7 py-3 bg-[#F2EFE7] border-t border-[#DED8C8] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] transition-colors cursor-pointer"
          >
            Begrepen, terug naar tafel
          </button>
        </div>
      </div>
    </div>
  );
}
