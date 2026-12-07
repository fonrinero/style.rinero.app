'use client';
import { T } from '../../ui/language-provider';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import HumanCheck from '../../ui/human-check';
import { customerApi as api } from '../../ui/customer-api';
export default function Recovery() {
  const [token, setToken] = useState(''),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [human, setHuman] = useState({}),
    [key, setKey] = useState(0),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [done, setDone] = useState(false);
  useEffect(() => {
    const supplied=new URLSearchParams(location.hash.slice(1)).get('token') || history.state?.rineroRecoveryToken || '';
    setToken(supplied);
    history.replaceState({...history.state,rineroRecoveryToken:supplied},'',location.pathname);

  }, []);
  return <section className="account-panel account-form"><h1><T text={done ? 'Password updated' : token ? 'Choose a new password' : 'Recover your account'} /></h1><p><T text={done ? 'Sign in with your new password to continue.' : token ? 'This link expires after 15 minutes. Updating your password signs out your existing sessions.' : 'Enter your verified account email. We will email a single-use link if the account exists.'} /></p>{!done && <form onSubmit={async e => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        if (token) {
          if (password !== confirm) throw new Error('Passwords do not match.');
          const result = await api('auth/recovery/reset', {
            token,
            password
          });
          setMessage(result.message);
          history.replaceState(null, '', location.pathname);
          setDone(true);
          setToken('');
        } else {
          if (!human.ready) throw new Error('Complete the human verification first.');
          const result = await api('auth/recovery/request', {
            email,
            turnstile_token: human.token
          });
          setMessage(result.message);
          setKey(k => k + 1);
        }
      } catch (e) {
        setError(e.message);
        if (!token) setKey(k => k + 1);
      } finally {
        setBusy(false);
      }
    }}>{token ? <><label><T text={"New password"} /><input type="password" required minLength={10} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label><label><T text={"Confirm password"} /><input type="password" required minLength={10} maxLength={128} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label></> : <><label><T text={"Email address"} /><input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label><HumanCheck key={key} onChange={(token, ready) => setHuman({
          token,
          ready
        })} /></>}<button className="button button-orange" disabled={busy}><T text={busy ? 'Please wait…' : token ? 'Update password' : 'Send recovery link'} /></button></form>}{message && <p role="status"><T text={message}/></p>}{error && <p role="alert"><T text={error}/></p>}<Link href="/account"><T text={"Customer sign in"} /></Link><Link href="/business-account"><T text={"Business sign in"} /></Link></section>;
}
