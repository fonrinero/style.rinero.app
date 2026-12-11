'use client';
import { T, useLocale } from '../ui/language-provider';

import { useEffect, useState, useRef, useCallback } from 'react';
import { customerApi as api } from '../ui/customer-api';
import WeeklyHours from './weekly-hours';
import SetupProgress from './setup-progress';
import AppointmentCalendar from './appointment-calendar';
import { calendarWeek, shiftDate, localDate, instant } from './calendar-dates.cjs';
import ImageUpload from './image-upload';
import LocationPicker from './location-picker';
import ManageIcon from './manage-icon';
import { panelKey, visiblePanel, validatePanel, validateOverview } from './workspace-data.cjs';
import { PanelBoundary, PanelContent } from './panel-boundary';
import BusinessChildren from './business-children';
const money = n => new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR'
}).format(Number(n || 0) / 100);
const prettyDate = (value, timezone = 'Europe/Dublin') => new Date(String(value).replace(' ', 'T').replace(/Z?$/, 'Z')).toLocaleString('en-IE', {
  timeZone: timezone,
  dateStyle: 'medium',
  timeStyle: 'short'
});
const tabs = ['Overview', 'Profile', 'Locations', 'Services', 'Team', 'Hours', 'Calendar', 'Customers', 'Reports', 'Payments', 'Loyalty', 'Workstations', 'Listings', 'Children', 'Activity'];
function Fields({
  fields,
  value,
  setValue
}) {
  const {t}=useLocale();
  return <div className="manage-fields">{fields.map(field => {
      const [key, label, type = 'text', options] = field;
      if(type==='timezone') return <details key={key}><summary><T text={"Advanced settings"} /></summary><p><T text={"Appointment times use Europe/Dublin, including automatic summer and winter clock changes. Change this only for a location outside Ireland."} /></p><label>{label}<input value={value[key] || 'Europe/Dublin'} onChange={e=>setValue({...value,[key]:e.target.value})}/></label></details>;
      if (type === 'image') return <ImageUpload key={key} businessId={options.businessId} purpose={options.purpose} label={label} value={value[key]} onChange={url => setValue({
        ...value,
        [key]: url
      })} />;
      if (type === 'map') return <LocationPicker key={key} value={value} onChange={setValue} />;
      if (type === 'audiences') return <fieldset className="service-audiences" key={key}><legend><T text={"Who is this service for?"} /></legend><p><T text={"Select each group you serve. Leave Kids off for adults-only services. Kids bookings also use your shop’s age policy in Kids services."} /></p>{[['allow_men', 'Men'], ['allow_women', 'Women'], ['children_allowed', 'Kids']].map(([field, name]) => <label key={field}><input type="checkbox" checked={Boolean(value[field] ?? (field === 'allow_men' ? value.audience !== 'women' : field === 'allow_women' ? value.audience !== 'men' : false))} onChange={e => setValue({
            ...value,
            [field]: e.target.checked
          })} /><T text={name}/></label>)}</fieldset>;
      return <label key={key}>{t(label)}{type === 'select' ? <select required value={value[key] ?? ''} onChange={e => setValue({
          ...value,
          [key]: e.target.value
        })}><option value=""><T text={"Choose…"} /></option>{options.map(option => <option key={option.value} value={option.value}>{t(option.label)}</option>)}</select> : type === 'checkbox' ? <input type="checkbox" checked={Boolean(value[key])} onChange={e => setValue({
          ...value,
          [key]: e.target.checked
        })} /> : type === 'textarea' ? <textarea maxLength="4000" value={value[key] ?? ''} onChange={e => setValue({
          ...value,
          [key]: e.target.value
        })} /> : <input type={type} required={!['description', 'bio', 'phone', 'logo_url', 'cover_photo_url', 'latitude', 'longitude', 'note', 'contact_phone', 'contact_url', 'expires_at', 'eircode', 'break_start', 'break_end'].includes(key)} min={type === 'number' ? 0 : undefined} maxLength={type === 'number' ? undefined : 500} value={value[key] ?? ''} onChange={e => setValue({
          ...value,
          [key]: e.target.value
        })} />}</label>;
    })}</div>;
}
function Editor({
  title,
  fields,
  initial = {},
  onSave,
  onContinue,
  retainCreated = false,
  children
}) {
  const [value, setValue] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false);
  const [recordId,setRecordId]=useState(initial.id||'');
  const baseline=useRef(JSON.stringify(initial));
  useEffect(() => {
    baseline.current=JSON.stringify(initial);
    setValue(initial);
  }, [JSON.stringify(initial)]);
  const dirty=JSON.stringify(value)!==baseline.current;
  useEffect(()=>{if(!dirty)return;const warn=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
  return <form data-dirty={dirty ? 'true' : 'false'} className="manage-editor" onSubmit={async e => {
    e.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      const result=await onSave(recordId?{...value,id:recordId}:value);
      const next=retainCreated&&result?.id?{...value,id:result.id}:value;
      if(retainCreated&&result?.id)setRecordId(result.id);
      setValue(next);baseline.current=JSON.stringify(next);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }}><h3><T text={retainCreated&&recordId?({'Add service':'Edit service','Add location':'Edit location','Add professional':'Edit professional','Add job or chair rental':'Edit listing'}[title]||title):title}/></h3><fieldset disabled={busy}><Fields fields={fields} value={value} setValue={v=>{setValue(v);setSaved(false)}} />{children?.(value,v=>{setValue(v);setSaved(false)})}</fieldset>{error && <p role="alert" className="account-alert error"><T text={error}/></p>}{saved && <p role="status"><T text={"Saved."} /></p>}<button className="button button-orange" disabled={busy}><T text={busy ? 'Saving…' : 'Save changes'} /></button>{retainCreated&&recordId&&!initial.id&&<button type="button" className="button button-outline" onClick={()=>{if(dirty&&!window.confirm('Discard unsaved changes?'))return;setRecordId('');setValue(initial);baseline.current=JSON.stringify(initial);setSaved(false);}}><T>Add another</T></button>}{saved && !dirty && onContinue && <button type="button" className="button button-outline" onClick={onContinue}><T>Continue to the next step</T></button>}</form>;
}
function Rows({
  items,
  onEdit,
  describe
}) {
  return <div className="manage-list">{items.length ? items.map(item => <article key={item.id}><div><b>{item.name || item.title || item.display_name}</b><p>{describe?.(item)}</p></div>{onEdit && <button type="button" className="button button-outline" onClick={() => onEdit(item)}><T text={"Edit"} /></button>}</article>) : <p><T text={"No items yet. Add the first one below."} /></p>}</div>;
}
const SERVICE_IDEAS = {
  Barbershop: [['Haircut', 30], ['Skin fade', 45], ['Beard trim', 15], ['Haircut and beard', 45], ['Kids haircut', 20]],
  'Hair salon': [['Cut and blow-dry', 60], ['Blow-dry', 30], ['Colour', 90], ['Highlights', 120], ['Kids haircut', 30]],
  'Nail salon': [['Manicure', 30], ['Gel manicure', 45], ['Pedicure', 45], ['Gel removal', 20]],
  'Beauty salon': [['Eyebrow shape', 15], ['Eyelash tint', 20], ['Facial', 60], ['Waxing', 30]],
  'Massage studio': [['Massage 30 minutes', 30], ['Massage 60 minutes', 60], ['Back and shoulders', 30]],
  Other: [['Consultation', 15], ['Standard appointment', 30], ['Long appointment', 60]]
};
export default function BusinessDashboard({
  businesses,
  user
}) {
  const [id, setId] = useState(businesses[0]?.id || ''),
    [data, setData] = useState(null),
    [tab, setTab] = useState(businesses[0]?.access_role==='staff'||businesses[0]?.status==='active'?'Calendar':'Overview'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(null),
    [panelState, setPanelState] = useState(null),
    [actionError, setActionError] = useState(''),
    [message, setMessage] = useState('');
  const [range, setRange] = useState({
    from: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
    to: new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10)
  });
  const [calendarDate, setCalendarDate] = useState(() => localDate(new Date(), 'Europe/Dublin'));
  useEffect(()=>{if(data?.business&&data.locations?.length)setCalendarDate(localDate(new Date(),data.locations[0].timezone||'Europe/Dublin'));},[data?.business?.id]);
  const calendarDays = calendarWeek(calendarDate);
  const queryRange = tab === 'Calendar' ? {from: shiftDate(calendarDays[0], -1), to: shiftDate(calendarDays[6], 1)} : range;
  const panelRef = useRef(null);
  useEffect(()=>{if(data&&tab!=='Overview'){panelRef.current?.scrollIntoView?.({block:'start'});panelRef.current?.focus?.({preventScroll:true});}},[tab,Boolean(data)]);
  useEffect(()=>{window.dispatchEvent(new CustomEvent('rinero-workspace',{detail:data?.business?{role:data.business.access_role,tab,businessId:id}:null}));return()=>window.dispatchEvent(new CustomEvent('rinero-workspace',{detail:null}));},[data?.business?.access_role,tab,id]);
  const dirtyHours = useRef(false);
  const hoursChanged = useCallback(value => { dirtyHours.current = value; }, []);
  function selectTab(next) {
    if (next !== tab && (dirtyHours.current || document.querySelector('.business-workspace form[data-dirty="true"]')) && !window.confirm('Discard unsaved changes?')) return;
    dirtyHours.current = false;
    setEditing(null);
    setTab(next);
  }
  const base = `manage/businesses/${id}`;
  const requestKey = panelKey(id, tab, queryRange.from, queryRange.to);
  const latestRequest = useRef(requestKey);
  latestRequest.current = requestKey;
  const latestBusiness = useRef(id);
  latestBusiness.current = id;
  const extra = visiblePanel(panelState, requestKey);
  function setExtra(value) {
    if (latestRequest.current === requestKey) setPanelState(value === null ? null : {
      key: requestKey,
      data: validatePanel(tab, value)
    });
  }
  useEffect(() => {
    if (businesses.length && !businesses.some(b => b.id === id)) setId(businesses[0].id);
  }, [businesses, id]);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('tab');
    const requestedBusiness=new URLSearchParams(location.search).get('business_id');if(businesses.some(b=>b.id===requestedBusiness))setId(requestedBusiness);
    if (new URLSearchParams(location.search).has('redeem')) setTab('Loyalty');
    if (requested) {
      const target = tabs.find(t => t.toLowerCase() === requested.toLowerCase());
      if (target) setTab(target);
    }
  }, []);
  async function refresh() {
    setError('');
    const result = await api(`${base}/overview`);
    if (latestBusiness.current === id) setData(validateOverview(result, id));
    return result;
  }
  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    if (id) api(`${base}/overview`).then(value => {
      if (active) setData(validateOverview(value, id));
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => {
      active = false;
    };
  }, [id]);
  async function loadExtra() {
    let route;
    const qs = new URLSearchParams({
      from: `${queryRange.from}T00:00:00Z`,
      to: `${queryRange.to}T23:59:59Z`
    });
    if (tab === 'Calendar') route = `bookings?${qs}`;
    if (tab === 'Reports' || tab === 'Overview') route = `reports?${qs}`;
    if (tab === 'Customers') route = 'customers';
    if (tab === 'Loyalty') route = 'loyalty';
    if (tab === 'Listings') route = 'listings';
    if (tab === 'Activity') route = 'audit';
    if (tab === 'Payments') return api(`payments/${id}/status`);
    return route ? api(`${base}/${route}`) : null;
  }
  useEffect(() => {
    let active = true;
    setExtra(null);
    setActionError('');
    setMessage('');
    setEditing(null);
    if (!id) return;
    setBusy(true);
    loadExtra().then(value => {
      if (active) setExtra(value);
    }).catch(err => {
      if (active) setActionError(err.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => {
      active = false;
    };
  }, [tab, id, queryRange.from, queryRange.to]);
  async function act(route, payload, method = 'POST') {
    setActionError('');
    setMessage('');
    const result = await api(`${base}/${route}`, payload, method);
    if (latestRequest.current === requestKey) setMessage('Saved successfully.');
    try{await refresh();const detail=await loadExtra();setExtra(detail);}catch{if(latestRequest.current===requestKey)setActionError('Saved, but the latest data could not be loaded. Retry loading this section.');}
    return result;
  }
  useEffect(()=>{
    if(tab!=='Loyalty')return;
    let active=true;
    const timer=setInterval(()=>{if(document.visibilityState==='hidden'||busy)return;loadExtra().then(value=>{if(active)setExtra(value)}).catch(()=>{})},15000);
    return()=>{active=false;clearInterval(timer)};
  },[tab,id,requestKey,busy]);
  async function action(route, payload) {
    setBusy(true);
    try {
      await act(route, payload);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!businesses.length) return <section className="account-panel"><p><T text={"No business is linked to this account."} /></p></section>;
  if (error) return <section className="account-panel"><p role="alert"><T text={error}/></p><button className="button button-outline" onClick={() => refresh().catch(e => setError(e.message))}><T text={"Retry loading business"} /></button></section>;
  if (!data || data.business?.id !== id) return <section className="account-panel"><p role="status"><T text={"Loading business workspace…"} /></p></section>;
  const {
    business,
    locations,
    services,
    team,
    resources,
    checklist,
    preferences,
    memberships
  } = data;
  const canEdit = ['owner', 'manager'].includes(business.access_role),
    isOwner = business.access_role === 'owner';
  const options = list => list.filter(x => x.active !== 0).map(x => ({
    value: x.id,
    label: x.name
  }));
  const setupComplete = Object.values(checklist).every(Boolean);
  const submittedAt = preferences.review_request?.submitted_at;
  const changesRequested = preferences.review?.decision === 'reject' && (!submittedAt || preferences.review.at > submittedAt);
  const status = business.status === 'active' ? 'Approved' : business.status === 'suspended' ? 'Suspended' : changesRequested ? 'Changes requested' : submittedAt ? 'Submitted for review' : setupComplete ? 'Ready to submit' : 'Setup in progress';
  const saveEntity = (section, value) => {
    const copy = {...value, active: value.active === undefined ? true : Boolean(value.active)};
    if (section === 'services') {
      copy.duration_minutes = Number(copy.duration_minutes);
      copy.price_cents = Math.round(Number(copy.price_euros) * 100);
      copy.allow_men = Boolean(copy.allow_men ?? copy.audience !== 'women');
      copy.allow_women = Boolean(copy.allow_women ?? copy.audience !== 'men');
      copy.children_allowed = Boolean(copy.children_allowed);
    }
    const record=value.id||editing?.id;return act(`${section}${record ? '/' + record : ''}`, copy, record ? 'PUT' : 'POST');
  };
  const availableTabs=tabs.filter(t=>(canEdit || ['Calendar','Loyalty'].includes(t)) && (t!=='Payments'||isOwner));
  const primaryTabs=availableTabs.filter(t=>(!canEdit ? ['Calendar','Loyalty'] : business.status==='active' ? ['Overview','Calendar','Customers','Loyalty','Reports'] : ['Overview','Profile','Locations','Services','Team','Hours']).includes(t));
  const secondaryTabs=availableTabs.filter(t=>!primaryTabs.includes(t));
  if (!canEdit && !['Calendar','Loyalty'].includes(tab)) return <section className="account-panel"><h2>{business.name}</h2><p><T text={"Your staff account can view appointments, validate visits and redeem rewards."} /></p><button className="button button-orange" onClick={() => setTab('Calendar')}><T text={"Open calendar"} /></button><button className="button button-outline" onClick={()=>setTab('Loyalty')}><T text={"Validate visits and rewards"} /></button></section>;
  return <section className="business-workspace">
  <div className="manage-heading"><div><span className="eyebrow"><T text={"BUSINESS WORKSPACE"} /></span><h2>{business.name}</h2>{business.status!=='active' && <p><T text={business.status === 'pending' ? 'Your shop stays private until it is approved.' : status}/></p>}{business.status==='active' && preferences.review?.reason && <p>{preferences.review.reason}</p>}</div>{businesses.length > 1 ? <label><T text={"Your business"} /><select value={id} onChange={e => { if (!(dirtyHours.current || document.querySelector('.business-workspace form[data-dirty="true"]')) || window.confirm('Discard unsaved changes?')) {dirtyHours.current=false;setId(e.target.value);} }}>{businesses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label> : <span className={`business-state business-state-${business.status}`}><T text={status}/></span>}</div>
  {canEdit && (business.status!=='active'||!setupComplete) && <SetupProgress checklist={checklist} onOpen={selectTab} status={business.status} review={preferences.review} reviewRequest={preferences.review_request} busy={busy} tab={tab} onSubmit={()=>isOwner?action('submit-review',{}):setActionError('Only the owner can submit the business for review.')}/>}
  {canEdit && data.notifications.length>0 && tab!=='Overview' && <p className="account-alert" role="status"><T>You have account updates.</T> <button type="button" className="account-switch" onClick={()=>selectTab('Overview')}><T>View updates</T></button></p>}
  <nav className="manage-tabs" aria-label="Business management">{primaryTabs.map(t => <button type="button" key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => selectTab(t)}><ManageIcon name={t} /><span><T text={{
            Hours: 'Working hours',
            Workstations: 'Chairs & rooms',
            Children: 'Kids services'
          }[t] || t}/></span></button>)}</nav>
  {secondaryTabs.length>0 && <details id="business-more" className="workspace-secondary" open={secondaryTabs.includes(tab)}><summary><T text={business.status==='active'?'Business setup and more tools':'More business tools'}/></summary><nav className="manage-tabs" aria-label="More business tools">{secondaryTabs.map(t=> <button type="button" key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => selectTab(t)}><ManageIcon name={t} /><span><T text={{
            Hours: 'Working hours',
            Workstations: 'Chairs & rooms',
            Children: 'Kids services'
          }[t] || t}/></span></button>)}</nav></details>}
  {actionError && <div className="account-alert error" role="alert"><T text={actionError}/><button type="button" className="button button-outline" onClick={async()=>{try{await refresh();setExtra(await loadExtra());setActionError('');}catch(e){setActionError(e.message)}}}><T>Retry loading section</T></button></div>}{message && <p className="account-alert success" role="status"><T text={message}/></p>}
  {tab==='Services' && services.some(s=>s.children_allowed) && !business.accepts_children && <p className="account-alert error" role="status"><T>Your kids services are not bookable yet. Enable your shop’s child policy in Kids services.</T> <button className="account-switch" onClick={()=>selectTab('Children')}><T>Open child policy</T></button></p>}<PanelBoundary key={`${id}:${tab}`}><PanelContent render={() => <div className="workspace-panel" ref={panelRef} tabIndex={-1}>
  {tab === 'Reports' && <div className="manage-range"><label><T text={"From"} /><input type="date" value={range.from} onChange={e => setRange({
              ...range,
              from: e.target.value
            })} /></label><label><T text={"To"} /><input type="date" value={range.to} onChange={e => setRange({
              ...range,
              to: e.target.value
            })} /></label></div>}
  {busy && <p role="status"><T text={"Loading "} />{tab.toLowerCase()}…</p>}
  {tab === 'Overview' && <><h3><T text={business.status === 'active' ? 'Your business at a glance' : setupComplete ? 'Ready for administrator review' : 'Complete your business setup'} /></h3>{business.status === 'active' && <div className="appointment-tool-buttons"><button className="button button-orange" onClick={()=>{const today=new Date().toLocaleDateString('en-CA',{timeZone:locations[0]?.timezone || 'Europe/Dublin'});setCalendarDate(today);selectTab('Calendar')}}><T text={"Today’s appointments"} /></button><button className="button button-outline" onClick={()=>selectTab('Loyalty')}><T text={"Validate visits and rewards"} /></button></div>}{business.status==='active' && extra && <><div className="manage-metrics">{[['Appointments in selected period', extra.appointments], ['Completed visits', extra.completed], ['Cancelled', extra.cancelled], ['No-shows', extra.no_shows], ['Recorded onsite payments', money(extra.recorded_onsite_cents)], ['Validated loyalty visits', extra.validated_visits]].map(([label, value]) => <article key={label}><span><T text={label}/></span><b>{value}</b></article>)}</div><p><T text={"Overview period: "} />{range.from}<T text={" to "} />{range.to}<T text={". Booking values are not proof of money received."} /></p></>}<h3><T text={"Account updates"} /></h3>{data.notifications.length ? data.notifications.map(n => <article className="manage-note" key={n.id}><b>{n.title}</b><p>{n.message}</p></article>) : <p><T text={"No new updates."} /></p>}</>}
  {tab === 'Profile' && <Editor onContinue={business.status==='pending'?()=>selectTab('Locations'):undefined} title="Business profile" initial={business} fields={[["name", "Business name"], ["category", "Business type"], ["description", "Description", "textarea"], ["logo_url", "Business logo", "image", {
          businessId: id,
          purpose: "logo"
        }], ["cover_photo_url", "Cover photo", "image", {
          businessId: id,
          purpose: "cover"
        }], ["cancellation_hours", "Cancellation window (hours)", "number"]]} onSave={v => act('profile', {
          ...v,
          cancellation_hours: Number(v.cancellation_hours)
        }, 'PUT')} />}
  {tab === 'Locations' && <><Rows items={locations} onEdit={setEditing} describe={l => `${l.address}, ${l.city} · ${l.timezone}${l.active ? '' : ' · Inactive'}`} /><Editor retainCreated onContinue={business.status==='pending'?()=>selectTab('Services'):undefined} key={editing?.id || 'new-location'} title={editing ? 'Edit location' : 'Add location'} initial={editing || {
            timezone: 'Europe/Dublin',
            active: true
          }} fields={[["name", "Location name"], ["address", "Street address"], ["city", "Town/city"], ["eircode", "Eircode (optional)"], ["timezone", "Timezone", "timezone"], ["phone", "Phone", "tel"], ["pin", "Map location", "map"], ["active", "Active", "checkbox"]]} onSave={v => saveEntity('locations', v)} />{editing && <button className="account-switch" onClick={() => setEditing(null)}><T text={"Add a different location"} /></button>}</>}
  {tab === 'Services' && <><Rows items={services} onEdit={x => setEditing({
            ...x,
            price_euros: Number(x.price_cents) / 100
          })} describe={s => `${s.duration_minutes} minutes · ${money(s.price_cents)} · ${[s.allow_men ? 'Men' : '', s.allow_women ? 'Women' : '', s.children_allowed ? 'Kids' : ''].filter(Boolean).join(', ')}${s.active ? '' : ' · Inactive'}`} />{!editing && <div className="service-suggestions"><span><T>Quick add:</T></span>{(SERVICE_IDEAS[business.category] || SERVICE_IDEAS.Other).map(([name, minutes]) => <button type="button" key={name} className="button button-outline small" onClick={() => setEditing({audience: 'all', duration_minutes: minutes, price_euros: '', active: true, children_allowed: false, allow_men: true, allow_women: true, name})}><T text={name}/> · {minutes} <T>min</T></button>)}</div>}<Editor retainCreated onContinue={business.status==='pending'?()=>selectTab('Team'):undefined} key={editing?.id || editing?.name || 'new-service'} title={editing ? 'Edit service' : 'Add service'} initial={editing || {
            audience: 'all',
            duration_minutes: 30,
            price_euros: '',
            active: true,
            children_allowed: false,
            allow_men: true,
            allow_women: true
          }} fields={[["name", "Service name"], ["description", "Description", "textarea"], ["duration_minutes", "Duration (minutes)", "number"], ["price_euros", "Price (€)"], ["audiences", "Service audience", "audiences"], ["active", "Active", "checkbox"]]} onSave={v => saveEntity('services', v)} />{editing && <button className="account-switch" onClick={() => setEditing(null)}><T text={"Add a different service"} /></button>}</>}
  {tab === 'Team' && team.length === 0 && services.some(s => s.active) && <div className="work-alone"><div><b><T>Do you work alone?</T></b><p><T>We will add you as the professional and assign all your services.</T></p></div><button type="button" className="button button-orange" disabled={busy} onClick={() => action('team', {name: user?.display_name || business.name, service_ids: services.filter(s => s.active).map(s => s.id), active: true})}><T>I work alone</T></button></div>}
  {tab === 'Team' && <><Rows items={team} onEdit={p => setEditing({
            ...p,
            service_ids: data.assignments.filter(a => a.professional_id === p.id).map(a => a.service_id)
          })} describe={p => p.active ? 'Active professional' : 'Inactive professional'} /><Editor retainCreated onContinue={business.status==='pending'?()=>selectTab('Hours'):undefined} key={editing?.id || 'new-professional'} title={editing ? 'Edit professional' : 'Add professional'} initial={editing || {
            active: true,
            service_ids: []
          }} fields={[["name", "Professional name"], ["bio", "Biography", "textarea"], ["photo_url", "Staff photo (optional)", "image", {
            businessId: id,
            purpose: 'staff'
          }], ["active", "Active", "checkbox"]]} onSave={v => saveEntity('team', v)}>{(v, set) => <fieldset><legend><T text={"Services this professional performs"} /></legend>{services.map(s => <label key={s.id}><input type="checkbox" checked={(v.service_ids || []).includes(s.id)} onChange={e => set({
                  ...v,
                  service_ids: e.target.checked ? [...(v.service_ids || []), s.id] : (v.service_ids || []).filter(id => id !== s.id)
                })} />{s.name}</label>)}</fieldset>}</Editor>{editing && <button className="account-switch" onClick={() => setEditing(null)}><T text={"Add another professional"} /></button>}{isOwner && <><p><T>A staff profile appears in bookings. An invitation separately gives that person access to the business workspace.</T></p><Editor title="Invite someone to your team" initial={{
              access_role: 'staff'
            }} fields={[["email", "Account email", "email"], ["access_role", "Access", "select", [{
              value: 'staff',
              label: 'Staff — calendar, stamp validation and reward redemption'
            }, {
              value: 'manager',
              label: 'Manager — manage setup and appointments'
            }]]]} onSave={v => act('invite', v)} /><h3><T>Team invitations</T></h3>{(data.invites || []).map(invite=><article className="manage-note" key={invite.id}><b>{invite.email}</b><p><T text={new Date(String(invite.expires_at).replace(' ','T').replace(/Z?$/,'Z')).getTime()>Date.now()?'Awaiting acceptance':'Invitation expired'}/></p><button className="button button-outline" disabled={busy} onClick={()=>action('invite',{email:invite.email,access_role:invite.access_role})}><T>Send a new invitation</T></button></article>)}<div className="manage-list">{memberships.map(m => <article key={m.id}><div><b>{m.display_name}</b><p>{m.email} · {m.access_role} · <T text={m.active ? 'Active' : 'Removed'} /></p></div>{m.access_role !== 'owner' && <button className="button button-outline" disabled={busy} onClick={() => action(`memberships/${m.id}`, {
                  access_role: m.access_role,
                  active: !m.active
                })}><T text={m.active ? 'Remove access' : 'Restore access'} /></button>}</article>)}</div></>}</>}
  {tab === 'Hours' && <WeeklyHours key={id} onDirtyChange={hoursChanged} data={data} onSave={payload=>act('weekly-hours',payload,'PUT')} />}
  {tab === 'Calendar' && <><AppointmentCalendar bookings={extra?.bookings || []} loading={busy} date={calendarDate} onDateChange={setCalendarDate} team={team} locations={locations} timezone={locations[0]?.timezone || 'Europe/Dublin'} businessId={id} renderDetails={b => <article className="manage-booking" key={b.id}><div><b>{b.customer_name} · {b.service_name}</b><p>{b.location_name} · {b.timezone}</p><p>{prettyDate(b.starts_at, b.timezone)} · {b.professional_name} · {money(b.price_cents)}</p><span>{b.booking_status.replaceAll('_', ' ')} · {b.public_code}</span><p>{b.recorded_payment_cents == null ? 'No onsite payment recorded' : `Onsite payment recorded: ${money(b.recorded_payment_cents)}`}</p></div>{canEdit && <div className="appointment-tool-buttons">{b.booking_status === 'confirmed' && <>{instant(b.ends_at) < new Date() ? <><button className="button button-outline" disabled={busy} onClick={() => action('booking-action', {
                      booking_id: b.id,
                      action: 'completed'
                    })}><T text={"Completed"} /></button><button className="account-switch" disabled={busy} onClick={() => action('booking-action', {
                      booking_id: b.id,
                      action: 'no_show'
                    })}><T text={"No-show"} /></button></> : <button className="button button-outline" onClick={() => setEditing(b)}><T text={"Reschedule"} /></button>}<button className="account-switch" disabled={busy} onClick={() => {
                    if(b.payment_status==='paid'){setActionError('Refund this paid booking from Payments before cancelling it.');return;}
                    if (confirm('Cancel this appointment?')) action('booking-action', {
                      booking_id: b.id,
                      action: 'cancelled'
                    });
                  }}><T text={"Cancel"} /></button></>}{b.booking_status === 'completed' && b.payment_status === 'not_required' && b.recorded_payment_cents == null && <button className="button button-outline" disabled={busy} onClick={() => action('booking-action', {
                  booking_id: b.id,
                  action: 'record-payment'
                })}><T text={"Record "} />{money(b.price_cents)}<T text={" received onsite"} /></button>}</div>}</article>} />{canEdit && <BookingEditor key={editing?.id || 'new-booking'} base={base} data={data} booking={editing} onSave={v => act('booking-action', v)} />}{editing && <button className="account-switch" onClick={() => setEditing(null)}><T text={"Create a new booking instead"} /></button>}</>}
  {tab === 'Customers' && extra && <div className="manage-list">{extra.customers.length ? extra.customers.map(c => <article key={c.id}><div><b>{c.display_name}</b><p>{c.email} · {c.phone}</p><p>{c.appointments}<T text={" appointments · "} />{c.validated_visits}<T text={" completed visits"} /></p><p>{c.note}</p></div><button className="button button-outline" onClick={async () => {
              const note = prompt('Business-only customer note (avoid sensitive information)', c.note || '');
              if (note !== null) {
                try {
                  await act(`customer-note/${c.id}`, {
                    note
                  }, 'PUT');
                } catch (err) {
                  setActionError(err.message);
                }
              }
            }}><T text={"Edit note"} /></button></article>) : <p><T text={"No customers have booked this business yet."} /></p>}</div>}
  {tab === 'Workstations' && <><Rows items={resources} describe={r => locations.find(l => l.id === r.location_id)?.name} /><Editor title="Add a chair or room" fields={[["name", "Chair or room name"], ["location_id", "Location", "select", options(locations)]]} onSave={v => act('resources', v)} /><p><T text={"Optional — skip this if assigning appointments to staff is enough. Examples: Barber chair 1, Nail desk, Massage room. A chair or room can be assigned to a manual appointment. Online bookings currently follow staff availability; they do not reserve a chair or room."} /></p></>}
  {tab === 'Reports' && extra && <><div className="manage-metrics">{[['Appointments', extra.appointments], ['Completed', extra.completed], ['Cancellations', extra.cancelled], ['No-shows', extra.no_shows], ['Completed booking value', money(extra.completed_booking_value_cents)], ['Recorded onsite payments', money(extra.recorded_onsite_cents)], ['Scans (not visits)', extra.scans], ['Validated loyalty visits', extra.validated_visits], ['Unique validated customers', extra.customers], ['Repeat customers in period', extra.repeat_customers], ['Rewards redeemed', extra.rewards_redeemed]].map(([label, value]) => <article key={label}><span><T text={label}/></span><b>{value}</b></article>)}</div><p><T text={"Completed booking value is the price of completed appointments. Recorded onsite payments are amounts staff explicitly marked received. These are separate measures, not verified bank settlements or profit."} /></p>{[['By service', extra.byService], ['By professional', extra.byProfessional]].map(([title, rows]) => <div key={title}><h3><T text={title}/></h3><div className="manage-table"><table><thead><tr><th><T text={"Name"} /></th><th><T text={"Appointments"} /></th><th><T text={"Completed booking value"} /></th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.appointments}</td><td>{money(r.completed_value_cents)}</td></tr>)}</tbody></table></div></div>)}</>}
  {tab === 'Payments' && extra && <><h3><T text={"Stripe payments and payouts"} /></h3><p><T text={extra.enabled ? 'Payment integration configured.' : 'Online payments are not ready yet. Contact platform support to enable them. You can continue accepting payment at the shop.'} /></p><p><T text={"Payment mode: "} />{extra.mode}<T text={". Account: "} /><T text={extra.connected ? 'Connected' : 'Not connected'} /><T text={". Charges: "} /><T text={extra.charges_enabled ? 'Enabled' : 'Not ready'} /><T text={". Payouts: "} /><T text={extra.payouts_enabled ? 'Enabled' : 'Not ready'} />.</p>{isOwner && <button className="button button-orange" disabled={!extra.enabled || busy} onClick={async () => {
            setBusy(true);
            try {
              const result = await api(`payments/${id}/onboard`, {});
              window.location.assign(result.url);
            } catch (e) {
              setActionError(e.message);
              setBusy(false);
            }
          }}><T text={"Set up / update Stripe account"} /></button>}{isOwner && extra.enabled && <Editor title="Customer payment rules" initial={{
            mode: extra.mode,
            deposit_euros: Number(extra.deposit_amount_cents || 0) / 100
          }} fields={[["mode", "Payment mode", "select", [{
            value: 'onsite',
            label: 'Pay at shop'
          }, {
            value: 'deposit',
            label: 'Pay deposit online'
          }, {
            value: 'full',
            label: 'Pay full amount online'
          }]], ["deposit_euros", "Deposit (€; used for deposit mode)"]]} onSave={async v => {
            await api(`payments/${id}/rules`, {
              mode: v.mode,
              deposit_amount_cents: Math.round(Number(v.deposit_euros) * 100)
            }, 'PUT');
            setExtra(await loadExtra());
          }} />}<h3><T text={"Online payments"} /></h3>{extra.payments.length ? extra.payments.map(p => <article className="manage-booking" key={p.id}><div><b>{p.public_code} · {money(p.gross_cents)}</b><p>{p.payment_status}<T text={" · Platform fee "} />{money(p.platform_fee_cents)}<T text={" · Business allocation "} />{money(p.business_net_cents)}</p></div>{isOwner && p.payment_status === 'succeeded' && <button className="button button-outline" disabled={busy} onClick={async () => {
              if (!confirm(`Request a full refund of ${money(p.gross_cents)}?`)) return;
              setBusy(true);
              try {
                const result = await api(`payments/${id}/refund`, {
                  booking_id: p.booking_id
                });
                setMessage(result.message);
                setExtra(await loadExtra());
              } catch (e) {
                setActionError(e.message);
              } finally {
                setBusy(false);
              }
            }}><T text={"Request full refund"} /></button>}</article>) : <p><T text={"No online payments recorded."} /></p>}<h3><T text={"Stripe payouts"} /></h3>{extra.payouts.length ? extra.payouts.map(p => <p key={p.id}>{money(p.amount)} · {p.status}<T text={" · Arrival "} />{new Date(p.arrival_date * 1000).toLocaleDateString()}</p>) : <p><T text={"No payouts available yet. Payment allocations are not confirmation that a payout has reached the bank."} /></p>}</>}
  {tab === 'Loyalty' && extra && <><h3><T text={"Visits awaiting validation"} /></h3>{extra.requests.length ? extra.requests.map(v => <article className="manage-booking" key={v.id}><div><b>{v.display_name}</b><p>{v.email} · {v.source} · {prettyDate(v.created_at)}</p></div>{<div><button disabled={busy} className="button button-orange" onClick={() => action('visit-validation', {
                visit_id: v.id
              })}><T text={"Validate visit and award stamp"} /></button><button disabled={busy} className="account-switch" onClick={() => action('visit-validation', {
                visit_id: v.id,
                reject: true
              })}><T text={"Reject"} /></button></div>}</article>) : <p><T text={"No visits awaiting validation."} /></p>}<h3><T text={"Completed appointments eligible for a stamp"} /></h3>{extra.completed.map(b => <article className="manage-booking" key={b.id}><div><b>{b.display_name}</b><p>{b.public_code} · {prettyDate(b.ends_at)}</p></div>{<button disabled={busy} className="button button-outline" onClick={() => action('visit-validation', {
              booking_id: b.id
            })}><T text={"Validate stamp"} /></button>}</article>)}{<Editor title="Redeem a customer’s reward" initial={{
            token: typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('redeem') || '' : ''
          }} fields={[["token", "Single-use reward code"]]} onSave={v => act('redemption', v)} />}<h3><T text={"Customer cards"} /></h3>{extra.accounts.map(a => <article className="manage-booking" key={a.customer_user_id}><div><b>{a.display_name}</b><p>{a.balance}<T text={" validated stamps · "} />{a.email}</p></div>{isOwner && <button className="button button-outline" onClick={async () => {
              const delta = prompt('Stamp correction (for example 1 or -1)');
              if (delta === null) return;
              const reason = prompt('Reason for this correction');
              if (!reason) return;
              try {
                await act('adjustment', {
                  customer_user_id: a.customer_user_id,
                  delta: Number(delta),
                  reason
                });
              } catch (err) {
                setActionError(err.message);
              }
            }}><T text={"Correct balance"} /></button>}</article>)}<details className="weekly-additions"><summary><T text={"Loyalty settings and QR / NFC setup"} /></summary>{canEdit && <Editor title="Loyalty programme" initial={extra.programs[0] || {
            stamps_required: 10,
            reward_description: '',
            active: true
          }} fields={[["stamps_required", "Validated stamps required", "number"], ["reward_description", "Reward description"], ["active", "Programme enabled", "checkbox"]]} onSave={v => act('loyalty', {
            ...v,
            stamps_required: Number(v.stamps_required)
          }, 'PUT')} />}<p><T text={"Scans request validation. Only eligible visits confirmed by your team earn a stamp. Walk-ins are limited to one validated stamp per customer every 12 hours."} /></p>{extra.programs.length > 0 && <div className="manage-note"><h3><T text={"Your NFC and QR links"} /></h3><p><T text={"Write the NFC link to your NFC tag; print the QR for customers to scan."} /></p><label><T text={"NFC link"} /><input readOnly value={`${location.origin}/loyalty/${id}?source=nfc`} /></label><label><T text={"QR link"} /><input readOnly value={`${location.origin}/loyalty/${id}?source=qr`} /></label><a href={`/api/v1/manage/businesses/${id}/qr`} target="_blank" rel="noreferrer" className="button button-outline"><T text={"Open printable QR code"} /></a></div>}</details></>}
  {tab === 'Listings' && extra && <><Rows items={extra.listings} onEdit={setEditing} describe={l => `${l.listing_type === 'job' ? 'Job' : 'Chair rental'} · ${l.city} · ${l.published ? 'Published' : 'Draft'}`} /><Editor retainCreated key={editing?.id || 'new-listing'} title={editing ? 'Edit listing' : 'Add job or chair rental'} initial={editing || {
            listing_type: 'job',
            published: false,
            contact_email: user.email
          }} fields={[["listing_type", "Type", "select", [{
            value: 'job',
            label: 'Job opening'
          }, {
            value: 'chair_rental',
            label: 'Chair rental'
          }]], ["title", "Title"], ["description", "Description", "textarea"], ["city", "Town/city"], ["contact_email", "Contact email", "email"], ["contact_phone", "Contact phone", "tel"], ["contact_url", "Contact URL", "url"], ["expires_at", "Expires (optional)", "datetime-local"], ["published", "Publish (approved businesses only)", "checkbox"]]} onSave={v => act(`listings${v.id||editing?.id ? '/' + (v.id||editing.id) : ''}`, v, v.id||editing?.id ? 'PUT' : 'POST')} />{editing && <button className="account-switch" onClick={() => setEditing(null)}><T text={"Add a new listing"} /></button>}</>}
  {tab === 'Children' && <BusinessChildren businesses={businesses.filter(b => b.id === id)} />}
  {tab === 'Activity' && extra && <div className="manage-list">{extra.events.length ? extra.events.map(e => <article key={e.id}><div><b>{e.action}</b><p>{e.display_name} · {prettyDate(e.created_at)}</p><p>{JSON.stringify(e.details)}</p></div></article>) : <p><T text={"No activity recorded yet."} /></p>}</div>}
  </div>} /></PanelBoundary>
 </section>;
}
function BookingEditor({
  base,
  data,
  booking,
  onSave
}) {
  const [value, setValue] = useState({
      action: booking ? 'reschedule' : 'create',
      booking_id: booking?.id,
      service_id: booking?.service_id || '',
      location_id: booking?.location_id || '',
      professional_id: booking?.professional_id || '',
      local_date: '',
      starts_at: '',
      resource_id: booking?.resource_id || '',
      customer_email: ''
    }),
    [slots, setSlots] = useState([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const opts = list => list.filter(x => x.active).map(x => ({
    value: x.id,
    label: x.name
  }));
  useEffect(() => {
    setSlots([]);
    setValue(v => ({
      ...v,
      starts_at: ''
    }));
  }, [value.service_id, value.location_id, value.professional_id, value.local_date]);
  const baseline=useRef(JSON.stringify(value));
  const dirty=JSON.stringify(value)!==baseline.current;
  useEffect(()=>{if(!dirty)return;const warn=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
  return <form data-dirty={dirty ? 'true' : 'false'} className="manage-editor" onSubmit={async e => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSave(value);
      baseline.current=JSON.stringify(value);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }}><h3><T text={booking ? 'Reschedule appointment' : 'Add a phone or walk-in booking'} /></h3><p><T text={"Times below use the selected location’s timezone. Customers need a verified account."} /></p><fieldset disabled={busy}><Fields fields={[...(!booking ? [["customer_email", "Customer account email", "email"], ["service_id", "Service", "select", opts(data.services)], ["location_id", "Location", "select", opts(data.locations)]] : []), ["professional_id", "Professional", "select", opts(data.team)], ["local_date", "Date at the shop", "date"]]} value={value} setValue={setValue} /><button type="button" className="button button-outline" onClick={async () => {
        setBusy(true);
        setError('');
        try {
          const result = await api(`${base}/booking-slots?${new URLSearchParams({
            service_id: value.service_id,
            location_id: value.location_id,
            professional_id: value.professional_id,
            date: value.local_date,
            ...(booking ? {
              exclude: booking.id
            } : {})
          })}`);
          setSlots(result.slots);
          if (!result.slots.length) setError('No available times. Try another date.');
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}><T text={"Show available times"} /></button><label><T text={"Available time"} /><select required value={value.starts_at} onChange={e => setValue({
          ...value,
          starts_at: e.target.value
        })}><option value=""><T text={"Choose…"} /></option>{slots.map(s => <option key={s.starts_at} value={s.starts_at}>{s.local_time || prettyDate(s.starts_at, data.locations.find(l => l.id === value.location_id)?.timezone)}</option>)}</select></label><label><T text={"Optional chair or room"} /><select value={value.resource_id} onChange={e => setValue({
          ...value,
          resource_id: e.target.value
        })}><option value=""><T text={"No chair or room needed"} /></option>{data.resources.filter(r => r.active && r.location_id === value.location_id).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label></fieldset>{error && <p role="alert"><T text={error}/></p>}<button className="button button-orange" disabled={busy || !value.starts_at}><T text={busy ? 'Saving…' : booking ? 'Confirm new time' : 'Create booking'} /></button></form>;
}
