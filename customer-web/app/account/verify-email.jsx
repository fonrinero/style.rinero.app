'use client';

import { userMessage } from "../ui/translate.cjs";
import { localeHeaders } from '../ui/locale-request';
import { T } from "../ui/language-provider";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
export default function VerifyEmail() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const supplied = new URLSearchParams(window.location.hash.slice(1)).get('token') || window.history.state?.rineroVerificationToken || '';
    window.history.replaceState({...window.history.state,rineroVerificationToken:supplied},'',window.location.pathname+window.location.search);

    setToken(supplied);
    if (!supplied) setError('This verification link is invalid or expired. Request a new one.');
  }, []);
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/auth/email/verify', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          ...localeHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'This verification link could not be used.');
      const target = result.return_to === '/business-account' ? '/business-account' : '/account';
      const params = new URLSearchParams({
        lang: localeHeaders()['Accept-Language'],
        verified: '1',
        email: result.email || ''
      });
      if (!result.can_register) params.set('existing', '1');
      const state={...window.history.state};delete state.rineroVerificationToken;window.history.replaceState(state,'',window.location.pathname+window.location.search);
      router.replace(`${target}?${params.toString()}`);
    } catch (err) {
      setError(userMessage(err, "The request could not be completed."));
    } finally {
      setBusy(false);
    }
  }
  return <main className="results-page wrap"><section className="account-panel account-form">
    <span className="eyebrow"><T>EMAIL VERIFICATION</T></span><h1><T>Confirm your email.</T></h1>
    <p><T>Press the button to verify this address and continue. This link can only be used once.</T></p>
    {error && <div className="account-alert error" role="alert"><T text={error} /></div>}
    {error && <a className="button button-outline" href="/account?mode=register"><T>Request a new verification email</T></a>}
    <button className="button button-orange account-submit" disabled={busy || !token} onClick={confirm}><T text={busy ? 'Verifying…' : 'Verify email and continue'} /></button>
  </section></main>;
}
