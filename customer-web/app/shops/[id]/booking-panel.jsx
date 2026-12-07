'use client';

import { userMessage } from "../../ui/translate.cjs";
import { localeHeaders } from '../../ui/locale-request';
import { T, useLocale } from "../../ui/language-provider";
import Link from 'next/link';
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
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}
function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
  const [data, setData] = useState(null);
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState(todayLocal());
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
    let live = true;
    Promise.all([api(`shops/${encodeURIComponent(shopId)}/booking-options`), api('auth/me').catch(() => null)]).then(async ([shop, account]) => {
      if (!live) return;
      setData(shop);
      setUser(account?.user || null);
      const requested=new URLSearchParams(window.location.search);
      setServiceId(shop.services?.find(service=>service.id===requested.get('service_id'))?.id || shop.services?.[0]?.id || '');
      setProfessionalId(shop.professionals?.find(person=>person.id===requested.get('professional_id'))?.id || '');
      setLocationId(shop.locations?.find(location=>location.id===requested.get('location_id'))?.id || shop.locations?.[0]?.id || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(requested.get('date') || '') && requested.get('date') >= todayLocal()) setDate(requested.get('date'));
      if (requested.get('family_profile_id')) setProfileId(requested.get('family_profile_id'));
      if (account?.user) {
        const result = await api('me/family-profiles').catch(() => ({
          profiles: []
        }));
        if (live) setProfiles(result.profiles || []);
      }
    }).catch(err => {
      if (live) setError(userMessage(err, "The request could not be completed."));
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [shopId]);
  useEffect(() => { requestId.current++; setFinding(false); setSearched(false); setSelected(null); setSlots([]); }, [serviceId, locationId, date, profileId, professionalId]);
  useEffect(() => () => { requestId.current++; }, []);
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
      if(!restored)setError('That time is no longer available. Choose another available time.');
    }).catch(err=>{if(currentRequest===requestId.current)setError(userMessage(err,'The request could not be completed.'));}).finally(()=>{if(currentRequest===requestId.current)setFinding(false);});
  },[data,user,serviceId,locationId,date,profileId,profiles,professionalId,eligibleServices]);
  async function findTimes(event) {
    event.preventDefault();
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
      const result = await api(`availability?${qs}`);
      if (currentRequest === requestId.current) { setSlots(result.slots || []); setSearched(true); }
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
  if (loading) return <section className="booking-panel"><p><T>Loading shop services…</T></p></section>;
  if (error && !data) return <section className="booking-panel"><div className="account-alert error"><T text={error} /></div></section>;
  if (!data) return null;
  if (booking) return <section className="booking-panel booking-confirmation"><span className="eyebrow"><T>BOOKING CONFIRMED</T></span><h2><T>You’re booked.</T></h2><p><T>Show this code if the shop asks for your booking details.</T></p><strong className="booking-code">{booking.public_code}</strong><dl><div><dt><T>Service</T></dt><dd>{booking.service_name}</dd></div><div><dt><T>With</T></dt><dd>{booking.professional_name}</dd></div><div><dt><T>Location</T></dt><dd>{booking.location_name} · {booking.city}</dd></div><div><dt><T>Starts</T></dt><dd>{new Date(booking.starts_at).toLocaleString(language, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: data.locations.find(location => location.id === locationId)?.timezone || 'Europe/Dublin'
          })}</dd></div><div><dt><T>Payment</T></dt><dd><T text={booking.payment_mode === 'onsite' ? t("Pay at shop · {amount}", {
            amount: money(booking.price_cents, language)
          }) : 'Payment status unavailable'} /></dd></div></dl><button className="button button-outline" onClick={() => setBooking(null)}><T>Book another appointment</T></button></section>;
  return <section className="booking-panel" id="book">
    {data.business.payment_mode==='deposit'&&<p className="booking-note">Deposit due online: {money(data.business.deposit_amount_cents,language)}. The remaining service balance is due at the shop.</p>}
    <div className="booking-panel-heading"><div><span className="eyebrow"><T>BOOK AN APPOINTMENT</T></span><h2><T>Choose a service and time.</T></h2><p><T>Times shown use the shop’s local time. </T><T text={data.business.payment_mode === 'onsite' ? 'Payment is due at the shop.' : (data.online_payments_enabled ? 'Pay securely with Stripe to confirm your appointment.' : 'This shop requires online payment, but checkout is not available yet.')} /></p></div><span className="booking-pill">{data.business.cancellation_hours}<T>h cancellation rule</T></span></div>
    {!user && <div className="booking-signin"><span><T>Sign in with your email and password or a passkey to book and manage appointments.</T></span><Link className="button button-outline" href={`/account?next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,professional_id:professionalId,date,starts_at:selected?.starts_at || '',selected_professional_id:selected?.professional_id || '',family_profile_id:profileId==='self'?'':profileId}))}`}><T>Customer sign in</T></Link></div>}
    {user && <label className="booking-field"><T>Who is this appointment for?</T><select value={profileId} onChange={event => setProfileId(event.target.value)}>{kids?<option value="">{t('Choose your child’s profile')}</option>:<option value="self"><T>Me · </T>{user.display_name}</option>}{eligibleProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name} · {profile.age}</option>)}</select></label>}
    {kids&&<p className="booking-note"><T>Choose your child’s family profile. Available services follow their age and the shop’s policy.</T> <Link href={`/account?manage_family=1&next=${encodeURIComponent(audienceHref(`/shops/${shopId}#book`,audience,kids,{service_id:serviceId,location_id:locationId,professional_id:professionalId,date}))}`}><T>Manage family profiles</T></Link></p>}
    {data.business.accepts_children && <p className="booking-note"><T text={data.business.minimum_child_age != null ? "Children accepted from age {age}." : "Children accepted."} values={{
        age: data.business.minimum_child_age
      }} /></p>}
    <form className="booking-form" onSubmit={findTimes}>
      <label className="booking-field"><T>Service</T><select required value={serviceId} onChange={event => setServiceId(event.target.value)}><option value=""><T>Choose a service</T></option>{eligibleServices.map(service => <option key={service.id} value={service.id}>{service.name} · {service.duration_minutes}<T> min · </T>{money(service.price_cents, language)}</option>)}</select></label>
      <label className="booking-field"><T>Shop location</T><select required value={locationId} onChange={event => setLocationId(event.target.value)}>{data.locations.map(location => <option key={location.id} value={location.id}>{location.name} · {location.city}</option>)}</select></label>
      <label className="booking-field"><T>Professional</T><select value={professionalId} onChange={event=>{setProfessionalId(event.target.value);setSelected(null);setSlots([])}}><option value="">{t("Any available professional")}</option>{eligibleProfessionals.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label className="booking-field"><T>Date</T><input type="date" required min={todayLocal()} max={new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)} value={date} onChange={event => setDate(event.target.value)} /></label>
      <button className="button button-orange" disabled={!serviceId || !locationId || finding || (kids&&!selectedProfile)}><T text={finding ? 'Finding available times…' : 'Show available times'} /></button>
    </form>
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {slots.length > 0 && <div className="booking-times"><h3><T>Available times</T></h3><div className="booking-slot-grid">{slots.map(slot => <button type="button" key={`${slot.professional_id}-${slot.starts_at}`} className={`booking-slot${selected?.starts_at === slot.starts_at && selected?.professional_id === slot.professional_id ? ' selected' : ''}`} onClick={() => setSelected(slot)}><b>{slot.local_time}</b><span>{slot.professional_name}</span></button>)}</div>{selected && <div className="booking-review"><span>{selected.local_time} · {selected.professional_name}</span><button className="button button-orange" disabled={!user || saving || (data.business.payment_mode !== 'onsite' && !data.online_payments_enabled)} onClick={book}><T text={saving ? 'Confirming…' : data.business.payment_mode === 'onsite' ? 'Confirm appointment' : data.online_payments_enabled ? 'Continue to payment' : 'Online payment setup required'} /></button></div>}</div>}
    {!finding && slots.length === 0 && serviceId && date && <p className="booking-note"><T text={searched ? "No available times for these choices. Try another date or any available professional." : "Choose a date and tap “Show available times” to check the live schedule."} /></p>}
    {eligibleServices.length === 0 && <p className="booking-note"><T text={kids?"No services match this child’s profile and the shop’s age policy.":"No services match the selected customer profile. Try another service or contact the shop for help."}/></p>}
  </section>;
}
