import AudiencePicker, { useAudience } from '../audience-picker';
import { userMessage } from "../translate.cjs";
import { useLocale, LanguagePicker, nativeLanguageHeaders } from "../language-provider";
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, Pressable, View, StyleSheet, Linking } from 'react-native';
import { useLocalSearchParams, Link } from 'expo-router';
const API = process.env.EXPO_PUBLIC_STYLE_API_URL || 'https://style.rinero.app';
export default function Search() {
  const {
    t,
    language
  } = useLocale();
  const params = useLocalSearchParams();
  const {audience,kids,change}=useAudience(params.audience,params.kids);
  const [category,setCategory]=useState(String(params.category||''));
  const [query, setQuery] = useState(String(params.q || ''));
  const [city, setCity] = useState(String(params.city || ''));
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true);
    setError('');
    try {
      const url = new URL('/api/v1/shops', API);
      if (query) url.searchParams.set('q', query);
      if (city) url.searchParams.set('city', city);
      url.searchParams.set('audience',audience);url.searchParams.set('kids',kids?'1':'0');
      if (category) url.searchParams.set('category',category);
      const r = await fetch(url, {
        headers: nativeLanguageHeaders()
      });
      if (!r.ok) throw new Error('Shop search is temporarily unavailable.');
      const data = await r.json();
      setShops(data.shops || []);
    } catch (e) {
      setError(userMessage(e, 'Could not connect to shop search.'));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [audience,kids]);
  return <ScrollView contentContainerStyle={s.page}><LanguagePicker /><AudiencePicker audience={audience} kids={kids} onChange={(nextAudience,nextKids)=>{if(nextAudience!==audience||nextKids!==kids)setCategory('');change(nextAudience,nextKids)}}/><Link href="/" style={s.back}>{t("\u2190 Style by Rinero")}</Link><Text style={s.kicker}>{t("DISCOVER LOCAL SERVICES")}</Text><Text style={s.title}>{t("Find your people.")}</Text><TextInput style={s.input} value={query} onChangeText={setQuery} placeholder={t("Service, salon or professional")} placeholderTextColor="#91a3af" /><TextInput style={s.input} value={city} onChangeText={setCity} placeholder={t("Town or area")} placeholderTextColor="#91a3af" /><Pressable onPress={load} style={s.button}><Text style={s.buttonText}>{t("Search shops")}</Text></Pressable>{loading ? <ActivityIndicator color="#38cad9" style={{
      marginTop: 28
    }} /> : error ? <Text style={s.error}>{t(error)}</Text> : shops.length === 0 ? <Text style={s.copy}>{t("No shops found yet for this search.")}</Text> : shops.map(shop => <View key={`${shop.business_id}-${shop.location_id}`} style={s.card}><Text style={s.category}>{t(shop.category)}</Text><Text style={s.name}>{shop.name}</Text><Text style={s.copy}>{[shop.location_name, shop.city].filter(Boolean).join(' · ')}</Text><Text style={s.copy}>{t("{count} services", {
          count: shop.service_count
        })}{shop.from_price_cents != null ? ` · ${t('From {amount}', {
          amount: new Intl.NumberFormat(language, {
            style: 'currency',
            currency: 'EUR'
          }).format(shop.from_price_cents / 100)
        })}` : ''}</Text><Pressable onPress={() => Linking.openURL(`${API}/shops/${shop.business_id}?lang=${language}&audience=${audience}&kids=${kids?'1':'0'}`)}><Text style={s.link}>{t("See shop and services \u2197")}</Text></Pressable></View>)}</ScrollView>;
}
const s = StyleSheet.create({
  page: {
    padding: 22,
    paddingTop: 60,
    paddingBottom: 50,
    gap: 13
  },
  back: {
    color: '#38cad9',
    fontWeight: '700',
    marginBottom: 25
  },
  kicker: {
    fontSize: 10,
    color: '#38cad9',
    fontWeight: '800',
    letterSpacing: 1.4
  },
  title: {
    fontSize: 36,
    color: '#f4f6f7',
    fontWeight: '800',
    marginBottom: 10
  },
  input: {
    backgroundColor: '#14212c',
    borderColor: '#2a4050',
    borderWidth: 1,
    borderRadius: 12,
    color: '#f4f6f7',
    padding: 15
  },
  button: {
    backgroundColor: '#ff9147',
    borderRadius: 12,
    padding: 15,
    alignItems: 'center'
  },
  buttonText: {
    fontWeight: '800',
    color: '#15191d'
  },
  copy: {
    color: '#a6b5bf',
    lineHeight: 22
  },
  error: {
    color: '#ff998d',
    marginTop: 15
  },
  card: {
    padding: 18,
    backgroundColor: '#121c26',
    borderColor: '#2a4050',
    borderWidth: 1,
    borderRadius: 16,
    gap: 5,
    marginTop: 7
  },
  category: {
    color: '#38cad9',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase'
  },
  name: {
    color: '#f4f6f7',
    fontSize: 20,
    fontWeight: '800'
  },
  link: {
    color: '#ff9147',
    fontWeight: '700',
    marginTop: 10
  }
});
