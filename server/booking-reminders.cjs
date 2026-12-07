'use strict';
const { randomUUID } = require('node:crypto');
const { utcDate } = require('./booking-tools.cjs');
const { translate, languageCode } = require('./translate.cjs');
function reminderMessage(booking, origin, from) {
  const lang=languageCode(booking.language);
  const t=(source,values)=>translate(lang,source,values);
  const date=utcDate(booking.starts_at);
  const when=new Intl.DateTimeFormat(lang,{timeZone:booking.timezone,dateStyle:'full',timeStyle:'short'}).format(date);
  const link=new URL(`/account?lang=${lang}`,origin).toString();
  const text=[t('Your appointment is coming up.'),booking.service_name,booking.business_name,when,
    [booking.location_name,booking.address,booking.city].filter(Boolean).join(', '),
    `${t('Booking code')}: ${booking.public_code}`,t('Manage your appointment'),link,t('You can turn off email reminders in your account.')].join('\n\n');
  return {from,to:booking.email,subject:t('Your Style by Rinero appointment reminder'),text};
}
function createReminderWorker({query,createTransport,configured,origin,from,onError=()=>{}}) {
  let running=false;
  return async function tick(){
    if(running||!configured())return;
    running=true;
    try {
      // Stale claims are retried; SMTP delivery is best effort, not exactly once.
      await query("UPDATE booking_notifications SET state=IF(attempts>=3,'failed','pending'),claim_token=NULL WHERE state='sending' AND claimed_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE)");
      await query(`INSERT IGNORE INTO booking_notifications(id,booking_id,appointment_starts_at,due_at)
        SELECT UUID(),b.id,b.starts_at,DATE_SUB(b.starts_at,INTERVAL 24 HOUR) FROM bookings b
        JOIN customer_settings c ON c.user_id=b.customer_user_id
        JOIN users u ON u.id=b.customer_user_id
        WHERE b.booking_status='confirmed' AND b.starts_at>UTC_TIMESTAMP() AND c.booking_reminders_enabled=1 AND u.email_verified_at IS NOT NULL`);
      for(let i=0;i<20;i++){
        const token=randomUUID();
        const claimed=await query("UPDATE booking_notifications SET state='sending',claim_token=?,claimed_at=UTC_TIMESTAMP(),attempts=attempts+1 WHERE state='pending' AND due_at<=UTC_TIMESTAMP() ORDER BY due_at LIMIT 1",[token]);
        if(!claimed.affectedRows)break;
        const jobs=await query(`SELECT n.id,u.email,c.language,b.public_code,b.starts_at,s.name service_name,biz.name business_name,l.name location_name,l.address,l.city,l.timezone
          FROM booking_notifications n JOIN bookings b ON b.id=n.booking_id JOIN users u ON u.id=b.customer_user_id
          JOIN customer_settings c ON c.user_id=u.id JOIN businesses biz ON biz.id=b.business_id
          JOIN services s ON s.id=b.service_id JOIN locations l ON l.id=b.location_id
          WHERE n.claim_token=? AND n.state='sending' AND b.booking_status='confirmed' AND b.starts_at=n.appointment_starts_at
          AND b.starts_at>UTC_TIMESTAMP() AND c.booking_reminders_enabled=1 AND u.email_verified_at IS NOT NULL`,[token]);
        if(!jobs.length){await query("UPDATE booking_notifications SET state='cancelled',claim_token=NULL WHERE claim_token=?",[token]);continue;}
        try{
          await createTransport().sendMail(reminderMessage(jobs[0],origin,from));
          await query("UPDATE booking_notifications SET state='sent',sent_at=UTC_TIMESTAMP(),claim_token=NULL WHERE claim_token=?",[token]);
        }catch{
          await query("UPDATE booking_notifications SET state=IF(attempts>=3,'failed','pending'),due_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),claim_token=NULL WHERE claim_token=?",[token]);
          onError(new Error('Appointment reminder delivery failed.'));
        }
      }
    }catch(error){onError(error);}finally{running=false;}
  };
}
module.exports={createReminderWorker,reminderMessage};
