'use strict';

const crypto = require('node:crypto');
const error = (status, message) => Object.assign(new Error(message), {
  status
});
function verifySignature(body, header, secret, now = Date.now()) {
  if (!secret || typeof header !== 'string') throw error(400, 'Invalid payment event signature.');
  const parts = header.split(',').map(p => p.split('='));
  const t = parts.find(([key]) => key === 't')?.[1];
  if (!/^\d+$/.test(t || '') || Math.abs(now / 1000 - Number(t)) > 300) throw error(400, 'Expired payment event signature.');
  const expected = crypto.createHmac('sha256', secret).update(`${t}.`).update(body).digest();
  if (!parts.some(([key, value]) => key === 'v1' && /^[a-f0-9]{64}$/i.test(value || '') && crypto.timingSafeEqual(Buffer.from(value, 'hex'), expected))) throw error(400, 'Invalid payment event signature.');
  return JSON.parse(body.toString('utf8'));
}
function createStripePayments({
  query,
  pool,
  send,
  requireUser,
  assertSameOrigin,
  bodyJson,
  uuid,
  publicUrl,
  env = process.env,
  fetchImpl = globalThis.fetch
}) {
  const configured = () => env.PAYMENTS_ENABLED === 'true' && !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET;
  const api = async (path, {
    method = 'GET',
    params = {},
    key,
    account
  } = {}) => {
    if (!env.STRIPE_SECRET_KEY) throw error(503, 'Stripe is not configured.');
    const headers = {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`
    };
    if (key) headers['Idempotency-Key'] = key;
    if (account) headers['Stripe-Account'] = account;
    if (method !== 'GET') headers['Content-Type'] = 'application/x-www-form-urlencoded';
    let response, data;
    try {
      response = await fetchImpl(`https://api.stripe.com/v1/${path}`, {
        method,
        headers,
        body: method === 'GET' ? undefined : new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined)),
        signal: AbortSignal.timeout(15000)
      });
      data = await response.json();
    } catch {
      throw error(503, 'The payment provider is temporarily unavailable.');
    }
    if (!response.ok) throw error(502, 'The payment provider could not complete this request.');
    return data;
  };
  async function checkout({
    booking,
    service,
    user
  }) {
    if (!configured()) throw error(503, 'Online payments are not enabled.');
    const amount = service.payment_mode === 'deposit' ? Number(service.deposit_amount_cents) : Number(service.price_cents);
    if (!service.stripe_connected_account || !Number.isInteger(amount) || amount < 100 || amount > service.price_cents) throw error(409, 'This business must finish its payment setup.');
    const account = await api(`accounts/${service.stripe_connected_account}`);
    if (!account.charges_enabled || !account.payouts_enabled) throw error(409, 'This business’s payment account is not ready.');
    await query("INSERT INTO stripe_checkouts(booking_id,business_id,account_id,amount_cents) VALUES(?,?,?,?)", [booking.id, service.business_id, service.stripe_connected_account, amount]);
    const session = await api('checkout/sessions', {
      method: 'POST',
      key: `booking-${booking.id}`,
      params: {
        mode: 'payment',
        'payment_method_types[0]': 'card',
        customer_email: user.email,
        'line_items[0][price_data][currency]': 'eur',
        'line_items[0][price_data][unit_amount]': amount,
        'line_items[0][price_data][product_data][name]': `${service.payment_mode === 'deposit' ? 'Deposit: ' : ''}${booking.service_name}`,
        'line_items[0][quantity]': 1,
        'payment_intent_data[application_fee_amount]': 50,
        'payment_intent_data[transfer_data][destination]': service.stripe_connected_account,
        'payment_intent_data[on_behalf_of]': service.stripe_connected_account,
        'metadata[booking_id]': booking.id,
        client_reference_id: booking.id,
        expires_at: Math.floor(Date.now() / 1000) + 1800,
        success_url: `${publicUrl.origin}/account?payment=processing`,
        cancel_url: `${publicUrl.origin}/account?payment=cancelled`
      }
    });
    if (!/^https:\/\/checkout\.stripe\.com\//.test(session.url || '')) throw error(502, 'Invalid payment provider response.');
    await query('UPDATE stripe_checkouts SET session_id=? WHERE booking_id=?', [session.id, booking.id]);
    return session.url;
  }
  async function webhook(req, res) {
    if (!env.STRIPE_WEBHOOK_SECRET) throw error(503, 'Payment events are not configured.');
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 512 * 1024) throw error(413, 'Payment event too large.');
      chunks.push(chunk);
    }
    const event = verifySignature(Buffer.concat(chunks), req.headers['stripe-signature'], env.STRIPE_WEBHOOK_SECRET);
    if (!['checkout.session.completed', 'checkout.session.expired', 'charge.refunded'].includes(event.type)) return send(res, 200, {
      received: true
    });
    const object = event.data?.object;
    if (!object?.id) throw error(400, 'Invalid payment event.');
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const [known] = await c.execute('SELECT id FROM stripe_events WHERE id=? FOR UPDATE', [event.id]);
      if (known.length) {
        await c.commit();
        return send(res, 200, {
          received: true
        });
      }
      if (event.type === 'charge.refunded') {
        const [rows] = await c.execute("SELECT * FROM stripe_checkouts WHERE payment_intent=? FOR UPDATE", [object.payment_intent || '']);
        const payment = rows[0];
        if (payment) {
          if (object.currency !== 'eur' || object.amount !== payment.amount_cents || !Number.isInteger(object.amount_refunded) || object.amount_refunded < 0 || object.amount_refunded > payment.amount_cents) throw error(400, 'Refund amount mismatch.');
          const full = object.amount_refunded === payment.amount_cents;
          if (full) {
            await c.execute("UPDATE stripe_checkouts SET state='refunded' WHERE booking_id=?", [payment.booking_id]);
            await c.execute("UPDATE bookings SET payment_status='refunded',booking_status='cancelled' WHERE id=?", [payment.booking_id]);
          }
          await c.execute('UPDATE payment_transactions SET payment_status=?,payout_status=? WHERE booking_id=?', [full ? 'refunded' : 'partially_refunded', full ? 'refunded' : 'held', payment.booking_id]);
        }
      } else {
        const session = await api(`checkout/sessions/${object.id}`),
          bookingId = session.metadata?.booking_id;
        const [rows] = await c.execute('SELECT x.*,b.booking_status,b.price_cents FROM stripe_checkouts x JOIN bookings b ON b.id=x.booking_id WHERE x.booking_id=? FOR UPDATE', [bookingId || '']);
        const row = rows[0];
        if (row) {
          if (row.session_id && row.session_id !== session.id) throw error(400, 'Payment session mismatch.');
          if (event.type === 'checkout.session.expired' && session.status === 'expired' && row.state === 'created') {
            await c.execute("UPDATE stripe_checkouts SET state='expired',session_id=? WHERE booking_id=?", [session.id, row.booking_id]);
            await c.execute("UPDATE bookings SET booking_status='cancelled',payment_status='pending' WHERE id=? AND booking_status='pending_payment'", [row.booking_id]);
          }
          if (event.type === 'checkout.session.completed' && session.payment_status === 'paid' && row.state === 'created') {
            const intent = await api(`payment_intents/${session.payment_intent}`);
            if (session.amount_total !== row.amount_cents || session.currency !== 'eur' || intent.status !== 'succeeded' || intent.amount_received !== row.amount_cents || intent.currency !== 'eur' || intent.transfer_data?.destination !== row.account_id || intent.application_fee_amount !== 50 || row.booking_status !== 'pending_payment') throw error(409, 'Payment details require administrator review.');
            await c.execute("UPDATE stripe_checkouts SET state='paid',session_id=?,payment_intent=? WHERE booking_id=?", [session.id, intent.id, row.booking_id]);
            await c.execute("UPDATE bookings SET booking_status='confirmed',payment_status='paid' WHERE id=?", [row.booking_id]);
            await c.execute("INSERT INTO payment_transactions(id,booking_id,business_id,provider,provider_payment_id,gross_cents,platform_fee_cents,business_net_cents,payment_status,payout_status) VALUES(?,?,?,'stripe',?,?,50,?,'succeeded','pending')", [uuid(), row.booking_id, row.business_id, intent.id, row.amount_cents, row.amount_cents - 50]);
          }
        }
      }
      await c.execute('INSERT INTO stripe_events(id,type) VALUES(?,?)', [event.id, event.type]);
      await c.commit();
      return send(res, 200, {
        received: true
      });
    } catch (e) {
      await c.rollback();
      if (e.code === 'ER_DUP_ENTRY') return send(res, 200, {
        received: true
      });
      throw e;
    } finally {
      c.release();
    }
  }
  async function route(req, res, url) {
    const path = url.pathname;
    if (!path.startsWith('/api/v1/payments/')) return null;
    if (path === '/api/v1/payments/webhook' && req.method === 'POST') return webhook(req, res);
    const user = await requireUser(req, res, ['business_owner', 'admin']);
    if (!user) return;
    if (req.method !== 'GET') assertSameOrigin(req);
    const match = path.match(/^\/api\/v1\/payments\/([0-9a-f-]{36})\/(status|onboard|rules|refund)$/i);
    if (!match) throw error(404, 'Not found.');
    const [, business, action] = match;
    const rows = await query('SELECT b.* FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE b.id=? AND m.user_id=? AND m.active=1 AND m.access_role=\'owner\'', [business, user.id]);
    if (!rows.length) throw error(403, 'Only this business’s owner can manage payments.');
    const shop = rows[0];
    if (action === 'status' && req.method === 'GET') {
      let account = null,
        payouts = [];
      if (configured() && shop.stripe_connected_account) {
        account = await api(`accounts/${shop.stripe_connected_account}`);
        const result = await api('payouts?limit=20', {
          account: shop.stripe_connected_account
        });
        payouts = result.data || [];
      }
      const payments = await query('SELECT p.id,p.booking_id,p.gross_cents,p.platform_fee_cents,p.business_net_cents,p.payment_status,p.payout_status,p.created_at,b.public_code FROM payment_transactions p JOIN bookings b ON b.id=p.booking_id WHERE p.business_id=? ORDER BY p.created_at DESC LIMIT 100', [business]);
      return send(res, 200, {
        enabled: configured(),
        connected: !!shop.stripe_connected_account,
        charges_enabled: !!account?.charges_enabled,
        payouts_enabled: !!account?.payouts_enabled,
        mode: shop.payment_mode,
        deposit_amount_cents: shop.deposit_amount_cents,
        payments,
        payouts
      });
    }
    if (!configured()) throw error(503, 'Online payments are not enabled.');
    if (action === 'onboard' && req.method === 'POST') {
      let account = shop.stripe_connected_account;
      if (!account) {
        const created = await api('accounts', {
          method: 'POST',
          key: `connect-${business}`,
          params: {
            type: 'express',
            email: user.email,
            'capabilities[card_payments][requested]': 'true',
            'capabilities[transfers][requested]': 'true',
            'metadata[business_id]': business
          }
        });
        account = created.id;
        await query('UPDATE businesses SET stripe_connected_account=? WHERE id=?', [account, business]);
      }
      const link = await api('account_links', {
        method: 'POST',
        params: {
          account,
          type: 'account_onboarding',
          refresh_url: `${publicUrl.origin}/business-account?tab=Payments`,
          return_url: `${publicUrl.origin}/business-account?tab=Payments`
        }
      });
      if (!/^https:\/\/connect\.stripe\.com\//.test(link.url || '')) throw error(502, 'Invalid payment provider response.');
      return send(res, 200, {
        url: link.url
      });
    }
    if (action === 'rules' && req.method === 'PUT') {
      const input = await bodyJson(req);
      if (!['onsite', 'deposit', 'full'].includes(input.mode)) throw error(400, 'Choose a payment mode.');
      if (input.mode !== 'onsite') {
        if (!shop.stripe_connected_account) throw error(409, 'Connect Stripe first.');
        const a = await api(`accounts/${shop.stripe_connected_account}`);
        if (!a.charges_enabled || !a.payouts_enabled) throw error(409, 'Finish Stripe onboarding first.');
      }
      const deposit = input.mode === 'deposit' ? Number(input.deposit_amount_cents) : null;
      if (input.mode === 'deposit' && (!Number.isInteger(deposit) || deposit < 100 || deposit > 10000000)) throw error(400, 'Choose a deposit of at least €1.');
      await query('UPDATE businesses SET payment_mode=?,deposit_amount_cents=? WHERE id=?', [input.mode, deposit, business]);
      return send(res, 200, {
        saved: true
      });
    }
    if (action === 'refund' && req.method === 'POST') {
      const input = await bodyJson(req);
      const rows = await query("SELECT x.* FROM stripe_checkouts x WHERE x.booking_id=? AND x.business_id=? AND x.state='paid'", [input.booking_id, business]);
      if (!rows.length) throw error(409, 'No refundable payment was found.');
      const payment = rows[0];
      const refund = await api('refunds', {
        method: 'POST',
        key: `refund-${payment.booking_id}`,
        params: {
          payment_intent: payment.payment_intent,
          reverse_transfer: 'true',
          refund_application_fee: 'true'
        }
      });
      return send(res, 200, {
        refund_status: refund.status,
        message: 'Refund requested. The payment record updates after provider confirmation.'
      });
    }
    throw error(405, 'Method not allowed.');
  }
  return {
    configured,
    checkout,
    route,
    api
  };
}
module.exports = {
  createStripePayments,
  verifySignature
};
