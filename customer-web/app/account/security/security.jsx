'use client';
import { T } from '../../ui/language-provider';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { customerApi as api } from '../../ui/customer-api';
export default function AccountSecurity() {
  const [data, setData] = useState(null),
    [password, setPassword] = useState(''),
    [method, setMethod] = useState('password'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  async function load() {
    const result = await api('auth/security/passkeys');
    setData(result);
    if (!result.has_password) setMethod('passkey');
  }
  useEffect(() => {
    load().catch(e => setError(e.message));
  }, []);
  async function confirm() {
    if (method === 'password') return (await api('auth/security/reauth/password', {
      password
    })).grant;
    const options = await api('auth/security/reauth/options', {});
    const credential = await startAuthentication({
      optionsJSON: options
    });
    return (await api('auth/security/reauth/verify', credential)).grant;
  }
  async function run(fn) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      setPassword('');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="account-panel account-form"><h1><T text={"Account security"} /></h1><p><T text={"Confirm your current password or passkey before adding or removing a passkey."} /></p>{data && <><fieldset disabled={busy}><legend><T text={"Confirm it is you"} /></legend><label><T text={"Confirmation method"} /><select value={method} onChange={e => setMethod(e.target.value)}>{data.has_password && <option value="password"><T text={"Current password"} /></option>}{data.passkeys.length > 0 && <option value="passkey"><T text={"Existing passkey"} /></option>}</select></label>{method === 'password' && <label><T text={"Current password"} /><input type="password" autoComplete="current-password" maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></label>}<button className="button button-orange" onClick={() => run(async () => {
          const grant = await confirm();
          const options = await api('auth/security/passkeys/options', {
            grant
          });
          const credential = await startRegistration({
            optionsJSON: options
          });
          await api('auth/security/passkeys/verify', credential);
          setMessage('Passkey added.');
        })}><T text={"Add a passkey"} /></button><h2><T text={"Your passkeys"} /></h2>{data.passkeys.length ? data.passkeys.map((p, i) => <article key={p.id} className="manage-note"><b><T text={"Passkey "} />{i + 1}</b><p><T text={"Added "} />{new Date(p.created_at).toLocaleDateString()}{p.last_used_at ? ` · Last used ${new Date(p.last_used_at).toLocaleDateString()}` : ''}</p><button className="button button-outline" disabled={data.passkeys.length === 1 && !data.has_password} onClick={() => {
            if (window.confirm('Remove this passkey?')) run(async () => {
              const grant = await confirm();
              await api(`auth/security/passkeys/${p.id}`, {
                grant
              }, 'DELETE');
              setMessage('Passkey removed.');
            });
          }}><T text={"Remove passkey"} /></button></article>) : <p><T text={"No passkeys yet. You can add one alongside your password."} /></p>}</fieldset>{data.passkeys.length === 1 && !data.has_password && <p><T>Add another passkey or set a password before removing your last sign-in method.</T></p>}</>}{!data && !error && <p role="status"><T>Checking your account…</T></p>}{error && <><p role="alert"><T text={error}/></p><button className="button button-outline" onClick={()=>{setError('');load().catch(e=>setError(e.message))}}><T>Retry</T></button></>}{message && <p role="status"><T text={message}/></p>}<Link href="/account/recover"><T text={"Set or reset a password by email"} /></Link><Link href="/account"><T text={"My account"} /></Link><Link href="/business-account"><T text={"Business workspace"} /></Link></section>;
}
