'use strict';
const messages = require('./messages.json');
const languages = ['en', 'el', 'es'];
const reverse = new Map(Object.values(messages).flatMap(locale => Object.entries(locale).map(([source, target]) => [target, source])));
function languageCode(value) {
  const code = String(value || '').split(/[-_,;]/)[0].trim().toLowerCase();
  return languages.includes(code) ? code : 'en';
}
function translate(language, source, values = {}) {
  if (typeof source !== 'string') return source;
  const code = languageCode(language);
  const original = source.trim();
  const key = reverse.get(original) || original;
  let output = messages[code]?.[key] || key;
  return source.slice(0, source.indexOf(original)) + Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), output) + source.slice(source.indexOf(original) + original.length);
}
function userMessage(error, fallback = 'The request could not be completed.') {
  const message = typeof error === 'string' ? error : error?.message;
  if (typeof message !== 'string') return fallback;
  const key = message.trim();
  return Object.hasOwn(messages.el, key) || reverse.has(key) ? message : fallback;
}
module.exports = { languages, languageCode, translate, userMessage };
