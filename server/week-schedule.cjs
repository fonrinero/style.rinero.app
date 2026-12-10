'use strict';
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const validTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function validateWeek(input){
 if(!Array.isArray(input)||input.length!==7)throw new Error('Provide all seven days of the week.');
 const seen=new Set();
 return input.map(row=>{
  if(!row||!Number.isInteger(row.weekday)||row.weekday<0||row.weekday>6||seen.has(row.weekday)||typeof row.active!=='boolean')throw new Error('Choose Working or Day off for each day.');
  seen.add(row.weekday);
  if(!row.active)return {weekday:row.weekday,active:false,start_time:'09:00',end_time:'17:00',break_start:null,break_end:null};
  const {start_time:start,end_time:end}=row,bs=row.break_start||null,be=row.break_end||null;
  if(!validTime(start)||!validTime(end)||start>=end)throw new Error(`${days[row.weekday]}: finish must be after start.`);
  if(Boolean(bs)!==Boolean(be)||bs&&(!validTime(bs)||!validTime(be)||bs<start||be>end||bs>=be))throw new Error(`${days[row.weekday]}: choose a break within working hours.`);
  return {weekday:row.weekday,active:true,start_time:start,end_time:end,break_start:bs,break_end:be};
 }).sort((a,b)=>a.weekday-b.weekday);
}
function loadWeek(rules,professional,location){return days.map((name,weekday)=>{const saved=rules.find(r=>r.professional_id===professional&&r.location_id===location&&Number(r.weekday)===weekday&&Number(r.active)===1);return {weekday,active:!!saved,start_time:saved?.start_time?.slice(0,5)||'09:00',end_time:saved?.end_time?.slice(0,5)||'17:00',break_start:saved?.break_start?.slice(0,5)||'',break_end:saved?.break_end?.slice(0,5)||''}})}
function copyDay(week,index){const source=week[index];return week.map(day=>({...source,weekday:day.weekday}))}
function copyWorkingTimes(week,index){const source=week[index];return week.map(day=>day.active?{...day,start_time:source.start_time,end_time:source.end_time,break_start:source.break_start,break_end:source.break_end}:day)}
function localInstant(value,timezone){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)||!validTime(value.slice(11)))throw new Error('Choose a valid date and time.');
 const target=Date.parse(value+':00Z');if(!Number.isFinite(target)||new Date(target).toISOString().slice(0,16)!==value)throw new Error('Choose a valid date and time.');
 const format=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const wall=instant=>{const p=Object.fromEntries(format.formatToParts(new Date(instant)).map(p=>[p.type,p.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`};
 let guess=target;for(let i=0;i<4;i++){const observed=Date.parse(wall(guess)+':00Z');guess+=target-observed;}
 if(wall(guess)!==value)throw new Error('That local time does not exist because the clocks change. Choose another time.');
 return new Date(guess);
}
module.exports={days,validateWeek,loadWeek,copyDay,copyWorkingTimes,localInstant};
