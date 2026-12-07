'use client';
import { T } from '../ui/language-provider';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { customerApi as api } from '../ui/customer-api';
export default function Invitation() {
  const [token, setToken] = useState(''),
    [user, setUser] = useState(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [accepted, setAccepted] = useState(false);
  useEffect(() => {
    const supplied = new URLSearchParams(location.hash.slice(1)).get('token');
    history.replaceState(null, '', location.pathname);
    try {
      if (supplied) sessionStorage.setItem('style-team-invite', supplied);
      setToken(supplied || sessionStorage.getItem('style-team-invite') || '');
    } catch {
      setToken(supplied || '');
    }
    api('auth/me').then(d => setUser(d.user)).catch(e => {
      if (e.status !== 401) setError(e.message);
    }).finally(() => setReady(true));
  }, []);
  return <section className="account-panel"><h1><T text={"Join your team"} /></h1>{!ready ? <p><T text={"Checking your account…"} /></p> : accepted ? <><p><T text={"Invitation accepted. Your business access is ready."} /></p><Link className="button button-orange" href="/business-account"><T text={"Open business workspace"} /></Link></> : !token ? <p><T text={"This invitation link is missing. Open the link in your invitation email."} /></p> : user ? <><p><T text={"Signed in as "} />{user.email}<T text={". Accept only if this is the email address that received the invitation."} /></p><button className="button button-orange" disabled={busy} onClick={async () => {
        setBusy(true);
        setError('');
        try {
          await api('auth/team-invite', {
            token
          });
          sessionStorage.removeItem('style-team-invite');
          setAccepted(true);
          window.dispatchEvent(new Event('rinero-session'));
        } catch (e) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}><T text={"Accept team invitation"} /></button><Link href="/account"><T text={"Use a different account"} /></Link></> : <><p><T text={"Sign in with the invited email address. New team members can create a verified account without creating a shop."} /></p><Link className="button button-orange" href="/account?next=%2Fteam-invite"><T text={"Sign in"} /></Link><Link href="/account?mode=register&next=%2Fteam-invite"><T text={"Create an account"} /></Link></>}{error && <p role="alert">{error}</p>}</section>;
}
