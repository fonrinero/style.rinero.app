const {describe,test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const mysql=require('mysql2/promise');
const {createReminderWorker}=require('../server/booking-reminders.cjs');
const root=path.resolve(__dirname,'..');

describe('customer experience with isolated MariaDB',{skip:process.env.RINERO_TEST_DATABASE!=='1'},()=>{
  let db,api;const ids={},tokens={};const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  const sqlDate=value=>new Date(value).toISOString().slice(0,19).replace('T',' ');
  async function request(route,{user='customer',method='GET',body,language='en',origin='http://127.0.0.1:43400'}={}){
    const headers={'Accept-Language':language,Origin:origin};if(tokens[user])headers.Cookie=`style_session=${tokens[user]}`;if(body!==undefined)headers['Content-Type']='application/json';
    const response=await fetch(`http://127.0.0.1:43400/api/v1/${route}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    const text=await response.text();return {status:response.status,headers:response.headers,data:response.headers.get('content-type')?.includes('json')?JSON.parse(text):text};
  }
  before(async()=>{
    for(let attempt=0;attempt<80;attempt++){
      try{db=await mysql.createConnection({host:'127.0.0.1',port:43306,user:'root',password:'rinero-v18-local-test',multipleStatements:true,timezone:'Z'});break}catch{await new Promise(r=>setTimeout(r,250))}
    }
    assert.ok(db,'Temporary database must be running');
    // This suite is explicitly opt-in and only connects to the disposable local port.
    await db.query('DROP DATABASE IF EXISTS style_rinero');
    await db.query(fs.readFileSync(path.join(root,'server/database/schema.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/005_customer_experience.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/006_children_services.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/006_children_services.sql'),'utf8'));
    // Exercise upgrade from an older database, not just a fresh schema.
    await db.query('ALTER TABLE businesses DROP COLUMN logo_url, DROP COLUMN cover_photo_url');
    await require('../server/database/repair-business-schema.cjs').repairBusinessSchema(db);
    assert.deepEqual(await require('../server/database/repair-business-schema.cjs').repairBusinessSchema(db),[]);
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/008_business_images.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/009_account_security.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/007_business_platform.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'server/database/migrations/007_business_platform.sql'),'utf8'));
    for(const [name,role] of [['customer','customer'],['other','customer'],['owner','business_owner'],['outsider','business_owner'],['administrator','admin']]){
      ids[name]=randomUUID();tokens[name]=randomBytes(32).toString('base64url');
      await db.execute('INSERT INTO users(id,email,email_verified_at,display_name,role,gender,age) VALUES(?,?,UTC_TIMESTAMP(),?,?,?,?)',[ids[name],`${name}-${ids[name]}@example.invalid`,name,role,'male',30]);
      await db.execute('INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))',[randomUUID(),ids[name],createHash('sha256').update(tokens[name]).digest()]);
    }
    ids.shop=randomUUID();ids.pro=randomUUID();ids.location=randomUUID();ids.secondLocation=randomUUID();ids.service=randomUUID();
    await db.execute("INSERT INTO businesses(id,owner_user_id,name,category,status) VALUES(?,?,?,'Barbershop','active')",[ids.shop,ids.owner,'Local test salon']);
    await db.execute("INSERT INTO business_memberships(id,business_id,user_id,access_role) VALUES(?,?,?,'owner')",[randomUUID(),ids.shop,ids.owner]);
    for(const location of [ids.location,ids.secondLocation])await db.execute("INSERT INTO locations(id,business_id,name,address,city,timezone) VALUES(?,?,?,'Test street','Dublin','UTC')",[location,ids.shop,'Test location']);
    await db.execute('INSERT INTO professionals(id,business_id,name) VALUES(?,?,?)',[ids.pro,ids.shop,'Test professional']);
    await db.execute("INSERT INTO services(id,business_id,name,audience,duration_minutes,price_cents) VALUES(?,?,?,'all',30,3000)",[ids.service,ids.shop,'Haircut']);
    await db.execute('INSERT INTO professional_services(professional_id,service_id) VALUES(?,?)',[ids.pro,ids.service]);
    for(let day=0;day<7;day++)await db.execute("INSERT INTO availability_rules(id,professional_id,location_id,weekday,start_time,end_time) VALUES(?,?,?,?, '09:00:00','18:00:00')",[randomUUID(),ids.pro,ids.location,day]);
    async function booking(name,user,start,state='confirmed',location=ids.location,payment='not_required'){
      ids[name]=randomUUID();await db.execute('INSERT INTO bookings(id,public_code,customer_user_id,business_id,location_id,professional_id,service_id,starts_at,ends_at,price_cents,booking_status,payment_status) VALUES(?,?,?,?,?,?,?,?,?,3000,?,?)',[ids[name],randomBytes(6).toString('hex').toUpperCase(),ids[user],ids.shop,location,ids.pro,ids.service,sqlDate(start),sqlDate(new Date(start).getTime()+1800000),state,payment]);
    }
    await booking('move','customer',`${date}T10:00:00Z`);
    await booking('race','other',`${date}T11:00:00Z`);
    await booking('otherLocation','other',`${date}T12:00:00Z`,'confirmed',ids.secondLocation);
    await booking('completed','customer',Date.now()-86400000,'completed');
    await booking('past','customer',Date.now()-2*86400000);
    await booking('near','customer',Date.now()+2*3600000);
    await booking('paid','customer',`${date}T15:00:00Z`,'confirmed',ids.location,'paid');
    for(const [name,category,accepts,minAge] of [['menShop','Barbershop',false,null],['womenShop','Nail salon',false,null],['familyShop','Hair salon',true,6]]){
      ids[name]=randomUUID();ids[name+'Location']=randomUUID();
      await db.execute("INSERT INTO businesses(id,owner_user_id,name,category,status,accepts_children,minimum_child_age) VALUES(?,?,?,?,'active',?,?)",[ids[name],ids.owner,name,category,accepts,minAge]);
      await db.execute("INSERT INTO locations(id,business_id,name,address,city,timezone) VALUES(?,?,'Test location','Test street','Dublin','UTC')",[ids[name+'Location'],ids[name]]);
    }
    for(const [name,shop,audience,children,price] of [['menOnly','menShop','men',false,2500],['womenOnly','womenShop','women',false,3500],['childAll','familyShop','all',true,2000],['childMen','familyShop','men',true,1500],['adultOnly','familyShop','men',false,5000]]){
      ids[name]=randomUUID();await db.execute('INSERT INTO services(id,business_id,name,audience,children_allowed,duration_minutes,price_cents) VALUES(?,?,?,?,?,30,?)',[ids[name],ids[shop],name,audience,children,price]);
    }
    ids.familyPro=randomUUID();await db.execute("INSERT INTO professionals(id,business_id,name) VALUES(?,?,'Family stylist')",[ids.familyPro,ids.familyShop]);
    for(const key of ['childAll','childMen','adultOnly'])await db.execute('INSERT INTO professional_services(professional_id,service_id) VALUES(?,?)',[ids.familyPro,ids[key]]);
    for(let day=0;day<7;day++)await db.execute("INSERT INTO availability_rules(id,professional_id,location_id,weekday,start_time,end_time) VALUES(?,?,?,?, '09:00:00','18:00:00')",[randomUUID(),ids.familyPro,ids.familyShopLocation,day]);
    for(const [name,age,gender,owner] of [['youngChild',4,'male','customer'],['child',8,'male','customer'],['daughter',8,'female','customer'],['adultProfile',25,'male','customer'],['otherChild',8,'male','other']]){
      ids[name]=randomUUID();await db.execute('INSERT INTO family_profiles(id,user_id,name,age,gender) VALUES(?,?,?,?,?)',[ids[name],ids[owner],name,age,gender]);
    }
    api=spawn(process.execPath,['server/server.js'],{cwd:root,env:{...process.env,PORT:'43400',PUBLIC_URL:'http://127.0.0.1:43400',DB_HOST:'127.0.0.1',DB_PORT:'43306',DB_USER:'root',DB_PASSWORD:'rinero-v18-local-test',DB_NAME:'style_rinero',SMTP_HOST:''},stdio:['ignore','ignore','pipe']});
    api.stderr.on('data',data=>process.stderr.write(data));
    for(let attempt=0;attempt<60;attempt++){try{const r=await fetch('http://127.0.0.1:43400/api/health');if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,100))}
    throw new Error('Temporary API failed to start');
  });
  after(async()=>{if(api){api.kill();await new Promise(r=>api.once('exit',r))}await db?.end()});
  test('favourites require sign in, stay private and are idempotent',async()=>{
    assert.equal((await request(`me/favourites/${ids.shop}`,{user:'guest',method:'PUT',body:{}})).status,401);
    for(let i=0;i<2;i++)assert.equal((await request(`me/favourites/${ids.shop}`,{method:'PUT',body:{}})).status,200);
    assert.equal((await request('me/favourites')).data.shops.length,1);
    assert.equal((await request('me/favourites',{user:'other'})).data.shops.length,0);
    assert.equal((await request(`me/favourites/${ids.shop}`,{method:'DELETE',body:{}})).status,200);
    assert.equal((await request('me/favourites')).data.shops.length,0);
  });
  test('mutations reject a foreign origin',async()=>assert.equal((await request(`me/favourites/${ids.shop}`,{method:'PUT',body:{},origin:'https://other.invalid'})).status,403));
  test('reviews enforce ownership, completion, one review per visit and public privacy',async()=>{
    assert.equal((await request(`me/bookings/${ids.completed}/review`,{user:'other',method:'POST',body:{rating:5}})).status,404);
    assert.equal((await request(`me/bookings/${ids.past}/review`,{method:'POST',body:{rating:5}})).status,409);
    assert.equal((await request(`me/bookings/${ids.completed}/review`,{method:'POST',body:{rating:6}})).status,400);
    assert.equal((await request(`me/bookings/${ids.completed}/review`,{method:'POST',body:{rating:5,comment:'A good visit <script>alert(1)</script>'}})).status,201);
    assert.equal((await request(`me/bookings/${ids.completed}/review`,{method:'POST',body:{rating:4}})).status,409);
    const reviews=await request(`shops/${ids.shop}/reviews`,{user:'guest'});assert.equal(Number(reviews.data.review_count),1);assert.equal(Number(reviews.data.rating),5);assert.ok(!JSON.stringify(reviews.data).includes('@example.invalid'));
    const shops=await request('shops',{user:'guest'});assert.equal(Number(shops.data.shops.find(shop=>shop.business_id===ids.shop).review_count),1);
  });
  test('calendar downloads are private and correctly typed',async()=>{
    assert.equal((await request(`me/bookings/${ids.move}/calendar`,{user:'other'})).status,404);
    const calendar=await request(`me/bookings/${ids.move}/calendar`);assert.equal(calendar.status,200);assert.match(calendar.headers.get('content-type'),/text\/calendar/);assert.match(calendar.data,/BEGIN:VALARM/);
  });
  test('availability rejects dates beyond 90 days and avoids cross-location conflicts',async()=>{
    const tooFar=new Date(Date.now()+100*86400000).toISOString().slice(0,10);
    assert.equal((await request(`availability?service_id=${ids.service}&location_id=${ids.location}&date=${tooFar}`)).status,400);
    const slots=await request(`me/bookings/${ids.move}/slots?date=${date}`);assert.equal(slots.status,200);assert.ok(slots.data.slots.some(s=>s.local_time==='10:00'));assert.ok(!slots.data.slots.some(s=>s.local_time==='12:00'));
  });
  test('paid, late and foreign bookings cannot be moved',async()=>{
    assert.equal((await request(`me/bookings/${ids.move}/slots?date=${date}`,{user:'other'})).status,404);
    for(const name of ['near','paid'])assert.equal((await request(`me/bookings/${ids[name]}/reschedule`,{method:'POST',body:{professional_id:ids.pro,local_date:date,starts_at:`${date}T14:00:00Z`}})).status,409);
  });
  test('concurrent reschedules cannot occupy the same professional/time',async()=>{
    const body={professional_id:ids.pro,local_date:date,starts_at:`${date}T13:00:00Z`};
    const responses=await Promise.all([request(`me/bookings/${ids.move}/reschedule`,{method:'POST',body}),request(`me/bookings/${ids.race}/reschedule`,{user:'other',method:'POST',body})]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
    const [rows]=await db.execute("SELECT COUNT(*) total FROM bookings WHERE professional_id=? AND starts_at=? AND booking_status='confirmed'",[ids.pro,`${date} 13:00:00`]);assert.equal(Number(rows[0].total),1);
  });
  test('only the actual owner can complete eligible past bookings',async()=>{
    assert.equal((await request(`businesses/${ids.shop}/bookings`,{user:'outsider'})).status,403);
    assert.equal((await request(`businesses/${ids.shop}/bookings`,{user:'owner'})).status,200);
    assert.equal((await request(`businesses/${ids.shop}/bookings/${ids.near}/status`,{user:'owner',method:'PATCH',body:{status:'completed'}})).status,409);
    assert.equal((await request(`businesses/${ids.shop}/bookings/${ids.past}/status`,{user:'owner',method:'PATCH',body:{status:'completed'}})).status,200);
  });
  test('adult discovery includes unisex services and filters service prices by audience',async()=>{
    const men=(await request('shops?audience=men',{user:'guest'})).data.shops;
    const women=(await request('shops?audience=women',{user:'guest'})).data.shops;
    assert.ok(men.some(shop=>shop.business_id===ids.menShop));assert.ok(!men.some(shop=>shop.business_id===ids.womenShop));
    assert.ok(women.some(shop=>shop.business_id===ids.womenShop));assert.ok(!women.some(shop=>shop.business_id===ids.menShop));
    assert.ok(men.some(shop=>shop.business_id===ids.shop));assert.ok(women.some(shop=>shop.business_id===ids.shop));
    assert.equal(Number(women.find(shop=>shop.business_id===ids.familyShop).from_price_cents),2000);
    const nails=(await request('shops?audience=women&category=nails',{user:'guest'})).data.shops;assert.ok(nails.some(shop=>shop.business_id===ids.womenShop));
  });
  test('Kids works in both experiences, with service-level eligibility and minimum ages',async()=>{
    const men=(await request('shops?audience=men&kids=1',{user:'guest'})).data.shops;
    const women=(await request('shops?audience=women&kids=1',{user:'guest'})).data.shops;
    assert.deepEqual(men.map(shop=>shop.business_id).sort(),women.map(shop=>shop.business_id).sort());
    assert.equal(men.length,1);assert.equal(men[0].business_id,ids.familyShop);assert.equal(Number(men[0].service_count),2);assert.equal(Number(men[0].from_price_cents),1500);
    assert.equal((await request('shops?kids=1&child_age=5',{user:'guest'})).data.shops.length,0);
    assert.equal((await request('shops?kids=1&child_age=6',{user:'guest'})).data.shops.length,1);
    for(const query of ['audience=unknown','kids=banana','kids=1&child_age=18','kids=1&child_age=-1'])assert.equal((await request('shops?'+query)).status,400);
  });
  test('children booking enforces a child profile, ownership, service eligibility and age',async()=>{
    const base={service_id:ids.childAll,location_id:ids.familyShopLocation,professional_id:ids.familyPro,local_date:date,starts_at:`${date}T17:00:00Z`,for_child:true};
    for(const family_profile_id of [undefined,ids.youngChild,ids.adultProfile])assert.equal((await request('bookings',{method:'POST',body:{...base,family_profile_id}})).status,400);
    assert.equal((await request('bookings',{method:'POST',body:{...base,family_profile_id:ids.otherChild}})).status,403);
    assert.equal((await request('bookings',{method:'POST',body:{...base,service_id:ids.adultOnly,family_profile_id:ids.child}})).status,400);
    assert.equal((await request('bookings',{method:'POST',body:{...base,service_id:ids.childMen,family_profile_id:ids.daughter}})).status,400);
    const booked=await request('bookings',{method:'POST',body:{...base,family_profile_id:ids.child}});assert.equal(booked.status,201);ids.childBooking=booked.data.booking.id;
  });
  test('only the business owner can configure children services, with atomic validation',async()=>{
    assert.equal((await request(`businesses/${ids.familyShop}/children`,{user:'outsider'})).status,403);
    const before=(await request(`businesses/${ids.familyShop}/children`,{user:'owner'})).data;assert.equal(Number(before.minimum_child_age),6);
    const invalid=await request(`businesses/${ids.familyShop}/children`,{user:'owner',method:'PUT',body:{accepts_children:false,minimum_child_age:10,services:[{id:ids.menOnly,children_allowed:true}]}});assert.equal(invalid.status,400);
    assert.equal(Number((await request(`businesses/${ids.familyShop}/children`,{user:'owner'})).data.minimum_child_age),6);
    const saved=await request(`businesses/${ids.familyShop}/children`,{user:'owner',method:'PUT',body:{accepts_children:true,minimum_child_age:6,services:before.services.map(service=>({id:service.id,children_allowed:false}))}});assert.equal(saved.status,200);
    assert.equal((await request('shops?kids=1')).data.shops.length,0);
    assert.equal((await request(`me/bookings/${ids.childBooking}/slots?date=${date}`)).status,400);
    const move=await request(`me/bookings/${ids.childBooking}/reschedule`,{method:'POST',body:{professional_id:ids.familyPro,local_date:date,starts_at:`${date}T16:00:00Z`}});assert.equal(move.status,400);
  });
  test('reminders are opt-in, localized, durable, and ignore cancelled appointments',async()=>{
    assert.equal((await request('me/preferences')).data.email_reminders,false);
    const sent=[];const query=async(sql,args=[])=>{const [rows]=await db.execute(sql,args);return rows};
    const tick=createReminderWorker({query,configured:()=>true,createTransport:()=>({sendMail:async message=>sent.push(message)}),origin:'https://style.rinero.app',from:'test@example.invalid',onError:error=>{throw error}});
    await tick();assert.equal(sent.length,0);
    assert.equal((await request('me/preferences',{method:'PUT',body:{email_reminders:true,language:'el'}})).status,200);
    await tick();assert.equal(sent.length,1);assert.match(sent[0].subject,/Υπενθύμιση/);assert.match(sent[0].text,/lang=el/);
    await tick();assert.equal(sent.length,1);
    await db.execute("UPDATE bookings SET starts_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 3 HOUR),ends_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 210 MINUTE) WHERE id=?",[ids.near]);
    await request('me/preferences',{method:'PUT',body:{email_reminders:false,language:'es'}});await tick();assert.equal(sent.length,1);
    await db.execute("UPDATE bookings SET booking_status='cancelled' WHERE id=?",[ids.near]);
    await request('me/preferences',{method:'PUT',body:{email_reminders:true,language:'es'}});await tick();assert.equal(sent.length,1);
  });
  test('parallel reminder workers claim one job only and stale appointments are skipped',async()=>{
    const query=async(sql,args=[])=>{const [rows]=await db.execute(sql,args);return rows};
    await db.execute("UPDATE booking_notifications SET due_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE booking_id=?",[ids.move]);
    const sent=[];const worker=()=>createReminderWorker({query,configured:()=>true,createTransport:()=>({sendMail:async message=>{await new Promise(r=>setTimeout(r,30));sent.push(message)}}),origin:'https://style.rinero.app',from:'test@example.invalid',onError:error=>{throw error}});
    await Promise.all([worker()(),worker()()]);assert.equal(sent.length,1);
    await db.execute("UPDATE booking_notifications SET state='pending',due_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE),appointment_starts_at=DATE_SUB(appointment_starts_at,INTERVAL 1 HOUR) WHERE booking_id=?",[ids.move]);
    await worker()();assert.equal(sent.length,1);
    const [stale]=await db.execute("SELECT state FROM booking_notifications WHERE booking_id=? ORDER BY appointment_starts_at LIMIT 1",[ids.move]);assert.equal(stale[0].state,'cancelled');
  });
  test('email delivery failures retry with a bound instead of marking a job sent',async()=>{
    const query=async(sql,args=[])=>{const [rows]=await db.execute(sql,args);return rows};const errors=[];
    const [available]=await db.execute("SELECT n.id FROM booking_notifications n JOIN bookings b ON b.id=n.booking_id WHERE n.state='pending' AND b.booking_status='confirmed' AND b.starts_at=n.appointment_starts_at LIMIT 1");
    assert.ok(available.length);
    const id=available[0].id;
    const tick=createReminderWorker({query,configured:()=>true,createTransport:()=>({sendMail:async()=>{throw new Error('Simulated SMTP outage')}}),origin:'https://style.rinero.app',from:'test@example.invalid',onError:error=>errors.push(error.message)});
    for(let i=0;i<3;i++){await db.execute("UPDATE booking_notifications SET due_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE id=?",[id]);await tick()}
    const [jobs]=await db.execute('SELECT state,attempts,sent_at FROM booking_notifications WHERE id=?',[id]);assert.equal(jobs[0].state,'failed');assert.equal(jobs[0].attempts,3);assert.equal(jobs[0].sent_at,null);assert.equal(errors.length,3);
  });

  test('business setup enforces membership and supports profile, service and schedule management',async()=>{
    const base=`manage/businesses/${ids.shop}`;
    assert.equal((await request(`${base}/overview`,{user:'outsider'})).status,403);
    const overview=await request(`${base}/overview`,{user:'owner'});assert.equal(overview.status,200);assert.equal(overview.data.business.id,ids.shop);
    const service=await request(`${base}/services`,{user:'owner',method:'POST',body:{name:'Platform test cut',duration_minutes:45,price_cents:2800,audience:'all',children_allowed:false}});assert.equal(service.status,200);
    const [rows]=await db.execute('SELECT name,price_cents FROM services WHERE id=?',[service.data.id]);assert.equal(rows[0].price_cents,2800);
    const report=await request(`${base}/reports`,{user:'owner'});assert.equal(report.status,200);assert.ok(Object.hasOwn(report.data,'recorded_onsite_cents'));
    assert.equal((await request('admin/businesses',{user:'owner'})).status,403);
    assert.equal((await request('admin/businesses',{user:'administrator'})).status,200);
  });
  test('loyalty scans require staff validation, deduplicate stamps and redeem rewards once',async()=>{
    const base=`manage/businesses/${ids.shop}`;
    assert.equal((await request(`${base}/loyalty`,{user:'owner',method:'PUT',body:{reward_description:'One free service',stamps_required:10,active:true}})).status,200);
    const first=await request(`loyalty/${ids.shop}/scan`,{method:'POST',body:{source:'nfc'}});assert.equal(first.status,202);
    const again=await request(`loyalty/${ids.shop}/scan`,{method:'POST',body:{source:'qr'}});assert.equal(again.status,202);assert.equal(first.data.visit_id,again.data.visit_id);
    const cardsBefore=await request('me/loyalty');assert.equal(cardsBefore.data.cards[0].balance,0);
    const validate=()=>request(`${base}/visit-validation`,{user:'owner',method:'POST',body:{visit_id:first.data.visit_id}});
    assert.equal((await validate()).status,200);assert.equal((await validate()).status,409);
    const cards=await request('me/loyalty');assert.equal(cards.data.cards[0].balance,1);
    assert.equal((await request(`${base}/adjustment`,{user:'owner',method:'POST',body:{customer_user_id:ids.customer,delta:9,reason:'Disposable test correction'}})).status,200);
    const reward=await request(`loyalty/${ids.shop}/redeem-token`,{method:'POST',body:{}});assert.equal(reward.status,201);assert.match(reward.data.qr_data_url,/^data:image\/png;base64,/);
    const redeem=()=>request(`${base}/redemption`,{user:'owner',method:'POST',body:{token:reward.data.token}});
    assert.equal((await redeem()).status,200);assert.equal((await redeem()).status,409);
    const after=await request('me/loyalty');assert.equal(after.data.cards[0].balance,0);
    const report=await request(`${base}/reports`,{user:'owner'});assert.equal(Number(report.data.validated_visits),1);assert.equal(Number(report.data.scans),2);assert.equal(Number(report.data.rewards_redeemed),1);
  });

});
