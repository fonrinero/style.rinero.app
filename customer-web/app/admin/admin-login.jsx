'use client';

import { useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import { customerApi as api } from '../ui/customer-api';
import { passkeyMessage, requirePasskeySupport } from '../ui/passkey-errors.cjs';
export default function AdminLogin({
  onSignedIn
}) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [method, setMethod] = useState('password'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      let result;
      if (method === 'password') result = await api('auth/password/login', {
        email,
        password
      });else {
        requirePasskeySupport(window);
        const optionsJSON = await api('auth/login/options', {
          email
        });
        const credential = await startAuthentication({
          optionsJSON
        });
        result = await api('auth/login/verify', credential);
      }
      if (result.user.role !== 'admin') {
        await api('auth/logout', {});
        throw new Error('This account does not have administrator access. Use your designated administrator account.');
      }
      window.dispatchEvent(new Event('rinero-session'));
      await onSignedIn();
    } catch (e) {
      setError(method === 'passkey' ? passkeyMessage(e, e.message) : e.message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="account-panel account-form admin-login" onSubmit={submit}><span className="eyebrow">ADMINISTRATOR ACCESS</span><h2>Sign in to review businesses.</h2><p>Use your designated administrator account. Shop owner accounts cannot approve businesses.</p><div className="auth-methods"><button type="button" className={method === 'password' ? 'selected' : ''} disabled={busy} onClick={() => {
        setMethod('password');
        setError('');
      }}>Email & password</button><button type="button" className={method === 'passkey' ? 'selected' : ''} disabled={busy} onClick={() => {
        setMethod('passkey');
        setError('');
      }}>Passkey</button></div><label>Administrator email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>{method === 'password' && <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>}{error && <p role="alert" className="account-alert error">{error}</p>}<button className="button button-orange" disabled={busy}>{busy ? 'Signing in…' : 'Sign in as administrator'}</button><a className="account-switch" href="/account/recover">Forgot your password?</a></form>;
}
