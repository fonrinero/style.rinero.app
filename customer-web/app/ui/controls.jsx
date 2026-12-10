'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale } from './language-provider';

// Colour themes. The choice is saved on this device only (no account or database change).
export const THEMES = ['dark', 'light', 'sea'];
const THEME_NAMES = {
  en: { dark: 'Night gold', light: 'Day cream', sea: 'Deep sea', label: 'Colour theme' },
  el: { dark: 'Νυχτερινό χρυσό', light: 'Κρεμ ημέρας', sea: 'Βαθύ μπλε', label: 'Χρωματικό θέμα' },
  es: { dark: 'Noche dorada', light: 'Crema de día', sea: 'Mar profundo', label: 'Tema de color' }
};
export function savedTheme() {
  try {
    const value = localStorage.getItem('style-theme');
    return THEMES.includes(value) ? value : 'dark';
  } catch {
    return 'dark';
  }
}
export function applyTheme(theme) {
  const next = THEMES.includes(theme) ? theme : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('style-theme', next); } catch {}
  window.dispatchEvent(new CustomEvent('style-theme-change', { detail: { theme: next } }));
  return next;
}

export default function Controls() {
  const { language, setLanguage } = useLocale();
  const [theme, setTheme] = useState('dark');
  const [open, setOpen] = useState(false);
  const picker = useRef(null);
  const names = THEME_NAMES[language] || THEME_NAMES.en;
  useEffect(() => {
    const current = savedTheme();
    setTheme(current);
    document.documentElement.dataset.theme = current;
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!picker.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  function changeLanguage(event) {
    setLanguage(event.target.value);
  }
  function choose(next) {
    setTheme(applyTheme(next));
    setOpen(false);
  }
  return <><select value={language} onChange={changeLanguage} aria-label={language === 'el' ? 'Γλώσσα' : language === 'es' ? 'Idioma' : 'Language'}><option value="en">EN</option><option value="el">ΕΛ</option><option value="es">ES</option></select>
    <div className="theme-picker" ref={picker}>
      <button type="button" className="icon-button" aria-label={`${names.label}: ${names[theme]}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}><span className={`theme-swatch theme-swatch-${theme}`} aria-hidden="true" /></button>
      {open && <div className="theme-picker-menu" role="radiogroup" aria-label={names.label}>
        {THEMES.map(option => <button type="button" key={option} role="radio" aria-checked={theme === option} onClick={() => choose(option)}><span className={`theme-swatch theme-swatch-${option}`} aria-hidden="true" />{names[option]}</button>)}
      </div>}
    </div></>;
}
