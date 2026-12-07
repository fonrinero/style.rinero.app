import { useEffect,useState } from 'react';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useLocale } from './language-provider';
export function useAudience(initialAudience,initialKids){
  const [audience,setAudience]=useState(initialAudience==='women'?'women':'men'),[kids,setKids]=useState(initialKids==='1');
  useEffect(()=>{let active=true;Promise.all([SecureStore.getItemAsync('style_audience'),SecureStore.getItemAsync('style_kids')]).then(([savedAudience,savedKids])=>{if(active){setAudience(initialAudience==='men'||initialAudience==='women'?initialAudience:savedAudience==='women'?'women':'men');setKids(initialKids==='0'||initialKids==='1'?initialKids==='1':savedKids==='1')}}).catch(()=>{});return()=>{active=false}},[initialAudience,initialKids]);
  function change(nextAudience,nextKids){setAudience(nextAudience);setKids(nextKids);SecureStore.setItemAsync('style_audience',nextAudience).catch(()=>{});SecureStore.setItemAsync('style_kids',nextKids?'1':'0').catch(()=>{})}
  return {audience,kids,change};
}
export default function AudiencePicker({audience,kids,onChange}){
  const {t}=useLocale();return <View style={s.row} accessibilityLabel={t('Choose your experience')}>{['men','women'].map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:audience===value}} onPress={()=>onChange(value,kids)} style={[s.button,audience===value&&s.active]}><Text style={s.label}>{t(value==='men'?'Men':'Women')}</Text></Pressable>)}<Pressable accessibilityRole="switch" accessibilityState={{checked:kids}} onPress={()=>onChange(audience,!kids)} style={[s.button,kids&&s.kids]}><Text style={s.label}>{kids?'✓ ':''}{t('Kids')}</Text></Pressable></View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{paddingVertical:12,paddingHorizontal:18,borderWidth:1,borderColor:'#40515d',borderRadius:99},active:{backgroundColor:'#33414b',borderColor:'#e1c283'},kids:{backgroundColor:'#174745',borderColor:'#66d8c6'},label:{color:'#fff',fontWeight:'700'}});
