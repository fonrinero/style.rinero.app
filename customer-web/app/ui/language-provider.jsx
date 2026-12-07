'use client';

import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { languageCode, translate } from './translate.cjs';

const LocaleContext = createContext({ language: 'en', setLanguage: () => {}, t: (value) => value });

export function LanguageProvider({ children }) {
  const pathname = usePathname();
  const [language, updateLanguage] = useState('en');
  useEffect(() => {
    let saved;
    try { saved = localStorage.getItem('style-language'); } catch {}
    const params = new URLSearchParams(window.location.search);
    const initial = languageCode(params.get('lang') || saved || navigator.language);
    updateLanguage(initial);
    try { localStorage.setItem('style-language', initial); } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    const updateTitle = () => {
      const title = document.title.split(' | ').map(part => translate(language, part)).join(' | ');
      if (document.title !== title) document.title = title;
    };
    updateTitle();
    // Next can finish streaming metadata after hydration or a route change.
    const observer = new MutationObserver(updateTitle);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [language, pathname]);
  const value = useMemo(() => ({
    language,
    setLanguage: (next) => {
      const code = languageCode(next);
      updateLanguage(code);
      try { localStorage.setItem('style-language', code); } catch {}
      // Keep an explicit portal/email language from overriding later selections.
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', code);
        window.history.replaceState(null, '', url);
      }
    },
    t: (source, values) => translate(language, source, values)
  }), [language]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() { return useContext(LocaleContext); }

export function T({ children, text, values }) {
  const { t } = useLocale();
  const source = text ?? children;
  return typeof source === 'string' ? t(source, values) : source;
}

export function Localized({ as = 'input', ...props }) {
  const { t } = useLocale();
  const translated = { ...props };
  for (const key of ['placeholder', 'aria-label', 'title', 'alt']) {
    if (typeof translated[key] === 'string') translated[key] = t(translated[key]);
  }
  return createElement(as, translated);
}
