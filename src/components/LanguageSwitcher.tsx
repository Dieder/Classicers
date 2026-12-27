import { Check, ChevronDown, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS } from '../i18n/types';

export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeOption = LANGUAGE_OPTIONS.find((opt) => opt.code === lang) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t.nav.language}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4CEC1] bg-white hover:border-[#0F4C35]/50 text-[#17201C] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Globe className="w-3.5 h-3.5 text-[#4D5A54]" aria-hidden="true" />
        <span aria-hidden="true">{activeOption.flag}</span>
        <span>{activeOption.shortLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#64706A] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.nav.language}
          className="absolute right-0 mt-2 w-48 bg-white border border-[#D4CEC1] rounded-xl shadow-lg p-1.5 z-50"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const selected = opt.code === lang;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setLang(opt.code);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#EEF4F0] text-[#0F4C35] font-semibold'
                    : 'text-[#17201C] hover:bg-[#F4F2EC]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base leading-none" aria-hidden="true">
                    {opt.flag}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </span>
                {selected && <Check className="w-4 h-4 shrink-0 text-[#0F4C35]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
