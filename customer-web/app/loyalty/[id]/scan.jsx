'use client';
import { T } from '../../ui/language-provider';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { customerApi as api } from '../../ui/customer-api';
export default function ScanVisit({
  businessId,
  source
}) {
  const [status, setStatus] = useState('checking'),
    [error, setError] = useState('');
  useEffect(() => {
    api('auth/me').then(data => setStatus(data.user.role === 'customer' ? 'ready' : 'wrong-role')).catch(e => {
      if (e.status === 401) setStatus('guest');else {
        setError(e.message);
        setStatus('error');
      }
    });
  }, []);
  const next = `/loyalty/${businessId}?source=${source}`;
  return <section className="account-panel">{status === 'checking' && <p role="status"><T text={"Checking your account…"} /></p>}{status === 'guest' && <><p><T text={"Sign in to your customer account to request validation."} /></p><Link className="button button-orange" href={`/account?next=${encodeURIComponent(next)}`}><T text={"Customer sign in"} /></Link><Link className="account-switch" href={`/account?mode=register&next=${encodeURIComponent(next)}`}><T text={"Create a customer account"} /></Link></>}{status === 'wrong-role' && <p><T text={"Use your customer account to collect stamps. Business accounts validate visits from the business workspace."} /></p>}{error && <p className="account-alert error" role="alert">{error}</p>}{['ready', 'busy'].includes(status) && <button className="button button-orange" disabled={status === 'busy'} onClick={async () => {
      setStatus('busy');
      setError('');
      try {
        await api(`loyalty/${businessId}/scan`, {
          source
        });
        setStatus('sent');
      } catch (e) {
        setError(e.message);
        setStatus('ready');
      }
    }}><T text={status === 'busy' ? 'Requesting…' : 'Request visit validation'} /></button>}{status === 'sent' && <><p className="account-alert success" role="status"><T text={"Your visit is awaiting staff validation. A scan alone does not award a stamp."} /></p><Link href="/account"><T text={"View your loyalty cards"} /></Link></>}</section>;
}
