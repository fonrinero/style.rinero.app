const {test}=require('node:test'),assert=require('node:assert/strict');
const {browseAudience,audienceWhere,profileServiceError}=require('../server/audience-rules.cjs');
test('browse audience has a safe default and rejects malformed age or audience values',()=>{
  assert.deepEqual(browseAudience(new URLSearchParams()),{audience:'all',kids:false,age:null});
  for(const query of ['audience=nope','kids=true','child_age=1.5','child_age=18'])assert.throws(()=>browseAudience(new URLSearchParams(query)),{status:400});
});
test('Kids browsing requires explicit service eligibility and is independent of adult experience',()=>{
  assert.deepEqual(audienceWhere({audience:'men',kids:true,age:7}),audienceWhere({audience:'women',kids:true,age:7}));
  assert.match(audienceWhere({audience:'women',kids:true,age:null}).sql,/children_allowed=1/);
  assert.deepEqual(audienceWhere({audience:'women',kids:false,age:null}).args,['women']);
});
test('a child must satisfy the shop age policy and explicit service rule',()=>{
  const service={accepts_children:1,children_allowed:1,minimum_child_age:6,audience:'all'};
  assert.equal(profileServiceError(service,{age:8,gender:'female'}),null);
  assert.ok(profileServiceError(service,{age:5,gender:'male'}));
  assert.ok(profileServiceError({...service,children_allowed:0},{age:8,gender:'male'}));
  assert.ok(profileServiceError({...service,accepts_children:0},{age:8,gender:'male'}));
  assert.equal(profileServiceError({...service,audience:'women'},{age:8,gender:'female'}),null);
  assert.ok(profileServiceError({...service,audience:'women'},{age:8,gender:'male'}));
});
test('independent Kids-only service is unavailable to adults but valid for girls and boys',()=>{const service={audience:'all',allow_men:0,allow_women:0,children_allowed:1,accepts_children:1,minimum_child_age:null};assert.equal(profileServiceError(service,{age:8,gender:'male'}),null);assert.equal(profileServiceError(service,{age:8,gender:'female'}),null);assert.ok(profileServiceError(service,{age:30,gender:'male'}));assert.ok(profileServiceError(service,{age:30,gender:'female'}));});
test('Men-only services do not imply children are accepted',()=>{const service={audience:'men',allow_men:1,allow_women:0,children_allowed:0,accepts_children:1,minimum_child_age:null};assert.equal(profileServiceError(service,{age:30,gender:'male'}),null);assert.ok(profileServiceError(service,{age:30,gender:'female'}));assert.ok(profileServiceError(service,{age:8,gender:'male'}));});
test('independent Kids selection is not restricted by the adult men/women flags',()=>{const kids={audience:'all',allow_men:0,allow_women:0,children_allowed:1,accepts_children:1,minimum_child_age:null};for(const gender of ['male','female'])assert.equal(profileServiceError(kids,{age:8,gender}),null);assert.ok(profileServiceError(kids,{age:30,gender:'female'}));const men={...kids,allow_men:1,children_allowed:0};assert.equal(profileServiceError(men,{age:30,gender:'male'}),null);assert.ok(profileServiceError(men,{age:30,gender:'female'}));assert.ok(profileServiceError(men,{age:8,gender:'male'}))});
