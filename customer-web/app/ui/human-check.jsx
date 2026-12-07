'use client';

import { useEffect, useRef, useState } from 'react';
let scriptPromise;
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.nonce = document.querySelector('script[nonce]')?.nonce || '';
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Verification could not load. Refresh and try again.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}
export default function HumanCheck({
  onChange
}) {
  const container = useRef(null),
    callback = useRef(onChange);
  callback.current = onChange;
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true,
      widget,
      api;
    callback.current('', false);
    fetch('/api/v1/public/registration-security', {
      cache: 'no-store'
    }).then(async response => {
      if (!response.ok) throw new Error('Verification is unavailable. Try again shortly.');
      const config = await response.json();
      if (!active) return;
      if (!config.enabled) {
        callback.current('', true);
        return;
      }
      if (!config.site_key) throw new Error('Verification is unavailable. Try again shortly.');
      api = await loadScript();
      if (!active) return;
      widget = api.render(container.current, {
        sitekey: config.site_key,
        action: 'registration',
        theme: 'auto',
        callback: token => {
          if (active) {
            setError('');
            callback.current(token, true);
          }
        },
        'expired-callback': () => {
          if (active) callback.current('', false);
        },
        'error-callback': () => {
          if (active) {
            setError('Verification could not complete. Refresh and try again.');
            callback.current('', false);
          }
        }
      });
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => {
      active = false;
      if (widget !== undefined) api?.remove(widget);
    };
  }, []);
  return <div><div ref={container} />{error && <p role="alert">{error}</p>}</div>;
}
