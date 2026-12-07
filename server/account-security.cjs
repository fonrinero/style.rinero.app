'use strict';

const crypto = require('node:crypto');
const digest = v => crypto.createHash('sha256').update(v).digest();
const fail = (status, message) => {
  throw Object.assign(new Error(message), {
    status
  });
};
module.exports = function ({
  query,
  pool,
  send,
  currentUser,
  assertSameOrigin,
  bodyJson,
  rateLimitSubject,
  passwordHash,
  verifyPassword,
  emailTransport,
  publicUrl,
  webauthn,
  RP_ID,
  RP_NAME,
  expectedWebAuthnOrigin,
  cookie,
  turnstile
}) {
  const token = () => crypto.randomBytes(32).toString('base64url');
  const session = req => digest(String(req.headers.authorization || cookie(req, 'style_session') || ''));
  async function transaction(fn) {
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const value = await fn(c);
      await c.commit();
      return value;
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
  async function grant(req, user) {
    const value = token();
    await query('INSERT INTO credential_grants(token_hash,user_id,session_hash,expires_at) VALUES(?,?,?,UTC_TIMESTAMP()+INTERVAL 5 MINUTE)', [digest(value), user.id, session(req)]);
    return value;
  }
  async function consumeGrant(c, req, user, value) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(value || '')) fail(403, 'Confirm your password or passkey again.');
    const [rows] = await c.execute('SELECT token_hash FROM credential_grants WHERE token_hash=? AND user_id=? AND session_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE', [digest(value), user.id, session(req)]);
    if (!rows.length) fail(403, 'Confirm your password or passkey again.');
    await c.execute('DELETE FROM credential_grants WHERE token_hash=?', [digest(value)]);
  }
  async function storeChallenge(req, user, challenge, purpose) {
    await query('INSERT INTO credential_challenges(id,user_id,session_hash,challenge_hash,purpose,expires_at) VALUES(UUID(),?,?,?,?,UTC_TIMESTAMP()+INTERVAL 5 MINUTE)', [user.id, session(req), digest(challenge), purpose]);
  }
  async function takeChallenge(req, user, credential, purpose) {
    let challenge;
    try {
      challenge = JSON.parse(Buffer.from(credential.response.clientDataJSON, 'base64url')).challenge;
    } catch {
      fail(400, 'Invalid passkey response.');
    }
    if (typeof challenge !== 'string' || challenge.length > 256) fail(400, 'Invalid passkey response.');
    return transaction(async c => {
      const [rows] = await c.execute('SELECT id FROM credential_challenges WHERE user_id=? AND session_hash=? AND challenge_hash=? AND purpose=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE', [user.id, session(req), digest(challenge), purpose]);
      if (!rows.length) fail(400, 'Passkey request expired. Start again.');
      await c.execute('DELETE FROM credential_challenges WHERE id=?', [rows[0].id]);
      return challenge;
    });
  }
  return async function (req, res, url) {
    const path = url.pathname;
    if (!path.startsWith('/api/v1/auth/recovery/') && !path.startsWith('/api/v1/auth/security/') && !path.startsWith('/api/v1/auth/team-invite')) return null;
    if (req.method !== 'GET') assertSameOrigin(req);
    const input = req.method === 'GET' ? {} : await bodyJson(req);
    if (path === '/api/v1/auth/recovery/request' && req.method === 'POST') {
      const generic = {
        message: 'If this account exists, a recovery link has been sent.'
      };
      const email = String(input.email || '').trim().toLowerCase();
      if (!rateLimitSubject('recovery-email', email, 3, 3600000)) return send(res, 202, generic);
      await turnstile.verify(input.turnstile_token);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(res, 202, generic);
      if (!emailTransport.configured()) fail(503, 'Email verification is temporarily unavailable.');
      const users = await query('SELECT id,email FROM users WHERE email=? AND email_verified_at IS NOT NULL', [email]);
      if (users.length) {
        const value = token();
        await transaction(async c => {
          await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [users[0].id]);
          await c.execute('DELETE FROM account_recovery_tokens WHERE user_id=?', [users[0].id]);
          await c.execute('INSERT INTO account_recovery_tokens(id,user_id,token_hash,expires_at) VALUES(UUID(),?,?,UTC_TIMESTAMP()+INTERVAL 15 MINUTE)', [users[0].id, digest(value)]);
        });
        try {
          await emailTransport.sendMail({
            from: process.env.STYLE_EMAIL_FROM,
            to: email,
            subject: 'Reset your Style by Rinero password',
            text: `A password reset was requested for your account. Open this link within 15 minutes:\n\n${publicUrl.origin}/account/recover#token=${value}\n\nIf you did not request this, ignore this email. Your password has not changed.`
          });
        } catch {
          await query('DELETE FROM account_recovery_tokens WHERE token_hash=?', [digest(value)]);
          fail(503, 'Email verification is temporarily unavailable.');
        }
      }
      return send(res, 202, generic);
    }
    if (path === '/api/v1/auth/recovery/reset' && req.method === 'POST') {
      if (!/^[A-Za-z0-9_-]{43}$/.test(input.token || '') || typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 128) fail(400, 'Use a valid recovery link and a password between 10 and 128 characters.');
      if (!rateLimitSubject('recovery-token', input.token, 8, 900000)) fail(429, 'Too many attempts. Try again later.');
      const encoded = await passwordHash(input.password);
      await transaction(async c => {
        const [rows] = await c.execute('SELECT user_id FROM account_recovery_tokens WHERE token_hash=? AND expires_at>UTC_TIMESTAMP() AND consumed_at IS NULL FOR UPDATE', [digest(input.token)]);
        if (!rows.length) fail(400, 'This recovery link is invalid or expired. Request a new one.');
        const id = rows[0].user_id;
        await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [id]);
        await c.execute('UPDATE users SET password_hash=? WHERE id=?', [encoded, id]);
        await c.execute('UPDATE sessions SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL', [id]);
        await c.execute('DELETE FROM account_recovery_tokens WHERE user_id=?', [id]);
        await c.execute('DELETE FROM credential_grants WHERE user_id=?', [id]);
        await c.execute('DELETE FROM credential_challenges WHERE user_id=?', [id]);
        await c.execute('DELETE FROM webauthn_challenges WHERE user_id=?', [id]);
      });
      return send(res, 200, {
        reset: true,
        message: 'Password updated. Sign in again on your devices.'
      });
    }
    const user = await currentUser(req);
    if (!user) fail(401, 'Sign in first.');
    if (path === '/api/v1/auth/team-invite' && req.method === 'POST') {
      if (!/^[A-Za-z0-9_-]{43}$/.test(input.token || '')) fail(400, 'Invitation is invalid or expired.');
      await transaction(async c => {
        const [rows] = await c.execute('SELECT * FROM business_invites WHERE token_hash=? AND accepted_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE', [digest(input.token)]);
        const invite = rows[0];
        if (!invite || invite.email.toLowerCase() !== user.email.toLowerCase()) fail(403, 'Sign in with the verified email address that received this invitation.');
        const [users] = await c.execute('SELECT email_verified_at FROM users WHERE id=?', [user.id]);
        if (!users[0]?.email_verified_at) fail(403, 'Verify your account email first.');
        const [owners] = await c.execute("SELECT id FROM business_memberships WHERE business_id=? AND user_id=? AND access_role='owner'", [invite.business_id, user.id]);
        if (owners.length) fail(409, 'You already own this business.');
        await c.execute("INSERT INTO business_memberships(id,business_id,user_id,access_role) VALUES(UUID(),?,?,?) ON DUPLICATE KEY UPDATE access_role=VALUES(access_role),active=1", [invite.business_id, user.id, invite.access_role]);
        await c.execute('UPDATE business_invites SET accepted_at=UTC_TIMESTAMP() WHERE id=?', [invite.id]);
      });
      return send(res, 200, {
        accepted: true
      });
    }
    if (req.method !== 'GET' && !rateLimitSubject('credential-management', user.id, 30, 900000)) fail(429, 'Too many attempts. Try again later.');
    if (path === '/api/v1/auth/security/passkeys' && req.method === 'GET') {
      const [users, passkeys] = await Promise.all([query('SELECT password_hash FROM users WHERE id=?', [user.id]), query('SELECT id,created_at,last_used_at FROM passkey_credentials WHERE user_id=? ORDER BY created_at', [user.id])]);
      return send(res, 200, {
        has_password: !!users[0]?.password_hash,
        passkeys
      });
    }
    if (path === '/api/v1/auth/security/reauth/password' && req.method === 'POST') {
      const rows = await query('SELECT password_hash FROM users WHERE id=?', [user.id]);
      if (typeof input.password !== 'string' || input.password.length > 128 || !rows[0]?.password_hash || !(await verifyPassword(input.password, rows[0].password_hash))) fail(401, 'Password is incorrect.');
      return send(res, 200, {
        grant: await grant(req, user)
      });
    }
    if (path === '/api/v1/auth/security/reauth/options' && req.method === 'POST') {
      const rows = await query('SELECT credential_id,transports FROM passkey_credentials WHERE user_id=?', [user.id]);
      if (!rows.length) fail(409, 'Confirm your current password instead.');
      const wa = await webauthn();
      const options = await wa.generateAuthenticationOptions({
        rpID: RP_ID,
        userVerification: 'required',
        allowCredentials: rows.map(c => ({
          id: c.credential_id,
          transports: c.transports ? JSON.parse(c.transports) : []
        }))
      });
      await storeChallenge(req, user, options.challenge, 'verify');
      return send(res, 200, options);
    }
    if (path === '/api/v1/auth/security/reauth/verify' && req.method === 'POST') {
      const challenge = await takeChallenge(req, user, input, 'verify');
      const rows = await query('SELECT * FROM passkey_credentials WHERE user_id=? AND credential_id=?', [user.id, input.id]);
      if (!rows.length) fail(401, 'Passkey could not be verified.');
      const c = rows[0],
        wa = await webauthn();
      let result;
      try {
        result = await wa.verifyAuthenticationResponse({
          response: input,
          expectedChallenge: challenge,
          expectedOrigin: expectedWebAuthnOrigin(req),
          expectedRPID: RP_ID,
          requireUserVerification: true,
          credential: {
            id: c.credential_id,
            publicKey: new Uint8Array(c.public_key),
            counter: Number(c.sign_count),
            transports: c.transports ? JSON.parse(c.transports) : []
          }
        });
      } catch {
        fail(401, 'Passkey could not be verified.');
      }
      if (!result.verified) fail(401, 'Passkey could not be verified.');
      await query('UPDATE passkey_credentials SET sign_count=?,last_used_at=UTC_TIMESTAMP() WHERE id=?', [result.authenticationInfo.newCounter, c.id]);
      return send(res, 200, {
        grant: await grant(req, user)
      });
    }
    if (path === '/api/v1/auth/security/passkeys/options' && req.method === 'POST') {
      await transaction(c => consumeGrant(c, req, user, input.grant));
      const rows = await query('SELECT credential_id FROM passkey_credentials WHERE user_id=?', [user.id]);
      if (rows.length >= 10) fail(409, 'You can save up to ten passkeys.');
      const wa = await webauthn();
      const options = await wa.generateRegistrationOptions({
        rpName: RP_NAME,
        rpID: RP_ID,
        userName: user.email,
        userDisplayName: user.display_name,
        userID: new Uint8Array(Buffer.from(user.id)),
        attestationType: 'none',
        excludeCredentials: rows.map(c => ({
          id: c.credential_id
        })),
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required'
        }
      });
      await storeChallenge(req, user, options.challenge, 'add');
      return send(res, 200, options);
    }
    if (path === '/api/v1/auth/security/passkeys/verify' && req.method === 'POST') {
      const challenge = await takeChallenge(req, user, input, 'add');
      const wa = await webauthn();
      let verified;
      try {
        verified = await wa.verifyRegistrationResponse({
          response: input,
          expectedChallenge: challenge,
          expectedOrigin: expectedWebAuthnOrigin(req),
          expectedRPID: RP_ID,
          requireUserVerification: true
        });
      } catch {
        fail(400, 'Passkey setup could not be confirmed.');
      }
      if (!verified.verified || !verified.registrationInfo) fail(400, 'Passkey setup could not be confirmed.');
      const stored = verified.registrationInfo.credential;
      await transaction(async c => {
        await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [user.id]);
        const [count] = await c.execute('SELECT id FROM passkey_credentials WHERE user_id=? FOR UPDATE', [user.id]);
        if (count.length >= 10) fail(409, 'You can save up to ten passkeys.');
        await c.execute('INSERT INTO passkey_credentials(id,user_id,credential_id,public_key,sign_count,transports) VALUES(UUID(),?,?,?,?,?)', [user.id, stored.id, Buffer.from(stored.publicKey), stored.counter, JSON.stringify(stored.transports || [])]);
      });
      return send(res, 201, {
        saved: true
      });
    }
    const remove = path.match(/^\/api\/v1\/auth\/security\/passkeys\/([0-9a-f-]{36})$/i);
    if (remove && req.method === 'DELETE') {
      await transaction(async c => {
        await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [user.id]);
        await consumeGrant(c, req, user, input.grant);
        const [users] = await c.execute('SELECT password_hash FROM users WHERE id=?', [user.id]);
        const [keys] = await c.execute('SELECT id FROM passkey_credentials WHERE user_id=? FOR UPDATE', [user.id]);
        if (!keys.some(k => k.id === remove[1])) fail(404, 'Passkey not found.');
        if (keys.length <= 1 && !users[0].password_hash) fail(409, 'Keep at least one sign-in method. Set a password through email recovery before removing your last passkey.');
        await c.execute('DELETE FROM passkey_credentials WHERE id=? AND user_id=?', [remove[1], user.id]);
      });
      return send(res, 200, {
        removed: true
      });
    }
    fail(405, 'Method not allowed.');
  };
};
