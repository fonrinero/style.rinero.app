const {test}=require('node:test');
const assert=require('node:assert/strict');
const {calendarWeek,shiftDate,localDate,localMinutes,instant}=require('../customer-web/app/business-account/calendar-dates.cjs');
test('weeks start Monday and include Sunday across year boundaries',()=>{
 assert.deepEqual(calendarWeek('2027-01-03'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(shiftDate('2026-12-31',1),'2027-01-01');
});
test('business calendar uses local date and summer time, regardless of timestamp format',()=>{
 assert.equal(localDate('2026-07-01 23:30:00','Europe/Dublin'),'2026-07-02');
 assert.equal(localMinutes('2026-07-01 23:30:00','Europe/Dublin'),30);
 assert.equal(localMinutes('2026-12-09T09:00:00Z','Europe/Dublin'),540);
 assert.equal(instant('2026-12-09T09:00:00+01:00').toISOString(),'2026-12-09T08:00:00.000Z');
});
test('DST transition remains a single local calendar week',()=>{
 assert.equal(calendarWeek('2026-03-29')[0],'2026-03-23');
 assert.equal(localMinutes('2026-03-29T01:30:00Z','Europe/Dublin'),150);
});
test('short appointments use real duration and do not collide with a following service',()=>{const {layoutAppointments}=require('../customer-web/app/business-account/calendar-dates.cjs');const make=(minute,duration,id)=>({minute,booking:{id,starts_at:`2027-01-02T09:${String(minute-540).padStart(2,'0')}:00Z`,ends_at:new Date(Date.parse('2027-01-02T09:00:00Z')+(minute-540+duration)*60000).toISOString()}});const result=layoutAppointments([make(540,15,'a'),make(555,15,'b')]);assert.equal(result[0].end-result[0].minute,15);assert.equal(result[0].columns,1);assert.equal(result[1].columns,1);const overlap=layoutAppointments([make(540,30,'a'),make(555,30,'b'),make(570,30,'c')]);assert.deepEqual(overlap.map(e=>e.columns),[2,2,2]);assert.equal(overlap[0].column,overlap[2].column)});
test('booking bounds follow shop-local date rather than device or UTC date',()=>{const {dateBounds}=require('../customer-web/app/business-account/calendar-dates.cjs');assert.equal(dateBounds('Pacific/Auckland',new Date('2027-01-02T12:30:00Z')).today,'2027-01-03');assert.equal(dateBounds('America/Los_Angeles',new Date('2027-01-02T01:00:00Z')).today,'2027-01-01');assert.equal(dateBounds('Europe/Dublin',new Date('2026-03-29T00:30:00Z')).last,'2026-06-27')});
