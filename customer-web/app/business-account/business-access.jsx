'use client';

import HumanCheck from '../ui/human-check';
import { requirePasskeySupport, passkeyMessage } from '../ui/passkey-errors.cjs';
import { userMessage } from "../ui/translate.cjs";
import { localeHeaders } from '../ui/locale-request';
import { T } from "../ui/language-provider";
import BusinessDashboard from './business-dashboard';
import BusinessChildren from './business-children';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
async function api(path, payload, method = payload === undefined ? 'GET' : 'POST') {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      ...localeHeaders(),
      ...(payload === undefined ? {} : {
        'Content-Type': 'application/json'
      })
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    cache: 'no-store'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return data;
}
const categories = ['Barbershop', 'Hair salon', 'Nail salon', 'Beauty salon', 'Massage studio', 'Other'];
export default function BusinessAccess({
  verifiedEmail = '',
  existingAccount = false,
  initialMode = 'signin'
}) {
  const router = useRouter();
  const [mode, setMode] = useState(existingAccount ? 'signin' : verifiedEmail || initialMode === 'register' ? 'register' : 'signin');
  const [humanToken, setHumanToken] = useState(''),
    [humanReady, setHumanReady] = useState(false),
    [humanKey, setHumanKey] = useState(0);
  const [authMethod, setAuthMethod] = useState('password');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: verifiedEmail,
    password: '',
    phone: '',
    businessName: '',
    category: 'Barbershop'
  });
  const [sessionState, setSessionState] = useState('loading');
  const [businesses, setBusinesses] = useState([]);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api('auth/me').then(async data => {
      if (!['business_owner', 'staff', 'admin'].includes(data.user.role) && !data.user.has_business_access) {
        if (active) setSessionState('customer');
        return;
      }
      if (data.user.role === 'admin') {
        if (active) setUser(data.user);
        return;
      }
      const result = await api('businesses/mine');
      if (active) {
        setUser(data.user);
        setBusinesses(result.businesses || []);
      }
    }).catch(err => {
      if (active) {
        setSessionState(err.status === 401 ? 'guest' : 'error');
        if (err.status !== 401) setError(err.message);
      }
    }).finally(() => {
      if (active) setSessionState(state => state === 'loading' ? 'ready' : state);
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    window.dispatchEvent(new Event('rinero-session'));
    if (user?.role === 'admin') router.replace('/admin');
  }, [user, router]);
  useEffect(() => {
    if (!verifiedEmail || existingAccount) return;
    try {
      const saved = JSON.parse(localStorage.getItem('rinero-business-registration-method') || 'null');
      if (saved?.email === verifiedEmail.trim().toLowerCase() && Date.now() - saved.createdAt < 3600000 && ['password', 'passkey'].includes(saved.method)) setAuthMethod(saved.method);
    } catch {}
  }, [verifiedEmail, existingAccount]);
  function update(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }
  async function signOut() {
    await api('auth/logout', {});
    setUser(null);
    setBusinesses([]);
    setSessionState('guest');
    window.dispatchEvent(new Event('rinero-session'));
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (authMethod === 'passkey' && (mode === 'signin' || verifiedEmail)) requirePasskeySupport(window);
      if (mode === 'register') {
        if (!verifiedEmail) {
          try {
            localStorage.setItem('rinero-business-registration-method', JSON.stringify({
              email: form.email.trim().toLowerCase(),
              method: authMethod,
              createdAt: Date.now()
            }));
          } catch {}
          if (!humanReady) throw new Error('Complete the human verification and try again.');
          await api('auth/email/request', {
            turnstile_token: humanToken,
            email: form.email,
            return_to: '/business-account'
          });
          setMessage('If this email can be used, a verification link has been sent. Open it on this device to continue registration.');
          return;
        }
        const displayName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
        const payload = {
          account_type: 'business',
          email: form.email,
          display_name: displayName,
          phone: form.phone,
          business_name: form.businessName,
          business_category: form.category
        };
        if (authMethod === 'password') {
          const result = await api('auth/password/register', {
            ...payload,
            password: form.password
          });
          setUser(result.user);
        } else {
          const optionsJSON = await api('auth/register/options', payload);
          const credential = await startRegistration({
            optionsJSON
          });
          const result = await api('auth/register/verify', credential);
          setUser(result.user);
        }
      } else {
        let result;
        if (authMethod === 'password') {
          result = await api('auth/password/login', {
            email: form.email,
            password: form.password
          });
        } else {
          const optionsJSON = await api('auth/login/options', {
            email: form.email
          });
          const credential = await startAuthentication({
            optionsJSON
          });
          result = await api('auth/login/verify', credential);
        }
        const membership = await api('businesses/mine');
        if (!['business_owner', 'staff', 'admin'].includes(result.user.role) && !membership.businesses?.length) {
          await api('auth/logout', {});
          throw new Error('This is a customer account. Use the customer sign-in page instead.');
        }
        setUser(result.user);
      }
      const result = await api('businesses/mine');
      setBusinesses(result.businesses || []);
    } catch (err) {
      setError(authMethod === 'passkey' ? passkeyMessage(err, userMessage(err, 'Passkey sign-in was cancelled or failed.')) : userMessage(err, 'Email and password could not be accepted.'));
    } finally {
      setBusy(false);
      setHumanKey(value => value + 1);
    }
  }
  if (sessionState === 'loading') return <section className="account-panel"><p role="status">Opening your workspace…</p></section>;
  if (sessionState === 'error') return <section className="account-panel"><p role="alert">{error}</p><button className="button button-outline" onClick={() => window.location.reload()}>Retry loading workspace</button></section>;
  if (sessionState === 'customer') return <section className="account-panel"><h1>You are signed in to a customer account.</h1><p>Business tools need a business owner or staff account.</p><a className="button button-outline" href="/account">Open customer account</a><button className="account-switch" onClick={signOut}>Sign out and use a business account</button></section>;
  if (user?.role === 'admin') return <section className="account-panel"><h1>Administrator workspace</h1><a className="button button-orange" href="/admin">Open business approvals</a></section>;
  if (user) return <section className="business-access-panel business-account-signed-in">
    <div className="business-access-heading"><div><span className="eyebrow"><T>BUSINESS SPACE</T></span><h1><T>Welcome, </T>{user.display_name}.</h1><p><T>You are signed in.</T></p></div><button className="button button-outline" onClick={signOut}><T>Sign out</T></button></div>
    {user.role === 'admin' && <a className="button button-orange" href="/admin">Review business applications</a>}
    <a className="account-switch" href="/account/security">Account security and passkeys</a><BusinessDashboard businesses={businesses} user={user} />
  </section>;
  return <form className="account-panel account-form business-access-panel" onSubmit={submit}>
    {verifiedEmail && <div className="account-alert success" role="status"><T text={existingAccount ? 'Email verified. Sign in to your existing account below.' : 'Email verified — complete your business details.'} /></div>}
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {message && <div className="account-alert success" role="status"><T text={message} /></div>}
    <div><span className="eyebrow"><T text={mode === 'register' ? 'NEW BUSINESS' : 'BUSINESS ACCESS'} /></span><h1><T text={mode === 'register' ? verifiedEmail ? 'Complete your business details.' : 'Create your owner account.' : 'Sign in to your shop.'} /></h1><p><T text={mode === 'register' ? verifiedEmail ? authMethod === 'password' ? 'Enter your details and choose a password to finish creating your account.' : 'Enter your details, then save your passkey to finish creating your account.' : 'Choose email and password or a passkey to protect your business account.' : 'Sign in with email and password or use your saved passkey.'} /></p></div>
    {!(mode === 'register' && verifiedEmail) && <div className="account-fields"><button type="button" className="button button-outline" disabled={busy} aria-pressed={authMethod === 'password'} onClick={() => {
        setAuthMethod('password');
        setError('');
      }}><T>Email and password</T></button><button type="button" className="button button-outline" disabled={busy} aria-pressed={authMethod === 'passkey'} onClick={() => {
        setAuthMethod('passkey');
        setError('');
      }}><T>Passkey</T></button></div>}
    {mode === 'register' && verifiedEmail && <>
      <div className="account-fields"><label><T>First name</T><input name="firstName" autoComplete="given-name" required maxLength="80" value={form.firstName} onChange={update} /></label><label><T>Last name</T><input name="lastName" autoComplete="family-name" required maxLength="80" value={form.lastName} onChange={update} /></label></div>
      <label><T>Phone number</T><input name="phone" type="tel" autoComplete="tel" required maxLength="32" value={form.phone} onChange={update} /></label>
      <label><T>Business name</T><input name="businessName" required maxLength="180" value={form.businessName} onChange={update} /></label>
      <label><T>Business type</T><select name="category" value={form.category} onChange={update}>{categories.map(category => <option key={category} value={category}><T text={category} /></option>)}</select></label>
    </>}
    <label><T>Email address</T><input name="email" type="email" autoComplete="email" required maxLength="254" value={form.email} readOnly={Boolean(mode === 'register' && verifiedEmail && !existingAccount)} onChange={update} /></label>
    {authMethod === 'password' && (mode === 'signin' || verifiedEmail) && <label><T>Password</T><input name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 10 : undefined} maxLength="128" value={form.password} onChange={update} />{mode === 'register' && <span><T>Choose a password between 10 and 128 characters.</T></span>}</label>}
    {mode === 'register' && !verifiedEmail && <HumanCheck key={humanKey} onChange={(token, ready) => {
      setHumanToken(token);
      setHumanReady(ready);
    }} />}
    <a className="account-switch" href="/account/recover">Forgot your password?</a><button className="button button-orange account-submit" disabled={busy}><T text={busy ? authMethod === 'passkey' ? 'Waiting for your device…' : 'Please wait…' : mode === 'register' && !verifiedEmail ? 'Send verification email' : authMethod === 'password' ? mode === 'register' ? 'Create owner account' : 'Sign in' : mode === 'register' ? 'Create owner account with passkey' : 'Continue with passkey'} /></button>
    {!existingAccount && <button type="button" className="account-switch" onClick={() => {
      setMode(mode === 'register' ? 'signin' : 'register');
      setError('');
    }}><T text={mode === 'register' ? 'Already have a business account? Sign in' : 'New business? Create an owner account'} /></button>}
  </form>;
}
