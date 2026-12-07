const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../server/server.js'),'utf8');
const route=source.slice(source.indexOf("  if(p==='/api/v1/auth/password/register'"),source.indexOf("  if(p==='/api/v1/auth/password/login'"));
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
async function register(overrides={},existing=[]){
  const writes=[];let committed=false;
  const connection={beginTransaction:async()=>{},commit:async()=>{committed=true},rollback:async()=>{},release:()=>{},execute:async(sql,args)=>{writes.push({sql,args});if(sql.startsWith('SELECT id,role'))return [existing];return [[]];}};
  const values={p:'/api/v1/auth/password/register',req:{method:'POST'},res:{},rateLimitId:()=>true,rateLimitSubject:()=>true,emailGrantSubject:()=>'',bodyJson:async()=>({email:'owner@example.com',password:'long-password-123',display_name:'Test Owner',phone:'+353871234567',account_type:'business',business_name:'Test Shop',business_category:'Barbershop',...overrides}),send:(_res,status,data)=>({status,data}),findEmailGrant:async()=>({id:'grant'}),passwordHash:async()=> 'hashed',pool:{getConnection:async()=>connection},uuid:()=>String(writes.length),isNativeRequest:()=>false,setCookie:()=>{},emailGrantCookie:()=>'',issueSession:async()=>null,query:async()=>[{id:'owner',role:overrides.account_type==='customer'?'customer':'business_owner'}]};
  const result=await new AsyncFunction(...Object.keys(values),route)(...Object.values(values));return {result,writes,committed};
}
test('business password registration creates owner, shop and membership atomically',async()=>{const {result,writes,committed}=await register();assert.equal(result.status,201);assert.equal(committed,true);assert.ok(writes.find(x=>x.sql.startsWith('INSERT INTO users')).args.includes('business_owner'));assert.equal(writes.filter(x=>x.sql.startsWith('INSERT INTO businesses')).length,1);assert.equal(writes.filter(x=>x.sql.startsWith('INSERT INTO business_memberships')).length,1);assert.ok(writes.some(x=>x.sql.includes('consumed_at')));});
test('customer registration retains the customer role and creates no business',async()=>{const {result,writes}=await register({account_type:'customer'});assert.equal(result.status,201);assert.ok(writes.find(x=>x.sql.startsWith('INSERT INTO users')).args.includes('customer'));assert.ok(!writes.some(x=>x.sql.startsWith('INSERT INTO businesses')));});
test('business registration rejects invalid shop data before writing',async()=>{const {result,writes}=await register({business_name:''});assert.equal(result.status,400);assert.equal(writes.length,0);});
test('business registration cannot upgrade an existing customer account',async()=>{const {result,writes,committed}=await register({},[{id:'customer',role:'customer',email_verified_at:new Date(),password_hash:null}]);assert.equal(result.status,409);assert.equal(committed,false);assert.ok(!writes.some(x=>x.sql.startsWith('INSERT')));});
