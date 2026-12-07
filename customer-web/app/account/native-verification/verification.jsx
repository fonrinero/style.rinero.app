'use client';

import { useEffect, useState } from 'react';
import HumanCheck from '../../ui/human-check';
import { customerApi as api } from '../../ui/customer-api';
export default function NativeVerification() {
  const [email, setEmail] = useState(''),
    [human, setHuman] = useState({}),
    [key, setKey] = useState(0),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState('');
  useEffect(() => setEmail(new URLSearchParams(location.search).get('email') || ''), []);
  return <section className="account-panel account-form"><h1>Verify your app registration</h1>{sent ? <><p>If this email can be used, a six-digit verification code has been sent. Return to the app and enter it.</p><a className="button button-orange" href={`stylebyrinero://account?mode=verify&email=${encodeURIComponent(email)}`}>Return to Style app</a></> : <form onSubmit={async e => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        if (!human.ready) throw new Error('Complete the human verification first.');
        await api('auth/email/native-request', {
          email,
          turnstile_token: human.token
        });
        setSent(true);
      } catch (e) {
        setError(e.message);
        setKey(k => k + 1);
      } finally {
        setBusy(false);
      }
    }}><label>Email address<input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label><HumanCheck key={key} onChange={(token, ready) => setHuman({
        token,
        ready
      })} /><button className="button button-orange" disabled={busy}>{busy ? 'Sending…' : 'Send app verification code'}</button></form>}{error && <p role="alert">{error}</p>}</section>;
}
