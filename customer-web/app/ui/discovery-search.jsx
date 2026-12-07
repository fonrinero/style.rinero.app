'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { audienceParams } from './audience';
import { useLocale } from './language-provider';
export default function DiscoverySearch({ cities = [], compact = false, initialQuery = '', initialCity = '', audience='men', kids=false, category='' }) {
  const {t}=useLocale(),router=useRouter();const [city,setCity]=useState(initialCity),[query,setQuery]=useState(initialQuery),[locating,setLocating]=useState(false),[error,setError]=useState('');
  function submit(event){event.preventDefault();const params=audienceParams(audience,kids,category?{category}:{});if(city.trim())params.set('city',city.trim());if(query.trim())params.set('q',query.trim());router.push(`/search?${params}`)}
  function nearMe(){
    setError('');if(!navigator.geolocation){setError(t('Location is unavailable. Search by town instead.'));return;}
    setLocating(true);navigator.geolocation.getCurrentPosition(position=>{setLocating(false);const params=audienceParams(audience,kids,{lat:String(position.coords.latitude),lng:String(position.coords.longitude),...(category?{category}:{})});if(query.trim())params.set('q',query.trim());router.push(`/search?${params}`)},()=>{setLocating(false);setError(t('Location was not shared. Search by town instead.'))},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
  }
  return <div className={`discovery-search${compact?' compact':''}`}><form onSubmit={submit}><label><span aria-hidden="true">⌖</span><input name="city" list="rinero-cities" value={city} onChange={event=>setCity(event.target.value)} placeholder={t('Choose your town or area')} aria-label={t('Town or area')} autoComplete="address-level2" /></label><label className="service-search"><input name="q" value={query} onChange={event=>setQuery(event.target.value)} placeholder={t('Service, salon or professional')} aria-label={t('Service, salon or professional')} /></label><button className="button button-orange" type="submit">{t('Find my appointment')}</button><datalist id="rinero-cities">{cities.map(name=><option key={name} value={name}/>)}</datalist></form><button type="button" className="near-me" onClick={nearMe} disabled={locating}>{t(locating?'Finding your location…':'Use my location')}</button>{error&&<p className="search-error" role="status">{error}</p>}</div>;
}
