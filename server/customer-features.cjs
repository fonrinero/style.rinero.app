'use strict';
const { canReschedule, canReview, utcDate, calendarFile } = require('./booking-tools.cjs');
const { profileServiceError } = require('./audience-rules.cjs');
const { translate, languageCode } = require('./translate.cjs');

module.exports = function createCustomerFeatures({ query, pool, send, requireUser, assertSameOrigin, bodyJson, uuid, validUuid, validLocalDate, getOpenSlots, rateLimitSubject }) {
  const childrenPolicy = require('./children-policy.cjs')({pool,send,requireUser,assertSameOrigin,bodyJson});
  const bad = (res, status, message) => send(res, status, { error: message });
  return async function customerFeatures(req, res, url) {
    const p = url.pathname;
    const favourites = p.match(/^\/api\/v1\/me\/favourites(?:\/([0-9a-f-]{36}))?$/i);
    if (favourites) {
      const user = await requireUser(req, res, ['customer']); if (!user) return;
      if (req.method === 'GET' && !favourites[1]) {
        const shops = await query(`SELECT b.id business_id,b.name,b.category,b.cover_photo_url,b.description,
          (SELECT MIN(s.price_cents) FROM services s WHERE s.business_id=b.id AND s.active=1) from_price_cents
          FROM favourite_businesses f JOIN businesses b ON b.id=f.business_id WHERE f.user_id=? AND b.status='active' ORDER BY f.created_at DESC`, [user.id]);
        return send(res, 200, { shops });
      }
      if (!favourites[1] || !['PUT','DELETE'].includes(req.method)) return bad(res, 405, 'Method not allowed.');
      assertSameOrigin(req);
      if (!rateLimitSubject('favourites-user',user.id,120,3600000)) return bad(res,429,'Too many attempts. Try again later.');
      if (req.method === 'PUT') {
        const shops = await query("SELECT id FROM businesses WHERE id=? AND status='active'", [favourites[1]]);
        if (!shops.length) return bad(res,404,'Shop not found.');
        await query('INSERT IGNORE INTO favourite_businesses(user_id,business_id) VALUES(?,?)',[user.id,favourites[1]]);
      } else await query('DELETE FROM favourite_businesses WHERE user_id=? AND business_id=?',[user.id,favourites[1]]);
      return send(res,200,{saved:req.method==='PUT'});
    }
    if (p === '/api/v1/me/preferences') {
      const user = await requireUser(req,res,['customer']); if (!user) return;
      if (req.method === 'GET') {
        const rows = await query('SELECT booking_reminders_enabled,language FROM customer_settings WHERE user_id=?',[user.id]);
        return send(res,200,{email_reminders:Boolean(rows[0]?.booking_reminders_enabled),language:rows[0]?.language||user.preferred_language||'en'});
      }
      if (req.method !== 'PUT') return bad(res,405,'Method not allowed.');
      assertSameOrigin(req); const input = await bodyJson(req);
      if (typeof input.email_reminders!=='boolean'||!['en','el','es'].includes(input.language)) return bad(res,400,'Choose a language and reminder preference.');
      await query('INSERT INTO customer_settings(user_id,booking_reminders_enabled,language) VALUES(?,?,?) ON DUPLICATE KEY UPDATE booking_reminders_enabled=VALUES(booking_reminders_enabled),language=VALUES(language)',[user.id,input.email_reminders,input.language]);
      return send(res,200,{email_reminders:input.email_reminders,language:input.language});
    }
    const reviewPublic = p.match(/^\/api\/v1\/shops\/([0-9a-f-]{36})\/reviews$/i);
    if (reviewPublic && req.method === 'GET') {
      const summary = await query(`SELECT COUNT(*) review_count,ROUND(AVG(r.rating),1) rating FROM reviews r JOIN businesses b ON b.id=r.business_id WHERE r.business_id=? AND b.status='active'`,[reviewPublic[1]]);
      // Reviews show verified-visit feedback, never customer names or contact details.
      const reviews = await query(`SELECT r.id,r.rating,r.comment,r.created_at FROM reviews r JOIN businesses b ON b.id=r.business_id WHERE r.business_id=? AND b.status='active' ORDER BY r.created_at DESC,r.id LIMIT 30`,[reviewPublic[1]]);
      return send(res,200,{...summary[0],reviews});
    }
    const reviewBooking = p.match(/^\/api\/v1\/me\/bookings\/([0-9a-f-]{36})\/review$/i);
    if (reviewBooking && req.method === 'POST') {
      assertSameOrigin(req); const user = await requireUser(req,res,['customer']); if (!user) return;
      if (!rateLimitSubject('review-user',user.id,20,3600000)) return bad(res,429,'Too many attempts. Try again later.');
      const input = await bodyJson(req); const rating = input.rating, comment = String(input.comment||'').trim();
      if (!Number.isInteger(rating)||rating<1||rating>5||comment.length>1000) return bad(res,400,'Choose a rating from 1 to 5 and a comment up to 1000 characters.');
      const connection=await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [rows]=await connection.execute('SELECT * FROM bookings WHERE id=? AND customer_user_id=? FOR UPDATE',[reviewBooking[1],user.id]);
        if (!rows.length) { await connection.rollback(); return bad(res,404,'Appointment not found.'); }
        if (!canReview(rows[0])) { await connection.rollback(); return bad(res,409,'Only completed appointments can be reviewed.'); }
        const booking=rows[0];
        const [existing]=await connection.execute('SELECT id FROM reviews WHERE booking_id=?',[booking.id]);
        if (existing.length) { await connection.rollback(); return bad(res,409,'You have already reviewed this appointment.'); }
        await connection.execute('INSERT INTO reviews(id,booking_id,customer_user_id,business_id,professional_id,rating,comment) VALUES(?,?,?,?,?,?,?)',[uuid(),booking.id,user.id,booking.business_id,booking.professional_id,rating,comment||null]);
        await connection.commit(); return send(res,201,{reviewed:true});
      } catch(error) { await connection.rollback(); if(error.code==='ER_DUP_ENTRY') return bad(res,409,'You have already reviewed this appointment.'); throw error; }
      finally { connection.release(); }
    }
    const ownBooking = p.match(/^\/api\/v1\/me\/bookings\/([0-9a-f-]{36})\/(calendar|slots|reschedule)$/i);
    if (ownBooking) {
      const action=ownBooking[2];
      if ((action==='reschedule'&&req.method!=='POST')||(action!=='reschedule'&&req.method!=='GET')) return bad(res,405,'Method not allowed.');
      if (req.method==='POST') assertSameOrigin(req);
      const user=await requireUser(req,res,['customer']); if(!user)return;
      const rows=await query(`SELECT b.*,biz.name business_name,biz.cancellation_hours,s.name service_name,p.name professional_name,l.name location_name,l.address,l.city,l.timezone FROM bookings b JOIN businesses biz ON biz.id=b.business_id JOIN services s ON s.id=b.service_id JOIN professionals p ON p.id=b.professional_id JOIN locations l ON l.id=b.location_id WHERE b.id=? AND b.customer_user_id=?`,[ownBooking[1],user.id]);
      if(!rows.length)return bad(res,404,'Appointment not found.');
      const booking=rows[0];
      if(action==='calendar') {
        const body=calendarFile(booking,res.language,translate);
        res.writeHead(200,{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':`attachment; filename="rinero-${booking.public_code}.ics"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body);return;
      }
      if(!canReschedule(booking))return bad(res,409,'This appointment cannot be rescheduled online. Contact the shop.');
      if(action==='slots') {
        const services=await query('SELECT s.audience,s.allow_men,s.allow_women,s.children_allowed,b.accepts_children,b.minimum_child_age FROM services s JOIN businesses b ON b.id=s.business_id WHERE s.id=?',[booking.service_id]);
        const profiles=booking.family_profile_id?await query('SELECT age,gender FROM family_profiles WHERE id=? AND user_id=?',[booking.family_profile_id,user.id]):[user];
        const eligibilityError=services.length&&profiles.length?profileServiceError(services[0],profiles[0]):'This appointment cannot be rescheduled online. Contact the shop.';
        if(eligibilityError)return bad(res,400,eligibilityError);
        const result=await getOpenSlots({serviceId:booking.service_id,locationId:booking.location_id,date:url.searchParams.get('date'),excludeBookingId:booking.id});
        return send(res,200,{slots:result.slots,timezone:result.target.timezone});
      }
      if(!rateLimitSubject('reschedule-user',user.id,12,3600000))return bad(res,429,'Too many attempts. Try again later.');
      const input=await bodyJson(req);
      if(!validUuid(input.professional_id)||!validLocalDate(input.local_date)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/.test(input.starts_at))return bad(res,400,'Choose a valid appointment time.');
      const connection=await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [locked]=await connection.execute('SELECT b.*,biz.cancellation_hours FROM bookings b JOIN businesses biz ON biz.id=b.business_id WHERE b.id=? AND b.customer_user_id=? FOR UPDATE',[booking.id,user.id]);
        if(!locked.length||!canReschedule(locked[0])){await connection.rollback();return bad(res,409,'This appointment cannot be rescheduled online. Contact the shop.');}
        const current=locked[0];
        const [services]=await connection.execute('SELECT s.audience,s.allow_men,s.allow_women,s.children_allowed,b.accepts_children,b.minimum_child_age FROM services s JOIN businesses b ON b.id=s.business_id WHERE s.id=?',[current.service_id]);
        const [profiles]=current.family_profile_id?await connection.execute('SELECT age,gender FROM family_profiles WHERE id=? AND user_id=?',[current.family_profile_id,user.id]):[[user]];
        if(!services.length||!profiles.length){await connection.rollback();return bad(res,409,'This appointment cannot be rescheduled online. Contact the shop.');}
        const eligibilityError=profileServiceError(services[0],profiles[0]);
        if(eligibilityError){await connection.rollback();return bad(res,400,eligibilityError);}
        const ids=[...new Set([current.professional_id,input.professional_id])].sort();
        const [professionals]=await connection.execute(`SELECT id FROM professionals WHERE business_id=? AND id IN (${ids.map(()=>'?').join(',')}) AND active=1 ORDER BY id FOR UPDATE`,[current.business_id,...ids]);
        if(!professionals.some(pro=>pro.id===input.professional_id)){await connection.rollback();return bad(res,400,'Choose an active professional for this service.');}
        const bans=await query('SELECT id FROM shop_bans WHERE business_id=? AND customer_user_id=? AND active=1 LIMIT 1',[current.business_id,user.id]);
        if(bans.length){await connection.rollback();return bad(res,403,'This shop cannot accept a booking from this account.');}
        const available=await getOpenSlots({serviceId:current.service_id,locationId:current.location_id,date:input.local_date,professionalId:input.professional_id,excludeBookingId:current.id,connection});
        const chosen=available.slots.find(slot=>slot.starts_at===input.starts_at&&slot.professional_id===input.professional_id);
        if(!chosen){await connection.rollback();return bad(res,409,'That appointment time was just taken. Choose another time.');}
        const start=utcDate(input.starts_at),end=new Date(start.getTime()+Number(available.target.duration_minutes)*60000);
        await connection.execute('UPDATE bookings SET professional_id=?,starts_at=?,ends_at=? WHERE id=? AND customer_user_id=?',[input.professional_id,start,end,current.id,user.id]);
        await connection.commit();return send(res,200,{rescheduled:true});
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
    }
    const ownerBookings=p.match(/^\/api\/v1\/businesses\/([0-9a-f-]{36})\/bookings(?:\/([0-9a-f-]{36})\/status)?$/i);
    if(ownerBookings){
      if((!ownerBookings[2]&&req.method!=='GET')||(ownerBookings[2]&&req.method!=='PATCH'))return bad(res,405,'Method not allowed.');
      const user=await requireUser(req,res,['business_owner']);if(!user)return;
      const owns=await query('SELECT id FROM businesses WHERE id=? AND owner_user_id=?',[ownerBookings[1],user.id]);
      if(!owns.length)return bad(res,403,'This account does not have access to that area.');
      if(!ownerBookings[2]){
        const bookings=await query(`SELECT b.id,b.public_code,b.starts_at,b.ends_at,b.booking_status,b.payment_status,s.name service_name,p.name professional_name,l.timezone FROM bookings b JOIN services s ON s.id=b.service_id JOIN professionals p ON p.id=b.professional_id JOIN locations l ON l.id=b.location_id WHERE b.business_id=? ORDER BY b.starts_at DESC LIMIT 100`,[ownerBookings[1]]);
        return send(res,200,{bookings});
      }
      assertSameOrigin(req);const input=await bodyJson(req);
      if(!['completed','no_show'].includes(input.status))return bad(res,400,'Choose a valid appointment status.');
      const result=await query("UPDATE bookings SET booking_status=?,completed_at=IF(?='completed',UTC_TIMESTAMP(),NULL) WHERE id=? AND business_id=? AND booking_status='confirmed' AND ends_at<=UTC_TIMESTAMP() AND payment_status='not_required'",[input.status,input.status,ownerBookings[2],ownerBookings[1]]);
      if(!result.affectedRows)return bad(res,409,'Only past confirmed appointments without online payments can be updated.');
      return send(res,200,{updated:true});
    }
    return childrenPolicy(req,res,url);
  };
};
