'use client';
import { T } from '../ui/language-provider';

import { useEffect, useState } from 'react';
import { customerApi as api } from '../ui/customer-api';
import AdminLogin from './admin-login';
export default function AdminReview() {
  const [session, setSession] = useState('loading'),
    [businesses, setBusinesses] = useState([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [filter, setFilter] = useState('pending'),
    [detail, setDetail] = useState(null),
    [detailBusy, setDetailBusy] = useState(''), [reasons,setReasons]=useState({});
  const load = () => api('admin/businesses').then(data => setBusinesses(data.businesses));
  async function check() {
    setError('');
    try {
      const data = await api('auth/me');
      if (data.user.role !== 'admin') {
        setSession('forbidden');
        return;
      }
      await load();
      setSession('admin');
    } catch (e) {
      if (e.status === 401) setSession('guest');else {
        setError(e.message);
        setSession('error');
      }
    }
  }
  useEffect(() => {
    check();
  }, []);
  async function signOut() {
    await api('auth/logout', {});
    window.dispatchEvent(new Event('rinero-session'));
    setDetail(null);
    setBusinesses([]);
    setSession('guest');
  }
  async function inspect(shop) {
    setDetail(null);
    setDetailBusy(shop.id);
    setError('');
    try {
      setDetail(await api(`admin/businesses/${shop.id}/details`));
    } catch (e) {
      setError(e.message);
    } finally {
      setDetailBusy('');
    }
  }
  async function review(shop, decision) {
    const reason = decision === 'approve' ? '' : (reasons[shop.id] || '').trim();
    if (decision !== 'approve' && !reason) {setError('Explain the changes required before submitting this decision.');return;}
    if (!confirm(`${decision === 'approve' ? 'Approve and publish' : decision === 'reject' ? 'Request changes for' : 'Suspend'} ${shop.name}?`)) return;
    setBusy(shop.id);
    setError('');
    try {
      await api(`admin/businesses/${shop.id}/review`, {
        decision,
        reason
      });
      await load();
      setDetail(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  if (session === 'loading') return <p role="status"><T text={"Checking administrator access…"} /></p>;
  if (session === 'guest') return <AdminLogin onSignedIn={check} />;
  if (session === 'forbidden') return <section className="account-panel"><h2><T text={"Administrator access required."} /></h2><p><T text={"You are signed in, but this account cannot review business applications."} /></p><a className="button button-outline" href="/account/security"><T text={"Account security"} /></a><button className="button button-outline" onClick={signOut}><T text={"Switch to administrator account"} /></button></section>;
  if (session === 'error') return <section className="account-panel"><p role="alert"><T text={error}/></p><button className="button button-outline" onClick={check}><T text={"Retry"} /></button></section>;
  const visible = businesses.filter(b => filter === 'all' || b.status === filter);
  return <section className="admin-review-panel"><div className="admin-toolbar"><label><T text={"Applications"} /><select value={filter} onChange={e => {
          setFilter(e.target.value);
          setDetail(null);
        }}><option value="pending"><T text={"Pending"} /></option><option value="active"><T text={"Approved"} /></option><option value="suspended"><T text={"Suspended"} /></option><option value="all"><T text={"All applications"} /></option></select></label><a className="button button-outline" href="/account/security"><T text={"Account security"} /></a><button className="button button-outline" onClick={signOut}><T text={"Sign out"} /></button></div>{error && <p role="alert" className="account-alert error"><T text={error}/></p>}<div className="admin-applications">{visible.map(shop => {
        const selected = detail?.business.id === shop.id,
          complete = selected && Object.values(detail.checklist).every(Boolean),
          missing = selected ? Object.entries(detail.checklist).filter(([, done]) => !done).map(([key]) => ({
            location: 'location',
            services: 'services',
            team: 'professional',
            schedule: 'working hours', assignments: 'services assigned to staff', bookable: 'working hours for staff assigned to a service'
          })[key] || key) : [];
        return <article className="admin-application" key={shop.id}><div className="admin-application-summary"><div><h2>{shop.name}</h2><p>{shop.category} · {shop.owner_name}</p><a href={`mailto:${shop.owner_email}`}>{shop.owner_email}</a><p>{shop.description || 'No description added.'}</p><span className="business-state"><T text={shop.status === 'active' ? 'Approved' : shop.status === 'pending' ? 'Pending' : 'Suspended'} /></span>{shop.status === 'pending' && shop.review_submitted_at && <span className="business-state business-state-pending"><T text="Submitted for review" /> · {new Date(shop.review_submitted_at).toLocaleDateString()}</span>}</div><button className="button button-outline" disabled={!!detailBusy} onClick={() => inspect(shop)}><T text={detailBusy === shop.id ? 'Loading details…' : 'Review setup details'} /></button></div><label><T text={"Message to the business owner (required when requesting changes or suspending)"} /><textarea maxLength={1000} value={reasons[shop.id] || ''} onChange={e=>setReasons({...reasons,[shop.id]:e.target.value})} /></label><div className="admin-actions"><button className="button button-orange" disabled={!!busy || shop.status === 'active' || !complete} onClick={() => review(shop, 'approve')}><T text={"Approve business"} /></button><button className="button button-outline" disabled={!!busy} onClick={() => review(shop, 'reject')}><T text={"Request changes"} /></button>{shop.status === 'active' && <button className="button admin-danger" disabled={!!busy} onClick={() => review(shop, 'suspend')}><T text={"Suspend business"} /></button>}</div>{shop.status !== 'active' && <p className="admin-readiness">{!selected ? 'Open Review setup details first. Approval becomes available when the required setup checks pass.' : missing.length ? `Before approval, the owner must add: ${missing.join(', ')}.` : 'Required setup is complete. Ready for your review.'}</p>}{selected && <section className="admin-detail"><div className="admin-detail-heading"><h3><T text={"Business setup"} /></h3><button className="account-switch" onClick={() => setDetail(null)}><T text={"Close details"} /></button></div>{detail.business.cover_photo_url && <img className="admin-cover" src={detail.business.cover_photo_url} alt="Business cover" />}{detail.business.logo_url && <img className="admin-logo" src={detail.business.logo_url} alt="Business logo" />}<div className="admin-checks">{Object.entries(detail.checklist).map(([key, done]) => <span key={key}><T text={done ? '✓' : '○'} /> {{
                  location: 'Location',
                  services: 'Services',
                  team: 'Team',
                  schedule: 'Working hours', assignments: 'Assigned services', bookable: 'Staff ready for bookings'
                }[key] || key}</span>)}</div><h4><T text={"Locations"} /></h4>{detail.locations.length ? detail.locations.map(l => <p key={l.id}>{l.name} · {l.address}, {l.city} · {l.timezone}</p>) : <p><T text={"No location added."} /></p>}<h4><T text={"Services"} /></h4>{detail.services.length ? detail.services.map(s => <p key={s.id}>{s.name} · {s.duration_minutes}<T text={" min · €"} />{(s.price_cents / 100).toFixed(2)}</p>) : <p><T text={"No services added."} /></p>}<h4><T text={"Professionals"} /></h4>{detail.team.length ? detail.team.map(p => <p key={p.id}>{p.name} · {(detail.assignments || []).filter(a=>a.professional_id===p.id).map(a=>detail.services.find(s=>s.id===a.service_id)?.name).filter(Boolean).join(', ') || 'No assigned services'}</p>) : <p><T text={"No professionals added."} /></p>}<h4><T text={"Working hours"} /></h4>{(detail.schedules || []).map(s=><p key={s.id}>{detail.team.find(p=>p.id===s.professional_id)?.name} · {detail.locations.find(l=>l.id===s.location_id)?.name} · {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][s.weekday]} · {String(s.start_time).slice(0,5)}–{String(s.end_time).slice(0,5)}{s.break_start ? ` · Break ${String(s.break_start).slice(0,5)}–${String(s.break_end).slice(0,5)}` : ''}</p>)}</section>}</article>;
      })}{!visible.length && <p><T text={"No businesses in this view."} /></p>}</div></section>;
}
