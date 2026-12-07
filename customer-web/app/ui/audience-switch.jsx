'use client';
import { useEffect } from 'react';
import { usePathname,useRouter,useSearchParams } from 'next/navigation';
import { useLocale } from './language-provider';
export default function AudienceSwitch({audience,kids}){
  const {t}=useLocale(),pathname=usePathname(),router=useRouter(),search=useSearchParams();
  useEffect(()=>{
    document.cookie=`rinero-audience=${audience}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.cookie=`rinero-kids=${kids?'1':'0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
  },[audience,kids]);
  function choose(nextAudience,nextKids){
    document.cookie=`rinero-audience=${nextAudience}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.cookie=`rinero-kids=${nextKids?'1':'0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
    const params=new URLSearchParams(search.toString());params.set('audience',nextAudience);params.set('kids',nextKids?'1':'0');
    if(nextAudience!==audience||nextKids!==kids){params.delete('category');params.delete('q')}
    router.push(`${pathname}?${params}`,{scroll:false});
  }
  return <div className="audience-switch"><div role="group" aria-label={t('Choose your experience')} className="adult-experiences"><button type="button" aria-pressed={audience==='men'} onClick={()=>choose('men',kids)}>{t('Men')}</button><button type="button" aria-pressed={audience==='women'} onClick={()=>choose('women',kids)}>{t('Women')}</button></div><button type="button" className="kids-switch" role="switch" aria-checked={kids} onClick={()=>choose(audience,!kids)}><span aria-hidden="true">{kids?'✓':'+'}</span>{t('Kids')}</button></div>;
}
