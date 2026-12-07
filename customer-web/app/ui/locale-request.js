import { languageCode } from './translate.cjs';

export function localeHeaders() {
  let language = 'en';
  if (typeof window !== 'undefined') {
    let saved;
    try { saved = localStorage.getItem('style-language'); } catch {}
    language = languageCode(new URLSearchParams(window.location.search).get('lang') || saved || navigator.language);
  }
  return { 'Accept-Language': language };
}
