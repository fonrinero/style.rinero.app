'use client';
import {useEffect, useState, useId, useRef} from 'react';
import {T, useLocale} from '../ui/language-provider';
import {calendarWeek, shiftDate, instant, localDate, localMinutes, layoutAppointments} from './calendar-dates.cjs';
import './appointment-calendar.css';


const PX_PER_MINUTE = 1; // 60px per hour
const HOUR_PX = 60 * PX_PER_MINUTE;
const clock = minutes => `${String(Math.floor(minutes / 60)).padStart(2,'0')}:${String(minutes % 60).padStart(2,'0')}`;

export default function AppointmentCalendar({bookings, loading, date, onDateChange, team, timezone, businessId, locations=[], renderDetails}) {
  const {language,t}=useLocale();
  const dateLabel=(date,options)=>new Date(`${date}T12:00:00Z`).toLocaleDateString(language,{...options,timeZone:'UTC'});
  const [locationFilter,setLocationFilter]=useState('');
  const displayZone=locations.find(l=>l.id===locationFilter)?.timezone||timezone;
  const [view, setView] = useState('week');
  const [selected, setSelected] = useState(null);
  const scope = `calendar-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [nonce, setNonce] = useState('');
  const detailRef = useRef(null);
  useEffect(() => {setNonce(document.querySelector('script[nonce]')?.nonce || '');const media=window.matchMedia('(max-width:700px)');const requested=new URLSearchParams(window.location.search).get('view');if(media.matches||requested==='day')setView('day');const change=()=>{if(media.matches)setView('day')};media.addEventListener('change',change);return()=>media.removeEventListener('change',change);}, []);
  useEffect(() => {if(selected) {detailRef.current?.scrollIntoView({block:'nearest'}); detailRef.current?.focus({preventScroll:true});}}, [selected]);
  const [staff, setStaff] = useState('');
  const [now, setNow] = useState(null);
  useEffect(() => {setNow(new Date());const timer=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(timer);}, []);
  useEffect(() => {setSelected(null); setStaff('');setLocationFilter('');}, [businessId]);
  useEffect(() => {setSelected(null);}, [date, staff, locationFilter]);
  const days = calendarWeek(date);
  const filtered = bookings.filter(b => (!staff || b.professional_id === staff)&&(!locationFilter||b.location_id===locationFilter));
  const entries = filtered.map(b => ({booking:b, day:localDate(b.starts_at, displayZone), minute:localMinutes(b.starts_at, displayZone)})).filter(e => days.includes(e.day));
  const active = entries.find(e => e.booking.id === selected)?.booking;
  const startHour = Math.min(8, ...entries.map(e => Math.floor(e.minute / 60)));
  const endHour = Math.min(24, Math.max(18, ...entries.map(e => Math.ceil((e.minute + Math.max(15,(instant(e.booking.ends_at)-instant(e.booking.starts_at))/60000))/60))));
  const hours = Array.from({length:endHour-startHour}, (_, i) => startHour+i);
  const today = localDate(new Date(), displayZone);
  const proIndex = Object.fromEntries(team.map((p, i) => [p.id, i % 6]));
  const proClass = id => `pro-color-${proIndex[id] ?? 5}`;
  const nowMinute = now ? localMinutes(now.toISOString(), displayZone) : null;
  const showNow = nowMinute != null && days.includes(today) && nowMinute >= startHour * 60 && nowMinute < endHour * 60;
  useEffect(()=>{window.dispatchEvent(new CustomEvent('rinero-calendar-view',{detail:{view,date,today}}));},[view,date,today]);
  const shift = direction => onDateChange(shiftDate(date, direction * (view === 'day' ? 1 : 7)));
  const positions = [];
  return <section className={`appointment-calendar calendar-${view}-view ${scope}`} aria-label="Appointment calendar">
    <div className="calendar-toolbar">
      <div className="calendar-navigation"><button type="button" className="button button-outline" aria-label={t(view==='day'?'Previous day':'Previous week')} onClick={()=>shift(-1)}>‹</button><button type="button" className="button button-outline" onClick={()=>onDateChange(today)}><T>Today</T></button><button type="button" className="button button-outline" aria-label={t(view==='day'?'Next day':'Next week')} onClick={()=>shift(1)}>›</button></div>
      <strong>{view==='day'?dateLabel(date,{weekday:'long',day:'numeric',month:'short',year:'numeric'}):`${dateLabel(days[0],{day:'numeric',month:'short'})} – ${dateLabel(days[6],{day:'numeric',month:'short',year:'numeric'})}`}</strong>
      {locations.length>1&&<label><span className="calendar-filter-label"><T>Location</T></span><select aria-label={t('Location')} value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value=""><T>All locations</T></option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
      <label><span className="calendar-filter-label"><T>Professional</T></span><select aria-label={t('Professional')} value={staff} onChange={e=>setStaff(e.target.value)}><option value=""><T>All professionals</T></option>{team.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="calendar-view" aria-label="Calendar view">{['day','week'].map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)}><T text={v==='day'?'Day':'Week'}/></button>)}</div>
    </div>
    <p className="calendar-zone"><T>Times shown in</T> {displayZone}. <T>Select an appointment for details.</T></p>
    {team.length>1 && <ul className="calendar-legend" aria-label={t('Professionals')}>{team.map(p=><li key={p.id} className={proClass(p.id)}><i aria-hidden="true"/>{p.name}</li>)}</ul>}
    <div className="calendar-weekdays">{days.map(day=><button type="button" key={day} aria-pressed={date===day} aria-current={day===today?'date':undefined} onClick={()=>onDateChange(day)}><span>{dateLabel(day,{weekday:'short'})}</span><b>{dateLabel(day,{day:'numeric'})}</b></button>)}</div>
    {!loading && entries.length===0 && <p role="status"><T>No appointments this week.</T></p>}
    {!loading && entries.length>0 && !entries.some(e=>e.day===date) && <p className="calendar-day-empty" role="status"><T>No appointments on this day.</T></p>}
    <div className="calendar-scroll" aria-busy={loading}>
      <div className="calendar-grid">
        <div className="calendar-time-axis">{hours.map(h=><span key={h}>{clock(h*60)}</span>)}</div>
        {days.map(day=>{
          const items=layoutAppointments(entries.filter(e=>e.day===day));
          return <div key={day} className={`calendar-day ${day===date?'calendar-selected-day':''}`} aria-label={dateLabel(day,{weekday:'long',day:'numeric',month:'long'})}>
            {showNow && day===today && <div className="calendar-now calendar-now-position" aria-hidden="true" />}
            {items.map(e=>{const b=e.booking;const pos = positions.length; positions.push(`.${scope} .calendar-position-${pos}{top:${(e.minute-startHour*60)*PX_PER_MINUTE}px;height:${Math.max(16,(e.end-e.minute)*PX_PER_MINUTE-1)}px;left:${e.column*100/e.columns}%;width:${100/e.columns}%}`);return <button type="button" key={b.id} className={`calendar-event calendar-position-${pos} ${proClass(b.professional_id)} event-${b.booking_status}${(e.end-e.minute)*PX_PER_MINUTE<40?' calendar-event-short':''}`} title={`${clock(e.minute)} ${b.customer_name} · ${b.service_name} · ${b.professional_name} · ${b.location_name || ''} · ${b.booking_status.replaceAll('_',' ')}`} aria-pressed={selected===b.id} onClick={()=>setSelected(b.id)} aria-label={`${clock(e.minute)} ${b.customer_name}, ${b.service_name}, ${b.professional_name}, ${b.booking_status.replaceAll('_',' ')}`}><time>{clock(e.minute)}</time><b>{b.customer_name}</b><span>{b.service_name}</span><small>{b.professional_name} · {b.location_name} · <T text={b.booking_status.replaceAll('_',' ')}/></small></button>;})}
          </div>;
        })}
      </div>
    </div>
    <details className="calendar-agenda"><summary><T>Appointments on selected day</T> ({entries.filter(e=>e.day===date).length})</summary>{entries.filter(e=>e.day===date).sort((a,b)=>a.minute-b.minute).map(e=><button type="button" className="calendar-agenda-item" key={e.booking.id} onClick={()=>setSelected(e.booking.id)}><b>{clock(e.minute)} · {e.booking.customer_name}</b><span>{e.booking.service_name} · {e.booking.professional_name} · {e.booking.location_name}</span></button>)}</details>
    {bookings.length>=1000&&<p role="status"><T>This is a large schedule. Some appointments may be outside the loaded results. Contact the platform administrator.</T></p>}
    {nonce && <style nonce={nonce}>{`.${scope} .calendar-grid{height:${hours.length*HOUR_PX}px}.${scope} .calendar-time-axis{grid-template-rows:repeat(${hours.length},${HOUR_PX}px)}`+(showNow?`.${scope} .calendar-now-position{top:${(nowMinute-startHour*60)*PX_PER_MINUTE}px}`:'')+positions.join('')}</style>}
    {active && <section ref={detailRef} tabIndex={-1} className="calendar-details" aria-label="Appointment details"><button type="button" className="button button-outline" onClick={()=>setSelected(null)}><T>Close details</T></button>{renderDetails(active)}</section>}
  </section>;
}
