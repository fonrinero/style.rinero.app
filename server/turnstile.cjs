'use strict';

const crypto = require('node:crypto');
function createTurnstile({
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = Date.now
} = {}) {
  const used = new Map();
  const config = () => ({
    enabled: env.TURNSTILE_ENABLED === 'true',
    site_key: env.TURNSTILE_SITE_KEY || ''
  });
  async function verify(token) {
    if (!config().enabled) return;
    if (!env.TURNSTILE_SECRET_KEY || !config().site_key) throw Object.assign(new Error('Human verification is temporarily unavailable.'), {
      status: 503
    });
    if (typeof token !== 'string' || !token || token.length > 2048) throw Object.assign(new Error('Complete the human verification and try again.'), {
      status: 400
    });
    for (const [key, expiry] of used) if (expiry < now()) used.delete(key);
    const key = crypto.createHash('sha256').update(token).digest('hex');
    if (used.has(key)) throw Object.assign(new Error('Complete a new human verification and try again.'), {
      status: 400
    });
    if (used.size > 10000) throw Object.assign(new Error('Human verification is busy. Try again shortly.'), {
      status: 503
    });
    used.set(key, now() + 300000);
    let response, data;
    try {
      response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token
        }),
        signal: AbortSignal.timeout(10000)
      });
      data = await response.json();
    } catch {
      throw Object.assign(new Error('Human verification is temporarily unavailable.'), {
        status: 503
      });
    }
    const host = new URL(env.PUBLIC_URL || 'https://style.rinero.app').hostname;
    if (!response.ok || data.success !== true || data.hostname !== host || data.action !== 'registration') throw Object.assign(new Error('Complete a new human verification and try again.'), {
      status: 400
    });
  }
  return {
    config,
    verify
  };
}
module.exports = {
  createTurnstile
};
