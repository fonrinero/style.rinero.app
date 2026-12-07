import { createContext, useContext, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { languageCode, translate } from './translate.cjs';

const Locale = createContext({ language: 'en', setLanguage: () => {}, t: value => value });
let selectedLanguage = 'en';
export function nativeLanguageHeaders() { return { 'Accept-Language': selectedLanguage }; }
export function LanguageProvider({ children }) {
  const [language, updateLanguage] = useState('en');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync('style_language').then(saved => {
      if (!active) return;
      selectedLanguage = languageCode(saved || Intl.DateTimeFormat().resolvedOptions().locale);
      updateLanguage(selectedLanguage);
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  function setLanguage(value) {
    selectedLanguage = languageCode(value);
    updateLanguage(selectedLanguage);
    SecureStore.setItemAsync('style_language', selectedLanguage).catch(() => {});
  }
  if (!ready) return null;
  return <Locale.Provider value={{ language, setLanguage, t: (source, values) => translate(language, source, values) }}>{children}</Locale.Provider>;
}
export function useLocale() { return useContext(Locale); }
export function LanguagePicker() {
  const { language, setLanguage, t } = useLocale();
  return <View style={styles.row} accessibilityLabel={t('Language')}>
    {[['en','English'],['el','Ελληνικά'],['es','Español']].map(([code,label]) => <Pressable key={code} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: language === code }} onPress={() => setLanguage(code)} style={[styles.button, language === code && styles.selected]}><Text style={styles.label}>{label}</Text></Pressable>)}
  </View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }, button: { paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: '#34495a', borderRadius: 10 }, selected: { backgroundColor: '#254650', borderColor: '#38cad9' }, label: { color: '#f4f6f7', fontWeight: '700' } });
