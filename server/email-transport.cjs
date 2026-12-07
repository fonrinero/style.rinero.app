'use strict';
const nodemailer = require('nodemailer');
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function emailError(code) {
  return Object.assign(new Error('Email delivery is temporarily unavailable.'), { code, status: 503 });
}
function senderAddress(from) {
  if (typeof from === 'object' && from) return String(from.address || '').trim().toLowerCase();
  const value = String(from || '').trim();
  if (/[\r\n]/.test(value)) return '';
  return (value.match(/<([^<>]+)>$/)?.[1] || value).trim().toLowerCase();
}
function createEmailTransport({ env = process.env, fetchImpl = globalThis.fetch, mailer = nodemailer, now = Date.now } = {}) {
  let cachedToken = null, pendingToken = null;
  function settings() {
    const mode = env.SMTP_AUTH_MODE || 'password';
    const host = String(env.SMTP_HOST || '').trim();
    const port = Number(env.SMTP_PORT || 587);
    if (!host || !env.STYLE_EMAIL_FROM || !Number.isInteger(port) || port < 1 || port > 65535) throw emailError('EMAIL_CONFIG');
    const user = String(env.SMTP_USER || '').trim().toLowerCase();
    if (mode === 'microsoft_oauth') {
      if (host.toLowerCase() !== 'smtp.office365.com' || port !== 587 || env.SMTP_SECURE === 'true' ||
          !GUID.test(env.M365_TENANT_ID || '') || !GUID.test(env.M365_CLIENT_ID || '') || !env.M365_CLIENT_SECRET ||
          !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user) || senderAddress(env.STYLE_EMAIL_FROM) !== user) throw emailError('M365_CONFIG');
    } else if (mode !== 'password') throw emailError('EMAIL_AUTH_MODE');
    return { mode, host, port, user };
  }
  async function token(force = false) {
    if (!force && cachedToken && cachedToken.expiresAt > now() + 60000) return cachedToken.value;
    if (pendingToken) return pendingToken;
    pendingToken = (async () => {
      let response, data;
      try {
        response = await fetchImpl(`https://login.microsoftonline.com/${env.M365_TENANT_ID}/oauth2/v2.0/token`, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: env.M365_CLIENT_ID, client_secret: env.M365_CLIENT_SECRET,
            grant_type: 'client_credentials', scope: 'https://outlook.office365.com/.default' })
        });
        if (!response.ok) throw emailError(`M365_TOKEN_HTTP_${response.status}`);
        data = await response.json();
      } catch (error) {
        if (String(error.code || '').startsWith('M365_TOKEN_')) throw error;
        throw emailError('M365_TOKEN_NETWORK');
      }
      const lifetime = Number(data.expires_in);
      if (typeof data.access_token !== 'string' || !data.access_token || String(data.token_type).toLowerCase() !== 'bearer' || !Number.isFinite(lifetime) || lifetime <= 0) throw emailError('M365_TOKEN_RESPONSE');
      cachedToken = { value: data.access_token, expiresAt: now() + Math.min(lifetime, 86400) * 1000 };
      return cachedToken.value;
    })();
    try { return await pendingToken; } finally { pendingToken = null; }
  }
  async function transport(config, force = false) {
    const oauth = config.mode === 'microsoft_oauth';
    return mailer.createTransport({
      host: config.host, port: config.port,
      secure: oauth ? false : env.SMTP_SECURE === 'true' || config.port === 465,
      ...(oauth ? { requireTLS: true, tls: { minVersion: 'TLSv1.2' } } : {}),
      auth: oauth ? { type: 'OAuth2', user: config.user, accessToken: await token(force) } :
        config.user ? { user: config.user, pass: env.SMTP_PASSWORD || '' } : undefined,
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
    });
  }
  async function operate(method, message) {
    const config = settings();
    if (config.mode === 'microsoft_oauth' && message && (senderAddress(message.from || env.STYLE_EMAIL_FROM) !== config.user || message.sender || message.envelope)) throw emailError('M365_SENDER');
    for (let attempt = 0; attempt < 2; attempt++) {
      let smtp;
      try {
        smtp = await transport(config, attempt === 1);
        return await smtp[method](message);
      } catch (error) {
        // Retry only an authentication rejection, which happens before message delivery.
        if (config.mode === 'microsoft_oauth' && attempt === 0 && error.code === 'EAUTH') { cachedToken = null; continue; }
        if (String(error.code || '').startsWith('M365_') || error.code === 'EMAIL_CONFIG' || error.code === 'EMAIL_AUTH_MODE') throw error;
        const safeCode = /^[A-Z][A-Z0-9_]{0,40}$/.test(error.code || '') ? error.code : 'EMAIL_SEND';
        throw emailError(safeCode);
      } finally { smtp?.close?.(); }
    }
  }
  return {
    configured: () => { try { settings(); return true; } catch { return false; } },
    sendMail: message => operate('sendMail', message),
    verify: () => operate('verify')
  };
}
module.exports = { createEmailTransport, senderAddress };
