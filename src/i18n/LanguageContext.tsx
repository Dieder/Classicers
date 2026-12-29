import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { GameCatalogItem, GameType } from '../types/game';
import {
  LANGUAGE_OPTIONS,
  type LanguageCode,
  type LocaleBundle,
  type LocalizedGameText,
} from './types';
import { EN } from './locales/en';
import { DE } from './locales/de';
import { FR } from './locales/fr';
import { ES } from './locales/es';
import { NL } from './locales/nl';
import { PL } from './locales/pl';
import { IT } from './locales/it';
import { PT } from './locales/pt';
import { TR } from './locales/tr';

const STORAGE_KEY = 'tablehouse_lang_v1';

const LOCALES: Record<LanguageCode, LocaleBundle> = {
  en: EN,
  de: DE,
  fr: FR,
  es: ES,
  nl: NL,
  pl: PL,
  it: IT,
  pt: PT,
  tr: TR,
};

const SUPPORTED_CODES = new Set<LanguageCode>(LANGUAGE_OPTIONS.map((opt) => opt.code));

function isLanguageCode(value: string | null | undefined): value is LanguageCode {
  return !!value && SUPPORTED_CODES.has(value as LanguageCode);
}

function detectInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isLanguageCode(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }

  if (typeof navigator !== 'undefined') {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const candidate of candidates) {
      if (!candidate) continue;
      const prefix = candidate.toLowerCase().slice(0, 2);
      if (isLanguageCode(prefix)) return prefix;
    }
  }

  return 'en';
}

export function formatMessage(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = vars[key];
    return value !== undefined ? String(value) : match;
  });
}

interface I18nContextValue {
  lang: LanguageCode;
  setLang: (next: LanguageCode) => void;
  t: LocaleBundle;
  format: (template: string, vars?: Record<string, string | number>) => string;
  getGameText: (gameType: GameType) => LocalizedGameText;
  getLocalizedGame: (game: GameCatalogItem) => GameCatalogItem;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(detectInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
  }, [lang]);

  const setLang = useCallback((next: LanguageCode) => {
    if (isLanguageCode(next)) {
      setLangState(next);
    }
  }, []);

  const t = LOCALES[lang];

  const getGameText = useCallback(
    (gameType: GameType): LocalizedGameText => {
      const localized = t.games[gameType] ?? EN.games[gameType];
      if (localized) return localized;
      return {
        title: gameType.charAt(0).toUpperCase() + gameType.slice(1),
        subtitle: '',
        players: '1–2 Players',
        duration: '10–20 min',
        difficultyLabel: 'Medium',
        description: '',
        rules: ['', '', ''],
        aiNote: '',
      };
    },
    [t],
  );

  const getLocalizedGame = useCallback(
    (game: GameCatalogItem): GameCatalogItem => {
      const loc = t.games[game.id];
      if (!loc) return game;
      return {
        ...game,
        title: loc.title ?? game.title,
        subtitle: loc.subtitle,
        players: loc.players,
        duration: loc.duration,
        difficultyLabel: loc.difficultyLabel,
        description: loc.description,
        rules: loc.rules,
        aiNote: loc.aiNote,
      };
    },
    [t],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t,
      format: formatMessage,
      getGameText,
      getLocalizedGame,
    }),
    [lang, setLang, t, getGameText, getLocalizedGame],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return ctx;
}
