const {test}=require('node:test');
const assert=require('node:assert/strict');
const {canReschedule,canReview,calendarFile}=require('../server/booking-tools.cjs');
const {translate}=require('../server/translate.cjs');
const now=Date.parse('2026-11-21T12:00:00Z');
test('rescheduling honours cancellation cutoff, payment and booking state',()=>{
  const booking={starts_at:'2026-11-22 12:00:00',payment_status:'not_required',booking_status:'confirmed',cancellation_hours:4};
  assert.equal(canReschedule(booking,now),true);
  for(const changes of [{starts_at:'2026-11-21 15:00:00'},{payment_status:'paid'},{booking_status:'cancelled'}])assert.equal(canReschedule({...booking,...changes},now),false);
});
test('reviews require a completed visit that has actually ended',()=>{
  assert.equal(canReview({booking_status:'completed',ends_at:'2026-11-20 12:00:00'},now),true);
  assert.equal(canReview({booking_status:'completed',ends_at:'2026-11-22 12:00:00'},now),false);
  assert.equal(canReview({booking_status:'confirmed',ends_at:'2026-11-20 12:00:00'},now),false);
});
test('calendar exports cannot inject calendar properties and fold Unicode safely',()=>{
  const calendar=calendarFile({id:'test',starts_at:'2026-11-22 12:00:00',ends_at:'2026-11-22 12:30:00',service_name:'Κούρεμα '.repeat(30),business_name:'Shop\r\nATTENDEE:attacker',location_name:'One, Two; Three',public_code:'ABC',booking_status:'confirmed'},'el',translate);
  assert.ok(calendar.includes('DTSTART:20261122T120000Z'));
  assert.ok(calendar.includes('TRIGGER:-PT1H'));
  assert.ok(!calendar.includes('\r\nATTENDEE:'));
  assert.ok(calendar.includes('\\nATTENDEE:'));
  for(const line of calendar.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
});
