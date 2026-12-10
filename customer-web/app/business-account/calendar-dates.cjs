function shiftDate(date, count) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
function calendarWeek(date) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const monday = shiftDate(date, -((day + 6) % 7));
  return Array.from({length: 7}, (_, i) => shiftDate(monday, i));
}
function instant(value) {
  const text = String(value).replace(' ', 'T');
  return new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(text) ? text : `${text}Z`);
}
function localDate(value, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(value instanceof Date ? value : instant(value));
  const part = name => parts.find(p => p.type === name).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function localMinutes(value, timezone) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: timezone, hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(instant(value));
  return Number(parts.find(p => p.type === 'hour').value) * 60 + Number(parts.find(p => p.type === 'minute').value);
}
function dateBounds(timezone, now = new Date()) {const today=localDate(now,timezone);return {today,last:shiftDate(today,90)}}
function layoutAppointments(items) {
  const sorted=items.map(item=>({...item,end:Math.min(1440,item.minute+Math.max(1,(instant(item.booking.ends_at)-instant(item.booking.starts_at))/60000))})).sort((a,b)=>a.minute-b.minute);
  const clusters=[];
  for(const item of sorted){let cluster=clusters[clusters.length-1];if(!cluster||item.minute>=cluster.end){cluster={items:[],end:item.end};clusters.push(cluster);}cluster.items.push(item);cluster.end=Math.max(cluster.end,item.end);}
  return clusters.flatMap(cluster=>{const ends=[];for(const item of cluster.items){let column=ends.findIndex(end=>end<=item.minute);if(column<0)column=ends.length;ends[column]=item.end;item.column=column;}return cluster.items.map(item=>({...item,columns:ends.length}));});
}
module.exports = {shiftDate, calendarWeek, instant, localDate, localMinutes, dateBounds, layoutAppointments};
