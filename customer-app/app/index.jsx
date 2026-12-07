import AudiencePicker, { useAudience } from '../audience-picker';
import { useLocale, LanguagePicker } from "../language-provider";
import { View, Text, Image, Pressable, TextInput, ScrollView, StyleSheet } from 'react-native';
import { Link } from 'expo-router';
import { useState } from 'react';
const groups = ['Barbers', 'Hair salons', 'Nails', 'Beauty & wellness'];
export default function Home() {
  const {
    t
  } = useLocale();
  const {audience,kids,change}=useAudience();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  return <ScrollView contentContainerStyle={s.page}><LanguagePicker /><AudiencePicker audience={audience} kids={kids} onChange={change}/><Image source={kids?require('../assets/kids.jpg'):audience==='women'?require('../assets/women.jpg'):require('../assets/men.jpg')} style={{width:'100%',height:190,borderRadius:18}} accessibilityIgnoresInvertColors /><View style={s.top}><Text style={s.brand}>style<Text style={{
          color: '#ff9147'
        }}>.</Text>rinero</Text><Link href="/account" style={s.account}>{t("Sign in")}</Link></View><Text style={s.kicker}>{t(kids?'LITTLE PEOPLE. BIG SMILES.':audience==='women'?'YOUR BEAUTY. YOUR WAY.':'YOUR NEXT GOOD HAIR DAY STARTS HERE')}</Text><Text style={s.title}>{t(kids?'Little haircuts,':audience==='women'?'A little time,':'Find your style.')}{'\n'}<Text style={s.orange}>{t(kids?'happy little moments.':audience==='women'?'beautifully yours.':'Book your person.')}</Text></Text><Text style={s.copy}>{t(kids?'Find child-friendly salons and services. Book for your child through a family profile.':audience==='women'?'Hair, nails, beauty and a little time for you. Find your salon, your person, your moment.':'Barbers, hairdressers, nails and feel-good care — nearby, with clear prices and real availability.')}</Text><TextInput style={s.input} value={query} onChangeText={setQuery} placeholder={t("Service, salon or professional")} placeholderTextColor="#91a3af" /><TextInput style={s.input} value={city} onChangeText={setCity} placeholder={t("Town or area")} placeholderTextColor="#91a3af" /><Link href={{
      pathname: '/search',
      params: {
        q: query,
        audience,kids:kids?'1':'0',
        city
      }
    }} asChild><Pressable style={s.button}><Text style={s.buttonText}>{t("Find a time \u2197")}</Text></Pressable></Link><Text style={s.section}>{t("Explore services")}</Text>{groups.map((x, i) => <Link key={x} href={{
      pathname: '/search',
      params: {
        audience,kids:kids?'1':'0',
        category: ['barber', 'hair', 'nails', 'beauty'][i]
      }
    }} asChild><Pressable style={s.row}><Text style={s.rowIcon}>{['✂', '✳', '✦', '◌'][i]}</Text><Text style={s.rowText}>{t(x)}</Text><Text style={s.arrow}>↗</Text></Pressable></Link>)}<Text style={s.note}>{t("Bookings and account sign-in connect to the shared Style by Rinero service.")}</Text></ScrollView>;
}
const s = StyleSheet.create({
  page: {
    padding: 24,
    paddingTop: 68,
    paddingBottom: 60,
    gap: 15
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28
  },
  brand: {
    color: '#f4f6f7',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -1
  },
  account: {
    color: '#ff9147',
    fontWeight: '800',
    padding: 10,
    borderColor: '#5a3b2d',
    borderWidth: 1,
    borderRadius: 10
  },
  kicker: {
    fontSize: 11,
    color: '#38cad9',
    fontWeight: '800',
    letterSpacing: 1.5
  },
  title: {
    fontSize: 43,
    lineHeight: 48,
    fontWeight: '800',
    color: '#f4f6f7',
    letterSpacing: -1.5
  },
  orange: {
    color: '#ff9147'
  },
  copy: {
    fontSize: 16,
    lineHeight: 25,
    color: '#a6b5bf',
    marginBottom: 8
  },
  input: {
    backgroundColor: '#14212c',
    borderColor: '#2a4050',
    borderWidth: 1,
    borderRadius: 13,
    color: '#f4f6f7',
    padding: 16,
    fontSize: 15
  },
  button: {
    backgroundColor: '#ff9147',
    borderRadius: 13,
    padding: 17,
    alignItems: 'center'
  },
  buttonText: {
    color: '#15191d',
    fontWeight: '800',
    fontSize: 16
  },
  section: {
    color: '#f4f6f7',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 30,
    marginBottom: 2
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderColor: '#2a4050',
    backgroundColor: '#121c26',
    borderRadius: 14,
    padding: 14
  },
  rowIcon: {
    fontSize: 21,
    color: '#38cad9',
    width: 28
  },
  rowText: {
    flex: 1,
    color: '#f4f6f7',
    fontWeight: '700'
  },
  arrow: {
    fontSize: 20,
    color: '#ff9147'
  },
  note: {
    color: '#93a5b1',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 20
  }
});
