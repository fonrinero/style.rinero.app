'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { languageCode, translate } from './translate.cjs';

const Locale = createContext({ language: 'en', setLanguage: () => {} });
export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState('en');
  useEffect(() => {
    let saved;
    try { saved = localStorage.getItem('style-language'); } catch {}
    setLanguage(languageCode(saved || navigator.language));
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    const updateTitle = () => {
      const title = document.title.split(' | ').map(part => translate(language, part)).join(' | ');
      if (document.title !== title) document.title = title;
    };
    updateTitle();
    const observer = new MutationObserver(updateTitle);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [language]);
  function changeLanguage(value) {
    const code = languageCode(value);
    setLanguage(code);
    try { localStorage.setItem('style-language', code); } catch {}
  }
  return <Locale.Provider value={{ language, setLanguage: changeLanguage }}>{children}</Locale.Provider>;
}
export function T({ children }) {
  const { language } = useContext(Locale);
  return translate(language, children);
}
export function LanguagePicker() {
  const { language, setLanguage } = useContext(Locale);
  return <select className="portal-language" aria-label={translate(language, 'Language')} value={language} onChange={event => setLanguage(event.target.value)}>
    <option value="en">English</option><option value="el">Ελληνικά</option><option value="es">Español</option>
  </select>;
}
export function BusinessLink({ href, children, ...props }) {
  const { language } = useContext(Locale);
  const url = new URL(href);
  url.searchParams.set('lang', language);
  return <a {...props} href={url.toString()}>{children}</a>;
}
