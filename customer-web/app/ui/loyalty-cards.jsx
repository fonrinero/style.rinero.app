'use client';
import { T } from './language-provider';

import { useEffect, useState } from 'react';
import { customerApi as api } from './customer-api';
export default function LoyaltyCards() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [reward, setReward] = useState(null),
    [busy, setBusy] = useState(''), [now, setNow] = useState(Date.now());
  useEffect(() => {
    let active = true;
    const refresh = () => { if (document.visibilityState === 'hidden') return; api('me/loyalty').then(value => {if(active){setData(value);setError('');}}).catch(e => {if(active)setError(e.message);}); };
    refresh(); const timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {active=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
  }, []);
  useEffect(() => { if(!reward)return; const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer); },[reward]);
  const seconds = reward ? Math.max(0, Math.ceil((reward.expiresAt-now)/1000)) : 0;
  return <section className="account-panel"><span className="eyebrow"><T text={"YOUR LOYALTY CARDS"} /></span><h2><T text={"Validated visits. Earned rewards."} /></h2>{error && <p role="alert"><T text={error}/></p>}{!data && !error ? <p role="status"><T text={"Loading loyalty cards…"} /></p> : data && <>{data.cards.length ? data.cards.map(card => <article className="manage-note" key={card.id}><h3>{card.name}</h3><p><b>{card.balance}</b><T text={" validated stamps · "} />{card.stamps_required}<T text={" stamps per reward"} /></p><p>{card.reward_description}</p><progress max={card.stamps_required} value={Math.min(card.balance, card.stamps_required)} aria-label="Validated stamps" /><button className="button button-orange" disabled={busy !== '' || card.balance < card.stamps_required} onClick={async () => {
          setBusy(card.id);
          setError('');
          try {
            const result=await api(`loyalty/${card.business_id}/redeem-token`, {});
            const created=Date.now();setNow(created);setReward({...result,expiresAt:created+Number(result.expires_in || 300)*1000});
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy('');
          }
        }}><T text={busy === card.id ? 'Preparing…' : 'Show reward code'} /></button></article>) : <p><T text={"No loyalty cards yet. Scan a participating shop’s NFC tag or QR code and ask staff to validate your visit."} /></p>}<h3><T text={"Recent visits"} /></h3>{data.visits.length ? data.visits.map(v => <p key={v.id}>{v.business_name} · <T text={v.state === 'validated' ? 'Validated — stamp awarded' : v.state === 'requested' ? 'Awaiting staff validation' : 'Not validated'} /> · {new Date(v.created_at).toLocaleDateString()}</p>) : <p><T text={"No visits recorded yet."} /></p>}</>}{reward && <div className="manage-note" role="status"><h3><T text={"Show this to staff"} /></h3><p>{seconds ? `Expires in ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}. Staff must confirm the reward.` : 'This code has expired. Close this panel and request a new code.'}</p>{seconds > 0 && reward.qr_data_url && <img className="loyalty-qr" src={reward.qr_data_url} alt="Single-use reward QR code" />}{seconds > 0 && <label><T text={"Reward code"} /><input readOnly value={reward.token} /></label>}<button className="account-switch" onClick={() => setReward(null)}><T text={"Close"} /></button></div>}</section>;
}
