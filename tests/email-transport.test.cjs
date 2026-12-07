const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEmailTransport } = require('../server/email-transport.cjs');
const base = { SMTP_AUTH_MODE:'microsoft_oauth',SMTP_HOST:'smtp.office365.com',SMTP_PORT:'587',SMTP_SECURE:'false',SMTP_USER:'support@rinero.app',STYLE_EMAIL_FROM:'Style by Rinero <support@rinero.app>',M365_TENANT_ID:'11111111-1111-4111-8111-111111111111',M365_CLIENT_ID:'22222222-2222-4222-8222-222222222222',M365_CLIENT_SECRET:'secret-test-value' };
const message = { from:base.STYLE_EMAIL_FROM,to:'test@example.invalid',subject:'Test',text:'Text' };
function fixture({env={...base},fetchImpl,send,clock}={}) {
  const transports=[],requests=[],messages=[];
  const transport=createEmailTransport({env,now:clock||Date.now,fetchImpl:async(url,options)=>{requests.push({url,options});return fetchImpl?fetchImpl(url,options):{ok:true,json:async()=>({access_token:'test-token',token_type:'Bearer',expires_in:3600})}},mailer:{createTransport:options=>{transports.push(options);return {sendMail:async mail=>{messages.push(mail);return send?send(mail):{accepted:[mail.to]}},verify:async()=>true,close(){}}}}});
  return {transport,transports,requests,messages};
}
test('Microsoft authentication uses a fixed token endpoint, SMTP scope, OAuth2 and mandatory TLS',async()=>{
  const f=fixture();await f.transport.sendMail(message);
  assert.equal(f.requests[0].url,`https://login.microsoftonline.com/${base.M365_TENANT_ID}/oauth2/v2.0/token`);
  assert.equal(f.requests[0].options.redirect,'error');
  assert.equal(f.requests[0].options.body.get('scope'),'https://outlook.office365.com/.default');
  assert.equal(f.requests[0].options.body.get('grant_type'),'client_credentials');
  assert.equal(f.transports[0].auth.type,'OAuth2');assert.equal(f.transports[0].auth.accessToken,'test-token');
  assert.equal(f.transports[0].auth.pass,undefined);assert.equal(f.transports[0].requireTLS,true);assert.equal(f.transports[0].tls.minVersion,'TLSv1.2');
});
test('a single token request serves concurrent sends and a near-expired token is refreshed',async()=>{
  let now=1000000;const f=fixture({clock:()=>now,fetchImpl:async()=>{await new Promise(r=>setTimeout(r,5));return {ok:true,json:async()=>({access_token:'token',token_type:'Bearer',expires_in:3600})}}});
  await Promise.all([f.transport.sendMail(message),f.transport.sendMail(message),f.transport.sendMail(message)]);assert.equal(f.requests.length,1);
  now+=3550000;await f.transport.sendMail(message);assert.equal(f.requests.length,2);
});
test('failed token acquisition is sanitized and can recover on a later request',async()=>{
  let failed=true;const f=fixture({fetchImpl:async()=>failed?{ok:false,status:400,json:async()=>({error_description:base.M365_CLIENT_SECRET})}:{ok:true,json:async()=>({access_token:'ok',token_type:'Bearer',expires_in:3600})}});
  await assert.rejects(f.transport.sendMail(message),error=>error.code==='M365_TOKEN_HTTP_400'&&!error.message.includes(base.M365_CLIENT_SECRET));
  assert.equal(f.transports.length,0);failed=false;await f.transport.sendMail(message);assert.equal(f.requests.length,2);
});
test('network errors and malformed token responses do not expose credentials',async()=>{
  for(const fetchImpl of [async()=>{throw new Error(base.M365_CLIENT_SECRET)},async()=>({ok:true,json:async()=>({token_type:'Bearer',expires_in:3600})})]){
    const f=fixture({fetchImpl});await assert.rejects(f.transport.sendMail(message),error=>!error.message.includes(base.M365_CLIENT_SECRET)&&error.code.startsWith('M365_TOKEN_'));
  }
});
test('OAuth configuration cannot silently fall back to a password or an arbitrary SMTP host',async()=>{
  for(const change of [{M365_CLIENT_SECRET:''},{M365_TENANT_ID:'bad'},{SMTP_HOST:'other.invalid'},{SMTP_PORT:'25'},{SMTP_SECURE:'true'},{SMTP_AUTH_MODE:'typo'},{STYLE_EMAIL_FROM:'other@example.invalid'}]){
    const f=fixture({env:{...base,...change}});assert.equal(f.transport.configured(),false);await assert.rejects(f.transport.sendMail(message));assert.equal(f.requests.length,0);
  }
});
test('the OAuth sender cannot be overridden with another mailbox or SMTP envelope',async()=>{
  const f=fixture();for(const change of [{from:'other@example.invalid'},{sender:'other@example.invalid'},{envelope:{from:'other@example.invalid',to:message.to}}])await assert.rejects(f.transport.sendMail({...message,...change}),{code:'M365_SENDER'});assert.equal(f.requests.length,0);
});
test('authentication rejection refreshes once, without retrying an ambiguous delivery error',async()=>{
  let attempts=0;const f=fixture({send:async()=>{if(attempts++===0)throw Object.assign(new Error('stale'),{code:'EAUTH'});return {accepted:[message.to]}}});await f.transport.sendMail(message);assert.equal(f.requests.length,2);assert.equal(attempts,2);
  let deliveryAttempts=0;const bad=fixture({send:async()=>{deliveryAttempts++;throw Object.assign(new Error(base.M365_CLIENT_SECRET),{code:'ETIMEDOUT'})}});await assert.rejects(bad.transport.sendMail(message),error=>error.code==='ETIMEDOUT'&&!error.message.includes(base.M365_CLIENT_SECRET));assert.equal(deliveryAttempts,1);
});
test('persistent authentication rejection is bounded to one retry',async()=>{
  const f=fixture({send:async()=>{throw Object.assign(new Error('failed'),{code:'EAUTH'})}});await assert.rejects(f.transport.sendMail(message),{code:'EAUTH'});assert.equal(f.requests.length,2);assert.equal(f.messages.length,2);
});
test('SMTP connection verification authenticates without sending a message',async()=>{
  const f=fixture();assert.equal(await f.transport.verify(),true);assert.equal(f.messages.length,0);assert.equal(f.requests.length,1);
});
test('existing SMTP password configurations remain supported',async()=>{
  const env={SMTP_HOST:'smtp.example.invalid',SMTP_PORT:'465',SMTP_SECURE:'true',SMTP_USER:'sender@example.invalid',SMTP_PASSWORD:'old-password',STYLE_EMAIL_FROM:'sender@example.invalid'};
  const f=fixture({env});await f.transport.sendMail({...message,from:env.STYLE_EMAIL_FROM});assert.equal(f.requests.length,0);assert.equal(f.transports[0].secure,true);assert.deepEqual(f.transports[0].auth,{user:env.SMTP_USER,pass:env.SMTP_PASSWORD});
});
