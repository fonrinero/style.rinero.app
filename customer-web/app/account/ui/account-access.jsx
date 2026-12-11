'use client';
import VerificationStatus from '../../ui/verification-status';
import VerificationWait from '../../ui/verification-wait';
import HumanCheck from '../../ui/human-check';

import { requirePasskeySupport, passkeyMessage } from '../../ui/passkey-errors.cjs';

import { userMessage } from "../../ui/translate.cjs";
import { localeHeaders } from '../../ui/locale-request';
import { T, useLocale } from "../../ui/language-provider";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import PaymentNotice from '../../ui/payment-notice';
import LoyaltyCards from '../../ui/loyalty-cards';
import BookingHistory from './booking-history';
import { SavedShops } from '../../ui/favourites';
import ReminderPreferences from '../../ui/reminder-preferences';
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
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}
export default function AccountAccess({
  verifiedEmail = '',
  existingAccount = false,
  initialMode = 'signin', initialEmail = ''
}) {
  const {
    t
  } = useLocale();
  const router=useRouter();
  const [mode, setMode] = useState(existingAccount ? 'signin' : verifiedEmail || initialMode === 'register' ? 'register' : 'signin');
  const [humanToken,setHumanToken]=useState(''),[humanReady,setHumanReady]=useState(false),[humanKey,setHumanKey]=useState(0);
  const [verificationSent,setVerificationSent]=useState(0);
  const [authMethod, setAuthMethod] = useState('password');
  const [form, setForm] = useState({
    email: verifiedEmail || initialEmail,
    first_name: '',
    last_name: '',
    phone: '',
    age: '',
    gender: 'unspecified'
  });
  const [user, setUser] = useState(null);
  const [welcome, setWelcome] = useState(false);
  const [intent, setIntent] = useState('');
  useEffect(()=>{const read=()=>{const hash=window.location.hash;setIntent(hash==='#appointments'||hash==='#loyalty'?hash.slice(1):'')};read();window.addEventListener('hashchange',read);return()=>window.removeEventListener('hashchange',read)},[]);
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [manageReturn,setManageReturn]=useState('');
  useEffect(()=>{const params=new URLSearchParams(location.search),next=params.get('next');if(params.has('manage_family')&&/^\/shops\/[a-f0-9-]{36}(?:[?#].*)?$/i.test(next || ''))setManageReturn(next)},[]);
  useEffect(() => {
    window.dispatchEvent(new Event('rinero-session'));
    const validNext=next=>next==='/team-invite'||typeof next==='string'&&/^\/(?:shops|loyalty)\/[a-f0-9-]{36}(?:[?#].*)?$/i.test(next);
    let next=new URLSearchParams(window.location.search).get('next');
    try {
      if(validNext(next)&&!user)localStorage.setItem('rinero-customer-next',JSON.stringify({next,at:Date.now()}));
      if(!next&&verifiedEmail){const saved=JSON.parse(localStorage.getItem('rinero-customer-next')||'null');if(saved&&Date.now()-saved.at<3600000)next=saved.next;}
      if(user&&validNext(next)&&!new URLSearchParams(location.search).has('manage_family')){localStorage.removeItem('rinero-customer-next');router.replace(next);}
    } catch {if(user&&validNext(next)&&!new URLSearchParams(location.search).has('manage_family'))router.replace(next);}
  }, [user,router,verifiedEmail]);
  useEffect(()=>{if(!verifiedEmail||existingAccount)return;try{const saved=JSON.parse(localStorage.getItem('rinero-customer-registration-method')||'null');if(saved?.email===verifiedEmail.trim().toLowerCase()&&Date.now()-saved.at<3600000&&['password','passkey'].includes(saved.method))setAuthMethod(saved.method)}catch{}},[verifiedEmail,existingAccount]);
  const [profiles, setProfiles] = useState([]);
  const [profileForm, setProfileForm] = useState({
    name: '',
    age: '',
    gender: 'unspecified'
  });
  const [editingProfile, setEditingProfile] = useState(null);
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('auth/me').then(data => { setUser(data.user); }).catch(() => {}).finally(() => setCheckingAccount(false));
  }, []);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    api('me/family-profiles').then(result => { if (active) setProfiles(result.profiles || []); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);
  useEffect(()=>{const changed=Object.entries(form).some(([key,value])=>!['email','gender','category','age'].includes(key)&&Boolean(value));if(mode!=='register'||!verifiedEmail||user||!changed)return;const warn=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[form,mode,verifiedEmail,user]);
  function update(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }
  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if(mode==='register'&&!verifiedEmail)try{localStorage.setItem('rinero-customer-registration-method',JSON.stringify({email:form.email.trim().toLowerCase(),method:authMethod,at:Date.now()}))}catch{}
      if (authMethod === 'passkey' && (mode === 'signin' || verifiedEmail)) requirePasskeySupport(window);
      if (authMethod === 'password' && mode === 'register') {
        if (!verifiedEmail) {
          if(!humanReady)throw new Error('Complete the human verification and try again.');
          await api('auth/email/request', {
            turnstile_token: humanToken,
            email: form.email,
            return_to: '/account'
          });
          setMessage('If this email can be used, a verification link has been sent. Open it on this device to continue registration.');
          setVerificationSent(Date.now());
          return;
        }
        const payload = {
          email: form.email,
          password: form.password,
          display_name: `${form.first_name.trim()} ${form.last_name.trim()}`.trim(),
          phone: form.phone.trim(),
          age: form.age === '' ? null : Number(form.age),
          gender: form.gender
        };
        const result = await api('auth/password/register', payload);
        setUser(result.user);
        setProfiles([]);
        setWelcome(true);
      } else if (authMethod === 'password') {
        const result = await api('auth/password/login', {
          email: form.email,
          password: form.password
        });
        setUser(result.user);
        setMessage('You are signed in.');
      } else if (mode === 'register') {
        if (!verifiedEmail) {
          if(!humanReady)throw new Error('Complete the human verification and try again.');
          await api('auth/email/request', {
            turnstile_token: humanToken,
            email: form.email,
            return_to: '/account'
          });
          setMessage('If this email can be used, a verification link has been sent. Open it on this device to continue registration.');
          setVerificationSent(Date.now());
          return;
        }
        const payload = {
          email: form.email,
          display_name: `${form.first_name.trim()} ${form.last_name.trim()}`.trim(),
          phone: form.phone.trim(),
          age: form.age === '' ? null : Number(form.age),
          gender: form.gender
        };
        const optionsJSON = await api('auth/register/options', payload);
        const credential = await startRegistration({
          optionsJSON
        });
        const result = await api('auth/register/verify', credential);
        setUser(result.user);
        setProfiles([]);
        setWelcome(true);
        setMessage('Your passkey is saved on this device or password manager.');
      } else {
        const optionsJSON = await api('auth/login/options', {
          email: form.email
        });
        const credential = await startAuthentication({
          optionsJSON
        });
        const result = await api('auth/login/verify', credential);
        setUser(result.user);
        setMessage('You are signed in.');
      }
    } catch (err) {
      setError(authMethod === 'passkey' ? passkeyMessage(err, userMessage(err, 'Passkey sign-in was cancelled or failed.')) : userMessage(err, 'Email and password could not be accepted.'));
    } finally {
      setBusy(false);
      setHumanKey(value=>value+1);
    }
  }
  async function logout() {
    setBusy(true);
    setError('');
    try {
      await api('auth/logout', {});
      setUser(null);
      setMessage('You have signed out.');
    } catch (err) {
      setError(userMessage(err, "The request could not be completed."));
    } finally {
      setBusy(false);
    }
  }
  async function addProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('me/family-profiles', {
        ...profileForm,
        age: Number(profileForm.age)
      }, 'POST');
      setProfiles(items => [...items, result.profile]);
      setProfileForm({
        name: '',
        age: '',
        gender: 'unspecified'
      });
      setShowProfileForm(false);
      setMessage('Family profile added.');
    } catch (err) {
      setError(userMessage(err, 'Could not add this family profile.'));
    } finally {
      setBusy(false);
    }
  }
  async function saveProfile(event) {
    event.preventDefault();
    if (!editingProfile) return;
    setBusy(true);
    setError('');
    try {
      const result = await api(`me/family-profiles/${editingProfile.id}`, {
        name: editingProfile.name,
        age: Number(editingProfile.age),
        gender: editingProfile.gender
      }, 'PATCH');
      setProfiles(items => items.map(item => item.id === result.profile.id ? result.profile : item));
      setEditingProfile(null);
      setMessage('Family profile updated.');
    } catch (err) {
      setError(userMessage(err, 'Could not update this family profile.'));
    } finally {
      setBusy(false);
    }
  }
  async function deleteProfile(id) {
    if (!window.confirm(t('Remove this family profile?'))) return;
    setBusy(true);
    setError('');
    try {
      await api(`me/family-profiles/${id}`, {}, 'DELETE');
      setProfiles(items => items.filter(item => item.id !== id));
      setMessage('Family profile removed.');
    } catch (err) {
      setError(userMessage(err, 'Could not remove this family profile.'));
    } finally {
      setBusy(false);
    }
  }
  if (checkingAccount) return <p role="status"><T>Checking your account…</T></p>;
  if(verificationSent && !user && mode==='register' && !verifiedEmail)return <VerificationWait email={form.email} sentAt={verificationSent} busy={busy} error={error} humanKey={humanKey} onHumanChange={(token,ready)=>{setHumanToken(token);setHumanReady(ready)}} onResend={run} onChangeEmail={()=>{setVerificationSent(0);setMessage('');setError('');setHumanReady(false);setHumanToken('');setHumanKey(k=>k+1)}}/>;
  if(!user && mode==='register' && verifiedEmail && !existingAccount)return <VerificationStatus email={verifiedEmail} target="/account">{renderRegistration()}</VerificationStatus>;
  return renderRegistration();
  function renderRegistration(){
  return <>
    <Link className="back-link" href="/"><T>← Style by Rinero</T></Link>
    <div className="results-heading"><span className="eyebrow"><T>CUSTOMER ACCOUNT</T></span><h1><T text={user ? welcome ? 'Welcome, {name}.' : 'Hello, {name}.' : mode === 'register' ? verifiedEmail ? 'Almost done.' : 'Create your account.' : intent === 'appointments' ? 'Sign in to see your bookings.' : intent === 'loyalty' ? 'Sign in to see your loyalty cards.' : 'Welcome back.'} values={{
          name: user?.display_name
        }} /></h1><p><T text={user ? welcome ? 'Your account is ready. Here is how to get started.' : 'Your account is ready for your next appointment.' : mode === 'register' ? verifiedEmail ? 'Add your details and choose how you want to sign in.' : 'Enter your email address. We will send you a link to confirm it is you.' : intent === 'appointments' ? 'Your upcoming and past appointments are saved in your account.' : intent === 'loyalty' ? 'Your stamps and rewards from every shop are saved in your account.' : 'Sign in with your email and password, or use a passkey on your phone or computer.'} /></p></div>
    {!user && mode==='register' && <ol className="booking-progress registration-progress" aria-label="Account setup progress"><li aria-current={!verifiedEmail?'step':undefined}><span>1</span><T>Verify email</T></li><li aria-current={verifiedEmail?'step':undefined}><span>2</span><T>Create account</T></li></ol>}
    {!user && !verifiedEmail && (mode === 'register' || intent) && <ul className="account-benefits" aria-label={t('What you get with an account')}><li><span aria-hidden="true">▦</span><T>All your bookings in one place</T></li><li><span aria-hidden="true">★</span><T>Loyalty stamps and rewards</T></li><li><span aria-hidden="true">♡</span><T>Saved shops and family profiles</T></li><li><span aria-hidden="true">✉</span><T>Reminders before your visit</T></li></ul>}
    {!user && verifiedEmail && <div className="account-alert success" role="status"><T text={existingAccount ? 'Email verified. Sign in to your existing account below.' : 'Email verified. Finish creating your account below to sign in.'} /></div>}
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {message && <div className="account-alert success" role="status"><T text={message} /></div>}
    {user ? <div className="customer-workspace">
      <nav className="account-shortcuts" aria-label="Account sections"><a href="#appointments"><T>Appointments</T></a><a href="#loyalty"><T>Loyalty</T></a><a href="#saved-shops"><T>Saved shops</T></a><a href="#family"><T>Family</T></a></nav>
      {manageReturn && <Link className="button button-orange" href={manageReturn}><T>Return to your booking</T></Link>}
      {welcome && !manageReturn && <section className="account-panel welcome-panel" aria-labelledby="welcome-title"><h2 id="welcome-title"><T>You are all set</T></h2><ol className="welcome-steps">
        <li><span aria-hidden="true">1</span><div><b><T>Book your first appointment</T></b><p><T>Find a shop near you, choose a service and pick a time.</T></p><Link className="button button-orange" href="/search"><T>Find an appointment</T></Link></div></li>
        <li><span aria-hidden="true">2</span><div><b><T>Booking for your children?</T></b><p><T>Add a family profile and choose who the appointment is for.</T></p><a className="button button-outline" href="#family" onClick={()=>setShowProfileForm(true)}><T>Add family member</T></a></div></li>
        <li><span aria-hidden="true">3</span><div><b><T>Make it yours</T></b><p><T>Pick a colour theme with the round button at the top of the page. You can also add a passkey for faster sign-in.</T></p><a className="button button-outline" href="/account/security"><T>Account security and passkeys</T></a></div></li>
      </ol><button type="button" className="account-switch" onClick={()=>setWelcome(false)}><T>Close</T></button></section>}
      <PaymentNotice /><div id="appointments" className="account-primary"><BookingHistory /><Link className="button button-orange" href="/search"><T>Find an appointment</T></Link></div>
      <details className="account-group" id="loyalty"><summary><T>Loyalty cards and rewards</T></summary><LoyaltyCards /></details>
      <details className="account-group" id="saved-shops"><summary><T>Saved shops</T></summary><SavedShops /></details>
      <details className="account-group" id="reminders"><summary><T>Appointment reminders</T></summary><ReminderPreferences /></details>
      <details className="account-group" id="family" open={manageReturn||showProfileForm||editingProfile?true:undefined}><summary><T>Family profiles</T></summary>
      <section className="account-panel family-panel"><div className="family-heading"><div><span className="eyebrow"><T>BOOK FOR YOUR FAMILY</T></span><h2><T>Family profiles</T></h2><p><T>Add up to five people. Choose who the appointment is for when booking.</T></p></div><span className="family-count">{profiles.length}/5</span></div>
        {profiles.length ? <div className="family-list">{profiles.map(profile => editingProfile?.id === profile.id ? <form className="family-item family-editor" key={profile.id} onSubmit={saveProfile}>
          <label><T>Name</T><input required maxLength="100" value={editingProfile.name} onChange={e => setEditingProfile({
                ...editingProfile,
                name: e.target.value
              })} /></label><label><T>Age</T><input required type="number" min="0" max="120" value={editingProfile.age} onChange={e => setEditingProfile({
                ...editingProfile,
                age: e.target.value
              })} /></label><label><T>Gender</T><select value={editingProfile.gender} onChange={e => setEditingProfile({
                ...editingProfile,
                gender: e.target.value
              })}><option value="male"><T>Male</T></option><option value="female"><T>Female</T></option><option value="nonbinary"><T>Non-binary</T></option><option value="unspecified"><T>Prefer not to say</T></option></select></label><div className="family-actions"><button className="button button-orange" disabled={busy}><T>Save</T></button><button type="button" className="account-switch" onClick={() => setEditingProfile(null)}><T>Cancel</T></button></div>
        </form> : <article className="family-item" key={profile.id}><div><b>{profile.name}</b><span>{profile.age} · <T text={profile.gender === 'unspecified' ? 'Gender not set' : profile.gender} /></span></div><div className="family-actions"><button className="account-switch" disabled={busy} onClick={() => setEditingProfile({
                ...profile,
                age: String(profile.age)
              })}><T>Edit</T></button><button className="account-switch danger-link" disabled={busy} onClick={() => deleteProfile(profile.id)}><T>Remove</T></button></div></article>)}</div> : <p className="family-empty"><T>No family profiles added yet.</T></p>}
        {showProfileForm ? <form className="family-item family-editor" onSubmit={addProfile}><label><T>Name</T><input required maxLength="100" value={profileForm.name} onChange={e => setProfileForm({
              ...profileForm,
              name: e.target.value
            })} /></label><label><T>Age</T><input required type="number" min="0" max="120" value={profileForm.age} onChange={e => setProfileForm({
              ...profileForm,
              age: e.target.value
            })} /></label><label><T>Gender</T><select value={profileForm.gender} onChange={e => setProfileForm({
              ...profileForm,
              gender: e.target.value
            })}><option value="male"><T>Male</T></option><option value="female"><T>Female</T></option><option value="nonbinary"><T>Non-binary</T></option><option value="unspecified"><T>Prefer not to say</T></option></select></label><div className="family-actions"><button className="button button-orange" disabled={busy}><T>Add profile</T></button><button type="button" className="account-switch" onClick={() => setShowProfileForm(false)}><T>Cancel</T></button></div></form> : profiles.length < 5 && <button className="button button-orange family-add" disabled={busy} onClick={() => setShowProfileForm(true)}><T>+ Add family member</T></button>}
      </section></details>
      <details className="account-group"><summary><T>Account settings</T></summary><section className="account-panel"><b>{user.email}</b><p><T>Signed in to your Style by Rinero account.</T></p><a className="button button-outline" href="/account/security"><T>Account security and passkeys</T></a><button className="button button-outline" disabled={busy} onClick={logout}><T text={busy?'Please wait…':'Sign out'}/></button></section></details>
      </div> : <form className="account-panel account-form" onSubmit={run}>
      {mode === 'register' && verifiedEmail && <>
        <div className="account-fields"><label><T>First name</T><input name="first_name" autoComplete="given-name" required maxLength="80" value={form.first_name} onChange={update} /></label><label><T>Last name</T><input name="last_name" autoComplete="family-name" required maxLength="80" value={form.last_name} onChange={update} /></label></div>
        <label><T>Phone number</T><small><T>Include your country code, for example +353.</T></small><input name="phone" type="tel" autoComplete="tel" required value={form.phone} onChange={update} maxLength="32" /></label>
        <div className="account-fields"><label><T>Age (optional)</T><input name="age" type="number" min="13" max="120" value={form.age} onChange={update} /></label><label><T>Gender (optional)</T><select name="gender" value={form.gender} onChange={update}><option value="unspecified"><T>Prefer not to say</T></option><option value="male"><T>Man</T></option><option value="female"><T>Woman</T></option><option value="nonbinary"><T>Non-binary</T></option></select></label></div>
        <p className="account-help"><T>Family profiles for children can be added after account setup.</T></p>
      </>}
      <label><T>Email address</T><input name="email" type="email" autoComplete="email" required maxLength="254" value={form.email} readOnly={Boolean(mode === 'register' && verifiedEmail && !existingAccount)} onChange={update} /></label>
      {mode === 'register' && verifiedEmail && <p className="account-help"><T>Email verified. Complete your account setup below.</T></p>}
      {(mode === 'signin' || verifiedEmail) && <div className="auth-methods" role="group" aria-label={t("Sign-in method")}><button type="button" className={authMethod === 'password' ? 'selected' : ''} disabled={busy} aria-pressed={authMethod === 'password'} onClick={() => {setAuthMethod('password');setError('');}}><T>Email & password</T></button><button type="button" className={authMethod === 'passkey' ? 'selected' : ''} disabled={busy} aria-pressed={authMethod === 'passkey'} onClick={() => {setAuthMethod('passkey');setError('');}}><T>Passkey</T></button></div>}
      {authMethod === 'password' && (mode === 'signin' || verifiedEmail) && <label><T>Password</T><input name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 10 : undefined} maxLength="128" required value={form.password || ''} onChange={update} /></label>}
      {authMethod === 'password' && mode === 'register' && verifiedEmail && <p className="account-help"><T>Use at least 10 characters. You can recover your account by email if needed.</T></p>}
    {mode === 'register' && !verifiedEmail && <HumanCheck key={humanKey} onChange={(token,ready)=>{setHumanToken(token);setHumanReady(ready)}} />}
      {mode === 'signin' && authMethod === 'password' && <a className="account-switch" href="/account/recover"><T>Forgot your password?</T></a>}<button className="button button-orange account-submit" disabled={busy}><T text={busy ? authMethod === 'passkey' ? 'Waiting for your device…' : 'Please wait…' : mode === 'register' && !verifiedEmail ? 'Send verification email' : authMethod === 'passkey' ? mode === 'register' ? 'Create account with passkey' : 'Continue with passkey' : mode === 'register' ? 'Create account' : 'Sign in'} /></button>
      {!existingAccount && <button type="button" className="account-switch" onClick={() => {
        setMode(mode === 'register' ? 'signin' : 'register');
        setError('');
        setMessage('');
      }}><T text={mode === 'register' ? 'Already registered? Sign in' : 'New to Style? Create an account'} /></button>}
    </form>}
  </>;
}
}
