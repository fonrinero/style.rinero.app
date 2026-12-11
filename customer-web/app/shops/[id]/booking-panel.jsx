'use client';

import { userMessage } from "../../ui/translate.cjs";
import { localeHeaders } from '../../ui/locale-request';
import { T, useLocale } from "../../ui/language-provider";
import Link from 'next/link';
import { dateBounds, instant } from '../../business-account/calendar-dates.cjs';
import { audienceHref, serviceAudience } from '../../ui/audience';
import { useEffect, useMemo, useRef, useState } from 'react';
async function api(path, options = {}) {
  const response = await fetch(`/api/v1/${path}`, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...localeHeaders(),
      ...(options.body ? {
        'Content-Type': 'application/json'
      } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'The request could not be completed.'),{status:response.status});
  return data;
}
function money(cents, language) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'EUR'
  }).format(Number(cents || 0) / 100);
}
export default function BookingPanel({
  shopId, audience='men', kids=false
}) {
  const {
    t,
    language
  } = useLocale();
  const [step, setStep] = useState(0);
  const panelRef = useRef(null);
  const nextResults = useRef(null);
  const [data, setData] = useState(null);
  const [reload,setReload]=useState(0),[accountError,setAccountError]=useState(''),[profileError,setProfileError]=useState('');
  const initialized=useRef(false);
  const loadIdentity=useRef(0);
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState(()=>dateBounds('Europe/Dublin').today);
  const [profileId, setProfileId] = useState(kids?'':'self');
  const [professionalId, setProfessionalId] = useState('');
  const [slots, setSlots] = useState([]);
  const requestId = useRef(0);
  const attemptedRestore = useRef(false);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [finding, setFinding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;const identity=++loadIdentity.current;setLoading(true);setAccountError('');setProfileError('');setError('');
    Promise.all([api(`shops/${encodeURIComponent(shopId)}/booking-options`), api('auth/me').catch(e => e.status===401 ? null : {error:'Your account could not be checked. Retry before continuing.'})]).then(async ([shop, account]) => {
      if (!live) return;
      setData(shop);
      setUser(account?.user || null);setAccountError(account?.error || '');if(!account?.user&&!account?.error)setProfiles([]);if(reload>0&&account?.user)window.dispatchEvent?.(new Event('rinero-session'));
      if(!initialized.current){
      const requested=new URLSearchParams(window.location.search);
      setServiceId(shop.services?.find(service=>service.id===requested.get('service_id'))?.id || shop.services?.[0]?.id || '');
      setProfessionalId(shop.professionals?.find(person=>person.id===requested.get('professional_id'))?.id || '');

      setLocationId(shop.locations?.find(location=>location.id===requested.get('location_id'))?.id || shop.locations?.[0]?.id || '');
      const requestedLocation=shop.locations?.find(l=>l.id===requested.get('location_id'))||shop.locations?.[0];const limits=dateBounds(requestedLocation?.timezone||'Europe/Dublin');
      setDate(/^\d{4}-\d{2}-\d{2}$/.test(requested.get('date')||'')&&requested.get('date')>=limits.today&&requested.get('date')<=limits.last?requested.get('date'):limits.today);
      if (requested.get('family_profile_id')) setProfileId(requested.get('family_profile_id'));
      initialized.current=true;}
      if (account?.user) {
        try{const result=await api('me/family-profiles');if(live&&identity===loadIdentity.current)setProfiles(result.profiles||[]);}catch{if(live&&identity===loadIdentity.current)setProfileError('Family profiles could not be loaded. Retry to book for a family member.');}
      }
    }).catch(err => {
      if (live) setError(userMessage(err, "The request could not be completed."));
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [shopId,reload]);
  useEffect(() => {
    requestId.current++; setFinding(false); setSelected(null); setStep(value=>value===3?2:value);
    const restored=nextResults.current;
    if(restored?.date===date){setSlots(restored.slots);setSearched(true);nextResults.current=null;}
    else {setSearched(false);setSlots([]);}
  }, [serviceId, locationId, date, profileId, professionalId]);
  useEffect(() => {
    if(loading || (step===0 && window.location.hash!=='#book'))return;
    panelRef.current?.scrollIntoView?.({block:'start'});
    panelRef.current?.focus?.({preventScroll:true});
  }, [loading,step,booking]);
  useEffect(() => () => { requestId.current++; }, []);
  const timezone=data?.locations?.find(l=>l.id===locationId)?.timezone||'Europe/Dublin';
  const bounds=dateBounds(timezone);
  useEffect(()=>{if(data&&(date<bounds.today||date>bounds.last))setDate(bounds.today);},[data,bounds.today,bounds.last,date]);
  const selectedProfile = useMemo(() => profileId === 'self' ? user : profiles.find(profile => profile.id === profileId), [profileId, user, profiles]);
  const eligibleProfiles=useMemo(()=>profiles.filter(profile=>!kids||profile.age<18),[profiles,kids]);
  const eligibleServices = useMemo(() => (data?.services || []).filter(service => {
    if(kids&&(!data.business.accepts_children||!service.children_allowed))return false;
    if(!serviceAudience(service,audience,kids))return false;
    if(selectedProfile?.age!=null&&selectedProfile.age<18&&(!data.business.accepts_children||!service.children_allowed||(data.business.minimum_child_age!=null&&selectedProfile.age<data.business.minimum_child_age)))return false;
    if(kids)return true;return !selectedProfile||serviceAudience(service,selectedProfile.gender==='male'?'men':selectedProfile.gender==='female'?'women':'all');
  }), [data,selectedProfile,kids,audience]);
  useEffect(() => {
    if (!eligibleServices.some(service => service.id === serviceId)) setServiceId(eligibleServices[0]?.id || '');
  }, [eligibleServices, serviceId]);
  const eligibleProfessionals = useMemo(() => (data?.professionals || []).filter(person => !Array.isArray(data?.assignments) || data.assignments.some(a=>a.professional_id===person.id && a.service_id===serviceId)), [data,serviceId]);
  useEffect(() => { if(professionalId && data && !eligibleProfessionals.some(p=>p.id===professionalId)) setProfessionalId(''); },[data,eligibleProfessionals,professionalId]);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search);
    if(attemptedRestore.current || !requested.get('starts_at') || !data || !user || !serviceId || !locationId || !eligibleServices.some(s=>s.id===serviceId) || (profileId!=='self'&&!profiles.some(p=>p.id===profileId)))return;
    attemptedRestore.current=true;
    const currentRequest=++requestId.current;
    setFinding(true);setError('');
    const qs=new URLSearchParams({professional_id:professionalId,service_id:serviceId,location_id:locationId,date});
    api(`availability?${qs}`).then(result=>{
      if(currentRequest!==requestId.current)return;
      const available=result.slots || [];
      setSlots(available);setSearched(true);
      const restored=available.find(s=>s.starts_at===requested.get('starts_at')&&s.professional_id===requested.get('selected_professional_id'));
      setSelected(restored || null);
      setStep(restored?3:2);
      if(!restored)setError('That time is no longer available. Choose another available time.');
    }).catch(err=>{if(currentRequest===requestId.current)setError(userMessage(err,'The request could not be completed.'));}).finally(()=>{if(currentRequest===requestId.current)setFinding(false);});
  },[data,user,serviceId,locationId,date,profileId,profiles,professionalId,eligibleServices]);
  async function findTimes(event, nextAvailable=false) {
    event?.preventDefault();
    if(kids&&!selectedProfile){setError('Choose a child’s family profile before booking.');return;}
    const currentRequest = ++requestId.current;
    setFinding(true);
    setSearched(false);
    setError('');
    setSelected(null);
    setSlots([]);
    try {
      const qs = new URLSearchParams({ professional_id: professionalId,
        service_id: serviceId,
        location_id: locationId,
        date
      });
      if(nextAvailable){
        for(let offset=1;offset<=7;offset++){
          const next=new Date(`${date}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+offset);
          const nextDate=next.toISOString().slice(0,10);
          if(nextDate>bounds.last)break;
          qs.set('date',nextDate);
          const result=await api(`availability?${qs}`);
          if(currentRequest!==requestId.current)return;
          if(result.slots?.length){nextResults.current={date:nextDate,slots:result.slots};setDate(nextDate);return;}
        }
        if(currentRequest===requestId.current){setSearched(true);setError('No available times in the next seven days. Try another professional or contact the shop.');}
      }else{
        const result = await api(`availability?${qs}`);
        if (currentRequest === requestId.current) { setSlots(result.slots || []); setSearched(true); }
      }
    } catch (err) {
      if (currentRequest === requestId.current) setError(userMessage(err, "The request could not be completed."));
    } finally {
      if (currentRequest === requestId.current) setFinding(false);
    }
  }
  async function book() {
    if (!selected) return;
    if (!user) {
      setError('Sign in to your customer account before booking.');
      return;
    }
    if(kids&&(!selectedProfile||selectedProfile.age>=18)){setError('Choose a child’s family profile before booking.');return;}
    setSaving(true);
    setError('');
    try {
      const result = await api('bookings', {
        method: 'POST',
        body: JSON.stringify({
          service_id: serviceId,
          location_id: locationId,
          professional_id: selected.professional_id,
          starts_at: selected.starts_at,
          local_date: date,
          for_child:kids,
          family_profile_id: profileId === 'self' ? null : profileId
        })
      });
      if(result.checkout_url){const target=new URL(result.checkout_url);if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')throw new Error('Invalid payment link.');window.location.assign(target.toString());return;}
      setBooking({
        ...result.booking,
        payment_mode: result.payment_mode
      });
      setSelected(null);
      setSlots([]);
    } catch (err) {
      setError(userMessage(err, "The request could not be completed."));
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <section ref={panelRef} tabIndex={-1} id="book" className="booking-panel"><p><T>Loading shop services…</T></p></section>;
  if (error && !data) return <section ref={panelRef} tabIndex={-1} id="book" className="booking-panel"><div className="account-alert error" role="alert"><T text={error} /></div><button type="button" className="button button-outline" onClick={()=>setReload(n=>n+1)}><T>Retry</T></button></section>;
  if (!data) return null;
  if (booking) return <section ref={panelRef} tabIndex={-1} id="book" className="booking-panel booking-confirmation"><Link className="button button-orange" href="/account#appointments"><T>View my appointments</T></Link><span className="eyebrow"><T>BOOKING CONFIRMED</T></span><h2><T>You’re booked.</T></h2><p><T>Show this code if the shop asks for your booking details.</T></p><strong className="booking-code">{booking.public_code}</strong><dl><div><dt><T>Service</T></dt><dd>{booking.service_name}</dd></div><div><dt><T>With</T></dt><dd>{booking.professional_name}</dd></div><div><dt><T>Location</T></dt><dd>{booking.location_name} · {booking.city}</dd></div><div><dt><T>Starts</T></dt><dd>{instant(booking.starts_at).toLocaleString(language, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: data.locations.find(location => location.id === locationId)?.timezone || 'Europe/Dublin'
          })}</dd></div><div><dt><T>Payment</T></dt><dd><T text={booking.payment_mode === 'onsite' ? t("Pay at shop · {amount}", {
            amount: money(booking.price_cents, language)
          }) : 'Payment status unavailable'} /></dd></div></dl><button className="button button-outline" onClick={() => {requestId.current++;nextResults.current=null;attemptedRestore.current=true;setBooking(null);setStep(0);setSelected(null);setSlots([]);setSearched(false);setError('');setFinding(false);}}><T>Book another appointment</T></button></section>;
  return <section ref={panelRef} tabIndex={-1} id="book" className="booking-panel booking-wizard">
    {data.business.payment_mode==='deposit'&&<p className="booking-note">Deposit due online: {money(data.business.deposit_amount_cents,language)}. The remaining service balance is due at the shop.</p>}
    <div className="booking-panel-heading"><div><span className="eyebrow"><T>BOOK AN APPOINTMENT</T></span><h2><T text={['Choose your service','Choose your professional','Choose your time','Review your appointment'][step]}/></h2><p><T>Times shown use the shop’s local time. </T>{data.locations.find(l=>l.id===locationId)?.timezone} · <T text={data.business.payment_mode === 'onsite' ? 'Payment is due at the shop.' : (data.online_payments_enabled ? 'Pay securely with Stripe to confirm your appointment.' : 'This shop requires online payment, but checkout is not available yet.')} /></p></div><span className="booking-pill">{data.business.cancellation_hours}<T>h cancellation rule</T></span></div>
    {accountError&&<p className="account-alert error" role="alert"><T text={accountError}/><button type="button" className="button button-outline" onClick={()=>setReload(n=>n+1)}><T>Retry</T></button></p>}
    {profileError&&<p className="account-alert error" role="alert"><T text={profileError}/><button type="button" className="button button-outline" onClick={()=>setReload(n=>n+1)}><T>Retry</T></button></p>}
    <ol className="booking-progress" aria-label={t('Booking progress')}>{['Service','Professional','Time','Review'].map((label,index)=><li key={label} aria-current={step===index?'step':undefined}><span>{index+1}</span><T text={label}/></li>)}</ol>
    <aside className="booking-selection" aria-label={t('Selected appointment')}><div><b>{eligibleServices.find(s=>s.id===serviceId)?.name || t('Choose a service')}</b>{serviceId&&eligibleServices.find(s=>s.id===serviceId)&&<span>{eligibleServices.find(s=>s.id===serviceId)?.duration_minutes} <T>min</T> · {money(eligibleServices.find(s=>s.id===serviceId)?.price_cents,language)}</span>}<small><T>For</T> {profileId==='self'?(user?.display_name||t('You')):(selectedProfile?.name||t('Choose a family member'))} · {data.locations.find(l=>l.id===locationId)?.name}{selected?` · ${date} ${selected.local_time}`:''}</small></div><button type="button" className="account-switch" onClick={()=>setStep(0)}><T>Change details</T></button><span className="booking-selection-step"><T>Step</T> {step+1}/4</span></aside>
    <form className="booking-form booking-step-form" onSubmit={event=>{event.preventDefault();if(step<2)setStep(step+1);else return findTimes(event)}}>
    <fieldset hidden={step!==0} disabled={step!==0} className="booking-step-fields"><legend className="sr-only"><T>Service and location</T></legend>
    {user && <label className="booking-field"><T>Who is this appointment for?</T><select value={profileId} onChange={event => setProfileId(event.target.value)}>{kids?<option value="">{t('Choose your child’s profile')}</option>:<option value="self"><T>Me · </T>{user.display_name}</option>}{eligibleProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name} · {profile.age}</option>)}</select></label>}
    {kids&&<p className="booking-note"><T>Choose your child’s family profile. Available services follow their age and the shop’s policy.</T> <Link href={`/account?manage_family=1&next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,professional_id:professionalId,date}))}`}><T>Manage family profiles</T></Link></p>}
    {data.business.accepts_children && <p className="booking-note"><T text={data.business.minimum_child_age != null ? "Children accepted from age {age}." : "Children accepted."} values={{
        age: data.business.minimum_child_age
      }} /></p>}

      <label className="booking-field"><T>Service</T><select required value={serviceId} onChange={event => setServiceId(event.target.value)}><option value=""><T>Choose a service</T></option>{eligibleServices.map(service => <option key={service.id} value={service.id}>{service.name} · {service.duration_minutes}<T> min · </T>{money(service.price_cents, language)}</option>)}</select></label>
      <label className="booking-field"><T>Shop location</T><select required value={locationId} onChange={event => setLocationId(event.target.value)}>{data.locations.map(location => <option key={location.id} value={location.id}>{location.name} · {location.city}</option>)}</select></label>
    </fieldset><fieldset hidden={step!==1} disabled={step!==1} className="booking-step-fields"><legend className="sr-only"><T>Professional</T></legend>
      <label className="booking-field"><T>Professional</T><select value={professionalId} onChange={event=>{setProfessionalId(event.target.value);setSelected(null);setSlots([])}}><option value="">{t("Any available professional")}</option>{eligibleProfessionals.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><p className="booking-note"><T>Choose your preferred professional, or keep any available professional for more times.</T></p></fieldset><fieldset hidden={step!==2} disabled={step!==2} className="booking-step-fields"><legend className="sr-only"><T>Date and time</T></legend><label className="booking-field"><T>Date</T><input type="date" required min={bounds.today} max={bounds.last} value={date} onChange={event => setDate(event.target.value)} /></label>
    </fieldset>
    <div className="booking-step-buttons">{step>0&&<button type="button" className="button button-outline" onClick={()=>setStep(step-1)}><T>Back</T></button>}{step<3&&<button className="button button-orange" disabled={Boolean(accountError) || (Boolean(profileError)&&(kids||profileId!=='self')) || !serviceId || !locationId || finding || (kids&&(!user||!selectedProfile))}><T text={step<2?'Continue':finding?'Finding available times…':'Show available times'}/></button>}</div>
    </form>
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {step===2 && slots.length > 0 && <div className="booking-times"><h3><T>Available times</T></h3><div className="booking-slot-grid">{slots.map(slot => <button type="button" key={`${slot.professional_id}-${slot.starts_at}`} className={`booking-slot${selected?.starts_at === slot.starts_at && selected?.professional_id === slot.professional_id ? ' selected' : ''}`} aria-pressed={selected?.starts_at===slot.starts_at&&selected?.professional_id===slot.professional_id} onClick={() => setSelected(slot)}><b>{slot.local_time}</b><span>{slot.professional_name}</span></button>)}</div>{selected && <button type="button" className="button button-orange" onClick={()=>setStep(3)}><T>Review appointment</T></button>}</div>}
    {step===2 && !finding && slots.length === 0 && serviceId && date && <p className="booking-note"><T text={searched ? "No available times for these choices. Try another date or any available professional." : "Choose a date and tap “Show available times” to check the live schedule."} /></p>}
    {step===2 && searched && !finding && !slots.length && <div className="booking-empty-actions"><button type="button" className="button button-outline" onClick={()=>findTimes(null,true)}><T>Find next available time</T></button>{professionalId&&<button type="button" className="button button-outline" onClick={()=>{setProfessionalId('');setStep(1)}}><T>Try any professional</T></button>}</div>}
    {step===3 && selected && <div className="booking-final-review"><dl><div><dt><T>Date and time</T></dt><dd>{date} · {selected.local_time}</dd></div><div><dt><T>Professional</T></dt><dd>{selected.professional_name}</dd></div><div><dt><T>Payment</T></dt><dd><T text={data.business.payment_mode==='onsite'?'Pay at shop':'Online payment required'}/></dd></div></dl>
    {!user && !accountError && <div className="booking-signin"><span><T>Almost done. Sign in or create a free account to confirm. Your choices are kept.</T></span><div className="booking-signin-actions"><Link className="button button-orange" href={`/account?mode=register&next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,professional_id:professionalId,date,starts_at:selected?.starts_at || '',selected_professional_id:selected?.professional_id || '',family_profile_id:profileId==='self'?'':profileId}))}`}><T>Create account</T></Link><Link className="button button-outline" href={`/account?next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,professional_id:professionalId,date,starts_at:selected?.starts_at || '',selected_professional_id:selected?.professional_id || '',family_profile_id:profileId==='self'?'':profileId}))}`}><T>Sign in</T></Link></div></div>}
    {user && <button type="button" className="button button-orange" disabled={saving || Boolean(accountError) || (Boolean(profileError)&&profileId!=='self') || (data.business.payment_mode!=='onsite'&&!data.online_payments_enabled)} onClick={book}><T text={saving?'Confirming…':data.business.payment_mode==='onsite'?'Confirm appointment':data.online_payments_enabled?'Continue to payment':'Online payment setup required'}/></button>}</div>}
    {kids&&!user&&!accountError&&step===0&&<p className="booking-note"><Link href={`/account?next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,date}))}`}><T>Sign in to choose your child’s profile</T></Link></p>}

    {eligibleServices.length === 0 && <p className="booking-note"><T text={kids?"No services match this child’s profile and the shop’s age policy.":"No services match the selected customer profile. Try another service or contact the shop for help."}/></p>}
  </section>;
}
