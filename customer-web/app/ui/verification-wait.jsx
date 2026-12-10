'use client';
import {useEffect,useState} from 'react';
import HumanCheck from './human-check';
import {T} from './language-provider';
export default function VerificationWait({email,sentAt,busy,error,humanKey,onHumanChange,onResend,onChangeEmail}){
 const [now,setNow]=useState(Date.now()),[ready,setReady]=useState(false);
 useEffect(()=>setReady(false),[sentAt,humanKey]);
 useEffect(()=>{setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[sentAt]);
 const remaining=Math.max(0,Math.ceil((sentAt+60000-now)/1000));
 return <section className="account-panel account-form"><h1><T>Check your email</T></h1><p><T>If this email can be used, a verification link has been sent.</T></p><b>{email}</b><p><T>Open the latest email and choose Verify email. Check your spam folder if it has not arrived.</T></p><p><T>Links expire 30 minutes after the request. Requesting another email replaces the earlier link.</T></p>{error&&<p className="account-alert error" role="alert"><T text={error}/></p>}<form onSubmit={onResend}>{remaining===0&&<HumanCheck key={humanKey} onChange={(token,valid)=>{setReady(valid);onHumanChange(token,valid)}}/>}<button className="button button-orange" disabled={busy||remaining>0||!ready}><T text={busy?'Please wait…':remaining>0?'Resend available in {seconds}s':'Resend verification email'} values={{seconds:remaining}}/></button></form><button type="button" className="account-switch" disabled={busy} onClick={onChangeEmail}><T>Change email address</T></button><p><T>You can finish creating your account after verifying. Verification does not sign you in.</T></p></section>;
}
