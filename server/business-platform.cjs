'use strict';

const crypto = require('node:crypto');
const { validateWeek, localInstant } = require('./week-schedule.cjs');
const { profileServiceError } = require('./audience-rules.cjs');
const enabled = value => value === true || value === 1;
const activeValue = value => value === undefined ? true : enabled(value);
const fail = (status, message) => {
  throw Object.assign(new Error(message), {
    status
  });
};
const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const int = (value, min, max) => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') fail(400, 'Enter a valid number.');
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) fail(400, 'Enter a valid number.');
  return n;
};
const date = value => {
  const d = new Date(value);
  if (!value || !Number.isFinite(d.getTime())) fail(400, 'Enter a valid date and time.');
  return d;
};
const hash = value => crypto.createHash('sha256').update(value).digest();
const parse = value => typeof value === 'string' ? JSON.parse(value) : value || {};
module.exports = function ({
  query,
  pool,
  send,
  requireUser,
  assertSameOrigin,
  bodyJson,
  uuid,
  validUuid,
  getOpenSlots,
  rateLimitSubject,
  publicUrl,
  sendInvitation,
  sendBusinessEmail
}) {
  const tx = async run => {
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await run(c);
      await c.commit();
      return result;
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  };
  const audit = (c, business, user, action, details = {}) => c.execute('INSERT INTO business_audit(id,business_id,actor_id,action,details) VALUES(?,?,?,?,?)', [uuid(), business, user, action, JSON.stringify(details)]);
  const ownerAccess = async (user, business, write = false) => {
    const rows = await query('SELECT b.*,m.access_role FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE b.id=? AND m.user_id=? AND m.active=1', [business, user.id]);
    if (!rows.length) fail(403, 'This account does not have access to that area.');
    if (write && !['owner', 'manager'].includes(rows[0].access_role)) fail(403, 'Only owners and managers can change business settings.');
    return rows[0];
  };
  const active = shop => {
    if (shop.status !== 'active') fail(409, 'This business must be approved before accepting visits or bookings.');
  };
  async function settings(business) {
    const rows = await query('SELECT settings FROM business_settings WHERE business_id=?', [business]);
    return rows.length ? parse(rows[0].settings) : {};
  }
  async function notify(c, user, title, message) {
    await c.execute('INSERT INTO business_notifications(id,user_id,title,message) VALUES(?,?,?,?)', [uuid(), user, title, message]);
  }
  async function ready(business) {
    const [locations, services, team, hours, assignments, bookable] = await Promise.all([
      query('SELECT id FROM locations WHERE business_id=? AND active=1 AND latitude IS NOT NULL AND longitude IS NOT NULL', [business]),
      query('SELECT id FROM services WHERE business_id=? AND active=1', [business]),
      query('SELECT id FROM professionals WHERE business_id=? AND active=1', [business]),
      query('SELECT a.id FROM availability_rules a JOIN professionals p ON p.id=a.professional_id JOIN locations l ON l.id=a.location_id WHERE p.business_id=? AND p.active=1 AND a.active=1 AND l.active=1 AND l.business_id=p.business_id LIMIT 1', [business]),
      query('SELECT ps.professional_id FROM professional_services ps JOIN professionals p ON p.id=ps.professional_id JOIN services s ON s.id=ps.service_id WHERE p.business_id=? AND p.active=1 AND s.active=1 AND s.business_id=p.business_id LIMIT 1', [business]),
      query('SELECT a.id FROM availability_rules a JOIN professionals p ON p.id=a.professional_id JOIN professional_services ps ON ps.professional_id=p.id JOIN services s ON s.id=ps.service_id JOIN locations l ON l.id=a.location_id WHERE p.business_id=? AND p.active=1 AND a.active=1 AND s.active=1 AND l.active=1 AND l.business_id=p.business_id AND s.business_id=p.business_id LIMIT 1', [business])
    ]);
    return {location: !!locations.length, services: !!services.length, team: !!team.length, schedule: !!hours.length, assignments: !!assignments.length, bookable: !!bookable.length};
  }
  async function award(c, visit, user) {
    const [rows] = await c.execute('SELECT v.*,p.business_id,p.active,b.status FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id JOIN businesses b ON b.id=p.business_id WHERE v.id=? FOR UPDATE', [visit]);
    if (!rows.length || rows[0].state !== 'requested') fail(409, 'This visit was already processed or does not exist.');
    const v = rows[0];
    if (!v.active || v.status !== 'active') fail(409, 'Loyalty is not active for this business.');
    if (v.booking_id) {
      const [bookings] = await c.execute("SELECT id FROM bookings WHERE id=? AND business_id=? AND customer_user_id=? AND booking_status='completed' AND ends_at<=UTC_TIMESTAMP() FOR UPDATE", [v.booking_id, v.business_id, v.customer_user_id]);
      if (!bookings.length) fail(409, 'Complete the eligible appointment before validating its stamp.');
    } else {
      const [duplicate] = await c.execute("SELECT id FROM loyalty_visits WHERE program_id=? AND customer_user_id=? AND state='validated' AND validated_at>=UTC_TIMESTAMP()-INTERVAL 12 HOUR AND id<>? LIMIT 1 FOR UPDATE", [v.program_id, v.customer_user_id, v.id]);
      if (duplicate.length) fail(409, 'A walk-in stamp has already been validated for this customer within 12 hours.');
    }
    await c.execute('INSERT IGNORE INTO loyalty_accounts(program_id,customer_user_id,balance) VALUES(?,?,0)', [v.program_id, v.customer_user_id]);
    await c.execute('SELECT balance FROM loyalty_accounts WHERE program_id=? AND customer_user_id=? FOR UPDATE', [v.program_id, v.customer_user_id]);
    await c.execute("INSERT INTO loyalty_ledger(id,program_id,customer_user_id,visit_id,delta,kind,actor_id,reason) VALUES(?,?,?,?,1,'stamp',?,'Validated visit')", [uuid(), v.program_id, v.customer_user_id, v.id, user]);
    await c.execute('UPDATE loyalty_accounts SET balance=balance+1 WHERE program_id=? AND customer_user_id=?', [v.program_id, v.customer_user_id]);
    await c.execute("UPDATE loyalty_visits SET state='validated',validated_by=?,validated_at=UTC_TIMESTAMP() WHERE id=?", [user, v.id]);
    await audit(c, v.business_id, user, 'loyalty.visit.validated', {
      visit: v.id
    });
  }
  async function handle(req, res, url) {
    const path = url.pathname;
    if (!/^\/api\/v1\/(manage|admin|loyalty|me\/loyalty|me\/notifications)/.test(path)) return null;
    if (!pool) fail(503, 'The database is not configured.');
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) fail(405, 'Method not allowed.');
    const user = await requireUser(req, res, ['customer', 'business_owner', 'staff', 'admin']);
    if (!user) return;
    const write = req.method !== 'GET';
    if (write) {
      assertSameOrigin(req);
      if (!rateLimitSubject('business-platform-write', user.id, 180, 3600000)) fail(429, 'Too many attempts. Try again later.');
    }
    if (path === '/api/v1/me/notifications') {
      if (req.method !== 'GET') fail(405, 'Method not allowed.');
      return send(res, 200, {
        notifications: await query('SELECT id,title,message,created_at FROM business_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50', [user.id])
      });
    }
    if (path.startsWith('/api/v1/admin/')) {
      if (user.role !== 'admin') fail(403, 'Administrator access is required.');
      if (path === '/api/v1/admin/businesses' && req.method === 'GET') {
        const businesses = await query("SELECT b.*,u.email owner_email,u.display_name owner_name,JSON_UNQUOTE(JSON_EXTRACT(s.settings,'$.review_request.submitted_at')) review_submitted_at FROM businesses b JOIN users u ON u.id=b.owner_user_id LEFT JOIN business_settings s ON s.business_id=b.id ORDER BY b.created_at DESC LIMIT 300");
        return send(res, 200, {
          businesses
        });
      }
      const details = path.match(/^\/api\/v1\/admin\/businesses\/([0-9a-f-]{36})\/details$/i);
      if (details && req.method === 'GET') {
        const shops = await query('SELECT * FROM businesses WHERE id=?', [details[1]]);
        if (!shops.length) fail(404, 'Business not found.');
        const [locations, services, team, checklist, schedules, assignments] = await Promise.all([query('SELECT * FROM locations WHERE business_id=?', [details[1]]), query('SELECT * FROM services WHERE business_id=?', [details[1]]), query('SELECT * FROM professionals WHERE business_id=?', [details[1]]), ready(details[1]), query('SELECT a.* FROM availability_rules a JOIN professionals p ON p.id=a.professional_id WHERE p.business_id=? AND a.active=1 ORDER BY weekday,start_time', [details[1]]), query('SELECT ps.* FROM professional_services ps JOIN professionals p ON p.id=ps.professional_id WHERE p.business_id=?', [details[1]])]);
        return send(res, 200, {
          business: shops[0],
          locations,
          services,
          team,
          checklist, schedules, assignments
        });
      }
      const match = path.match(/^\/api\/v1\/admin\/businesses\/([0-9a-f-]{36})\/review$/i);
      if (match && req.method === 'POST') {
        const input = await bodyJson(req);
        if (!['approve', 'reject', 'suspend'].includes(input.decision)) fail(400, 'Choose an approval decision.');
        const reason = text(input.reason, 1000);
        if (input.decision !== 'approve' && reason.length < 5) fail(400, 'Provide a reason for this decision.');
        const result = await tx(async c => {
          const [shops] = await c.execute('SELECT * FROM businesses WHERE id=? FOR UPDATE', [match[1]]);
          if (!shops.length) fail(404, 'Business not found.');
          if (input.decision === 'approve') {
            const checklist = await ready(match[1]);
            if (!Object.values(checklist).every(Boolean)) fail(409, 'The owner must add a location, services, professionals, assigned services and working hours before approval.');
          }
          const status = input.decision === 'approve' ? 'active' : input.decision === 'reject' ? 'pending' : 'suspended';
          await c.execute('UPDATE businesses SET status=? WHERE id=?', [status, match[1]]);
          const current = await settings(match[1]);
          current.review = {
            decision: input.decision,
            reason,
            at: new Date().toISOString()
          };
          await c.execute('INSERT INTO business_settings(business_id,settings) VALUES(?,?) ON DUPLICATE KEY UPDATE settings=VALUES(settings)', [match[1], JSON.stringify(current)]);
          await audit(c, match[1], user.id, 'business.' + input.decision, {
            reason
          });
          await notify(c, shops[0].owner_user_id, 'Business application updated', `Your business is ${input.decision === 'approve' ? 'approved' : input.decision === 'reject' ? 'not approved' : 'suspended'}.${reason ? ' ' + reason : ''}`);
          return {
            status,
            owner: shops[0].owner_user_id,
            name: shops[0].name
          };
        });
        if (input.decision === 'approve' && sendBusinessEmail) {
          try {
            const owners = await query('SELECT email FROM users WHERE id=?', [result.owner]);
            if (owners.length) await sendBusinessEmail(owners[0].email, `${result.name} is approved on Style by Rinero`, `Good news: ${result.name} is approved and now appears in search. Customers can book with you.\n\nOpen your workspace: ${publicUrl.origin}/business-account`);
          } catch (e) {
            console.error('Approval email failed', e?.message);
          }
        }
        return send(res, 200, {
          status: result.status
        });
      }
      fail(404, 'Not found.');
    }
    if (path === '/api/v1/me/loyalty' && req.method === 'GET') {
      if (user.role !== 'customer') fail(403, 'Use a customer account for loyalty cards.');
      const cards = await query(`SELECT p.id,p.business_id,b.name,p.stamps_required,p.reward_description,COALESCE(a.balance,0) balance FROM loyalty_programs p JOIN businesses b ON b.id=p.business_id LEFT JOIN loyalty_accounts a ON a.program_id=p.id AND a.customer_user_id=? WHERE p.active=1 AND (a.customer_user_id IS NOT NULL OR EXISTS(SELECT 1 FROM loyalty_visits v WHERE v.program_id=p.id AND v.customer_user_id=?))`, [user.id, user.id]);
      const visits = await query('SELECT v.id,v.state,v.source,v.created_at,v.validated_at,b.name business_name FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id JOIN businesses b ON b.id=p.business_id WHERE v.customer_user_id=? ORDER BY v.created_at DESC LIMIT 50', [user.id]);
      return send(res, 200, {
        cards,
        visits
      });
    }
    const loyalty = path.match(/^\/api\/v1\/loyalty\/([0-9a-f-]{36})\/(scan|redeem-token)$/i);
    if (loyalty && req.method === 'POST') {
      if (user.role !== 'customer') fail(403, 'Use a customer account for loyalty cards.');
      const input = await bodyJson(req);
      const programs = await query("SELECT p.*,b.name FROM loyalty_programs p JOIN businesses b ON b.id=p.business_id WHERE p.business_id=? AND p.active=1 AND b.status='active' ORDER BY p.id LIMIT 1", [loyalty[1]]);
      if (!programs.length) fail(409, 'This business has no active loyalty programme.');
      const p = programs[0];
      if (loyalty[2] === 'scan') {
        const source = input.source === 'nfc' ? 'nfc' : 'qr';
        const visitId = await tx(async c => {
          // Serialize all scan requests for this customer, including concurrent NFC taps.
          await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [user.id]);
          await c.execute('INSERT INTO loyalty_scans(id,business_id,customer_user_id,source) VALUES(?,?,?,?)', [uuid(), p.business_id, user.id, source]);
          const [pending] = await c.execute("SELECT id FROM loyalty_visits WHERE program_id=? AND customer_user_id=? AND state='requested' AND booking_id IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE", [p.id, user.id]);
          if (pending.length) return pending[0].id;
          const id = uuid();
          await c.execute('INSERT INTO loyalty_visits(id,program_id,customer_user_id,source) VALUES(?,?,?,?)', [id, p.id, user.id, source]);
          return id;
        });
        return send(res, 202, {
          visit_id: visitId,
          message: 'Scan recorded. Ask staff to validate your visit. No stamp has been awarded yet.'
        });
      }
      const token = crypto.randomBytes(32).toString('base64url');
      await tx(async c => {
        const [accounts] = await c.execute('SELECT balance FROM loyalty_accounts WHERE program_id=? AND customer_user_id=? FOR UPDATE', [p.id, user.id]);
        if (!accounts.length || accounts[0].balance < p.stamps_required) fail(409, 'Collect enough validated stamps before redeeming a reward.');
        await c.execute('INSERT INTO loyalty_redemptions(id,program_id,customer_user_id,token_hash,stamps_required,expires_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP()+INTERVAL 5 MINUTE)', [uuid(), p.id, user.id, hash(token), p.stamps_required]);
      });
      const url = `${publicUrl.origin}/business-account?redeem=${token}`;
      const qr_data_url = await require('qrcode').toDataURL(url, {
        margin: 4,
        width: 320
      });
      return send(res, 201, {
        token,
        url,
        qr_data_url,
        expires_in: 300
      });
    }
    const manage = path.match(/^\/api\/v1\/manage\/businesses\/([0-9a-f-]{36})(?:\/([a-z-]+))?(?:\/([0-9a-f-]{36}))?$/i);
    if (!manage) fail(404, 'Not found.');
    const [, business, section = 'overview', item] = manage;
    const shop = await ownerAccess(user, business, write && !['visit-validation', 'redemption', 'booking-action'].includes(section));
    if (shop.access_role === 'staff' && !['overview', 'bookings', 'loyalty', 'qr', 'visit-validation', 'redemption'].includes(section)) fail(403, 'Staff can view the business calendar. A manager or owner must perform this action.');
    const input = write ? await bodyJson(req) : {};
    if (section === 'qr' && req.method === 'GET') {
      const QR = require('qrcode');
      const svg = await QR.toString(`${publicUrl.origin}/loyalty/${business}?source=qr`, {
        type: 'svg',
        margin: 4,
        width: 400
      });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(svg);
      return;
    }
    if (section === 'submit-review' && req.method === 'POST') {
      if (shop.access_role !== 'owner') fail(403, 'Only the owner can submit the business for review.');
      if (shop.status !== 'pending') fail(409, 'This business is not waiting for review.');
      const checklist = await ready(business);
      if (!Object.values(checklist).every(Boolean)) fail(409, 'Finish every setup step before submitting for review.');
      const current = await settings(business);
      current.review_request = {
        submitted_at: new Date().toISOString()
      };
      await tx(async c => {
        await c.execute('INSERT INTO business_settings(business_id,settings) VALUES(?,?) ON DUPLICATE KEY UPDATE settings=VALUES(settings)', [business, JSON.stringify(current)]);
        await audit(c, business, user.id, 'business.review_requested', {});
      });
      return send(res, 200, current.review_request);
    }
    if (section === 'overview' && req.method === 'GET') {
      const [locations, services, team, schedules, exceptions, resources, preferences, checklist, notifications] = await Promise.all([query('SELECT * FROM locations WHERE business_id=? ORDER BY name', [business]), query('SELECT * FROM services WHERE business_id=? ORDER BY name', [business]), query('SELECT p.*,u.email FROM professionals p LEFT JOIN users u ON u.id=p.user_id WHERE p.business_id=? ORDER BY p.name', [business]), query('SELECT a.* FROM availability_rules a JOIN professionals p ON p.id=a.professional_id WHERE p.business_id=? ORDER BY weekday,start_time', [business]), query('SELECT a.* FROM schedule_exceptions a JOIN professionals p ON p.id=a.professional_id WHERE p.business_id=? ORDER BY starts_at DESC LIMIT 100', [business]), query('SELECT * FROM business_resources WHERE business_id=? ORDER BY name', [business]), settings(business), ready(business), query('SELECT id,title,message,created_at FROM business_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 10', [user.id])]);
      const assignments = await query('SELECT ps.* FROM professional_services ps JOIN professionals p ON p.id=ps.professional_id WHERE p.business_id=?', [business]);
      const invites = shop.access_role === 'owner' ? await query('SELECT id,email,access_role,expires_at FROM business_invites WHERE business_id=? AND accepted_at IS NULL ORDER BY expires_at DESC LIMIT 100', [business]) : [];
      const memberships = shop.access_role === 'owner' ? await query('SELECT m.id,m.access_role,m.active,u.email,u.display_name FROM business_memberships m JOIN users u ON u.id=m.user_id WHERE m.business_id=?', [business]) : [];
      return send(res, 200, {
        business: shop,
        locations,
        services,
        team,
        schedules,
        exceptions,
        resources,
        preferences,
        checklist,
        assignments,
        memberships, invites,
        notifications
      });
    }
    if (section === 'profile' && req.method === 'PUT') {
      const name = text(input.name, 180),
        category = text(input.category, 50);
      if (name.length < 2 || category.length < 2) fail(400, 'Enter your business name and category.');
      const photo = value => {
        if (!value) return null;
        try {
          const u = new URL(value);
          if (u.protocol === 'https:' || u.origin===publicUrl.origin && /^\/api\/v1\/media\/[0-9a-f-]{36}\.webp$/i.test(u.pathname)) return u.toString().slice(0, 500);
        } catch {}
        fail(400, 'Photo links must use HTTPS.');
      };

      await tx(async c => {
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE',[business]);
      for(const field of ['logo_url','cover_photo_url'])if(typeof input[field]==='string'&&input[field].includes('/api/v1/media/')){const mediaId=input[field].match(/\/media\/([0-9a-f-]{36})\.webp$/i)?.[1];const [media]=mediaId?await c.execute('SELECT id FROM business_media WHERE id=? AND business_id=? AND purpose=?',[mediaId,business,field==='logo_url'?'logo':'cover']):[[]];if(!media.length)fail(400,'Choose an image uploaded for this business.');}
        await c.execute('UPDATE businesses SET name=?,category=?,description=?,logo_url=?,cover_photo_url=?,cancellation_hours=? WHERE id=?', [name, category, text(input.description, 4000), photo(input.logo_url), photo(input.cover_photo_url), int(input.cancellation_hours, 0, 168), business]);
        await audit(c, business, user.id, 'profile.updated');
      });
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'locations' && ['POST', 'PUT'].includes(req.method)) {
      const name = text(input.name, 160),
        address = text(input.address, 255),
        city = text(input.city, 100);
      if (!name || !address || !city) fail(400, 'Enter a location name, address and city.');
      let timezone = text(input.timezone || 'Europe/Dublin', 64);
      try {
        new Intl.DateTimeFormat('en', {
          timeZone: timezone
        });
      } catch {
        fail(400, 'Choose a valid timezone.');
      }
      const coordinate = (n, min, max) => n === '' || n == null ? null : Number.isFinite(Number(n)) && Number(n) >= min && Number(n) <= max ? Number(n) : fail(400, 'Enter valid map coordinates.');
      const latitude = coordinate(input.latitude, -90, 90),
        longitude = coordinate(input.longitude, -180, 180);
      if (latitude === null !== (longitude === null)) fail(400, 'Provide both map coordinates.');
      if(activeValue(input.active)&&(latitude===null||longitude===null))fail(400,'Find your address on the map and select its pin before saving.');
      const countryCode=text(input.country_code||'IE',2).toUpperCase();
      if(!/^[A-Z]{2}$/.test(countryCode))fail(400,'Choose a valid country.');
      const eircode = text(input.eircode, 12).toUpperCase().replace(/\s/g, '');
      if(eircode && !/^(?:[AC-FHKNPRTV-Y][0-9]{2}|D6W)[0-9AC-FHKNPRTV-Y]{4}$/.test(eircode)) fail(400, 'Enter a valid seven-character Eircode.');
      const id = item || uuid();
      await tx(async c => {
        if (item) {
          const [rows] = await c.execute('SELECT id FROM locations WHERE id=? AND business_id=? FOR UPDATE', [item, business]);
          if (!rows.length) fail(404, 'Location not found.');
          await c.execute('UPDATE locations SET name=?,address=?,city=?,timezone=?,latitude=?,longitude=?,phone=?,active=?,eircode=?,country_code=? WHERE id=? AND business_id=?', [name, address, city, timezone, latitude, longitude, text(input.phone, 32), activeValue(input.active), eircode, countryCode, id, business]);
        } else await c.execute('INSERT INTO locations(id,business_id,name,address,city,timezone,latitude,longitude,phone,active,eircode,country_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [id, business, name, address, city, timezone, latitude, longitude, text(input.phone, 32), activeValue(input.active), eircode, countryCode]);
        await audit(c, business, user.id, 'location.saved', {
          id
        });
      });
      return send(res, 200, {
        id
      });
    }
    if (section === 'services' && ['POST', 'PUT'].includes(req.method)) {
      const name = text(input.name, 160);
      if (!name) fail(400, 'Enter a service name.');
      const men=typeof input.allow_men==='boolean'?input.allow_men:input.audience!=='women',women=typeof input.allow_women==='boolean'?input.allow_women:input.audience!=='men',kids=input.children_allowed===true;
      if(!men&&!women&&!kids)fail(400,'Choose Men, Women or Kids for this service.');
      const audience=men&&!women?'men':women&&!men?'women':'all';
      const duration = int(input.duration_minutes, 5, 480),
        price = int(input.price_cents, 0, 10000000),
        id = item || uuid();
      await tx(async c => {
        if (item) {
          const [rows] = await c.execute('SELECT id FROM services WHERE id=? AND business_id=? FOR UPDATE', [item, business]);
          if (!rows.length) fail(404, 'Service not found.');
          await c.execute('UPDATE services SET name=?,description=?,audience=?,allow_men=?,allow_women=?,children_allowed=?,duration_minutes=?,price_cents=?,active=? WHERE id=? AND business_id=?', [name, text(input.description, 4000), audience,men,women,kids,duration, price, activeValue(input.active), id, business]);
        } else await c.execute('INSERT INTO services(id,business_id,name,description,audience,allow_men,allow_women,children_allowed,duration_minutes,price_cents,active) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [id, business, name, text(input.description, 4000), audience,men,women,kids,duration, price,activeValue(input.active)]);
        await audit(c, business, user.id, 'service.saved', {
          id
        });
      });
      return send(res, 200, {
        id
      });
    }
    if (section === 'team' && ['POST', 'PUT'].includes(req.method)) {
      const name = text(input.name, 120),
        ids = input.service_ids;
      if (!name || !Array.isArray(ids) || ids.length > 200 || ids.some(id => !validUuid(id))) fail(400, 'Enter a professional name and valid services.');
      const id = item || uuid();
      const photoUrl=text(input.photo_url,500)||null;

      await tx(async c => {
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE',[business]);
      if(photoUrl){const mediaId=photoUrl.match(/\/media\/([0-9a-f-]{36})\.webp$/i)?.[1];const [media]=mediaId?await c.execute("SELECT id FROM business_media WHERE id=? AND business_id=? AND purpose='staff'",[mediaId,business]):[[]];if(!media.length)fail(400,'Choose a staff image uploaded for this business.');}
        for (const service of ids) {
          const [rows] = await c.execute('SELECT id FROM services WHERE id=? AND business_id=?', [service, business]);
          if (!rows.length) fail(400, 'Choose services belonging to this business.');
        }
        if (item) {
          const [rows] = await c.execute('SELECT id FROM professionals WHERE id=? AND business_id=? FOR UPDATE', [item, business]);
          if (!rows.length) fail(404, 'Professional not found.');
          await c.execute('UPDATE professionals SET name=?,bio=?,photo_url=?,active=? WHERE id=? AND business_id=?', [name, text(input.bio, 2000), photoUrl, activeValue(input.active), id, business]);
        } else await c.execute('INSERT INTO professionals(id,business_id,name,bio,photo_url,active) VALUES(?,?,?,?,?,?)', [id, business, name, text(input.bio, 2000),photoUrl,activeValue(input.active)]);
        await c.execute('DELETE FROM professional_services WHERE professional_id=?', [id]);
        for (const service of new Set(ids)) await c.execute('INSERT INTO professional_services(professional_id,service_id) VALUES(?,?)', [id, service]);
        await audit(c, business, user.id, 'professional.saved', {
          id
        });
      });
      return send(res, 200, {
        id
      });
    }
    if(section==='weekly-hours' && req.method==='PUT'){
      let week;try{week=validateWeek(input.days)}catch(e){fail(400,e.message)}
      const targets=[...new Set([input.professional_id,...(input.copy_to_professional_id?[input.copy_to_professional_id]:[])])].sort();
      if(targets.some(id=>!validUuid(id))||!validUuid(input.location_id))fail(400,'Choose a staff member and location.');
      const additions=input.exceptions||[],removals=input.remove_exception_ids||[];
      if(!Array.isArray(additions)||additions.length>20||!Array.isArray(removals)||removals.length>100||removals.some(id=>!validUuid(id)))fail(400,'Too many schedule changes.');
      await tx(async c=>{
        const [locations]=await c.execute('SELECT id,timezone FROM locations WHERE id=? AND business_id=? AND active=1',[input.location_id,business]);
        if(!locations.length)fail(400,'Choose an active location for this business.');
        const [pros]=await c.execute(`SELECT id FROM professionals WHERE business_id=? AND id IN (${targets.map(()=>'?').join(',')}) AND active=1 ORDER BY id FOR UPDATE`,[business,...targets]);
        if(pros.length!==targets.length)fail(400,'Choose active staff from this business.');
        const exceptions=additions.map(x=>{try{if(!['time_off','break','extra_hours'].includes(x.exception_type))throw new Error('Choose time off, a one-off break or extra hours.');const start=localInstant(x.starts_local,locations[0].timezone),end=localInstant(x.ends_local,locations[0].timezone);if(start>=end)throw new Error('The finish must be after the start.');return {...x,start,end}}catch(e){fail(400,e.message)}});
        for(const target of targets){
          await c.execute('UPDATE availability_rules SET active=0 WHERE professional_id=? AND location_id=?',[target,input.location_id]);
          for(const d of week)await c.execute('INSERT INTO availability_rules(id,professional_id,location_id,weekday,start_time,end_time,break_start,break_end,active) VALUES(?,?,?,?,?,?,?,?,?)',[uuid(),target,input.location_id,d.weekday,d.start_time,d.end_time,d.break_start,d.break_end,d.active]);
        }
        // Date-specific changes belong to the selected staff member only, not the copy target.
        for(const id of removals){const [rows]=await c.execute('SELECT id FROM schedule_exceptions WHERE id=? AND professional_id=? AND location_id=? FOR UPDATE',[id,input.professional_id,input.location_id]);if(!rows.length)fail(409,'A date-specific change no longer exists. Reload working hours.');await c.execute('DELETE FROM schedule_exceptions WHERE id=?',[id]);}
        for(const x of exceptions)await c.execute('INSERT INTO schedule_exceptions(id,professional_id,location_id,starts_at,ends_at,exception_type,note) VALUES(?,?,?,?,?,?,?)',[uuid(),input.professional_id,input.location_id,x.start,x.end,x.exception_type,text(x.note,200)]);
        await audit(c,business,user.id,'weekly-hours.saved',{professional_ids:targets,location_id:input.location_id});
      });
      return send(res,200,{saved:true});
    }
    if (section === 'hours' && req.method === 'POST') {
      const start = text(input.start_time, 5),
        end = text(input.end_time, 5),
        valid = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
      if (!valid(start) || !valid(end) || start >= end) fail(400, 'Choose valid opening and closing times.');
      const bs = input.break_start || null,
        be = input.break_end || null;
      if ((bs || be) && (!valid(bs) || !valid(be) || bs < start || be > end || bs >= be)) fail(400, 'Choose a break within working hours.');
      await tx(async c => {
        const [rows] = await c.execute('SELECT p.id FROM professionals p JOIN locations l ON l.business_id=p.business_id WHERE p.id=? AND l.id=? AND p.business_id=? FOR UPDATE', [input.professional_id, input.location_id, business]);
        if (!rows.length) fail(400, 'Choose a professional and location from this business.');
        const day = int(input.weekday, 0, 6);
        const breakStart = text(input.break_start, 5) || null,
          breakEnd = text(input.break_end, 5) || null;
        if (breakStart === null !== (breakEnd === null) || breakStart && (!valid(breakStart) || !valid(breakEnd) || breakStart < start || breakEnd > end || breakStart >= breakEnd)) fail(400, 'Enter a break within the working hours.');
        await c.execute('UPDATE availability_rules SET active=0 WHERE professional_id=? AND location_id=? AND weekday=?', [input.professional_id, input.location_id, day]);
        await c.execute('INSERT INTO availability_rules(id,professional_id,location_id,weekday,start_time,end_time,break_start,break_end,active) VALUES(?,?,?,?,?,?,?,?,?)', [uuid(), input.professional_id, input.location_id, day, start, end, breakStart, breakEnd, activeValue(input.active)]);
        await audit(c, business, user.id, 'hours.saved');
      });
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'exceptions' && req.method === 'POST') {
      const start = date(input.starts_at),
        end = date(input.ends_at);
      if (start >= end || !['time_off', 'break', 'extra_hours'].includes(input.exception_type)) fail(400, 'Choose a valid schedule exception.');
      await tx(async c => {
        const [rows] = await c.execute('SELECT p.id FROM professionals p JOIN locations l ON l.business_id=p.business_id WHERE p.id=? AND l.id=? AND p.business_id=?', [input.professional_id, input.location_id, business]);
        if (!rows.length) fail(400, 'Choose a professional and location from this business.');
        await c.execute('INSERT INTO schedule_exceptions(id,professional_id,location_id,starts_at,ends_at,exception_type,note) VALUES(?,?,?,?,?,?,?)', [uuid(), input.professional_id, input.location_id, start, end, input.exception_type, text(input.note, 200)]);
        await audit(c, business, user.id, 'schedule.exception.created');
      });
      return send(res, 201, {
        saved: true
      });
    }
    if (section === 'resources' && req.method === 'POST') {
      const name = text(input.name, 120);
      const rows = await query('SELECT id FROM locations WHERE id=? AND business_id=?', [input.location_id, business]);
      if (!name || !rows.length) fail(400, 'Enter a workstation name and choose its location.');
      const id = uuid();
      await query('INSERT INTO business_resources(id,business_id,location_id,name) VALUES(?,?,?,?)', [id, business, input.location_id, name]);
      return send(res, 201, {
        id
      });
    }
    if (section === 'audit' && req.method === 'GET') return send(res, 200, {
      events: await query('SELECT a.id,a.action,a.details,a.created_at,u.display_name FROM business_audit a JOIN users u ON u.id=a.actor_id WHERE business_id=? ORDER BY created_at DESC LIMIT 100', [business])
    });
    if (section === 'customers' && req.method === 'GET') return send(res, 200, {
      customers: await query("SELECT u.id,u.display_name,u.email,u.phone,COUNT(b.id) appointments,SUM(b.booking_status='completed') validated_visits,MAX(b.starts_at) last_visit,n.note FROM bookings b JOIN users u ON u.id=b.customer_user_id LEFT JOIN business_customer_notes n ON n.business_id=b.business_id AND n.customer_user_id=u.id WHERE b.business_id=? GROUP BY u.id,u.display_name,u.email,u.phone,n.note ORDER BY last_visit DESC LIMIT 300", [business])
    });
    if (section === 'customer-note' && item && req.method === 'PUT') {
      const rows = await query('SELECT id FROM bookings WHERE customer_user_id=? AND business_id=? LIMIT 1', [item, business]);
      if (!rows.length) fail(404, 'Customer not found for this business.');
      await query('INSERT INTO business_customer_notes(business_id,customer_user_id,note) VALUES(?,?,?) ON DUPLICATE KEY UPDATE note=VALUES(note)', [business, item, text(input.note, 2000)]);
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'listings') {
      if (req.method === 'GET') return send(res, 200, {
        listings: await query('SELECT * FROM business_listings WHERE business_id=? ORDER BY created_at DESC', [business])
      });
      if (['POST', 'PUT'].includes(req.method)) {
        if (!['job', 'chair_rental'].includes(input.listing_type) || !text(input.title, 180) || !text(input.description, 4000) || !text(input.city, 100) || !/^\S+@\S+\.\S+$/.test(input.contact_email || '')) fail(400, 'Enter the listing details and a valid contact email.');
        const published = enabled(input.published);
        if (published) active(shop);
        let contact = null;
        if (input.contact_url) {
          try {
            const u = new URL(input.contact_url);
            if (u.protocol !== 'https:') fail(400, 'Contact links must use HTTPS.');
            contact = u.toString().slice(0, 500);
          } catch {
            fail(400, 'Contact links must use HTTPS.');
          }
        }
        const id = item || uuid(),
          values = [input.listing_type, text(input.title, 180), text(input.description, 4000), text(input.contact_email, 254), text(input.contact_phone, 32), text(input.city, 100), contact, published, input.expires_at ? date(input.expires_at) : null];
        if (item) {
          const r = await query('UPDATE business_listings SET listing_type=?,title=?,description=?,contact_email=?,contact_phone=?,city=?,contact_url=?,published=?,expires_at=? WHERE id=? AND business_id=?', [...values, item, business]);
          if (!r.affectedRows) fail(404, 'Listing not found.');
        } else await query('INSERT INTO business_listings(id,business_id,listing_type,title,description,contact_email,contact_phone,city,contact_url,published,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [id, business, ...values]);
        return send(res, 200, {
          id
        });
      }
    }
    if (section === 'bookings' && req.method === 'GET') {
      const from = date(url.searchParams.get('from') || new Date(Date.now() - 7 * 86400000).toISOString()),
        to = date(url.searchParams.get('to') || new Date(Date.now() + 31 * 86400000).toISOString());
      if (to <= from || to - from > 367 * 86400000) fail(400, 'Choose a date range of up to one year.');
      return send(res, 200, {
        bookings: await query('SELECT b.*,s.name service_name,p.name professional_name,l.timezone,l.name location_name,u.display_name customer_name,u.email customer_email,r.resource_id,op.amount_cents recorded_payment_cents FROM bookings b JOIN services s ON s.id=b.service_id JOIN professionals p ON p.id=b.professional_id JOIN locations l ON l.id=b.location_id JOIN users u ON u.id=b.customer_user_id LEFT JOIN booking_resources r ON r.booking_id=b.id LEFT JOIN onsite_payments op ON op.booking_id=b.id WHERE b.business_id=? AND b.starts_at>=? AND b.starts_at<? ORDER BY b.starts_at LIMIT 1000', [business, from, to])
      });
    }
    if (section === 'booking-slots' && req.method === 'GET') {
      const service = url.searchParams.get('service_id'),
        location = url.searchParams.get('location_id'),
        professional = url.searchParams.get('professional_id');
      const rows = await query('SELECT id FROM services WHERE id=? AND business_id=?', [service, business]);
      const loc = await query('SELECT id FROM locations WHERE id=? AND business_id=?', [location, business]);
      if (!rows.length || !loc.length) fail(400, 'Choose this business’s service and location.');
      const slots = await getOpenSlots({
        serviceId: service,
        locationId: location,
        date: url.searchParams.get('date'),
        professionalId: professional || undefined,
        excludeBookingId: url.searchParams.get('exclude') || undefined
      });
      return send(res, 200, {
        slots: slots.slots,
        timezone: slots.target.timezone
      });
    }
    if (section === 'booking-action' && req.method === 'POST') {
      active(shop);
      if (!['owner', 'manager'].includes(shop.access_role)) fail(403, 'Only owners and managers can change bookings.');
      const result = await tx(async c => {
        const [existing] = input.booking_id ? await c.execute('SELECT * FROM bookings WHERE id=? AND business_id=? FOR UPDATE', [input.booking_id, business]) : [[]];
        const current = existing[0];
        if (input.booking_id && !current) fail(404, 'Appointment not found.');
        if (['completed', 'no_show', 'cancelled', 'record-payment'].includes(input.action)) {
          if (input.action === 'record-payment') {
            if (!current || current.booking_status !== 'completed' || current.payment_status !== 'not_required') fail(409, 'Record onsite payments only for completed onsite appointments.');
            await c.execute('INSERT INTO onsite_payments(booking_id,amount_cents,recorded_by) VALUES(?,?,?)', [current.id, current.price_cents, user.id]);
            await audit(c, business, user.id, 'payment.onsite.recorded', {
              booking: current.id,
              amount_cents: current.price_cents
            });
            return {
              id: current.id
            };
          }
          if (!current || !['not_required','paid'].includes(current.payment_status)) fail(409, 'This booking requires payment-provider handling.');
          if(input.action==='cancelled' && current.payment_status==='paid') fail(409, 'Refund this paid booking from Payments before cancelling it.');
          if (current.booking_status !== 'confirmed' || input.action !== 'cancelled' && new Date(current.ends_at).getTime() > Date.now()) fail(409, 'Only eligible confirmed appointments can be updated.');
          await c.execute("UPDATE bookings SET booking_status=?,completed_at=IF(?='completed',UTC_TIMESTAMP(),NULL) WHERE id=?", [input.action, input.action, current.id]);
          await audit(c, business, user.id, 'booking.' + input.action, {
            booking: current.id
          });
          return {
            id: current.id
          };
        }
        if (!['create', 'reschedule'].includes(input.action)) fail(400, 'Choose a booking action.');
        if (current && (current.booking_status !== 'confirmed' || current.payment_status !== 'not_required' || new Date(current.starts_at).getTime() <= Date.now())) fail(409, 'This booking cannot be rescheduled.');
        const serviceId = current?.service_id || input.service_id,
          locationId = current?.location_id || input.location_id;
        const [services] = await c.execute('SELECT * FROM services WHERE id=? AND business_id=? AND active=1', [serviceId, business]);
        const [locations] = await c.execute('SELECT id FROM locations WHERE id=? AND business_id=? AND active=1', [locationId, business]);
        if (!services.length || !locations.length || !validUuid(input.professional_id)) fail(400, 'Choose an active service, professional and location.');
        // Same professional row lock as customer booking: serializes concurrent bookings.
        const [pros] = await c.execute('SELECT id FROM professionals WHERE id=? AND business_id=? AND active=1 FOR UPDATE', [input.professional_id, business]);
        if (!pros.length) fail(400, 'Professional not found.');
        const available = await getOpenSlots({
          serviceId,
          locationId,
          date: input.local_date,
          professionalId: input.professional_id,
          excludeBookingId: current?.id,
          connection: c
        });
        if (!available.slots.some(s => s.starts_at === input.starts_at && s.professional_id === input.professional_id)) fail(409, 'That time is unavailable. Refresh available times.');
        const start = date(input.starts_at),
          end = new Date(start.getTime() + services[0].duration_minutes * 60000);
        if (start.getTime() <= Date.now()) fail(400, 'Choose a future appointment.');
        let customer = current?.customer_user_id;
        if (!customer) {
          const email = text(input.customer_email, 254).toLowerCase();
          const [users] = await c.execute("SELECT id,age,gender FROM users WHERE email=? AND role='customer' AND email_verified_at IS NOT NULL", [email]);
          if (!users.length) fail(400, 'The customer must first create and verify their customer account.');
          customer = users[0].id;
        }
        const [profiles] = await c.execute(current?.family_profile_id ? 'SELECT age,gender FROM family_profiles WHERE id=? AND user_id=?' : 'SELECT age,gender FROM users WHERE id=?', current?.family_profile_id ? [current.family_profile_id,customer] : [customer]);
        if(!profiles.length) fail(400,'Customer profile not found.');
        const eligibilityError = profileServiceError({...services[0],accepts_children:shop.accepts_children,minimum_child_age:shop.minimum_child_age},profiles[0]);
        if(eligibilityError) fail(400,eligibilityError);
        const [bans] = await c.execute('SELECT id FROM shop_bans WHERE business_id=? AND customer_user_id=? AND active=1',[business,customer]);
        if(bans.length) fail(403,'This shop cannot accept a booking from this account.');
        if (input.resource_id) {
          const [resources] = await c.execute('SELECT id FROM business_resources WHERE id=? AND business_id=? AND location_id=? AND active=1 FOR UPDATE', [input.resource_id, business, locationId]);
          if (!resources.length) fail(400, 'Choose an active workstation at this location.');
          const [conflicts] = await c.execute("SELECT b.id FROM booking_resources r JOIN bookings b ON b.id=r.booking_id WHERE r.resource_id=? AND b.id<>? AND b.booking_status IN ('confirmed','pending_payment') AND b.starts_at<? AND b.ends_at>? FOR UPDATE", [input.resource_id, current?.id || '', end, start]);
          if (conflicts.length) fail(409, 'That workstation is already booked.');
        }
        const id = current?.id || uuid();
        if (current) await c.execute('UPDATE bookings SET professional_id=?,starts_at=?,ends_at=? WHERE id=?', [input.professional_id, start, end, id]);else await c.execute("INSERT INTO bookings(id,public_code,customer_user_id,business_id,location_id,professional_id,service_id,starts_at,ends_at,price_cents,booking_status,payment_status) VALUES(?,?,?,?,?,?,?,?,?,?,'confirmed','not_required')", [id, crypto.randomBytes(6).toString('hex').toUpperCase(), customer, business, locationId, input.professional_id, serviceId, start, end, services[0].price_cents]);
        if (input.resource_id) await c.execute('INSERT INTO booking_resources(booking_id,resource_id) VALUES(?,?) ON DUPLICATE KEY UPDATE resource_id=VALUES(resource_id)', [id, input.resource_id]);else if (current) await c.execute('DELETE FROM booking_resources WHERE booking_id=?', [id]);
        await audit(c, business, user.id, 'booking.' + input.action, {
          booking: id
        });
        return {
          id
        };
      });
      return send(res, 200, result);
    }
    if (section === 'reports' && req.method === 'GET') {
      const from = date(url.searchParams.get('from') || new Date(Date.now() - 30 * 86400000).toISOString()),
        to = date(url.searchParams.get('to') || new Date(Date.now() + 86400000).toISOString());
      if (to <= from || to - from > 367 * 86400000) fail(400, 'Choose a date range of up to one year.');
      const totals = await query("SELECT COUNT(*) appointments,COALESCE(SUM(booking_status='completed'),0) completed,COALESCE(SUM(booking_status='cancelled'),0) cancelled,COALESCE(SUM(booking_status='no_show'),0) no_shows,COALESCE(SUM(IF(booking_status='completed',price_cents,0)),0) completed_booking_value_cents FROM bookings WHERE business_id=? AND starts_at>=? AND starts_at<?", [business, from, to]);
      const paid = await query('SELECT COALESCE(SUM(p.amount_cents),0) recorded_onsite_cents FROM onsite_payments p JOIN bookings b ON b.id=p.booking_id WHERE b.business_id=? AND p.created_at>=? AND p.created_at<?', [business, from, to]);
      const byService = await query("SELECT s.name,COUNT(*) appointments,COALESCE(SUM(IF(b.booking_status='completed',b.price_cents,0)),0) completed_value_cents FROM bookings b JOIN services s ON s.id=b.service_id WHERE b.business_id=? AND b.starts_at>=? AND b.starts_at<? GROUP BY s.id,s.name ORDER BY appointments DESC", [business, from, to]);
      const byProfessional = await query("SELECT p.name,COUNT(*) appointments,COALESCE(SUM(IF(b.booking_status='completed',b.price_cents,0)),0) completed_value_cents FROM bookings b JOIN professionals p ON p.id=b.professional_id WHERE b.business_id=? AND b.starts_at>=? AND b.starts_at<? GROUP BY p.id,p.name ORDER BY appointments DESC", [business, from, to]);
      const visits = await query("SELECT COUNT(*) validated_visits,COUNT(DISTINCT customer_user_id) customers FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id WHERE p.business_id=? AND v.state='validated' AND v.validated_at>=? AND v.validated_at<?", [business, from, to]);
      const repeat = await query("SELECT COUNT(*) repeat_customers FROM (SELECT v.customer_user_id FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id WHERE p.business_id=? AND v.state='validated' AND v.validated_at>=? AND v.validated_at<? GROUP BY v.customer_user_id HAVING COUNT(*)>1) x", [business, from, to]);
      const scans = await query('SELECT COUNT(*) scans FROM loyalty_scans WHERE business_id=? AND created_at>=? AND created_at<?', [business, from, to]);
      const rewards = await query('SELECT COUNT(*) rewards_redeemed FROM loyalty_redemptions r JOIN loyalty_programs p ON p.id=r.program_id WHERE p.business_id=? AND r.redeemed_at>=? AND r.redeemed_at<?', [business, from, to]);
      return send(res, 200, {
        ...totals[0],
        ...paid[0],
        ...visits[0],
        ...repeat[0],
        ...scans[0],
        ...rewards[0],
        byService,
        byProfessional,
        from: from.toISOString(),
        to: to.toISOString(),
        online_payments_enabled: false
      });
    }
    if (section === 'loyalty') {
      if (req.method === 'GET') {
        const programs = await query('SELECT * FROM loyalty_programs WHERE business_id=? ORDER BY id', [business]);
        const requests = await query("SELECT v.*,u.display_name,u.email FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id JOIN users u ON u.id=v.customer_user_id WHERE p.business_id=? AND v.state='requested' ORDER BY v.created_at LIMIT 100", [business]);
        const completed = await query("SELECT b.id,b.public_code,b.ends_at,u.display_name FROM bookings b JOIN users u ON u.id=b.customer_user_id WHERE b.business_id=? AND b.booking_status='completed' AND b.ends_at<=UTC_TIMESTAMP() AND NOT EXISTS(SELECT 1 FROM loyalty_visits v WHERE v.booking_id=b.id) ORDER BY b.ends_at DESC LIMIT 100", [business]);
        const accounts = await query('SELECT a.*,u.display_name,u.email FROM loyalty_accounts a JOIN loyalty_programs p ON p.id=a.program_id JOIN users u ON u.id=a.customer_user_id WHERE p.business_id=? ORDER BY u.display_name LIMIT 300', [business]);
        return send(res, 200, {
          programs,
          requests,
          completed,
          accounts,
          qr_url: `${publicUrl.origin}/loyalty/${business}?source=qr`,
          nfc_url: `${publicUrl.origin}/loyalty/${business}?source=nfc`
        });
      }
      if (req.method === 'PUT') {
        const stamps = int(input.stamps_required ?? 10, 2, 100),
          reward = text(input.reward_description, 240);
        if (!reward) fail(400, 'Describe the loyalty reward.');
        await tx(async c => {
          await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE', [business]);
          const [programs] = await c.execute('SELECT * FROM loyalty_programs WHERE business_id=? FOR UPDATE', [business]);
          if (programs.length) {
            if (programs[0].stamps_required !== stamps) {
              const [accounts] = await c.execute('SELECT program_id FROM loyalty_accounts WHERE program_id=? AND balance<>0 LIMIT 1', [programs[0].id]);
              const [tokens] = await c.execute('SELECT id FROM loyalty_redemptions WHERE program_id=? AND redeemed_at IS NULL AND expires_at>UTC_TIMESTAMP() LIMIT 1', [programs[0].id]);
              if (accounts.length || tokens.length) fail(409, 'A programme with outstanding stamps or rewards must keep its target. Honour current cards before changing it.');
            }
            await c.execute('UPDATE loyalty_programs SET stamps_required=?,reward_description=?,active=? WHERE id=?', [stamps, reward, activeValue(input.active), programs[0].id]);
          } else await c.execute('INSERT INTO loyalty_programs(id,business_id,name,stamps_required,reward_description,active) VALUES(?,?,?,?,?,?)', [uuid(), business, 'Visit rewards', stamps, reward, activeValue(input.active)]);
          await audit(c, business, user.id, 'loyalty.programme.updated', {
            stamps_required: stamps
          });
        });
        return send(res, 200, {
          saved: true
        });
      }
    }
    if (section === 'visit-validation' && req.method === 'POST') {
      active(shop);
      if (!['owner', 'manager', 'staff'].includes(shop.access_role)) fail(403, 'Business team access is required.');
      await tx(async c => {
        // The business lock serializes validation, programme changes and adjustments.
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE', [business]);
        let visit = input.visit_id;
        if (input.booking_id) {
          const [bookings] = await c.execute("SELECT * FROM bookings WHERE id=? AND business_id=? AND booking_status='completed' AND ends_at<=UTC_TIMESTAMP() FOR UPDATE", [input.booking_id, business]);
          if (!bookings.length) fail(409, 'Choose a completed appointment.');
          const [programs] = await c.execute('SELECT id FROM loyalty_programs WHERE business_id=? AND active=1 ORDER BY id LIMIT 1', [business]);
          if (!programs.length) fail(409, 'Set up a loyalty programme first.');
          visit = uuid();
          await c.execute("INSERT INTO loyalty_visits(id,program_id,customer_user_id,booking_id,source) VALUES(?,?,?,?,'booking')", [visit, programs[0].id, bookings[0].customer_user_id, input.booking_id]);
        }
        const [rows] = await c.execute('SELECT v.id FROM loyalty_visits v JOIN loyalty_programs p ON p.id=v.program_id WHERE v.id=? AND p.business_id=?', [visit, business]);
        if (!rows.length) fail(404, 'Visit not found.');
        if (input.reject === true) {
          await c.execute("UPDATE loyalty_visits SET state='rejected' WHERE id=? AND state='requested'", [visit]);
          await audit(c, business, user.id, 'loyalty.visit.rejected', {
            visit
          });
        } else await award(c, visit, user.id);
      });
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'redemption' && req.method === 'POST') {
      active(shop);
      if (!['owner', 'manager', 'staff'].includes(shop.access_role)) fail(403, 'Business team access is required.');
      if (!/^[A-Za-z0-9_-]{43}$/.test(input.token || '')) fail(400, 'Enter a valid reward code.');
      await tx(async c => {
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE', [business]);
        const [rows] = await c.execute('SELECT r.*,p.business_id,p.active FROM loyalty_redemptions r JOIN loyalty_programs p ON p.id=r.program_id WHERE r.token_hash=? AND p.business_id=? FOR UPDATE', [hash(input.token), business]);
        const r = rows[0];
        if (!r || !r.active || r.redeemed_at || new Date(r.expires_at) <= new Date()) fail(409, 'This reward code is invalid, expired or already used.');
        const [accounts] = await c.execute('SELECT balance FROM loyalty_accounts WHERE program_id=? AND customer_user_id=? FOR UPDATE', [r.program_id, r.customer_user_id]);
        if (!accounts.length || accounts[0].balance < r.stamps_required) fail(409, 'This customer does not have enough stamps.');
        await c.execute('UPDATE loyalty_accounts SET balance=balance-? WHERE program_id=? AND customer_user_id=?', [r.stamps_required, r.program_id, r.customer_user_id]);
        await c.execute("INSERT INTO loyalty_ledger(id,program_id,customer_user_id,delta,kind,actor_id,reason) VALUES(?,?,?,?,'redemption',?,'Reward redeemed')", [uuid(), r.program_id, r.customer_user_id, -r.stamps_required, user.id]);
        await c.execute('UPDATE loyalty_redemptions SET redeemed_at=UTC_TIMESTAMP(),redeemed_by=? WHERE id=?', [user.id, r.id]);
        await audit(c, business, user.id, 'loyalty.reward.redeemed', {
          redemption: r.id
        });
      });
      return send(res, 200, {
        redeemed: true
      });
    }
    if (section === 'adjustment' && req.method === 'POST') {
      if (shop.access_role !== 'owner') fail(403, 'Only the owner may correct loyalty balances.');
      const delta = int(input.delta, -100, 100),
        reason = text(input.reason, 240);
      if (!delta || reason.length < 5) fail(400, 'Enter a non-zero correction and its reason.');
      await tx(async c => {
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE', [business]);
        const [accounts] = await c.execute('SELECT a.* FROM loyalty_accounts a JOIN loyalty_programs p ON p.id=a.program_id WHERE p.business_id=? AND a.customer_user_id=? FOR UPDATE', [business, input.customer_user_id]);
        if (!accounts.length || accounts[0].balance + delta < 0) fail(409, 'The correction would make the card balance invalid.');
        const a = accounts[0];
        await c.execute('UPDATE loyalty_accounts SET balance=balance+? WHERE program_id=? AND customer_user_id=?', [delta, a.program_id, a.customer_user_id]);
        await c.execute("INSERT INTO loyalty_ledger(id,program_id,customer_user_id,delta,kind,actor_id,reason) VALUES(?,?,?,?,'adjustment',?,?)", [uuid(), a.program_id, a.customer_user_id, delta, user.id, reason]);
        await audit(c, business, user.id, 'loyalty.balance.corrected', {
          customer: input.customer_user_id,
          delta,
          reason
        });
      });
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'memberships' && item && ['PUT', 'POST'].includes(req.method)) {
      if (shop.access_role !== 'owner' || !['manager', 'staff'].includes(input.access_role)) fail(403, 'Only the owner can manage staff permissions.');
      await tx(async c => {
        const [rows] = await c.execute("SELECT * FROM business_memberships WHERE id=? AND business_id=? AND access_role<>'owner' FOR UPDATE", [item, business]);
        if (!rows.length) fail(404, 'Staff membership not found.');
        await c.execute('UPDATE business_memberships SET access_role=?,active=? WHERE id=?', [input.access_role, activeValue(input.active), item]);
        await audit(c, business, user.id, 'membership.updated', {
          id: item
        });
      });
      return send(res, 200, {
        saved: true
      });
    }
    if (section === 'invite' && req.method === 'POST') {
      if (shop.access_role !== 'owner') fail(403, 'Only the owner can invite staff.');
      const email = text(input.email, 254).toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email) || !['manager', 'staff'].includes(input.access_role)) fail(400, 'Enter an email and staff role.');
      const invitationToken=crypto.randomBytes(32).toString('base64url');
      const inviteId=uuid();
      await tx(async c=>{
        await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE',[business]);
        await c.execute('DELETE FROM business_invites WHERE business_id=? AND email=? AND accepted_at IS NULL',[business,email]);
        await c.execute('INSERT INTO business_invites(id,business_id,email,access_role,token_hash,expires_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP()+INTERVAL 2 DAY)',[inviteId,business,email,input.access_role,hash(invitationToken)]);
        await audit(c,business,user.id,'staff.invited',{email,role:input.access_role});
      });
      try{if(!sendInvitation)fail(503,'Invitation email is not configured.');await sendInvitation(email,shop.name,invitationToken)}catch(e){await query('DELETE FROM business_invites WHERE id=? AND accepted_at IS NULL',[inviteId]);throw e;}
      return send(res, 200, {
        saved: true
      });
    }
    fail(404, 'Not found.');
  }
  return async (req, res, url) => {
    try {
      return await handle(req, res, url);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return send(res, 409, {
        error: 'This action has already been recorded.'
      });
      if (error.status) return send(res, error.status, {
        error: error.message
      });
      throw error;
    }
  };
};
